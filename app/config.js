// KudoSeal web app config — BSC testnet deployment (24 Dec 2026, KudoSeal rename).
// Official Zama SDK preset confirmed 23 Dec 2026 from zama-ai/sdk docs:
// bscTestnet (chain 97); the shared testnet relayer needs no API key and
// its URL comes from the preset, so relayerUrl stays null (no guessing).
export const CONFIG = {
  chainId: 97,
  chainName: "BNB Smart Chain Testnet",
  rpcUrl: "https://data-seed-prebsc-1-s1.binance.org:8545",
  contract: "0x644b01af107ea7c5ddb00f21d844452aa9d0d7ba",
  explorer: "https://testnet.bscscan.com/address/0x644b01af107ea7c5ddb00f21d844452aa9d0d7ba",
  // From @fhevm/solidity ZamaBscConfig (see README-GAJIRAHASIA.md)
  acl: "0x9Adac873Ae2f737AF011f0778305Cff0B220ac36",
  coprocessor: "0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08",
  kmsVerifier: "0x1F7CAD0c05fDED5F988683AdfDB4F242b310cdcB",
  relayerUrl: null, // supplied by the bscTestnet preset in @zama-fhe/sdk/chains
  sdkPreset: "bscTestnet",
  // cUSDT is the hackathon prize currency (Zama announcement 15 Dec 2026),
  // not an app integration requirement; test mock on BSC testnet is cUSDCMock.
  cUsdt: null,
};

export const ABI = [
  "function admin() view returns (address)",
  "function auditor() view returns (address)",
  "function batchCount() view returns (uint256)",
  "function batchInfo(uint256) view returns (uint256 recipientCount, bool finalized)",
  "function isRecipient(uint256,address) view returns (bool)",
  "function myAmount(uint256) view returns (bytes32)",
  "function batchTotal(uint256) view returns (bytes32)",
  "function createBatch() returns (uint256)",
  "function addRecipient(uint256,address,bytes32,bytes)",
  "function addRecipients(uint256,address[],bytes32[],bytes[])",
  "function finalizeBatch(uint256)",
  "function setAuditor(address)",
  "event BatchCreated(uint256 indexed batchId)",
  "event RecipientAdded(uint256 indexed batchId, address indexed recipient)",
  "event BatchFinalized(uint256 indexed batchId, uint256 recipientCount)",
];
