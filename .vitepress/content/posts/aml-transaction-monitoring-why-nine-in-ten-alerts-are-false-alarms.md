---
date: "2026-12-02T02:15:38.000-08:00"
tags: ["finance", "fintech", "compliance", "fraud", "kyc-aml-technology"]
draft: false
title: "AML Transaction Monitoring: Why Nine in Ten Alerts Are False Alarms"
image: "/images/posts/aml-transaction-monitoring-why-nine-in-ten-alerts-are-false-alarms.jpg"
topic: "finance"
description: "How banks' anti-money-laundering systems turn transactions into alerts and reports, and why most of what they flag turns out to be innocent."
---

You deposit cash from a garage sale, the bank teller asks an odd question, and a week later nothing happens. Somewhere in between, your deposit may have passed through a rules engine, tripped a scenario, landed in an analyst's queue, and been closed as "no suspicious activity." You will never know, because the system is designed so you can't.

That system is anti-money-laundering (AML) transaction monitoring. KYC (know your customer) checks who you are when you open an account. Transaction monitoring watches what you do after that. It is one of the most expensive back-office functions in banking, and by most industry estimates the overwhelming majority of what it flags is nothing at all.

## The Legal Skeleton: Two Reports, Two Thresholds

US monitoring is built around the Bank Secrecy Act, and two reports do most of the work.

A **Currency Transaction Report (CTR)** is automatic. Any cash transaction over $10,000 by or for one person in a business day gets reported, including several smaller cash transactions that add up past $10,000 that day. There is no judgment involved, and filing one says nothing bad about you. The threshold was set in 1972 and, as a 2025 GAO report noted, has never been adjusted for inflation.

A **Suspicious Activity Report (SAR)** is a judgment call. A bank must file one when a transaction involving at least $5,000 makes it know, suspect, or have reason to suspect illegal activity, or an attempt to evade reporting. The bank generally has 30 days from detecting the facts to file, extendable to 60 if no suspect is identified. And it is forbidden from telling the customer a SAR exists.

The bridge between the two is **structuring**: breaking cash into chunks to stay under $10,000. It is a federal crime under 31 U.S.C. § 5324 even if the money itself is clean, which is exactly why a monitoring system watches for deposits of $9,500 on Monday and $9,000 on Wednesday.

## How a Monitoring System Actually Works

Most banks still run a rules engine, sometimes with a machine-learning model layered on top. A "scenario" is a rule over a window of activity. Here is a simplified structuring scenario:

```js
// Flag customers with repeated cash deposits just under the CTR threshold
function structuringScenario(
  txns,
  { windowDays = 10, floor = 8000, ceiling = 10000, minCount = 3 },
) {
  const cutoff = Date.now() - windowDays * 86_400_000;

  const nearThreshold = txns.filter(
    (t) =>
      t.type === "cash_deposit" &&
      t.amount >= floor &&
      t.amount < ceiling &&
      t.timestamp >= cutoff,
  );

  if (nearThreshold.length >= minCount) {
    return {
      scenario: "possible_structuring",
      total: nearThreshold.reduce((sum, t) => sum + t.amount, 0),
      count: nearThreshold.length,
    };
  }
  return null;
}
```

A real bank runs dozens of these: rapid movement of funds in and out, wires to high-risk jurisdictions, activity that doesn't match the customer's stated occupation, sudden spikes against a peer group. Each fired scenario becomes an **alert**. An analyst reviews the alert, pulls account history, and either closes it or escalates it into a **case**. Cases that hold up become SARs, filed with FinCEN, the Treasury bureau that collects them.

Notice what the code can't see. A food truck owner who banks cash every few days lands right in that $8,000 to $10,000 band without ever thinking about the threshold. The rule sees a pattern. It has no idea about intent, and intent is the whole legal question.

## Why Most Alerts Are False Positives

Industry figures, often traced to McKinsey and ACAMS, put the share of alerts that turn out to be legitimate at 85 to 95 percent. Those numbers come mostly from vendors and consultants and vary a lot by bank, so treat them as a range rather than a measurement. But the direction is not in dispute, and the reasons are structural.

**The penalties are lopsided.** Missing real laundering can mean enforcement actions and nine- or ten-figure fines. Reviewing an extra thousand innocent alerts costs analyst hours. Every tuning decision leans toward more alerts.

**Rules are blunt.** Fixed thresholds can't tell a structurer from a cash-heavy small business, and laundering is rare, so even a fairly accurate rule produces mostly false hits. That is the base rate problem: if 1 in 10,000 customers is laundering, a rule that is 99 percent accurate still flags about 100 innocent customers for every guilty one.

**Customer data is stale.** A scenario that compares activity to "expected behavior" is only as good as the profile captured at onboarding, which may be years old.

Regulators have started pushing back on the volume. In October 2025, FinCEN and the bank regulators issued FAQs saying banks are not required to file a SAR just because cash activity sits near $10,000, only when they suspect it is designed to evade reporting; that the old suggestion to file continuing SARs every 90 days was never a regulatory requirement; and that banks don't have to document every decision not to file. An April 2026 FinCEN proposal to modernize AML program rules leans the same way, toward risk-based programs over box-checking. In Europe, the new Anti-Money Laundering Authority is signaling it will judge firms on how they manage false positives, not just on how many alerts they clear.

## The Takeaway

Transaction monitoring is a pattern-matching system pointed at a question about intent, and that mismatch is why it is so noisy. Newer tools that blend machine learning, entity resolution, and better customer data report big cuts in false alerts, though the most dramatic claims come from vendors. If you are building fintech, the practical lessons hold either way: capture rich customer context early, log why each alert was closed, and design scenarios you can explain to an examiner. If you are just a customer, the useful takeaway is simpler. Splitting cash deposits to avoid a report is the one move that turns an ordinary transaction into an actual crime.
