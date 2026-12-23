import { shortFile } from "./origin.js";
import type { Capture } from "./types.js";

const CSS = `
:host { all: initial; position: fixed; inset: 0; z-index: 2147483647; pointer-events: none; font: 12px/1.45 ui-monospace, Menlo, Consolas, monospace; color: #ece9ff; }
[hidden] { display: none !important; }
.layer { position: absolute; inset: 0; overflow: clip; }
.ghost { position: absolute; left: 0; top: 0; border-radius: 6px; outline: 1.5px dashed #8f7bff; outline-offset: 1px; background: #ebe6ff; opacity: .9; transition: opacity .6s; }
.ghost.fading { opacity: 0; }
.ghost > :first-child { opacity: .6 !important; }
.ghost.lit { outline-style: solid; }
.ghost.blank { background: repeating-linear-gradient(45deg, #d5caff 0 6px, #ebe6ff 6px 12px); }
.ghost > i:last-child { opacity: 1 !important; position: absolute; right: -9px; top: -11px; font: 17px/1 sans-serif; }
.tip, .panel { background: #1b1730; border: 1px solid #4a3f86; border-radius: 8px; box-shadow: 0 6px 24px #0006; }
.tip { position: absolute; left: 0; top: 0; max-width: 340px; padding: 8px 10px; overflow-wrap: anywhere; }
.tip b, .row b { display: block; font-weight: 600; color: #fff; }
.tip span, .row span { display: block; color: #b9b0ea; }
.dock { position: absolute; left: 12px; bottom: 12px; pointer-events: auto; display: flex; flex-direction: column; align-items: flex-start; gap: 8px; }
button { all: unset; box-sizing: border-box; cursor: pointer; font: inherit; color: inherit; }
button:focus-visible, input:focus-visible { outline: 2px solid #b8a9ff; outline-offset: 2px; }
.pill { padding: 5px 11px; border-radius: 99px; background: #1b1730; border: 1px solid #4a3f86; }
.panel { width: min(320px, calc(100vw - 24px)); padding: 10px; box-sizing: border-box; }
.head { display: flex; justify-content: space-between; margin-bottom: 6px; }
.head button { color: #b9b0ea; text-decoration: underline; }
input { display: block; width: 100%; margin: 4px 0 8px; accent-color: #8f7bff; }
.list { max-height: 240px; overflow: auto; }
.row { display: block; width: 100%; padding: 6px 8px; border-radius: 6px; overflow-wrap: anywhere; }
.row:hover, .row[aria-pressed=true] { background: #332a5e; }
.empty { color: #b9b0ea; }
@media (prefers-reduced-motion: no-preference) {
  .ghost i { animation: bob 1.6s ease-in-out infinite alternate; }
  @keyframes bob { to { transform: translateY(-5px); } }
}
@media print { :host { display: none; } }
`;

export function describe(ghost: Capture): string {
  const where = ghost.origin ? `${ghost.origin.name}() ${shortFile(ghost.origin.file)}:${ghost.origin.line}` : null;
  const who = ghost.component ? `<${ghost.component}>` : null;
  return [who, where].filter(Boolean).join(" · ") || `${ghost.method}, source unknown`;
}

export function ago(time: number, now = Date.now()): string {
  const seconds = Math.max(0, Math.round((now - time) / 1000));
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  return minutes < 60 ? `${minutes}m ago` : `${Math.floor(minutes / 60)}h ago`;
}

function make<K extends keyof HTMLElementTagNameMap>(tag: K, className = "", text = ""): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

export function createView(ghosts: Capture[], fade: number, withPanel: boolean, onClear: () => void) {
  const host = document.createElement("div");
  host.setAttribute("data-dom-ghost", "");
  const root = host.attachShadow({ mode: "open" });
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(CSS);
  root.adoptedStyleSheets = [sheet];

  const layer = make("div", "layer");
  layer.setAttribute("aria-hidden", "true");
  layer.inert = true;
  const tip = make("div", "tip");
  tip.hidden = true;
  const dock = make("div", "dock");
  const panel = make("div", "panel");
  panel.hidden = true;
  const head = make("div", "head");
  const clear = make("button", "", "clear");
  head.append(make("span", "", "Removed elements"), clear);
  const slider = make("input");
  slider.type = "range";
  slider.min = "1";
  slider.setAttribute("aria-label", "Move through removed elements");
  const list = make("div", "list");
  panel.append(head, slider, list);
  const pill = make("button", "pill");
  pill.setAttribute("aria-expanded", "false");
  dock.append(panel, pill);
  root.append(layer, tip);
  if (withPanel) root.append(dock);

  const shown = new Map<Capture, HTMLElement>();
  const timers = new Map<Capture, ReturnType<typeof setTimeout>[]>();
  let pinned: Capture | null = null;
  let frame = 0;

  function position(ghost: Capture): { x: number; y: number } {
    const parent = ghost.parent;
    if (parent?.isConnected) {
      const rect = parent.getBoundingClientRect();
      const own = parent !== document.scrollingElement;
      return { x: rect.left + ghost.offset.x - (own ? parent.scrollLeft : 0), y: rect.top + ghost.offset.y - (own ? parent.scrollTop : 0) };
    }
    return { x: ghost.box.x - scrollX, y: ghost.box.y - scrollY };
  }

  function drop(ghost: Capture): void {
    for (const timer of timers.get(ghost) ?? []) clearTimeout(timer);
    timers.delete(ghost);
    shown.get(ghost)?.remove();
    shown.delete(ghost);
    if (!shown.size) tip.hidden = true;
  }

  function place(): void {
    frame = 0;
    for (const [ghost, element] of [...shown]) {
      if (ghost.element.isConnected && ghost !== pinned) {
        drop(ghost);
        continue;
      }
      const { x, y } = position(ghost);
      element.style.transform = `translate(${x}px, ${y}px)`;
    }
  }

  function schedule(): void {
    if (!frame && shown.size) frame = requestAnimationFrame(place);
  }

  function reveal(ghost: Capture, stay: boolean): void {
    drop(ghost);
    const element = make("div", ghost.picture ? "ghost" : "ghost blank");
    element.style.width = `${ghost.box.width}px`;
    element.style.height = `${ghost.box.height}px`;
    if (ghost.picture) element.append(ghost.picture);
    element.append(make("i", "", "👻"));
    element.classList.toggle("lit", stay);
    layer.append(element);
    shown.set(ghost, element);
    if (!stay && fade > 0) {
      timers.set(ghost, [setTimeout(() => element.classList.add("fading"), fade), setTimeout(() => drop(ghost), fade + 600)]);
    }
  }

  function pin(ghost: Capture | null): void {
    if (pinned) drop(pinned);
    pinned = ghost;
    if (ghost) reveal(ghost, true);
    place();
    render();
  }

  function render(): void {
    pill.textContent = `👻 ${ghosts.length}`;
    pill.setAttribute("aria-label", `${ghosts.length} removed elements`);
    if (panel.hidden) return;
    slider.max = String(Math.max(1, ghosts.length));
    slider.disabled = !ghosts.length;
    slider.value = String(pinned ? ghosts.indexOf(pinned) + 1 : ghosts.length);
    const rows = [...ghosts].reverse().map(ghost => {
      const row = make("button", "row");
      row.setAttribute("aria-pressed", String(ghost === pinned));
      row.append(make("b", "", ghost.label), make("span", "", describe(ghost)), make("span", "", ago(ghost.time)));
      row.onclick = () => {
        const index = ghosts.length - 1 - ghosts.indexOf(ghost);
        pin(pinned === ghost ? null : ghost);
        (list.children[index] as HTMLElement | undefined)?.focus();
        if (pinned !== ghost) return;
        const { x, y } = position(ghost);
        if (y + ghost.box.height < 0 || y > innerHeight || x + ghost.box.width < 0 || x > innerWidth) {
          scrollBy({ top: y - innerHeight / 3, left: x < 0 || x > innerWidth ? x : 0 });
        }
        console.log("👻", ghost.label, ghost.element, ghost.error);
      };
      return row;
    });
    const scroll = list.scrollTop;
    list.replaceChildren(...(rows.length ? rows : [make("div", "empty", "Nothing has vanished yet.")]));
    list.scrollTop = scroll;
  }

  slider.oninput = () => pin(ghosts[Number(slider.value) - 1] ?? null);
  clear.onclick = onClear;
  pill.onclick = () => {
    panel.hidden = !panel.hidden;
    pill.setAttribute("aria-expanded", String(!panel.hidden));
    if (panel.hidden) pin(null);
    else render();
  };

  function hover(event: PointerEvent): void {
    if (!shown.size || host.hidden) return;
    const { clientX: x, clientY: y } = event;
    const hit = event.composedPath().includes(dock) ? undefined : [...shown.keys()].reverse().find(ghost => {
      const at = position(ghost);
      return x >= at.x && y >= at.y && x <= at.x + ghost.box.width && y <= at.y + ghost.box.height;
    });
    tip.hidden = !hit;
    if (!hit) return;
    tip.replaceChildren(make("b", "", hit.label), make("span", "", `removed ${ago(hit.time)}`), make("span", "", describe(hit)));
    const size = tip.getBoundingClientRect();
    const left = Math.max(4, Math.min(x + 14, innerWidth - size.width - 4));
    const top = y + 18 + size.height > innerHeight ? Math.max(4, y - size.height - 10) : y + 18;
    tip.style.transform = `translate(${left}px, ${top}px)`;
  }

  const observer = new MutationObserver(schedule);
  observer.observe(document.documentElement, { childList: true, subtree: true });
  addEventListener("scroll", schedule, { capture: true, passive: true });
  addEventListener("resize", schedule, { passive: true });
  addEventListener("pointermove", hover, { capture: true, passive: true });
  document.documentElement.append(host);
  render();

  return {
    host,
    add(added: Capture[]) {
      if (!host.isConnected) document.documentElement.append(host);
      for (const ghost of added) reveal(ghost, false);
      place();
      render();
    },
    forget(ghost: Capture) {
      if (pinned === ghost) pinned = null;
      drop(ghost);
    },
    render,
    destroy() {
      for (const ghost of [...shown.keys()]) drop(ghost);
      cancelAnimationFrame(frame);
      observer.disconnect();
      removeEventListener("scroll", schedule, { capture: true });
      removeEventListener("resize", schedule);
      removeEventListener("pointermove", hover, { capture: true });
      host.remove();
    }
  };
}
