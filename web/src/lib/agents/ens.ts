// ENS: the agent's identity. An agent is a subname of its owner (travel.shiv.eth), the name points
// at the agent's signing address, and two text records tell anyone where its receipts are:
//   juicebox.hcs    the Hedera topic its signed receipts go to
//   juicebox.trust  its latest trust score (0-100)
// So "can I trust travel.shiv.eth?" is one lookup: resolve the name, read its Hedera topic, check
// that every receipt there is signed by the address the name points to.

import { createPublicClient, http, type Address } from "viem";
import { mainnet, sepolia } from "viem/chains";
import { normalize } from "viem/ens";

export const ENS_TEXT_TOPIC = "juicebox.hcs";
export const ENS_TEXT_TRUST = "juicebox.trust";

const net = (process.env.ENS_NETWORK || "mainnet") === "sepolia" ? sepolia : mainnet;
export const ENS_APP = net.id === sepolia.id ? "https://sepolia.app.ens.domains" : "https://app.ens.domains";

function ensClient() {
  return createPublicClient({ chain: net, transport: http(process.env.ENS_RPC_URL || undefined) });
}

export type EnsAgent = { name: string; address?: Address; topic?: string; trust?: string; avatar?: string; description?: string; error?: string };

export async function resolveAgentName(name: string): Promise<EnsAgent> {
  let n: string;
  try {
    n = normalize(name.trim().toLowerCase());
  } catch {
    return { name, error: "Not a valid ENS name" };
  }
  const c = ensClient();
  try {
    const address = (await c.getEnsAddress({ name: n })) ?? undefined;
    const [topic, trust, avatar, description] = await Promise.all(
      [ENS_TEXT_TOPIC, ENS_TEXT_TRUST, "avatar", "description"].map((key) => c.getEnsText({ name: n, key }).catch(() => null)),
    );
    return { name: n, address, topic: topic ?? undefined, trust: trust ?? undefined, avatar: avatar ?? undefined, description: description ?? undefined };
  } catch (e) {
    return { name: n, error: String(e instanceof Error ? e.message : e).slice(0, 160) };
  }
}
