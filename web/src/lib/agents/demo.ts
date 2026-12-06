// Demo: one owner (shiv.eth) with three agents that pay for things on Hedera testnet.
// Synthetic, safe to show on screen. Times are laid out inside the current ISO week so the
// demo always reads as "this week". Keys are derived from fixed seeds so signatures are real.

import { keccak256, stringToHex, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { isoWeek, type AgentEvent, type AgentProfile, type PayeeKind } from "./core";

export const DEMO_OWNER_ENS = "shiv.eth";
const ownerKey = keccak256(stringToHex("juicebox-agents-demo:owner"));
export const DEMO_OWNER = privateKeyToAccount(ownerKey).address;

export function demoAgentKey(id: string): Hex {
  return keccak256(stringToHex(`juicebox-agents-demo:agent:${id}`));
}

const profile = (id: string, name: string, ens: string, hederaAccount: string): AgentProfile => ({
  id,
  name,
  ens,
  owner: DEMO_OWNER,
  ownerEns: DEMO_OWNER_ENS,
  agent: privateKeyToAccount(demoAgentKey(id)).address,
  hederaAccount,
  demo: true,
});

export const DEMO_AGENTS: AgentProfile[] = [
  profile("travel", "Trip planner", "travel.shiv.eth", "0.0.5120431"),
  profile("research", "Research assistant", "research.shiv.eth", "0.0.5120432"),
  profile("shopper", "Deal hunter", "shopper.shiv.eth", "0.0.5120433"),
];

type P = [task: string, hour: number, payee: string, account: string, kind: PayeeKind, usd: number, token: string, why: string, used: boolean];
type T = [id: string, hour: number, goal: string, status: "done" | "failed" | "abandoned" | "running", budget?: number];

const SCRIPTS: Record<string, { tasks: T[]; pays: P[] }> = {
  travel: {
    tasks: [
      ["t1", 9, "Plan a 3-day Goa trip under $600", "done", 2],
      ["t2", 30, "Find a cheaper flight to Bengaluru for Friday", "done", 1],
      ["t3", 78, "Book a table for 6 near the venue", "failed", 0.5],
    ],
    pays: [
      ["t1", 9.1, "flights.x402.dev", "0.0.4811902", "data", 0.4, "USDC", "Flight prices BOM-GOI, 3 dates", true],
      ["t1", 9.2, "weather.x402.dev", "0.0.4812230", "data", 0.05, "USDC", "7-day forecast for Goa", true],
      ["t1", 9.4, "stays.hapi.travel", "0.0.4813377", "service", 0.6, "HBAR", "Hotel availability and hold", true],
      ["t1", 9.6, "itinerary.agent.hbar", "0.0.4900112", "agent", 0.25, "HBAR", "Draft a day-by-day itinerary", true],
      ["t2", 30.2, "flights.x402.dev", "0.0.4811902", "data", 0.4, "USDC", "Flight prices BOM-BLR, Friday", true],
      ["t2", 30.25, "flights.x402.dev", "0.0.4811902", "data", 0.4, "USDC", "Flight prices BOM-BLR, Friday", true],
      ["t2", 30.5, "fx.x402.dev", "0.0.4812001", "data", 0.02, "USDC", "INR to USD rate", false],
      ["t3", 78.1, "tables.restoapi.io", "0.0.4815550", "service", 0.3, "HBAR", "Search tables for 6 near BKC", true],
      ["t3", 78.3, "tables.restoapi.io", "0.0.4815550", "service", 0.3, "HBAR", "Retry booking with new time", true],
    ],
  },
  research: {
    tasks: [
      ["r1", 11, "Summarise the last month of agent-payment research", "done", 3],
      ["r2", 52, "Compare 5 vector databases on price and speed", "done", 4],
      ["r3", 99, "Write a market map of AI agent wallets", "abandoned", 2],
    ],
    pays: [
      ["r1", 11.1, "papers.scholar-api.xyz", "0.0.4820001", "data", 0.8, "USDC", "Full text of 12 papers", true],
      ["r1", 11.5, "gpu.compute.hbar", "0.0.4830044", "compute", 1.1, "HBAR", "Embed and cluster 12 papers", true],
      ["r1", 12, "summarizer.agent.hbar", "0.0.4900230", "agent", 0.35, "HBAR", "Summarise each cluster", true],
      ["r2", 52.2, "bench.dbcompare.io", "0.0.4821111", "data", 1.2, "USDC", "Benchmark results, 5 databases", true],
      ["r2", 52.6, "pricing.x402.dev", "0.0.4822222", "data", 0.15, "USDC", "Current price sheets", true],
      ["r2", 53, "gpu.compute.hbar", "0.0.4830044", "compute", 2.9, "HBAR", "Re-run benchmarks at 10M vectors", true],
      ["r3", 99.1, "crunch.companies-api.com", "0.0.4823333", "data", 0.9, "USDC", "Funding data for 40 wallet startups", false],
      ["r3", 99.3, "gpu.compute.hbar", "0.0.4830044", "compute", 0.7, "HBAR", "Cluster companies by category", false],
    ],
  },
  shopper: {
    tasks: [
      ["s1", 20, "Find the best price on a 27-inch 4K monitor", "done", 1],
      ["s2", 70, "Watch noise-cancelling headphones for a price drop", "running"],
    ],
    pays: [
      ["s1", 20.1, "prices.shopgraph.io", "0.0.4840001", "data", 0.12, "USDC", "Prices across 9 stores", true],
      ["s1", 20.3, "reviews.x402.dev", "0.0.4840002", "data", 0.08, "USDC", "Review summaries for 4 models", true],
      ["s1", 20.6, "coupons.agent.hbar", "0.0.4900301", "agent", 0.05, "HBAR", "Find a working coupon code", true],
      ["s2", 70.1, "prices.shopgraph.io", "0.0.4840001", "data", 0.12, "USDC", "Daily price check", true],
      ["s2", 94.1, "prices.shopgraph.io", "0.0.4840001", "data", 0.12, "USDC", "Daily price check", true],
      ["s2", 118.1, "prices.shopgraph.io", "0.0.4840001", "data", 0.12, "USDC", "Daily price check", true],
      ["s2", 118.2, "alerts.notify-api.com", "0.0.4840003", "service", 0.01, "HBAR", "Push alert to owner", false],
    ],
  },
};

/** The demo agent's log for the current week. */
export function demoEvents(id: string, now = new Date()): AgentEvent[] {
  const s = SCRIPTS[id];
  if (!s) return [];
  const week = isoWeek(now);
  const t0 = Date.parse(week.start);
  // Keep every event in the past: squeeze the script into the part of the week that has happened.
  const elapsedH = Math.max(6, (now.getTime() - t0) / 3600000 - 1);
  const scale = Math.min(1, elapsedH / 125);
  const at = (h: number) => new Date(t0 + h * scale * 3600000).toISOString();
  const agent = DEMO_AGENTS.find((a) => a.id === id)!;
  const tasks: AgentEvent[] = s.tasks.map(([tid, h, goal, status, budget]) => ({ type: "task", id: tid, at: at(h), goal, status, budgetUsd: budget }));
  const pays: AgentEvent[] = s.pays.map(([task, h, payee, account, kind, usd, token, why, used], i) => {
    const ts = t0 / 1000 + Math.round(h * scale * 3600);
    return {
      type: "payment",
      id: `${id}-p${i + 1}`,
      task,
      at: at(h),
      payee,
      payeeAccount: account,
      kind,
      amountUsd: usd,
      token,
      network: "hedera-testnet",
      txId: `${agent.hederaAccount}@${ts}.${String(100000000 + i * 7919).slice(1)}`,
      why,
      used,
    };
  });
  return [...tasks, ...pays];
}
