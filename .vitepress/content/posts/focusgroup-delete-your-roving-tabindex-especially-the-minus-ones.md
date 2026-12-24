---
date: "2026-12-24T02:15:59.000-08:00"
tags: ["accessibility", "html", "web-apis", "javascript"]
draft: false
title: "focusgroup: Delete Your Roving tabindex, Especially the -1s"
image: "/images/posts/focusgroup-delete-your-roving-tabindex-especially-the-minus-ones.jpg"
topic: "development"
description: "The focusgroup attribute gives toolbars and tabs arrow-key navigation without JavaScript. Leftover tabindex=-1 and a lowercase check quietly break it."
---

Every toolbar, tab strip, and menu you've built has the same bit of code hiding in it. Arrow keys move between items, `Tab` leaves the whole group, and exactly one item has `tabindex="0"` while the rest sit at `-1`. It's called a roving tabindex, and the first version takes twenty minutes. Then come right-to-left layouts, disabled buttons, items that appear later, and remembering where the user was when they tab back in.

Chrome and Edge 150 shipped a replacement this summer: an HTML attribute called `focusgroup`. It's a small API with two traps, and both fail silently.

## One attribute, no key handlers

Here's a formatting toolbar:

```html
<div focusgroup="toolbar" aria-label="Text formatting">
  <button type="button">Bold</button>
  <button type="button">Italic</button>
  <button type="button">Underline</button>
</div>
```

That's the whole keyboard implementation. The group is a single tab stop, left and right arrows move between buttons, `Home` and `End` jump to the ends, and tabbing back in returns to the last button you were on. Arrow directions follow the writing mode.

The first token names the pattern: `toolbar`, `tablist`, `radiogroup`, `listbox`, `menu`, or `menubar`. Each comes with sensible defaults. A `tablist` runs horizontally and wraps, for example, while a `toolbar` stops at the edges. You can override those with `inline`, `block`, `wrap`, and `nowrap`.

On a plain `<div>`, the token also supplies the ARIA role, so the toolbar above is exposed as a toolbar without `role="toolbar"`.

## Focus is handled, selection is still yours

`focusgroup` moves focus and nothing else. For tabs, you still decide what's selected:

```html
<div focusgroup="tablist nomemory" aria-label="Billing settings">
  <button
    type="button"
    id="tab-plan"
    aria-controls="panel-plan"
    aria-selected="true"
    focusgroupstart
  >
    Plan
  </button>
  <button
    type="button"
    id="tab-usage"
    aria-controls="panel-usage"
    aria-selected="false"
  >
    Usage
  </button>
</div>

<div role="tabpanel" id="panel-plan" aria-labelledby="tab-plan" tabindex="0">
  …
</div>
<div
  role="tabpanel"
  id="panel-usage"
  aria-labelledby="tab-usage"
  tabindex="0"
  hidden
>
  …
</div>
```

```js
const tablist = document.querySelector('[focusgroup~="tablist"]');

tablist.addEventListener("click", (event) => {
  const next = event.target.closest("button");
  if (!next) return;

  for (const tab of tablist.querySelectorAll("button")) {
    const selected = tab === next;
    tab.setAttribute("aria-selected", String(selected));
    tab.toggleAttribute("focusgroupstart", selected);
    document.getElementById(tab.getAttribute("aria-controls")).hidden =
      !selected;
  }
});
```

`focusgroupstart` marks where focus lands when the user tabs in, and `nomemory` turns off the "last focused" behavior. Together they make `Tab` always land on the selected tab, not on one the user merely arrowed past. There isn't a `keydown` listener in sight: `Enter` and `Space` already click a button.

## The two silent failures

**Leftover `tabindex="-1"`.** The obvious migration is to add `focusgroup` to your existing markup and delete the key handler. That breaks it. Only sequentially focusable elements join the group, and `tabindex="-1"` means "not sequentially focusable":

```html
<!-- Arrow keys do nothing: only the first button is in the group -->
<div focusgroup="toolbar" aria-label="Text formatting">
  <button type="button" tabindex="0">Bold</button>
  <button type="button" tabindex="-1">Italic</button>
  <button type="button" tabindex="-1">Underline</button>
</div>
```

I ran this in Chromium 161, and focus never left Bold. Remove the `tabindex` attributes along with the JavaScript.

**The lowercase feature check.** The attribute is `focusgroup`, but the DOM property is `focusGroup`. [Chrome's original announcement](https://developer.chrome.com/blog/focusgroup-rfc) shows the lowercase version in its detection snippet, and in the same Chromium 161 build that returns `false`:

```js
"focusgroup" in HTMLElement.prototype; // false, even where it works
"focusGroup" in HTMLElement.prototype; // true
```

Get this wrong and your fallback runs everywhere, on top of the native behavior.

## Shipping it before Firefox and Safari

Neither Firefox nor Safari supports it yet, and it's still a proposal, not part of the HTML standard. Mozilla has signaled a positive position but hasn't announced an implementation. Without support, every button becomes its own tab stop: clunky, but still operable. If you want arrow keys everywhere, Microsoft maintains a polyfill:

```js
if (!("focusGroup" in HTMLElement.prototype)) {
  const { polyfill } = await import("@microsoft/focusgroup-polyfill");
  polyfill();
}
```

Read its [limitations](https://github.com/microsoft/polyfills/tree/main/packages/focusgroup#limitations) first. It rewrites `tabindex` attributes itself, and it won't notice items that are shown or hidden later.

Also, resist adding this to your site's main navigation. The tokens describe application widgets, and `<div focusgroup="menubar">` around some buttons tells screen readers they're in an app menu. On a `<ul>` or `<nav>` the native role stays put, so you'd get arrow keys that nothing announces. Ordinary links that respond to `Tab` are what people expect there. Adrian Roselli's [focusgroup tests](https://adrianroselli.com/2026/07/focusgroup-tests.html) cover more of these role surprises.

For a real toolbar or tab strip, though, this is a good trade. Pick one roving tabindex in your codebase, delete the handler, delete the `-1`s, and check it with a keyboard and a screen reader. The [Open UI explainer](https://open-ui.org/components/scoped-focusgroup.explainer/) covers nesting, opting items out, and what happens when a text input sits inside the group.
