---
date: "2026-12-15T02:15:12.000-08:00"
tags: ["obsidian", "excalidraw", "plugins", "workflows", "excalidraw-plugin"]
draft: false
title: "Excalidraw Scripts in Obsidian: Turn Drawing Chores Into Commands"
image: "/images/posts/excalidraw-scripts-in-obsidian-turn-drawing-chores-into-commands.jpg"
topic: "obsidian"
description: "The Excalidraw plugin ships a script engine. Write a few lines of JavaScript and repetitive drawing chores become hotkeys in your Obsidian command palette."
---

If you use the Excalidraw plugin for more than the occasional sketch, you have a ritual. Draw a box around a cluster of ideas, pad it out so it doesn't touch anything, match the color to the last one. Recolor four shapes to mark them as done. Stamp a "Blocked" label above a part of the diagram. None of it is hard. All of it is the same twelve clicks, every time.

The plugin has had an answer to this since version 1.5: the **Script Engine**. It runs small JavaScript files against the drawing you have open, and each script becomes an Obsidian command you can bind to a hotkey. You don't need to build a plugin, bundle anything, or restart Obsidian. You write a note full of JavaScript, drop it in a folder, and it shows up in the command palette.

## Setting Up a Scripts Folder

Excalidraw is a Community plugin, so install it from Settings → Community plugins → Browse if you haven't already. Then open the Excalidraw plugin settings and set the script folder, something like `Excalidraw/Scripts`. It can't be the root of your vault.

Any `.md`, `.txt`, or `.js` file in that folder counts as a script, as long as its contents are valid JavaScript. Markdown files are the most convenient, because Obsidian will happily open and edit them. Each script shows up in the command palette, and from there you can assign it a hotkey under Settings → Hotkeys like any other command. Scripts also appear as buttons on the Obsidian Tools panel inside the drawing, and you can sort them into subfolders to group them.

When a script runs, it gets two objects for free:

- `ea` is an **ExcalidrawAutomate** instance that is already pointed at the drawing you ran it from.
- `utils` gives you `inputPrompt()` for text input and `suggester()` for pick-from-a-list, both borrowed from QuickAdd.

## Your First Script: A Status Stamp

Here's a script that asks which status you want and then drops a colored, boxed label above whatever you have selected. Save it as `Excalidraw/Scripts/Status Stamp.md`:

```js
const STATUSES = {
  Idea: "#1971c2",
  "In progress": "#f08c00",
  Blocked: "#e03131",
  Done: "#2f9e44",
};

const selected = ea.getViewSelectedElements();
if (selected.length === 0) {
  new ea.obsidian.Notice("Select something to stamp first.");
  return;
}

const names = Object.keys(STATUSES);
const label = await utils.suggester(names, names, "Pick a status");
if (!label) return; // Esc returns undefined

const box = ea.getBoundingBox(selected);

ea.clear();
ea.style.strokeColor = STATUSES[label];
ea.style.fontSize = 16;
ea.addText(box.topX, box.topY - 40, label, { box: "box", boxPadding: 6 });
await ea.addElementsToView();
ea.clear();
```

The model is easy to miss, so it's worth spelling out. ExcalidrawAutomate keeps a private **workbench**. Calls like `addText()` and `addRect()` create elements on that workbench, not in your drawing. Nothing appears on the canvas until you call `addElementsToView()`, which commits the workbench to the scene and saves the file by default. `ea.style` works like the paintbrush settings: set the color and font size _before_ you create an element, and the new element picks them up.

## Editing Existing Elements Without Breaking Them

Creating new elements is the easy half. Changing ones that are already on the canvas has one rule you have to follow: **scene elements are immutable**. If you change the objects that `getViewSelectedElements()` returns directly, you are working against the plugin. What you do instead is copy them onto the workbench, edit the copies, and commit:

```js
const settings = ea.getScriptSettings();
if (!settings["Highlight color"]) {
  settings["Highlight color"] = {
    value: "#ffec99",
    description: "Background applied to selected shapes",
  };
  await ea.setScriptSettings(settings);
}

const shapes = ea
  .getViewSelectedElements()
  .filter((el) => ["rectangle", "ellipse", "diamond"].includes(el.type));
if (shapes.length === 0) return;

ea.clear();
ea.copyViewElementsToEAforEditing(shapes);
for (const el of shapes) {
  const copy = ea.getElement(el.id);
  copy.backgroundColor = settings["Highlight color"].value;
  copy.fillStyle = "solid";
}
await ea.addElementsToView();
ea.clear();
```

`copyViewElementsToEAforEditing()` keeps each element's ID, so the commit updates the originals rather than making duplicates. Deleting works the same way: set `isDeleted = true` on the workbench copy and commit.

This script also uses **script settings**. The first time it runs, `setScriptSettings()` saves a default highlight color, and from then on that value can be edited from the Excalidraw plugin settings without touching the code. Keep those settings small, though. They live in the plugin's `data.json`, not in your drawing.

## Borrow Before You Build

Before you write anything, look at the **Script Library**. The plugin can browse and install community scripts from the `ea-scripts` folder of its GitHub repo, and plenty of common chores are already covered there: boxing a selection, connecting two shapes with an arrow, splitting a text block into separate lines, setting exact dimensions. Reading a few of them is also the fastest way to learn the API.

Read them before you run them, too. A script is arbitrary JavaScript with the full Obsidian API on `ea.obsidian`, so it can do anything a plugin can. Give each one the same scrutiny you'd give [your plugin list](/posts/your-obsidian-plugin-list-is-a-supply-chain).

When you outgrow the basics, the [ExcalidrawAutomate documentation](https://zsviczian.github.io/obsidian-excalidraw-plugin/) covers exports, sidepanels, and custom pens. On Obsidian 1.12.2 or later with the CLI enabled, the plugin can also take commands from coding agents. Start small, though: pick the drawing chore you repeated most this week and turn it into a hotkey.
