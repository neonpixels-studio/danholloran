---
date: "2026-12-08T02:14:59.000-08:00"
tags: ["obsidian", "plugins", "workflows", "obsidian-for-developers"]
draft: false
title: "Obsidian's Declarative Settings API: Get Your Plugin Into Settings Search"
image: "/images/posts/obsidians-declarative-settings-api-get-your-plugin-into-settings-search.jpg"
topic: "obsidian"
description: "Obsidian 1.13 made settings searchable, but community plugins only show up if they describe settings as data. Here's how to migrate off display()."
---

Obsidian 1.13 shipped a settings panel you can finally search. Hit the search box, type "template," and every core setting that mentions templates shows up. Type the name of a setting from your favorite community plugin, though, and there's a good chance you get nothing.

That isn't a bug. Search can only index what it can read, and for years plugin settings tabs have been opaque: a `display()` method that empties a container and builds DOM by hand. Obsidian has no idea what's in there until it runs. The fix, if you maintain a plugin, is the new declarative settings API. You stop building the tab and start describing it, and Obsidian handles rendering, saving, validation, and search indexing for you.

## From display() to getSettingDefinitions()

Here's the old way, a toggle and a text input with a little validation:

```ts
display(): void {
  const { containerEl } = this;
  containerEl.empty();

  new Setting(containerEl)
    .setName('Enable daily digest')
    .addToggle((toggle) =>
      toggle.setValue(this.plugin.settings.digest).onChange(async (value) => {
        this.plugin.settings.digest = value;
        await this.plugin.saveData(this.plugin.settings);
      })
    );

  new Setting(containerEl)
    .setName('Digest tag')
    .addText((text) =>
      text.setValue(this.plugin.settings.tag).onChange(async (value) => {
        if (/\s/.test(value)) return; // silently ignore bad input
        this.plugin.settings.tag = value;
        await this.plugin.saveData(this.plugin.settings);
      })
    );
}
```

And the declarative version:

```ts
getSettingDefinitions() {
  return [
    {
      name: 'Enable daily digest',
      control: { type: 'toggle', key: 'digest' },
    },
    {
      name: 'Digest tag',
      desc: 'Notes with this tag are included in the digest.',
      visible: () => this.plugin.settings.digest,
      control: {
        type: 'text',
        key: 'tag',
        placeholder: 'digest',
        validate: (value: string) =>
          /\s/.test(value) ? 'Tags cannot contain spaces.' : undefined,
      },
    },
  ];
}
```

Each `key` names a property on `this.plugin.settings`. Obsidian reads the current value, writes changes back, and calls `saveData()` for you. The silent `return` in the old version becomes a `validate` callback, which shows the user an inline error instead of quietly throwing away what they typed. And the `visible` predicate hides the tag field while the toggle is off, with no manual re-render.

The control types cover most of what plugins need: `toggle`, `text`, `textarea`, `number`, `slider`, `dropdown`, `color`, plus `file` and `folder` pickers that come with vault suggestions built in. That last pair alone deletes a lot of hand-rolled suggester code.

## Groups, lists, and sub-pages

Bigger plugins can organize without touching the DOM. A `type: 'group'` entry gives related settings a heading. A `type: 'list'` entry handles user-managed collections like watched folders or blocked patterns, with drag-to-reorder, delete buttons, an empty state, and an `addItem` affordance that renders as a `+` button on desktop and a tappable row on mobile:

```ts
{
  type: 'list',
  heading: 'Watched folders',
  emptyState: 'No folders being watched yet.',
  addItem: { name: 'Add folder', action: () => this.openAddFolderModal() },
  onDelete: async (idx) => {
    this.plugin.settings.folders.splice(idx, 1);
    await this.plugin.saveData(this.plugin.settings);
    this.update();
  },
  items: this.plugin.settings.folders.map((path) => ({
    name: path,
    searchable: false,
  })),
}
```

Note `searchable: false` on each row. You want "Watched folders" findable in search, not every individual path a user has added.

For a tab that's grown too long, `type: 'page'` creates a sub-page with a back button. The docs are blunt about using these sparingly: if a section is two or three settings, leave it on the main tab.

## When you still need code

Not everything fits a control. Side effects on change, derived values, moment-format inputs, progress bars, and custom suggesters still need imperative code. For those, a definition can take a `render` callback that hands you the `Setting` row to build however you like.

Two things trip people up here. First, `render` does **not** auto-save. Obsidian only saves for you when it knows what you're binding, so call `await this.plugin.saveData(this.plugin.settings)` yourself. Second, once `getSettingDefinitions()` returns a non-empty array, `display()` is bypassed entirely. If you need to refresh the tab after data changes, call `this.update()` instead.

Also keep `getSettingDefinitions()` cheap. It runs on every update and once when the tab is registered, so search can index it. No file reads, no network calls.

## Picking a migration path

The [official migration guide](https://docs.obsidian.md/plugins/guides/migrate-declarative-settings) lays out two options:

- **Path A:** bump `minAppVersion` in `manifest.json` to `1.13.0`, delete `display()`, and write only `getSettingDefinitions()`. Simpler, one implementation.
- **Path B:** keep `display()` for older versions and add `getSettingDefinitions()` alongside it. Obsidian 1.13+ calls the new method and skips the old one.

Path B works, but every setting you add now has to be written twice, and drift between the two means users on different versions see different options. Unless you know a real chunk of your users are stuck on pre-1.13 builds, Path A is the better call.

One more gotcha: `validate` is a UI gate, not a data invariant. If an older version of your plugin saved values that no longer pass validation, they'll still be sitting in `data.json`. Clean them up in `loadSettings()`.

If you maintain a plugin, this is a quiet win. Your settings code gets shorter, users get inline validation and keyboard navigation for free, and your options finally show up when someone searches for them. Start with the [Settings docs](https://docs.obsidian.md/Plugins/User+interface/Settings), migrate one tab, and open the global search to confirm each setting turns up by name.
