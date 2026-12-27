---
date: "2026-11-21T02:16:51.000-08:00"
tags: ["finance", "markets", "investing", "what-moves-markets"]
draft: false
title: "Priced In: Why Markets Can Fall on a Rate Cut and Rally on a Hike"
image: "/images/posts/priced-in-how-fed-funds-futures-turn-a-price-into-rate-hike-odds.jpg"
topic: "finance"
description: "What priced in means before a Fed meeting, why stocks can fall on a rate cut or rally on a hike, and how much weight a 93% odds headline can bear."
---

Every few weeks a headline says something like "markets now see a 93% chance of a Fed hike in December." It reads like a poll, or like someone at the Fed leaked a plan. Neither is true. Nobody was surveyed. That number comes from running a bit of arithmetic on the price of one exchange-traded contract.

Once you know the arithmetic, the phrase "priced in" stops being vague. It also explains why stocks sometimes fall on a rate cut and rally on a hike: by the time the decision lands, the market has usually already traded on the expected move, so the price reacts only to the part nobody expected.

This post is about what that expected move means for markets. If you want to compute the odds yourself, I walk through [how a fed funds futures price becomes a rate-hike probability](/posts/fed-funds-futures-how-a-futures-price-becomes-a-rate-hike-probability), by hand and in code.

## The contract behind the headline

The source is the CME's 30-Day Federal Funds futures (ticker ZQ). Each contract covers one calendar month and settles at **100 minus the average daily effective federal funds rate (EFFR)** for that month. The EFFR is the volume-weighted rate banks actually charge each other for overnight loans, and the New York Fed publishes it every business day. It trades inside the target range the Fed sets.

So a December contract at 95.957 says the market expects December's EFFR to average 100 − 95.957 = **4.043%**. That's all the contract tells you directly. It's a bet on an average, not on a decision.

Turning that average into odds for a specific meeting takes a few assumptions. CME spells them out in its [FedWatch methodology](https://www.cmegroup.com/articles/2023/understanding-the-cme-group-fedwatch-tool-methodology.html): rate moves come in 25 basis-point steps (a basis point is 0.01%), and the EFFR moves one-for-one with the target.

## From one price to a percentage

Using numbers close to where things stood in mid-November 2026, the target range was 3.75–4.00%, the EFFR was around 3.88%, and the FOMC (the Fed committee that sets rates) decides on December 9. The 4.043% monthly average blends the days before that decision with the days after it. Back out the rate after the meeting, compare it with 3.88%, and divide by 25 bp, and you get about a **92% chance of a 25 bp hike and an 8% chance of no change**.

The [step-by-step version of that math](/posts/fed-funds-futures-how-a-futures-price-becomes-a-rate-hike-probability) shows each line with its own illustrative prices. What matters here is what the percentage means once you have it.

## What the priced-in number is not

**It's not a forecast from anyone.** CME doesn't predict the outcome and the Fed doesn't endorse it. The number says what futures prices imply _under the tool's assumptions_. If the assumptions are off, so is the percentage.

**It's not a pure probability.** Futures prices also reflect hedging demand and the extra return traders want for holding rate risk. A bank hedging a loan book is buying protection, not stating a belief. On a quiet day the effect is small. Around a surprise data release, it can tilt the reading by a few points.

**It can't express anything outside 25 bp steps.** If traders think a 50 bp move is possible, the tool shows it as split odds between neighboring outcomes. The EFFR can also drift inside the target range around month-end and quarter-end funding pressure, which shifts the implied rate even when nobody expects the Fed to act.

**It moves, a lot.** The December 2026 meeting has been priced for about a year. According to [Frenzy Capital's daily history](https://www.frenzycap.com/fedwatch/2026-12-09), in late February 2026 futures showed about a 45% chance of a _cut_ at this meeting. By November that had flipped to about a 93% chance of a _hike_. A "93%" in the headline is a snapshot of today's pricing, not a settled fact.

## Why only the surprise moves markets

All of this is why "priced in" matters. If the hike is already at 93%, delivering it barely moves the market. The 7% no-change scenario is the real surprise. It also explains why the Fed's statement and the [dot plot](https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm) of projected rates often move prices more than the decision itself: they update the odds for every meeting after this one. If that update points somewhere the market hadn't priced, stocks can fall on an expected cut or rally on an expected hike.

To see this for yourself, open CME's [FedWatch tool](https://www.cmegroup.com/markets/interest-rates/cme-fedwatch-tool.html) before the next FOMC meeting and compare its odds with the ZQ contract prices. Then come back the morning after the decision. The gap between what was priced and what happened will explain the market's reaction much better than the headline did.
