# AjoChip build progress

Every Claude Code session reads this file first and updates it last. Keep it short and current: this file is the only memory between sessions.

**Last updated:** 2026-11-23 (after session 03)
**Next session:** 04 — Tape out the payout circuit
**Deadline:** 2026-12-07 23:59 UTC (provisional; aim to submit 2026-12-06)

## Sessions

| # | Session | Status | Date | Notes |
|---|---|---|---|---|
| 01 | Scaffold and verify the TapeOut interface | Done | 2026-11-23 | Scaffold builds; `docs/TAPEOUT_INTERFACE.md` answers Q1–6; 9 fork tests pass, including a full tape-out → eval → DeWEB → TapeSend rehearsal on a fork |
| 02 | Payout rule spec and reference model | Done | 2026-11-23 | `docs/CIRCUIT_SPEC.md`; `circuit/src/rule.ts` and `contracts/src/PayoutRule.sol` agree on all 256 inputs via `circuit/vectors/payout.json` |
| 03 | NAND netlist toolchain | Done | 2026-11-23 | Builder, TAP-02 encoder/decoder, simulator; payout netlist = 16 NAND; passes all 256 rule vectors, the official TAP-02 vectors and 153 `eval` results captured from X Layer |
| 04 | Tape out the payout circuit | Not started | | |
| 05 | Circle contracts | Not started | | |
| 06 | Contract hardening and mainnet deploy | Not started | | |
| 07 | Web app I: create, join, circle page | Not started | | |
| 08 | Web app II: money flows and the rule check | Not started | | |
| 09 | TapeSend notifications | Not started | | |
| 10 | Publish to DeWEB | Not started | | |
| 11 | Real pilot circle and polish | Not started | | |
| 12 | Submission pack and demo script | Not started | | |

Status values: Not started · In progress · Partial (say why) · Done

## Key facts

Mark each value **verified** (and how) or **to verify**. Never use a "to verify" value for a mainnet transaction. Details and sources: `docs/TAPEOUT_INTERFACE.md`. "live" = read from `https://rpc.xlayer.tech` on 2026-11-23 (blocks 76,651,307–76,651,876); "fork" = asserted by `pnpm test:fork`.

| Fact | Value | Status / source |
|---|---|---|
| Chain | X Layer mainnet, chain ID 196 | verified (live, fork) |
| RPC | https://rpc.xlayer.tech | verified (live). Also allowed for DeWEB sites: https://xlayerrpc.okx.com |
| Gas | base fee 0.02 gwei; no L1 data fee; block gas limit 210M; Cancun EVM | verified (live) |
| TapeOut processor factory | 0x1f09DAeFA827f02CBb40967cc91b259763760761 | verified (TAP-10, live, fork). Upgradeable, not sealed |
| Circuit implementation (frozen) | 0x977f217887E085D298Cb3819cDAD5A0ee35F29B2 behind beacon 0xf70d1ed4f62CF3780157B0b421b7E2F45bD0991C (beacon owner = 0x0) | verified (live, fork) |
| BEM (fee token for new processors) | 0x60e62Efa9405d6873C5deaBD4E6CC91c25363952, 8 decimals | verified (live `factory.bem()`, fork) |
| USDT0 token | 0x779Ded0c9e1022225f8E0630b35a9b54bE713736, symbol `USD₮0`, **6 decimals** | verified (live, fork) |
| Example processors (reference only) | #0 `OnlyTestXLayer` 0x839bdD6fa7A66416A609A735e11DE5411B98574e (circuit 1 = XOR); #272 `OrderGuard` 0x57F319CF056F72F48cF1dbb670F2A3DB007Aa355 (circuit 21 = Repeat Guard) | verified (live, fork) |
| Tape-out fee | 0.0013 OKB, exact `msg.value` (`TAPEOUT_FEE()`) | verified (live, fork) |
| New processor fee | 0.1 BEM (`factory.deployFee()`), pulled by `transferFrom`, no OKB | verified (fork) |
| Transistor mint fee (new processor) | 0.01 BEM per `mint` call, any amount; NAND id 0, LATCH id 1 | verified (fork) |
| `nextId()` | the LAST id assigned (0 on a new processor); circuit ids start at 1 | verified (fork). TAP-02 text says otherwise |
| eval | `eval(uint256 id, bytes inputs) view → bytes`, LSB-first bit packing, outputs = last nOut signals; no fee; ≈ 2,400 gas per NAND | verified (fork) |
| Netlist | header-less; NAND record `00 a:u24 b:u24` big-endian; signals 0, 1, inputs from 2 | verified (TAP-02, fork) |
| Container opener | 0x536adD8F30f03b69f6fbF29d425A816A0dC50106 | verified (TAP-10, live, fork) |
| DeWEB container fee | 0.08 OKB one-time (`opener.FEE()`) | verified (live, fork) |
| DeWEB site store | 0xd6EFb7adCc9c83dC4924Ad56f6a8E4e969b9ADB6; 24,000-byte chunks; ≈ 5.5M gas per full chunk ≈ 0.0000046 OKB per KB | verified (TAP-10, fork) |
| DeWEB name contract | 0x68809Fd2fb343aA57D0aeB7f33Defe477c9666f9; `monthlyFee()` = 0 today (read it at payment time) | verified (live, fork) |
| DeWEB name / URL format | `<#ID>.2.<processor number>.tape` → `https://<#ID>-2-<processor number>.tapekit.org/` | verified (TAP-10, fork bind; live example 1-2-382.tapekit.org) |
| TapeSend hub | 0xe61A9C7213a6Aa616C246a2B569e555B417b25ee; `send` works on a fork, no fee | verified (TAP-10, live, fork). Implementation differs from the one `@tapekit/send` accepts |
| `@tapekit/send`, `@tapekit/kernel` | not on npm; source in TapeOutProtocol/TapeKit `send/module`, `kernel` | verified (npm 404, 2026-11-23) |
| Web bundle budget | ≤ 500,000 raw bytes total, ≤ 300,000 per file, ≤ 20 files (`pnpm size:web`) | set in session 01 |
| Payout rule | PAY = b0·b1·b2·b3·b6·b7 (`(bits & 0xCF) == 0xCF`); USE_COLLATERAL = b0·b1·b2·¬b3·b4·b5·b6·b7 (`bits == 0xF7`); 4 PAY, 1 USE_COLLATERAL, 251 HOLD inputs | final (`docs/CIRCUIT_SPEC.md` §4) |
| Circuit shape and bit order | nIn 8, nOut 2, NAND only; input byte `b0 \| b1<<1 \| … \| b7<<7`; output byte 0x00 HOLD, 0x01 PAY, 0x02 USE_COLLATERAL (PAY = second-to-last signal, USE_COLLATERAL = last) | final (`docs/CIRCUIT_SPEC.md` §5) |
| Rule vectors | `circuit/vectors/payout.json`, 256 cases, regenerate with `pnpm vectors` | committed |
| AjoChip processor address | — | |
| Payout circuit ID | — | |
| Payout netlist | 16 NAND, 112 bytes, 26 signals, nIn 8, nOut 2, nState 0; `circuit/out/payout.netlist.hex` and `payout.meta.json` (rebuild: `pnpm circuit:build`) | built and committed in session 03; not yet taped out |
| Netlist hash | keccak256 `0xe0920b95c9c756e6dfb78a5e0be51b3dc630fb7a2fc3def2e093540edf5d7792`; sha256 `0x19061a1637d27bbd773916b417532a3018e513da7c6cd3f14eabd17da94cae22` | computed from the committed bytes; pinned by `circuit/test/artifact.test.ts` |
| Tape-out cost estimate (16 NAND) | on OrderGuard #272: 0.00356 OKB (16 × 0.0001 mint + 0.00066 mint fee + 0.0013 tape-out); on Tape Pool Policy #382: 0.00212 OKB; gas ≈ 0.00003 OKB extra. No BEM | prices read live at block 76,704,604 (2026-11-23); re-read on chain in session 04 |
| Processor for tape-out | An existing OKB-priced processor (owner decision). Candidates: **#272 `OrderGuard`** 0x57F319CF056F72F48cF1dbb670F2A3DB007Aa355 (28 circuits, 9,003 transistors left; ours would be about #29 → `29.2.272.tape`) or #382 `Tape Pool Policy` 0xdc76f123838b5398A173D215a2c8338Ad189C9a8 (1 circuit, 9,956 left; ours would be #2 → `2.2.382.tape`). #0 `OnlyTestXLayer` is sold out (`supply cap`) | verified (live): `mintPrice`, `protocolFee`, `supplyCap`, `minted`; `mint(0, 16)` with the exact value simulates successfully from a third-party address on #272 and #382, and reverts `insufficient` with no value. Not yet rehearsed on a fork |
| eval gas estimate (16 NAND) | about 63,000 per call (2,400 per gate + call overhead) | estimate; measure on a fork in session 04 |
| AjoCircleFactory | — | |
| Treasury address | — | |
| DeWEB name / tapekit.org URL | — | |
| Hosted mirror URL | — | |
| Repo URL | — | |

## Decisions

- 2026-11-23: Toolchain: pnpm workspace (`circuit`, `web`), Foundry in `contracts/` run through `scripts/forge.mjs` (loads the root `.env`, finds forge in `~/.foundry/bin`). Solidity 0.8.28, EVM `cancun`.
- 2026-11-23: Fork tests live in `contracts/test/fork/` and run only with `pnpm test:fork` (Foundry profile `fork`); `pnpm test` stays offline. `pnpm test:all` runs both.
- 2026-11-23: TapeOut interfaces live in `contracts/src/interfaces/ITapeOut.sol`; fees are always read from the chain, never hard-coded.
- 2026-11-23: Bundle budget is in raw bytes, because DeWEB stores files uncompressed. Cost is negligible (≈ 0.0024 OKB at the full budget); the budget protects load time.

- 2026-11-23 (owner): `prompts/` stays in `.gitignore`; the session prompts are local only and are not committed.

- 2026-11-23: The rule keeps the README's 8 input bits unchanged. Two definitions were sharpened: `SLOT_MATCH` = the claimed round is the current round (claim is callable by anyone and pays the slot's member); `NOT_DEFAULTER` = the recipient has paid the current round and has no uncured missed rounds.
- 2026-11-23: Output 0 = PAY, output 1 = USE_COLLATERAL. Every member, including the recipient, contributes every round; pot = n × C.
- 2026-11-23: Rounds advance on payout, not on time. `dueAt` starts at start + T and becomes `max(dueAt, payoutTime) + T` after each payout.
- 2026-11-23: `PayoutRule.sol` replaced the scaffold `Placeholder.sol`. Foundry may read `../circuit/vectors` (read-only `fs_permissions`).
- 2026-11-23: Payout netlist: K = b0·b1·b2·b6·b7 shared (8 NAND); `notPay = NAND(K, b3)`; PAY = NOT notPay; USE_COLLATERAL = K·notPay·b4·b5. 16 NAND in total. Not proven minimal, but USE_COLLATERAL alone needs 15.
- 2026-11-23: The toolchain decodes and simulates NAND, LATCH and REF (needed for the official vectors); the builder emits NAND only.
- 2026-11-23: `circuit/out/` is committed (exception in `.gitignore`); `circuit/vectors/**` and `circuit/out/**` are forced to LF in `.gitattributes` because they are hashed. A test fails if the committed netlist differs from what the source builds.
- 2026-11-23: The official TAP-02 vectors are vendored unchanged (CC0) at `circuit/vectors/tap-02/vectors.json`. `@noble/hashes` added to `circuit` for keccak256.
- 2026-11-23 (owner): Tape out on an **existing processor**, not our own. No BEM is needed, so the BEM-source question is closed.
- 2026-12-01 (owner): **The front-end design uses the `/product-designer` skill.** Every session that builds or polishes UI (07, 08, 11) loads it with the Skill tool before writing any UI and takes layout, type, colour, spacing and motion from it. The DeWEB constraints still win: self-hosted fonts and assets, no CDN, inside the bundle budget. The same line is in the Ground rules of `prompts/07`, `08` and `11`.

## Pending owner decisions

Proposals from session 02 (`docs/CIRCUIT_SPEC.md` §11). None affects the circuit; all are needed by session 05.

- **Fee rate:** 1% of each payout (`feeBps` = 100), hard cap 2%, fixed per circle at creation.
- **Collateral:** slot k locks `C × max(1, min(m, n−1−k))`. `m` (cover rounds) is chosen by the admin, 1 to n−1. Proposed app default `m = 1` (real credit for early slots, one missed contribution per member covered); `m = n−1` is full cover (no default risk, but no credit either).
- **Minimum one contribution of collateral for every slot, including the last:** proposed yes, so any single miss is covered.
- **Dissolve failsafe:** if a round cannot be paid out for one extra cycle after the grace period, anyone can dissolve; the open round is refunded and paid-out members' collateral compensates the members not yet paid (§9). Proposed yes.
- **Anyone may pay a contribution on a member's behalf:** proposed yes.
- **Bounds:** n 2–20, contribution ≥ 1 USDT0, grace ≤ cycle length.
- Which existing processor (session 04): recommendation **OrderGuard #272** — its circuits are held by several unrelated addresses (Fusebox's repo calls it "an existing processor" and tapes out on it as a guest), so it is a shared processor rather than one entry's own; `Tape Pool Policy` carries another entry's name. It costs about 0.0015 OKB more than #382. Who created OrderGuard is not known. Session 04 uses #272 unless the owner says otherwise.
- How members receive notices (session 09): TapeSend delivers to circuit containers, not wallets. See open issues.

## Open issues / blockers

- **Circuit id and `.tape` name are not known until tape-out** (session 04): others can tape out on a shared processor first, so the id is whatever `tapeout` returns. The processor's name (`OrderGuard`) is shown by TapeKit shells next to our site; it is not ours.
- **OKB-priced mint path is unrehearsed** (session 04): `transistors.mint{value: 16 × mintPrice + protocolFee}(0, 16)` simulates fine with `eth_call`, but our fork tests only cover the BEM path. Add a fork rehearsal on the chosen processor before mainnet.
- **TapeSend reaches containers, not wallets** (session 09). Members with only a wallet have no inbox. Leading option: AjoChip's circuit posts public notices to its own endpoint and the web app reads the hub and shows each member theirs. Alternative: a contract holds the circuit and sends on events (then DeWEB uploads need `setOperator`).
- **`@tapekit/send` pins an old hub implementation** for X Layer and is not on npm (session 09): call the hub directly with viem, or vendor and patch the module.
- **Upgradeable TapeOut contracts.** The factory and hub implementations have changed since the specs. Re-run `pnpm test:fork` before every mainnet step.
- **`nextId()` is the last id, not the next** (session 04 scripts): take the circuit id from the `tapeout` return value or receipt.
- **`eval` from Solidity** (session 05): `staticcall` with a gas cap, require exactly `abi.encode(bytes)` of 1 byte, fail closed. Measure the gas cap on a fork once the netlist exists.
- **Web app on DeWEB** (session 07): relative paths, self-hosted assets, no off-chain fetches, RPC only via the wallet or `rpc.xlayer.tech` / `xlayerrpc.okx.com`.
- **No official DeWEB publish CLI** (session 10): write our own script from the fork-tested calls (`putFile`, `appendChunk`, `setFallback`, `bind`).
- **USDT0 transfer behaviour** (session 05): check on a fork that a transfer delivers the full amount; account in amounts received.
- **Contract mechanics specified in `docs/CIRCUIT_SPEC.md`** that session 05 must implement: permissionless `claim(round)` paying the slot's member, late payment until payout, `cure`, draw of exactly C per defaulter, `dissolve` settlement, leave/cancel before start.
- Not exercised by our tests: `step`, the OKB-priced mint path, `setOperator`, `inboxPage` / `Sent` log reads, the `TapedOut` event. Listed in the interface doc §7.
- Foundry was installed to `~/.foundry/bin` but is not on PATH; the pnpm scripts find it there.

## Human TODOs (only Sirhid can do these)

- [ ] Join the hackathon Telegram (https://t.me/+-7ouB60aYig2MmM1) and confirm the final deadline
- [ ] Create a dedicated deploy wallet; put its key in `.env` only (never in chat or git). Copy `.env.example` to `.env`
- [ ] Fund the deploy wallet with about 0.12 OKB: 0.08 container fee + about 0.004 mint and tape-out + about 0.003 DeWEB upload + gas for contract deploys, with margin. No BEM needed
- [ ] Optional: say if you prefer Tape Pool Policy #382 over OrderGuard #272 for tape-out (default is #272)
- [ ] Line up 3–5 pilot members with small USDT0 amounts (needed by session 11)
- [ ] Record the demo video (≤ 3 min) — script comes from session 12
- [ ] Submit the Google Form (https://forms.gle/EoDNbxQ65dev1wFd9) by Dec 6

## Handoff note for the next session

Sessions 01–03 are done. For session 04 (tape out the payout circuit):

- **What to tape out:** the bytes in `circuit/out/payout.netlist.hex` with `nIn = 8`, `nOut = 2` (`circuit/out/payout.meta.json`). 16 NAND records, so 16 NAND transistors (token id 0) are burned; no LATCH. After tape-out `circuitInfo(id)` must return `(8, 2, 0, 16)`, `netlist(id)` must equal the file byte for byte, and keccak256 of it must be `0xe0920b95…7792`.
- **Fork test to write:** for all 256 inputs, the real circuit's `eval(id, abi.encodePacked(uint8(bits)))` equals `PayoutRule.expectedOutput(bits)` (one byte: 0x00 HOLD, 0x01 PAY, 0x02 USE_COLLATERAL). `circuit/vectors/payout.json` has the same cases.
- **Flow (owner chose an existing processor, default OrderGuard #272):** `t = circuits.transistors()` → `t.mint{value: 16 × t.mintPrice() + t.protocolFee()}(0, 16)` → `circuits.tapeout{value: TAPEOUT_FEE()}(netlist, 8, 2)`. No `createCPU`, no BEM, no approvals. Read every fee from the chain; take the circuit id from the return value or receipt (`nextId()` is the last id, not the next). The BEM path in `contracts/test/fork/TapeOutFlow.t.sol` shows `tapeout` and `eval`; the OKB mint is new, so rehearse this exact flow on a fork first.
- **Cost:** about **0.0036 OKB** on OrderGuard (0.0016 mint + 0.00066 mint fee + 0.0013 tape-out) plus gas. + 0.08 OKB if the DeWEB container is opened in the same session.
- **Blocked on the owner:** the deploy wallet key in `.env` and OKB in the wallet. Without these, session 04 stops after the fork rehearsal.
- Run `pnpm test:fork` first: the factory is upgradeable and fees can change.

Commands: `pnpm build`, `pnpm test` (offline), `pnpm test:fork` (X Layer fork), `pnpm test:all`, `pnpm circuit:build`, `pnpm vectors`, `pnpm size:web`.
