---
date: "2026-12-26T02:16:11.000-08:00"
tags: ["finance", "crypto", "wallets", "defi", "token-approvals"]
draft: false
title: "Token Approvals: Disconnecting Your Wallet Revokes Nothing"
image: "/images/posts/token-approvals-disconnecting-your-wallet-revokes-nothing.jpg"
topic: "finance"
description: "An old token approval can empty a wallet you stopped thinking about. How ERC-20 allowances work, why permits are sneakier, and what revoking really does."
---

On Christmas Day, attackers [pulled roughly $235,000](https://crypto.news/sifi-exploit-drains-235000-wallets/) out of wallets that had once used a swap service called Sifi. The attack didn't need anyone's seed phrase, and it didn't need anyone to sign anything that day. According to security firm Blockaid, the attackers used the contract's own public swap function to spend permissions those wallets had already granted. A day earlier, coverage of a similar attack on an old Butter Network router put losses near $3.2 million.

Most people picture a wallet as a vault with one key. On Ethereum and similar chains it's closer to a vault with one key and a list of people allowed to walk in. That list is called token approvals, and the disconnect button in your wallet doesn't touch it.

## What you agree to when you click Approve

Tokens like USDC follow a standard called ERC-20. Your balance isn't stored in your wallet. It's a number in the token's own contract, and so is a second number: the allowance, meaning how much a specific other address may move on your behalf.

A swap needs both. You call `approve(spender, amount)` on the token, then the swap contract calls `transferFrom` to pull the tokens in. Those are two separate steps, and only the first one asks for your permission.

Setting an exact amount means another approval, with another network fee, the next time you trade. So many apps request an effectively unlimited amount instead. Here's how that choice plays out for someone who swaps 500 USDC once and never returns:

| Event                                     | Exact approval | Unlimited approval |
| ----------------------------------------- | -------------- | ------------------ |
| Approve, then swap 500 USDC               | 0 left         | Unlimited left     |
| Ten months later, deposit 8,000 USDC      | 0 at risk      | 8,000 at risk      |
| The swap contract turns out to have a bug | Lose 0         | Lose up to 8,000   |

The exposure isn't the 500 USDC you traded. It's whatever amount of that token the wallet holds on the day something breaks, including money that arrived long after you left. It is limited to that token, though: an unlimited USDC approval says nothing about your other holdings.

Disconnecting doesn't help because it only stops a website from seeing your address. The allowance lives in the token contract, on-chain, and a standard approval has no expiry date.

## The spender doesn't have to be malicious

It's tempting to file this under "don't use sketchy sites." The Ekubo incident in May 2026 argues otherwise. Attackers found they could [attach extra data to a normal swap](https://revoke.cash/exploits/ekubo) and trick its routers into pulling approved tokens from other people's wallets, taking about $1.42 million. Ekubo's core pools were unaffected. The weak point was a set of helper contracts, which Revoke.cash describes as unaudited, that can't be upgraded or paused.

That last detail matters. A company can patch a server. An immutable contract with a bug keeps its bug, and it keeps every allowance users gave it. Ekubo shipped fixed routers, but the old ones stay dangerous to anyone who hasn't revoked.

## Permits: approval without a transaction

Approvals at least leave a trail. A newer variant, [EIP-2612](https://eips.ethereum.org/EIPS/eip-2612), lets you grant an allowance by signing a message rather than sending a transaction. It costs you no gas, and anyone holding the signature can submit it. The standard includes a deadline, which can be set so far out that it effectively never expires.

Used well, this is an improvement, since free signatures make small, exact approvals practical. [Permit2](https://developers.uniswap.org/docs/protocols/permit2/overview), a shared contract from Uniswap, extends the idea to any ERC-20 token and adds expiring allowances. The tradeoff is that you first approve Permit2 itself, commonly for the maximum amount.

Used badly, it's a phishing tool. A permit request can resemble a routine login prompt, and until someone submits it, [no dashboard can show you that it exists](https://revoke.cash/learn/approvals/what-are-eip2612-permit-signatures). Scam Sniffer's 2025 figures put wallet-drainer losses at [about $84 million](https://cointelegraph.com/news/crypto-phishing-losses-fell-83-percent-2025-wallet-drainers), down 83% from the year before. That's real progress, but it's not zero.

## What revoking does, and what it can't

Revoking is just another approval, with the amount set to zero. That explains its limits:

- It costs a network fee, because it's a transaction.
- It applies to one token, one spender, and one chain. Clearing an allowance on Ethereum does nothing on Polygon.
- It stops future withdrawals and recovers nothing already taken.
- It can't see a signed permit that hasn't been submitted yet.

It also doesn't fix a leaked private key. An attacker with your key doesn't need an allowance.

Block explorers and wallet dashboards can list the approvals attached to an address, and reading that list is free. The useful mental shift is treating each entry as an open position. It pays you a little convenience, it's exposed to someone else's code, and its size changes with your balance. Closing the browser tab was never what closed it.
