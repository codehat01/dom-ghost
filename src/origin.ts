import type { Origin } from "./types.js";

const LIBRARY = /node_modules|\/\.vite\/deps\/|-extension:\/\/|react-dom|\/vue(\.runtime)?[.\w-]*\.js/;

export function parseStack(stack: string): Origin[] {
  const frames: Origin[] = [];
  for (const raw of stack.split("\n")) {
    const text = raw.trim();
    const place = /^(.*?)\(?((?:[a-z][\w+.-]*:\/\/|\/|[a-z]:[\\/])[^()]*?):(\d+):(\d+)\)?$/i.exec(text);
    if (!place) continue;
    const name = place[1]!.replace(/^at\s+/, "").replace(/@$/, "").replace(/^async\s+/, "").replace(/^(HTML\w*|SVG\w*|Object|Window|Document)\./, "").trim();
    frames.push({ name: name.replace(/[/<]+$/, "") || "anonymous", file: place[2]!, line: Number(place[3]), column: Number(place[4]) });
  }
  return frames;
}

export function findOrigin(stack: string): Origin | null {
  return parseStack(stack).find(frame => !LIBRARY.test(frame.file)) ?? null;
}

export function shortFile(file: string): string {
  return file.replace(/[?#].*$/, "").split(/[\\/]/).pop() || file;
}

export function trace(skip: Function): Error {
  const error = new Error("dom-ghost: removed here");
  const capture = (Error as unknown as { captureStackTrace?: (target: Error, skip: Function) => void }).captureStackTrace;
  if (capture) {
    const holder = Error as unknown as { stackTraceLimit?: number };
    const limit = holder.stackTraceLimit;
    if (limit !== undefined) holder.stackTraceLimit = 50;
    capture.call(Error, error, skip);
    if (limit !== undefined) holder.stackTraceLimit = limit;
  } else {
    const lines = (error.stack ?? "").split("\n");
    Object.defineProperty(error, "stack", { value: lines.slice(5).join("\n"), configurable: true });
  }
  return error;
}

interface Fiber {
  type?: unknown;
  return?: Fiber | null;
}

function typeName(type: unknown): string | null {
  if (typeof type === "function") return (type as { displayName?: string }).displayName || type.name || null;
  if (type && typeof type === "object") {
    const inner = type as { displayName?: string; type?: unknown; render?: unknown };
    return inner.displayName || typeName(inner.type ?? inner.render);
  }
  return null;
}

export function findComponent(element: Element): string | null {
  const key = Object.keys(element).find(name => name.startsWith("__reactFiber$"));
  if (key) {
    let fiber = (element as unknown as Record<string, Fiber | null | undefined>)[key]?.return;
    while (fiber) {
      const name = typeName(fiber.type);
      if (name) return name;
      fiber = fiber.return;
    }
  }
  const vue = (element as unknown as { __vueParentComponent?: { type?: { name?: string; __name?: string } } }).__vueParentComponent;
  return vue?.type?.name ?? vue?.type?.__name ?? null;
}
