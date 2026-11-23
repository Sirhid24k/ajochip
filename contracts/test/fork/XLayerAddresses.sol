// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @notice X Layer mainnet (chain 196) addresses used by the fork tests.
/// Sources: docs/TAPEOUT_INTERFACE.md §1. Each one is checked for code by TapeOutSmoke.t.sol.
library XLayerAddresses {
    uint256 internal constant CHAIN_ID = 196;

    // TapeOut core
    address internal constant FACTORY = 0x1f09DAeFA827f02CBb40967cc91b259763760761;
    address internal constant CIRCUIT_BEACON = 0xf70d1ed4f62CF3780157B0b421b7E2F45bD0991C;
    address internal constant CIRCUIT_IMPL = 0x977f217887E085D298Cb3819cDAD5A0ee35F29B2;
    address internal constant BEM = 0x60e62Efa9405d6873C5deaBD4E6CC91c25363952;

    // Containers, DeWEB, TapeSend
    address internal constant OPENER = 0x536adD8F30f03b69f6fbF29d425A816A0dC50106;
    address internal constant SITE_REGISTRY = 0xd6EFb7adCc9c83dC4924Ad56f6a8E4e969b9ADB6;
    address internal constant DOMAIN_BINDING = 0x68809Fd2fb343aA57D0aeB7f33Defe477c9666f9;
    address internal constant HUB = 0xe61A9C7213a6Aa616C246a2B569e555B417b25ee;

    // Tokens
    address internal constant USDT0 = 0x779Ded0c9e1022225f8E0630b35a9b54bE713736;

    // Reference processors (other teams' or TapeOut's own; read-only)
    /// @dev Processor number 0, "OnlyTestXLayer". Circuit #1 is a 4-NAND XOR.
    address internal constant CPU0 = 0x839bdD6fa7A66416A609A735e11DE5411B98574e;
    /// @dev Processor number 272, Fusebox's "OrderGuard". Circuit #21 is the 2-NAND Repeat Guard.
    address internal constant ORDER_GUARD = 0x57F319CF056F72F48cF1dbb670F2A3DB007Aa355;
}
