# KudoSeal

Performance bonuses, sealed on-chain. Confidential employee incentives on BNB Smart Chain testnet, powered by Zama FHE.
Built for the BNB Privacy Hackathon (Zama track, Dec 2026 – Jan 2027).

**Live demo:** https://mavrkz.github.io/kudoseal/ · **Dashboard:** https://mavrkz.github.io/kudoseal/app.html

Performance bonuses differ from person to person, and that difference is
sensitive. On a public chain every amount is visible to everyone. KudoSeal
keeps each bonus encrypted end-to-end: HR registers employees with
encrypted bonus amounts, the contract accumulates an encrypted batch
total, and each employee can decrypt only their own bonus. An optional
auditor can verify the batch total without seeing individual bonuses.

## Architecture

- `contracts/KudoSeal.sol` — inherits `ZamaBscConfig` (BSC mainnet 56 /
  BSC testnet 97 coprocessor config from `@fhevm/solidity`).
- Amounts are `euint64` handles. `addRecipient` takes an `externalEuint64`
  + input proof, converts via `FHE.fromExternal`, grants ACL:
  `allowThis` (contract keeps computing), `allow(amount, recipient)`
  (only that employee may user-decrypt). Admin gets no decrypt access to
  individual amounts.
- Batch total accumulates with `FHE.add`; at `finalizeBatch` the auditor
  (if set) receives `FHE.allow(total, auditor)` — total only, never
  per-employee amounts.
- Public on-chain: batch count, employee addresses, employee count,
  finalized flag. Never amounts.

## Run the tests (local FHEVM mock, zero cost)

```bash
npm install
npx hardhat test test/KudoSeal.ts
```

Covered: batch creation + registration; mass send (`addRecipients`, one
tx, different encrypted USD amount per employee); employee decrypts own
bonus ($450.00); employee A cannot decrypt B's bonus; auditor decrypts
the correct total ($775.00) after finalize; non-admin rejected.

Status 24 Dec 2026: **8/8 tests passing** on the local mock, and a live
BSC-testnet smoke test passed end-to-end (mass send $450 + $325, each
employee decrypted only their own, auditor total $775, A→B ACL-denied).
Evidence: `submission/smoke-test-evidence.md`. Reproduce with
`node scripts/smoke-test.mjs`.

## Roadmap

- 22 Dec: Zama workshop — confirm BSC testnet relayer/SDK preset, cUSDT
  wrapper addresses, faucet.
- Testnet deploy (chain 97): **REDEPLOYED 24 Dec 2026 (mass sender)** at
  `0x644b01af107ea7c5ddb00f21d844452aa9d0d7ba`, tx
  `0x1d2d8d2e4e50760a7da0658cb8dd9d18a54b35c20c596db98b969a992743c399`,
  gasUsed 2,044,058, deployer/admin
  `0xf9916ea0cDbad7F48cdD910921024D4B1e0354a7` (funded 0.1 tBNB by Helmy).
  Explorer: https://testnet.bscscan.com/address/0x644b01af107ea7c5ddb00f21d844452aa9d0d7ba
  On-chain reads verified: `admin()` = deployer, `batchCount()` = 0,
  `confidentialProtocolId()` = 10001. Record:
  `deployment-bsc-testnet.json`. Zama BSC-testnet config from
  `@fhevm/solidity`: ACL
  `0x9Adac873Ae2f737AF011f0778305Cff0B220ac36`, Coprocessor
  `0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08`, KMSVerifier
  `0x1F7CAD0c05fDED5F988683AdfDB4F242b310cdcB`.
- Web app (`app/`): landing + dashboard with wallet login gate. HR mass
  sends a batch (name + address + USD amount per row; names stay in the
  browser, on-chain only address + encrypted amount), employee decrypts
  own bonus, auditor decrypts total. EN/ID toggle.
- Submit by 15 Jan 2027 23:59 UTC: codebase, app website, X post, video.
