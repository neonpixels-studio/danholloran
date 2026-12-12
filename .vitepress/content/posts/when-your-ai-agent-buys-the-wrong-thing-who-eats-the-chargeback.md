---
date: "2026-12-12T02:15:07.000-08:00"
tags: ["finance", "fintech", "payments", "fraud", "agentic-commerce"]
draft: false
title: "When Your AI Agent Buys the Wrong Thing, Who Eats the Chargeback?"
image: "/images/posts/when-your-ai-agent-buys-the-wrong-thing-who-eats-the-chargeback.jpg"
topic: "finance"
description: "Card networks built new rails for AI agents to pay. They haven't settled who pays when an agent gets the purchase wrong, and the old dispute rules fit badly."
---

You tell a shopping agent to reorder your running shoes, size 10, under $150. It finds a deal, checks out with your card, and a pair of size 10.5 trail shoes in the wrong color shows up three days later. The listing said "final sale." You open your banking app to dispute the charge and hit a menu that asks whether the transaction was "unauthorized" or whether the merchant "didn't deliver what was described."

Neither option fits. You authorized the agent. The merchant shipped exactly what the agent ordered. The card system was built around one question, did the cardholder approve this purchase, and agentic commerce splits that question into two: did you approve the _agent_, and did the agent do what you meant?

## The new rails solve identity, not intent

The networks have moved fast on the plumbing. Mastercard announced Agent Pay in April 2025, built on its existing tokenization service. Instead of handing an agent your real card number, the issuer creates an "agentic token" tied to that specific agent, with its own limits and controls. In September 2025, Mastercard said it planned to enable all U.S. cardholders for Agent Pay by that year's holiday season.

Visa's answer is Visa Intelligent Commerce, plus the Trusted Agent Protocol it published in October 2025. TAP lets a merchant check that a request really comes from a registered agent instead of a scraper. It does this with cryptographic signatures on ordinary HTTP requests, based on the RFC 9421 HTTP Message Signatures standard. Visa's sample implementation on GitHub shows a merchant verifying a signature against the agent's public key, with timestamps and a session ID to block replayed requests.

Both systems answer "is this a real, registered agent acting for a real cardholder?" That is a fraud question, and tokens plus signatures handle it well. Neither one, on its own, answers "did the cardholder want _this_ item?" That's a question about intent. Mastercard's own framing pairs Agent Pay with records meant to show the agent stayed within the authority the user granted, but a record of instructions is evidence, not a ruling.

## Why the old dispute categories fit badly

Card disputes are sorted into reason codes, and most consumer disputes land in two big buckets:

- **Fraud / unauthorized:** "I didn't make this purchase."
- **Consumer disputes:** "I paid, but the goods never came, or weren't as described."

Now run the shoe example through both.

**Fraud is a weak claim.** You enrolled the agent and gave it a payment credential. U.S. law already has a concept for this. Under Regulation E, which covers debit and other electronic transfers, a transfer is generally _not_ "unauthorized" if you gave the access device to another person and hadn't told your bank to cut them off. Credit card rules under Regulation Z work differently in detail, but the same intuition applies: handing someone your card tends to make their purchases yours. An agent is a very literal version of handing someone your card.

**"Not as described" is also weak.** The merchant described a size 10.5 trail shoe and shipped a size 10.5 trail shoe. The mismatch happened between you and your agent, upstream of the merchant entirely.

As of late 2026, industry write-ups from processors and dispute-management firms say there's still no agent-specific reason code at either network. Worldpay summed it up in the title of an article: agentic commerce liability "is still being written." In practice, a disputed agent purchase gets pushed through the same codes as any other online card-not-present sale.

## Where the loss tends to land today

Follow the money in a card-not-present dispute and the default is familiar: the merchant usually carries the loss unless it wins the dispute. That gives merchants a strong incentive to collect evidence that the agent was verified and the order matched its instructions. Signed agent requests and scoped tokens are useful in that fight. A merchant who can show "a registered agent, using a token issued for that agent, placed this exact order" has a much better case than one holding only a card number and a shipping address.

That pushes the gap back toward the consumer and the agent provider. If the agent misread your intent, the cleanest remedy may be with whoever runs the agent, under their own terms of service, not through your card issuer. Some providers may cover mistakes to build trust; others may disclaim them. Read that section before you give an agent spending authority, the same way you'd read a return policy.

A few practical guardrails follow from how the systems work:

- **Use the controls the token offers.** Per-agent limits, merchant category limits, and "ask me before purchases over $X" settings exist precisely because the dispute system won't save you from a bad instruction.
- **Prefer purchases that are easy to reverse.** "Final sale" plus an autonomous buyer is the worst combination.
- **Keep your own record.** A screenshot of what you asked the agent to do is cheap and may matter later.

## The takeaway

The rails for agent payments are real and mostly about identity: tokens that stand in for your card, and signatures that prove an agent is who it claims to be. The rules for when an agent misunderstands you are not finished. Until the networks write agent-specific dispute rules, the old categories decide, and they were written for a world where the person holding the card was the person choosing the item. If you want to dig further, Visa's Trusted Agent Protocol docs and the Consumer Financial Protection Bureau's text of Regulation E are both readable and surprisingly concrete.
