use anchor_lang::prelude::*;

#[error_code]
pub enum DroneDefenseError {
    #[msg("Invalid tile index; expected 0..=15")]
    InvalidTile,
    #[msg("Drones must occupy 3 distinct tiles on the 4x4 grid")]
    DuplicateDroneTile,
    #[msg("Match is not in the required status for this instruction")]
    InvalidMatchStatus,
    #[msg("Player two has already joined this match")]
    MatchAlreadyFull,
    #[msg("Cannot join a solo match as player two")]
    CannotJoinSoloMatch,
    #[msg("Caller is not a participant in this match")]
    NotMatchParticipant,
    #[msg("Drones have already been placed and locked")]
    BoardAlreadyReady,
    #[msg("It is not this player's turn to fire")]
    NotYourTurn,
    #[msg("Target tile has already been fired at")]
    TileAlreadyShot,
    #[msg("Cannot auto-fire before the 5-second shot clock expires")]
    ShotClockNotExpired,
    #[msg("Invalid or mismatched player board account")]
    InvalidBoardAccount,
    #[msg("Only solo matches can request VRF bot drone placement")]
    NotSoloMatch,
    #[msg("A VRF randomness request is already pending")]
    VrfRequestPending,
    #[msg("No matching pending VRF randomness request")]
    NoPendingVrfRequest,
    #[msg("Invalid VRF oracle queue")]
    InvalidOracleQueue,
    #[msg("Unauthorized caller or invalid session / escrow authority")]
    Unauthorized,
    #[msg("Too many permission members")]
    TooManyPermissionMembers,
    #[msg("Match statistics have already been settled")]
    StatsAlreadyApplied,
}
