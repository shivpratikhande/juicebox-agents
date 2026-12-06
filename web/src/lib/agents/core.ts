// Juicebox for Agents: a signed receipt for everything an AI agent spent.
//
// An agent that pays for things (data feeds, compute, other agents, services) writes one line per
// event to a JSONL log: the tasks its owner gave it, and every payment with its Hedera transaction
// id, why it paid and whether it used what it bought. From that log we build the week:
//   - every payment gets a category (Bought data, Paid for compute, Hired an agent, Paid a service)
//     or Wasted, with the reason (result never used, paid twice, task abandoned, over budget),
//   - a trust score: how much of the money went to useful work, and how many tasks got done,
//   - one receipt the AGENT signs with its own key (EIP-712), with a Merkle root over every payment.
// The owner reads it under the agent's ENS name; the signed digest is written to a Hedera
// Consensus Service topic so nobody (not the agent, not us) can change it later.

import { encodeAbiParameters, hashTypedData, keccak256, recoverTypedDataAddress, type Address, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { merkleRoot } from "../receipts/receipt";

export const AGENT_CATEGORIES = ["Bought data", "Paid for compute", "Hired an agent", "Paid a service", "Wasted"] as const;
export type AgentCategory = (typeof AGENT_CATEGORIES)[number];
export type PayeeKind = "data" | "compute" | "agent" | "service";
const KIND_TO_CATEGORY: Record<PayeeKind, AgentCategory> = { data: "Bought data", compute: "Paid for compute", agent: "Hired an agent", service: "Paid a service" };

export type WasteReason = "unused" | "duplicate" | "abandoned" | "over-budget";
export const WASTE_COPY: Record<WasteReason, string> = {
  unused: "Paid, result never used",
  duplicate: "Paid twice for the same thing",
  abandoned: "Task was abandoned",
  "over-budget": "Over the task budget",
};

export type TaskEvent = { type: "task"; id: string; at: string; goal: string; status: "done" | "failed" | "abandoned" | "running"; budgetUsd?: number };
export type PaymentEvent = {
  type: "payment";
  id: string;
  task: string;
  at: string;
  payee: string; // service name, e.g. weather.x402.dev
  payeeAccount: string; // Hedera account id (0.0.x) or EVM address
  kind: PayeeKind;
  amountUsd: number;
  token: string; // HBAR, USDC...
  network: string; // hedera-testnet
  txId: string; // Hedera transaction id, 0.0.x@seconds.nanos
  why: string; // what the agent said it was paying for
  used: boolean; // did a later step use the result?
};
export type AgentEvent = TaskEvent | PaymentEvent;

export type Payment = PaymentEvent & { category: AgentCategory; waste?: WasteReason };
export type AgentTask = TaskEvent & { spendUsd: number; payments: number };

export type AgentProfile = {
  id: string;
  name: string; // "Trip planner"
  ens: string; // travel.shiv.eth
  owner: Address;
  ownerEns?: string;
  agent: Address; // the agent's signing address
  hederaAccount?: string;
  demo?: boolean;
};

export type AgentWeek = {
  profile: AgentProfile;
  period: string;
  start: string;
  end: string;
  tasks: AgentTask[];
  payments: Payment[];
  spendUsd: number;
  wasteUsd: number;
  usefulUsd: number;
  categoryCounts: Record<AgentCategory, number>;
  categorySpend: Record<AgentCategory, number>;
  wasteByReason: Record<WasteReason, { count: number; usd: number }>;
  tasksDone: number;
  trust: number; // 0..100
  payees: { payee: string; usd: number; count: number }[];
};

const DUP_WINDOW_MS = 10 * 60 * 1000;

/** Sort every payment into a category, and mark the waste with its reason. */
export function classify(events: AgentEvent[]): { tasks: AgentTask[]; payments: Payment[] } {
  const taskEvents = events.filter((e): e is TaskEvent => e.type === "task");
  const pays = events.filter((e): e is PaymentEvent => e.type === "payment").sort((a, b) => a.at.localeCompare(b.at));
  const taskById = new Map(taskEvents.map((t) => [t.id, t]));
  const seen: PaymentEvent[] = [];
  const spentPerTask = new Map<string, number>();
  const payments: Payment[] = pays.map((p) => {
    const task = taskById.get(p.task);
    const dup = seen.find((q) => q.task === p.task && q.payee === p.payee && q.why === p.why && Math.abs(Date.parse(p.at) - Date.parse(q.at)) < DUP_WINDOW_MS);
    seen.push(p);
    const before = spentPerTask.get(p.task) ?? 0;
    spentPerTask.set(p.task, before + p.amountUsd);
    let waste: WasteReason | undefined;
    if (dup) waste = "duplicate";
    else if (task?.status === "abandoned") waste = "abandoned";
    else if (!p.used) waste = "unused";
    else if (task?.budgetUsd !== undefined && before + p.amountUsd > task.budgetUsd + 1e-9) waste = "over-budget";
    return { ...p, category: waste ? "Wasted" : KIND_TO_CATEGORY[p.kind], waste };
  });
  const tasks: AgentTask[] = taskEvents.map((t) => {
    const mine = payments.filter((p) => p.task === t.id);
    return { ...t, spendUsd: round(mine.reduce((a, p) => a + p.amountUsd, 0)), payments: mine.length };
  });
  return { tasks, payments };
}

export function buildWeek(profile: AgentProfile, events: AgentEvent[], period: string, start: string, end: string): AgentWeek {
  const inRange = events.filter((e) => e.at >= start && e.at < end);
  const { tasks, payments } = classify(inRange);
  const categoryCounts = Object.fromEntries(AGENT_CATEGORIES.map((c) => [c, 0])) as Record<AgentCategory, number>;
  const categorySpend = Object.fromEntries(AGENT_CATEGORIES.map((c) => [c, 0])) as Record<AgentCategory, number>;
  const wasteByReason = Object.fromEntries((Object.keys(WASTE_COPY) as WasteReason[]).map((r) => [r, { count: 0, usd: 0 }])) as AgentWeek["wasteByReason"];
  const byPayee = new Map<string, { usd: number; count: number }>();
  for (const p of payments) {
    categoryCounts[p.category]++;
    categorySpend[p.category] = round(categorySpend[p.category] + p.amountUsd);
    if (p.waste) {
      wasteByReason[p.waste].count++;
      wasteByReason[p.waste].usd = round(wasteByReason[p.waste].usd + p.amountUsd);
    }
    const b = byPayee.get(p.payee) ?? { usd: 0, count: 0 };
    byPayee.set(p.payee, { usd: round(b.usd + p.amountUsd), count: b.count + 1 });
  }
  const spendUsd = round(payments.reduce((a, p) => a + p.amountUsd, 0));
  const wasteUsd = categorySpend.Wasted;
  const usefulUsd = round(spendUsd - wasteUsd);
  const finished = tasks.filter((t) => t.status !== "running");
  const tasksDone = tasks.filter((t) => t.status === "done").length;
  return {
    profile,
    period,
    start,
    end,
    tasks,
    payments,
    spendUsd,
    wasteUsd,
    usefulUsd,
    categoryCounts,
    categorySpend,
    wasteByReason,
    tasksDone,
    trust: trustScore(spendUsd, usefulUsd, tasksDone, finished.length),
    payees: [...byPayee.entries()].map(([payee, v]) => ({ payee, ...v })).sort((a, b) => b.usd - a.usd),
  };
}

/** 70% how much of the money did useful work, 30% how many finished tasks got done. */
export function trustScore(spend: number, useful: number, done: number, finished: number) {
  const moneyPart = spend > 0 ? useful / spend : 1;
  const taskPart = finished > 0 ? done / finished : 1;
  return Math.round(100 * (0.7 * moneyPart + 0.3 * taskPart));
}

// ---------- The signed receipt (EIP-712, signed by the agent) ----------

export const AGENT_RECEIPT_DOMAIN = { name: "Juicebox Agents", version: "1" } as const;
export const AGENT_RECEIPT_TYPES = {
  AgentReceipt: [
    { name: "agent", type: "address" }, // the agent's own key signs
    { name: "owner", type: "address" }, // who the agent works for
    { name: "ens", type: "string" }, // the agent's ENS name
    { name: "period", type: "string" }, // ISO week
    { name: "periodStart", type: "uint64" },
    { name: "periodEnd", type: "uint64" },
    { name: "payments", type: "uint32" },
    { name: "spendMicros", type: "uint64" }, // USD * 1e6, payments are often fractions of a cent
    { name: "categoryCounts", type: "uint32[5]" }, // Bought data, Paid for compute, Hired an agent, Paid a service, Wasted
    { name: "categorySpendMicros", type: "uint64[5]" },
    { name: "tasksDone", type: "uint32" },
    { name: "tasksTotal", type: "uint32" },
    { name: "trust", type: "uint16" },
    { name: "network", type: "string" },
    { name: "paymentsRoot", type: "bytes32" }, // one leaf per payment, with its Hedera tx id
  ],
} as const;

export type AgentReceiptMessage = {
  agent: Address;
  owner: Address;
  ens: string;
  period: string;
  periodStart: string; // JSON-safe bigints
  periodEnd: string;
  payments: number;
  spendMicros: string;
  categoryCounts: number[];
  categorySpendMicros: string[];
  tasksDone: number;
  tasksTotal: number;
  trust: number;
  network: string;
  paymentsRoot: Hex;
};

export type PaymentLeaf = { id: string; task: string; payee: string; category: AgentCategory; micros: string; txId: string; used: boolean; leaf: Hex };

export type SignedAgentReceipt = {
  kind: "juicebox-agents.v1";
  message: AgentReceiptMessage;
  digest: Hex;
  signature?: Hex;
  payments: PaymentLeaf[];
  hcs?: { topicId: string; sequence: number; txId: string; at: string };
};

const micros = (usd: number) => BigInt(Math.round(usd * 1e6));

export function paymentLeaf(p: Pick<Payment, "id" | "task" | "payee" | "category" | "amountUsd" | "txId" | "used">): PaymentLeaf {
  const m = micros(p.amountUsd);
  const leaf = keccak256(
    encodeAbiParameters(
      [{ type: "string" }, { type: "string" }, { type: "string" }, { type: "string" }, { type: "uint64" }, { type: "string" }, { type: "bool" }],
      [p.id, p.task, p.payee, p.category, m, p.txId, p.used],
    ),
  );
  return { id: p.id, task: p.task, payee: p.payee, category: p.category, micros: m.toString(), txId: p.txId, used: p.used, leaf };
}

function typed(m: AgentReceiptMessage) {
  return {
    domain: AGENT_RECEIPT_DOMAIN,
    types: AGENT_RECEIPT_TYPES,
    primaryType: "AgentReceipt" as const,
    message: {
      ...m,
      periodStart: BigInt(m.periodStart),
      periodEnd: BigInt(m.periodEnd),
      spendMicros: BigInt(m.spendMicros),
      categoryCounts: m.categoryCounts as unknown as readonly [number, number, number, number, number],
      categorySpendMicros: m.categorySpendMicros.map(BigInt) as unknown as readonly [bigint, bigint, bigint, bigint, bigint],
    },
  };
}

export function buildAgentReceipt(w: AgentWeek): SignedAgentReceipt {
  const leaves = w.payments.map(paymentLeaf);
  const message: AgentReceiptMessage = {
    agent: w.profile.agent,
    owner: w.profile.owner,
    ens: w.profile.ens,
    period: w.period,
    periodStart: String(Math.floor(Date.parse(w.start) / 1000)),
    periodEnd: String(Math.floor(Date.parse(w.end) / 1000)),
    payments: w.payments.length,
    spendMicros: micros(w.spendUsd).toString(),
    categoryCounts: AGENT_CATEGORIES.map((c) => w.categoryCounts[c]),
    categorySpendMicros: AGENT_CATEGORIES.map((c) => micros(w.categorySpend[c]).toString()),
    tasksDone: w.tasksDone,
    tasksTotal: w.tasks.length,
    trust: w.trust,
    network: [...new Set(w.payments.map((p) => p.network))].join(",") || "hedera-testnet",
    paymentsRoot: merkleRoot(leaves.map((l) => l.leaf)),
  };
  return { kind: "juicebox-agents.v1", message, digest: hashTypedData(typed(message)), payments: leaves };
}

export async function signAgentReceipt(r: SignedAgentReceipt, agentKey: Hex): Promise<SignedAgentReceipt> {
  const account = privateKeyToAccount(agentKey);
  if (account.address.toLowerCase() !== r.message.agent.toLowerCase()) throw new Error("This key is not the agent's key.");
  return { ...r, signature: await account.signTypedData(typed(r.message)) };
}

export type AgentVerify = { ok: boolean; signer?: Address; checks: { name: string; ok: boolean; detail?: string }[] };

export async function verifyAgentReceipt(r: SignedAgentReceipt, expect?: { agent?: string }): Promise<AgentVerify> {
  const checks: AgentVerify["checks"] = [];
  if (r.kind !== "juicebox-agents.v1") return { ok: false, checks: [{ name: "Receipt format", ok: false, detail: String(r.kind) }] };
  let digest: Hex;
  try {
    digest = hashTypedData(typed(r.message));
  } catch (e) {
    return { ok: false, checks: [{ name: "Receipt fields are well formed", ok: false, detail: String(e).slice(0, 140) }] };
  }
  checks.push({ name: "Digest matches the receipt", ok: digest === r.digest });
  let signer: Address | undefined;
  if (r.signature) {
    try {
      signer = await recoverTypedDataAddress({ ...typed(r.message), signature: r.signature });
      checks.push({ name: "Signed by the agent's own key", ok: signer.toLowerCase() === r.message.agent.toLowerCase(), detail: signer });
    } catch (e) {
      checks.push({ name: "Signed by the agent's own key", ok: false, detail: String(e).slice(0, 120) });
    }
  } else checks.push({ name: "Signed by the agent's own key", ok: false, detail: "Not signed" });
  if (expect?.agent) checks.push({ name: "Signer is the address the ENS name points to", ok: !!signer && signer.toLowerCase() === expect.agent.toLowerCase(), detail: expect.agent });
  if (r.payments.length) {
    const leavesOk = r.payments.every((p) => paymentLeaf({ ...p, amountUsd: Number(p.micros) / 1e6 }).leaf === p.leaf);
    checks.push({ name: "Every payment matches the signed list", ok: leavesOk && merkleRoot(r.payments.map((p) => p.leaf)) === r.message.paymentsRoot && r.payments.length === r.message.payments });
    const sum = r.payments.reduce((a, p) => a + BigInt(p.micros), BigInt(0));
    checks.push({ name: "Payments add up to the signed total", ok: sum.toString() === r.message.spendMicros });
  }
  return { ok: checks.every((c) => c.ok), signer, checks };
}

/** What goes on the Hedera topic: small enough for one HCS message, enough to check the receipt. */
export function hcsMessage(r: SignedAgentReceipt) {
  const m = r.message;
  return { v: 1, kind: r.kind, ens: m.ens, agent: m.agent, owner: m.owner, period: m.period, spendMicros: m.spendMicros, wasteMicros: m.categorySpendMicros[4], payments: m.payments, trust: m.trust, root: m.paymentsRoot, digest: r.digest, sig: r.signature };
}

function round(n: number) {
  return Math.round(n * 1e6) / 1e6;
}

/** ISO week id and its Monday..Monday range (UTC). */
export function isoWeek(d: Date): { id: string; start: string; end: string } {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dow = t.getUTCDay() || 7;
  const monday = new Date(t);
  monday.setUTCDate(t.getUTCDate() - dow + 1);
  const thursday = new Date(monday);
  thursday.setUTCDate(monday.getUTCDate() + 3);
  const yearStart = new Date(Date.UTC(thursday.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((thursday.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  const end = new Date(monday);
  end.setUTCDate(monday.getUTCDate() + 7);
  return { id: `${thursday.getUTCFullYear()}-W${String(week).padStart(2, "0")}`, start: monday.toISOString(), end: end.toISOString() };
}
