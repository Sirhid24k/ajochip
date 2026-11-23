// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

// TapeOut interfaces on X Layer (chain 196), limited to what AjoChip calls.
// Every signature here is exercised against X Layer mainnet state by the fork tests in
// test/fork/. Sources and verification status: docs/TAPEOUT_INTERFACE.md.
// TapeOut publishes no official ABI package; the factory, site store, payment contract and hub
// are upgradeable by their owners, so re-run `pnpm test:fork` before any mainnet transaction.

/// @notice Processor factory (UUPS proxy). One per chain.
interface ITapeOutFactory {
    event CPUCreated(
        address indexed circuits,
        address indexed transistors,
        address indexed creator,
        string name,
        uint256 supply,
        uint256 mintPrice
    );

    /// @dev Number of processors. Processor number `i` is the index in this list (append-only).
    function cpuCount() external view returns (uint256);

    /// @dev Reverts when `i >= cpuCount()`.
    function cpuAt(uint256 i) external view returns (address circuits);

    function isCPU(address circuits) external view returns (bool);

    /// @dev Fee token for `createCPU` and for transistor mints on processors created now.
    function bem() external view returns (address);

    /// @dev In BEM base units (8 decimals), pulled with `transferFrom` by `createCPU`.
    function deployFee() external view returns (uint256);

    function protocolFee() external view returns (uint256);

    /// @dev Declared payable in community ABIs; on X Layer today the fee is BEM, send no value.
    function createCPU(
        string calldata name,
        string calldata symbol,
        string calldata story,
        uint256 transistorSupply,
        uint256 mintPrice
    ) external payable returns (address transistors, address circuits);
}

/// @notice A processor ("circuits" contract): ERC-721 beacon proxy, circuit ids start at 1.
interface ITapeOutCircuits {
    event TapedOut(uint256 indexed circuitId, address indexed author, uint32 gateCount, uint32 nState);

    /// @dev `msg.value` of `tapeout` must equal this exactly (revert "tapeout fee").
    function TAPEOUT_FEE() external view returns (uint256);

    /// @dev Burns one transistor per top-level NAND/LATCH record from the caller, mints the circuit NFT.
    function tapeout(bytes calldata netlist, uint32 nIn, uint32 nOut) external payable returns (uint256 id);

    /// @dev The LAST id assigned (0 on a new processor), despite the name and TAP-02 §6. Verified on a fork.
    function nextId() external view returns (uint256);

    /// @dev Reverts "no circuit" for an unknown id.
    function circuitInfo(uint256 id)
        external
        view
        returns (uint32 nIn, uint32 nOut, uint32 nState, uint32 gateCount);

    /// @dev The TAP-02 netlist bytes exactly as submitted.
    function netlist(uint256 id) external view returns (bytes memory);

    /// @dev Inputs and outputs are bit-packed LSB first. Reverts "has latch: use step" when nState > 0.
    function eval(uint256 id, bytes calldata inputs) external view returns (bytes memory outputs);

    function step(uint256 id, bytes calldata state, bytes calldata inputs)
        external
        view
        returns (bytes memory newState, bytes memory outputs);

    function transistors() external view returns (address);

    function ownerOf(uint256 id) external view returns (address);

    function name() external view returns (string memory);
}

/// @notice A processor's transistor tokens (ERC-1155): id 0 = NAND, id 1 = LATCH.
interface ITapeOutTransistors {
    function NAND() external view returns (uint256);

    function LATCH() external view returns (uint256);

    /// @dev Set by the processor's creator. Unit depends on the processor generation (see the doc).
    function mintPrice() external view returns (uint256);

    /// @dev Charged once per `mint` call. Unit depends on the processor generation (see the doc).
    function protocolFee() external view returns (uint256);

    function mint(uint256 id, uint256 amount) external payable;

    function balanceOf(address account, uint256 id) external view returns (uint256);
}

/// @notice Container opener: one ERC-6551 account ("container") per circuit.
interface ITapeOutOpener {
    /// @dev One-time opening fee in OKB wei.
    function FEE() external view returns (uint256);

    function open(address circuits, uint256 tokenId) external payable;

    /// @dev Deterministic; valid before the container is opened.
    function accountOf(address circuits, uint256 tokenId) external view returns (address container);

    function isOpened(address circuits, uint256 tokenId) external view returns (bool);
}

/// @notice DeWEB site store: files by (container, path), stored in chunks of at most 24,000 bytes.
interface ISiteRegistry {
    function putFile(
        address container,
        string calldata path,
        string calldata contentType,
        bytes32 sha256Hash,
        bytes calldata data
    ) external;

    function appendChunk(address container, string calldata path, uint256 expectIndex, bytes calldata data) external;

    function setFallback(address container, string calldata path) external;

    function fileInfo(address container, string calldata path)
        external
        view
        returns (uint32 size, string memory contentType, bytes32 sha256Hash, uint40 updatedAt, uint256 chunkCount);

    function read(address container, string calldata path) external view returns (bytes memory);

    function pathCount(address container) external view returns (uint256);

    function fallbackPath(address container) external view returns (string memory);
}

/// @notice DeWEB payment contract: activates `<#ID>.2.<processor number>.tape` for a container.
interface IDomainBinding {
    /// @dev OKB wei per 30 days. Read at payment time; it can change.
    function monthlyFee() external view returns (uint256);

    function bind(string calldata name, address container, uint256 months) external payable;

    function isLive(string calldata name, address container) external view returns (bool);

    function isContainerLive(address container) external view returns (bool);
}

/// @notice TapeSend / DeWEB hub (same address on every chain).
interface IDeWebHub {
    event Sent(
        bytes32 indexed to, address indexed from, bytes32 indexed ref, uint256 inboxIndex, uint256 outboxIndex, bytes payload
    );

    /// @dev Caller must hold circuit (circuits, tokenId) and its container must be opened. No fee.
    function send(address circuits, uint256 tokenId, bytes32 to, bytes32 ref, bytes calldata payload)
        external
        returns (uint256 inboxIndex);

    function inboxCount(bytes32 to) external view returns (uint256);

    function endpointOf(address container) external view returns (bytes32);

    function MAX_PAYLOAD() external view returns (uint256);
}
