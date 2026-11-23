// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test, console2} from "forge-std/Test.sol";
import {
    ITapeOutFactory,
    ITapeOutCircuits,
    ITapeOutTransistors,
    ITapeOutOpener,
    ISiteRegistry,
    IDomainBinding,
    IDeWebHub
} from "../../src/interfaces/ITapeOut.sol";
import {XLayerAddresses as X} from "./XLayerAddresses.sol";

interface IERC20 {
    function balanceOf(address) external view returns (uint256);
    function approve(address, uint256) external returns (bool);
}

/// @notice Rehearses every write AjoChip will make to TapeOut, on a local X Layer mainnet fork:
/// create a processor, mint transistors, tape out, eval, open the container, store a file,
/// bind the .tape name and send a TapeSend message. Nothing here is broadcast.
/// It logs what each step costs, so docs/TAPEOUT_INTERFACE.md can quote measured numbers.
contract TapeOutFlowTest is Test {
    ITapeOutFactory internal constant FACTORY = ITapeOutFactory(X.FACTORY);
    ITapeOutOpener internal constant OPENER = ITapeOutOpener(X.OPENER);
    ISiteRegistry internal constant SITES = ISiteRegistry(X.SITE_REGISTRY);
    IDomainBinding internal constant BINDING = IDomainBinding(X.DOMAIN_BINDING);
    IDeWebHub internal constant HUB = IDeWebHub(X.HUB);
    IERC20 internal constant BEM = IERC20(X.BEM);

    // 2 inputs (a = in0, b = in1), 2 outputs. Signals: 0, 1, a=2, b=3.
    //   s4 = NAND(a, b)
    //   s5 = NAND(s4, s4) = a AND b      -> out0 (second-to-last signal)
    //   s6 = NAND(a, a)   = NOT a        -> out1 (last signal)
    bytes internal constant NETLIST = hex"00000002000003" hex"00000004000004" hex"00000002000002";
    uint32 internal constant N_IN = 2;
    uint32 internal constant N_OUT = 2;
    uint256 internal constant NANDS = 3;
    string internal constant PATH = "assets/app.js";

    // A fresh address: the well-known anvil keys carry EIP-7702 delegation code on X Layer mainnet.
    address internal actor = makeAddr("ajochip-fork-rehearsal");

    ITapeOutCircuits internal circuits;
    ITapeOutTransistors internal transistors;
    uint256 internal processorNumber;
    uint256 internal id;
    address internal container;

    function setUp() public {
        vm.createSelectFork("xlayer");
        vm.deal(actor, 1 ether);
        deal(X.BEM, actor, 10e8); // 10 BEM (8 decimals)
    }

    function test_fullFlow_createProcessor_tapeOut_eval_deweb_tapesend() public {
        vm.startPrank(actor, actor);
        _createProcessor();
        _mintTransistors();
        _tapeOut();
        _eval();
        _openContainer();
        _storeFile();
        _bindName();
        bytes32 endpoint = _tapeSend();
        vm.stopPrank();

        // TapeSend from an account that does not hold the circuit is refused.
        vm.expectRevert();
        HUB.send(address(circuits), id, endpoint, bytes32(0), hex"5453020041");
    }

    /// 1. Create a processor. The fee is BEM pulled with transferFrom; no OKB is sent.
    function _createProcessor() internal {
        uint256 deployFee = FACTORY.deployFee();
        processorNumber = FACTORY.cpuCount();
        uint256 bemBefore = BEM.balanceOf(actor);
        BEM.approve(X.FACTORY, deployFee);

        uint256 g = gasleft();
        (address t, address c) = FACTORY.createCPU("AjoChip Rehearsal", "AJOR", "fork rehearsal", 10_000, 0);
        console2.log("gas createCPU             ", g - gasleft());
        console2.log("deployFee (BEM 8dp)       ", deployFee);
        console2.log("processor number          ", processorNumber);

        circuits = ITapeOutCircuits(c);
        transistors = ITapeOutTransistors(t);
        assertEq(bemBefore - BEM.balanceOf(actor), deployFee, "createCPU pulls exactly deployFee in BEM");
        assertEq(FACTORY.cpuCount(), processorNumber + 1, "one processor appended");
        assertEq(FACTORY.cpuAt(processorNumber), c, "processor number = index in the factory list");
        assertTrue(FACTORY.isCPU(c), "registered");
        assertEq(circuits.transistors(), t, "circuits.transistors()");
        assertEq(circuits.nextId(), 0, "nextId() is the last id assigned: 0 on a new processor");
        assertEq(transistors.NAND(), 0, "NAND token id");
        assertEq(transistors.LATCH(), 1, "LATCH token id");
        assertEq(transistors.mintPrice(), 0, "mint price chosen at creation");
    }

    /// 2. Mint NAND transistors. The protocol fee is BEM, charged once per mint call.
    function _mintTransistors() internal {
        uint256 mintFee = transistors.protocolFee();
        uint256 bemBefore = BEM.balanceOf(actor);
        BEM.approve(address(transistors), mintFee);

        uint256 g = gasleft();
        transistors.mint(0, NANDS);
        console2.log("gas mint                  ", g - gasleft());
        console2.log("mint protocolFee (BEM 8dp)", mintFee);

        assertEq(bemBefore - BEM.balanceOf(actor), mintFee, "mint pulls exactly protocolFee in BEM");
        assertEq(transistors.balanceOf(actor, 0), NANDS, "NAND balance");
    }

    /// 3. Tape out. msg.value must equal TAPEOUT_FEE exactly.
    function _tapeOut() internal {
        uint256 fee = circuits.TAPEOUT_FEE();
        vm.expectRevert(bytes("tapeout fee"));
        circuits.tapeout{value: fee + 1}(NETLIST, N_IN, N_OUT);
        vm.expectRevert(bytes("tapeout fee"));
        circuits.tapeout{value: 0}(NETLIST, N_IN, N_OUT);
        // An ill-formed netlist is refused: with no elements the output would be an input.
        vm.expectRevert(bytes("too few signals for outputs"));
        circuits.tapeout{value: fee}(hex"", 1, 1);

        uint256 okbBefore = actor.balance;
        uint256 g = gasleft();
        id = circuits.tapeout{value: fee}(NETLIST, N_IN, N_OUT);
        console2.log("gas tapeout (3 NAND)      ", g - gasleft());
        console2.log("TAPEOUT_FEE (OKB wei)     ", fee);

        assertEq(okbBefore - actor.balance, fee, "tape-out takes exactly TAPEOUT_FEE in OKB");
        assertEq(id, 1, "first circuit id");
        assertEq(circuits.nextId(), 1, "nextId() is the last id assigned, not the next one");
        assertEq(circuits.ownerOf(id), actor, "caller holds the circuit NFT");
        assertEq(transistors.balanceOf(actor, 0), 0, "one NAND burned per NAND record, no approval needed");

        (uint32 nIn, uint32 nOut, uint32 nState, uint32 gateCount) = circuits.circuitInfo(id);
        assertEq(nIn, N_IN);
        assertEq(nOut, N_OUT);
        assertEq(nState, 0);
        assertEq(gateCount, NANDS);
        assertEq(circuits.netlist(id), NETLIST, "netlist stored byte for byte");
    }

    /// 4. eval. Outputs are the last nOut signals in index order, packed LSB first:
    /// byte = out0 | out1 << 1, with out0 = a AND b and out1 = NOT a.
    function _eval() internal view {
        assertEq(circuits.eval(id, hex"00"), hex"02", "a=0 b=0");
        assertEq(circuits.eval(id, hex"01"), hex"00", "a=1 b=0");
        assertEq(circuits.eval(id, hex"02"), hex"02", "a=0 b=1");
        assertEq(circuits.eval(id, hex"03"), hex"01", "a=1 b=1");
    }

    /// 5. Open the circuit's container (one-time fee in OKB).
    function _openContainer() internal {
        container = OPENER.accountOf(address(circuits), id);
        assertFalse(OPENER.isOpened(address(circuits), id), "not opened yet");
        uint256 fee = OPENER.FEE();
        uint256 okbBefore = actor.balance;

        uint256 g = gasleft();
        OPENER.open{value: fee}(address(circuits), id);
        console2.log("gas open container        ", g - gasleft());
        console2.log("opener FEE (OKB wei)      ", fee);

        assertEq(okbBefore - actor.balance, fee, "open takes exactly FEE in OKB");
        assertTrue(OPENER.isOpened(address(circuits), id), "opened");
        assertGt(container.code.length, 0, "container deployed");
    }

    /// 6. DeWEB: store a two-chunk file and read it back. Writes carry no fee, only gas.
    function _storeFile() internal {
        bytes memory chunk0 = _filler(24_000, 1);
        bytes memory chunk1 = _filler(1_000, 2);
        bytes memory whole = bytes.concat(chunk0, chunk1);

        uint256 g = gasleft();
        SITES.putFile(container, PATH, "text/javascript", sha256(whole), chunk0);
        console2.log("gas putFile 24,000 bytes  ", g - gasleft());
        g = gasleft();
        SITES.appendChunk(container, PATH, 1, chunk1);
        console2.log("gas appendChunk 1,000 b   ", g - gasleft());
        g = gasleft();
        SITES.setFallback(container, "index.html");
        console2.log("gas setFallback           ", g - gasleft());

        (uint32 size, string memory contentType, bytes32 storedHash,, uint256 chunkCount) =
            SITES.fileInfo(container, PATH);
        assertEq(size, 25_000, "size");
        assertEq(contentType, "text/javascript");
        assertEq(storedHash, sha256(whole), "declared SHA-256");
        assertEq(chunkCount, 2, "two chunks");
        assertEq(keccak256(SITES.read(container, PATH)), keccak256(whole), "bytes read back");
        assertEq(SITES.pathCount(container), 1);
        assertEq(SITES.fallbackPath(container), "index.html");

        // A chunk above 24,000 bytes is refused.
        bytes memory tooBig = _filler(24_001, 3);
        vm.expectRevert();
        SITES.putFile(container, "too-big.bin", "application/octet-stream", bytes32(0), tooBig);
    }

    /// 7. Activate the name <#ID>.2.<processor number>.tape.
    function _bindName() internal {
        string memory siteName = string.concat(vm.toString(id), ".2.", vm.toString(processorNumber), ".tape");
        uint256 monthlyFee = BINDING.monthlyFee();
        assertFalse(BINDING.isLive(siteName, container), "not live before bind");

        uint256 g = gasleft();
        BINDING.bind{value: monthlyFee}(siteName, container, 1);
        console2.log("gas bind name             ", g - gasleft());
        console2.log("monthlyFee (OKB wei)      ", monthlyFee);
        console2.log("site name                 ", siteName);

        assertTrue(BINDING.isLive(siteName, container), "name live");
        assertTrue(BINDING.isContainerLive(container), "container live");
    }

    /// 8. TapeSend: a public message from this circuit to its own endpoint. No fee.
    function _tapeSend() internal returns (bytes32 endpoint) {
        endpoint = bytes32((uint256(X.CHAIN_ID) << 160) | uint256(uint160(container)));
        assertEq(HUB.endpointOf(container), endpoint, "endpoint = uint32(0) || uint64(chainId) || container");
        bytes memory payload =
            bytes.concat(hex"54530200", bytes('{"v":1,"kind":"message","subject":"hi","body":"ajo"}'));
        uint256 inboxBefore = HUB.inboxCount(endpoint);

        uint256 g = gasleft();
        uint256 index = HUB.send(address(circuits), id, endpoint, bytes32(0), payload);
        console2.log("gas TapeSend send         ", g - gasleft());
        console2.log("TapeSend payload bytes    ", payload.length);

        assertEq(index, inboxBefore, "inbox index");
        assertEq(HUB.inboxCount(endpoint), inboxBefore + 1, "one entry appended");
    }

    /// Non-repeating filler, so chunk storage is not flattered by zero bytes.
    function _filler(uint256 n, uint256 seed) internal pure returns (bytes memory out) {
        out = new bytes(n);
        bytes32 h = keccak256(abi.encode(seed));
        for (uint256 i = 0; i < n; i++) {
            if (i % 32 == 0) h = keccak256(abi.encode(h));
            out[i] = h[i % 32];
        }
    }
}
