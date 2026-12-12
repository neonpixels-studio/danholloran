---
date: "2026-12-12T02:15:07.000-08:00"
tags: ["ai", "llm", "rag", "typescript", "grounding-and-citations"]
draft: false
title: "LLM Citations: The API Guarantees the Pointer, Not the Claim"
image: "/images/posts/llm-citations-the-api-guarantees-the-pointer-not-the-claim.jpg"
topic: "ai"
description: "Native citation APIs stop models from inventing quotes, but a real quote can still fail to support the sentence. Here's how to render and check citations."
---

The first version of "answers with sources" is almost always a prompt: _"Cite the document ID and quote the passage you used."_ It demos well. Then someone clicks a footnote and finds a quote that appears nowhere in the source, or a document ID that doesn't exist. The model wrote something that looked like a citation, because looking like a citation is what it was asked to do.

Native citation features fix that specific failure, and it's worth knowing exactly where the fix stops. I'll use Anthropic's Messages API as the concrete example because its citations are first-class response data, but the lesson applies to any provider: a citation API can guarantee that a quote is real. It can't guarantee the quote proves the sentence next to it.

## What the API actually guarantees

You turn citations on per document with `citations: { enabled: true }`. The API chunks the content (sentences for plain text and PDFs, your own blocks for "custom content" documents) and the model can only cite those chunks. Each claim comes back as its own text block, with a `citations` array attached:

```ts
import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic();

const policyText = await loadPolicy(); // your source document as a string

const response = await client.messages.create({
  model: "claude-opus-5-5",
  max_tokens: 1024,
  messages: [
    {
      role: "user",
      content: [
        {
          type: "document",
          source: { type: "text", media_type: "text/plain", data: policyText },
          title: "Refund policy",
          citations: { enabled: true },
        },
        { type: "text", text: "Can I get a refund after 45 days?" },
      ],
    },
  ],
});
```

A cited block looks like this: the claim text, plus a `char_location` citation with the exact `cited_text`, the `document_index`, and 0-indexed start and end character offsets. PDFs return page ranges instead, and custom content returns block indices.

Anthropic's docs say the `cited_text` is extracted directly from your document, so citations "are guaranteed to contain valid pointers to the provided documents." No invented quotes, no phantom IDs. As a bonus, `cited_text` doesn't count toward output tokens, so it's cheaper than asking the model to type quotes out.

## The gap: a real quote can still be the wrong quote

A valid pointer proves the passage exists. It doesn't prove the passage supports the claim. Picture a refund policy with two sentences: "Refunds are available within 30 days of purchase." and "Store credit is available within 60 days." The model writes "You can get a refund within 60 days" and cites the second sentence. Every field in that citation is valid. The answer is still wrong.

There's a second gap: text blocks with no citations at all. The model can write connective prose between cited claims, and sometimes a factual claim slips into that prose without a source. The API returns it as an ordinary text block, and nothing marks it as unsupported.

So treat citations as raw material for a check, not as the check itself. Here's a renderer that keeps both gaps visible:

```ts
// escapeHtml() is your usual HTML-escaping helper
type Rendered = { html: string; uncited: string[] };

function renderWithCitations(content: Anthropic.ContentBlock[]): Rendered {
  let html = "";
  const uncited: string[] = [];
  const notes: string[] = [];

  for (const block of content) {
    if (block.type !== "text") continue;
    if (!block.citations?.length) {
      html += escapeHtml(block.text);
      // Flag substantive uncited prose for review (skip ", and " glue)
      if (block.text.trim().length > 40) uncited.push(block.text.trim());
      continue;
    }
    const refs = block.citations.map((c) => {
      notes.push(c.cited_text);
      return `<sup title="${escapeHtml(c.cited_text)}">[${notes.length}]</sup>`;
    });
    html += `<mark>${escapeHtml(block.text)}</mark>${refs.join("")}`;
  }

  return { html, uncited };
}
```

Showing `cited_text` on hover turns every reader into a fact-checker for free. The `uncited` list gives you a metric to track in your evals: if the share of substantive uncited text climbs after a prompt change, grounding got worse even if the answers still sound fine.

For higher stakes, add an automated support check: for each cited block, ask a small, cheap model whether the `cited_text` entails the claim, and route "no" answers to a fallback or a human. That costs one extra call per claim, so save it for answers where being wrong costs real money, like refunds, medical, or legal text.

## Gotchas that bite in production

- **Citations and structured outputs don't mix.** Enabling citations on any document and also setting a JSON schema output format returns a 400. The docs suggest asking for one `field: value` line per field and parsing those lines yourself.
- **All or nothing per request.** A request can't mix documents that have citations enabled with documents that don't.
- **Images aren't citable.** A scanned PDF with no text layer can't produce citations. Run OCR first.
- **Chunk shape controls citation shape.** If sentence-level citations are too fine for bullet lists or transcripts, pass custom content documents. For RAG results, Anthropic also has `search_result` content blocks that carry a source URL and title, and they're cited the same way.
- **Streaming adds a delta type.** Citations arrive as `citations_delta` events alongside text deltas, so your stream handler needs a case for them.

## The takeaway

Native citations remove the worst failure, fabricated sources, and they do it more cheaply than prompting. They leave you with a weaker but real problem: true quotes attached to claims they don't support, plus uncited claims that look like glue. Render the quote where users can see it, measure the uncited text, and add an entailment check where mistakes are expensive. The [citations docs](https://platform.claude.com/docs/en/build-with-claude/citations) are short and worth reading in full before you build the UI.
