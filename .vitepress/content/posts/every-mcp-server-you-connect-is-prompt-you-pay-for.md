---
date: "2027-01-02T02:16:30.000-08:00"
tags: ["ai", "mcp", "agents", "typescript", "tool-search"]
draft: false
title: "Every MCP Server You Connect Is Prompt You Pay For"
image: "/images/posts/every-mcp-server-you-connect-is-prompt-you-pay-for.jpg"
topic: "ai"
description: "Five MCP servers can add 55K tokens before the first message. How to measure it, trim it with an allowlist, and defer the rest with tool search."
---

Connecting an MCP server feels like installing a package: add a URL, get some capabilities, pay nothing until you use them. That isn't how it works. By default, every tool's name, description, and JSON Schema goes into the model's context on every request, whether or not the user wants anything to do with it.

Anthropic [published numbers](https://www.anthropic.com/engineering/advanced-tool-use) for one five-server setup: GitHub, Slack, Sentry, Grafana, and Splunk. That's 58 tools and roughly 55K tokens before the conversation starts. Over a 20-turn agent run, the model processes about 1.1 million tokens of tool definitions. Prompt caching makes those tokens cheaper, but they still fill the window, and the model still has to choose from all 58.

## Measure it first

You can get a real number for your own setup in a few lines. Pass in the tools from an MCP `tools/list` response and count the same request with and without them:

```ts
import Anthropic from "@anthropic-ai/sdk";

type McpTool = {
  name: string;
  description?: string;
  inputSchema: Anthropic.Tool.InputSchema;
};

const client = new Anthropic();
const base = {
  model: "claude-opus-5-6",
  messages: [{ role: "user" as const, content: "hi" }],
};

export async function toolCost(mcpTools: McpTool[]) {
  const tools = mcpTools.map((t) => ({
    name: t.name,
    description: t.description,
    input_schema: t.inputSchema,
  }));

  const [without, withTools] = await Promise.all([
    client.messages.countTokens(base),
    client.messages.countTokens({ ...base, tools }),
  ]);

  return withTools.input_tokens - without.input_tokens;
}
```

Run it once per server and sort the results. The [count is an estimate](https://platform.claude.com/docs/en/build-with-claude/token-counting), and the endpoint rejects requests that use the hosted MCP connector or tool search, which is why this converts the definitions to ordinary tools. For those requests, read `usage` on the actual response.

## Cut before you defer

The cheapest tool definition is one you never send. If your support bot only reads calendar events, it doesn't need the other tools on the calendar server. With Anthropic's [MCP connector](https://platform.claude.com/docs/en/agents-and-tools/mcp-connector), turn everything off and name what you want:

```json
{
  "type": "mcp_toolset",
  "mcp_server_name": "calendar",
  "default_config": { "enabled": false },
  "configs": {
    "search_events": { "enabled": true },
    "list_events": { "enabled": true }
  }
}
```

This also means a tool the server adds next month stays off until you opt in. If an allowlist gets you down to a handful of tools, stop here. You don't need the next section.

## Defer what's left

Tool search is for when you really do need a large catalog. You mark tools as deferred, and the model starts with a small search tool instead of their definitions. When it needs something, it searches, and only the matches are loaded.

```ts
const response = await client.beta.messages.create({
  model: "claude-opus-5-6",
  max_tokens: 2048,
  betas: ["mcp-client-2026-11-21"],
  system:
    "You can search for tools covering GitHub issues and pull requests, " +
    "and Sentry errors.",
  messages: [{ role: "user", content: "Which open PRs touch checkout?" }],
  mcp_servers: [
    {
      type: "url",
      name: "github",
      url: process.env.GITHUB_MCP_URL!,
      authorization_token: process.env.GITHUB_MCP_TOKEN!,
    },
    {
      type: "url",
      name: "sentry",
      url: process.env.SENTRY_MCP_URL!,
      authorization_token: process.env.SENTRY_MCP_TOKEN!,
    },
  ],
  tools: [
    { type: "tool_search_tool_bm25_20251119", name: "tool_search_tool_bm25" },
    {
      type: "mcp_toolset",
      mcp_server_name: "github",
      default_config: { defer_loading: true },
      // Use the exact tool name your server reports.
      configs: { search_pull_requests: { defer_loading: false } },
    },
    {
      type: "mcp_toolset",
      mcp_server_name: "sentry",
      default_config: { defer_loading: true },
    },
  ],
});
```

Three details matter here:

- **Keep your busiest tools loaded.** The [docs suggest](https://platform.claude.com/docs/en/agents-and-tools/tool-use/tool-search-tool) leaving the three to five most-used tools non-deferred, so common requests skip the search step.
- **The cache survives.** Discovered tools are added inline in the conversation, not to the cached prefix. Swapping the `tools` array yourself between turns would [invalidate the whole cache](https://platform.claude.com/docs/en/agents-and-tools/tool-use/tool-use-with-prompt-caching).
- **Return the response blocks untouched.** On the next turn, send the assistant content back as it came, search blocks included, with the same `tools` array.

OpenAI's Responses API has [the same idea](https://developers.openai.com/api/docs/guides/tools-tool-search) and even the same `defer_loading` flag, with one difference worth knowing. A deferred standalone function still shows the model its name and description, so you mostly save the schema. Group functions into a namespace or an MCP server and the model initially sees only the group's name and description.

## The new failure is silent

Before, a model with too many tools picked the wrong one. Now it can fail to find the right one. In Anthropic's implementation, a search with no matches returns an empty list rather than an error, so nothing shows up in your error logs. The user just hears that the assistant can't do that.

Search runs over tool names, descriptions, argument names, and argument descriptions, which makes that text your search index. A tool called `query_db_orders` described as "Execute order query" won't surface when someone asks about a late package. Write descriptions in the words users use, prefix names by service, and list the available categories in the system prompt, as the example does.

Then test it. Take 20 real requests, note which tool each should reach, and check whether it was discovered. Log the searches in production, too, because the empty ones tell you what to rewrite. Anthropic reported better tool-selection accuracy with search enabled, but that was its own internal testing, on its own catalog, in November 2025.

One more caution: deferring isn't disabling. A deferred `delete_repository` is one search away from being callable. If the model should never use a tool, set `enabled: false`, and enforce the permission on the server as well.

Anthropic's rule of thumb is that tool search starts to pay off around 10 tools or 10K tokens of definitions. Below that, it's an extra step for little gain. So measure, trim the list, and defer only if the number is still big. Plenty of agents will never get past the second step, and that's the better outcome.
