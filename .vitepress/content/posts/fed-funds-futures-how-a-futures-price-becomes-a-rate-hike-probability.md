---
date: "2026-12-05T02:16:52.000-08:00"
tags: ["finance", "markets", "investing", "bonds", "fed-funds-futures"]
draft: false
title: "Fed Funds Futures: How a Futures Price Becomes a Rate-Hike Probability"
image: "/images/posts/fed-funds-futures-how-a-futures-price-becomes-a-rate-hike-probability.jpg"
topic: "finance"
description: "How fed funds futures prices turn into the rate-hike odds quoted before every Fed meeting, worked by hand, plus what those odds can't tell you."
---

The Federal Reserve meets December 8-9. At its last meeting on October 28, it held the federal funds target range at 3.75% to 4.00%, and two voters dissented in favor of a quarter-point hike. Since then, financial headlines have been quoting odds: on December 3, reports of CME's FedWatch tool put the chance of a 25 basis point hike above 90%.

Nobody surveyed anyone to get that number. It falls out of a futures price with a few lines of arithmetic, and once you see the arithmetic, you also see what the number can and can't tell you. For what that number means for markets once it is priced in, see [why markets can fall on a rate cut and rally on a hike](/posts/priced-in-how-fed-funds-futures-turn-a-price-into-rate-hike-odds).

## What a fed funds futures contract actually prices

CME lists 30-Day Federal Funds futures (ticker ZQ), one contract per calendar month. Each one settles on the **average** daily Effective Federal Funds Rate (EFFR) for its month. The EFFR is the volume-weighted rate banks actually pay each other for overnight unsecured loans, published every day by the New York Fed, and it normally sits inside the Fed's target range.

The price is quoted as 100 minus the rate. A contract trading at 96.12 implies an average EFFR of 3.88% for that month. That's the only input. Everything else is bookkeeping.

The word that matters is _average_. If the Fed changes rates on the 10th of a 31-day month, the old rate counts for part of the month and the new rate for the rest. The December contract blends both, so you can't read the post-meeting rate straight off its price. You have to unblend it.

## Unblending a meeting month, by hand

CME's published methodology starts from a nearby month with no FOMC meeting, since that contract's implied average is also the rate at that month's start and end. November 2026 had no meeting, so its implied rate is the rate December starts at.

Here's a worked example with illustrative prices (round numbers chosen to show the mechanics, not live quotes):

- November contract: 96.12, so the implied EFFR is **3.88%**. This is December's starting rate.
- December contract: 95.95, so the implied December **average** is **4.05%**.
- The meeting ends December 9. Following CME's convention, the 9 days through the meeting day carry the old rate, and the remaining 22 days carry the new one.

The average is a weighted mix of the start and end rates:

```
4.05 = (9/31 × 3.88) + (22/31 × End)
End  = (4.05 − 9/31 × 3.88) ÷ (22/31)
End  ≈ 4.12%
```

The market is pricing December to end about 0.24 percentage points above where it started. Divide by 0.25, the standard step size:

```
0.2395 ÷ 0.25 ≈ 0.96 hikes
```

That 0.96 splits into a whole number and a remainder. The whole number (0) is the smaller outcome and the remainder (0.96) is the chance of the next step up. So: about a **96% probability of a 25 bp hike** and a **4% probability of no change**. That's the same shape as a FedWatch screen, built from two prices.

If you want to poke at it yourself, the whole thing fits in a function:

```js
// Implied odds for one FOMC meeting from two fed funds futures prices.
// Assumes moves in 25 bp steps, like CME's FedWatch methodology.
function meetingOdds({
  startPrice,
  meetingMonthPrice,
  meetingDay,
  daysInMonth,
}) {
  const start = 100 - startPrice; // prior non-meeting month = start rate
  const avg = 100 - meetingMonthPrice; // meeting month average
  const before = meetingDay / daysInMonth;
  const after = 1 - before;

  const end = (avg - before * start) / after;
  const steps = (end - start) / 0.25;
  const base = Math.trunc(steps);
  const extra = Math.abs(steps - base);

  return {
    impliedEnd: end.toFixed(3),
    [`${base * 25} bp`]: `${((1 - extra) * 100).toFixed(1)}%`,
    [`${(base + Math.sign(steps)) * 25} bp`]: `${(extra * 100).toFixed(1)}%`,
  };
}

meetingOdds({
  startPrice: 96.12,
  meetingMonthPrice: 95.95,
  meetingDay: 9,
  daysInMonth: 31,
});
// { impliedEnd: '4.120', '0 bp': '4.2%', '25 bp': '95.8%' }
```

For meetings further out, CME chains these calculations into a probability tree, multiplying each meeting's outcomes by the next meeting's to get cumulative paths.

## What the percentage is not

It's tempting to read "96%" as the Fed telling you what it'll do. It isn't. A few caveats are baked into the method:

- **It's a price, not a poll.** Futures traders include people hedging loan books and bond portfolios, not just people guessing. Prices can carry a risk premium, so the implied odds can lean in the direction people are paying to protect against.
- **The 25 bp assumption is an assumption.** The math can only describe two adjacent outcomes per meeting. A surprise 50 bp move, or an EFFR that drifts within the target range for technical reasons, distorts the reading.
- **Late-month meetings are noisy.** If a meeting falls near month-end, few days carry the new rate, so a tiny price change swings the implied end rate a lot. Small numbers in the denominator amplify everything.
- **The odds move daily.** One tracker showed hike odds near 79% in early November. A month later they were above 90%. A single reading is a snapshot of what the market believes this afternoon.

The useful mental model: implied probabilities tell you what's already _priced in_. That's why markets often barely move on a decision everyone expected and lurch on one they didn't. The surprise is measured against this number.

If you want to go deeper, CME's methodology article walks through the full probability tree with a real 2022 example, and the New York Fed publishes the daily EFFR series the contracts settle against. Both are worth a read before the next time a headline hands you a percentage.
