---
date: "2026-12-19T02:14:44.000-08:00"
tags: ["ai", "llm", "typescript", "evals", "model-routing"]
draft: false
title: "Model Cascades: Try the Cheap Model First, and Measure the Escalations"
image: "/images/posts/model-cascades-try-the-cheap-model-first-and-measure-the-escalations.jpg"
topic: "ai"
description: "Send every request to the small model and escalate when a check fails. The savings are real, but escalation rate and false accepts decide if you keep them."
---

Most LLM features get built on one model. You prototype on the big one because it gets the answer right, ship it, and then the invoice arrives. The obvious fix is to send easy requests to a cheaper model. The hard part is that nobody labels requests "easy" on the way in.

A cascade sidesteps that. Instead of predicting difficulty up front, you send every request to the small model, check the answer, and escalate to the big model only when the check fails. It's one of the few cost optimizations that can cut a bill by more than half without changing your prompt. It also has two ways to quietly fail, and both are about measurement, not code.

## The arithmetic is lopsided on purpose

Take two current Anthropic models. Per Anthropic's [models overview](https://platform.claude.com/docs/en/models/overview), Claude Haiku 5.5 starts at $0.10 per million input tokens and $0.50 per million output tokens (for prompts up to 100K tokens), while Claude Sonnet 5.5 is $2 and $10. That's a 20x gap.

For a request with 2,000 input tokens and 400 output tokens:

- Haiku: 2,000 × $0.10/M + 400 × $0.50/M = **$0.0004**
- Sonnet: 2,000 × $2/M + 400 × $10/M = **$0.008**

An escalated request pays for both calls. So with an escalation rate `e`, the cascade costs `0.0004 + e × 0.008` per request. At 30% escalation that's $0.0028, about 35% of always using Sonnet. The cascade only stops saving money around 95% escalation.

With a gap that wide, cost is almost never what breaks a cascade. Latency and quality are.

## A cascade is a validator with a fallback

Routing papers spend a lot of effort on learned quality estimators. In application code, start with the checks you can write deterministically. Here's a cascade for extracting invoice fields, using the official TypeScript SDK:

```ts
import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic();

type Invoice = {
  vendor: string;
  total: number;
  lineItems: { amount: number }[];
};

const SYSTEM =
  "Extract the invoice as JSON with keys vendor, total, lineItems[{amount}]. Reply with JSON only.";

async function ask(model: string, text: string) {
  const res = await client.messages.create({
    model,
    max_tokens: 1024,
    system: SYSTEM,
    messages: [{ role: "user", content: text }],
  });
  const out = res.content
    .flatMap((b) => (b.type === "text" ? [b.text] : []))
    .join("");
  return { out, usage: res.usage };
}

function check(
  raw: string,
): { ok: true; value: Invoice } | { ok: false; reason: string } {
  let inv: Invoice;
  try {
    inv = JSON.parse(raw);
  } catch {
    return { ok: false, reason: "invalid_json" };
  }
  if (!inv.vendor?.trim()) return { ok: false, reason: "missing_vendor" };
  const sum = inv.lineItems?.reduce((s, li) => s + li.amount, 0) ?? NaN;
  if (!Number.isFinite(sum) || Math.abs(sum - inv.total) > 0.01)
    return { ok: false, reason: "total_mismatch" };
  return { ok: true, value: inv };
}

export async function extractInvoice(text: string) {
  const first = await ask("claude-haiku-5-5", text);
  const verdict = check(first.out);
  if (verdict.ok)
    return { invoice: verdict.value, model: "haiku", escalated: false };

  const second = await ask("claude-sonnet-5-5", text);
  const retry = check(second.out);
  // Log the reason every time: this is the data that tells you if the cascade works.
  console.info("cascade.escalate", {
    reason: verdict.reason,
    recovered: retry.ok,
  });
  if (!retry.ok) throw new Error(`extraction failed: ${retry.reason}`);
  return { invoice: retry.value, model: "sonnet", escalated: true };
}
```

The validator is the whole design. Line items that sum to the total is a real business rule, so a failed check is a meaningful signal, not a guess. When you can't write a check like that, you're left asking a model to grade a model, which adds a third call and its own error rate.

## The two numbers to watch

**Escalation rate.** Every escalated request is slower than calling the big model directly, because it waited for the small model first. If 30% of users see that penalty, it may be fine for a background job and miserable in a chat UI. Watch the rate per reason. If `invalid_json` dominates, that's a prompt or structured-output problem you can fix, not a capability gap that needs a bigger model.

**False accepts.** This one never shows up in your logs. A false accept is a small-model answer that passes the check but is wrong: right total, wrong vendor name. The cascade returns it confidently and moves on. The only way to see it is offline. Take a few hundred real requests, run both models on all of them, and count how often the small model's accepted answer disagrees with the big model's. If that number is higher than you can tolerate, tighten the check before you tune anything else. A [small eval set](/posts/llm-evals-start-as-thirty-test-cases-not-a-platform) is enough to start.

And sometimes the right answer is no cascade at all. If your traffic is mostly hard cases, if your check can't catch the errors that matter, or if p95 latency is the product, one well-chosen model is simpler and easier to reason about.

## Start with the log line

You don't need a routing service to try this. Wrap one high-volume call in a cascade, log every escalation with its reason, and run the side-by-side comparison once a week. If the escalation rate stays low and false accepts stay rare, you've cut that call's cost by most of the price gap. If either number climbs, you'll know from your own data instead of a vendor's benchmark, and switching back is a one-line change.
