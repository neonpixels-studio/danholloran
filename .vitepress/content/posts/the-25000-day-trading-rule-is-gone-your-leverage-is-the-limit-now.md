---
date: "2026-12-30T02:15:45.000-08:00"
tags: ["finance", "trading", "markets", "risk-management", "day-trading"]
draft: false
title: "The $25,000 Day Trading Rule Is Gone. Your Leverage Is the Limit Now"
image: "/images/posts/the-25000-day-trading-rule-is-gone-your-leverage-is-the-limit-now.jpg"
topic: "finance"
description: "FINRA replaced the $25,000 pattern day trader rule with intraday margin. How the new math works, and why closing by the bell doesn't erase a deficit."
---

For about 25 years, a US trader with a small margin account had to count. Make four day trades in five business days and your broker could stamp you a "pattern day trader," which meant keeping $25,000 in the account or losing the ability to day trade at all.

That rule stopped being mandatory on June 4, 2026. FINRA, the self-regulator that writes the rules for US brokers, [replaced it entirely](https://www.finra.org/rules-guidance/notices/26-10): no trade count, no label, no $25,000 floor. The easy summary is "anyone can day trade now." More accurately, the limit moved. It used to be on how often you traded and how much money you had. Now it is on how much you borrow at any moment of the day.

## From counting trades to measuring exposure

A margin account lets you borrow from your broker against the securities you hold. The key number is maintenance margin: the minimum equity you must keep relative to your positions. For most long stock positions, FINRA's floor is 25% of market value, and brokers can demand more.

The old rule set a day trader's buying power from the previous day's close, with the trade count and the $25,000 minimum as blunt proxies for risk. The new rule asks the question directly: after each trade that adds exposure, did you still have enough equity to cover maintenance margin? If not, the largest shortfall that day is your **intraday margin deficit**.

Brokers can enforce this in two ways:

- **Block it in real time.** An order that would create a deficit gets rejected.
- **Calculate it afterward.** The trade goes through, and you get a margin call later.

[Schwab chose real-time monitoring](https://www.schwab.com/learn/story/schwab-changes-rules-around-day-trading), and stopped counting day trades on June 8. But firms have until October 20, 2027 to switch, so a broker still enforcing the old $25,000 rule today isn't breaking anything.

One number did survive: you still need [$2,000 in equity](https://www.finra.org/investors/insights/intraday-margin-requirements) to trade with borrowed money at all.

## Flat by the close doesn't mean clear

Here is the part that catches people. Say you have $6,000 in cash at a broker that calculates deficits afterward.

1. At 10 a.m. you buy $30,000 of stock. Maintenance margin at 25% is $7,500.
2. You have $6,000 of equity, so you are $1,500 short.
3. At 11 a.m. you sell everything at the price you paid. You end the day holding only your original $6,000.

You have no position, no loan, and no loss. You also still have a $1,500 deficit. Closing a position you opened that same day doesn't undo the shortfall it created. [FINRA's own examples](https://www.finra.org/rules-guidance/guidance/interps-4210) include a customer who finishes the day with nothing but cash and still owes on a deficit.

Same-day deposits can head one off if the broker's policy allows it. After that, the usual fixes are a net deposit that stays put overnight, or gains on positions you still hold.

You owe even small deficits, but ones up to the lesser of 5% of your equity or $1,000 don't count toward a penalty. Make a practice of not paying larger ones promptly and leave one unmet past the fifth business day, and the broker must stop you from adding to your margin loan or short positions for 90 days, or until you cover it.

## Access got cheaper. Leverage didn't get safer

At a 25% requirement, $6,000 can control up to $24,000 of stock during the day. That four-to-one ratio isn't new. Pattern day traders had it before. What's new is that a $6,000 account can use it without a trade limit.

| Stock moves against you | Loss with $6,000, no borrowing | Loss with $24,000 position | Share of account lost at 4x |
| ----------------------- | ------------------------------ | -------------------------- | --------------------------- |
| 1%                      | $60                            | $240                       | 4%                          |
| 4%                      | $240                           | $960                       | 16%                         |
| 10%                     | $600                           | $2,400                     | 40%                         |
| 25%                     | $1,500                         | $6,000                     | 100%                        |

Past 25%, you owe the broker money. There is also a daily deadline: intraday buying power is larger than what you can hold overnight. Schwab's version expects anything above your overnight limit closed by 8 p.m. Eastern, or a margin call may follow.

Whether scrapping the $25,000 floor was wise is a real argument. The SEC said it removes a financial barrier for people with limited capital, and may even reduce losses because nobody has to plan trades around avoiding the label. The state securities regulators' association [objected](https://www.govinfo.gov/content/pkg/FR-2026-04-17/html/2026-07485.htm), pointing to zero-commission apps, "finfluencers," and younger investors with a bigger appetite for risk.

What the rule change doesn't touch is the base rate. A [study of day traders in Taiwan](https://ideas.repec.org/a/eee/finmar/v18y2014icp1-24.html) from 1992 to 2006 found that less than 1% could predictably earn positive abnormal returns after fees. That is a different market and era, but a new margin formula doesn't improve anyone's odds.

## What to take from this

The old rule was crude, but it was easy to see coming: you could count to four. The new one tracks risk more honestly and is easier to trip without noticing, because the limit moves with every order. If you have a margin account, three answers from your broker tell you most of what matters: whether it has switched yet, whether it blocks trades or bills you later, and what its own maintenance requirement is. After that, the number worth watching isn't your buying power. It's [how much of the account a single bad move can take](/posts/position-sizing-the-trade-decision-that-happens-before-the-trade).
