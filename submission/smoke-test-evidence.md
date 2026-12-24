# KudoSeal smoke test evidence — BSC testnet (24 Dec 2026)

Live end-to-end run against the deployed contract, real encrypted inputs
via `@zama-fhe/sdk` 3.10.0 (`bscTestnet` preset, official testnet relayer
`https://relayer.testnet.zama.org`, no API key). Amounts are USD cents.

- Contract: `0x644b01af107ea7c5ddb00f21d844452aa9d0d7ba` (chain 97)
  https://testnet.bscscan.com/address/0x644b01af107ea7c5ddb00f21d844452aa9d0d7ba
- Admin / HR: `0xf9916ea0cDbad7F48cdD910921024D4B1e0354a7`
- Employee A: `0xE02D335BFa347b8A8CB803FC582c283Fa0E75C9C`
- Employee B: `0xcD7F6A0E7A0083e1096D3084Fd2b58572D9649e3`
- Auditor: `0x3c818Fa1c7B07F2A8861A97B75579cD5942545e0`
- Batch: #1

## Transactions (all success)

| Step | Tx | Gas |
| --- | --- | --- |
| setAuditor | [`0x4b8fe158…c9879`](https://testnet.bscscan.com/tx/0x4b8fe15876c86c4664c50cccbaefbd9e9fcc0ea3419ce238d74f764b3b8c9879) | 47,443 |
| createBatch | [`0x52fd1c6a…c7309`](https://testnet.bscscan.com/tx/0x52fd1c6a66666e4008e8d89c8f6ca420019d474023bd9717d233561f554c7309) | 46,984 |
| addRecipients (mass send, 1 tx, 2 employees) | [`0xc49351a7…94e5e1`](https://testnet.bscscan.com/tx/0xc49351a782bf851316c07a29e3a9c16ceec21e3b7f48a77e9253fc076c94e5e1) | 773,466 |
| finalizeBatch | [`0xdd1f0f13…60263e`](https://testnet.bscscan.com/tx/0xdd1f0f139360d05faa68b60f4383a4a86fa36ff54374fa0ca8f8a03ad660263e) | 109,508 |

`batchInfo(1)` after finalize: recipientCount 2, finalized true.

## Decryption via Zama relayer (EIP-712 permit per wallet)

- Employee A decrypted own bonus: **45000 cents = $450.00** ✓
- Employee B decrypted own bonus: **32500 cents = $325.00** ✓
- Auditor decrypted batch total only: **77500 cents = $775.00** ✓
- Employee A attempting to decrypt B's amount: **ACL-denied**
  ("not entitled to decrypt encrypted value … needs an on-chain ACL grant") ✓

Plaintext amounts never appeared on-chain; employee names were never
sent on-chain (dashboard-local labels only).

Reproduce: `node scripts/smoke-test.mjs` (admin key read from local
mode-600 file; ephemeral employee/auditor wallets generated locally).
