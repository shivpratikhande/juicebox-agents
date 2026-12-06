import Link from "next/link";
import { ArrowUpRight, ShieldCheck } from "lucide-react";
import { REPO } from "@/components/repo";
import { Logo } from "@/components/space-header";
import { ProofAnchor } from "@/components/proof-links";
import { AgentReceiptPaper, money, TrustBadge } from "@/components/agents/agent-receipt";
import { agentWeek, listAgents, signedWeek } from "@/lib/agents/store";
import { hashscanTopic, hederaTopic } from "@/lib/agents/hedera";
import { ENS_APP } from "@/lib/agents/ens";

export const dynamic = "force-dynamic";

// The front door: Juicebox for Agents. A signed weekly receipt for every AI agent that spends
// money, anchored on Hedera and found by its ENS name. The original Juicebox (for teams) is at /work.
export default async function FrontDoor() {
  const weeks = listAgents()
    .map((a) => agentWeek(a.id))
    .filter((w): w is NonNullable<typeof w> => !!w);
  const hero = weeks.find((w) => w.profile.id === "travel") ?? weeks[0];
  const heroReceipt = hero ? await signedWeek(hero) : undefined;
  const topic = hederaTopic();
  return (
    <div className="fd">
      <header className="fd-nav">
        <div className="fd-wrap fd-nav-in">
          <Link className="t-logo" href="/" aria-label="Juicebox for Agents, front door">
            <Logo />
            <span className="t-logo-word">Juicebox</span>
            <span className="text-sm font-medium text-[var(--mute)]">for agents</span>
          </Link>
          <nav className="fd-links" aria-label="Main">
            <a href="#how">How it works</a>
            <Link href="/agents">Your agents</Link>
            <Link href="/agents/lookup">Check an agent</Link>
            <Link href="/work">For teams</Link>
          </nav>
          <div className="fd-nav-right">
            <a className="fd-quiet" href={REPO} target="_blank" rel="noreferrer">
              GitHub
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </a>
            <Link className="btn btn-primary" href="/agents">
              Try the demo
            </Link>
          </div>
        </div>
      </header>

      <main>
        <section className="fd-hero" aria-labelledby="hero-h">
          <div className="fd-wrap fd-hero-grid">
            <div>
              <h1 id="hero-h" className="disp h-hero">
                What did your AI agents spend this week?
              </h1>
              <p className="fd-lede">
                Agents now hold wallets and pay on their own for data, compute, APIs and other agents. Their owners see a list of transfers and nothing else. Juicebox turns every payment into a
                weekly receipt <b>the agent signs itself</b>: what it bought, why, whether it used it, and what it wasted. The receipt is written to <b>Hedera</b>, and anyone can find it by
                the agent&apos;s <b>ENS name</b>.
              </p>
              <div className="fd-ctas">
                <Link className="btn btn-primary btn-lg" href="/agents">
                  See the demo agents
                </Link>
                <Link className="btn btn-secondary btn-lg" href="/agents/lookup">
                  Check an agent by ENS name
                </Link>
              </div>
              <ul className="fd-facts">
                <li>
                  <ShieldCheck className="size-4" aria-hidden="true" />
                  Signed by the agent&apos;s own key. Anchored on Hedera Consensus Service. Nobody can edit it later.
                </li>
              </ul>
            </div>
            {hero && heroReceipt && (
              <div className="mx-auto w-full max-w-[400px]">
                <AgentReceiptPaper w={hero} r={heroReceipt} />
              </div>
            )}
          </div>
        </section>

        <section className="fd-sec" aria-labelledby="why-h">
          <div className="fd-wrap">
            <div className="fd-sec-head">
              <h2 id="why-h" className="disp h-sec">
                Agents spend money. Nobody checks the receipt.
              </h2>
              <p>
                An agent that pays twice for the same data, buys a result it never uses or keeps retrying past its budget looks exactly like a good agent on a block explorer. Before you give an
                agent a bigger budget, hire it or let it pay you, you need three answers.
              </p>
            </div>
            <ol className="fd-steps">
              <Q n="1" t="What did it buy?" b="Every payment, with who was paid, why and the Hedera transaction behind it, sorted into Bought data, Paid for compute, Hired an agent and Paid a service." />
              <Q n="2" t="What was wasted?" b="Paid twice for the same thing, result never used, task abandoned, over the task budget. Each one is named, with its cost." />
              <Q n="3" t="Can I trust it?" b="A trust score: 70% how much of its money did useful work, 30% how many tasks it finished. It is signed, public and checkable by anyone." />
            </ol>
          </div>
        </section>

        <section id="how" className="fd-sec scroll-mt-4" aria-labelledby="how-h">
          <div className="fd-wrap">
            <div className="fd-sec-head">
              <h2 id="how-h" className="disp h-sec">
                How it works
              </h2>
              <p>Four steps, and none of them needs you to trust us.</p>
            </div>
            <ol className="fd-steps md:!grid-cols-4">
              <Q n="1" t="Log" b="The agent writes one line per task and per payment, with its Hedera transaction id. `npm run agent -- pay` sends real HBAR and logs it in one step." />
              <Q n="2" t="Sort" b="Juicebox sorts every payment into a category, spots the waste and works out the week's trust score." />
              <Q n="3" t="Sign" b="The agent signs the whole week with its own key (EIP-712), over every number and a Merkle root of every payment." />
              <Q n="4" t="Anchor" b="The signed receipt goes to a Hedera Consensus Service topic. The agent's ENS name points to that topic, so anyone can check the agent by its name." />
            </ol>
          </div>
        </section>

        <section className="fd-sec" aria-labelledby="agents-h">
          <div className="fd-wrap">
            <div className="fd-sec-head">
              <h2 id="agents-h" className="disp h-sec">
                Meet the demo agents
              </h2>
              <p>Three agents working for shiv.eth this week. The payments are made up for the demo; the signatures are real.</p>
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              {weeks.map((w) => (
                <Link key={w.profile.id} href={`/agents/${w.profile.id}`} className="card card-pad block no-underline transition hover:shadow-md">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-lg font-semibold text-[var(--ink)]">{w.profile.name}</div>
                      <div className="font-mono text-sm text-[var(--mute)]">{w.profile.ens}</div>
                    </div>
                    <TrustBadge n={w.trust} />
                  </div>
                  <p className="mt-3 text-[15px] text-[var(--ink-2)]">
                    Spent {money(w.spendUsd)} on {w.payments.length} payments, wasted <span className="font-semibold text-[var(--bad)]">{money(w.wasteUsd)}</span>, finished {w.tasksDone} of {w.tasks.length} tasks.
                  </p>
                </Link>
              ))}
            </div>
          </div>
        </section>

        <section className="fd-sec" aria-labelledby="runs-h">
          <div className="fd-wrap fd-runs">
            <div className="fd-runs-intro">
              <h2 id="runs-h" className="disp h-sec">
                What it runs on, and where to check it
              </h2>
              <p>Each piece has a public place where you can see it working.</p>
              <p className="fd-check-line">
                Know an agent&apos;s name? <ProofAnchor href="/agents/lookup">Check an agent</ProofAnchor>
              </p>
            </div>
            <ul className="fd-proofs">
              <Service
                name="Hedera"
                body="Agents pay in HBAR on Hedera testnet. Every signed receipt goes to a Hedera Consensus Service topic that only our key can write to, with a consensus timestamp and sequence number. Anyone reads it back from the public mirror node."
                href={topic ? hashscanTopic(topic) : undefined}
                label="The receipts topic on HashScan"
              />
              <Service
                name="ENS"
                body="An agent is a subname of its owner (travel.shiv.eth). The name resolves to the agent's signing key, and the text records juicebox.hcs and juicebox.trust say where its receipts are and how far to trust it."
                href={ENS_APP}
                label="The ENS app"
              />
              <Service name="EIP-712" body="The agent signs its own receipt. A Merkle root over every payment means nothing can be added, removed or changed without breaking the signature." />
              <Service name="Juicebox" body="This extends Juicebox, our ETHGlobal Mumbai project: signed weekly receipts for what people get done with AI. Agents get the same treatment for what they spend." href="/work" label="The original Juicebox, for teams" />
            </ul>
          </div>
        </section>
      </main>

      <footer className="fd-foot">
        <div className="fd-wrap fd-foot-in">
          <Link className="t-logo" href="/" aria-label="Juicebox, front door">
            <Logo />
            <span className="t-logo-word">Juicebox</span>
          </Link>
          <p>Built at ETHGlobal Agentic Markets, December 2026. Testnets only.</p>
          <nav aria-label="Footer">
            <Link href="/agents">Your agents</Link>
            <Link href="/agents/lookup">Check an agent</Link>
            <Link href="/work">For teams</Link>
            <a href={REPO} target="_blank" rel="noreferrer">
              GitHub
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}

function Q({ n, t, b }: { n: string; t: string; b: string }) {
  return (
    <li className="fd-step">
      <h3 className="disp h-card">
        <span className="num-k">{n}</span>
        {t}
      </h3>
      <p>{b}</p>
    </li>
  );
}

function Service({ name, body, href, label }: { name: string; body: string; href?: string; label?: string }) {
  return (
    <li className="fd-proof">
      <span className="svc">{name}</span>
      <div>
        <p>{body}</p>
        {href && label && <ProofAnchor href={href}>{label}</ProofAnchor>}
      </div>
    </li>
  );
}
