---
date: "2026-12-25T02:15:37.000-08:00"
tags: ["ai", "llm", "evals", "prompt-engineering", "typescript"]
draft: false
title: "Prompt Regression Tests: Diff the Cases, Not the Score"
image: "/images/posts/prompt-regression-tests-diff-the-cases-not-the-score.jpg"
topic: "ai"
description: "A prompt edit can raise your eval score and still break cases that used to pass. Compare old and new per case, repeat the runs, and confirm before you block."
---

You edit a prompt, open a PR, and the eval job reports 36 of 40 passing. Main was at 37. Did you break something, or did one case flip a coin and lose? You hit re-run and get 38. Merged.

That re-run button is where prompt regression testing goes to die. If you already have [a small eval set](/posts/llm-evals-start-as-thirty-test-cases-not-a-platform), the next problem isn't writing more cases. It's reading the result, and a single pass rate is a bad way to do it.

## The score is noisy, and it hides things

Start with noise. Take 40 cases that each pass 90% of the time and run the suite once per prompt. Even if both prompts are identical, the gap between the two scores has a standard deviation of about 6.7 percentage points. The new prompt will look at least two cases worse more than a quarter of the time.

The traditional advice was to set `temperature` to 0. That never guaranteed identical output, and it's increasingly not on offer. Anthropic's API version `2026-10-21` [returns a 400](https://platform.claude.com/docs/en/api/migration-2026-10-21#sampling-parameters) if you send `temperature`, `top_p`, or `top_k` at all. Microsoft's Azure OpenAI docs [list `temperature` as unsupported](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/reasoning) on every reasoning model except GPT-6 Astra. Variance is something you measure now, not something you switch off.

The second problem is worse, because more runs won't fix it. An average can go up while individual behaviors break. [A 2024 study](https://arxiv.org/abs/2311.11123) of prompts across GPT-3.5-era model updates found that when overall accuracy improved, at least one previously correct prediction regressed 87.9% of the time. The models are old, but the arithmetic isn't: fix five cases, break two, and your dashboard says +3.

## Pair the runs, then look for drops

Both prompts run against the same inputs, so compare each case with itself. Anthropic's write-up on [eval statistics](https://www.anthropic.com/research/statistical-approach-to-model-evals) calls paired differences a "free" way to reduce variance, since some questions are just harder than others for everyone. It also suggests sampling each question several times.

Here's that idea as a CI check. Run each case five times per prompt, flag big drops, then re-test only the flagged cases with fresh samples:

```ts
// evals/compare.ts
export type EvalCase = {
  id: string;
  input: string;
  check: (output: string) => boolean;
};
export type RunPrompt = (prompt: string, input: string) => Promise<string>;

async function countPasses(
  run: RunPrompt,
  prompt: string,
  c: EvalCase,
  runs: number,
) {
  const outputs = await Promise.all(
    Array.from({ length: runs }, () => run(prompt, c.input)),
  );
  return outputs.filter(c.check).length;
}

export async function findRegressions(
  run: RunPrompt,
  oldPrompt: string,
  newPrompt: string,
  cases: EvalCase[],
) {
  const regressions: { id: string; before: string; after: string }[] = [];

  for (const c of cases) {
    // Screen: 5 runs each, flag a drop of 3 or more
    const oldScreen = await countPasses(run, oldPrompt, c, 5);
    const newScreen = await countPasses(run, newPrompt, c, 5);
    if (oldScreen - newScreen < 3) continue;

    // Confirm: 10 fresh runs each, ignoring the screening results
    const before = await countPasses(run, oldPrompt, c, 10);
    const after = await countPasses(run, newPrompt, c, 10);
    if (before - after >= 4) {
      regressions.push({
        id: c.id,
        before: `${before}/10`,
        after: `${after}/10`,
      });
    }
  }

  return regressions;
}
```

`run` is your real feature with the prompt passed in. In CI, read the old prompt from the base branch (`git show origin/main:prompts/triage.md`), read the new one from the working tree, and fail the job if the array isn't empty. The output is now something a reviewer can act on: "`hallucinated-order-id` went from 10/10 to 3/10" beats "92.5%, was 95%".

## Why the second look matters

Checking 40 cases means 40 chances at a false alarm. With the same 90% cases and no real change, the screening step alone flags something in about 19% of runs. That's a flaky test, and people learn to ignore flaky tests. Requiring the confirmation step cuts it to roughly 0.1%, and you only pay for extra calls on the cases that looked suspicious.

This is the disciplined version of the re-run button. The rule is fixed before you see the result, and the second look happens once instead of until it goes green.

The price is sensitivity. A case that falls from always passing to 30% gets caught about 83% of the time. A slide from 95% to 60% gets caught only about 13% of the time. So this gate catches breakage, not erosion. For behavior that must never slip, like leaking another customer's data, skip the comparison and fail on any single bad output.

A few practical notes:

- **Budget for it.** Forty cases at five runs on two prompts is 400 calls before confirmations. Trigger it only when prompts or model config change.
- **Watch the cache.** [promptfoo](https://www.promptfoo.dev/docs/configuration/caching/) supports `--repeat 5`, but it replays each repeat from cache on later runs. Add `--no-cache` when you want fresh samples.
- **Reuse it for model swaps.** Hold the prompt still and vary the model. Retirements put that migration on your calendar whether you planned it or not.

If your checks are fully deterministic because the feature is really a lookup or a regex, you need none of this. Write a unit test.

Otherwise, start by changing what your eval job prints. Replace the percentage with a list of cases that got worse. It's a small change, and it turns "the score dipped, probably noise" into a question someone can answer.
