import Link from "next/link";
import { listAgents, agentWeek } from "@/lib/agents/store";
import { CATEGORY_COLOR, money, TrustBadge } from "@/components/agents/agent-receipt";
import { AGENT_CATEGORIES } from "@/lib/agents/core";
import { DEMO_OWNER_ENS } from "@/lib/agents/demo";

export const metadata = { title: "Your agents · Juicebox for Agents" };
export const dynamic = "force-dynamic";

// The owner's view: every agent that spends money for you, what it bought, what it wasted, and
// how far you can trust it. Each agent signs its own receipt; each receipt is anchored on Hedera.
export default function AgentsHome() {
  const weeks = listAgents()
    .map((a) => agentWeek(a.id))
    .filter((w): w is NonNullable<typeof w> => !!w);
  const spend = weeks.reduce((a, w) => a + w.spendUsd, 0);
  const waste = weeks.reduce((a, w) => a + w.wasteUsd, 0);
  const payments = weeks.reduce((a, w) => a + w.payments.length, 0);
  const trust = weeks.length ? Math.round(weeks.reduce((a, w) => a + w.trust * w.spendUsd, 0) / Math.max(spend, 1e-9)) : 0;
  const demo = weeks.some((w) => w.profile.demo);
  return (
    <div className="wrapw pub">
      <p className="text-sm font-semibold uppercase tracking-wide text-[var(--mute)]">Juicebox for Agents{demo ? ` · demo owner ${DEMO_OWNER_ENS}` : ""}</p>
      <h1 className="disp h-page mt-2">What did your agents spend this week?</h1>
      <p className="lede mt-3">
        Your AI agents pay for data, compute, services and other agents on <b>Hedera</b>. Each one signs a weekly receipt with its own key: every payment, why it paid, and whether it used what it bought.
        Receipts are written to a <b>Hedera Consensus Service</b> topic and found through the agent&apos;s <b>ENS name</b>.
      </p>

      <div className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-4">
        <Stat k="Spent by your agents" v={money(spend)} />
        <Stat k="Wasted" v={money(waste)} sub={spend ? `${Math.round((100 * waste) / spend)}% of spend` : undefined} bad />
        <Stat k="Payments" v={String(payments)} sub={`${weeks.length} agents`} />
        <Stat k="Trust (spend-weighted)" v={`${trust}/100`} />
      </div>

      <h2 className="disp mt-12 text-2xl">Your agents</h2>
      <div className="mt-4 grid gap-4 md:grid-cols-3">
        {weeks.map((w) => (
          <Link key={w.profile.id} href={`/agents/${w.profile.id}`} className="card card-pad block no-underline transition hover:shadow-md">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-lg font-semibold text-[var(--ink)]">{w.profile.name}</div>
                <div className="font-mono text-sm text-[var(--mute)]">{w.profile.ens}</div>
              </div>
              <TrustBadge n={w.trust} />
            </div>
            <div className="mt-4 flex h-2.5 overflow-hidden rounded-full bg-[var(--line)]" aria-label="Spend by category">
              {AGENT_CATEGORIES.filter((c) => w.categorySpend[c] > 0).map((c) => (
                <span key={c} title={`${c}: ${money(w.categorySpend[c])}`} style={{ width: `${(100 * w.categorySpend[c]) / w.spendUsd}%`, background: CATEGORY_COLOR[c] }} />
              ))}
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2 text-sm">
              <Mini k="Spent" v={money(w.spendUsd)} />
              <Mini k="Wasted" v={money(w.wasteUsd)} bad={w.wasteUsd > 0} />
              <Mini k="Tasks done" v={`${w.tasksDone}/${w.tasks.length}`} />
            </div>
          </Link>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-[var(--mute)]">
        {AGENT_CATEGORIES.map((c) => (
          <span key={c} className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: CATEGORY_COLOR[c] }} />
            {c}
          </span>
        ))}
      </div>

      <div className="card card-pad mt-12">
        <h2 className="disp text-2xl">Check any agent by its ENS name</h2>
        <p className="mt-2 text-[var(--ink-2)]">
          Before you let an agent pay you, or hire it: look up its ENS name. We resolve the name to the agent&apos;s address, read the Hedera topic in its <code>juicebox.hcs</code> text record, and check that every
          receipt there is signed by that address.
        </p>
        <form action="/agents/lookup" className="mt-4 flex flex-wrap gap-2">
          <input name="name" required placeholder="travel.yourname.eth" className="h-11 min-w-[260px] flex-1 rounded-xl border border-[var(--line-2)] bg-[var(--paper)] px-4 font-mono" />
          <button className="btn btn-primary">Check agent</button>
        </form>
      </div>
    </div>
  );
}

function Stat({ k, v, sub, bad }: { k: string; v: string; sub?: string; bad?: boolean }) {
  return (
    <div className="card card-pad">
      <div className="text-sm text-[var(--mute)]">{k}</div>
      <div className="mt-1 text-3xl font-bold" style={bad ? { color: "var(--bad)" } : undefined}>
        {v}
      </div>
      {sub && <div className="mt-1 text-sm text-[var(--mute)]">{sub}</div>}
    </div>
  );
}

function Mini({ k, v, bad }: { k: string; v: string; bad?: boolean }) {
  return (
    <div>
      <div className="text-[var(--mute)]">{k}</div>
      <div className="font-semibold" style={bad ? { color: "var(--bad)" } : { color: "var(--ink)" }}>
        {v}
      </div>
    </div>
  );
}
