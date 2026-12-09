---
date: "2026-12-09T02:14:22.000-08:00"
tags:
  [
    "finance",
    "investing",
    "markets",
    "risk-management",
    "dollar-cost-averaging",
  ]
draft: false
title: "Dollar-Cost Averaging: The Lower Average Cost Is Real, the Edge Usually Isn't"
image: "/images/posts/dollar-cost-averaging-the-lower-average-cost-is-real-the-edge-usually-isnt.jpg"
topic: "finance"
description: "DCA always buys below the average price, which sounds like an edge. Here's the math behind that, and why a lump sum still wins about two-thirds of the time."
---

Almost every explainer on dollar-cost averaging (DCA) makes the same pitch: invest a fixed amount on a schedule, and you automatically buy more shares when prices are low and fewer when they're high, so your average cost per share comes out lower. That claim is true. It's also true every single time, in every market, which should make you suspicious. A guarantee that strong usually means the comparison is rigged, and in this case it is: the "lower average cost" is measured against the wrong baseline.

This post walks through where the lower average comes from, what it's actually being compared to, and what the best available research says when you compare DCA to the decision people really face, which is putting a pile of cash to work now versus over the next few months.

## The lower average cost is a math identity, not a strategy

Say you have $300 and invest $100 a month for three months. The share price goes $10, then $5, then back to $10.

- Month 1: $100 buys 10 shares
- Month 2: $100 buys 20 shares
- Month 3: $100 buys 10 shares

You own 40 shares for $300, an average cost of **$7.50**. The average _price_ over those months was $8.33. You beat it.

Now try a market that only goes up: $10, $12, $14. Your $100 installments buy 10, 8.33, and 7.14 shares, for 25.48 shares total. Average cost: **$11.78**. Average price: $12. You beat it again.

That's not luck. When you spend a fixed dollar amount each period, your average cost is the _harmonic mean_ of the prices, and the harmonic mean of any set of positive numbers is always less than or equal to the ordinary (arithmetic) mean. The only way to tie is if the price never moves. So "DCA lowers your average cost" is a property of division, not evidence that the strategy works.

The question that matters is what else you could have done with the $300. In the rising market, investing all of it at $10 on day one gets you 30 shares worth $420 at the end. The DCA path ends with 25.48 shares worth about $357. It "beat the average price" and still left $63 on the table, because two-thirds of the money sat in cash while prices climbed.

## What the research says when you compare the right things

Vanguard tested exactly this in a February 2023 paper, [_Cost averaging: Invest now or temporarily hold your cash?_](https://corporate.vanguard.com/content/dam/corp/research/pdf/cost_averaging_invest_now_or_temporarily_hold_your_cash.pdf) (Finlay and Zorn). The setup: you have a lump sum today. Either invest it all immediately, or split it into three equal parts invested a month apart. Measure wealth after one year, on rolling periods from 1976 through 2022, using the MSCI World Index.

The headline results:

- Lump sum beat three-month DCA **68% of the time**.
- DCA still beat sitting entirely in cash **69% of the time**.
- Stretching DCA out made it worse. In U.S. data (Russell 3000, 1979 to 2022), the lump-sum win rate rose from 66.4% with a three-month split to 73.7% with a six-month split.
- Paying T-bill interest on the waiting cash narrowed the gap but didn't close it: lump sum still won 65% of the time for an all-equity portfolio.

The reason is unglamorous. Over that period, U.S. stocks beat cash 76% of the time and bonds beat cash 68% of the time. Every month money waits on the sidelines, it gives up the expected return of being invested. DCA is, as an earlier Vanguard paper put it, just "taking risk later."

The size of the gap is modest, though. For a $100,000 portfolio at 60% stocks and 40% bonds, the median one-year outcome was $109,360 for lump sum versus $107,453 for three-month DCA, about 1.8% apart.

## Where DCA earns its keep

The same paper shows the other side honestly. In the worst historical outcomes, the 5th percentile, DCA came out ahead: an all-equity lump sum ended at $82,947 while DCA ended at $85,906. When you invest right before a sharp drop, having two-thirds of your money still in cash cushions the hit.

Vanguard then modeled investors with different risk and loss aversion. An "adventurous" investor preferred the lump sum either way. A moderately conservative investor flipped to preferring DCA once loss aversion (feeling a loss about 2.5 times as strongly as an equal gain) was added. That's the real case for DCA: it doesn't raise expected returns, it trades a little expected return for less regret. If the fear of investing at the top would keep you in cash for a year, a short, scheduled DCA plan beats indefinite hesitation by a wide margin.

It's also worth separating two things that share a name. Investing part of every paycheck into a 401(k) gets called dollar-cost averaging, but you aren't choosing to hold money back; you're investing it as soon as you have it. That's effectively lump-sum investing in small pieces, and none of the critique above applies to it. The lump-sum-versus-DCA question only comes up when the full amount is already sitting in your account.

## The takeaway

Dollar-cost averaging's "lower average cost" will always show up in the math, so it tells you nothing about whether the strategy helps. The comparison that matters is invested versus waiting, and historically, waiting has cost more often than it saved. DCA's real value is behavioral: a short, automatic schedule for people who would otherwise freeze. If you want to dig into the numbers yourself, the [Vanguard paper](https://corporate.vanguard.com/content/dam/corp/research/pdf/cost_averaging_invest_now_or_temporarily_hold_your_cash.pdf) is short, readable, and includes results across six markets.
