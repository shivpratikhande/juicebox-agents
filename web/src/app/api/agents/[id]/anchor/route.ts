import { NextResponse } from "next/server";
import { rejectCrossSite } from "@/lib/server/guard";
import { verifyAgentReceipt } from "@/lib/agents/core";
import { anchorReceipt, hashscanTopic, hashscanTx, hederaReady } from "@/lib/agents/hedera";
import { agentWeek, saveReceipt, signedWeek } from "@/lib/agents/store";

export const maxDuration = 60;

// Sign this week's receipt with the agent's key and write it to the Hedera Consensus Service topic.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const blocked = rejectCrossSite(req);
  if (blocked) return blocked;
  const { id } = await params;
  const w = agentWeek(id);
  if (!w) return NextResponse.json({ ok: false, error: "No such agent." }, { status: 404 });
  if (!hederaReady()) return NextResponse.json({ ok: false, error: "Hedera is not set up: add HEDERA_ACCOUNT_ID and HEDERA_PRIVATE_KEY to web/.env.local." }, { status: 400 });
  const r = await signedWeek(w);
  if (!r.signature) return NextResponse.json({ ok: false, error: "No signing key for this agent (AGENT_PRIVATE_KEY)." }, { status: 400 });
  const check = await verifyAgentReceipt(r);
  if (!check.ok) return NextResponse.json({ ok: false, error: "Receipt failed verification; not anchoring." }, { status: 400 });
  try {
    const hcs = await anchorReceipt(r);
    saveReceipt(id, { ...r, hcs });
    return NextResponse.json({ ok: true, hcs, topicUrl: hashscanTopic(hcs.topicId), txUrl: hashscanTx(hcs.txId) });
  } catch (e) {
    return NextResponse.json({ ok: false, error: String(e instanceof Error ? e.message : e).slice(0, 300) }, { status: 500 });
  }
}
