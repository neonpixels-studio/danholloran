---
date: "2026-12-23T02:15:57.000-08:00"
tags: ["finance", "fintech", "payments", "regulation", "interchange"]
draft: false
title: "What Does One More Debit Swipe Cost? The Fight Over the 21-Cent Cap"
image: "/images/posts/what-does-one-more-debit-swipe-cost-the-fight-over-the-21-cent-cap.jpg"
topic: "finance"
description: "A court struck down the 21-cent debit fee cap because the Fed counted the wrong costs. Here is the math, and why merchants' win could backfire."
---

A North Dakota truck stop called Corner Post thinks banks charge too much when its customers pay by debit card. In October 2026, a federal appeals court agreed that the rule limiting those fees was unlawful. If the ruling sticks and nothing replaces the rule, the immediate result could be no federal number limiting those fees at all.

That odd outcome comes down to a question that sounds like an economics quiz: what does it cost a bank to process one more debit card swipe?

## Where 21 cents came from

**Interchange** is the fee a merchant's bank pays the cardholder's bank on each card purchase. For debit cards, the Durbin Amendment of 2010 told the Federal Reserve to keep that fee "reasonable and proportional" to the issuing bank's cost. The Fed's answer, Regulation II, took effect in 2011: 21 cents plus 0.05% of the purchase, and one more cent for banks that meet fraud-prevention standards. Banks with under $10 billion in assets are exempt.

Because most of the cap is a flat amount, its bite depends on the size of the sale. Here is the base cap next to a lower version the Fed proposed in 2023 but never adopted (14.4 cents plus 0.04%), leaving out the fraud-prevention add-ons:

| Purchase | Current cap | As % of sale | 2023 proposal |
| -------- | ----------- | ------------ | ------------- |
| $5       | $0.213      | 4.25%        | $0.146        |
| $50      | $0.235      | 0.47%        | $0.164        |
| $200     | $0.310      | 0.16%        | $0.224        |

In practice, the ceiling became the price. The Fed's [2023 data](https://www.federalreserve.gov/paymentsystems/2023-interchange-fee.htm) shows covered transactions averaging $0.23, just under the maximum on a typical purchase. Meanwhile, the average cost to authorize, clear, and settle a covered issuer's transaction, before fraud losses, was $0.041.

## Marginal cost versus everything else

The gap between 4 cents and 23 cents isn't automatically a scandal. Running a debit program means servers, software, staff, and fraud monitoring, and somebody pays for them. The legal question is whether _this fee_ may be based on them.

The statute says the Fed must consider the "incremental cost" of "a particular electronic debit transaction" and must not consider costs that aren't specific to one. In 2011, the Fed called that language ambiguous and counted some fixed costs too.

The Eighth Circuit [rejected that reading](https://www.consumerfinancemonitor.com/wp-content/uploads/sites/14/2026/10/2542000-2542512-document.pdf) on October 26. It held that incremental cost means **marginal cost**: what one additional transaction adds to the bank's total. Costs that stay the same whether a bank processes one swipe or a million are out.

The court's own example shows how strange the line can get. A bank that buys fraud-detection software for a one-time fee has a fixed cost, which can't count. A bank that outsources the same job and pays per transaction has an incremental cost, which can. The judges conceded you could question whether the law _should_ work that way, but not whether it does.

They left the Fed some room. Fees don't have to match marginal cost exactly, and a proxy such as average variable cost might be acceptable. But the Fed has to sort the costs first, not "just pick a number and hope it is close enough for government work."

## Why winning could cost merchants

Striking down a cap doesn't create a lower one. The trial judge saw this coming and paused his own order during the appeal, to keep debit fees "from becoming a completely unregulated market."

The Fed's data offers a hint of what uncapped pricing looks like, because exempt transactions already live there. Average interchange per transaction in 2023:

| Network type                                 | Covered | Exempt |
| -------------------------------------------- | ------- | ------ |
| Dual-message (traditionally signature debit) | $0.22   | $0.62  |
| Single-message (traditionally PIN debit)     | $0.24   | $0.27  |

It's a hint, not a forecast: exempt transactions come mostly from smaller banks, plus certain prepaid cards, so big banks might price differently. But the second row is interesting. On single-message networks, uncapped fees sit only about 3 cents higher. A separate Durbin requirement, that debit cards work on at least two unaffiliated networks, gives merchants some ability to route toward cheaper options.

A much lower cap has tradeoffs too. A [Federal Reserve staff study](https://www.federalreserve.gov/econres/feds/the-impact-of-price-controls-in-two-sided-markets-evidence-from-us-debit-card-interchange-fee-regulation.htm) found that after 2011, capped banks offered fewer free checking accounts, raised monthly fees, and increased minimum balances. Costs excluded from one price tend to look for another.

## Where things stand

As of late December 2026, the old cap is still in place. The ruling only takes effect when the court issues its formal mandate, and on December 10 the Fed [asked the full Eighth Circuit to rehear the case](https://infobytes.orrick.com/2026-12-18/fed-seeks-eighth-circuit-en-banc-rehearing-of-ruling-vacating-debit-card-interchange-fee-cap/), which holds that up while the petition is pending. The Fed points to a conflicting 2014 decision from the D.C. Circuit, and the Sixth Circuit is weighing a similar challenge that the Fed won in the lower court. Disagreement between circuits is a common route to the Supreme Court.

If you want to follow along, watch for two things: whether the mandate issues, and whether the Fed has a replacement ready when it does. The opinion itself is only 11 pages and surprisingly readable. It's a good reminder that a number printed in a regulation is really an argument about which costs count.
