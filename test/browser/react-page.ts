import { createElement as h, useState } from "react";
import { createRoot } from "react-dom/client";
import { haunt } from "../../src/index.js";

function Item({ name, close }: { name: string; close: () => void }) {
  return h("li", null, name, h("button", { onClick: close }, `close ${name}`));
}

function Cart() {
  const [items, setItems] = useState(["one", "two", "three"]);
  return h("div", null,
    h("button", { onClick: () => setItems([...items].reverse()) }, "reverse"),
    h("ul", null, items.map(name => h(Item, { key: name, name, close: () => setItems(items.filter(other => other !== name)) })))
  );
}

(window as any).haunting = haunt("#app");
createRoot(document.getElementById("app")!).render(h(Cart));
