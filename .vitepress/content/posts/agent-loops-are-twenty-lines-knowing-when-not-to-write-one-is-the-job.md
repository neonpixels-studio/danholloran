---
date: "2026-12-11T02:15:01.000-08:00"
tags: ["ai", "agents", "llm", "typescript", "agent-loops"]
draft: false
title: "Agent Loops Are Twenty Lines. Knowing When Not to Write One Is the Job"
image: "/images/posts/agent-loops-are-twenty-lines-knowing-when-not-to-write-one-is-the-job.jpg"
topic: "ai"
description: "An agent loop is a while loop around a model call. The hard part is deciding your feature needs one, because most need a fixed workflow instead."
---

Somebody on your team wants to "add an agent" to the support inbox. Two weeks later there is a framework in `package.json`, a planner, a memory module, and a demo that works four times out of five. Nobody can explain why the fifth run spent forty seconds and eleven tool calls to tag a ticket as "billing."

The awkward truth is that the agent itself was never the hard part. The loop is tiny. The expensive mistake is reaching for a loop when the task had a known shape all along.

## The whole loop fits on one screen

Anthropic's [Building effective agents](https://www.anthropic.com/research/building-effective-agents) draws the line cleanly: workflows are "systems where LLMs and tools are orchestrated through predefined code paths," while agents are systems where the model "dynamically direct[s] their own processes and tool usage." It also says the quiet part out loud: agents "are typically just LLMs using tools based on environmental feedback in a loop."

Here is that loop with the Anthropic TypeScript SDK. Other providers look nearly identical: call the model, run whatever tools it asked for, feed the results back, repeat until it stops asking.

```ts
import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic();
const MODEL = process.env.AGENT_MODEL!; // pin a model id from the provider docs
const MAX_TURNS = 8;

export async function runAgent(task: string, tools: ToolSet) {
  const messages: Anthropic.MessageParam[] = [{ role: "user", content: task }];

  for (let turn = 0; turn < MAX_TURNS; turn++) {
    const res = await client.messages.create({
      model: MODEL,
      max_tokens: 2048,
      tools: tools.definitions,
      messages,
    });
    messages.push({ role: "assistant", content: res.content });

    if (res.stop_reason !== "tool_use") return res; // model is done

    const results: Anthropic.ToolResultBlockParam[] = [];
    for (const block of res.content) {
      if (block.type !== "tool_use") continue;
      const output = await tools.run(block.name, block.input);
      results.push({
        type: "tool_result",
        tool_use_id: block.id,
        content: output,
      });
    }
    messages.push({ role: "user", content: results });
  }

  throw new Error(`Agent hit ${MAX_TURNS} turns without finishing`);
}
```

That is the core of every agent framework. Everything else is retries, tracing, approval gates, and context trimming. Useful, but none of it changes the decision you made by writing `for` instead of a straight line of calls.

Note the `MAX_TURNS` cap. Without it, a confused model and a tool that keeps returning the same error will happily burn your budget in a circle. Every loop you ship needs a stopping condition you chose, not one the model chose.

## What the loop costs you

Each turn is a full model round trip, and the whole conversation is resent every time. A loop that calls five tools is at least six requests, each one carrying a longer prompt than the last. That adds up in three ways:

- **Latency.** Seconds per turn becomes tens of seconds per task. In a request/response UI, that feels broken.
- **Cost.** Input tokens grow with every turn, so the last turn is the most expensive one.
- **Variance.** The same input can take three turns today and nine tomorrow. That makes it hard to write a test that means anything, and hard to put a number on your p95.

Anthropic's own guidance is to find "the simplest solution possible" and notes that "for many applications, however, optimizing single LLM calls with retrieval and in-context examples is usually enough."

## The flowchart test

Before writing the loop, try drawing the task as a flowchart. If you can list every step and every branch with reasonable confidence, you have a workflow, and your code should own the control flow.

The ticket tagger from the opening is a good example. The real task is: classify the ticket, then do one of three things depending on the class. That is routing, and it reads like ordinary code:

```ts
const { category } = await classify(ticket); // one call, structured output

switch (category) {
  case "billing":
    return handleBilling(ticket, await getInvoices(ticket.customerId));
  case "bug":
    return draftBugReply(ticket, await searchKnownIssues(ticket.body));
  default:
    return draftGeneralReply(ticket);
}
```

Two model calls, a fixed number of tool calls, and every path is visible in a code review. When it misbehaves, you know which step did it. You can unit-test the switch. You can send the classifier to a smaller, cheaper model and keep the reply drafting on a bigger one.

Reach for the loop only when the flowchart genuinely cannot be drawn ahead of time: debugging a failing build, migrating code across a number of files you cannot know in advance, researching across sources you cannot list up front. Coding agents work as well as they do because tests give them real feedback each turn, and the number of steps truly depends on what they find.

A practical middle ground is to keep the workflow and put a small loop inside one step. The router stays deterministic; only the "investigate this bug" branch gets tools and a turn cap. The variance stays inside a box you can see.

## Start straight, earn the loop

Build the workflow first and keep a short list of the cases it fails. If that list fills up with tasks whose steps really cannot be predicted, promote that branch to a loop with a turn cap, a cost ceiling, and tracing on every call. If the list stays short, you just saved yourself a framework, a debugging story, and a variable bill. The [Building effective agents](https://www.anthropic.com/research/building-effective-agents) post is still the best single read on the patterns in between, and it is worth rereading before you add the word "agent" to a planning doc.
