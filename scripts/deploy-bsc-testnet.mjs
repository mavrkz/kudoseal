// Deploy KudoSeal to BSC TESTNET (chain 97) only.
// Reads the agent EOA key from ~/workspace/testnet-wallet/agent-eoa-wallet.json
// (mode 600). Never prints the key. Refuses any chain other than 97.
import { readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { createPublicClient, createWalletClient, http, formatEther } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { bscTestnet } from 'viem/chains';

const RPC = process.env.BSC_TESTNET_RPC || 'https://data-seed-prebsc-1-s1.binance.org:8545';
const wallet = JSON.parse(readFileSync(`${homedir()}/workspace/testnet-wallet/agent-eoa-wallet.json`, 'utf8'));
const account = privateKeyToAccount(`0x${wallet.private_key.replace(/^0x/, '')}`);
if (account.address.toLowerCase() !== wallet.address.toLowerCase()) throw new Error('address mismatch');

const chain = { ...bscTestnet, rpcUrls: { default: { http: [RPC] } } };
const pub = createPublicClient({ chain, transport: http(RPC) });
const chainId = await pub.getChainId();
if (chainId !== 97) throw new Error(`refusing: chainId ${chainId} != 97`);
const balance = await pub.getBalance({ address: account.address });
console.log('deployer', account.address, 'balance', formatEther(balance), 'tBNB');
if (balance === 0n) throw new Error('empty tBNB balance — fund via faucet first');

const artifact = JSON.parse(readFileSync(new URL('../artifacts/contracts/KudoSeal.sol/KudoSeal.json', import.meta.url), 'utf8'));
const wc = createWalletClient({ account, chain, transport: http(RPC) });
const hash = await wc.deployContract({ abi: artifact.abi, bytecode: artifact.bytecode });
console.log('tx', hash);
const receipt = await pub.waitForTransactionReceipt({ hash });
console.log('contract', receipt.contractAddress, 'gasUsed', receipt.gasUsed.toString(), 'status', receipt.status);
let previous = null;
try { previous = JSON.parse(readFileSync(new URL('../deployment-bsc-testnet.json', import.meta.url), 'utf8')); } catch {}
const history = previous ? [...(previous.history ?? []), { contract: previous.contract, tx: previous.tx, deployer: previous.deployer, gasUsed: previous.gasUsed, deployedAt: previous.deployedAt, note: previous.note ?? 'KudoSeal (pre-mass-sender)' }] : [];
writeFileSync(new URL('../deployment-bsc-testnet.json', import.meta.url), JSON.stringify({
  network: 'bsc-testnet', chainId: 97, contractName: 'KudoSeal',
  contract: receipt.contractAddress, tx: hash,
  deployer: account.address, gasUsed: receipt.gasUsed.toString(),
  deployedAt: new Date().toISOString(), history,
}, null, 2));
