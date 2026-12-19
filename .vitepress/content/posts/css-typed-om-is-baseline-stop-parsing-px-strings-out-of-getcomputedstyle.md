---
date: "2026-12-17T02:14:51.000-08:00"
tags: ["css", "javascript", "web-apis", "frontend"]
draft: false
title: "CSS Typed OM Is Baseline: Stop Parsing px Strings Out of getComputedStyle"
image: "/images/posts/css-typed-om-is-baseline-stop-parsing-px-strings-out-of-getcomputedstyle.jpg"
topic: "development"
description: "Firefox 161 made the CSS Typed Object Model Baseline. Read and write CSS values as numbers with units instead of parsing and gluing strings."
---

Every codebase has this line somewhere:

```js
const top = parseFloat(getComputedStyle(el).marginTop) + "px";
```

It works until it doesn't. The value comes back as a string, you strip the unit with `parseFloat`, do some math, and glue a unit back on. If someone changes the stylesheet to `2rem`, or `calc(1rem + 4px)`, the string you parse is no longer the shape you expected, and nothing tells you. CSS has always had types. JavaScript just never got to see them.

The CSS Typed Object Model fixes that, and as of Firefox 161 it is Baseline Newly available. Chrome has shipped it since version 66 and Safari since 16.4, so Firefox was the last holdout. You can now treat CSS values as objects with a `value` and a `unit` in every major engine.

## Reading values without string surgery

The read side is `element.computedStyleMap()`. It returns a map of every computed property, and `.get()` hands back a typed object instead of a string:

```js
const card = document.querySelector(".card");
const styles = card.computedStyleMap();

const margin = styles.get("margin-top");
margin.value; // 24
margin.unit; // "px"

const duration = styles.get("transition-duration");
duration.value; // 0.2
duration.unit; // "s"

const width = styles.get("width");
width.value; // "auto" (a CSSKeywordValue, no unit)
```

Numbers come back as `CSSUnitValue`, keywords like `auto` as `CSSKeywordValue`, and a `calc()` stays a `calc()`: `width: calc(30% + 20px)` returns a `CSSMathSum` whose `values` hold a percent and a pixel value. That last one matters. `getComputedStyle` would hand you a string you would have to parse by hand; Typed OM tells you exactly what the expression is.

Custom properties come back as `CSSUnparsedValue`, because the browser cannot know what type an arbitrary `--token` holds. Parse it when you need it:

```js
const raw = styles.get("--space");
const space = CSSNumericValue.parse(raw); // CSSUnitValue { value: 1.2, unit: "rem" }
```

One caveat: these are _computed_ values, not layout measurements. `width: auto` stays `auto`. If you need the rendered size in pixels, `getBoundingClientRect()` or a `ResizeObserver` is still the right tool.

## Writing values with numbers, not template literals

The write side is `element.attributeStyleMap`, which maps onto the inline `style` attribute. Pair it with the `CSS.*` factory functions:

```js
const panel = document.querySelector(".panel");

panel.attributeStyleMap.set("padding-inline", CSS.rem(1.5));
panel.attributeStyleMap.set("opacity", CSS.number(0.8));
panel.attributeStyleMap.set("transition-duration", CSS.ms(150));
```

There are factories for every unit you would expect: `CSS.px()`, `CSS.em()`, `CSS.percent()`, `CSS.vw()`, `CSS.deg()`, `CSS.s()`, and more. The payoff is that bad values fail loudly. Passing a length where a number belongs throws a `TypeError` instead of silently writing a style the browser ignores:

```js
panel.attributeStyleMap.set("opacity", CSS.px(3)); // TypeError
```

With `el.style.opacity = '3px'`, the browser drops the declaration and you spend twenty minutes wondering why nothing changed.

Transforms get the same treatment. Instead of building `translate(${x}px, ${y}px) rotate(${a}deg)` by hand, you can compose real objects:

```js
const transform = new CSSTransformValue([
  new CSSTranslate(CSS.px(x), CSS.px(y)),
  new CSSRotate(CSS.deg(angle)),
]);
el.attributeStyleMap.set("transform", transform);
```

## Unit math the browser checks for you

Numeric values come with arithmetic: `add()`, `sub()`, `mul()`, `div()`, `min()`, `max()`, and `equals()`. Mixing compatible units produces a `calc()` instead of a wrong number:

```js
const gutter = CSS.px(16).add(CSS.percent(5));
String(gutter); // "calc(5% + 16px)"

el.attributeStyleMap.set("margin-inline", gutter);
```

And `to()` converts between absolute units in the same category:

```js
CSS.s(0.25).to("ms").value; // 250
CSS.in(1).to("px").value; // 96
```

Conversions the browser cannot do without layout context, like `em` to `px`, throw rather than guess. That is the right behavior: a silently wrong number is worse than an error you can see.

This is a nice fit for drag handles, resizable panels, or any animation code that nudges a value every frame. You read a typed value, do math on numbers, and write a typed value back, with no `parseFloat` round trip and no string allocation in the middle of a hot loop.

## Where it falls short

Typed OM is not complete yet. The color interfaces in the spec, like `CSSRGB` and `CSSColorValue`, are not supported in any browser, so `color` and `background-color` still come back as a generic `CSSStyleValue` you will have to stringify. Shorthands like `background` resolve to their individual pieces, and multi-value properties don't always map to a tidy object. And `attributeStyleMap` only touches inline styles; it won't tell you what a class set unless you read through `computedStyleMap()`.

For the common case, though, reading a length, writing a length, and doing math on it, the string era is over. Search your codebase for `parseFloat(getComputedStyle` and you will probably find a handful of spots that get simpler today. MDN's [Using the CSS Typed Object Model](https://developer.mozilla.org/en-US/docs/Web/API/CSS_Typed_OM_API/Guide) guide walks through every value type if you want to go deeper, and web.dev's [November 2026 platform roundup](https://web.dev/blog/web-platform-11-2026) has the full Baseline details.
