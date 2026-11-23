# AjoChip

**Rotating savings circles (Ajo / Esusu / Adashe) where the payout rule is a public TapeOut circuit on X Layer.**

Built for the [X Layer TapeOut Accelerate](https://web3.okx.com/xlayer/build-x-series) hackathon (Build X series). Submission deadline: **December 7, 2026, 23:59 UTC** (provisional; confirm on the event page or Telegram).

---

## The problem

Millions of people in Nigeria and across West Africa save through Ajo (Yoruba), Esusu, Adashe (Hausa) or Isusu (Igbo). A group pays a fixed amount every cycle, and one member takes the whole pot each round until everyone has had a turn. The same practice exists elsewhere: hui (合会/标会) in China, chama in Kenya, stokvel in South Africa, susu in the Caribbean.

It runs on trust, and trust breaks in two ways:

1. **The collector runs off with the pot.** The group has to trust one person to hold the money and pay the right member.
2. **Early recipients stop paying.** Once a member has collected, they have less reason to keep contributing, and later members lose out.

## The product

AjoChip replaces the collector with a contract, and the collector's judgement with a **TapeOut circuit**: a published logic circuit made of NAND gates whose wiring is recorded on-chain and can't be quietly changed. Anyone can read it and check it.

- An admin (usually the WhatsApp group admin) creates a circle: members, contribution amount, cycle length, payout order, grace period and collateral.
- Members join from a shared link, lock collateral and contribute in USDT0 on X Layer.
- When a member claims a payout, the circle contract builds 8 input bits from on-chain state and asks the circuit for a decision: **PAY**, **USE_COLLATERAL** (cover a defaulter from their collateral, then pay) or **HOLD**.
- Members get reminders and "your turn" notices through TapeSend.
- The app is published on-chain through DeWEB and opened with TapeKit, so there's no server to switch off.

Every input to the rule comes from on-chain data (payments, time, collateral), so the rule needs no oracle.

## The payout circuit (initial design; finalized in `docs/CIRCUIT_SPEC.md`)

| Bit | Meaning |
|---|---|
| b0 `ACTIVE` | The circle has started and isn't finished or cancelled |
| b1 `SLOT_MATCH` | The claimant's slot is the current round |
| b2 `NOT_PAID` | This round hasn't been paid out yet |
| b3 `ALL_PAID` | Every member has paid this round |
| b4 `GRACE_OVER` | The grace period after the due date has passed |
| b5 `SHORTFALL_COVERED` | Defaulters' collateral covers the missing contributions |
| b6 `COLLATERAL_OK` | The claimant has the required collateral locked |
| b7 `NOT_DEFAULTER` | The claimant has no missed contributions |

- `PAY = b0·b1·b2·b3·b6·b7`
- `USE_COLLATERAL = b0·b1·b2·¬b3·b4·b5·b6·b7`
- `HOLD` = neither

The contract also evaluates a Solidity mirror of the rule and only moves money when **both** agree (fail closed).

## Business model

- **Fee:** a small percentage of each payout (default proposal 1%, owner to confirm), paid to the AjoChip treasury. It should be cheaper than a traditional collector's cut.
- **Why users pay:** the money can't disappear with a person, defaults are covered by collateral, and the rule is public.
- **Why they keep using it:** circles repeat every cycle, and a finished circle usually starts again.
- **How to reach users:** WhatsApp group admins, market and trade associations, office savings groups and diaspora groups. One admin brings a whole circle.

## Built on TapeOut

| TapeOut feature | How AjoChip uses it |
|---|---|
| Circuits (NAND netlist, TAP-02) | The payout rule, taped out on X Layer and evaluated with `eval` on every claim |
| Processor | AjoChip's own processor, or an existing one (decided in session 04) |
| Circuit Container + DeWEB | The web app is stored on-chain in the circuit's container |
| TapeKit | Opens the on-chain app at a `*.tapekit.org` address |
| TapeSend | Contribution reminders, "your turn" and payout notices |

## Tech stack

- **Contracts:** Solidity + Foundry (unit, fuzz, invariant and X Layer fork tests)
- **Circuit toolchain:** TypeScript (rule model, NAND netlist builder, TAP-02 encoder, simulator) + Vitest
- **Web:** Vite + Preact + TypeScript + viem: a static, self-contained build with hash routing and relative paths, so it can live on DeWEB
- **Chain:** X Layer mainnet (chain ID 196), USDT0 for contributions, OKB for gas

## Repo layout

```
contracts/   Foundry project: AjoCircle, AjoCircleFactory, PayoutRule mirror, tests
circuit/     Rule model, netlist builder, TAP-02 encoder, simulator, test vectors
web/         Static web app (DeWEB-ready)
scripts/     Tape-out, deploy and DeWEB publish scripts
docs/        TAPEOUT_INTERFACE, CIRCUIT_SPEC, DEPLOYMENTS, SECURITY, PILOT, DEMO_SCRIPT
prompts/     One Claude Code prompt per build session
progress.md  Build progress, key facts and handoff notes between sessions
```

## Building with Claude Code

The build is split into 12 sessions, one prompt each in `prompts/`. Each session starts with a fresh context window.

1. Open a new Claude Code session in the repo root.
2. Paste the next prompt (`prompts/01-...md`, then `02`, and so on), or tell Claude to "run prompts/NN-....md".
3. Claude reads this README and `progress.md`, does that session's work, updates `progress.md` and commits.
4. Check the session summary and do any **Human TODOs** it lists before starting the next session.

| # | Session | Target date |
|---|---|---|
| 01 | Scaffold and verify the TapeOut interface | Nov 22–23 |
| 02 | Payout rule spec and reference model | Nov 23–24 |
| 03 | NAND netlist toolchain | Nov 24–25 |
| 04 | Tape out the payout circuit | Nov 25–26 |
| 05 | Circle contracts | Nov 26–27 |
| 06 | Contract hardening and mainnet deploy | Nov 28 |
| 07 | Web app I: create, join, circle page | Nov 28–29 |
| 08 | Web app II: money flows and the rule check | Nov 29–30 |
| 09 | TapeSend notifications | Nov 30 |
| 10 | Publish to DeWEB | Dec 1–2 |
| 11 | Real pilot circle and polish | Dec 3–4 |
| 12 | Submission pack and demo script | Dec 5–6 |

Current status: see [`progress.md`](./progress.md).

## Disclaimer

Hackathon prototype. TapeOut, TapeKit, TapeSend and these contracts are unaudited. Use small amounts only.
