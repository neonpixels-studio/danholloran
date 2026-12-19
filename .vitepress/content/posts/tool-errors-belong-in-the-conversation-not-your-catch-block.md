---
date: "2026-12-18T12:19:44.000-08:00"
tags: ["ai", "llm", "agents", "typescript", "tool-calling"]
draft: false
title: "Tool Errors Belong in the Conversation, Not Your Catch Block"
image: "/images/posts/tool-errors-belong-in-the-conversation-not-your-catch-block.jpg"
topic: "ai"
description: "When a tool call fails, send the model an is_error result it can read and fix. Throwing kills the run; a vague error message wastes the retry."
---

Your agent calls `search_orders` with `{ "since": "12/01" }`. Your handler expects ISO 8601, the date parser throws, and the exception bubbles straight out of the agent loop. The user sees "Something went wrong." The model never found out that a single argument was malformed, even though it could have fixed it in one turn.

Most tool-calling code is written as if the model were a function caller that needs protecting from failures. It is closer to a junior developer reading a terminal. Hide the error and it cannot help. Show it a clear one and it usually corrects course on the next try.

## The protocol already has a slot for failure

Tool-calling APIs give you a structured way to report failure back to the model. In the Anthropic Messages API, every `tool_use` block needs a matching `tool_result` in the next user message, [even if the tool failed](https://platform.claude.com/docs/en/agents-and-tools/tool-use/handle-tool-calls). When it did fail, you set `is_error: true` and put the explanation in `content`. The model reads it like any other result and decides whether to retry with different input, try another tool, or tell the user what broke.

MCP draws the same line. The spec separates **protocol errors** (JSON-RPC errors for things like an unknown tool or a crashed server, handled by the client application) from **tool execution errors** (a normal result with `isError: true`, which goes back to the model). [SEP-1303](https://modelcontextprotocol.io/seps/1303-input-validation-errors-as-tool-execution-errors), now final, moved input validation failures into the second bucket for exactly this reason: a model can't self-correct from an error it never sees. Its example is a booking tool that rejects past dates. Return that as a protocol error and the client retries blindly with another past date. Return it as `isError` text that includes today's date and the model fixes the year on the next call.

Here is a dispatcher that never lets a tool failure escape the loop:

```ts
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";

type ToolDef = {
  schema: z.ZodTypeAny;
  run: (input: unknown) => Promise<string>;
};

export async function runTool(
  block: Anthropic.ToolUseBlock,
  tools: Record<string, ToolDef>,
): Promise<Anthropic.ToolResultBlockParam> {
  const fail = (content: string): Anthropic.ToolResultBlockParam => ({
    type: "tool_result",
    tool_use_id: block.id,
    content,
    is_error: true,
  });

  const tool = tools[block.name];
  if (!tool) {
    return fail(
      `Unknown tool "${block.name}". Available: ${Object.keys(tools).join(", ")}.`,
    );
  }

  const parsed = tool.schema.safeParse(block.input);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `${i.path.join(".") || "input"}: ${i.message}`)
      .join("; ");
    return fail(
      `Invalid input. ${issues}. Fix these fields and call ${block.name} again.`,
    );
  }

  try {
    const content = await tool.run(parsed.data);
    return { type: "tool_result", tool_use_id: block.id, content };
  } catch (err) {
    return fail(describeFailure(err));
  }
}
```

Every path returns a `tool_result` with the right `tool_use_id`. That matters beyond politeness: if a parallel tool call leaves one `tool_use` unanswered, the next request fails with a 400 complaining that `tool_use` ids were found without `tool_result` blocks. A thrown exception in one tool takes down the results for all of them.

## Write errors for the reader you have

`is_error: true` with `content: "failed"` is barely better than throwing. Anthropic's docs make the point directly: include what went wrong and what to try next, like "Rate limit exceeded. Retry after 60 seconds." The model can only act on what the message says.

```ts
// RateLimitError and NotFoundError are your app's own error classes.
function describeFailure(err: unknown): string {
  if (err instanceof RateLimitError) {
    return `Upstream rate limit. Retry after ${err.retryAfterSec}s, or answer without this data.`;
  }
  if (err instanceof NotFoundError) {
    return `No ${err.resource} with id "${err.id}". Use search_${err.resource}s to find a valid id.`;
  }
  // Unknown failures: say so plainly, and keep internals out of the context.
  console.error(err);
  return "Internal error in this tool. Do not retry; tell the user the lookup is unavailable.";
}
```

Two rules keep this safe. First, never paste raw stack traces, SQL, or connection strings into the result. Everything in `content` lands in the model's context and can end up in its reply to the user. Second, be explicit about whether a retry is worth it. "Do not retry" is a perfectly good instruction, and it stops the model from hammering a dead service three times before giving up.

Strict schemas help too. Anthropic supports `strict: true` on tool definitions, which guarantees inputs match your JSON schema. That removes missing fields and type mismatches, but not business rules like "date must be in the future." You still need the validation path above.

## Cap the retries in code, not in the prompt

Feeding errors back invites the model to try again, and the docs warn you to limit how many retries your loop allows. A prompt line like "don't retry more than twice" is a suggestion. A counter is a guarantee.

```ts
const failures = new Map<string, number>();
const MAX_FAILURES_PER_TOOL = 2;

const result = await runTool(block, tools);
if (result.is_error) {
  const n = (failures.get(block.name) ?? 0) + 1;
  failures.set(block.name, n);
  if (n > MAX_FAILURES_PER_TOOL) {
    result.content = `${result.content} This tool has failed ${n} times. Stop calling it.`;
  }
}
```

Pair that with the overall turn limit your loop already has, and log every `is_error` result with its tool name and input. Those logs make a good eval set: each one is either a bad tool description, a missing validation message, or a real outage, and the first two are cheap to fix.

The short version: exceptions are for your code, `is_error` results are for the model. Catch everything at the tool boundary, turn it into a sentence a reader could act on, and let the loop keep going. The [Handle tool calls](https://platform.claude.com/docs/en/agents-and-tools/tool-use/handle-tool-calls) docs and the [MCP tools spec](https://modelcontextprotocol.io/specification/latest) are worth a read before you write your next dispatcher.
