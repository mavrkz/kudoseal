# HackQuest submission draft — KudoSeal (Zama track)
# Status: DRAFT ONLY. Nothing submitted, nothing posted. Deadline 15 Jan 2027 23:59 UTC.

## Project name
KudoSeal — Performance Bonuses, Sealed On-Chain

## One-liner
Employee performance bonuses where every amount stays FHE-encrypted
on-chain: employees decrypt only their own bonus, auditors verify only
the batch total.

## Description (final, marketing version — see description-final.md)

**One-liner:** KudoSeal lets companies mass-send performance bonuses on-chain where every amount stays encrypted — each employee opens only their own bonus, and an auditor can verify the total without seeing what anyone got.

## The problem nobody puts on a blockchain

A salary is a band. A performance bonus is a verdict.

Two people sit at the same desk, do the same job, and at the end of the quarter one gets $450 and the other gets $325. That $125 difference says something about how the company rates them — and that is exactly the number nobody wants on a public ledger, in a leaked spreadsheet, or in a group chat screenshot. Bonus data leaks all the time: an HR spreadsheet forwarded to the wrong thread, a payroll export left in a shared drive, a manager who talks. Once people can compare, the incentive stops motivating and starts dividing. HR knows this, which is why bonuses live in locked files and private conversations — and why almost no company would ever put them on a transparent chain.

That is the wall confidential finance has to break. Not "privacy" as a feature. The specific, uncomfortable fact that the most motivating money a company pays is also the money it can least afford to show.

## What KudoSeal does

KudoSeal is a performance-bonus system built on Zama FHE (Fully Homomorphic Encryption) on BNB Smart Chain. HR sends a whole bonus batch as a mass send — 25 employees per transaction, with larger lists auto-chunked into sequential transactions (the per-transaction FHE compute limit): a list of employees, each with a different USD amount, every amount encrypted in the browser before it ever touches the chain. On-chain, the public sees wallet addresses, how many people were in the batch, and whether the batch is finalized. That is all. No amounts. No names — employee names exist only as labels in the HR dashboard, never on-chain.

Then the part that makes it a bonus system instead of a vault:

- **HR** creates a batch, fills in name + wallet + USD bonus per row, and mass-sends. Up to 25 employees per transaction, auto-chunked beyond that, a different encrypted amount per employee, denominated in USD (USDC/USDT). The dashboard shows the sending wallet's balance and gas readiness before anything is signed, so there are no surprises mid-batch.
- **Each employee** connects their wallet and decrypts exactly one number: their own bonus. Not their teammate's. Not the batch. The contract's ACL grants decryption rights per amount, per person — trying to open someone else's bonus is rejected by the protocol, not by a policy page.
- **The auditor** gets one grant, at finalize: the encrypted batch total. Finance can prove the batch adds up to what was approved — $775.00 out the door — without learning that it was $450 and $325, or who got which.

Even the admin who sent the batch gets no decrypt access to individual amounts after the fact. The seal is not a promise. It is the access-control list.

## Why FHE, why Zama

Most "private payment" designs hide amounts by moving them off-chain or into a mixer-style pool, and then auditability dies: nobody can prove the total. KudoSeal needs the opposite shape — amounts hidden, arithmetic public. The contract adds encrypted bonuses into an encrypted total with `FHE.add`, so the total an auditor decrypts is computed by the contract from the same ciphertexts employees decrypt individually. There is no second set of books to trust. Zama's protocol on BNB Smart Chain gives us that computation plus per-handle ACL grants (`FHE.allow`) that map one-to-one onto the HR / employee / auditor roles. Confidentiality here is not decoration on a payroll app; remove the encryption and the product is the leak it was built to prevent.

## Proven end-to-end, not a mockup

KudoSeal is live on BSC testnet and the full loop has already run with real encrypted inputs through the official Zama relayer:

- **Mass send, one transaction:** batch #1 sent $450.00 + $325.00 to two employees in a single `addRecipients` call.
- **Employee A decrypted their own bonus:** $450.00. **Employee B:** $325.00.
- **Auditor decrypted the batch total only:** $775.00.
- **Employee A tried to decrypt B's bonus: denied by ACL.** The exact failure the product exists to guarantee.
- **Scale test, 273 employees:** batch #2 registered 273 recipients with different encrypted amounts ($1.00–$3.72). One transaction for all 273 reverts (FHE compute limit; 50 also reverts), so it went in as 11 chunk transactions of 25. Auditor decrypted the total $644.28, matching exactly; recipient #1 and #273 each opened only their own amount, and #1 trying to open #2's or #273's was ACL-denied. Evidence: `submission/scale-test-273-evidence.md`.
- **8/8 tests passing** in the local FHEVM mock suite: mass send, own-bonus decryption, cross-employee denial, auditor total, non-admin rejection, malformed batch rejection.

Every transaction is public and checkable on BscScan. The amounts are not — that contrast is the demo.

Try it: **https://mavrkz.github.io/kudoseal/** (dashboard at `/app.html`, wallet login, English/Indonesian). Code: **https://github.com/mavrkz/kudoseal**. Contract (BSC testnet, chain 97): `0x644b01af107ea7c5ddb00f21d844452aa9d0d7ba`.

## Why incentives, not just payroll

Payroll is predictable: same people, similar amounts, every month. Bonuses are where confidentiality actually bites — irregular, unequal by design, and tied to how the company judges you. KudoSeal is built for that sharper case: quarterly performance bonuses, sales commissions, retention awards, project-completion incentives. The mass-sender flow matches how HR already works (a list, one approval, one mass send), names stay off-chain where they belong, and the auditor view answers the one question finance asks — "does the total match the approved budget?" — without creating a new leak to answer it.

## Roadmap, honestly

Today KudoSeal records bonus amounts as FHE-encrypted USD values and proves who may open them. The next steps, in order:

1. **Confidential settlement** — pay the bonus in a confidential token (cUSDT/USDC) so the encrypted amount and the money movement are the same object, claimable by the employee.
2. **Mainnet deployment** on BNB Smart Chain when Zama's mainnet support lands, with the same contract and ACL model.
3. **HRIS integration** — import the bonus list from the tools HR already uses, so the mass-send list is generated, not typed.
4. **Employee notifications and claim flow**, so opening your bonus feels like opening a payslip, not using a dApp.

## The short version

Companies will not put performance bonuses on a public chain, and they are right not to. KudoSeal seals each amount with FHE, mass-sends the batch (25 per transaction, auto-chunked), lets every employee open only their own number, and lets an auditor verify the total — proven live on BSC testnet, with the denial case tested too. The bonus stays motivating. The comparison never starts.

**KudoSeal — performance bonuses, sealed on-chain.**

## Links
- Contract (BSC testnet, chain 97): 0x644b01af107ea7c5ddb00f21d844452aa9d0d7ba
  https://testnet.bscscan.com/address/0x644b01af107ea7c5ddb00f21d844452aa9d0d7ba
- Codebase: https://github.com/mavrkz/kudoseal
- App website: https://mavrkz.github.io/kudoseal/ (dashboard: /app.html)
- X post: TODO (draft needs Helmy's exact-text approval before posting)
- Video pitch: TODO (script from the three-view demo flow)

## Remaining before submission
1. DONE 23 Dec: official preset is bscTestnet (@zama-fhe/sdk/chains, chain 97, testnet relayer no API key); cUSDT = prize currency, not an integration requirement.
2. DONE 24 Dec: relayer wired; live smoke test passed (evidence above).
3. DONE 24 Dec: repo + GitHub Pages demo published and verified HTTP 200.
4. Record video pitch; draft + approve X post; submit on HackQuest.
