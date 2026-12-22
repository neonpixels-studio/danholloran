---
date: "2026-12-22T02:15:54.000-08:00"
tags:
  [
    "obsidian",
    "pkm",
    "knowledge-management",
    "workflows",
    "tag-vs-folder-organization",
  ]
draft: false
title: "Obsidian Can Finally Rename Tags: What It Fixes and What to Check First"
image: "/images/posts/obsidian-can-finally-rename-tags-what-it-fixes-and-what-to-check-first.jpg"
topic: "obsidian"
description: "Obsidian 1.16 adds native tag renaming and drag-and-drop nesting. Here's how to clean up messy tags without breaking Bases filters or merging by accident."
---

Every tag system starts tidy. Then one day you type `#projects` instead of `#project`, autocomplete remembers both, and six months later your Tags view is a museum of half-finished ideas about how you were going to organize things.

The annoying part was never spotting the mess. It was that Obsidian had no built-in way to fix it. You could install a plugin, or you could run a find and replace and hope. As of version 1.16, renaming a tag is a core feature.

## What 1.16 Actually Adds

The [1.16.0 release](https://obsidian.md/changelog/2026-12-02-desktop-v1.16.0/) landed on December 2 and answers a big part of a [long-running feature request](https://forum.obsidian.md/t/tag-mass-action-add-rename-and-delete-a-tag-in-multiple-files-tag-wrangler/567?page=10) on the forum. Open the Tags view (a core plugin, so check Settings → Core plugins if you don't see it) and you get three new moves:

- **Rename** in the tag's menu. On macOS, pressing `Enter` on a tag does the same thing, and `Space` still searches for it.
- **Move to…** in the same menu, which puts a tag under a different parent.
- **Drag and drop**, to nest one tag under another by hand.

Each one updates the tag and any nested tags in every note. Rename `#proj` to `#project`, and `#proj/website` becomes `#project/website` along with it.

One catch: as I write this, 1.16 is still an early access build, which means you need a [Catalyst license](https://obsidian.md/pricing#catalyst) to get it today. On the public release, the community plugin [Tag Wrangler](https://community.obsidian.md/plugins/tag-wrangler) has offered renaming for years, and the advice below applies to it just as well.

## Why Find and Replace Was Never the Answer

It's tempting to think of this as a glorified find and replace. It isn't, because the same tag gets written two different ways:

```markdown
---
tags:
  - project
---

Kickoff notes for the new site. #project
```

Search for `#project` and you miss the one in the properties, because it has no hash. Search for `project` and you rewrite every sentence that uses the word. You'd also catch `#projector`, along with any `#project` heading anchor inside a URL.

A proper rename works from what Obsidian recognizes as a tag, not from matching text.

## Look Before You Merge

Renaming a tag to a new name is low risk, because you can rename it back. Renaming it to a name that _already exists_ is a different operation. That's a merge, and once `#projects` and `#project` are the same tag, nothing in your notes records which was which.

So take inventory first. If you have the [Obsidian CLI](https://obsidian.md/help/cli) enabled, this lists every tag with its count:

```bash
obsidian tags counts sort=count
```

Then see exactly which notes use the one you're about to change:

```bash
obsidian tag name=projects verbose
```

No CLI? Search handles it. This finds notes carrying both tags, which are worth a look after a merge in case a properties list ends up with a duplicate entry:

```
tag:#projects tag:#project
```

Then make a backup. If your vault is in Git, commit first so the whole rename shows up as one reviewable diff. File recovery is a decent safety net for a single note, but restoring sixty of them one at a time is not an afternoon you want. If you sync, let every device finish before you start.

## The References a Rename Might Not Reach

The release notes promise updates "in every note." They don't mention your Bases filters, and that's the gap I'd check by hand. Tag Wrangler users have [reported exactly this problem](https://forum.obsidian.md/t/tag-mass-action-add-rename-and-delete-a-tag-in-multiple-files-tag-wrangler/567?page=10): the notes change, the filter keeps asking for the old tag, and the view comes up empty.

Say you have this in a `.base` file:

```yaml
filters:
  and:
    - file.hasTag("meeting")
```

Nest `#meeting` under `#type` and your notes now say `#type/meeting`. If the filter still says `meeting`, it matches nothing, and an empty table doesn't look like an error. The same goes for Dataview queries, Tasks filters, saved searches, and Templater scripts.

From your vault folder, this finds the leftovers in notes and bases:

```bash
grep -rn --include="*.md" --include="*.base" "meeting" .
```

There's a design lesson here too. `file.hasTag("project")` [matches nested tags](https://obsidian.md/help/tags), so it catches `#project/website` as well. If your filters point at the parent, you can reshuffle everything beneath it without touching a single query. Filter on parents, and rename children freely.

## Start With Three Tags

You don't need a grand taxonomy weekend. Sort your tags by frequency, scroll to the bottom, and pick three that are obviously typos, plurals, or abandoned experiments. Back up, fold them into the tags you actually use, and check your bases. Tags were always supposed to be the flexible part of a vault, and it's nice that changing your mind about one is finally a menu item.
