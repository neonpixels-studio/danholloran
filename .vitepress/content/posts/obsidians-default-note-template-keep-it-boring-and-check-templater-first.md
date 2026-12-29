---
date: "2026-12-29T02:16:08.000-08:00"
tags:
  ["obsidian", "pkm", "templater", "workflows", "properties-and-frontmatter"]
draft: false
title: "Obsidian's Default Note Template: Keep It Boring, and Check Templater First"
image: "/images/posts/obsidians-default-note-template-keep-it-boring-and-check-templater-first.jpg"
topic: "obsidian"
description: "Obsidian 1.16 can start every new note from a template. Here's what belongs in it, what doesn't, and why it can quietly switch off Templater's folder rules."
---

On December 22, 2020, someone opened a [feature request](https://forum.obsidian.md/t/default-template-for-new-note-cltr-n-click-to-non-existing-note/10332) on the Obsidian forum asking for new notes to start from a template. Five pages of +1s followed. One user offered the developers their life in exchange for a basic YAML block.

The feature reached the public release on December 22, 2026, six years later to the day. It's a single setting with no options. That simplicity is the appeal, and it's also why it's worth a few minutes of thought before you turn it on.

## What the Setting Covers

Update to [Obsidian 1.16](https://obsidian.md/changelog/2026-12-22-desktop-v1.16.2/), then go to Settings → Files and links → **Default template for new notes** and pick a note. From then on, blank notes start with its contents, whether they come from the New note command, the file explorer, Canvas, or a click on a link to a note that doesn't exist yet.

That last one matters most. Clicking an unresolved `[[link]]` is how a lot of notes get born, and it's exactly the moment you're least likely to stop and insert a template by hand.

Some things sit outside it:

- **Daily notes and Unique notes** keep their own templates.
- **Existing notes** don't change. This is about creation, not cleanup.
- **Plugins that create files their own way** may skip it. Version 1.16 adds a `FileManager.createNewNote` method that uses your default template, but each plugin has to call it.

There's also no per-folder version. You get one template for the whole vault, and that should shape what you put in it.

## Only Include What's True of Every Note

The temptation is to paste in your best template, the one with Summary, Key Points, and Related Notes headings. Don't. This template lands on meeting notes, recipes, half-formed ideas, and the stub you made by clicking a link. Every heading that doesn't apply is something you'll have to delete, and after a week you'll stop deleting.

My test: would this line be correct on _any_ note, without editing? Very little passes. This does:

```markdown
---
created: "{{date:YYYY-MM-DD}}"
status: inbox
---
```

`created` earns its place because file system dates are fragile. Copying, restoring, or syncing a vault can reset them. Spelling out the format also keeps the value a valid date property even if you've changed the default date format in the [Templates plugin](https://obsidian.md/help/plugins/templates).

The quotes aren't decoration. Obsidian's docs warn that in Live Preview, the properties panel can overwrite unquoted template variables, so edit this file in Source mode.

`status: inbox` is true of every new note by definition: you haven't processed it yet. That turns the template into a queue you can query with a base:

```yaml
filters:
  and:
    - 'status == "inbox"'
    - '!file.inFolder("Templates")'
formulas:
  started: "if(created, created, file.ctime)"
views:
  - type: table
    name: Unprocessed
    order:
      - file.name
      - formula.started
      - file.folder
```

The `started` formula falls back to the file's own creation time, so an older note you mark as `inbox` still shows a date. The folder filter keeps the template itself out of the list, so change `Templates` to match your own folder name.

I'd leave out `# {{title}}`. A brand new note is usually called "Untitled" until you name it, so a heading filled in at creation risks preserving the wrong name. Obsidian's inline title already shows the filename at the top anyway.

The help page for this setting doesn't spell out how variables behave, so check. Create one note with the New note command and one by clicking an unresolved link. Open both in Source mode and confirm the date was filled in. That beats finding a literal `{{date}}` in forty notes next month.

## If You Use Templater, Read This First

[Templater](https://community.obsidian.md/plugins/templater-obsidian), the community plugin, has [handled automatic templates](/posts/templater-plugin-stop-writing-the-same-thing-twice) for years, including different ones per folder. The two features can collide, and the reason is one sentence in [Templater's settings docs](https://silentvoid13.github.io/Templater/settings.html): "Templates are applied only to empty files."

A note created from Obsidian's default template isn't empty. So if you have a folder rule that gives everything in `Meetings/` a meeting template, turning on the core setting can mean that rule no longer applies. I'd expect no error, just meeting notes that look like every other note.

That leaves two sensible setups:

1. **You rely on folder or regex rules.** Leave the core setting blank. If you want a vault-wide default, add a Templater folder rule for `/`. The deepest matching folder wins, so your specific rules still take priority.
2. **You only used Templater to stamp a date on new notes.** Switch to the core setting and turn off Templater's **Trigger Templater on new file creation**. That's one less plugin running code every time a file appears, and your template keeps working in Restricted mode.

Mixing them is possible, since Templater can also process commands already sitting in a new file. But then your default template contains `<% %>` tags that turn into literal text on any device where Templater isn't running. Pick one owner for new notes.

## Start With Two Lines

Make a note called `New note` in your templates folder, give it a `created` date and maybe a `status`, and point the setting at it. Use it for two weeks before adding anything. If you keep typing the same third property on every note, it has earned a spot. If you're only typing it on _some_ notes, it belongs in a regular template you insert on purpose.
