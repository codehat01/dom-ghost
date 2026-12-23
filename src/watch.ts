import { trace } from "./origin.js";

export type Watcher = (victims: Element[], method: string, getError: () => Error) => void;

const watchers = new Set<Watcher>();
let restore: (() => void)[] = [];
let busy = false;

function report(nodes: Iterable<unknown>, method: string, skip: Function): void {
  if (busy || !watchers.size) return;
  busy = true;
  try {
    const victims = [...nodes].filter((node): node is Element => node instanceof Element && node.isConnected);
    if (!victims.length) return;
    let error: Error | undefined;
    const getError = () => (error ??= trace(skip));
    for (const watcher of watchers) watcher(victims, method, getError);
  } catch (problem) {
    console.warn("dom-ghost could not record a removal", problem);
  } finally {
    busy = false;
  }
}

type Victims = (self: any, args: any[]) => Iterable<unknown>;

function patchMethod(proto: object, name: string, victims: Victims): void {
  const original = Object.getOwnPropertyDescriptor(proto, name);
  if (typeof original?.value !== "function") return;
  const method = original.value as Function;
  const patched = function (this: unknown, ...args: unknown[]) {
    if (!busy && watchers.size) report(victims(this, args), name, patched);
    return Reflect.apply(method, this, args);
  };
  Object.defineProperty(patched, "name", { value: name });
  Object.defineProperty(patched, "length", { value: method.length });
  Object.defineProperty(proto, name, { ...original, value: patched });
  restore.push(() => {
    if (Object.getOwnPropertyDescriptor(proto, name)?.value === patched) Object.defineProperty(proto, name, original);
  });
}

function patchSetter(proto: object, name: string, victims: Victims): void {
  const original = Object.getOwnPropertyDescriptor(proto, name);
  if (!original?.set) return;
  const setter = original.set;
  const patched = function (this: unknown, value: unknown) {
    if (!busy && watchers.size) report(victims(this, [value]), name, patched);
    Reflect.apply(setter, this, [value]);
  };
  Object.defineProperty(proto, name, { ...original, set: patched });
  restore.push(() => {
    if (Object.getOwnPropertyDescriptor(proto, name)?.set === patched) Object.defineProperty(proto, name, original);
  });
}

const self: Victims = node => [node];
const children: Victims = node => (node instanceof Element ? node.children : []);
const first: Victims = (node, args) => (args[0]?.parentNode === node ? [args[0]] : []);
const second: Victims = (node, args) => (args[1]?.parentNode === node ? [args[1]] : []);
const leaving: Victims = (node, args) => (node instanceof Node && !node.isConnected ? args : []);

function install(): void {
  patchMethod(Node.prototype, "removeChild", first);
  patchMethod(Node.prototype, "replaceChild", second);
  patchMethod(Node.prototype, "appendChild", leaving);
  patchMethod(Node.prototype, "insertBefore", (node, args) => leaving(node, [args[0]]));
  patchSetter(Node.prototype, "textContent", children);
  patchMethod(Element.prototype, "remove", self);
  patchMethod(Element.prototype, "replaceWith", self);
  patchMethod(Element.prototype, "replaceChildren", children);
  patchMethod(Element.prototype, "append", leaving);
  patchMethod(Element.prototype, "prepend", leaving);
  patchMethod(DocumentFragment.prototype, "append", leaving);
  patchMethod(DocumentFragment.prototype, "prepend", leaving);
  patchMethod(Element.prototype, "setHTMLUnsafe", children);
  patchSetter(Element.prototype, "innerHTML", children);
  patchSetter(Element.prototype, "outerHTML", self);
  patchSetter(HTMLElement.prototype, "innerText", children);
}

export function watch(watcher: Watcher): () => void {
  if (!watchers.size) install();
  watchers.add(watcher);
  return () => {
    if (!watchers.delete(watcher) || watchers.size) return;
    for (const undo of restore) undo();
    restore = [];
  };
}
