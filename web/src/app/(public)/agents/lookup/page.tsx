import Link from "next/link";
import { Check, X } from "lucide-react";
import { resolveAgentName, ENS_TEXT_TOPIC } from "@/lib/agents/ens";
import { hashscanTopic, readTopic, type HcsEntry } from "@/lib/agents/hedera";
import { recoverAddress, type Hex } from "viem";
import { DEMO_AGENTS } from "@/lib/agents/demo";
import { listAgents } from "@/lib/agents/store";
import { money, TrustBadge } from "@/components/agents/agent-receipt";
import { shortAddr } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Check an agent · Juicebox for Agents" };

// ENS name -> agent address + Hedera topic (text record) -> every receipt on the topic, each
// signature checked against the address the name points to. Nothing here comes from our storage.
export default async function Lookup({ searchParams }: { searchParams: Promise<{ name?: string }> }) {
  const { name = "" } = await searchParams;
  const known = listAgents().find((a) => a.ens === name.trim().toLowerCase());
  const ens = name ? await resolveAgentName(name) : undefined;
  let entries: (HcsEntry & { valid: boolean; signer?: string })[] = [];
  let topicError: string | undefined;
  if (ens?.topic) {
    try {
      entries = await Promise.all(
        (await readTopic(ens.topic)).map(async (e) => {
          const p = e.payload;
          if (!p?.sig || !p.digest) return { ...e, valid: false };
          try {
            // The HCS message carries the digest and signature; the digest is the EIP-712 hash, so recover from it.
            const signer = await recoverAddress({ hash: p.digest as Hex, signature: p.sig as Hex });
            return { ...e, signer, valid: !!ens.address && signer.toLowerCase() === ens.address.toLowerCase() && p.agent?.toLowerCase() === ens.address.toLowerCase() };
          } catch {
            return { ...e, valid: false };
          }
        }),
      );
    } catch (err) {
      topicError = String(err instanceof Error ? err.message : err);
    }
  }
  const forName = ens?.address ? entries.filter((e) => e.payload?.ens === ens.name || e.payload?.agent?.toLowerCase() === ens.address?.toLowerCase()) : [];
  const valid = forName.filter((e) => e.valid);
  const latest = valid[0]?.payload;

  return (
    <div className="wrapw pub max-w-4xl">
      <Link href="/agents" className="text-sm text-[var(--mute)]">
        ← Your agents
      </Link>
      <h1 className="disp h-page-sm mt-3">Check an agent</h1>
      <form className="mt-4 flex flex-wrap gap-2">
        <input name="name" defaultValue={name} required placeholder="travel.yourname.eth" className="h-11 min-w-[260px] flex-1 rounded-xl border border-[var(--line-2)] bg-[var(--paper)] px-4 font-mono" />
        <button className="btn btn-primary">Check</button>
      </form>
      <p className="mt-2 text-sm text-[var(--mute)]">Try a demo agent: {DEMO_AGENTS.map((a, i) => (<span key={a.id}>{i ? ", " : ""}<Link className="underline" href={`/agents/lookup?name=${a.ens}`}>{a.ens}</Link></span>))}</p>

      {ens && (
        <div className="card card-pad mt-8">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="font-mono text-lg">{ens.name}</div>
              {ens.description && <p className="text-[var(--ink-2)]">{ens.description}</p>}
            </div>
            {latest && <TrustBadge n={latest.trust} />}
          </div>
          <ul className="mt-4 space-y-2">
            <Step ok={!!ens.address} label="ENS name resolves to an agent address" detail={ens.address ?? ens.error ?? "No address set"} />
            <Step ok={!!ens.topic} label={`Text record ${ENS_TEXT_TOPIC} points to a Hedera topic`} detail={ens.topic ?? "Not set"} />
            {ens.topic && <Step ok={!topicError && forName.length > 0} label="Receipts found on the Hedera topic" detail={topicError ?? `${forName.length} receipts`} />}
            {forName.length > 0 && <Step ok={valid.length === forName.length} label="Every receipt is signed by the address the name points to" detail={`${valid.length} of ${forName.length}`} />}
          </ul>
          {ens.topic && (
            <a className="mt-3 inline-block text-sm underline" href={hashscanTopic(ens.topic)} target="_blank" rel="noreferrer">
              Open topic {ens.topic} on HashScan
            </a>
          )}
          {!ens.address && known?.demo && (
            <p className="mt-4 rounded-xl bg-[var(--panel)] p-3 text-sm">
              {known.ens} is a demo name and is not registered on ENS. See its signed receipt on <Link className="underline" href={`/agents/${known.id}`}>its agent page</Link>.
            </p>
          )}
        </div>
      )}

      {forName.length > 0 && (
        <section className="mt-8">
          <h2 className="disp text-xl">Receipts on Hedera</h2>
          <div className="mt-3 overflow-x-auto rounded-2xl border border-[var(--line)] bg-[var(--paper)]">
            <table className="w-full text-sm">
              <thead className="text-left text-[var(--mute)]">
                <tr>
                  <th className="px-4 py-2 font-medium">#</th>
                  <th className="px-4 py-2 font-medium">Week</th>
                  <th className="px-4 py-2 text-right font-medium">Spent</th>
                  <th className="px-4 py-2 text-right font-medium">Wasted</th>
                  <th className="px-4 py-2 text-right font-medium">Trust</th>
                  <th className="px-4 py-2 font-medium">Signature</th>
                </tr>
              </thead>
              <tbody>
                {forName.map((e) => (
                  <tr key={e.sequence} className="border-t border-[var(--line)]">
                    <td className="px-4 py-2">{e.sequence}</td>
                    <td className="px-4 py-2">{e.payload?.period}</td>
                    <td className="px-4 py-2 text-right font-mono">{money(Number(e.payload?.spendMicros ?? 0) / 1e6)}</td>
                    <td className="px-4 py-2 text-right font-mono">{money(Number(e.payload?.wasteMicros ?? 0) / 1e6)}</td>
                    <td className="px-4 py-2 text-right">{e.payload?.trust}</td>
                    <td className="px-4 py-2">{e.valid ? <span className="text-[var(--ok)]">valid</span> : <span className="text-[var(--bad)]">invalid {e.signer ? shortAddr(e.signer) : ""}</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

function Step({ ok, label, detail }: { ok: boolean; label: string; detail?: string }) {
  return (
    <li className="flex items-start gap-2">
      {ok ? <Check className="mt-0.5 size-4 text-[var(--ok)]" /> : <X className="mt-0.5 size-4 text-[var(--bad)]" />}
      <span>
        {label}
        {detail && <span className="ml-2 font-mono text-xs break-all text-[var(--mute)]">{detail}</span>}
      </span>
    </li>
  );
}
