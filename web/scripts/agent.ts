#!/usr/bin/env -S npx tsx
// Juicebox for Agents CLI: what an agent (or its framework) calls to log work, pay on Hedera and
// sign its weekly receipt. Everything goes to ~/.receipts/agents/<id>.jsonl, which the web app reads.
//
//   npm run agent -- init <id> "<name>" <ens> <ownerAddress>    create the agent's log and profile
//   npm run agent -- task <id> <taskId> "<goal>" [--budget 2] [--status running|done|failed|abandoned]
//   npm run agent -- pay <id> <taskId> <toAccount> <hbar> "<why>" [--payee name] [--kind data|compute|agent|service] [--usd 0.05] [--unused]
//                                                             send real HBAR on Hedera and log the payment
//   npm run agent -- log-pay <id> <taskId> <txId> <usd> "<why>" [--payee ...] [--kind ...] [--unused]
//                                                             log a payment made elsewhere (x402, HTS)
//   npm run agent -- used <id> <paymentId> [false]           mark whether a payment's result was used
//   npm run agent -- week <id>                                print this week's receipt
//   npm run agent -- anchor <id>                              sign with the agent key, write to Hedera HCS
//   npm run agent -- topic <topicId>                          read signed receipts back from a topic
//   npm run agent -- key                                      make a new agent signing key
//
// Keys (web/.env.local): HEDERA_ACCOUNT_ID, HEDERA_PRIVATE_KEY (the agent's Hedera account, pays),
// AGENT_PRIVATE_KEY or AGENT_<ID>_PRIVATE_KEY (the agent's EIP-712 signing key), HEDERA_TOPIC_ID.

import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { loadEnvLocal } from "../src/lib/receipts/env";

loadEnvLocal();
const [cmd = "help", ...rest] = process.argv.slice(2);
const opt = (name: string) => {
  const i = rest.indexOf(`--${name}`);
  return i >= 0 ? rest[i + 1] : undefined;
};
const flag = (name: string) => rest.includes(`--${name}`);
const pos = rest.filter((r, i) => !r.startsWith("--") && !(rest[i - 1]?.startsWith("--") && !["--unused"].includes(rest[i - 1])));

const DIR = process.env.AGENT_LOG_DIR || join(homedir(), ".receipts", "agents");
const file = (id: string) => join(DIR, `${id}.jsonl`);
const append = (id: string, o: object) => {
  mkdirSync(DIR, { recursive: true });
  appendFileSync(file(id), JSON.stringify(o) + "\n");
};
const now = () => new Date().toISOString();

async function main() {
  const { agentKeyFor, agentWeek, signedWeek, saveReceipt } = await import("../src/lib/agents/store");
  const { anchorReceipt, payHbar, readTopic, hashscanTopic, hashscanTx } = await import("../src/lib/agents/hedera");
  const { verifyAgentReceipt } = await import("../src/lib/agents/core");
  switch (cmd) {
    case "key": {
      const k = generatePrivateKey();
      console.log(`AGENT_PRIVATE_KEY=${k}\n# agent address (set it as the ETH address of the agent's ENS name): ${privateKeyToAccount(k).address}`);
      return;
    }
    case "init": {
      const [id, name, ens, owner] = pos;
      if (!id || !name || !ens || !owner) throw new Error('init <id> "<name>" <ens> <ownerAddress>');
      if (existsSync(file(id))) throw new Error(`${file(id)} exists already`);
      const key = agentKeyFor(id);
      append(id, { type: "profile", id, name, ens, owner, ownerEns: opt("owner-ens"), hederaAccount: process.env.HEDERA_ACCOUNT_ID, agent: key ? privateKeyToAccount(key).address : undefined });
      console.log(`Created ${file(id)}${key ? ` (agent ${privateKeyToAccount(key).address})` : " (no AGENT_PRIVATE_KEY yet: run `npm run agent -- key`)"}`);
      return;
    }
    case "task": {
      const [id, taskId, goal] = pos;
      append(id, { type: "task", id: taskId, at: now(), goal, status: opt("status") ?? "running", budgetUsd: opt("budget") ? Number(opt("budget")) : undefined });
      console.log(`Task ${taskId} logged.`);
      return;
    }
    case "pay": {
      const [id, taskId, to, hbar, why] = pos;
      if (!id || !taskId || !to || !hbar || !why) throw new Error('pay <id> <taskId> <toAccount> <hbar> "<why>"');
      const txId = await payHbar(to, Number(hbar), `juicebox:${taskId}:${why}`);
      const pid = `p${Date.now().toString(36)}`;
      append(id, { type: "payment", id: pid, task: taskId, at: now(), payee: opt("payee") ?? to, payeeAccount: to, kind: opt("kind") ?? "service", amountUsd: Number(opt("usd") ?? Number(hbar) * 0.17), token: "HBAR", network: "hedera-testnet", txId, why, used: !flag("unused") });
      console.log(`Paid ${hbar} HBAR to ${to}: ${hashscanTx(txId)}  (payment ${pid})`);
      return;
    }
    case "log-pay": {
      const [id, taskId, txId, usd, why] = pos;
      const pid = `p${Date.now().toString(36)}`;
      append(id, { type: "payment", id: pid, task: taskId, at: now(), payee: opt("payee") ?? "unknown", payeeAccount: opt("to") ?? "", kind: opt("kind") ?? "service", amountUsd: Number(usd), token: opt("token") ?? "USDC", network: opt("network") ?? "hedera-testnet", txId, why, used: !flag("unused") });
      console.log(`Logged payment ${pid}.`);
      return;
    }
    case "used": {
      const [id, paymentId, val] = pos;
      const lines = readFileSync(file(id), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
      for (const l of lines) if (l.type === "payment" && l.id === paymentId) l.used = val !== "false";
      writeFileSync(file(id), lines.map((l) => JSON.stringify(l)).join("\n") + "\n");
      console.log(`Payment ${paymentId} used=${val !== "false"}`);
      return;
    }
    case "week":
    case "anchor": {
      const id = pos[0];
      const w = agentWeek(id);
      if (!w) throw new Error(`No agent ${id}`);
      console.log(`${w.profile.ens}  ${w.period}  spent $${w.spendUsd.toFixed(2)}  wasted $${w.wasteUsd.toFixed(2)}  trust ${w.trust}  tasks ${w.tasksDone}/${w.tasks.length}`);
      for (const p of w.payments) console.log(`  ${p.category.padEnd(16)} $${p.amountUsd.toFixed(3).padStart(7)}  ${p.payee}  ${p.why}${p.waste ? `  [${p.waste}]` : ""}`);
      if (cmd === "week") return;
      const r = await signedWeek(w);
      if (!r.signature) throw new Error("No agent signing key: set AGENT_PRIVATE_KEY (npm run agent -- key)");
      const v = await verifyAgentReceipt(r);
      if (!v.ok) throw new Error("Receipt failed verification");
      const hcs = await anchorReceipt(r);
      saveReceipt(id, { ...r, hcs });
      console.log(`Anchored on Hedera: topic ${hcs.topicId} message #${hcs.sequence}\n  ${hashscanTopic(hcs.topicId)}\n  Set ENS text record juicebox.hcs=${hcs.topicId} on ${w.profile.ens}`);
      return;
    }
    case "topic": {
      const entries = await readTopic(pos[0]);
      for (const e of entries) console.log(`#${e.sequence} ${e.consensusAt} ${e.payload?.ens ?? "?"} ${e.payload?.period ?? ""} trust=${e.payload?.trust ?? "?"} digest=${e.payload?.digest?.slice(0, 18) ?? "?"}`);
      return;
    }
    default:
      console.log(readFileSync(new URL(import.meta.url), "utf8").split("\n").filter((l) => l.startsWith("//")).map((l) => l.slice(3)).join("\n"));
  }
}

main().catch((e) => {
  console.error(String(e instanceof Error ? e.message : e));
  process.exit(1);
});
