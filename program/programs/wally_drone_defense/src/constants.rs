use anchor_lang::prelude::*;

pub const MATCH_SEED: &[u8] = b"match";
pub const BOARD_SEED: &[u8] = b"board";
pub const PLAYER_SEED: &[u8] = b"wally_player";
pub const ACTION_AUTHORITY_SEED: &[u8] = b"action_authority";

pub const TOTAL_TILES: u8 = 16;
pub const DRONES_PER_SIDE: u8 = 3;
pub const FULL_BOARD_MASK: u16 = 0xFFFF;

/// ~5 seconds at ~400ms slot time
pub const SHOT_CLOCK_SLOTS: u64 = 13;

/// VRF pending request timeout (seconds) so purged requests cannot deadlock solo matches
pub const VRF_TIMEOUT_SECS: i64 = 180;

/// Maximum members stored in a board's EphemeralPermission (owner + optional authority)
pub const MAX_PERMISSION_MEMBERS: usize = 2;

/// Default MagicBlock ActionArgs escrow index
pub const ACTION_ESCROW_INDEX: u8 = 255;

/// Devnet / Mainnet TEE validator identity (matches MagicBlock PER TEE validator)
pub const TEE_VALIDATOR: Pubkey = pubkey!("MTEWGuqxUpYZGFJQcp8tLN7x5v9BSeoFHYWQQ3n3xzo");

/// XP rewards
pub const XP_WIN_BASE: u64 = 60;
pub const XP_LOSS_BASE: u64 = 20;
pub const XP_PER_HIT: u64 = 15;
pub const XP_PERFECT_BONUS: u64 = 35;
