// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test, console2} from "forge-std/Test.sol";
import {ITapeOutFactory, ITapeOutCircuits, ITapeOutOpener, IDomainBinding, IDeWebHub} from
    "../../src/interfaces/ITapeOut.sol";
import {XLayerAddresses as X} from "./XLayerAddresses.sol";

interface IERC20Meta {
    function symbol() external view returns (string memory);
    function decimals() external view returns (uint8);
}

interface IBeacon {
    function implementation() external view returns (address);
}

/// @notice Read-only smoke test against an X Layer mainnet fork. Nothing here is broadcast.
/// Run: pnpm test:fork   (uses XLAYER_RPC_URL, default https://rpc.xlayer.tech)
contract TapeOutSmokeTest is Test {
    ITapeOutFactory internal constant FACTORY = ITapeOutFactory(X.FACTORY);

    function setUp() public {
        vm.createSelectFork("xlayer");
    }

    function test_chainIsXLayer() public view {
        assertEq(block.chainid, X.CHAIN_ID, "chain id");
    }

    /// The factory is real: it has code, lists processors, and knows the reference ones by number.
    function test_factoryIsRealAndListsProcessors() public view {
        assertGt(X.FACTORY.code.length, 0, "factory has code");
        uint256 count = FACTORY.cpuCount();
        assertGt(count, 272, "at least 273 processors");
        assertEq(FACTORY.cpuAt(0), X.CPU0, "processor number 0");
        assertEq(FACTORY.cpuAt(272), X.ORDER_GUARD, "processor number 272");
        assertTrue(FACTORY.isCPU(X.CPU0), "CPU0 registered");
        assertTrue(FACTORY.isCPU(X.ORDER_GUARD), "OrderGuard registered");
        assertFalse(FACTORY.isCPU(address(this)), "random address is not a processor");
        assertEq(FACTORY.bem(), X.BEM, "fee token");
        assertEq(IBeacon(X.CIRCUIT_BEACON).implementation(), X.CIRCUIT_IMPL, "circuit implementation");
        console2.log("cpuCount", count);
        console2.log("deployFee (BEM, 8 dp)", FACTORY.deployFee());
    }

    /// Processor 0, circuit #1: 2 inputs, 1 output, 4 NAND = XOR. Pins the netlist bytes and the
    /// LSB-first bit packing of TAP-02 §5 on X Layer.
    function test_evalXorOnProcessor0() public view {
        ITapeOutCircuits cpu = ITapeOutCircuits(X.CPU0);
        (uint32 nIn, uint32 nOut, uint32 nState, uint32 gateCount) = cpu.circuitInfo(1);
        assertEq(nIn, 2, "nIn");
        assertEq(nOut, 1, "nOut");
        assertEq(nState, 0, "combinational");
        assertEq(gateCount, 4, "4 NAND");

        // NAND(2,3)=s4  NAND(2,4)=s5  NAND(3,4)=s6  NAND(5,6)=s7 (output)
        assertEq(cpu.netlist(1), hex"00000002000003000000020000040000000300000400000005000006", "netlist bytes");

        // input bit i = (inputs[i >> 3] >> (i & 7)) & 1; in0 is the least significant bit
        bytes1[4] memory want = [bytes1(0x00), 0x01, 0x01, 0x00];
        for (uint8 v = 0; v < 4; v++) {
            bytes memory out = cpu.eval(1, abi.encodePacked(v));
            assertEq(out.length, 1, "one output byte");
            assertEq(out[0], want[v], "XOR truth table");
        }
    }

    /// Fusebox's Repeat Guard (OrderGuard #21): out = NOT repeat OR cleared; bit 0 = repeat, bit 1 = cleared.
    /// Asymmetric in its inputs, so it also proves which input is bit 0.
    function test_evalRepeatGuardOnOrderGuard() public view {
        ITapeOutCircuits cpu = ITapeOutCircuits(X.ORDER_GUARD);
        (uint32 nIn, uint32 nOut, uint32 nState, uint32 gateCount) = cpu.circuitInfo(21);
        assertEq(nIn, 2);
        assertEq(nOut, 1);
        assertEq(nState, 0);
        assertEq(gateCount, 2);
        assertEq(cpu.netlist(21), hex"0000000300000300000002000004", "NAND(3,3)=s4, NAND(2,4)=s5");

        assertEq(cpu.eval(21, hex"00"), hex"01", "first payment passes");
        assertEq(cpu.eval(21, hex"01"), hex"00", "repeat blocked");
        assertEq(cpu.eval(21, hex"02"), hex"01", "cleared, not a repeat");
        assertEq(cpu.eval(21, hex"03"), hex"01", "repeat but cleared");
    }

    /// Lenient input read (TAP-02 §5): missing bytes read as 0, padding bits and extra bytes are ignored.
    function test_evalInputPaddingIsIgnored() public view {
        ITapeOutCircuits cpu = ITapeOutCircuits(X.ORDER_GUARD);
        assertEq(cpu.eval(21, hex""), hex"01", "empty input reads as all zero");
        assertEq(cpu.eval(21, hex"fd"), hex"00", "bits above nIn are ignored (0xfd -> repeat=1, cleared=0)");
        assertEq(cpu.eval(21, hex"01ff"), hex"00", "extra bytes are ignored");
    }

    /// eval gas on real circuits, including the cold call overhead from this contract.
    function test_evalGas() public view {
        ITapeOutCircuits cpu = ITapeOutCircuits(X.ORDER_GUARD);
        uint256 g = gasleft();
        cpu.eval(21, hex"01");
        uint256 gas2 = g - gasleft();
        g = gasleft();
        cpu.eval(15, hex"0a0a32"); // Fusebox Daily Cap, 24 inputs, 108 NAND
        uint256 gas108 = g - gasleft();
        console2.log("eval gas, 2 NAND (cold)", gas2);
        console2.log("eval gas, 108 NAND (processor warm)", gas108);
        assertLt(gas2, 100_000, "tiny circuit stays cheap");
        assertLt(gas108, 500_000, "108 NAND stays under 0.5M gas");
    }

    /// Candidate addresses from progress.md: code exists; USDT0 symbol and decimals.
    function test_candidateAddresses() public view {
        assertGt(X.USDT0.code.length, 0, "USDT0 has code");
        assertEq(IERC20Meta(X.USDT0).decimals(), 6, "USDT0 decimals");
        assertEq(IERC20Meta(X.USDT0).symbol(), unicode"USD₮0", "USDT0 symbol");

        assertEq(IERC20Meta(X.BEM).decimals(), 8, "BEM decimals");
        assertEq(IERC20Meta(X.BEM).symbol(), "BEM", "BEM symbol");

        assertGt(X.OPENER.code.length, 0, "opener has code");
        assertGt(X.SITE_REGISTRY.code.length, 0, "site registry has code");
        assertGt(X.DOMAIN_BINDING.code.length, 0, "domain binding has code");
        assertGt(X.HUB.code.length, 0, "hub has code");
        assertEq(IDeWebHub(X.HUB).MAX_PAYLOAD(), 16_000, "hub payload limit");
    }

    /// Fees that are read from the chain. Logged, with loose upper bounds so a large change is noticed.
    function test_feesAreReadable() public view {
        uint256 tapeoutFee = ITapeOutCircuits(X.ORDER_GUARD).TAPEOUT_FEE();
        uint256 openFee = ITapeOutOpener(X.OPENER).FEE();
        uint256 monthlyFee = IDomainBinding(X.DOMAIN_BINDING).monthlyFee();
        console2.log("TAPEOUT_FEE (OKB wei)", tapeoutFee);
        console2.log("opener FEE (OKB wei)", openFee);
        console2.log("monthlyFee (OKB wei)", monthlyFee);
        assertLe(tapeoutFee, 0.01 ether, "tape-out fee");
        assertLe(openFee, 0.2 ether, "container opening fee");
        assertLe(monthlyFee, 0.2 ether, "name fee per 30 days");
    }
}
