import { shortAddr, shortHash, usd, weekRange } from "@/lib/format";
import { AGENT_CATEGORIES, type AgentCategory, type AgentWeek, type SignedAgentReceipt } from "@/lib/agents/core";

export const CATEGORY_COLOR: Record<AgentCategory, string> = {
  "Bought data": "#3b6fd8",
  "Paid for compute": "#8a4fd0",
  "Hired an agent": "#1f9d74",
  "Paid a service": "#c08a1e",
  Wasted: "#d04a3c",
};

export function money(n: number) {
  return n > 0 && n < 0.01 ? `$${n.toFixed(3)}` : usd(n, 2);
}

/** The agent's weekly receipt, drawn as a thermal-paper slip like the employee receipt. */
export function AgentReceiptPaper({ w, r }: { w: AgentWeek; r: SignedAgentReceipt }) {
  const week = w.period.split("-W")[1];
  const useful = w.payments.length - w.categoryCounts.Wasted;
  return (
    <div className="receipt-shadow">
      <article className="paper" aria-label={`Agent receipt for week ${week}`}>
        {!r.signature && (
          <span className="wm" aria-hidden="true">
            Not signed
          </span>
        )}
        <header className="r-head">
          <div className="r-name">Juicebox for Agents</div>
          <div className="r-faint">What did your agent spend this week?</div>
          <div style={{ marginTop: 8 }}>
            {w.profile.ens} · Week {week}, {weekRange(w.start, w.end)}
          </div>
          <div className="r-faint">Works for {w.profile.ownerEns ?? shortAddr(w.profile.owner)}</div>
        </header>
        <hr className="r-rule" />
        <div className="space-y-2.5">
          {AGENT_CATEGORIES.filter((c) => w.categoryCounts[c] > 0).map((c) => (
            <div key={c}>
              <div className="r-gname">
                <span className="sq" style={{ background: CATEGORY_COLOR[c] }} aria-hidden="true" />
                {c} x{w.categoryCounts[c]}
              </div>
              <ul>
                {w.payments
                  .filter((p) => p.category === c)
                  .map((p) => (
                    <li key={p.id} className="r-row">
                      <span className="l">
                        {p.why}
                        {p.waste ? <span className="r-faint"> ({p.waste})</span> : null}
                      </span>
                      <span className="leader" />
                      <span className="num">{money(p.amountUsd)}</span>
                    </li>
                  ))}
              </ul>
            </div>
          ))}
        </div>
        <hr className="r-rule" />
        <Row k="Payments" v={String(w.payments.length)} />
        <Row k="Tasks done" v={`${w.tasksDone} of ${w.tasks.length}`} />
        <Row k="Total" v={money(w.spendUsd)} strong />
        {w.wasteUsd > 0 && <Row k="Of which wasted" v={money(w.wasteUsd)} />}
        <div className="mark-row">
          <div className="mark" aria-label={`Trust ${w.trust}`}>
            <b>{w.trust}</b>
            <span>trust score</span>
          </div>
          {r.signature && (
            <div className="stamp" aria-label="Signed by the agent">
              <span className="stamp-big">Signed</span>
              <span className="stamp-sm">by the agent</span>
              <span className="stamp-sm">{shortAddr(r.message.agent)}</span>
            </div>
          )}
        </div>
        <hr className="r-rule" />
        <div style={{ fontSize: 12 }}>
          <Row k="Useful payments" v={`${useful} of ${w.payments.length}`} />
          <Row k="Paid on" v="Hedera testnet" />
          <Row k="Anchored" v={r.hcs ? `HCS ${r.hcs.topicId} #${r.hcs.sequence}` : "Not yet"} />
        </div>
        <div className="r-hash">{shortHash(r.digest, 10)}</div>
      </article>
    </div>
  );
}

function Row({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  return (
    <div className="r-row" style={strong ? { fontWeight: 700 } : undefined}>
      <span>{k}</span>
      <span className="leader" />
      <span className="num">{v}</span>
    </div>
  );
}

export function TrustBadge({ n }: { n: number }) {
  const color = n >= 80 ? "var(--ok)" : n >= 60 ? "#c08a1e" : "var(--bad)";
  return (
    <div className="flex flex-col items-center rounded-xl border px-3 py-1.5" style={{ borderColor: color, color }}>
      <span className="text-xl font-bold leading-none">{n}</span>
      <span className="text-[11px] font-medium">trust</span>
    </div>
  );
}

