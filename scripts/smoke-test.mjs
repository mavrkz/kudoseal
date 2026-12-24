// KudoSeal smoke test — BSC TESTNET (chain 97) only, 24 Dec 2026.
// Admin (agent EOA) mass-sends encrypted USD bonuses to 2 ephemeral
// employees; each decrypts own amount via Zama relayer; auditor decrypts
// total; A decrypting B must be ACL-denied. Keys never printed.
import { readFileSync, writeFileSync, existsSync, chmodSync } from 'node:fs';
import { homedir } from 'node:os';
import { createPublicClient, createWalletClient, http, formatEther } from 'viem';
import { privateKeyToAccount, generatePrivateKey } from 'viem/accounts';
import { bscTestnet } from 'viem/chains';
import { ZamaSDK } from '@zama-fhe/sdk';
import { createConfig } from '@zama-fhe/sdk/viem';
import { node } from '@zama-fhe/sdk/node';
import { bscTestnet as fheBscTestnet } from '@zama-fhe/sdk/chains';

const RPC = process.env.BSC_TESTNET_RPC || 'https://data-seed-prebsc-1-s1.binance.org:8545';
const CONTRACT = '0x644b01af107ea7c5ddb00f21d844452aa9d0d7ba';
const ABI = [
  { type: 'function', name: 'admin', stateMutability: 'view', inputs: [], outputs: [{ type: 'address' }] },
  { type: 'function', name: 'auditor', stateMutability: 'view', inputs: [], outputs: [{ type: 'address' }] },
  { type: 'function', name: 'batchCount', stateMutability: 'view', inputs: [], outputs: [{ type: 'uint256' }] },
  { type: 'function', name: 'batchInfo', stateMutability: 'view', inputs: [{ type: 'uint256' }], outputs: [{ type: 'uint256' }, { type: 'bool' }] },
  { type: 'function', name: 'setAuditor', stateMutability: 'nonpayable', inputs: [{ type: 'address' }], outputs: [] },
  { type: 'function', name: 'createBatch', stateMutability: 'nonpayable', inputs: [], outputs: [{ type: 'uint256' }] },
  { type: 'function', name: 'addRecipients', stateMutability: 'nonpayable', inputs: [{ type: 'uint256' }, { type: 'address[]' }, { type: 'bytes32[]' }, { type: 'bytes[]' }], outputs: [] },
  { type: 'function', name: 'finalizeBatch', stateMutability: 'nonpayable', inputs: [{ type: 'uint256' }], outputs: [] },
  { type: 'function', name: 'myAmount', stateMutability: 'view', inputs: [{ type: 'uint256' }], outputs: [{ type: 'bytes32' }] },
  { type: 'function', name: 'batchTotal', stateMutability: 'view', inputs: [{ type: 'uint256' }], outputs: [{ type: 'bytes32' }] },
  { type: 'event', name: 'BatchCreated', inputs: [{ type: 'uint256', indexed: true, name: 'batchId' }] },
];

const chain = { ...bscTestnet, rpcUrls: { default: { http: [RPC] } } };
const pub = createPublicClient({ chain, transport: http(RPC) });
if ((await pub.getChainId()) !== 97) throw new Error('refusing: not chain 97');

const wallet = JSON.parse(readFileSync(`${homedir()}/workspace/testnet-wallet/agent-eoa-wallet.json`, 'utf8'));
const admin = privateKeyToAccount(`0x${wallet.private_key.replace(/^0x/, '')}`);
console.log('admin', admin.address, 'balance', formatEther(await pub.getBalance({ address: admin.address })), 'tBNB');
const onchainAdmin = await pub.readContract({ address: CONTRACT, abi: ABI, functionName: 'admin' });
if (onchainAdmin.toLowerCase() !== admin.address.toLowerCase()) throw new Error('admin mismatch');

// Ephemeral employee/auditor wallets (persisted mode 600, never printed)
const ephPath = new URL('./smoke-wallets.json', import.meta.url);
let eph;
if (existsSync(ephPath)) eph = JSON.parse(readFileSync(ephPath, 'utf8'));
else {
  eph = { employeeA: generatePrivateKey(), employeeB: generatePrivateKey(), auditor: generatePrivateKey() };
  writeFileSync(ephPath, JSON.stringify(eph), { mode: 0o600 });
  chmodSync(ephPath, 0o600);
}
const empA = privateKeyToAccount(eph.employeeA);
const empB = privateKeyToAccount(eph.employeeB);
const auditor = privateKeyToAccount(eph.auditor);
console.log('employeeA', empA.address, '\nemployeeB', empB.address, '\nauditor', auditor.address);

function sdkFor(account) {
  const wc = createWalletClient({ account, chain, transport: http(RPC) });
  const fheChain = { ...fheBscTestnet, network: RPC };
  return new ZamaSDK(createConfig({
    chains: [fheChain], publicClient: pub, walletClient: wc,
    relayers: { [fheChain.id]: node() },
  }));
}
const adminWc = createWalletClient({ account: admin, chain, transport: http(RPC) });
async function send(label, fn, args) {
  const hash = await adminWc.writeContract({ address: CONTRACT, abi: ABI, functionName: fn, args });
  const r = await pub.waitForTransactionReceipt({ hash });
  console.log(label, hash, 'gas', r.gasUsed.toString(), r.status);
  if (r.status !== 'success') throw new Error(label + ' reverted');
  return { hash, receipt: r };
}

const txs = {};
txs.setAuditor = (await send('setAuditor', 'setAuditor', [auditor.address])).hash;
const before = await pub.readContract({ address: CONTRACT, abi: ABI, functionName: 'batchCount' });
txs.createBatch = (await send('createBatch', 'createBatch', [])).hash;
const batchId = before + 1n;
console.log('batchId', batchId.toString());

const adminSdk = sdkFor(admin);
async function encrypt(cents) {
  const { encryptedValues, inputProof } = await adminSdk.encrypt({
    values: [{ value: BigInt(cents), type: 'euint64' }],
    contractAddress: CONTRACT, userAddress: admin.address,
  });
  return { handle: encryptedValues[0], inputProof };
}
console.log('encrypting $450.00 and $325.00 ...');
const eA = await encrypt(45000);
const eB = await encrypt(32500);
txs.addRecipients = (await send('addRecipients(mass)', 'addRecipients',
  [batchId, [empA.address, empB.address], [eA.handle, eB.handle], [eA.inputProof, eB.inputProof]])).hash;
txs.finalizeBatch = (await send('finalizeBatch', 'finalizeBatch', [batchId])).hash;
console.log('batchInfo', await pub.readContract({ address: CONTRACT, abi: ABI, functionName: 'batchInfo', args: [batchId] }));

async function decryptAs(account, handle, label) {
  const sdk = sdkFor(account);
  await sdk.permits.grantPermit([CONTRACT]);
  const values = await sdk.decryption.decryptValues([{ encryptedValue: handle, contractAddress: CONTRACT }]);
  const v = BigInt(values[handle]);
  console.log(label, v.toString(), 'cents = $' + (Number(v) / 100).toFixed(2));
  return v;
}
const handleA = await pub.readContract({ address: CONTRACT, abi: ABI, functionName: 'myAmount', args: [batchId], account: empA.address });
const handleB = await pub.readContract({ address: CONTRACT, abi: ABI, functionName: 'myAmount', args: [batchId], account: empB.address });
const handleTotal = await pub.readContract({ address: CONTRACT, abi: ABI, functionName: 'batchTotal', args: [batchId] });
console.log('handles', handleA, handleB, handleTotal);

const decA = await decryptAs(empA, handleA, 'A decrypts own');
const decB = await decryptAs(empB, handleB, 'B decrypts own');
const decTotal = await decryptAs(auditor, handleTotal, 'auditor decrypts total');
let aclDenied = false, aclError = '';
try {
  const v = await decryptAs(empA, handleB, 'A decrypts B (must fail)');
  aclError = 'UNEXPECTED SUCCESS: ' + v;
} catch (e) { aclDenied = true; aclError = String(e.shortMessage || e.message || e).slice(0, 300); }
console.log('A->B ACL denied:', aclDenied, aclError);

const ok = decA === 45000n && decB === 32500n && decTotal === 77500n && aclDenied;
console.log('SMOKE', ok ? 'PASS' : 'FAIL');
writeFileSync(new URL('./smoke-result.json', import.meta.url), JSON.stringify({
  ok, batchId: batchId.toString(), contract: CONTRACT,
  admin: admin.address, employeeA: empA.address, employeeB: empB.address, auditor: auditor.address,
  txs, decryptedCents: { A: decA.toString(), B: decB.toString(), total: decTotal.toString() },
  aclDenied, aclError, at: new Date().toISOString(),
}, null, 2));
if (!ok) process.exit(1);
