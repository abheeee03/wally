use anchor_lang::prelude::*;
use anchor_lang::system_program::{transfer, Transfer};
use ephemeral_rollups_sdk::access_control::instructions::{
    CloseEphemeralPermissionCpi, CreateEphemeralPermissionCpi,
};
use ephemeral_rollups_sdk::access_control::structs::{
    EphemeralMembersArgs, EphemeralPermission, Member, ACCOUNT_SIGNATURES_FLAG, AUTHORITY_FLAG,
    PERMISSION_SEED, TX_BALANCES_FLAG, TX_LOGS_FLAG, TX_MESSAGE_FLAG,
};
use ephemeral_rollups_sdk::anchor::{action, commit, delegate, ephemeral, vrf, vrf_callback};
use ephemeral_rollups_sdk::consts::{
    EPHEMERAL_VAULT_ID, MAGIC_PROGRAM_ID, PERMISSION_PROGRAM_ID,
};
use ephemeral_rollups_sdk::cpi::DelegateConfig;
use ephemeral_rollups_sdk::ephem::{CallHandler, MagicIntentBundleBuilder};
use ephemeral_rollups_sdk::vrf::{
    self,
    consts::program_identity_pubkey,
    instructions::{create_request_randomness_ix_const, RequestRandomnessParams},
    types::SerializableAccountMeta,
};
use ephemeral_rollups_sdk::{ActionArgs, ShortAccountMeta};
use session_keys::SessionTokenV2;

pub mod constants;
pub mod errors;
pub mod state;

use constants::*;
use errors::DroneDefenseError;
use state::*;

declare_id!("3gsAydRG9Lz5gCEoi7cy2GNmxC8C7iHfWeRACfyL4NVd");

const PROGRAM_IDENTITY: Pubkey = program_identity_pubkey(&crate::ID);

fn verify_signer_or_session<'info>(
    authority: &Pubkey,
    signer: &Signer<'info>,
    session_token: Option<&Account<'info, SessionTokenV2>>,
    now_unix: i64,
) -> Result<()> {
    if signer.key() == *authority {
        return Ok(());
    }
    let token = session_token.ok_or(DroneDefenseError::Unauthorized)?;
    let (expected_pda, _) = Pubkey::find_program_address(
        &[
            SessionTokenV2::SEED_PREFIX.as_bytes(),
            crate::ID.as_ref(),
            signer.key().as_ref(),
            authority.as_ref(),
        ],
        &session_keys::ID,
    );
    require_keys_eq!(token.key(), expected_pda, DroneDefenseError::Unauthorized);
    require_keys_eq!(token.authority, *authority, DroneDefenseError::Unauthorized);
    require_keys_eq!(token.session_signer, signer.key(), DroneDefenseError::Unauthorized);
    require_keys_eq!(token.target_program, crate::ID, DroneDefenseError::Unauthorized);
    require!(now_unix < token.valid_until, DroneDefenseError::Unauthorized);
    Ok(())
}

fn try_start_combat(match_state: &mut MatchState, p1_ready: bool, p2_ready: bool, current_slot: u64) {
    if p1_ready && p2_ready && match_state.status == MatchStatus::Placing {
        match_state.status = MatchStatus::InProgress;
        match_state.turn = 0;
        match_state.turn_deadline_slot = current_slot.saturating_add(SHOT_CLOCK_SLOTS);
    }
}

fn apply_shot_internal(
    match_state: &mut MatchState,
    attacker_index: u8,
    target_tile: u8,
    defender_board: &mut PlayerBoard,
    attacker_board: &mut PlayerBoard,
    current_slot: u64,
) -> Result<bool> {
    require!(target_tile < TOTAL_TILES, DroneDefenseError::InvalidTile);

    let (shots, hits, hits_count) = if attacker_index == 0 {
        (
            &mut match_state.p1_shots_bitmap,
            &mut match_state.p1_hits_bitmap,
            &mut match_state.p1_hits_count,
        )
    } else {
        (
            &mut match_state.p2_shots_bitmap,
            &mut match_state.p2_hits_bitmap,
            &mut match_state.p2_hits_count,
        )
    };

    require!(!has_bit(*shots, target_tile), DroneDefenseError::TileAlreadyShot);
    *shots = set_bit(*shots, target_tile);

    let is_hit = has_bit(defender_board.drones_bitmap, target_tile);
    if is_hit {
        *hits = set_bit(*hits, target_tile);
        *hits_count = hits_count.saturating_add(1);
    }

    if *hits_count >= DRONES_PER_SIDE {
        match_state.status = MatchStatus::Finished;
        match_state.winner = Some(if attacker_index == 0 {
            match_state.player_one
        } else {
            match_state.player_two
        });
        // Reveal both boards for post-match auditability
        if attacker_index == 0 {
            match_state.p1_drones_revealed = attacker_board.drones_bitmap;
            match_state.p2_drones_revealed = defender_board.drones_bitmap;
        } else {
            match_state.p1_drones_revealed = defender_board.drones_bitmap;
            match_state.p2_drones_revealed = attacker_board.drones_bitmap;
        }
        attacker_board.revealed_at_end = true;
        defender_board.revealed_at_end = true;
    } else {
        match_state.turn = if attacker_index == 0 { 1 } else { 0 };
        match_state.turn_deadline_slot = current_slot.saturating_add(SHOT_CLOCK_SLOTS);
    }

    Ok(is_hit)
}

fn apply_player_stats(
    profile: &mut WallyPlayer,
    won: bool,
    hits_scored: u8,
    hits_taken: u8,
) {
    profile.matches_played = profile.matches_played.saturating_add(1);
    profile.drones_destroyed = profile.drones_destroyed.saturating_add(hits_scored as u32);

    let mut xp_gain = if won { XP_WIN_BASE } else { XP_LOSS_BASE };
    xp_gain = xp_gain.saturating_add((hits_scored as u64).saturating_mul(XP_PER_HIT));
    if won && hits_taken == 0 {
        xp_gain = xp_gain.saturating_add(XP_PERFECT_BONUS);
    }
    profile.xp = profile.xp.saturating_add(xp_gain);

    if won {
        profile.wins = profile.wins.saturating_add(1);
        profile.current_streak = profile.current_streak.saturating_add(1);
        if profile.current_streak > profile.best_streak {
            profile.best_streak = profile.current_streak;
        }
    } else {
        profile.losses = profile.losses.saturating_add(1);
        profile.current_streak = 0;
    }
}

#[ephemeral]
#[program]
pub mod wally_drone_defense {
    use super::*;

    /// Initialize a persistent WallyPlayer profile PDA on Solana L1.
    pub fn init_player(ctx: Context<InitPlayer>) -> Result<()> {
        let profile = &mut ctx.accounts.player_profile;
        profile.wallet = ctx.accounts.wallet.key();
        profile.xp = 0;
        profile.wins = 0;
        profile.losses = 0;
        profile.current_streak = 0;
        profile.best_streak = 0;
        profile.drones_destroyed = 0;
        profile.matches_played = 0;
        profile.bump = ctx.bumps.player_profile;
        Ok(())
    }

    /// Create a MatchState PDA and Player 1's private PlayerBoard PDA on Solana L1.
    /// Pre-funds Player 1's board (and solo bot's board if `is_solo`) for ER-local PER permission rent.
    pub fn create_match(ctx: Context<CreateMatch>, match_id: u64, is_solo: bool) -> Result<()> {
        let match_state = &mut ctx.accounts.match_state;
        match_state.match_id = match_id;
        match_state.player_one = ctx.accounts.player_one.key();
        match_state.player_two = if is_solo {
            crate::ID
        } else {
            Pubkey::default()
        };
        match_state.is_solo = is_solo;
        match_state.turn = 0;
        match_state.status = if is_solo {
            MatchStatus::Placing
        } else {
            MatchStatus::Waiting
        };
        match_state.p1_shots_bitmap = 0;
        match_state.p2_shots_bitmap = 0;
        match_state.p1_hits_bitmap = 0;
        match_state.p2_hits_bitmap = 0;
        match_state.p1_hits_count = 0;
        match_state.p2_hits_count = 0;
        match_state.p1_drones_revealed = 0;
        match_state.p2_drones_revealed = 0;
        match_state.turn_deadline_slot = 0;
        match_state.winner = None;
        match_state.vrf_next_nonce = 0;
        match_state.vrf_pending_nonce = 0;
        match_state.vrf_pending_since = 0;
        match_state.stats_applied = false;
        match_state.bump = ctx.bumps.match_state;

        let p1_board = &mut ctx.accounts.p1_board;
        p1_board.match_id = match_id;
        p1_board.owner = ctx.accounts.player_one.key();
        p1_board.drones_bitmap = 0;
        p1_board.is_ready = false;
        p1_board.revealed_at_end = false;
        p1_board.bump = ctx.bumps.p1_board;

        // Pre-fund Player 1's PlayerBoard for ER-local PER EphemeralPermission creation
        let perm_rent = ephemeral_rollups_sdk::ephemeral_accounts::rent(
            EphemeralPermission::size_of(MAX_PERMISSION_MEMBERS) as u32,
        );
        transfer(
            CpiContext::new(
                ctx.accounts.system_program.key(),
                Transfer {
                    from: ctx.accounts.player_one.to_account_info(),
                    to: ctx.accounts.p1_board.to_account_info(),
                },
            ),
            perm_rent,
        )?;

        Ok(())
    }

    /// Assign Player 2 (challenger wallet in 1v1, or bot authority `crate::ID` in solo mode)
    /// and initialize + pre-fund Player 2's PlayerBoard PDA on Solana L1.
    pub fn join_match(ctx: Context<JoinMatch>, match_id: u64) -> Result<()> {
        let match_state = &mut ctx.accounts.match_state;
        if match_state.is_solo {
            require!(
                ctx.accounts.p2_owner.key() == crate::ID,
                DroneDefenseError::CannotJoinSoloMatch
            );
            require!(
                match_state.status == MatchStatus::Placing,
                DroneDefenseError::InvalidMatchStatus
            );
        } else {
            require!(
                match_state.status == MatchStatus::Waiting,
                DroneDefenseError::InvalidMatchStatus
            );
            require!(
                match_state.player_two == Pubkey::default(),
                DroneDefenseError::MatchAlreadyFull
            );
            match_state.player_two = ctx.accounts.p2_owner.key();
            match_state.status = MatchStatus::Placing;
        }

        let p2_board = &mut ctx.accounts.p2_board;
        p2_board.match_id = match_id;
        p2_board.owner = ctx.accounts.p2_owner.key();
        p2_board.drones_bitmap = 0;
        p2_board.is_ready = false;
        p2_board.revealed_at_end = false;
        p2_board.bump = ctx.bumps.p2_board;

        let perm_rent = ephemeral_rollups_sdk::ephemeral_accounts::rent(
            EphemeralPermission::size_of(MAX_PERMISSION_MEMBERS) as u32,
        );
        transfer(
            CpiContext::new(
                ctx.accounts.system_program.key(),
                Transfer {
                    from: ctx.accounts.payer.to_account_info(),
                    to: ctx.accounts.p2_board.to_account_info(),
                },
            ),
            perm_rent,
        )?;

        Ok(())
    }

    /// Delegate MatchState and both PlayerBoard PDAs to the MagicBlock Private ER (TEE) validator.
    pub fn delegate_match(ctx: Context<DelegateMatch>, match_id: u64) -> Result<()> {
        let match_id_bytes = match_id.to_le_bytes();
        let make_config = || DelegateConfig {
            validator: Some(ctx.accounts.validator.key()),
            ..Default::default()
        };

        if ctx.accounts.match_state.owner != &ephemeral_rollups_sdk::id() {
            let data = ctx.accounts.match_state.try_borrow_data()?;
            let mut slice: &[u8] = &data;
            let match_data = MatchState::try_deserialize(&mut slice)?;
            require!(
                match_data.status == MatchStatus::Placing,
                DroneDefenseError::InvalidMatchStatus
            );
            require!(
                ctx.accounts.payer.key() == match_data.player_one
                    || ctx.accounts.payer.key() == match_data.player_two,
                DroneDefenseError::NotMatchParticipant
            );
            require_keys_eq!(
                ctx.accounts.p1_owner.key(),
                match_data.player_one,
                DroneDefenseError::InvalidBoardAccount
            );
            require_keys_eq!(
                ctx.accounts.p2_owner.key(),
                match_data.player_two,
                DroneDefenseError::InvalidBoardAccount
            );
            drop(data);

            ctx.accounts.delegate_match_state(
                &ctx.accounts.payer,
                &[MATCH_SEED, &match_id_bytes],
                make_config(),
            )?;
        }
        if ctx.accounts.p1_board.owner != &ephemeral_rollups_sdk::id() {
            ctx.accounts.delegate_p1_board(
                &ctx.accounts.payer,
                &[BOARD_SEED, &match_id_bytes, ctx.accounts.p1_owner.key().as_ref()],
                make_config(),
            )?;
        }
        if ctx.accounts.p2_board.owner != &ephemeral_rollups_sdk::id() {
            ctx.accounts.delegate_p2_board(
                &ctx.accounts.payer,
                &[BOARD_SEED, &match_id_bytes, ctx.accounts.p2_owner.key().as_ref()],
                make_config(),
            )?;
        }

        Ok(())
    }

    /// Create an ER-local private EphemeralPermission on a delegated PlayerBoard PDA inside the TEE
    /// so only the board owner (and the TEE runtime) can read `drones_bitmap` during combat.
    pub fn init_board_permission(ctx: Context<BoardPermissionCtx>, match_id: u64) -> Result<()> {
        let clock = Clock::get()?;
        let match_state = &ctx.accounts.match_state;
        let owner_key = ctx.accounts.board.owner;
        let expected_auth = if match_state.is_solo && owner_key == crate::ID {
            match_state.player_one
        } else {
            owner_key
        };
        verify_signer_or_session(
            &expected_auth,
            &ctx.accounts.payer,
            ctx.accounts.session_token.as_ref(),
            clock.unix_timestamp,
        )?;

        if ctx.accounts.permission.owner == &PERMISSION_PROGRAM_ID
            && !ctx.accounts.permission.data_is_empty()
        {
            return Ok(());
        }

        let match_id_bytes = match_id.to_le_bytes();
        let signer_seeds: &[&[u8]] = &[
            BOARD_SEED,
            &match_id_bytes,
            owner_key.as_ref(),
            &[ctx.bumps.board],
        ];

        let members = vec![Member {
            flags: AUTHORITY_FLAG
                | TX_LOGS_FLAG
                | TX_BALANCES_FLAG
                | TX_MESSAGE_FLAG
                | ACCOUNT_SIGNATURES_FLAG,
            pubkey: owner_key,
        }];

        CreateEphemeralPermissionCpi {
            payer: ctx.accounts.board.to_account_info(),
            permissioned_account: ctx.accounts.board.to_account_info(),
            permission: ctx.accounts.permission.to_account_info(),
            vault: ctx.accounts.ephemeral_vault.to_account_info(),
            magic_program: ctx.accounts.magic_program.to_account_info(),
            permission_program: ctx.accounts.permission_program.to_account_info(),
            args: EphemeralMembersArgs {
                is_private: true,
                members,
            },
        }
        .invoke_signed(&[signer_seeds])?;

        Ok(())
    }

    /// Close the ER-local EphemeralPermission once the match has finished, refunding rent to the board PDA.
    pub fn close_board_permission(ctx: Context<BoardPermissionCtx>, match_id: u64) -> Result<()> {
        let clock = Clock::get()?;
        let match_state = &ctx.accounts.match_state;
        require!(
            match_state.status == MatchStatus::Finished,
            DroneDefenseError::InvalidMatchStatus
        );
        let owner_key = ctx.accounts.board.owner;
        let expected_auth = if match_state.is_solo && owner_key == crate::ID {
            match_state.player_one
        } else {
            owner_key
        };
        verify_signer_or_session(
            &expected_auth,
            &ctx.accounts.payer,
            ctx.accounts.session_token.as_ref(),
            clock.unix_timestamp,
        )?;
        let match_id_bytes = match_id.to_le_bytes();
        let signer_seeds: &[&[u8]] = &[
            BOARD_SEED,
            &match_id_bytes,
            owner_key.as_ref(),
            &[ctx.bumps.board],
        ];

        CloseEphemeralPermissionCpi {
            payer: ctx.accounts.board.to_account_info(),
            permissioned_account: ctx.accounts.board.to_account_info(),
            permission: ctx.accounts.permission.to_account_info(),
            vault: ctx.accounts.ephemeral_vault.to_account_info(),
            magic_program: ctx.accounts.magic_program.to_account_info(),
            permission_program: ctx.accounts.permission_program.to_account_info(),
            authority: ctx.accounts.board.to_account_info(),
            authority_is_signer: false,
        }
        .invoke_signed(&[signer_seeds])?;

        Ok(())
    }

    /// Secretly lock 3 distinct Wally drone tiles (0..=15) onto the caller's private PlayerBoard inside the TEE.
    /// Supports both direct wallet signing and delegated Session Keys.
    pub fn place_drones(ctx: Context<PlaceDrones>, _match_id: u64, tiles: [u8; 3]) -> Result<()> {
        let clock = Clock::get()?;
        let match_state = &mut ctx.accounts.match_state;
        require!(
            match_state.status == MatchStatus::Placing,
            DroneDefenseError::InvalidMatchStatus
        );

        let board = &mut ctx.accounts.board;
        let expected_other_owner = if board.owner == match_state.player_one {
            match_state.player_two
        } else if board.owner == match_state.player_two {
            match_state.player_one
        } else {
            return err!(DroneDefenseError::NotMatchParticipant);
        };
        require_keys_eq!(
            ctx.accounts.other_board.owner,
            expected_other_owner,
            DroneDefenseError::InvalidBoardAccount
        );
        require!(!board.is_ready, DroneDefenseError::BoardAlreadyReady);
        verify_signer_or_session(
            &board.owner,
            &ctx.accounts.signer,
            ctx.accounts.session_token.as_ref(),
            clock.unix_timestamp,
        )?;

        board.drones_bitmap = encode_drone_tiles(tiles)?;
        board.is_ready = true;

        let other_ready = ctx.accounts.other_board.is_ready;
        try_start_combat(match_state, true, other_ready, clock.slot);
        Ok(())
    }

    /// Request verifiable randomness via MagicBlock VRF to place Wally CPU's 3 hidden drones in solo mode.
    pub fn vrf_place_bot_drones(
        ctx: Context<VrfPlaceBotDrones>,
        match_id: u64,
        client_seed: u8,
    ) -> Result<()> {
        let clock = Clock::get()?;
        let match_state = &mut ctx.accounts.match_state;
        require!(match_state.is_solo, DroneDefenseError::NotSoloMatch);
        require!(
            match_state.status == MatchStatus::Placing,
            DroneDefenseError::InvalidMatchStatus
        );
        require!(!ctx.accounts.bot_board.is_ready, DroneDefenseError::BoardAlreadyReady);

        if match_state.vrf_pending_nonce != 0 {
            require!(
                clock.unix_timestamp >= match_state.vrf_pending_since.saturating_add(VRF_TIMEOUT_SECS),
                DroneDefenseError::VrfRequestPending
            );
        }

        match_state.vrf_next_nonce = match_state.vrf_next_nonce.saturating_add(1);
        match_state.vrf_pending_nonce = match_state.vrf_next_nonce;
        match_state.vrf_pending_since = clock.unix_timestamp;

        let mut callback_args = match_id.to_le_bytes().to_vec();
        callback_args.extend_from_slice(&match_state.vrf_pending_nonce.to_le_bytes());

        let params = RequestRandomnessParams {
            payer: ctx.accounts.payer.key(),
            oracle_queue: ctx.accounts.oracle_queue.key(),
            callback_program_id: crate::ID,
            callback_discriminator: crate::instruction::CallbackVrfBotDrones::DISCRIMINATOR.to_vec(),
            caller_seed: [client_seed; 32],
            accounts_metas: Some(vec![
                SerializableAccountMeta {
                    pubkey: ctx.accounts.match_state.key(),
                    is_signer: false,
                    is_writable: true,
                },
                SerializableAccountMeta {
                    pubkey: ctx.accounts.bot_board.key(),
                    is_signer: false,
                    is_writable: true,
                },
                SerializableAccountMeta {
                    pubkey: ctx.accounts.p1_board.key(),
                    is_signer: false,
                    is_writable: false,
                },
            ]),
            callback_args: Some(callback_args),
        };

        let ix = create_request_randomness_ix_const(params, PROGRAM_IDENTITY);
        ctx.accounts
            .invoke_signed_vrf(&ctx.accounts.payer.to_account_info(), &ix)?;

        Ok(())
    }

    /// Authenticated MagicBlock VRF callback selecting 3 distinct tiles in 0..=15 for Wally CPU.
    pub fn callback_vrf_bot_drones(
        ctx: Context<CallbackVrfBotDrones>,
        randomness: [u8; 32],
        match_id: u64,
        nonce: u64,
    ) -> Result<()> {
        let clock = Clock::get()?;
        let match_state = &mut ctx.accounts.match_state;
        let bot_board = &mut ctx.accounts.bot_board;

        require!(match_state.match_id == match_id, DroneDefenseError::InvalidMatchStatus);
        require!(
            match_state.vrf_pending_nonce != 0 && nonce == match_state.vrf_pending_nonce,
            DroneDefenseError::NoPendingVrfRequest
        );
        match_state.vrf_pending_nonce = 0;

        if !bot_board.is_ready {
            bot_board.drones_bitmap = derive_drones_from_randomness(&randomness);
            bot_board.is_ready = true;
        }

        let p1_ready = ctx.accounts.p1_board.is_ready;
        try_start_combat(match_state, p1_ready, true, clock.slot);
        Ok(())
    }

    /// Fire a shot inside the Private Ephemeral Rollup (TEE) using a wallet or temporary Session Key.
    /// If the active player's 5-second shot clock expired, anyone may pass `is_timeout_auto = true`
    /// to auto-fire a remaining unshot tile so matches never stall.
    pub fn fire_shot(
        ctx: Context<FireShot>,
        _match_id: u64,
        target_tile: u8,
        is_timeout_auto: bool,
    ) -> Result<()> {
        let clock = Clock::get()?;
        let match_state = &mut ctx.accounts.match_state;
        require!(
            match_state.status == MatchStatus::InProgress,
            DroneDefenseError::InvalidMatchStatus
        );

        let attacker_index = match_state.turn;
        let (expected_owner, expected_defender) = if attacker_index == 0 {
            (match_state.player_one, match_state.player_two)
        } else {
            require!(!match_state.is_solo, DroneDefenseError::NotYourTurn);
            (match_state.player_two, match_state.player_one)
        };

        let resolved_tile = if is_timeout_auto {
            require!(
                clock.slot >= match_state.turn_deadline_slot,
                DroneDefenseError::ShotClockNotExpired
            );
            let current_shots = if attacker_index == 0 {
                match_state.p1_shots_bitmap
            } else {
                match_state.p2_shots_bitmap
            };
            pick_unshot_tile(current_shots, clock.slot ^ (clock.unix_timestamp as u64))
                .ok_or(DroneDefenseError::TileAlreadyShot)?
        } else {
            verify_signer_or_session(
                &expected_owner,
                &ctx.accounts.signer,
                ctx.accounts.session_token.as_ref(),
                clock.unix_timestamp,
            )?;
            target_tile
        };

        require_keys_eq!(
            ctx.accounts.attacker_board.owner,
            expected_owner,
            DroneDefenseError::InvalidBoardAccount
        );
        require_keys_eq!(
            ctx.accounts.defender_board.owner,
            expected_defender,
            DroneDefenseError::InvalidBoardAccount
        );

        apply_shot_internal(
            match_state,
            attacker_index,
            resolved_tile,
            &mut ctx.accounts.defender_board,
            &mut ctx.accounts.attacker_board,
            clock.slot,
        )?;

        Ok(())
    }

    /// Execute Wally CPU's turn inside the ER during solo mode.
    pub fn bot_fire_shot(ctx: Context<BotFireShot>, _match_id: u64, client_entropy: u64) -> Result<()> {
        let clock = Clock::get()?;
        let match_state = &mut ctx.accounts.match_state;
        require!(match_state.is_solo, DroneDefenseError::NotSoloMatch);
        require!(
            match_state.status == MatchStatus::InProgress,
            DroneDefenseError::InvalidMatchStatus
        );
        require!(match_state.turn == 1, DroneDefenseError::NotYourTurn);
        verify_signer_or_session(
            &match_state.player_one,
            &ctx.accounts.caller,
            ctx.accounts.session_token.as_ref(),
            clock.unix_timestamp,
        )?;

        let entropy = clock.slot ^ (clock.unix_timestamp as u64) ^ client_entropy ^ (match_state.p2_shots_bitmap as u64);
        let tile = pick_unshot_tile(match_state.p2_shots_bitmap, entropy)
            .ok_or(DroneDefenseError::TileAlreadyShot)?;

        apply_shot_internal(
            match_state,
            1,
            tile,
            &mut ctx.accounts.p1_board,
            &mut ctx.accounts.bot_board,
            clock.slot,
        )?;

        Ok(())
    }

    /// Finalize match on the ER: commit & undelegate MatchState + both PlayerBoards to Solana L1
    /// and schedule a post-undelegate Magic Action (`update_stats_action`) once account ownership returns.
    pub fn finish_and_commit(ctx: Context<FinishAndCommit>, match_id: u64) -> Result<()> {
        let clock = Clock::get()?;
        require!(
            ctx.accounts.match_state.status == MatchStatus::Finished,
            DroneDefenseError::InvalidMatchStatus
        );
        let p1_ok = verify_signer_or_session(
            &ctx.accounts.match_state.player_one,
            &ctx.accounts.payer,
            ctx.accounts.session_token.as_ref(),
            clock.unix_timestamp,
        )
        .is_ok();
        let p2_ok = !ctx.accounts.match_state.is_solo
            && verify_signer_or_session(
                &ctx.accounts.match_state.player_two,
                &ctx.accounts.payer,
                ctx.accounts.session_token.as_ref(),
                clock.unix_timestamp,
            )
            .is_ok();
        require!(p1_ok || p2_ok, DroneDefenseError::NotMatchParticipant);

        let ix_data = anchor_lang::InstructionData::data(&crate::instruction::UpdateStatsAction { match_id });
        // Always include slot 3 (`p2_profile` Option<Account>) so DLP's appended
        // `source_program`, `escrow_auth`, and `escrow` never shift one slot off.
        let p2_profile_meta = if ctx.accounts.match_state.is_solo {
            ShortAccountMeta {
                pubkey: crate::ID.to_bytes().into(),
                is_writable: false,
            }
        } else {
            ShortAccountMeta {
                pubkey: ctx.accounts.p2_profile.key().to_bytes().into(),
                is_writable: true,
            }
        };
        let action_accounts = vec![
            ShortAccountMeta {
                pubkey: ctx.accounts.match_state.key().to_bytes().into(),
                is_writable: true,
            },
            ShortAccountMeta {
                pubkey: ctx.accounts.p1_profile.key().to_bytes().into(),
                is_writable: true,
            },
            p2_profile_meta,
        ];

        let mut action_authority = ctx.accounts.action_authority.to_account_info();
        action_authority.is_signer = true;
        let action = CallHandler {
            destination_program: crate::ID,
            accounts: action_accounts,
            args: ActionArgs::new(ix_data),
            escrow_authority: action_authority,
            compute_units: 200_000,
        };
        let authority_seeds: &[&[u8]] = &[ACTION_AUTHORITY_SEED, &[ctx.bumps.action_authority]];

        MagicIntentBundleBuilder::new(
            ctx.accounts.payer.to_account_info(),
            ctx.accounts.magic_context.to_account_info(),
            ctx.accounts.magic_program.to_account_info(),
        )
        .commit_and_undelegate(&[
            ctx.accounts.match_state.to_account_info(),
            ctx.accounts.p1_board.to_account_info(),
            ctx.accounts.p2_board.to_account_info(),
        ])
        .add_post_undelegate_actions([action])
        .build_and_invoke_signed(&[authority_seeds])?;

        Ok(())
    }

    /// Post-undelegate Magic Action executed on Solana L1 to update permanent WallyPlayer stats.
    /// Authenticated by `escrow` signer + `escrow_auth` bound to `ACTION_AUTHORITY_SEED`.
    pub fn update_stats_action(ctx: Context<UpdateStatsAction>, match_id: u64) -> Result<()> {
        require!(ctx.remaining_accounts.is_empty(), DroneDefenseError::Unauthorized);
        let match_state = &mut ctx.accounts.match_state;
        require!(match_state.match_id == match_id, DroneDefenseError::InvalidMatchStatus);
        require!(
            match_state.status == MatchStatus::Finished,
            DroneDefenseError::InvalidMatchStatus
        );
        require!(!match_state.stats_applied, DroneDefenseError::StatsAlreadyApplied);

        let winner = match_state.winner.ok_or(DroneDefenseError::InvalidMatchStatus)?;
        apply_player_stats(
            &mut ctx.accounts.p1_profile,
            winner == match_state.player_one,
            match_state.p1_hits_count,
            match_state.p2_hits_count,
        );

        if let Some(p2_profile) = ctx.accounts.p2_profile.as_mut() {
            require!(!match_state.is_solo, DroneDefenseError::InvalidBoardAccount);
            require_keys_eq!(
                p2_profile.wallet,
                match_state.player_two,
                DroneDefenseError::Unauthorized
            );
            apply_player_stats(
                p2_profile,
                winner == match_state.player_two,
                match_state.p2_hits_count,
                match_state.p1_hits_count,
            );
        }

        match_state.stats_applied = true;
        Ok(())
    }

    /// Idempotent L1 fallback reconciliation if a scheduled Magic Action failed or was skipped.
    pub fn update_stats_direct(ctx: Context<UpdateStatsDirect>, _match_id: u64) -> Result<()> {
        let match_state = &mut ctx.accounts.match_state;
        require!(
            match_state.status == MatchStatus::Finished,
            DroneDefenseError::InvalidMatchStatus
        );
        require!(!match_state.stats_applied, DroneDefenseError::StatsAlreadyApplied);
        require!(
            ctx.accounts.authority.key() == match_state.player_one
                || ctx.accounts.authority.key() == match_state.player_two,
            DroneDefenseError::NotMatchParticipant
        );

        let winner = match_state.winner.ok_or(DroneDefenseError::InvalidMatchStatus)?;
        apply_player_stats(
            &mut ctx.accounts.p1_profile,
            winner == match_state.player_one,
            match_state.p1_hits_count,
            match_state.p2_hits_count,
        );

        if let Some(p2_profile) = ctx.accounts.p2_profile.as_mut() {
            require!(!match_state.is_solo, DroneDefenseError::InvalidBoardAccount);
            require_keys_eq!(
                p2_profile.wallet,
                match_state.player_two,
                DroneDefenseError::Unauthorized
            );
            apply_player_stats(
                p2_profile,
                winner == match_state.player_two,
                match_state.p2_hits_count,
                match_state.p1_hits_count,
            );
        }

        match_state.stats_applied = true;
        Ok(())
    }
}

#[derive(Accounts)]
pub struct InitPlayer<'info> {
    #[account(
        init,
        payer = wallet,
        space = 8 + WallyPlayer::INIT_SPACE,
        seeds = [PLAYER_SEED, wallet.key().as_ref()],
        bump
    )]
    pub player_profile: Account<'info, WallyPlayer>,
    #[account(mut)]
    pub wallet: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(match_id: u64)]
pub struct CreateMatch<'info> {
    #[account(
        init,
        payer = player_one,
        space = 8 + MatchState::INIT_SPACE,
        seeds = [MATCH_SEED, &match_id.to_le_bytes()],
        bump
    )]
    pub match_state: Account<'info, MatchState>,
    #[account(
        init,
        payer = player_one,
        space = 8 + PlayerBoard::INIT_SPACE,
        seeds = [BOARD_SEED, &match_id.to_le_bytes(), player_one.key().as_ref()],
        bump
    )]
    pub p1_board: Account<'info, PlayerBoard>,
    #[account(mut)]
    pub player_one: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(match_id: u64)]
pub struct JoinMatch<'info> {
    #[account(
        mut,
        seeds = [MATCH_SEED, &match_id.to_le_bytes()],
        bump = match_state.bump
    )]
    pub match_state: Account<'info, MatchState>,
    /// CHECK: Either the Player 2 wallet (1v1 PvP) or `crate::ID` (solo Wally CPU).
    pub p2_owner: UncheckedAccount<'info>,
    #[account(
        init,
        payer = payer,
        space = 8 + PlayerBoard::INIT_SPACE,
        seeds = [BOARD_SEED, &match_id.to_le_bytes(), p2_owner.key().as_ref()],
        bump
    )]
    pub p2_board: Account<'info, PlayerBoard>,
    #[account(mut)]
    pub payer: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[delegate]
#[derive(Accounts)]
#[instruction(match_id: u64)]
pub struct DelegateMatch<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    /// CHECK: Player 1 wallet (must match board seed).
    pub p1_owner: UncheckedAccount<'info>,
    /// CHECK: Player 2 wallet or `crate::ID` in solo mode.
    pub p2_owner: UncheckedAccount<'info>,
    /// CHECK: Delegated MatchState PDA.
    #[account(mut, del, seeds = [MATCH_SEED, &match_id.to_le_bytes()], bump)]
    pub match_state: UncheckedAccount<'info>,
    /// CHECK: Delegated Player 1 board PDA.
    #[account(mut, del, seeds = [BOARD_SEED, &match_id.to_le_bytes(), p1_owner.key().as_ref()], bump)]
    pub p1_board: UncheckedAccount<'info>,
    /// CHECK: Delegated Player 2 / Bot board PDA.
    #[account(mut, del, seeds = [BOARD_SEED, &match_id.to_le_bytes(), p2_owner.key().as_ref()], bump)]
    pub p2_board: UncheckedAccount<'info>,
    /// CHECK: Pinned MagicBlock Private ER (TEE) validator identity.
    #[account(address = TEE_VALIDATOR)]
    pub validator: UncheckedAccount<'info>,
}

#[derive(Accounts)]
#[instruction(match_id: u64)]
pub struct BoardPermissionCtx<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(
        seeds = [MATCH_SEED, &match_id.to_le_bytes()],
        bump = match_state.bump
    )]
    pub match_state: Account<'info, MatchState>,
    #[account(
        mut,
        seeds = [BOARD_SEED, &match_id.to_le_bytes(), board.owner.as_ref()],
        bump
    )]
    pub board: Account<'info, PlayerBoard>,
    /// CHECK: Derived under PER Permission Program.
    #[account(
        mut,
        seeds = [PERMISSION_SEED, board.key().as_ref()],
        bump,
        seeds::program = permission_program.key()
    )]
    pub permission: UncheckedAccount<'info>,
    /// CHECK: Validated against PERMISSION_PROGRAM_ID.
    #[account(address = PERMISSION_PROGRAM_ID)]
    pub permission_program: UncheckedAccount<'info>,
    /// CHECK: MagicBlock Ephemeral Vault PDA.
    #[account(mut, address = EPHEMERAL_VAULT_ID)]
    pub ephemeral_vault: UncheckedAccount<'info>,
    /// CHECK: Magic Program ID.
    #[account(address = MAGIC_PROGRAM_ID)]
    pub magic_program: UncheckedAccount<'info>,
    pub session_token: Option<Account<'info, SessionTokenV2>>,
}

#[derive(Accounts)]
#[instruction(match_id: u64)]
pub struct PlaceDrones<'info> {
    #[account(
        mut,
        seeds = [MATCH_SEED, &match_id.to_le_bytes()],
        bump = match_state.bump
    )]
    pub match_state: Account<'info, MatchState>,
    #[account(
        mut,
        seeds = [BOARD_SEED, &match_id.to_le_bytes(), board.owner.as_ref()],
        bump = board.bump
    )]
    pub board: Account<'info, PlayerBoard>,
    #[account(
        seeds = [BOARD_SEED, &match_id.to_le_bytes(), other_board.owner.as_ref()],
        bump = other_board.bump
    )]
    pub other_board: Account<'info, PlayerBoard>,
    pub signer: Signer<'info>,
    pub session_token: Option<Account<'info, SessionTokenV2>>,
}

#[vrf]
#[derive(Accounts)]
#[instruction(match_id: u64)]
pub struct VrfPlaceBotDrones<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(
        mut,
        seeds = [MATCH_SEED, &match_id.to_le_bytes()],
        bump = match_state.bump
    )]
    pub match_state: Account<'info, MatchState>,
    #[account(
        mut,
        seeds = [BOARD_SEED, &match_id.to_le_bytes(), crate::ID.as_ref()],
        bump = bot_board.bump
    )]
    pub bot_board: Account<'info, PlayerBoard>,
    #[account(
        seeds = [BOARD_SEED, &match_id.to_le_bytes(), match_state.player_one.as_ref()],
        bump = p1_board.bump
    )]
    pub p1_board: Account<'info, PlayerBoard>,
    /// CHECK: Allowlisted MagicBlock VRF oracle queue (localnet test queues gated by feature flag).
    #[account(
        mut,
        constraint = is_valid_vrf_queue(&oracle_queue.key()) @ DroneDefenseError::InvalidOracleQueue
    )]
    pub oracle_queue: UncheckedAccount<'info>,
}

fn is_valid_vrf_queue(key: &Pubkey) -> bool {
    if *key == vrf::consts::DEFAULT_QUEUE || *key == vrf::consts::DEFAULT_EPHEMERAL_QUEUE {
        return true;
    }
    #[cfg(feature = "localnet")]
    if *key == vrf::consts::DEFAULT_TEST_QUEUE || *key == vrf::consts::DEFAULT_EPHEMERAL_TEST_QUEUE {
        return true;
    }
    false
}

#[vrf_callback]
#[derive(Accounts)]
pub struct CallbackVrfBotDrones<'info> {
    #[account(mut)]
    pub match_state: Account<'info, MatchState>,
    #[account(mut)]
    pub bot_board: Account<'info, PlayerBoard>,
    pub p1_board: Account<'info, PlayerBoard>,
}

#[derive(Accounts)]
#[instruction(match_id: u64)]
pub struct FireShot<'info> {
    #[account(
        mut,
        seeds = [MATCH_SEED, &match_id.to_le_bytes()],
        bump = match_state.bump
    )]
    pub match_state: Account<'info, MatchState>,
    #[account(
        mut,
        seeds = [BOARD_SEED, &match_id.to_le_bytes(), attacker_board.owner.as_ref()],
        bump = attacker_board.bump
    )]
    pub attacker_board: Account<'info, PlayerBoard>,
    #[account(
        mut,
        seeds = [BOARD_SEED, &match_id.to_le_bytes(), defender_board.owner.as_ref()],
        bump = defender_board.bump
    )]
    pub defender_board: Account<'info, PlayerBoard>,
    pub signer: Signer<'info>,
    pub session_token: Option<Account<'info, SessionTokenV2>>,
}

#[derive(Accounts)]
#[instruction(match_id: u64)]
pub struct BotFireShot<'info> {
    #[account(
        mut,
        seeds = [MATCH_SEED, &match_id.to_le_bytes()],
        bump = match_state.bump
    )]
    pub match_state: Account<'info, MatchState>,
    #[account(
        mut,
        seeds = [BOARD_SEED, &match_id.to_le_bytes(), match_state.player_one.as_ref()],
        bump = p1_board.bump
    )]
    pub p1_board: Account<'info, PlayerBoard>,
    #[account(
        mut,
        seeds = [BOARD_SEED, &match_id.to_le_bytes(), crate::ID.as_ref()],
        bump = bot_board.bump
    )]
    pub bot_board: Account<'info, PlayerBoard>,
    pub caller: Signer<'info>,
    pub session_token: Option<Account<'info, SessionTokenV2>>,
}

#[commit]
#[derive(Accounts)]
#[instruction(match_id: u64)]
pub struct FinishAndCommit<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(
        mut,
        seeds = [MATCH_SEED, &match_id.to_le_bytes()],
        bump = match_state.bump
    )]
    pub match_state: Account<'info, MatchState>,
    #[account(
        mut,
        seeds = [BOARD_SEED, &match_id.to_le_bytes(), match_state.player_one.as_ref()],
        bump = p1_board.bump
    )]
    pub p1_board: Account<'info, PlayerBoard>,
    #[account(
        mut,
        seeds = [BOARD_SEED, &match_id.to_le_bytes(), match_state.player_two.as_ref()],
        bump = p2_board.bump
    )]
    pub p2_board: Account<'info, PlayerBoard>,
    /// CHECK: Player 1 L1 WallyPlayer PDA (mutated by scheduled base-layer Magic Action).
    #[account(seeds = [PLAYER_SEED, match_state.player_one.as_ref()], bump)]
    pub p1_profile: UncheckedAccount<'info>,
    /// CHECK: Player 2 L1 WallyPlayer PDA (optional / unused in solo mode).
    pub p2_profile: UncheckedAccount<'info>,
    /// CHECK: Dedicated program PDA escrow authority for Magic Action scheduling.
    #[account(seeds = [ACTION_AUTHORITY_SEED], bump)]
    pub action_authority: UncheckedAccount<'info>,
    /// CHECK: Destination program for post-undelegate Magic Action.
    #[account(address = crate::ID)]
    pub program_id: UncheckedAccount<'info>,
    pub session_token: Option<Account<'info, SessionTokenV2>>,
}

#[action]
#[derive(Accounts)]
#[instruction(match_id: u64)]
pub struct UpdateStatsAction<'info> {
    #[account(
        mut,
        seeds = [MATCH_SEED, &match_id.to_le_bytes()],
        bump = match_state.bump
    )]
    pub match_state: Account<'info, MatchState>,
    #[account(
        mut,
        seeds = [PLAYER_SEED, match_state.player_one.as_ref()],
        bump = p1_profile.bump
    )]
    pub p1_profile: Account<'info, WallyPlayer>,
    #[account(mut)]
    pub p2_profile: Option<Account<'info, WallyPlayer>>,
    /// CHECK: Program that scheduled the action; must precede `escrow_auth` and `escrow`.
    #[account(address = crate::ID @ DroneDefenseError::Unauthorized)]
    pub source_program: UncheckedAccount<'info>,
    /// CHECK: Dedicated action-authority PDA proving this program scheduled the action.
    #[account(seeds = [ACTION_AUTHORITY_SEED], bump)]
    pub escrow_auth: UncheckedAccount<'info>,
    /// CHECK: Signed by MagicBlock Delegation Program for this escrow authority.
    #[account(
        signer @ DroneDefenseError::Unauthorized,
        address = ephemeral_rollups_sdk::pda::ephemeral_balance_pda_from_payer(
            &escrow_auth.key(),
            ACTION_ESCROW_INDEX,
        ) @ DroneDefenseError::Unauthorized,
    )]
    pub escrow: UncheckedAccount<'info>,
}

#[derive(Accounts)]
#[instruction(match_id: u64)]
pub struct UpdateStatsDirect<'info> {
    #[account(
        mut,
        seeds = [MATCH_SEED, &match_id.to_le_bytes()],
        bump = match_state.bump
    )]
    pub match_state: Account<'info, MatchState>,
    #[account(
        mut,
        seeds = [PLAYER_SEED, match_state.player_one.as_ref()],
        bump = p1_profile.bump
    )]
    pub p1_profile: Account<'info, WallyPlayer>,
    #[account(mut)]
    pub p2_profile: Option<Account<'info, WallyPlayer>>,
    pub authority: Signer<'info>,
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_match(is_solo: bool) -> MatchState {
        MatchState {
            match_id: 7,
            player_one: Pubkey::new_unique(),
            player_two: if is_solo { crate::ID } else { Pubkey::new_unique() },
            is_solo,
            turn: 0,
            status: MatchStatus::Placing,
            p1_shots_bitmap: 0,
            p2_shots_bitmap: 0,
            p1_hits_bitmap: 0,
            p2_hits_bitmap: 0,
            p1_hits_count: 0,
            p2_hits_count: 0,
            p1_drones_revealed: 0,
            p2_drones_revealed: 0,
            turn_deadline_slot: 0,
            winner: None,
            vrf_next_nonce: 0,
            vrf_pending_nonce: 0,
            vrf_pending_since: 0,
            stats_applied: false,
            bump: 255,
        }
    }

    fn sample_board(match_id: u64, owner: Pubkey, tiles: [u8; 3]) -> PlayerBoard {
        PlayerBoard {
            match_id,
            owner,
            drones_bitmap: encode_drone_tiles(tiles).unwrap(),
            is_ready: true,
            revealed_at_end: false,
            bump: 254,
        }
    }

    #[test]
    fn combat_starts_only_when_both_boards_ready() {
        let mut m = sample_match(true);
        try_start_combat(&mut m, true, false, 100);
        assert_eq!(m.status, MatchStatus::Placing);
        try_start_combat(&mut m, true, true, 100);
        assert_eq!(m.status, MatchStatus::InProgress);
        assert_eq!(m.turn, 0);
        assert_eq!(m.turn_deadline_slot, 100 + SHOT_CLOCK_SLOTS);
    }

    #[test]
    fn shots_hits_and_board_reveal_resolve_match() {
        let mut m = sample_match(false);
        let mut p1_board = sample_board(7, m.player_one, [0, 5, 10]);
        let mut p2_board = sample_board(7, m.player_two, [2, 7, 14]);
        try_start_combat(&mut m, true, true, 50);

        // Miss swaps turn
        assert!(!apply_shot_internal(&mut m, 0, 1, &mut p2_board, &mut p1_board, 55).unwrap());
        assert_eq!(m.turn, 1);

        // Duplicate shot rejected
        assert!(apply_shot_internal(&mut m, 0, 1, &mut p2_board, &mut p1_board, 56).is_err());

        // Land 3 hits to finish and reveal both boards
        assert!(apply_shot_internal(&mut m, 0, 2, &mut p2_board, &mut p1_board, 60).unwrap());
        assert!(apply_shot_internal(&mut m, 0, 7, &mut p2_board, &mut p1_board, 65).unwrap());
        assert!(apply_shot_internal(&mut m, 0, 14, &mut p2_board, &mut p1_board, 70).unwrap());

        assert_eq!(m.status, MatchStatus::Finished);
        assert_eq!(m.winner, Some(m.player_one));
        assert_eq!(m.p1_drones_revealed, p1_board.drones_bitmap);
        assert_eq!(m.p2_drones_revealed, p2_board.drones_bitmap);
        assert!(p1_board.revealed_at_end && p2_board.revealed_at_end);
    }

    #[test]
    fn stats_update_tracks_xp_streaks_and_perfect_bonus() {
        let mut winner = WallyPlayer {
            wallet: Pubkey::new_unique(),
            xp: 0,
            wins: 0,
            losses: 0,
            current_streak: 0,
            best_streak: 0,
            drones_destroyed: 0,
            matches_played: 0,
            bump: 255,
        };
        apply_player_stats(&mut winner, true, 3, 0);
        assert_eq!(winner.wins, 1);
        assert_eq!(winner.current_streak, 1);
        assert_eq!(winner.xp, XP_WIN_BASE + 3 * XP_PER_HIT + XP_PERFECT_BONUS);

        apply_player_stats(&mut winner, false, 1, 3);
        assert_eq!(winner.losses, 1);
        assert_eq!(winner.current_streak, 0);
        assert_eq!(winner.best_streak, 1);
        assert_eq!(winner.drones_destroyed, 4);
    }
}
