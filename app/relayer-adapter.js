// Relayer adapter — the ONLY place that talks to the Zama SDK/relayer.
// Wired 24 Dec 2026: @zama-fhe/sdk 3.10.0, bscTestnet preset (chain 97,
// shared testnet relayer, no API key). Encryption runs on the main thread
// (offloadEncrypt: false) so the static build needs no worker file; the
// ZK proof takes a few seconds and the UI shows progress.
// No function here signs or sends a transaction on its own; wallet signing
// always goes through the user's wallet with explicit confirmation.
import { ZamaSDK } from "@zama-fhe/sdk";
import { createConfig } from "@zama-fhe/sdk/ethers";
import { web } from "@zama-fhe/sdk/web";
import { bscTestnet } from "@zama-fhe/sdk/chains";
import { CONFIG } from "./config.js";

export function relayerReady() {
  return Boolean(CONFIG.sdkPreset);
}

/** Create the SDK bound to the user's injected wallet (EIP-1193). */
export function createSdk(ethereum) {
  const chain = { ...bscTestnet, network: CONFIG.rpcUrl };
  const config = createConfig({
    chains: [chain],
    ethereum,
    relayers: { [chain.id]: web({ offloadEncrypt: false }) },
  });
  return new ZamaSDK(config);
}

/**
 * Encrypt a bonus amount (integer rupiah) for addRecipient.
 * Returns { handle, inputProof } ready for the contract call.
 */
export async function encryptAmount(sdk, amount, userAddress) {
  const { encryptedValues, inputProof } = await sdk.encrypt({
    values: [{ value: BigInt(amount), type: "euint64" }],
    contractAddress: CONFIG.contract,
    userAddress,
  });
  return { handle: encryptedValues[0], inputProof };
}

/**
 * Encrypt many amounts in groups of at most 16 values per SDK call
 * (one big encrypt call fails; grouped calls with a shared input proof
 * per group are proven by the 273-recipient scale test).
 * Returns { handles, proofs } aligned with `amounts`.
 */
export async function encryptAmounts(sdk, amounts, userAddress, onProgress) {
  const GROUP = 16;
  const handles = [], proofs = [];
  for (let off = 0; off < amounts.length; off += GROUP) {
    const slice = amounts.slice(off, off + GROUP);
    const { encryptedValues, inputProof } = await sdk.encrypt({
      values: slice.map((a) => ({ value: BigInt(a), type: "euint64" })),
      contractAddress: CONFIG.contract,
      userAddress,
    });
    slice.forEach((_, j) => { handles[off + j] = encryptedValues[j]; proofs[off + j] = inputProof; });
    if (onProgress) onProgress(Math.min(off + GROUP, amounts.length), amounts.length);
  }
  return { handles, proofs };
}

/**
 * User-decrypt an euint64 handle the connected wallet holds ACL for.
 * Signs an EIP-712 permit first (idempotent; no prompt if one exists).
 * Returns the cleartext as BigInt. Throws when the wallet has no ACL
 * grant for the handle (NotEntitledError).
 */
export async function userDecrypt(sdk, handle) {
  await sdk.permits.grantPermit([CONFIG.contract]);
  const values = await sdk.decryption.decryptValues([
    { encryptedValue: handle, contractAddress: CONFIG.contract },
  ]);
  return BigInt(values[handle]);
}
