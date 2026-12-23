<div align="center">

# 👻 dom-ghost

### Your div did not just disappear. Somebody removed it.

[![npm](https://img.shields.io/npm/v/dom-ghost?color=black)](https://www.npmjs.com/package/dom-ghost)
![no dependencies](https://img.shields.io/badge/dependencies-0-brightgreen)
![license](https://img.shields.io/badge/license-MIT-blue)

<img src="https://raw.githubusercontent.com/codehat01/dom-ghost/main/media/demo.gif" alt="Cards leave ghosts when removed, and hovering shows the function that removed them" width="760">

**[Try the live demo](https://codehat01.github.io/dom-ghost/)**

</div>

You click something. An element vanishes. You search the code for `.remove()` and find 46 of them.

`dom-ghost` leaves a ghost where the element was. Hover over it and it tells you who did it:

> **article.card "Desk lamp $48"**
> removed 1s ago
> emptyCart() main.ts:15

- 🔎 Names the function, file and line, plus the React or Vue component when it can find one
- ⏪ Step back through everything that vanished
- 🧘 Stays quiet when elements only move or re-render the same
- 🫥 Clicks pass straight through ghosts, as they should

## Install

```sh
npm install -D dom-ghost
```

## Use

Load it before your app renders, in development only:

```js
if (import.meta.env.DEV) {
  const { haunt } = await import("dom-ghost");
  haunt("#app");
}
```

`import.meta.env.DEV` is for Vite. With webpack or Next.js, check `process.env.NODE_ENV === "development"` in code that runs in the browser.

Click the 👻 counter in the corner to open the panel. Clicking a row brings that ghost back and logs the element and its stack trace to the console.

## Options

```js
haunt("#app", { fade: 10000, ignore: ".toast" });
```

The first argument is a selector or an element. It defaults to the whole page.

| Option | What it does | Default |
|---|---|---|
| `fade` | Milliseconds before a ghost fades. `0` keeps it | `4000` |
| `limit` | How many ghosts to remember | `50` |
| `ignore` | Selector for elements that should not leave ghosts | none |
| `panel` | Show the counter and panel | `true` |
| `onVanish` | Called with each ghost, once its source line is known | none |

`haunt` returns an object with `ghosts`, `show()`, `hide()`, `clear()` and `stop()`. Each ghost has `label`, `element`, `parent`, `time`, `method`, `origin`, `component` and `error`.

## Good to know

- Use it in development only. It wraps the browser's own removal methods, such as `remove()` and `innerHTML`. `stop()` puts them back.
- React and Vue often remove elements after your event handler has finished. The stack then holds only framework code, so you get the component name but not the line.
- File and line come from your source maps when they are served from the same address as the page. Without one, you see the line in the code the browser is running.
- Elements hidden with CSS are still in the page, so they leave no ghost. Neither do elements that had no size when removed.
- Pseudo-elements, video, canvas, iframes and custom elements appear as empty boxes or are left out. Very large elements get a striped box instead of a copy.
- Remembered elements stay in memory until they pass the limit or you call `clear()`.

## Development

```sh
npm install
npm run demo
npm test
npx playwright install
npm run test:browser
```

## License

MIT
