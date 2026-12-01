---
date: "2026-12-01T02:15:48.000-08:00"
tags:
  ["obsidian", "pkm", "productivity", "workflows", "para-method-in-obsidian"]
draft: false
title: "An Obsidian Weekly Review That Finds Your Stale Projects for You"
image: "/images/posts/an-obsidian-weekly-review-that-finds-your-stale-projects-for-you.jpg"
topic: "obsidian"
description: "Build a weekly review in Obsidian with a Bases dashboard that surfaces stalled projects, so the review takes ten minutes instead of a guilty hour."
---

Every PARA setup looks great the week you build it. Projects in one folder, Areas in another, an Archive waiting for finished work. Then three months go by. The Projects folder has twenty-two notes in it, maybe eight of which you are still working on, and nobody can tell you which eight. The system did not fail because the folders were wrong. It failed because nothing ever moved.

The weekly review is the part of PARA that keeps things moving, and it is also the part most people skip, because opening every project note one by one is tedious. The fix is to stop doing the looking yourself. Obsidian's core Bases plugin can build the review list for you: every active project, sorted by how long it has been ignored, with the stale ones floated to the top.

## Give each project two properties

A dashboard can only sort on data your notes actually have. Add two properties to every project note (Settings → Core plugins → Properties should already be on):

```yaml
---
status: active
reviewed: 2026-11-24
---
```

`status` is your PARA state: `active`, `paused`, or `done`. `reviewed` is the date you last made a deliberate decision about this project during a review.

Why not just use the file's modified time? Because `file.mtime` lies. Sync tools, the Linter plugin reformatting frontmatter on save, a find-and-replace across the vault, even fixing a typo all bump it. A project you have not thought about since August can look fresh because a plugin touched it on Tuesday. `reviewed` only changes when _you_ change it, which is the whole point.

If you use Templater for new project notes, put `reviewed: <% tp.date.now("YYYY-MM-DD") %>` in the template so every project starts with a value.

## Build the review dashboard

Create a note called `Weekly Review` and embed a base directly in it with a `base` code block. Bases, unlike Dataview, ships with Obsidian, so there is nothing to install.

```base
filters:
  and:
    - file.inFolder("Projects")
    - 'status == "active"'
formulas:
  days_since_review: '((number(today()) - number(reviewed)) / 86400000).floor()'
  touched: 'file.mtime.relative()'
views:
  - type: table
    name: Needs a decision
    filters:
      or:
        - 'reviewed < today() - "7d"'
        - '!reviewed'
    order:
      - file.name
      - formula.days_since_review
      - formula.touched
  - type: table
    name: All active
    order:
      - file.name
      - reviewed
      - formula.touched
```

A few details worth knowing:

- The top-level `filters` apply to every view, and each view's own `filters` are combined with them using AND. So "Needs a decision" means "active project in the Projects folder **and** not reviewed in the last week."
- `'!reviewed'` catches projects that never got the property at all. Those are usually the ones that slipped in without a plan.
- Bases has no "days between" field on durations, so `days_since_review` converts both dates to milliseconds with `number()` and divides by a day. Sort the view by that column, descending, and the most neglected project sits on top.
- `file.mtime.relative()` shows something like "3 weeks ago" next to each row. It is not trustworthy as a filter, as covered above, but it is a useful hint. A project with an old `reviewed` date and an old modified time is almost certainly dead.

The syntax for filters, formulas, and date arithmetic is all in the official [Bases syntax](https://obsidian.md/help/bases/syntax) and [Functions](https://obsidian.md/help/bases/functions) docs.

## Run the review in ten minutes

With the dashboard doing the sorting, the review itself becomes a loop over one short list. For each row in "Needs a decision," open the note and pick exactly one outcome:

1. **Still active.** Write the next concrete action in the note and set `reviewed` to today. It drops out of the view.
2. **Paused.** Set `status: paused`. It leaves the active list without pretending to be done.
3. **Done or abandoned.** Set `status: done` and move the note into your Archive folder. A short "what happened" line before you move it is worth more than you expect six months later.

Because Obsidian updates internal links when a file is moved (Settings → Files and links → Automatically update internal links), archiving a project does not break the notes that point to it.

When the "Needs a decision" view is empty, the review is over. That clear finish line is the real feature. Reviews that end with "I looked at some stuff" get skipped; reviews that end with an empty table get done.

If you want the same treatment for Areas, duplicate the base with `file.inFolder("Areas")` and a longer window, such as `"30d"`. Areas change slowly, so a weekly nag there is just noise.

## Make the system do the remembering

The value of PARA was never the four folders. It was the habit of regularly deciding what is still a project. A `reviewed` property and one embedded base turn that habit from "open everything and feel bad" into a list with an end. Set it up this weekend, pin the `Weekly Review` note to your sidebar, and let the oldest date on the screen tell you where to start. If you want to go further, the [Bases formulas](https://obsidian.md/help/bases/functions) are flexible enough to add a next-action column or a count of open tasks per project.
