# TapeOut on X Layer: verified interface

How AjoChip calls TapeOut, DeWEB and TapeSend on X Layer mainnet (chain ID 196). Every later session builds on this file. Written in session 01, 2026-11-23.

**Rule:** a fact marked **Unverified** must not be used for a mainnet transaction. Re-run `pnpm test:fork` before any mainnet transaction: the factory, site store, payment contract and hub are upgradeable, and two of them have already changed since their specs were written (§1.3).

## How facts are marked

| Mark | Meaning |
|---|---|
| **Verified [live]** | Read-only `cast call` / `eth_getStorageAt` against `https://rpc.xlayer.tech`, blocks 76,651,307–76,651,876, 2026-11-23. Nothing was signed or sent. |
| **Verified [fork]** | Asserted by `contracts/test/fork/TapeOutSmoke.t.sol` (read-only) or `contracts/test/fork/TapeOutFlow.t.sol` (writes, simulated on a local fork of X Layer mainnet; never broadcast). Both pass as of 2026-11-23. |
| **Verified [spec]** | Stated by an official TapeOut document, with file and line. A spec is what the authors say, so facts that matter also carry a [live] or [fork] mark. |
| **Unverified** | Reported by another team's repo or inferred. Source given. |

Sources, read at these commits:

| Short name | Repo | Commit |
|---|---|---|
| TAP-02, TAP-10 | `TapeOutProtocol/TAPs`, `TAPs/TAP-02.md`, `TAPs/TAP-10.md` | `527477e` (2026-11-10) |
| TapeKit | `TapeOutProtocol/TapeKit` (`SPEC.md`, `README.md`, `kernel/`, `send/`) | `37c617e` (2026-10-22) |
| CircuitWill | `Tolex081/circuitwill` | `e5e65b9` |
| Fusebox | `0xdopewilly/fusebox` | `43b981a` |
| Tape Pool | `TapePool/TapePool-Dapp` | `9d109b1` |
| Evergate | `ezekiel6262/evergate` | `8c0992c` |
| TapeScope | `Tiannuryadins/tapescope` | `0600c14` |
| x402 PR | `Fizzl13/x402-doctor` PR #428, `scripts/deweb-xlayer.mjs` | diff fetched 2026-11-23 |

---

## 1. Contracts

### 1.1 Chain

| Fact | Value | Status |
|---|---|---|
| Chain ID | 196 (`eth_chainId` = `0xc4`) | Verified [live] [fork] |
| RPC | `https://rpc.xlayer.tech` | Verified [live] |
| Other public RPCs | `https://xlayerrpc.okx.com`, `https://xlayer.drpc.org`, `https://196.rpc.thirdweb.com` | Verified [spec] TapeKit `kernel/src/config.js:115-120`; not called by us |
| Native coin | OKB, 18 decimals | Verified [spec] `config.js:102` |
| Block gas limit | 210,000,000 | Verified [live] `eth_getBlockByNumber` |
| Gas price | base fee 0.02 gwei (20,000,000 wei); `eth_gasPrice` 20,000,001 wei | Verified [live] |
| L1 data fee | 0 (`GasPriceOracle` `0x4200…000F`: `baseFeeScalar` 0, `blobBaseFeeScalar` 0, `getL1Fee` of 1,000 bytes = 0; a recent receipt shows `l1Fee` 0) | Verified [live] |
| EVM version | Cancun opcodes accepted (`TLOAD`, `MCOPY` probed with `eth_call`) | Verified [live] |
| `eth_getLogs` range on public RPCs | about 100 blocks | Unverified (TapeScope `BUILD-TRANSCRIPT.md:98-100`) |
| Explorer | `https://www.oklink.com/xlayer/address/<addr>` | Unverified (Evergate `lib/chain.ts:8`) |

### 1.2 Addresses on X Layer

| Contract | Address | Status |
|---|---|---|
| Processor factory (UUPS proxy) | `0x1f09DAeFA827f02CBb40967cc91b259763760761` | Verified [spec] TAP-10 Deployments `TAP-10.md:964`; [live] code, `cpuCount()` = 442; [fork] |
| Circuit beacon | `0xf70d1ed4f62CF3780157B0b421b7E2F45bD0991C` | Verified [spec] `TAP-10.md:966`; [live] `owner()` = `0x0` (processors frozen) |
| Circuit implementation | `0x977f217887E085D298Cb3819cDAD5A0ee35F29B2` | Verified [spec] `TAP-10.md:967`; [live] [fork] `beacon.implementation()` |
| BEM (fee token, 8 decimals) | `0x60e62Efa9405d6873C5deaBD4E6CC91c25363952` | Verified [live] `factory.bem()`, `symbol()` = `BEM`, `decimals()` = 8; [fork] |
| Container opener | `0x536adD8F30f03b69f6fbF29d425A816A0dC50106` | Verified [spec] `TAP-10.md:969`; [live] `FEE()`; [fork] |
| ERC-6551 registry | `0x000000006551c19487814612e58FE06813775758` | Verified [spec] `TAP-10.md:970`; not called directly |
| Site store `SiteRegistry` (UUPS proxy) | `0xd6EFb7adCc9c83dC4924Ad56f6a8E4e969b9ADB6` | Verified [spec] `TAP-10.md:973`; [live] implementation slot = `0xa85c4143…a45f` (matches the spec's accepted list); [fork] |
| Payment contract `DomainBinding` (UUPS proxy) | `0x68809Fd2fb343aA57D0aeB7f33Defe477c9666f9` | Verified [spec] `TAP-10.md:975`; [live] implementation slot = `0x5eBF29b8…47Df` (matches); [fork] |
| DeWEB / TapeSend hub (proxy) | `0xe61A9C7213a6Aa616C246a2B569e555B417b25ee` | Verified [spec] `TAP-10.md:984`; [live] code, `factory()` = our factory; [fork] |
| USDT0 | `0x779Ded0c9e1022225f8E0630b35a9b54bE713736` | Verified [live] [fork]: code exists (proxy), `symbol()` = `USD₮0`, `decimals()` = **6** |

Reference processors (other teams'; read-only use):

| Processor | Number | Address | Status |
|---|---|---|---|
| `OnlyTestXLayer` (TapeOut's own) | 0 | `0x839bdD6fa7A66416A609A735e11DE5411B98574e` | Verified [live] [fork] `cpuAt(0)` |
| `OrderGuard` (Fusebox) | 272 | `0x57F319CF056F72F48cF1dbb670F2A3DB007Aa355` | Verified [live] [fork] `cpuAt(272)` |
| `Tape Pool Policy` | 382 | `0xdc76f123838b5398A173D215a2c8338Ad189C9a8` | Verified [live] `cpuAt(382)` |

### 1.3 Upgradeability and drift (read this before trusting anything)

| Fact | Status |
|---|---|
| Existing processors are frozen: the circuit beacon has no owner, so the code behind every processor (`eval`, `netlist`, `tapeout`) can no longer be changed. | Verified [live] `beacon.owner()` = `0x0`; [spec] TapeKit `README.md:259` (frozen 2026-10-22) |
| The factory is **not sealed** and still upgradeable (`isSealed()` = 0, owner `0xB3D85b42…3138`). It can change fees and the processor-number table. | Verified [live] |
| The factory implementation is now `0x336e9F0F4c3fEe7C8c803377e4DEA00293f4ae2a`. TAP-10 lists `0x74956236…d17b` and TapeKit pins `0xb41c1e76…293d`. It has been upgraded at least twice since the specs. | Verified [live] ERC-1967 slot vs `TAP-10.md:965`, `config.js:107` |
| The hub implementation is now `0xf6b86f44bd039bacc8d3670971d556202d579261`. TAP-10 and `@tapekit/send` accept only `0xdCC57797…F9C6` on X Layer, so the reference TapeSend client at TapeKit `37c617e` would report `hub-changed`. The hub is not sealed (`isSealed()` = 0, owner `0x571d447f…aF15`). | Verified [live] ERC-1967 slot vs `TAP-10.md:996`, `send/module/src/chain.js:76` |
| The site store and payment contract are upgradeable proxies; their implementations still match the spec today. | Verified [live] |
| TapeOut, TapeKit and TapeSend are unaudited. | Verified [spec] TapeKit `README.md:256-258` |

Consequence for AjoChip: the circle contract records the circuit's netlist hash at deploy time and evaluates a Solidity mirror of the rule, paying only when both agree (README). Frozen processors make the on-chain `eval` stable; the mirror covers the rest.

### 1.4 Listing processors

`factory.cpuCount() → uint256`, `factory.cpuAt(uint256 i) → address` (reverts when `i ≥ cpuCount()`), `factory.isCPU(address) → bool`. The **processor number** is the index `i`, starts at 0, append-only. Verified [spec] `TAP-10.md:1045`, `TAP-02.md:138`; [fork] `test_factoryIsRealAndListsProcessors`, and `TapeOutFlow` shows a new processor gets number `cpuCount()` (before creation).

### 1.5 Processor ABI

The Solidity interfaces are in `contracts/src/interfaces/ITapeOut.sol`. All of the following are Verified [fork] on X Layer (called with asserted results); selectors are Verified [spec] `TAP-02.md:126-136`.

| Function | Selector | Notes |
|---|---|---|
| `eval(uint256 id, bytes inputs) view → bytes` | `0x934d06ea` | One beat of a combinational circuit. Reverts `has latch: use step` when `nState > 0` ([spec] only; we use no latches). |
| `step(uint256 id, bytes state, bytes inputs) view → (bytes newState, bytes outputs)` | `0xe8281a1a` | For circuits with LATCH. **Not exercised by us** (Unverified on X Layer by this repo; Fusebox asserts it on a fork, `XLayerFork.t.sol:187-189`). AjoChip's rule is combinational and does not need it. |
| `circuitInfo(uint256 id) view → (uint32 nIn, uint32 nOut, uint32 nState, uint32 gateCount)` | `0x084d60f1` | Reverts `no circuit` for an unknown id ([spec]). |
| `netlist(uint256 id) view → bytes` | `0x3fc4be56` | Returns the submitted bytes exactly ([fork] round trip). |
| `tapeout(bytes netlist, uint32 nIn, uint32 nOut) payable → uint256 id` | `0x7bd3ac1d` | §2. |
| `TAPEOUT_FEE() view → uint256` | | 1,300,000,000,000,000 wei = **0.0013 OKB** ([live] on processors 0 and 272; [fork] on a new one). |
| `nextId() view → uint256` | `0x61b8ce8c` | **The last id assigned, not the next one.** 0 on a new processor, 1 after the first tape-out ([fork]). TAP-02 §6 says "the id the next taped-out circuit will get"; on X Layer that is wrong. The next id is `nextId() + 1`. |
| `transistors() view → address` | | The processor's ERC-1155 transistor contract ([fork]). |
| `ownerOf(uint256 id) view → address` | | ERC-721. The tape-out caller owns the circuit ([fork]). |
| `name() view → string` | | Display only; not unique ([spec] `TAP-10.md:172`). |
| `event TapedOut(uint256 indexed circuitId, address indexed author, uint32 gateCount, uint32 nState)` | | Unverified (Fusebox `ITapeout.sol`, x402 PR line 281). Our test takes the id from the return value instead. |

Circuit ids start at 1 within each processor ([fork]: first tape-out returned 1).

---

## 2. Tape-out

### 2.1 Flow (own processor), every step Verified [fork] in `TapeOutFlow.t.sol`

1. **Create the processor.** `BEM.approve(factory, deployFee)`, then `factory.createCPU(name, symbol, story, transistorSupply, mintPrice)` with **no OKB value**. It pulls exactly `factory.deployFee()` = 10,000,000 base units = **0.1 BEM** and returns `(transistors, circuits)`. `mintPrice` is the creator's own price per transistor; we use 0. Gas 651,332.
2. **Mint transistors.** `BEM.approve(transistors, protocolFee)`, then `transistors.mint(0, nandCount)` with no OKB value. It pulls exactly `transistors.protocolFee()` = 1,000,000 base units = **0.01 BEM, once per mint call** whatever the amount (ours: 3 NAND; CircuitWill measured the same fee for 1 and for 845, `docs/TAPEOUT_INTERFACE.md:70-72`). Token ids: `NAND()` = 0, `LATCH()` = 1. Gas 126,305.
3. **Tape out.** `circuits.tapeout{value: TAPEOUT_FEE()}(netlist, nIn, nOut)` returns the circuit id. `msg.value` must equal the fee exactly: one wei more, or zero, reverts `tapeout fee`. It burns one NAND transistor per NAND record from the caller, with no approval, and mints the circuit NFT to the caller. An ill-formed netlist reverts with the TAP-02 reason (we assert `too few signals for outputs`). Gas 229,413 for 3 NAND.

Which component tokens are burned: the processor's own ERC-1155 transistors, id 0 (NAND) and id 1 (LATCH), one per top-level record; gates reached through REF are not burned again ([spec] `TAP-02.md:136`). They come from `transistors.mint` on the same processor. There is no separate component token to buy on a market: what you need is **BEM** (for a new processor) or **OKB** (on an older processor, §2.3).

### 2.2 Cost of taping out the payout circuit on our own processor

| Item | Cost | Status |
|---|---|---|
| `createCPU` | 0.1 BEM | Verified [fork] [live] `deployFee()` |
| One `mint` call for all NANDs | 0.01 BEM | Verified [fork] |
| `tapeout` | 0.0013 OKB | Verified [fork] [live] |
| Gas for the three transactions | about 1.0–1.3M gas ≈ 0.00003 OKB at 0.02 gwei | Verified [fork] (gas), [live] (price) |
| **Total** | **0.11 BEM + about 0.0014 OKB** | |

Fees are read from the chain at run time (`deployFee()`, `protocolFee()`, `TAPEOUT_FEE()`); scripts must not hard-code them. The factory owner can change them.

Where BEM comes from: **Unverified.** BEM on X Layer is a LayerZero OFT (Tape Pool `test/spike/XLayerBase.sol:12`), total supply about 16,120 BEM ([live]). No source we read says where to buy it on X Layer. See Human TODOs in `progress.md`.

### 2.3 Alternative: tape out on an existing processor

Anyone can mint transistors on someone else's processor and tape out there. On processors created before the BEM change the fees are in OKB: `mint{value: mintPrice × amount + protocolFee}(id, amount)`.

| Processor | `mintPrice` | `protocolFee` | Status |
|---|---|---|---|
| OrderGuard (272) | 0.0001 OKB per transistor | 0.00066 OKB per mint call | Verified [live] |
| Tape Pool Policy (382) | 0.00001 OKB | 0.00066 OKB | Verified [live] |

This needs no BEM (a 30-NAND circuit on OrderGuard ≈ 0.003 + 0.00066 + 0.0013 ≈ 0.005 OKB), but the processor's name, number and `mintPrice` belong to another team, and the DeWEB name would be `<id>.2.272.tape`. The OKB-priced mint path was **not exercised by our tests** (Unverified by us; Fusebox did it on mainnet, `docs/V2-REPEAT-GUARD.md:12-13`). Session 04 decides.

### 2.4 Contradictions between sources, resolved

| Question | Resolution |
|---|---|
| Is the `createCPU` fee OKB or BEM? The x402 PR (27 Oct) and Tape Pool send OKB; Evergate and CircuitWill (Nov) say BEM. | **BEM today.** Verified [fork]: zero OKB value, BEM balance drops by `deployFee()`. The factory was upgraded in between (§1.3). |
| Mint fee on a new processor: OKB or BEM? | **BEM** on processors created now. Verified [fork]. Older processors still charge OKB (§2.3). |
| `nextId()`: next or last? | **Last assigned.** Verified [fork]. |
| Does `tapeout` return the id? | Yes. Verified [fork]. |

---

## 3. TAP-02: netlist format and bit order

Source: `TAPs/TAP-02.md` (status Draft). TAP-02 states its test cases apply to BNB Smart Chain only and that it has not compared the X Layer contracts with its text (`TAP-02.md:206`). The parts AjoChip uses are therefore re-verified on X Layer below.

### 3.1 Encoding, byte by byte

A netlist is a concatenation of records with **no header, no padding and no terminator**. `nIn` and `nOut` are not in the bytes; they are `tapeout` arguments. Multi-byte integers are big-endian; `u24` is 3 bytes (`TAP-02.md:63`).

Signal numbering (`TAP-02.md:56-61`):

| Index | Signal |
|---|---|
| 0 | constant 0 |
| 1 | constant 1 |
| 2 … 2 + nIn − 1 | inputs; input `i` is signal `2 + i` |
| 2 + nIn onward | outputs of the records, in record order |

Records (`TAP-02.md:65-69`):

| Opcode | Name | Bytes after the opcode | Length | Produces |
|---|---|---|---|---|
| `0x00` | NAND | `a:u24 b:u24` | 7 bytes | 1 signal: `NOT (a AND b)` |
| `0x01` | LATCH | `d:u24` | 4 bytes | 1 signal: the stored state bit |
| `0x02` | REF | `cpu:20 bytes, id:u64, nIns:u8, nOuts:u8, ins:u24 × nIns` | 31 + 3·nIns bytes | `nOuts` signals |

AjoChip uses NAND only.

**The circuit's outputs are the last `nOut` signals, in index order** (`TAP-02.md:111`). They must be signals produced by records, never inputs or constants (`TAP-02.md:77`).

Well-formedness for a NAND-only netlist (`TAP-02.md:73-82`): every opcode is `0x00` and the last record is complete; `nIn ≤ 65,536`; `1 ≤ nOut ≤ 65,536`; the records produce at least `nOut` signals; each `a` and `b` is smaller than the index of the signal its record produces (backward references only).

Status on X Layer:

| Fact | Status |
|---|---|
| NAND record `00 a:u24 b:u24`, signal numbering, header-less | Verified [fork]: `netlist(1)` of processor 0 is `00000002000003 00000002000004 00000003000004 00000005000006` and evaluates as XOR; OrderGuard #21 `00000003000003 00000002000004` evaluates as `NOT in0 OR in1`; our own 3-NAND netlist round-trips |
| Outputs are the last `nOut` signals in index order (multi-output) | Verified [fork]: our 2-output circuit returns `out0 \| out1 << 1` with out0 = second-to-last signal |
| A netlist with no records is refused (`too few signals for outputs`) | Verified [fork] |
| LATCH and REF records | Verified [spec] only; unused |

Worked example (ours, `TapeOutFlow.t.sol`), `nIn = 2`, `nOut = 2`:

```
00 000002 000003    s4 = NAND(in0, in1)
00 000004 000004    s5 = NAND(s4, s4) = in0 AND in1      -> output 0
00 000002 000002    s6 = NAND(in0, in0) = NOT in0        -> output 1
```

`eval` returns `0x02, 0x00, 0x02, 0x01` for inputs `0x00, 0x01, 0x02, 0x03`.

### 3.2 Bit order for `eval`

Bit `i` of a vector is bit `i mod 8` (value `2^(i mod 8)`) of byte `floor(i / 8)`: **least significant bit first** (`TAP-02.md:117`). Input 0 is the lowest bit of byte 0.

| Fact | Status |
|---|---|
| Inputs LSB first; input `i` = `(inputs[i >> 3] >> (i & 7)) & 1` | Verified [fork]: OrderGuard #21 is asymmetric (`0x01` → 0, `0x02` → 1), which fixes which input is bit 0 |
| Outputs packed the same way, exactly `ceil(nOut / 8)` bytes, unused high bits zero | Verified [fork] (1-byte outputs for 1 and 2 outputs); the zero-padding rule is [spec] `TAP-02.md:119` |
| Lenient input read: missing bytes read as 0; bits above `nIn` and extra bytes are ignored; never a revert for length | Verified [fork] `test_evalInputPaddingIsIgnored` (`""`, `0xfd`, `0x01ff`) |

For AjoChip's 8 inputs (README): the contract sends **one byte** `b0 | b1<<1 | … | b7<<7`, and reads one byte back with output 0 in bit 0 and output 1 in bit 1. Which output is PAY and which is USE_COLLATERAL is decided in `docs/CIRCUIT_SPEC.md` (session 02).

Solidity callers should treat `eval` as untrusted: `staticcall` with a gas cap, require the return to be `abi.encode(bytes)` of exactly `ceil(nOut/8)` bytes, and fail closed otherwise (pattern from CircuitWill `TapeOutEval.sol` and Tape Pool `CreditPolicy.sol:243-249`; Unverified by us, a design note for session 05).

### 3.3 Official test vectors

| Item | Location | Status |
|---|---|---|
| Vectors | `TapeOutProtocol/TAPs` → `assets/tap-02/vectors.json`, format `tap-netlist-vectors/1`, SHA-256 `1a02f5cf991c130a22dc6cc6ee93d0f8fe0720afed081665fa8b8018aefd203b` | Verified [spec] `TAP-02.md:166-176`; file read: keys `valid` (5: `nand`, `constants`, `popcount8_3151`, `toggle`, `ref_with_state`), `illFormed` (8), `packingEdgeCases` |
| Reference implementation | `assets/tap-02/reference.py` (MIT, about 140 lines) | Verified [spec] `TAP-02.md:191` |
| Generator | `assets/tap-02/make_vectors.py` | Verified [spec] |
| Chain comparison (BNB Smart Chain only) | `assets/tap-02/chain-verification.{json,md}` | Verified [spec] `TAP-02.md:187` |

The vectors are constructed, not sent to a chain (`chainVerified: false`).

Since session 03 the file is vendored unchanged at `circuit/vectors/tap-02/vectors.json` (its SHA-256 is checked), and `circuit/test/tap02.test.ts` passes all of it: 5 valid circuits, 8 ill-formed netlists and the 5 packing edge cases. As the chain check on X Layer, `circuit/vectors/xlayer-chain.json` holds 153 `eval` results captured read-only from five real circuits (2 to 590 NAND, up to 9 outputs) at block 76,704,030, and `circuit/test/sim.test.ts` requires the simulator to reproduce each one.

---

## 4. Eval cost

| Fact | Value | Status |
|---|---|---|
| `eval` is a `view` function; called off-chain with `eth_call` it costs nothing | | Verified [fork] (declared `view` in our interface and called through `STATICCALL`) |
| Protocol fee on `eval` | **None.** `eval` cannot take value (it is called with `STATICCALL`), and no token moves | Verified [fork] |
| Gas inside a transaction, 2 NAND, cold call | 32,052 | Verified [fork] `test_evalGas` |
| Gas inside a transaction, 108 NAND (24 inputs), processor already warm | 268,474 | Verified [fork] |
| Standalone `eth_estimateGas` (includes the 21,000 base and calldata) | 50,766 (2 NAND), 55,924 (4 NAND), 303,367 (108 NAND) | Verified [live] `cast estimate` |
| Model | about 2,400 gas per gate, plus roughly 10,000–30,000 for the call (less when the processor is already warm) | Per-gate figure Unverified (Fusebox `docs/ARCHITECTURE.md:244`); consistent with our two measurements |

For AjoChip: the payout rule should be a few dozen NANDs, so one `eval` inside `claim` costs roughly 80,000–120,000 gas, about 0.000002 OKB at 0.02 gwei. The gate count is fixed in session 03; the gas cap for the `staticcall` should be set from a fork measurement then, with headroom (EIP-150 keeps 1/64 back; CircuitWill `docs/TAPEOUT_INTERFACE.md:44`).

---

## 5. DeWEB

### 5.1 What a site is

A site belongs to a **container**: the ERC-6551 account of one circuit NFT. Whoever holds the circuit controls the site. Files live in `SiteRegistry` under (container, path), each with size, content type and a declared SHA-256 that readers check ([spec] TapeKit `README.md:284-286`, `TAP-10.md:284-288`).

### 5.2 Publishing steps, every step Verified [fork] in `TapeOutFlow.t.sol`

1. **Open the container** (once per circuit): `opener.open{value: opener.FEE()}(circuits, id)`. `FEE()` = 80,000,000,000,000,000 wei = **0.08 OKB**. This is the "0.08 OKB container fee". Container address: `opener.accountOf(circuits, id)` (known before opening); `opener.isOpened(circuits, id)`. Gas 125,595. Before opening, `putFile`, `bind` and `hub.send` revert (Unverified, Fusebox `docs/tapeout-ecosystem-research.md:9`).
2. **Write each file**: `putFile(container, path, contentType, sha256Hash, firstChunk)` with the first ≤ 24,000 bytes; it replaces an existing file. Then `appendChunk(container, path, expectIndex, chunk)` for each further chunk, `expectIndex` = 1, 2, 3 … No fee, only gas. Signed by the circuit holder, or an operator set with `setOperator(container, op, ttl)` (operator path is [spec] only).
3. **Set the fallback** for a single-page app: `setFallback(container, "index.html")`. Gas 44,368.
4. **Activate the name**: `binding.bind{value: months × monthlyFee()}(name, container, months)`, `months` 1–120. `monthlyFee()` = **0** on X Layer today ([live] [fork]); read it at payment time. Gas 104,640.

Limits and rules:

| Fact | Value | Status |
|---|---|---|
| Chunk size | at most 24,000 bytes; 24,001 reverts | Verified [fork]; [spec] `SPEC.md:431` |
| File size | at most 350 chunks = 8,400,000 bytes | Verified [spec] `TAP-10.md:285` |
| Hash | SHA-256 of the whole file, declared in `putFile`; a client marks a mismatch `incomplete` and an all-zero hash unverified | Verified [spec] `TAP-10.md:287-288`; [fork] stored hash and bytes read back |
| Content type | plain string per file; only letters, digits, `_ . + / ; = -` and space survive, otherwise served as `application/octet-stream` | Verified [spec] `TAP-10.md:289`. Use `text/html; charset=utf-8`, `text/css`, `text/javascript`, `image/svg+xml`, `font/woff2` |
| Paths | no leading `/`, no `.` or `..` segments, NFC; `/` resolves to `index.html`; unknown extension-less paths fall back to `fallbackPath` | Verified [spec] `TAP-10.md:296-299` |
| Manifest | none; the path list is on chain (`pathCount`, `pathsRange`) | Verified [spec]; [fork] `pathCount` |
| Compression | none: bytes are stored and served as written, so **raw size is what is paid for and downloaded** | Verified [spec] (no encoding field in `fileInfo`) |
| Reads by clients | files up to 96 KiB in one `read`; larger in 96 KiB `readRange` segments | Verified [spec] `TAP-10.md:286` |
| Reserved paths under the gateway | `sw.js`, `.tape`, `.tape/*` | Unverified (Tape Pool `app/scripts/lib/dist.mjs:62-64`) |
| While the circuit is listed on the market, the site cannot be edited | | Verified [spec] `TAP-10.md:1019` |

### 5.3 Cost of storing files

Measured in `TapeOutFlow.t.sol` with non-repeating bytes:

| Call | Execution gas | Status |
|---|---|---|
| `putFile`, 24,000 bytes | 5,112,160 | Verified [fork] |
| `appendChunk`, 1,000 bytes | 281,340 | Verified [fork] |

Add the transaction's own cost (21,000 + about 16 gas per calldata byte ≈ 405,000 for a full chunk): a full 24,000-byte chunk is about **5.5M gas ≈ 0.00011 OKB** at 0.02 gwei. That is about 230 gas per byte, or **≈ 0.0000046 OKB per KB**. There is no L1 data fee (§1.1). Each file adds roughly 0.3M gas of overhead.

Cross-checks (Unverified, other teams): Fusebox "a full 24 KB chunk is about 5.4M gas … 300 KB ≈ 0.0014 OKB" (`docs/tapeout-ecosystem-research.md:19`); Tape Pool model `300,000 + 217/byte` (`app/scripts/lib/dist.mjs:20-27`) and a real update of "14 transactions and 63.8 M gas (about 0.0013 OKB)" (`app/README.md:186`).

### 5.4 Name and URL

| Fact | Value | Status |
|---|---|---|
| On-chain name on X Layer | `<#ID>.2.<processor number>.tape` (`2` is X Layer's area code) | Verified [spec] `TAP-10.md:85`, `:104`; [fork] we bound `1.2.442.tape` and `isLive` returned true |
| How the name is bound | There is no registration step. The name is derived from (chain, processor number, #ID); `bind(name, container, months)` only records payment. Clients accept a name only for the container derived from it, so nobody else can take it | Verified [spec] `TAP-10.md:250-257`; [fork] |
| Activated when | `binding.isLive(name, container)` or `binding.isContainerLive(container)` | Verified [spec] `TAP-10.md:252-253`; [fork] both true after `bind` |
| Gateway URL | `https://<#ID>-2-<processor number>.tapekit.org/` | Verified [spec] `TAP-10.md:128-131` (label form), TapeKit `README.md:224,256` (official gateway `tapekit.org`); [live] `https://1-2-382.tapekit.org/` answers HTTP 200 and `1.2.382.tape` is live for Tape Pool's container |
| Canonical URL | `tape://<#ID>.2.<processor number>.tape/<path>` | Verified [spec] `TAP-10.md:116-120` |
| Status page | `https://<label>.tapekit.org/.tape/status` lists each file, whether it verified, and off-chain references | Verified [spec] TapeKit `README.md:376,383` |

The processor number is known only after the processor exists (or is chosen, §2.3), and the #ID only after tape-out. A circuit taped out first on a new processor has #ID 1.

### 5.5 Rules for the web app (session 07 onwards)

Verified [spec] TapeKit `README.md:290-359` unless marked.

- Static folder, `index.html` at the root, **relative paths only**; never hard-code the origin (it is `https://<label>.tapekit.org` under the gateway, `tape://…` in a desktop shell). `web/vite.config.ts` already sets `base: './'`.
- **No off-chain references** in HTML or CSS, and no runtime fetches to other hosts: self-host fonts and icons, no CDN, no analytics. Otherwise the gateway blocks the request and the "100% on-chain" badge is lost.
- Chain reads are allowed through the wallet provider (`window.ethereum`) or the gateway's site nodes. For X Layer those are `https://rpc.xlayer.tech` and `https://xlayerrpc.okx.com` (`config.js:115-126,172`: nodes without caller keys). Use only these as public RPC URLs in the app.
- Client-side routes need `setFallback`; hash routing (our plan) works without it.
- ASCII file names. No source maps (`sourcemap: false` is set).
- Publish, check `/.tape/status`, then bind the name.
- No official publishing CLI exists ([spec] `README.md:319`). Session 10 writes `scripts/` for it; references: x402 PR `scripts/deweb-xlayer.mjs`, Tape Pool `app/scripts/lib/deweb.mjs`, Fusebox `deweb/publish.mjs` (Unverified code; read before reuse).

### 5.6 Bundle-size budget for `web/`

Budget, enforced by `pnpm size:web` (`scripts/bundle-size.mjs`):

| Limit | Value | Why |
|---|---|---|
| Whole `web/dist`, raw bytes | **≤ 500,000 bytes** | 21 chunks ≈ 120M gas ≈ **0.0024 OKB** at 0.02 gwei. Cost is not the constraint; load time is: every 96 KiB is one `eth_call` that the gateway sends to two node operators |
| Largest single file, raw | ≤ 300,000 bytes | 13 chunk transactions, 4 read segments |
| Gzipped (hosted mirror only) | ≤ 150 KB expected at this raw size | DeWEB stores raw bytes, so gzip does not reduce on-chain cost |
| Files | ≤ 20 | each file is at least one transaction |

First-time DeWEB cost for AjoChip: **0.08 OKB** (container) + about 0.0024 OKB (files at the full budget) + 0 (name, at today's `monthlyFee`) ≈ **0.083 OKB**. A republish costs only gas for changed files.

The scaffold build today is 12,321 bytes in 2 files (`pnpm size:web`).

---

## 6. TapeSend

| Question | Answer | Status |
|---|---|---|
| Does it work on X Layer? | Yes. X Layer is an active chain in TAP-10 (since 2026-09-19); the hub has code; a `send` from a freshly opened circuit succeeded on our fork and the inbox count rose by one | Verified [spec] `TAP-10.md:85`; [fork] |
| Hub address | `0xe61A9C7213a6Aa616C246a2B569e555B417b25ee` (same on every chain) | Verified [spec] `TAP-10.md:984`; [live] [fork] |
| Client module | `@tapekit/send` 0.1.0 at TapeKit `send/module/` (MIT; depends on `@noble/ciphers`, `@noble/curves`, `@noble/hashes` 2.4.0). **Not published on npm** (`npm view @tapekit/send` → 404, 2026-11-23); neither is `@tapekit/kernel`. It must be vendored from the repo or replaced by direct viem calls | Verified [spec] `send/module/package.json`; [live] npm lookup |
| Is the reference client usable as is? | Probably not on X Layer: it accepts only hub implementation `0xdCC57797…`, and the chain now has `0xf6b86f44…` (§1.3). Direct contract calls still work ([fork]) | Verified [live]; the client's behaviour itself is Unverified (not run) |
| Fee | None. The hub has no payable function; a message costs gas only. Our 56-byte public message used 124,382 gas ≈ 0.0000025 OKB | Verified [spec] `TAP-10.md:417`; [fork] |
| Function | `send(address circuits, uint256 tokenId, bytes32 to, bytes32 ref, bytes payload) → uint256 inboxIndex` (`0xa181b579`) | Verified [spec] `TAP-10.md:473`; [fork] |
| Who may send | Only `ownerOf(tokenId)` of a circuit on a registered processor whose container is **opened**. A contract may be the holder. A non-holder reverts | Verified [spec] `TAP-10.md:451-463`; [fork] (holder succeeds, stranger reverts) |
| Recipient | An **endpoint ID**: `uint32(0) ‖ uint64(chainId) ‖ container` (32 bytes), i.e. `bytes32((196 << 160) ‖ container)`. | The recipient need not be opened. It is a container address, **not a wallet address** | Verified [spec] `TAP-10.md:393`, `:473`; [fork] `endpointOf` |
| Payload | At most 16,000 bytes. Header `0x54 0x53 0x02 kind`; kind `0x00` public: UTF-8 JSON `{"v":1,"kind":"message","subject"?:…,"body":…}`; kind `0x01` sealed (X25519, needs the recipient's published key) | Verified [spec] `TAP-10.md:633-645`, `:686-697`; [live] `MAX_PAYLOAD()` = 16000; [fork] a public payload was accepted (the hub does not parse payloads) |
| Reading | `inboxCount(to)`, `inboxPage(to, start, n)` (≤ 200 entries; each holds sender, block, timestamp, digest). The payload itself is only in the `Sent` event; `digest = keccak256(ref ‖ keccak256(payload))` | Verified [spec] `TAP-10.md:483-526`; [fork] `inboxCount` only. `inboxPage` and log reads are Unverified by us |

**Design consequence for session 09 (open issue).** The README says members get reminders through TapeSend. TapeSend delivers to containers, and reading happens in a TapeSend client by the container's holder. A member with only a wallet has no inbox, and opening one costs 0.08 OKB each. Options to decide in session 09:

1. **Notice board (recommended to evaluate first):** AjoChip's own circuit sends public messages to its own endpoint (or one `ref` per circle), and the web app reads the hub inbox and `Sent` logs and shows each member their notices. Needs one opened container (already paid for DeWEB) and only gas per notice.
2. A contract holds the circuit NFT and calls `hub.send` when a round opens or pays out (Fusebox's `FuseboxHerald` does this, `contracts/src/FuseboxHerald.sol`). Then DeWEB writes need `setOperator` for the deployer, because the holder is a contract.
3. Members who do hold an opened circuit can receive sealed messages; not realistic for the pilot.

Evergate ships only message texts and never sends (`lib/notices.ts:1-4`); Fusebox is the one working sender we found.

---

## 7. What is still Unverified

1. Where to buy BEM on X Layer (§2.2).
2. `step` on X Layer, by our own tests (not needed).
3. The OKB-priced mint path on older processors, by our own tests (§2.3).
4. `TapedOut` event shape (we use the return value).
5. `setOperator` for DeWEB uploads; `inboxPage` decoding and `Sent` log reads for TapeSend.
6. How the real `tapekit.org` gateway renders a site of ours: only reachable after a mainnet publish. Tape Pool's site at `https://1-2-382.tapekit.org/` is the live reference.
7. Whether a newer TapeKit release accepts the current X Layer hub implementation.
8. The TapeOut explorer link format for a circuit (CircuitWill also found none).

## 8. Reproduce

```
pnpm install
pnpm test:fork      # forks X Layer mainnet through XLAYER_RPC_URL (default https://rpc.xlayer.tech)
```

`TapeOutSmoke.t.sol` is read-only. `TapeOutFlow.t.sol` simulates writes on the local fork with a made-up address funded by cheatcodes; it holds no key and broadcasts nothing.
