---
date: "2027-01-02T02:16:30.000-08:00"
tags: ["finance", "crypto", "taxes", "regulation", "1099-da"]
draft: false
title: "Your 1099-DA Can Have a Cost Basis and Still Describe the Wrong Coins"
image: "/images/posts/your-1099-da-can-have-a-cost-basis-and-still-describe-the-wrong-coins.jpg"
topic: "finance"
description: "Crypto brokers now report cost basis, but only for some coins. Why the box can be blank, and how a completed form can still disagree with your tax return."
---

Over the next several weeks, US crypto exchanges will send out a tax form that looks more finished than last year's. For 2025 sales, Form 1099-DA only had to show what you sold and how much you got for it. For 2026 sales, brokers also have to report cost basis, meaning what you paid, on some of them.

Many boxes will be blank, which is confusing but at least obvious. The stranger case is a form with every box filled in, produced by a broker following the rules, that describes different coins from the ones you sold for tax purposes.

## Why the basis box is blank

The form splits crypto into two groups. A **covered** asset is one where the broker must report basis. Everything else is **noncovered**, and reporting basis is optional.

To be covered, the [IRS instructions](https://www.irs.gov/pub/irs-prior/i1099da--2026.pdf) require a coin to pass three tests:

- You acquired it after 2025.
- You acquired it in an account where that broker held custody.
- It stayed in that account until you sold it.

Fail any one and it's noncovered. Bitcoin bought in 2021 fails, even if it never left the exchange. So does a coin that arrived from a hardware wallet last spring.

Moving coins between two exchanges breaks the chain as well, and paperwork doesn't repair it. In its [broker FAQ](https://www.irs.gov/filing/frequently-asked-questions-about-broker-reporting), the IRS considers a customer whose old exchange supplied purchase dates, prices, and invoices. The new exchange may use those records to work out which units were sold. It may not use them to report basis.

A blank box 1g doesn't mean your basis is zero. The instructions tell brokers to enter zero only when the basis really was zero. Blank means the broker isn't saying, and the number has to come from your records.

## When the form is complete and still doesn't match

Here's a made-up example. You own two lots of a token called XYZ, and both end up at the same exchange:

| Lot | Acquired                       | Units | Cost   |
| --- | ------------------------------ | ----- | ------ |
| A   | 2023, in your own wallet       | 10    | $1,000 |
| B   | February 2026, on the exchange | 10    | $1,800 |

In May 2026 you move Lot A onto the exchange. In November you sell 10 units for $2,000 without saying which ones.

The default is first in, first out, or FIFO: the oldest units go first. The catch is that you and the broker can disagree about which units are oldest.

Your tax return follows when **you** acquired them, so Lot A from 2023 was sold. The broker may never have been told about 2023. The instructions say that if it doesn't take customer-supplied purchase information into account, it treats transferred coins as acquired on the day they arrived. By that clock, Lot A dates from May and Lot B from February, so Lot B was sold.

|                | Broker's form | Your return |
| -------------- | ------------- | ----------- |
| Lot sold       | B             | A           |
| Basis          | $1,800        | $1,000      |
| Gain           | $200          | $1,000      |
| Holding period | Short-term    | Long-term   |

Nobody made an arithmetic mistake. Lot B is covered, so the form shows a basis and reports it to the IRS. For tax purposes, it describes a different sale.

The gap isn't always in the same direction, and it partly unwinds later, because each side thinks the other lot is still in the account. But the year and the tax rate can both change.

## The choice that used to live in a spreadsheet

You don't have to accept FIFO. Tax rules allow specific identification, where you choose the lot, as long as you choose no later than the moment of sale.

Normally that means telling the broker. Many exchanges weren't ready to accept those instructions, so the IRS temporarily let people record the choice in their own books instead. [Notice 2026-20](https://www.irs.gov/pub/irs-drop/n-26-20.pdf) extended that relief through December 31, 2026, and says plainly that the broker's reported basis for 2026 "may not match" the taxpayer's records. Where the identification was properly made, the taxpayer's records govern.

That leaves two different situations this winter:

- **2026 sales** can still rely on a record made at or before the time of sale. Picking the most flattering lot in hindsight was never allowed.
- **2027 sales** from a broker's custody can't use that relief. Absent another extension, a choice that exists only in your spreadsheet doesn't count, and FIFO applies.

Coins in your own wallet follow separate rules.

## What a mismatch looks like on paper

Form 8949, where capital sales are listed, expects this problem. Its [current instructions](https://www.irs.gov/instructions/i8949), written for 2025 returns, separate sales with basis reported to the IRS from sales without it. If the broker reported a basis that's wrong for you, you don't quietly replace it. You enter the broker's figure, then show the correction in an adjustment column with a code.

That only works if you can support the correction, and exchanges close and accounts get deleted. The IRS [asks taxpayers to keep records](https://www.irs.gov/filing/digital-assets) linking transferred units to their original basis and purchase date, which is exactly the information that doesn't travel with the coins.

The new form is a real improvement for someone who buys and sells in one place. For anyone who has ever moved coins, it's one party's view of the trade, and the purchase history is still yours to keep.
