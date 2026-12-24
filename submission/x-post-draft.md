# KudoSeal — X post draft (24 Dec 2026, awaiting Helmy approval, not posted)

A salary is a band. A bonus is a verdict.

Meet KudoSeal: performance bonuses, sealed on-chain with @zama FHE on @BNBCHAIN.

HR mass-sends a bonus batch — a different USD amount per employee, every amount encrypted, names never on-chain. Each employee opens only their own bonus. An auditor verifies the total, nothing more. Try opening a colleague's: denied by ACL.

Proven end-to-end on BSC testnet at scale: 273 employees, 273 different encrypted amounts, sent in 11 chunk transactions of 25 (the FHE compute limit per transaction — so the dashboard auto-chunks). Auditor decrypted the total: $644.28, matching exactly. Recipients opened only their own; cross-checks were ACL-denied.

Demo: https://mavrkz.github.io/kudoseal/
Code: https://github.com/mavrkz/kudoseal

Built for the BNB Privacy Hackathon.
