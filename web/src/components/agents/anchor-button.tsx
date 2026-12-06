"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/** Sign with the agent's key and write the receipt to Hedera (HCS). */
export function AnchorButton({ id, anchored }: { id: string; anchored?: { topicId: string; sequence: number; topicUrl: string } }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string>();
  const router = useRouter();
  async function go() {
    setBusy(true);
    setErr(undefined);
    try {
      const res = await fetch(`/api/agents/${id}/anchor`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
      const j = await res.json();
      if (!j.ok) setErr(j.error ?? "Failed");
      else router.refresh();
    } catch (e) {
      setErr(String(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex flex-col gap-2">
      <button className="btn btn-sign" onClick={go} disabled={busy}>
        {busy ? "Writing to Hedera…" : anchored ? "Write again to Hedera" : "Sign and write to Hedera"}
      </button>
      {anchored && (
        <a className="text-sm underline" href={anchored.topicUrl} target="_blank" rel="noreferrer">
          On Hedera: topic {anchored.topicId}, message #{anchored.sequence}
        </a>
      )}
      {err && <p className="text-sm text-[var(--bad)]">{err}</p>}
    </div>
  );
}
