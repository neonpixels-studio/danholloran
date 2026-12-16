---
date: "2026-12-16T02:15:12.000-08:00"
tags: ["finance", "crypto", "ethereum", "blockchain", "mev"]
draft: false
title: "Who Builds Your Ethereum Block? MEV-Boost, Relays, and What ePBS Changes"
image: "/images/posts/who-builds-your-ethereum-block-mev-boost-relays-and-what-epbs-changes.jpg"
topic: "finance"
description: "Most Ethereum blocks are built by a few specialist firms and handed off through trusted relays. How that auction works, and what Glamsterdam's ePBS changes."
---

You sign a swap, pay the gas, and picture "a validator" picking your transaction and putting it in a block. For most Ethereum blocks since the Merge, that isn't what happened. The validator chosen for that slot usually didn't pick a single transaction. It accepted a sealed bid from a specialist company, passed through a middleman it had to trust, and signed a block header it couldn't see inside.

That arrangement grew up beside Ethereum's rules, not inside them. Glamsterdam, the next upgrade, pulls its core into the protocol. The Ethereum Foundation scheduled the upgrade for the Hoodi testnet on December 15, 2026, and core developers have tentatively set mainnet for January 26, 2027, if the testnet goes smoothly.

## The auction you never see

Start with MEV, short for maximal extractable value: the profit available from choosing which transactions go into a block and in what order. Arbitrage between exchanges, liquidating undercollateralized loans, and sandwiching someone's swap (buying just before it and selling just after) are the classic sources.

Capturing it takes fast infrastructure and heavy simulation, so the work split into roles:

- **Searchers** spot opportunities and send bundles of transactions.
- **Builders** combine bundles and ordinary transactions into a full block, then bid for the right to have it used.
- **Proposers** are the validators picked for a slot. They take the highest bid.

The software that connects them is MEV-Boost, and academic measurements from 2023 and 2024 put it behind roughly 90% of Ethereum blocks.

Here's how the money moves, with made-up but realistic numbers. Two builders compete for one slot:

|                            | Builder A | Builder B |
| -------------------------- | --------- | --------- |
| Priority fees in the block | 0.30 ETH  | 0.30 ETH  |
| MEV the builder captured   | 0.20 ETH  | 0.17 ETH  |
| Total block value          | 0.50 ETH  | 0.47 ETH  |

Builder B can bid up to 0.47 ETH before it loses money. To win, A has to bid a bit more, say 0.48 ETH, keeping 0.02 ETH. The proposer collects 0.48 ETH without doing any of the work. In a competitive auction, most of the value flows to whoever proposes. A builder's edge comes from seeing transactions its rivals don't, and that's why builders compete hard for exclusive order flow.

## The relay is the part held together by trust

The awkward part is the handoff. If the builder shows the proposer the full block first, the proposer can copy the profitable transactions and keep the MEV. If the proposer signs first, it has to trust that the builder will actually pay and publish the block.

A **relay** sits between them. It receives builders' blocks, checks that they're valid and pay what they claim, and sends the proposer only the header and the bid. The proposer signs that blind header, and only then does the relay release the full block.

That works, but it depends on trust in both directions. Proposers trust the relay's checks on payment. Builders trust the relay not to leak their blocks. When that trust broke in April 2023, a malicious validator exploited a relay bug, saw block contents before committing, and took roughly $25 million from sandwich bots.

Concentration shows up on the builder side too. One study found that from October 2023 to March 2024, just three builders produced about 80% of MEV-Boost blocks.

## What ePBS moves into the protocol

Enshrined proposer-builder separation (ePBS, EIP-7732) is Glamsterdam's headline change. It turns the handoff into protocol rules:

1. The proposer's beacon block no longer carries transactions. It carries the builder's signed commitment: the hash of the block it will reveal and the amount it will pay.
2. When that beacon block is processed, the protocol deducts the payment from the builder's balance on the beacon chain and credits the proposer. The proposer gets paid by protocol rule, not by a relay's word.
3. The builder then reveals the full block. A **Payload Timeliness Committee**, a group of validators sampled for that slot, attests whether it arrived on time with the matching hash.

Splitting the steps also buys time. Per ethereum.org, the window for spreading block data across the network grows from about 2 seconds to about 9. That longer window is what lets Ethereum safely carry bigger blocks and more blob data for layer 2s.

## What it doesn't change

ePBS changes how the auction settles. It doesn't remove MEV. Sandwich bots don't care whether payment runs through a relay or the beacon chain, and your swap is as exposed as it was before. Your actual protection still comes from how you send the transaction: tight slippage limits, a private RPC endpoint, or an intent-based exchange that hides your order from the public mempool.

It doesn't fix builder concentration either. A January 2026 paper found that ePBS reduces concentration on the validator side but may increase it among builders. Relays may also hang around: ethereum.org notes builders and proposers can still use them for features the protocol doesn't offer. And researchers have flagged a "free option" problem: a builder that has already won the auction can wait until near the deadline and then decide whether revealing its block is still worth it. Censorship resistance is left mostly to a later upgrade, FOCIL, which would force validator-chosen transactions into blocks.

ePBS swaps a trusted middleman for a protocol rule and gives Ethereum room to grow. That's a real plumbing upgrade, and a smaller change to who profits from ordering your transaction than it sounds. To follow along, ethereum.org's Glamsterdam page and Forkcast track the rollout, and the EIP-7732 spec is short enough to read in one sitting.
