---
date: "2026-12-14T02:14:56.000-08:00"
tags: ["web-apis", "javascript", "web-components"]
draft: false
title: "Scoped Custom Element Registries End the Web Component Name Fight"
image: "/images/posts/scoped-custom-element-registries-end-the-web-component-name-fight.jpg"
topic: "development"
description: "Scoped custom element registries are Baseline. Run two versions of the same web component on one page without a tag-name collision, plus the gotchas."
---

Here is a bug that has quietly shaped how people build web components for years. Your app ships a design system that defines `<ds-button>`. A team embeds a widget that bundles an older copy of the same design system. The widget's script runs `customElements.define('ds-button', ...)`, the browser throws `NotSupportedError` because the name is already taken, and the widget silently renders whatever version got there first.

Every custom element on a page has lived in one global registry, `window.customElements`, so tag names had to be globally unique. The workarounds were all a bit sad: version-suffixed tag names (`<ds-button-v3>`), build-time renaming, or wrapping everything in an iframe. As of Firefox 159 in October, scoped custom element registries are supported in Chrome, Edge, Safari, and Firefox, which makes them Baseline Newly available. You can finally give a subtree its own registry and let names overlap.

## Creating a registry and giving it a scope

The `CustomElementRegistry` constructor used to throw "Illegal constructor." Now you can call it, define elements on the new instance exactly as you would on the global one, and then attach it to a shadow root:

```js
import { Button as ButtonV2 } from "legacy-ds";

const registry = new CustomElementRegistry();
registry.define("ds-button", ButtonV2);

class LegacyCheckout extends HTMLElement {
  constructor() {
    super();
    const shadow = this.attachShadow({
      mode: "open",
      customElementRegistry: registry,
    });
    shadow.innerHTML = `<ds-button>Pay now</ds-button>`;
  }
}

customElements.define("legacy-checkout", LegacyCheckout);
```

The page can keep defining a newer `ds-button` globally. Inside `<legacy-checkout>`, the parser resolves `<ds-button>` against the scoped registry, so it upgrades to the v2 class. Outside, it upgrades to whatever the global registry says. No suffixes, no renames.

A shadow root is the most common scope, but it is not the only one. You can also pass the option to `document.createElement()` to tie a registry to one element and its subtree, and call `registry.initialize(doc)` on a document created with `document.implementation.createHTMLDocument()` for off-screen template work.

## Server-rendered components with declarative shadow DOM

If you render shadow roots on the server with `<template shadowrootmode>`, the parser attaches the shadow root before any of your JavaScript runs. That is a problem, because the registry does not exist yet. The fix is the `shadowrootcustomelementregistry` attribute, which tells the parser to leave the shadow root's registry as `null` instead of falling back to the global one:

```html
<legacy-checkout>
  <template shadowrootmode="open" shadowrootcustomelementregistry>
    <ds-button>Pay now</ds-button>
  </template>
</legacy-checkout>
```

Then, once your component code loads, you attach the registry and the browser upgrades the waiting elements:

```js
const host = document.querySelector("legacy-checkout");
registry.initialize(host.shadowRoot);
```

Until `initialize()` runs, `<ds-button>` sits there as an undefined element, so the usual `:not(:defined)` styling applies if you want to avoid a flash of unstyled content.

## The gotchas worth knowing before you migrate

**Slotted content belongs to the outside.** Light DOM children of your host are parsed in the document, not in your shadow root, so they resolve against the outer registry. If a consumer writes `<legacy-checkout><ds-button>Help</ds-button></legacy-checkout>`, that slotted button is the global version, not your scoped one. Scoping isolates what you render, not what you are handed.

**`document.createElement` without options still uses the global registry.** Component code that builds children imperatively is the most likely place to leak. This looks right and is wrong:

```js
// Creates a global-registry ds-button, not the scoped one
const btn = document.createElement("ds-button");
this.shadowRoot.append(btn);
```

Pass the registry explicitly instead:

```js
const btn = document.createElement("ds-button", {
  customElementRegistry: this.shadowRoot.customElementRegistry,
});
this.shadowRoot.append(btn);
```

Setting `innerHTML` on the shadow root does the right thing on its own, which is why the first example above works.

**No customized built-ins.** Scoped registries reject the `extends` option in `define()` with a `NotSupportedError`. If you rely on `<button is="fancy-button">`, keep those in the global registry.

**Feature-detect while older browsers age out.** Baseline Newly available means the current version of every major browser, not every browser your users run. A small check keeps a fallback path available:

```js
const supportsScopedRegistries =
  typeof CustomElementRegistry.prototype.initialize === "function";
```

If it is false, fall back to the old approach (a suffixed tag name for the embedded version) rather than letting `new CustomElementRegistry()` throw.

## Where this actually pays off

You do not need scoped registries for a single app with one component library. The global registry is fine there, and adding scopes is just more wiring. They earn their keep in micro-frontends, embeddable widgets, plugin systems, and design system migrations where two major versions have to coexist for a few sprints. If you have ever shipped a `-v2` suffix just to get a page to load, that is the code to revisit first. The [Chrome team's announcement](https://developer.chrome.com/blog/scoped-registries) and MDN's [Using custom elements guide](https://developer.mozilla.org/docs/Web/API/Web_components/Using_custom_elements#scoped_custom_element_registries) cover the rest of the API, and Microsoft Edge has a [live demo](https://microsoftedge.github.io/Demos/scoped-custom-element-registries/) with two button libraries sharing one tag name.
