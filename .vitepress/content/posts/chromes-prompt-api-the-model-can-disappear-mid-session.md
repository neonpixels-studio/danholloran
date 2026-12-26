---
date: "2026-12-26T02:16:11.000-08:00"
tags: ["ai", "local-llms", "javascript", "web-apis", "built-in-ai"]
draft: false
title: "Chrome's Prompt API: The Model Can Disappear Mid-Session"
image: "/images/posts/chromes-prompt-api-the-model-can-disappear-mid-session.jpg"
topic: "ai"
description: "Chrome now ships an on-device LLM any page can call. The prompt is the easy part. Here's how to handle downloads, evictions, and an honest server fallback."
---

Since Chrome 148, any web page can call `LanguageModel.create()` and prompt a model running on the visitor's own machine. There's no API key, no per-token bill, and no request leaving the device. The demo takes three lines, and it's a very good demo.

Then you ship it, and most of the work turns out to be everything around those three lines. The model might not be supported, might not be downloaded, or might be deleted while someone is using it. The Prompt API is best treated as a cache you can sometimes hit, not a backend you can depend on.

## Who actually has the model

The [hardware requirements](https://developer.chrome.com/docs/ai/prompt-api) rule out a lot of your traffic. Chrome's on-device model needs a desktop-class OS, at least 22 GB of free disk space, and either a GPU with more than 4 GB of VRAM or a CPU with 16 GB of RAM and four cores. Chrome on Android and iOS isn't supported.

Even on a capable machine, the model isn't there until a site asks for it. `LanguageModel.availability()` returns one of four strings:

- `unavailable`: this device or these options won't work
- `downloadable`: supported, but nothing is on disk yet
- `downloading`: in progress
- `available`: you can create a session now

It's also not permanent. Chrome's [model management docs](https://developer.chrome.com/docs/ai/understand-built-in-model-management) say the model can be deleted when disk space runs low, "even mid-session, without regard for running prompts," and Chrome won't re-download it on its own. As of Chrome 160, it's also removed after 45 days without use. So `available` describes this moment. It isn't a capability you can check once and store.

## Separate the download from the feature

Say you're sorting support messages into categories as people write them. It's a good fit: short input, constrained output, and text users might prefer to keep local.

Starting a download requires a user gesture, and quietly pulling down an entire language model because someone clicked "Submit" is rude. Make it an explicit opt-in:

```js
// triage-local.js
const OPTIONS = {
  expectedInputs: [{ type: "text", languages: ["en"] }],
  expectedOutputs: [{ type: "text", languages: ["en"] }],
};

let basePromise = null;

export async function localStatus() {
  if (!("LanguageModel" in self)) return "unavailable";
  return LanguageModel.availability(OPTIONS);
}

// Call this directly from a click handler: it may start the download.
export function loadLocalModel(onProgress = () => {}) {
  basePromise ??= LanguageModel.create({
    ...OPTIONS,
    initialPrompts: [
      {
        role: "system",
        content: "Classify the support message into exactly one category.",
      },
    ],
    monitor(m) {
      m.addEventListener("downloadprogress", (e) => onProgress(e.loaded));
    },
  }).catch((err) => {
    basePromise = null; // let the next attempt start clean
    throw err;
  });
  return basePromise;
}

export function resetLocalModel() {
  basePromise = null;
}
```

Pass the same options to `availability()` and `create()`. Support varies by language and modality, so checking with no arguments can give you an answer to a different question.

## Fall back on every call

Now the feature itself. Check status each time, and treat any local failure as a cache miss:

```js
// triage.js
import {
  loadLocalModel,
  localStatus,
  resetLocalModel,
} from "./triage-local.js";

const CATEGORIES = ["billing", "bug", "account", "other"];
const SCHEMA = { type: "string", enum: CATEGORIES };

async function classifyLocally(text) {
  const base = await loadLocalModel();
  const session = await base.clone();
  try {
    const raw = await session.prompt(text, {
      responseConstraint: SCHEMA,
      signal: AbortSignal.timeout(8000),
    });
    const category = JSON.parse(raw);
    if (!CATEGORIES.includes(category)) throw new Error("Unknown category");
    return category;
  } finally {
    session.destroy();
  }
}

async function classifyOnServer(text) {
  const res = await fetch("/api/triage", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });
  if (!res.ok) throw new Error(`Triage failed: ${res.status}`);
  return (await res.json()).category;
}

export async function classify(text, { allowServer }) {
  try {
    if ((await localStatus()) === "available") {
      return { category: await classifyLocally(text), source: "device" };
    }
  } catch (err) {
    console.warn("Local model failed", err);
    resetLocalModel();
  }
  if (!allowServer) return { category: null, source: "none" };
  return { category: await classifyOnServer(text), source: "server" };
}
```

Two details earn their keep. Cloning the base session gives each message a clean context, because a session remembers its history and yesterday's billing complaint shouldn't influence today's bug report. And `responseConstraint` holds the output to your schema, which guarantees the shape, not that the category is right.

The `allowServer` flag is the important one. If your UI says "processed on your device," a silent fallback turns that into a lie. Either ask first or degrade to a plain dropdown.

## You don't pick the model

With a hosted API you pin a version. Here the browser chooses. Chrome picks a larger or smaller Gemini Nano variant based on the hardware, updates it in the background, and gives JavaScript no way to query the version. Edge has built the same API around a different model. This is a large part of why [Mozilla opposes the API](https://github.com/mozilla/standards-positions/issues/1213): prompts get tuned to one model's quirks, and other browsers inherit the problem.

In practice, keep prompts short, constrain the output, log `source` with each result, and run your evals against both paths.

If the feature must work for everyone, you're building the server version anyway, and the on-device path is an optimization with its own test matrix. That can be worth it for privacy, offline use, or high-volume small tasks. If it's a few hundred classifications a day, one hosted endpoint is less code. And if a dropdown would do, ship the dropdown.
