import Link from "next/link";
import { notFound } from "next/navigation";
import { Check, X } from "lucide-react";
import { agentWeek, signedWeek } from "@/lib/agents/store";
import { verifyAgentReceipt, WASTE_COPY, type WasteReason } from "@/lib/agents/core";
import { checkPayment, hashscanAccount, hashscanTopic, hashscanTx, hederaReady, hederaTopic } from "@/lib/agents/hedera";
import { ENS_APP, ENS_TEXT_TOPIC, ENS_TEXT_TRUST } from "@/lib/agents/ens";
import { AgentReceiptPaper, CATEGORY_COLOR, money, TrustBadge } from "@/components/agents/agent-receipt";
import { AnchorButton } from "@/components/agents/anchor-button";
import { dayTime, shortAddr } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function AgentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const w = agentWeek(id);
  if (!w) notFound();
  const r = await signedWeek(w);
  const check = await verifyAgentReceipt(r);
  // Real agents: check each payment on the Hedera mirror node. Demo payments are synthetic.
  const onChain = w.profile.demo ? {} : Object.fromEntries(await Promise.all(w.payments.map(async (p) => [p.id, await checkPayment(p.txId)] as const)));
  const topic = r.hcs?.topicId ?? hederaTopic();
  const reasons = (Object.keys(WASTE_COPY) as WasteReason[]).filter((k) => w.wasteByReason[k].count > 0);

  return (
    <div className="wrapw pub">
      <Link href="/agents" className="text-sm text-[var(--mute)]">
        ← All agents
      </Link>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="disp h-page-sm">{w.profile.name}</h1>
          <div className="mt-1 font-mono text-[var(--ink-2)]">
            {w.profile.ens} · agent {shortAddr(w.profile.agent)}
            {w.profile.hederaAccount && (
              <>
                {" "}
                · Hedera{" "}
                <a className="underline" href={hashscanAccount(w.profile.hederaAccount)} target="_blank" rel="noreferrer">
                  {w.profile.hederaAccount}
                </a>
              </>
            )}
          </div>
          {w.profile.demo && <p className="mt-1 text-sm text-[var(--mute)]">Demo agent: synthetic payments, real signatures.</p>}
        </div>
        <TrustBadge n={w.trust} />
      </div>

      <div className="mt-8 grid gap-10 lg:grid-cols-[400px_minmax(0,1fr)]">
        <div className="flex flex-col gap-5">
          <AgentReceiptPaper w={w} r={r} />
          {hederaReady() ? (
            <AnchorButton id={w.profile.id} anchored={r.hcs ? { topicId: r.hcs.topicId, sequence: r.hcs.sequence, topicUrl: hashscanTopic(r.hcs.topicId) } : undefined} />
          ) : (
            <p className="text-sm text-[var(--mute)]">Add HEDERA_ACCOUNT_ID and HEDERA_PRIVATE_KEY to write this receipt to a Hedera Consensus Service topic.</p>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-8">
          <section>
            <h2 className="disp text-xl">Tasks you gave it</h2>
            <ul className="mt-3 divide-y divide-[var(--line)] rounded-2xl border border-[var(--line)] bg-[var(--paper)]">
              {w.tasks.map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-4 px-4 py-3">
                  <div>
                    <div className="font-medium">{t.goal}</div>
                    <div className="text-sm text-[var(--mute)]">
                      {t.payments} payments · {money(t.spendUsd)}
                      {t.budgetUsd !== undefined ? ` of ${money(t.budgetUsd)} budget` : ""}
                    </div>
                  </div>
                  <span className="state-chip" style={t.status === "done" ? undefined : { background: "var(--panel)", color: t.status === "running" ? "var(--ink-2)" : "var(--bad)" }}>
                    {t.status}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          {reasons.length > 0 && (
            <section>
              <h2 className="disp text-xl">Where money was wasted</h2>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {reasons.map((k) => (
                  <div key={k} className="card card-pad !p-4">
                    <div className="text-sm text-[var(--mute)]">{WASTE_COPY[k]}</div>
                    <div className="mt-1 text-xl font-bold text-[var(--bad)]">{money(w.wasteByReason[k].usd)}</div>
                    <div className="text-sm text-[var(--mute)]">{w.wasteByReason[k].count} {w.wasteByReason[k].count === 1 ? "payment" : "payments"}</div>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section>
            <h2 className="disp text-xl">Every payment</h2>
            <div className="mt-3 overflow-x-auto rounded-2xl border border-[var(--line)] bg-[var(--paper)]">
              <table className="w-full text-sm">
                <thead className="text-left text-[var(--mute)]">
                  <tr>
                    <th className="px-4 py-2 font-medium">When</th>
                    <th className="px-4 py-2 font-medium">Paid to, and why</th>
                    <th className="px-4 py-2 font-medium">Category</th>
                    <th className="px-4 py-2 text-right font-medium">Amount</th>
                    <th className="px-4 py-2 font-medium">Hedera tx</th>
                  </tr>
                </thead>
                <tbody>
                  {w.payments.map((p) => {
                    const c = onChain[p.id];
                    return (
                      <tr key={p.id} className="border-t border-[var(--line)] align-top">
                        <td className="whitespace-nowrap px-4 py-2.5 text-[var(--mute)]">{dayTime(p.at)}</td>
                        <td className="px-4 py-2.5">
                          <div className="font-mono">{p.payee}</div>
                          <div className="text-[var(--ink-2)]">{p.why}</div>
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5">
                          <span className="inline-flex items-center gap-1.5">
                            <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: CATEGORY_COLOR[p.category] }} />
                            {p.category}
                          </span>
                          {p.waste && <div className="text-xs text-[var(--bad)]">{WASTE_COPY[p.waste]}</div>}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono">
                          {money(p.amountUsd)} <span className="text-[var(--mute)]">{p.token}</span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5 font-mono text-xs">
                          <a className="underline" href={hashscanTx(p.txId)} target="_blank" rel="noreferrer">
                            {p.txId.split("@")[1]?.slice(0, 14) ?? p.txId}
                          </a>
                          <div className="text-[var(--mute)]">{w.profile.demo ? "demo" : c?.found ? c.status : "not found"}</div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section>
            <h2 className="disp text-xl">Check this receipt</h2>
            <ul className="mt-3 space-y-2">
              {check.checks.map((c) => (
                <li key={c.name} className="flex items-start gap-2">
                  {c.ok ? <Check className="mt-0.5 size-4 text-[var(--ok)]" /> : <X className="mt-0.5 size-4 text-[var(--bad)]" />}
                  <span>
                    {c.name}
                    {c.detail && <span className="ml-2 font-mono text-xs text-[var(--mute)]">{c.detail}</span>}
                  </span>
                </li>
              ))}
              <li className="flex items-start gap-2">
                {r.hcs ? <Check className="mt-0.5 size-4 text-[var(--ok)]" /> : <X className="mt-0.5 size-4 text-[var(--mute)]" />}
                <span>
                  Anchored on Hedera Consensus Service{" "}
                  {r.hcs ? (
                    <a className="underline" href={hashscanTopic(r.hcs.topicId)} target="_blank" rel="noreferrer">
                      topic {r.hcs.topicId}, message #{r.hcs.sequence}
                    </a>
                  ) : (
                    <span className="text-[var(--mute)]">not yet</span>
                  )}
                </span>
              </li>
            </ul>
            <p className="mt-2 font-mono text-xs break-all text-[var(--mute)]">EIP-712 digest {r.digest}</p>
          </section>

          <section className="card card-pad">
            <h2 className="disp text-xl">Make {w.profile.ens} checkable by anyone</h2>
            <p className="mt-2 text-[var(--ink-2)]">
              Set these records on the agent&apos;s ENS name. Then anyone can check this agent at{" "}
              <Link className="underline" href={`/agents/lookup?name=${w.profile.ens}`}>
                /agents/lookup
              </Link>{" "}
              before they deal with it.
            </p>
            <table className="mt-3 w-full font-mono text-sm">
              <tbody>
                <EnsRow k="ETH address" v={w.profile.agent} />
                <EnsRow k={ENS_TEXT_TOPIC} v={topic ?? "(your Hedera topic id, created on first write)"} />
                <EnsRow k={ENS_TEXT_TRUST} v={String(w.trust)} />
              </tbody>
            </table>
            <a className="btn btn-secondary btn-sm mt-4" href={`${ENS_APP}/${w.profile.ens}`} target="_blank" rel="noreferrer">
              Open in the ENS app
            </a>
          </section>
        </div>
      </div>
    </div>
  );
}

function EnsRow({ k, v }: { k: string; v: string }) {
  return (
    <tr className="border-t border-[var(--line)]">
      <td className="py-2 pr-4 text-[var(--mute)]">{k}</td>
      <td className="py-2 break-all">{v}</td>
    </tr>
  );
}
