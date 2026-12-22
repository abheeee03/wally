use anchor_lang::prelude::*;

use crate::constants::{DRONES_PER_SIDE, FULL_BOARD_MASK, TOTAL_TILES};
use crate::errors::DroneDefenseError;

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace, Debug)]
pub enum MatchStatus {
    Waiting,
    Placing,
    InProgress,
    Finished,
}

#[account]
#[derive(InitSpace)]
pub struct MatchState {
    pub match_id: u64,
    pub player_one: Pubkey,
    pub player_two: Pubkey,
    pub is_solo: bool,
    pub turn: u8,
    pub status: MatchStatus,
    pub p1_shots_bitmap: u16,
    pub p2_shots_bitmap: u16,
    pub p1_hits_bitmap: u16,
    pub p2_hits_bitmap: u16,
    pub p1_hits_count: u8,
    pub p2_hits_count: u8,
    pub p1_drones_revealed: u16,
    pub p2_drones_revealed: u16,
    pub turn_deadline_slot: u64,
    pub winner: Option<Pubkey>,
    pub vrf_next_nonce: u64,
    pub vrf_pending_nonce: u64,
    pub vrf_pending_since: i64,
    pub stats_applied: bool,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct PlayerBoard {
    pub match_id: u64,
    pub owner: Pubkey,
    pub drones_bitmap: u16,
    pub is_ready: bool,
    pub revealed_at_end: bool,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct WallyPlayer {
    pub wallet: Pubkey,
    pub xp: u64,
    pub wins: u32,
    pub losses: u32,
    pub current_streak: u16,
    pub best_streak: u16,
    pub drones_destroyed: u32,
    pub matches_played: u32,
    pub bump: u8,
}

pub fn has_bit(bitmap: u16, tile: u8) -> bool {
    if tile >= TOTAL_TILES {
        return false;
    }
    (bitmap & (1u16 << tile)) != 0
}

pub fn set_bit(bitmap: u16, tile: u8) -> u16 {
    if tile >= TOTAL_TILES {
        return bitmap;
    }
    (bitmap | (1u16 << tile)) & FULL_BOARD_MASK
}

pub fn encode_drone_tiles(tiles: [u8; 3]) -> Result<u16> {
    let mut bitmap = 0u16;
    for tile in tiles {
        require!(tile < TOTAL_TILES, DroneDefenseError::InvalidTile);
        require!(!has_bit(bitmap, tile), DroneDefenseError::DuplicateDroneTile);
        bitmap = set_bit(bitmap, tile);
    }
    require!(
        bitmap.count_ones() == DRONES_PER_SIDE as u32,
        DroneDefenseError::DuplicateDroneTile
    );
    Ok(bitmap)
}

/// Derive 3 distinct tile indices in `0..=15` from a 32-byte VRF seed using partial Fisher-Yates.
pub fn derive_drones_from_randomness(randomness: &[u8; 32]) -> u16 {
    let mut pool: [u8; 16] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
    for step in 0..3usize {
        let off = step * 4;
        let sample = u32::from_le_bytes([
            randomness[off],
            randomness[off + 1],
            randomness[off + 2],
            randomness[off + 3],
        ]);
        let rem = (TOTAL_TILES as usize) - step;
        let swap_idx = step + ((sample as usize) % rem);
        pool.swap(step, swap_idx);
    }
    (1u16 << pool[0]) | (1u16 << pool[1]) | (1u16 << pool[2])
}

/// Pick the first unshot tile deterministically shifted by `entropy` (used for timeout auto-fire & solo bot turn).
pub fn pick_unshot_tile(shots_bitmap: u16, entropy: u64) -> Option<u8> {
    let remaining_count = TOTAL_TILES as u32 - (shots_bitmap & FULL_BOARD_MASK).count_ones();
    if remaining_count == 0 {
        return None;
    }
    let target_offset = (entropy % remaining_count as u64) as u32;
    let mut seen = 0u32;
    for tile in 0..TOTAL_TILES {
        if !has_bit(shots_bitmap, tile) {
            if seen == target_offset {
                return Some(tile);
            }
            seen += 1;
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn encodes_three_distinct_tiles() {
        let mask = encode_drone_tiles([0, 5, 15]).unwrap();
        assert_eq!(mask.count_ones(), 3);
        assert!(has_bit(mask, 0));
        assert!(has_bit(mask, 5));
        assert!(has_bit(mask, 15));
        assert!(!has_bit(mask, 4));
    }

    #[test]
    fn rejects_duplicate_or_out_of_bounds_tiles() {
        assert!(encode_drone_tiles([1, 1, 2]).is_err());
        assert!(encode_drone_tiles([0, 15, 16]).is_err());
    }

    #[test]
    fn vrf_derives_three_unique_tiles_within_grid() {
        for seed_byte in [0u8, 1, 7, 42, 99, 255] {
            let mut rnd = [seed_byte; 32];
            rnd[4] = seed_byte.wrapping_mul(3).wrapping_add(5);
            rnd[8] = seed_byte.wrapping_mul(7).wrapping_add(11);
            let mask = derive_drones_from_randomness(&rnd);
            assert_eq!(mask.count_ones(), 3);
        }
    }

    #[test]
    fn pick_unshot_tile_skips_already_shot_tiles() {
        let mut shots = 0u16;
        for t in 0..15 {
            shots = set_bit(shots, t);
        }
        assert_eq!(pick_unshot_tile(shots, 12345), Some(15));
        shots = set_bit(shots, 15);
        assert_eq!(pick_unshot_tile(shots, 0), None);
    }
}
