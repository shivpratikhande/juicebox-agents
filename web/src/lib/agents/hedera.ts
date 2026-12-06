// Hedera: where agent receipts are anchored, and where agents pay.
//
// Write: every signed agent receipt is submitted to a Hedera Consensus Service (HCS) topic. HCS
// gives each message a consensus timestamp and sequence number, so the receipt's signed digest is
// in a public, ordered, tamper-proof log the moment it is sent.
// Read: anyone reads the topic back from the public mirror node (no keys), and we check every
// message's EIP-712 signature again. Payments are checked against the mirror node too.
//
// Keys (web/.env.local): HEDERA_ACCOUNT_ID, HEDERA_PRIVATE_KEY (ECDSA hex or DER), optional
// HEDERA_TOPIC_ID (created on first send when missing), HEDERA_NETWORK (testnet by default).

import { AccountId, Client, Hbar, PrivateKey, TopicCreateTransaction, TopicMessageSubmitTransaction, TransferTransaction } from "@hashgraph/sdk";
import { hcsMessage, type SignedAgentReceipt } from "./core";

export const HEDERA_NETWORK = (process.env.HEDERA_NETWORK || "testnet") as "testnet" | "mainnet" | "previewnet";
export const MIRROR = `https://${HEDERA_NETWORK}.mirrornode.hedera.com`;
export const hashscanTx = (txId: string) => `https://hashscan.io/${HEDERA_NETWORK}/transaction/${mirrorTxId(txId)}`;
export const hashscanTopic = (topicId: string) => `https://hashscan.io/${HEDERA_NETWORK}/topic/${topicId}`;
export const hashscanAccount = (id: string) => `https://hashscan.io/${HEDERA_NETWORK}/account/${id}`;

export function hederaReady() {
  return !!(process.env.HEDERA_ACCOUNT_ID && process.env.HEDERA_PRIVATE_KEY);
}
export function hederaTopic(): string | undefined {
  return process.env.HEDERA_TOPIC_ID?.trim() || createdTopic;
}
let createdTopic: string | undefined;

function parseKey(raw: string) {
  const k = raw.trim().replace(/^0x/, "");
  if (k.startsWith("30")) return PrivateKey.fromStringDer(k);
  if ((process.env.HEDERA_KEY_TYPE || "").toLowerCase() === "ed25519") return PrivateKey.fromStringED25519(k);
  return PrivateKey.fromStringECDSA(k);
}

function client() {
  if (!hederaReady()) throw new Error("HEDERA_ACCOUNT_ID and HEDERA_PRIVATE_KEY are not set. Create a testnet account at portal.hedera.com and add them to web/.env.local.");
  const c = Client.forName(HEDERA_NETWORK);
  const key = parseKey(process.env.HEDERA_PRIVATE_KEY!);
  c.setOperator(AccountId.fromString(process.env.HEDERA_ACCOUNT_ID!), key);
  return { c, key };
}

/** Create the topic receipts go to. Only the operator key may submit, so the log cannot be spammed. */
export async function createTopic(memo = "Juicebox for Agents: signed agent receipts") {
  const { c, key } = client();
  try {
    const tx = await new TopicCreateTransaction().setTopicMemo(memo).setSubmitKey(key.publicKey).execute(c);
    const rc = await tx.getReceipt(c);
    createdTopic = rc.topicId!.toString();
    return createdTopic;
  } finally {
    c.close();
  }
}

/** Submit a signed receipt to the HCS topic. Returns where it landed. */
export async function anchorReceipt(r: SignedAgentReceipt): Promise<NonNullable<SignedAgentReceipt["hcs"]>> {
  if (!r.signature) throw new Error("Sign the receipt before anchoring it.");
  const topicId = hederaTopic() ?? (await createTopic());
  const { c } = client();
  try {
    const tx = await new TopicMessageSubmitTransaction().setTopicId(topicId).setMessage(JSON.stringify(hcsMessage(r))).execute(c);
    const rc = await tx.getReceipt(c);
    return { topicId, sequence: Number(rc.topicSequenceNumber ?? 0), txId: tx.transactionId.toString(), at: new Date().toISOString() };
  } finally {
    c.close();
  }
}

/** A real agent payment: send HBAR from the agent's account and return the Hedera transaction id. */
export async function payHbar(to: string, hbar: number, memo: string) {
  const { c } = client();
  try {
    const from = AccountId.fromString(process.env.HEDERA_ACCOUNT_ID!);
    const tx = await new TransferTransaction().addHbarTransfer(from, new Hbar(-hbar)).addHbarTransfer(AccountId.fromString(to), new Hbar(hbar)).setTransactionMemo(memo.slice(0, 100)).execute(c);
    await tx.getReceipt(c);
    return tx.transactionId.toString();
  } finally {
    c.close();
  }
}

export type HcsEntry = { sequence: number; consensusAt: string; payload: ReturnType<typeof hcsMessage> | null; raw: string };

/** Read a topic back from the public mirror node (newest first). */
export async function readTopic(topicId: string, limit = 50): Promise<HcsEntry[]> {
  const res = await fetch(`${MIRROR}/api/v1/topics/${topicId}/messages?order=desc&limit=${limit}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`Mirror node answered ${res.status} for topic ${topicId}`);
  const j = (await res.json()) as { messages?: { sequence_number: number; consensus_timestamp: string; message: string }[] };
  return (j.messages ?? []).map((m) => {
    const raw = Buffer.from(m.message, "base64").toString("utf8");
    let payload: HcsEntry["payload"] = null;
    try {
      payload = JSON.parse(raw);
    } catch {}
    return { sequence: m.sequence_number, consensusAt: new Date(Number(m.consensus_timestamp.split(".")[0]) * 1000).toISOString(), payload, raw };
  });
}

/** 0.0.123@1700000000.000000001 -> 0.0.123-1700000000-000000001 (mirror node and HashScan form). */
export function mirrorTxId(txId: string) {
  const [acct, ts] = txId.split("@");
  if (!ts) return txId;
  return `${acct}-${ts.replace(".", "-")}`;
}

export type TxCheck = { found: boolean; status?: string; consensusAt?: string; memo?: string };

/** Is this payment really on Hedera? */
export async function checkPayment(txId: string): Promise<TxCheck> {
  try {
    const res = await fetch(`${MIRROR}/api/v1/transactions/${mirrorTxId(txId)}`, { next: { revalidate: 300 } });
    if (!res.ok) return { found: false };
    const j = (await res.json()) as { transactions?: { result: string; consensus_timestamp: string; memo_base64?: string }[] };
    const t = j.transactions?.[0];
    if (!t) return { found: false };
    return { found: true, status: t.result, consensusAt: new Date(Number(t.consensus_timestamp.split(".")[0]) * 1000).toISOString(), memo: t.memo_base64 ? Buffer.from(t.memo_base64, "base64").toString("utf8") : undefined };
  } catch {
    return { found: false };
  }
}
