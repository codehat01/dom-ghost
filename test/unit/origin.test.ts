import { expect, test } from "vitest";
import { findComponent, findOrigin, parseStack, shortFile } from "../../src/origin.js";
import { decodeMappings } from "../../src/sourcemap.js";
import { ago } from "../../src/view.js";

test("reads Chrome stacks", () => {
  expect(parseStack("Error: x\n    at closeCard (http://localhost:5173/src/cart.js?t=1:42:7)\n    at http://localhost:5173/a.js:1:2")).toEqual([
    { name: "closeCard", file: "http://localhost:5173/src/cart.js?t=1", line: 42, column: 7 },
    { name: "anonymous", file: "http://localhost:5173/a.js", line: 1, column: 2 }
  ]);
});

test("reads Firefox and Safari stacks", () => {
  expect(parseStack("closeCard@http://localhost/cart.js:42:7\n@http://localhost/a.js:1:2").map(frame => frame.name)).toEqual(["closeCard", "anonymous"]);
});

test("drops the receiver type from names", () => {
  expect(parseStack("at HTMLButtonElement.expire (http://x/a.js:1:2)")[0]!.name).toBe("expire");
});

test("decodes source map mappings", () => {
  expect(decodeMappings("AAAA;AACA,IAAI;;gBAEAD")).toEqual([[[0, 0, 0, 0]], [[0, 0, 1, 0], [4, 0, 1, 4]], [], [[16, 0, 3, 4]]]);
});

test("skips library frames", () => {
  const stack = "at removeChild (http://x/node_modules/.vite/deps/react-dom_client.js:9:1)\nat go (http://x/src/app.js:3:4)";
  expect(findOrigin(stack)?.name).toBe("go");
  expect(findOrigin("at a (http://x/node_modules/b.js:1:1)")).toBeNull();
});

test("shortens files and times", () => {
  expect(shortFile("http://x/src/cart.js?t=12")).toBe("cart.js");
  expect(ago(0, 5000)).toBe("5s ago");
  expect(ago(0, 125000)).toBe("2m ago");
});

test("finds the React component that owns an element", () => {
  function Cart() {}
  const element = { __reactFiber$x: { type: "div", return: { type: "section", return: { type: Cart } } } };
  expect(findComponent(element as unknown as Element)).toBe("Cart");
});
