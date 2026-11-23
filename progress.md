# AjoChip build progress

Every Claude Code session reads this file first and updates it last. Keep it short and current: this file is the only memory between sessions.

**Last updated:** 2026-11-23 (after session 01)
**Next session:** 02 — Payout rule spec and reference model
**Deadline:** 2026-12-07 23:59 UTC (provisional; aim to submit 2026-12-06)

## Sessions

| # | Session | Status | Date | Notes |
|---|---|---|---|---|
| 01 | Scaffold and verify the TapeOut interface | Done | 2026-11-23 | Scaffold builds; `docs/TAPEOUT_INTERFACE.md` answers Q1–6; 9 fork tests pass, including a full tape-out → eval → DeWEB → TapeSend rehearsal on a fork |
| 02 | Payout rule spec and reference model | Not started | | |
| 03 | NAND netlist toolchain | Not started | | |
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
| AjoChip processor address | — | |
| Payout circuit ID | — | |
| Netlist hash | — | |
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

## Pending owner decisions

- Fee rate (proposal: 1% of each payout, hard cap 2%)
- Collateral rule (proposal in session 02)
- Own processor vs existing processor (session 04). Own: 0.11 BEM + 0.0013 OKB, our name and number. Existing (e.g. OrderGuard): about 0.005 OKB, no BEM, but another team's processor name and number in our `.tape` name.
- How members receive notices (session 09): TapeSend delivers to circuit containers, not wallets. See open issues.

## Open issues / blockers

- **BEM source unknown.** A new processor needs 0.11 BEM on X Layer; no source says where to buy it there. If it can't be obtained, session 04 uses an existing OKB-priced processor.
- **TapeSend reaches containers, not wallets** (session 09). Members with only a wallet have no inbox. Leading option: AjoChip's circuit posts public notices to its own endpoint and the web app reads the hub and shows each member theirs. Alternative: a contract holds the circuit and sends on events (then DeWEB uploads need `setOperator`).
- **`@tapekit/send` pins an old hub implementation** for X Layer and is not on npm (session 09): call the hub directly with viem, or vendor and patch the module.
- **Upgradeable TapeOut contracts.** The factory and hub implementations have changed since the specs. Re-run `pnpm test:fork` before every mainnet step.
- **`nextId()` is the last id, not the next** (session 04 scripts): take the circuit id from the `tapeout` return value or receipt.
- **`eval` from Solidity** (session 05): `staticcall` with a gas cap, require exactly `abi.encode(bytes)` of 1 byte, fail closed. Measure the gas cap on a fork once the netlist exists.
- **Web app on DeWEB** (session 07): relative paths, self-hosted assets, no off-chain fetches, RPC only via the wallet or `rpc.xlayer.tech` / `xlayerrpc.okx.com`.
- **No official DeWEB publish CLI** (session 10): write our own script from the fork-tested calls (`putFile`, `appendChunk`, `setFallback`, `bind`).
- Not exercised by our tests: `step`, the OKB-priced mint path, `setOperator`, `inboxPage` / `Sent` log reads, the `TapedOut` event. Listed in the interface doc §7.
- `prompts/` is in `.gitignore` (it was there before session 01), so the session prompts are not committed, although the README lists them in the repo layout. Owner to confirm.
- Foundry was installed to `~/.foundry/bin` but is not on PATH; the pnpm scripts find it there.

## Human TODOs (only Sirhid can do these)

- [ ] Join the hackathon Telegram (https://t.me/+-7ouB60aYig2MmM1) and confirm the final deadline
- [ ] In the Telegram, ask where to get BEM on X Layer; get at least 0.2 BEM into the deploy wallet (0.11 needed) — or tell session 04 to use an existing processor instead
- [ ] Create a dedicated deploy wallet; put its key in `.env` only (never in chat or git). Copy `.env.example` to `.env`
- [ ] Fund the deploy wallet with about 0.15 OKB: 0.08 container fee + 0.0013 tape-out + gas for contract deploys and DeWEB (budget ≈ 0.01), with margin
- [ ] Decide own processor vs existing processor (see Pending owner decisions) before session 04
- [ ] Line up 3–5 pilot members with small USDT0 amounts (needed by session 11)
- [ ] Record the demo video (≤ 3 min) — script comes from session 12
- [ ] Submit the Google Form (https://forms.gle/EoDNbxQ65dev1wFd9) by Dec 6

## Handoff note for the next session

Session 01 is done. Read `docs/TAPEOUT_INTERFACE.md` first: §3 (netlist bytes and bit order) and §3.2 (one input byte `b0 | b1<<1 | … | b7<<7`, one output byte with output 0 in bit 0) are what the rule spec must match.

For session 02:
- Write `docs/CIRCUIT_SPEC.md` and the TypeScript reference model in `circuit/src/` (Vitest is set up; `circuit/test/scaffold.test.ts` is a placeholder to replace).
- Fix the output order (which of PAY / USE_COLLATERAL is output 0) and state it in the spec; the circuit's outputs are the last `nOut` signals in index order.
- Keep the rule NAND-only and combinational (`nState = 0`), so the contract can use `eval`.
- USDT0 has 6 decimals.

Commands: `pnpm build`, `pnpm test` (offline), `pnpm test:fork` (X Layer fork), `pnpm test:all`, `pnpm size:web`.
