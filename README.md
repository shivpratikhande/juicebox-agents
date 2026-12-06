# Juicebox for Agents

**What did your AI agents spend this week, and can you trust them?**

Built at ETHGlobal **Agentic Markets** (Continuity track: extends [Juicebox](#juicebox), our ETHGlobal Mumbai project).

AI agents now hold wallets and pay for things on their own: data feeds, GPU time, APIs, other agents. Their owner sees a list of transfers to `0.0.4811902` and has no idea what any of it bought, whether the agent used it, or whether it paid twice. Juicebox for Agents turns an agent's payments into **one signed weekly receipt per agent**:

> **travel.shiv.eth** spent **$2.72** this week. Bought data x3 ($0.85). Hired an agent ($0.25). Paid a service x2 ($0.90). **Wasted $0.72**: paid twice for the same flight prices, bought an FX rate it never used, went over budget retrying a table booking. 2 of 3 tasks done. **Trust 71/100.**

## How it works

1. **The agent logs as it works.** One JSON line per task its owner gives it and per payment: who it paid, how much, the **Hedera transaction id**, why, and whether a later step used the result (`npm run agent -- pay ...` sends real HBAR on Hedera testnet and logs it in one step).
2. **Juicebox sorts every payment.** Bought data, Paid for compute, Hired an agent, Paid a service, or **Wasted**, with the reason: result never used, paid twice for the same thing, task abandoned, over the task budget. Each agent gets a **trust score**: 70% how much of its money did useful work, 30% how many tasks it finished.
3. **The agent signs its own receipt.** EIP-712, with the agent's own key, over every number plus a Merkle root of every payment and its Hedera tx id. Anyone can check that nothing was added, removed or changed.
4. **Written to Hedera Consensus Service.** The signed digest, totals and signature go to an HCS topic: a public, ordered, timestamped log that neither the agent nor we can edit. Anyone reads it back from the public mirror node.
5. **Found by its ENS name.** The agent is a subname of its owner (`travel.shiv.eth`). The name points at the agent's signing address, and the text records `juicebox.hcs` (its Hedera topic) and `juicebox.trust` say where its receipts are. **Check an agent** (`/agents/lookup`) takes just an ENS name: it resolves the address, reads the topic from Hedera and checks that every receipt was signed by that address. Do this before you hire an agent or let one pay you.

## Sponsors

| | What we use | Where |
|---|---|---|
| **Hedera** | Agents pay in HBAR on Hedera testnet (`TransferTransaction`). Every signed receipt is submitted to a **Hedera Consensus Service** topic with a submit key. Receipts and payments are read back and checked through the **mirror node**, and HashScan links appear on every payment and receipt | [web/src/lib/agents/hedera.ts](web/src/lib/agents/hedera.ts) |
| **ENS** | Agent identity: an agent is an ENS subname of its owner. The name resolves to the agent's signing key, and the text records `juicebox.hcs` and `juicebox.trust` link it to its receipts on Hedera. Lookup by name checks signatures against the resolved address | [web/src/lib/agents/ens.ts](web/src/lib/agents/ens.ts), `/agents/lookup` |

## Run it

```bash
cd web && npm install && npm run dev
```

Open **http://localhost:3000/agents**. The demo owner `shiv.eth` has three agents (Trip planner, Research assistant, Deal hunter). Their payments are synthetic and their signatures are real.

Live on Hedera testnet (keys in `web/.env.local`, see `.env.example`):

```bash
npm run agent -- key                                              # the agent's signing key -> AGENT_PRIVATE_KEY
npm run agent -- init mybot "My bot" mybot.yourname.eth 0xOwner   # create its log
npm run agent -- task mybot t1 "Find flight prices" --budget 1
npm run agent -- pay mybot t1 0.0.1234 1 "Flight prices BOM-GOI" --kind data --payee flights.x402.dev
npm run agent -- anchor mybot                                     # sign + write to Hedera HCS
npm run agent -- topic 0.0.TOPIC                                  # read receipts back from Hedera
```

Then set `juicebox.hcs` on the agent's ENS name to the topic id and check it at `/agents/lookup`.

---

# Juicebox

**What did your AI get done this week?**

**Live demo:** [juiceboxx.vercel.app](https://juiceboxx.vercel.app). Pick a role at the demo company Acme: its lead, an engineer, or someone with a link. It reads Arkiv, Swarm and the Chainlink score live. The private AI on 0G runs on your laptop (see [Run it](#run-it)).

AI tools make it easy to spend a lot and hard to say what came out of it, and token leaderboards reward burning tokens, not getting things done. Juicebox gives a company the answer, one signed weekly receipt per person. Each employee runs it on their laptop, where it reads their Claude Code and Codex sessions and writes down what they got done:

> **Built** the team spend dashboard and the API quickstart. **Fixed** the double charge on retry. **Figured out** how settlement batching works. 7 AI sessions, Claude Code + Codex. **5 things done.**

A private AI on **0G** writes the list from the sessions, paid from the employee's own 0G credits (**Sign in with 0G**). It runs inside a hardware enclave (TEE) whose signature we check on every answer, so prompts are never sent to an ordinary AI API. The employee reviews what the company will see, signs it with a key made on their laptop, and sends it to the company on **Arkiv**, where it becomes a read-only record that they own. The company signs in with GitHub and sees everyone's signed list, the pull requests behind it and the totals. Never prompts.

## Who it is for

| | Who | Where | What they do |
|---|---|---|---|
| **My week** | each employee | their laptop, `/me` | Set up once (GitHub, join the company, Sign in with 0G, read logs). Every week: write, sign, send |
| **Company** | leads and managers | anywhere, `/company` | Sign in with GitHub, see everyone's week by team and person, every PR, where the money went. Whoever runs it sets up the wallet, the company key and Swarm once (Company, Setup) |
| **For fun** (side product) | anyone | `/wrapped` | AI Wrapped: how you talk to AI, shared as a card. Nothing to do with receipts, never sent to a company |

Anyone with a link can check a shared receipt (`/r/<key>`, `/verify`). To look around, open [the live demo](https://juiceboxx.vercel.app/demo) (or `/demo` on your laptop) and pick who you want to be at the demo company.

Built at ETHGlobal Mumbai (Nov 5 to 7, 2026). Juicebox was first called Receipts, so the folder `~/.receipts`, the `npm run receipts` command, the Arkiv schema and the EIP-712 signing domain keep that name: renaming them would break every receipt already signed.

## How it works (the employee's week)

1. **Read your logs.** Claude Code (`~/.claude/projects`, with subagents) and Codex (`~/.codex/sessions`) already log every session. Juicebox prices every AI call from its token counts and checks it against Claude Code's own cost tracker (within 2% on real logs). Nothing leaves the laptop.
2. **Link the work.** With your GitHub token it finds the pull requests and commits each session turned into (PR links and commits in the log, branch, files), and what happened to them. Pushing straight to main counts the same as a merged PR: a commit with no PR counts as shipped once GitHub confirms it is on the default branch, including commits you push from your own terminal after the session.
3. **Write.** Only when you click **Write my week**, after **Sign in with 0G**: every private AI call is paid from your own 0G account (your iAI daily credits or a top-up), about a cent a week, and the page shows your credits going down. Each session goes to a private AI on the **0G Private Computer** (TEE-only "private" mode): what you asked, what the AI said at the end, tool counts, the GitHub outcome and the cost. It answers with one line: a category (**Built, Fixed, Figured out, Researched, Wrote, Planned, Wasted**) and a short title. One more call sees only those lines and merges them into your list, plus one sentence about the week. Every answer's TEE signature is checked by the router and again by us. Until then, simple rules draft the list.
4. **Sign and send.** The receipt is the whole week as the AI wrote it: nothing can be left out or edited. Sign it with a key made on your laptop (no wallet needed). The signature covers the list, the PRs and every number, including how efficient the week was: idea to code, code to commit, commit to PR and PR to merge, the PR funnel, and waste by reason (plans nobody acted on, questions left hanging, loops, code that never shipped). Sending writes it to Arkiv in one transaction that creates a **read-only** record and hands its **ownership to you**; the company wallet only pays gas. Your company is your GitHub org and your team is your GitHub team: you join it once in My week, Setup, from your own GitHub teams.

On the author's own logs this week: 9 sessions, 9 private AI calls plus 1 weekly call on 0G, all TEE verified, about 20 seconds and under $0.01 in total.

## For fun: AI Wrapped (a separate side product)

One page, `/wrapped`, for anyone, coder or not. It has nothing to do with receipts and is never sent to a company.

`/wrapped` shows how you talk to AI: your AI personality (The Overthinker, The Brain Dumper, The 2 a.m. Philosopher, The Most Polite Human Alive...) and how much time went into overthinking, treating the AI as a therapist, student mode, just saying hi, "yes, go ahead", rage moments and brain dumps, plus your AI clock, streaks and fun facts. It works on your Claude Code and Codex logs, or on a **ChatGPT or Claude.ai data export**, which is read in your browser and never uploaded. Simple rules count everything, with no AI. The share card carries numbers only: share it from your device's share sheet, post it on X, or download it. **Roast me** optionally sends those numbers (never your messages) to the private AI on 0G for one playful line, about $0.0003, paid with Sign in with 0G. Details: [architecture/wrapped.md](architecture/wrapped.md).

## Run it

Needs Node 20+ and a GitHub login (`gh auth login`) or a `GITHUB_TOKEN`.

```bash
cd web
npm install
```

```bash
npm run receipts -- scan
```

```bash
npm run dev
```

Open **http://localhost:3000** (use `localhost`, not 127.0.0.1: "Sign in with 0G" only works on that address). The front door has the two sides: **Open my week** (the employee, on this laptop: set up once, then write, review, sign, send) and **Open the company page**. **Try the demo** lets you pick a role at the demo company Acme (12 people, synthetic data, safe to show on screen): its lead, an engineer, someone with a public link, or just for fun. A banner stays on top until you leave the demo.

Other commands (`npm run receipts -- <command>`):

| Command | What it does |
|---|---|
| `scan [--days 30] [--no-survival]` | Read logs and link to GitHub (rules only, no AI) |
| `write [2026-W45] [--demo]` | Have the private AI on 0G write a week with the app's own key (`ZG_API_KEY`); the web app uses Sign in with 0G instead |
| `week [2026-W45] [--demo]` | Print a week's list |
| `sign 2026-W45` | Sign that week's receipt |
| `team <id> "Name"`, `org <id> "Name"` | Set the team and company your receipts go to (the same as joining in My week, Setup) |
| `share 2026-W45` | Publish a signed receipt to Arkiv |
| `publish-demo` | Publish the demo company's signed receipts to Arkiv |
| `arkiv [team]` | Read a team's shared receipts back from Arkiv |
| `doctor` | Show which keys are set |

## Keys

Put them in `web/.env.local` (see `web/.env.example`). Everything is optional: without keys the app still reads logs, links PRs, writes the list with rules, and signs.

| Variable | Where to get it | Used for |
|---|---|---|
| `GITHUB_TOKEN` | GitHub settings, or nothing if `gh auth login` is done | PRs, your GitHub login, org and team |
| `NEXT_PUBLIC_PRIVY_APP_ID` | 0G's Privy app (default `cmn5w697g01xp0bl80c8dskc8`) | "Sign in with 0G": the web app pays every private AI call from your own 0G credits |
| `ZG_API_KEY` | https://pc.0g.ai, Dashboard, API Keys | Only the command line (`write`, `judge`), for developers or if 0G sign-in is down |
| `ARKIV_PRIVATE_KEY` | A throwaway key funded with tGLM at https://hub.arkiv.network/faucet | The wallet that pays the fee for each receipt (and, unless `COMPANY_PRIVATE_KEY` is set, the company key that opens the lists) |
| `COMPANY_PRIVATE_KEY` / `COMPANY_PUBLIC_KEY` | Any secp256k1 key | The company key that opens the lists (company copy only); employees get only the public key. Company, Setup shows what to hand out |
| `ARKIV_ACCESS_KEY` | https://hub.arkiv.network/access-keys | Higher Arkiv rate limits (recommended) |
| `SWARM_API_URL`, `SWARM_GATEWAY_URL`, `SWARM_POSTAGE_BATCH_ID` | The free Swarm testnet gateway (see `web/.env.example`), or your own Bee node and batch | The encrypted weeks on Swarm |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | A GitHub OAuth App, callback `http://localhost:3000/api/auth/callback` | "Sign in with GitHub" on the company side (on the laptop, its GitHub login counts too) |

## Architecture

```mermaid
flowchart LR
  subgraph Laptop["Your laptop (nothing leaves without you)"]
    L["Claude Code + Codex logs"] --> P["Readers + pricing"]
    P --> M["Link to PRs"]
    M --> W["Week list"]
    W --> K["Sign (EIP-712, laptop key)"]
  end
  GH["GitHub: PRs, your org and team"] --> M
  P -- "one session's private digest" --> ZG["0G Private Computer (TEE only)"]
  ZG -- "category + title, request id, TEE check" --> W
  K -- "one transaction: read-only record, owned by you" --> AK["Arkiv"]
  AK --> O["Company side: every signature re-checked, lists opened for org members"]
```

Module by module, with the reasons behind each decision: [architecture/](architecture/overview.md).

## Partner tracks

### 0G: Build with 0G Private Computer

The private AI is the product's core: to say what you got done, it has to read what you asked and what the AI answered. Juicebox never sends that to an ordinary AI API. Every call goes to the 0G router with `X-0G-Provider-Trust-Mode: private` (only providers running the model inside a TEE may answer) and `verify_tee: true`, and we re-check each TEE signature ourselves with the 0G SDK (`processResponse`) against the signer registered on 0G mainnet. In the web app every call is paid with **Sign in with 0G** (0G's Privy app, then `/v1/auth/privy`): the employee signs in with their 0G account as part of setup, and Write my week, the private review and Roast me spend their own daily credits; the page shows the balance (in 0G) before and after, and what the call cost. Every week links to **0G's own TEE check** of the provider that wrote it (`/proof/0g/<provider>`: 0G's router publishes its attestation verdicts per provider), the provider on 0G ChainScan, and your calls on pc.0g.ai. Default model `0gm-1.0-35b-a3b-sia` with thinking off (about 2 seconds a call), falling back to `glm-5.3` when its provider is down. Each result keeps the 0G **request id**, provider, TEE checks, cost and hashes of exactly what was sent and returned; they go into the signed receipt as Merkle leaves. The browser makes the calls with the person's 0G session; the laptop's server builds the messages and keeps the results (who paid is kept too). The app's own key is only used by the command line.

**What breaks if 0G is removed:** the AI that writes the list. Without a private computer we would have to send prompts to an ordinary API, which we refuse to do, so the list falls back to rules that name things after PR titles and cannot tell research from a dead end.

**Why people come back tomorrow:** My week fills in as you work. At the end of each day, **Update with new sessions** adds what that day's sessions got done, paid from your daily iAI credits, which otherwise expire unused at 00:00 UTC. At the end of the week you sign it and send it.

Code: `web/src/lib/receipts/judge-core.ts`, `judge.ts`, `week.ts`, `web/src/components/zero-g.tsx`, `web/src/lib/zerog-tasks.ts`.

### Arkiv: Build on Arkiv (from scratch), with the Arkiv + Swarm bonus

Every receipt an employee sends is an Arkiv entity (schema `receipts-ethglobal-mumbai.receipt.v2`, Arkiv testnet Rabdi, chain `7794095`, `@arkiv-network/sdk` 1.0.1). It is created **read-only** and handed to the person who signed it in the same transaction, with indexed org, team, week, signer, GitHub login and numbers, the signed JSON as payload, and an expiry of 120 days. The company wallet only pays the fee: nobody can change a receipt, and only the employee can delete it or keep it longer. The company side reads them back with one query and re-verifies every signature, so it works without our server and ignores anything unsigned.

**Swarm:** the full week (list, PRs, AI records) is encrypted on the laptop and stored on Swarm; the public Arkiv record keeps only the signed totals, the Swarm reference (`swarm`), and a pointer sealed to the company's key (`sealed`), so only the company can open the list. `/proof/swarm/<ref>` fetches the encrypted file from Swarm live and, for members of the company, checks it against the SHA-256 sealed in the Arkiv record. See [arkiv/swarm.md](arkiv/swarm.md).

Features people see that read Arkiv: the company side (`/company`, Teams, People, Pull requests), a shared receipt (`/r/<entity key>`) and Check a receipt (`/verify`). Every receipt in the app links to its record and transaction on the Arkiv explorer ("Check it yourself").

- **Wallet that wrote the entities** (the demo company's wallet; it pays the fee and hands every record to its signer): `0x09351DC0A6AFa87da28D00914fE87373C5C82747`. The records are owned by 12 signer addresses, one per person.
- **Live data (checked Nov 7):** 89 receipt entities for the demo company Acme (12 people, 5 weeks; 60 with the full list on Arkiv, 29 sealed with the list on Swarm).
- **Example entities:** a sealed v3 week [`0xea50…9ca6`](https://rabdi.explorer.arkiv.network/entity/0xea50b76a7c871350d819fac561481bfb8070e3da040b3828e9369d0d99cb9ca6) (Swarm [`6483e194…eb75`](https://api.gateway.testnet.ethswarm.org/bytes/6483e19496c5b16f1f7b35da826f42ff140caedb31732c4e7a7fa90d597eeb75), ciphertext), a plain week [`0xf2d3…16f7`](https://rabdi.explorer.arkiv.network/entity/0xf2d3453735d6a71bf660ac37344e42f827929205930cfbcb5ef4297513e416f7), and every record the wallet wrote: [the wallet on the Arkiv explorer](https://rabdi.explorer.arkiv.network/address/0x09351DC0A6AFa87da28D00914fE87373C5C82747).

**One query to run.** Acme's receipts for week 45 (37 entities):

```
arkiv.schema = str('receipts-ethglobal-mumbai.receipt.v2') AND type = str('receipt') AND org = str('acme') AND period = str('2026-W45')
```

Arkiv's public endpoint refuses anonymous queries (`ANON_COST_LIMITED`), so use a free access key from https://hub.arkiv.network/access-keys, which goes at the end of the RPC address:

```bash
curl -s https://rpc.rabdi.db-chain.testnet.arkiv.network/<ACCESS_KEY> -H 'Content-Type: application/json' -d "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"arkiv_query\",\"params\":[\"arkiv.schema = str('receipts-ethglobal-mumbai.receipt.v2') AND type = str('receipt') AND org = str('acme') AND period = str('2026-W45')\",{\"select\":{\"key\":true,\"owner\":true},\"limit\":\"0x64\"}]}"
```

More queries (sealed weeks, one team, big weeks that went in circles) are in [arkiv/schema.md](arkiv/schema.md). The same data, read by the app: open [the live demo](https://juiceboxx.vercel.app/demo) and be Acme's lead.

**Judging files:** [schema.md](arkiv/schema.md), [friction.md](arkiv/friction.md) (Arkiv feedback), [reach.md](arkiv/reach.md), [why-arkiv.md](arkiv/why-arkiv.md), [how-you-use-arkiv.md](arkiv/how-you-use-arkiv.md) (who can edit each entity, and when it expires), [swarm.md](arkiv/swarm.md) (the bonus).

### Chainlink: Best Workflow with CRE

Receipts are written by employees and read by their company, and both sides have a reason to bend the numbers. Once a month a CRE workflow checks each team with no Juicebox server and no company computer involved: every node reads the team's receipts straight from Arkiv, checks each EIP-712 signature against the person it is about, adds up the signed numbers (one receipt per person per week), and asks the GitHub API whether what each receipt says shipped is still there: each merged PR still merged, and each commit pushed straight to main still in main's history. The nodes agree on every number (median), and the score is written to [`TeamScoreboard`](contracts/src/TeamScoreboard.sol) on Ethereum Sepolia ([`0x563F…FDD5`](https://sepolia.etherscan.io/address/0x563F8f8A06a9bCb394Bd463CEC352e6EB902FDD5)) through Chainlink's forwarder, so nobody can post or change a team's score. The company's Team page reads it back ("Checked by Chainlink, once a month") with links to the transaction on Etherscan.

Code: [`cre/receipts-monthly/score.ts`](cre/receipts-monthly/score.ts) (the check), [`main.ts`](cre/receipts-monthly/main.ts) (the workflow), [`web/src/lib/server/scoreboard.ts`](web/src/lib/server/scoreboard.ts) (the app reading it). How to run and simulate it: [cre/README.md](cre/README.md).

## CROPS

- **C (censorship resistance).** There is no Juicebox server. The app runs on your laptop and depends only on GitHub (your token), the 0G router (optional) and an Arkiv RPC. If this project disappears, your receipts are still JSON files signed with your key that anyone can verify with a standard EIP-712 library, and shared ones stay on Arkiv, owned by you, until they expire.
- **O (open source).** MIT license. Everything builds and runs from this repo with `npm install`.
- **P (private).** Raw logs never leave the laptop. When you ask for your week to be written, a trimmed digest of each session (prompts cut short, the AI's last answers) goes to 0G's private computer, where the model runs inside a TEE and every answer's TEE signature is checked. Those requests are not end-to-end sealed today: they travel over HTTPS through 0G's router, which could read them in transit, so 0G's router is a trusted party, like any API provider. Session titles and file names stay in `~/.receipts`. GitHub learns which PRs you look up (it already has them). Arkiv (public) only gets what you share: the signed list, PR titles and links, and totals. The week card is drawn locally. No trackers or analytics.
- **S (secure).** Receipts are signed with a key that never leaves `~/.receipts` (mode 0600). Any change to a number breaks the signature; any change to an item, PR or AI record breaks its Merkle root. Shared records are read-only and owned by the signer, and re-verified on read. The app only listens on 127.0.0.1, only answers requests addressed to localhost, and rejects cross-site requests, so another website cannot make it sign, publish or spend. Trust assumptions: 0G's router (it can see requests in transit, since they are not end-to-end sealed) and its TEE attestation, GitHub's API answers, and that the Arkiv testnet and Swarm keep data until expiry.

## What leaves your laptop

| Data | Where it goes | Who can read it |
|---|---|---|
| Raw logs and prompts | Nowhere | Only you |
| Session titles, file names | `~/.receipts` on your laptop | Only you |
| One session's trimmed prompts and the AI's last answers, when you click Write my week | 0G Private Computer, private mode (model in a TEE) | The model in the TEE, and 0G's router in transit (not end-to-end sealed today) |
| The list's titles, for the weekly summary | The same private model | The same |
| PR numbers, repo names | GitHub API with your token | GitHub |
| Your AI Wrapped card (numbers only) | Nowhere, unless you post it | Whoever you show it to |
| Your messages, for AI Wrapped | Nowhere: counted on the laptop (logs) or in the browser tab (ChatGPT and Claude.ai exports) | Only you |
| The Wrapped numbers, when you click Roast me | 0G Private Computer, private mode (numbers only, never messages) | The model in the TEE, and 0G's router in transit |
| Your signed totals, when you send your receipt | Arkiv testnet, read-only, owned by you | Anyone |
| Your list, PRs and AI records, when you send your receipt | Swarm, encrypted on your laptop; the key is sealed to your company's key on Arkiv | Members of your company |

## Honest limits

- Linking is best effort. Sessions in folders that were deleted or moved often cannot be linked to a PR; the AI still writes what they got.
- Cost is the API list price of the tokens in your logs. On a subscription plan your real bill is different.
- The GitHub login inside a receipt is claimed by the signer; the company page shows the signing address next to it. Joining a company is checked against your GitHub teams, but nothing yet proves to the company that a signing key belongs to that login.
- 0G requests are not end-to-end sealed today (0G reports `X-0G-E2EE: none` for our model), so 0G's router could read them in transit. The model itself runs in a TEE and its signature is checked on every answer.
- "Sign in with 0G" uses 0G's own Privy app, which only allows `http://localhost:3000`, so the private AI only runs on the laptop; the hosted copy (https://juiceboxx.vercel.app) shows the demo's weeks, already written by 0G. It needs a real login, so it was built and wired but not tested end to end by us. If it fails, `npm run receipts -- write` writes the week with the app's own key.

## AI usage

This project was built with heavy help from Claude Code. See [docs/AI_USAGE.md](docs/AI_USAGE.md) for what was generated, by what, and from which brief ([docs/brief.md](docs/brief.md)).

## License

MIT. See [LICENSE](LICENSE).
