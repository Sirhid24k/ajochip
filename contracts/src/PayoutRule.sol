// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @title AjoChip payout rule: Solidity mirror of the TapeOut circuit
/// @notice Normative text: docs/CIRCUIT_SPEC.md. The TypeScript reference is circuit/src/rule.ts.
///         This library, the reference and the on-chain circuit must agree on all 256 inputs
///         (circuit/vectors/payout.json). The circle contract moves money only when this mirror
///         and the circuit's `eval` return the same decision.
library PayoutRule {
    // Input bits. Bit i of `bits` is bit i of the single `eval` input byte (LSB first, TAP-02 §5).
    /// @dev b0: the circle has started and is not finished, cancelled or dissolved.
    uint8 internal constant ACTIVE = 1 << 0;
    /// @dev b1: the round being claimed is the current round.
    uint8 internal constant SLOT_MATCH = 1 << 1;
    /// @dev b2: the round being claimed has not been paid out.
    uint8 internal constant NOT_PAID = 1 << 2;
    /// @dev b3: every member's contribution for the current round is in.
    uint8 internal constant ALL_PAID = 1 << 3;
    /// @dev b4: the current round's due date plus the grace period has passed.
    uint8 internal constant GRACE_OVER = 1 << 4;
    /// @dev b5: every member who has not paid the current round has at least one contribution of collateral.
    uint8 internal constant SHORTFALL_COVERED = 1 << 5;
    /// @dev b6: the recipient's locked collateral is at its required level.
    uint8 internal constant COLLATERAL_OK = 1 << 6;
    /// @dev b7: the recipient has paid the current round and has no uncured missed rounds.
    uint8 internal constant NOT_DEFAULTER = 1 << 7;

    /// @dev PAY needs b0, b1, b2, b3, b6, b7; it ignores b4 and b5.
    uint8 internal constant PAY_MASK = 0xCF;
    /// @dev USE_COLLATERAL needs every bit set except b3 (ALL_PAID), which must be clear.
    uint8 internal constant USE_COLLATERAL_PATTERN = 0xF7;

    // Output byte of the circuit's `eval`: PAY in bit 0, USE_COLLATERAL in bit 1. 0x03 never occurs.
    uint8 internal constant OUTPUT_HOLD = 0x00;
    uint8 internal constant OUTPUT_PAY = 0x01;
    uint8 internal constant OUTPUT_USE_COLLATERAL = 0x02;

    uint32 internal constant N_IN = 8;
    uint32 internal constant N_OUT = 2;

    /// @notice The payout rule.
    ///   PAY            = b0·b1·b2·b3·b6·b7
    ///   USE_COLLATERAL = b0·b1·b2·¬b3·b4·b5·b6·b7
    ///   HOLD           = neither
    /// @return pay release the pot: every contribution is in
    /// @return useCollateral cover the missing contributions from the defaulters' collateral, then release the pot
    function decide(uint8 bits) internal pure returns (bool pay, bool useCollateral) {
        pay = bits & PAY_MASK == PAY_MASK;
        useCollateral = bits == USE_COLLATERAL_PATTERN;
    }

    /// @notice Packs the eight flags into the input byte: `b0 | b1 << 1 | … | b7 << 7`.
    function pack(
        bool active,
        bool slotMatch,
        bool notPaid,
        bool allPaid,
        bool graceOver,
        bool shortfallCovered,
        bool collateralOk,
        bool notDefaulter
    ) internal pure returns (uint8 bits) {
        if (active) bits |= ACTIVE;
        if (slotMatch) bits |= SLOT_MATCH;
        if (notPaid) bits |= NOT_PAID;
        if (allPaid) bits |= ALL_PAID;
        if (graceOver) bits |= GRACE_OVER;
        if (shortfallCovered) bits |= SHORTFALL_COVERED;
        if (collateralOk) bits |= COLLATERAL_OK;
        if (notDefaulter) bits |= NOT_DEFAULTER;
    }

    /// @notice The byte the circuit's `eval` returns for `bits`.
    function expectedOutput(uint8 bits) internal pure returns (uint8 out) {
        (bool pay, bool useCollateral) = decide(bits);
        if (pay) out |= OUTPUT_PAY;
        if (useCollateral) out |= OUTPUT_USE_COLLATERAL;
    }
}
