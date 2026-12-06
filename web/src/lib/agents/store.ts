// Where agent weeks come from: the demo agents, or a real agent's JSONL log.
//
// A real agent appends one JSON object per line to ~/.receipts/agents/<id>.jsonl (or AGENT_LOG_DIR):
//   {"type":"profile","id":"travel","name":"Trip planner","ens":"travel.shiv.eth","owner":"0x...","hederaAccount":"0.0.123"}
//   {"type":"task","id":"t1","at":"2026-12-01T09:00:00Z","goal":"Plan a Goa trip","status":"done","budgetUsd":2}
//   {"type":"payment","id":"p1","task":"t1","at":"...","payee":"weather.x402.dev","payeeAccount":"0.0.481","kind":"data",
//    "amountUsd":0.05,"token":"USDC","network":"hedera-testnet","txId":"0.0.123@1764579600.000000001","why":"7-day forecast","used":true}
// Signed receipts are kept next to it in <id>.receipts.json.

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { privateKeyToAccount } from "viem/accounts";
import type { Address, Hex } from "viem";
import { envPrivateKey } from "../receipts/keys";
import { buildAgentReceipt, buildWeek, isoWeek, signAgentReceipt, type AgentEvent, type AgentProfile, type AgentWeek, type SignedAgentReceipt } from "./core";
import { DEMO_AGENTS, demoAgentKey, demoEvents } from "./demo";

const DIR = process.env.AGENT_LOG_DIR || join(homedir(), ".receipts", "agents");

function localAgents(): { profile: AgentProfile; events: AgentEvent[] }[] {
  if (!existsSync(DIR)) return [];
  const out: { profile: AgentProfile; events: AgentEvent[] }[] = [];
  for (const f of readdirSync(DIR).filter((f) => f.endsWith(".jsonl"))) {
    const lines = readFileSync(join(DIR, f), "utf8").split("\n").filter(Boolean);
    let profile: AgentProfile | undefined;
    const events: AgentEvent[] = [];
    for (const l of lines) {
      try {
        const o = JSON.parse(l);
        if (o.type === "profile") {
          const key = agentKeyFor(o.id);
          profile = { id: o.id, name: o.name, ens: o.ens, owner: o.owner as Address, ownerEns: o.ownerEns, hederaAccount: o.hederaAccount, agent: (key ? privateKeyToAccount(key).address : o.agent) as Address };
        } else if (o.type === "task" || o.type === "payment") events.push(o);
      } catch {}
    }
    if (profile) out.push({ profile, events });
  }
  return out;
}

/** The agent's own signing key: AGENT_<ID>_PRIVATE_KEY, or AGENT_PRIVATE_KEY for a single agent. */
export function agentKeyFor(id: string): Hex | undefined {
  return envPrivateKey(`AGENT_${id.toUpperCase().replace(/[^A-Z0-9]/g, "_")}_PRIVATE_KEY`) ?? envPrivateKey("AGENT_PRIVATE_KEY");
}

export function listAgents(): AgentProfile[] {
  return [...localAgents().map((a) => a.profile), ...DEMO_AGENTS];
}

export function agentWeek(id: string, now = new Date()): AgentWeek | undefined {
  const w = isoWeek(now);
  const local = localAgents().find((a) => a.profile.id === id);
  if (local) return buildWeek(local.profile, local.events, w.id, w.start, w.end);
  const demo = DEMO_AGENTS.find((a) => a.id === id);
  if (demo) return buildWeek(demo, demoEvents(id, now), w.id, w.start, w.end);
  return undefined;
}

/** Build and sign this week's receipt with the agent's own key. */
export async function signedWeek(w: AgentWeek): Promise<SignedAgentReceipt> {
  const key = w.profile.demo ? demoAgentKey(w.profile.id) : agentKeyFor(w.profile.id);
  const r = buildAgentReceipt(w);
  if (!key) return r;
  const saved = savedReceipt(w.profile.id, w.period);
  const signed = await signAgentReceipt(r, key);
  // Keep where it was anchored, as long as the signed numbers have not changed since.
  return saved?.digest === signed.digest && saved.hcs ? { ...signed, hcs: saved.hcs } : signed;
}

const SAVED = join(DIR, "_receipts.json");
type Saved = Record<string, SignedAgentReceipt>; // `${agent}:${period}`

function readSaved(): Saved {
  try {
    return JSON.parse(readFileSync(SAVED, "utf8"));
  } catch {
    return {};
  }
}
export function savedReceipt(id: string, period: string) {
  return readSaved()[`${id}:${period}`];
}
export function saveReceipt(id: string, r: SignedAgentReceipt) {
  try {
    mkdirSync(DIR, { recursive: true });
    const all = readSaved();
    all[`${id}:${r.message.period}`] = r;
    writeFileSync(SAVED, JSON.stringify(all, null, 2));
  } catch {
    // Read-only hosting (the hosted demo): the receipt is still returned to the page.
  }
}
