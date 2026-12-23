import type { Origin } from "./types.js";

interface SourceMap {
  sources: (string | null)[];
  sourceRoot?: string;
  mappings: string;
}

type Segment = [column: number, source: number, line: number, sourceColumn: number];
interface Table {
  sources: string[];
  lines: Segment[][];
}

const DIGITS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const MAX_FILES = 100;
const tables = new Map<string, Promise<Table | null>>();

function decodeNumbers(text: string): number[] {
  const numbers: number[] = [];
  let value = 0;
  let shift = 0;
  for (const letter of text) {
    const digit = DIGITS.indexOf(letter);
    value += (digit & 31) * 2 ** shift;
    if (digit & 32) {
      shift += 5;
    } else {
      numbers.push(value % 2 ? -Math.floor(value / 2) : value / 2);
      value = 0;
      shift = 0;
    }
  }
  return numbers;
}

export function decodeMappings(mappings: string): Segment[][] {
  let source = 0;
  let line = 0;
  let sourceColumn = 0;
  return mappings.split(";").map(row => {
    let column = 0;
    const segments: Segment[] = [];
    for (const part of row ? row.split(",") : []) {
      const [a = 0, b, c = 0, d = 0] = decodeNumbers(part);
      column += a;
      if (b === undefined) continue;
      source += b;
      line += c;
      sourceColumn += d;
      segments.push([column, source, line, sourceColumn]);
    }
    return segments;
  });
}

async function load(file: string): Promise<Table | null> {
  if (new URL(file).origin !== location.origin) return null;
  const response = await fetch(file, { cache: "force-cache" });
  if (!response.ok) return null;
  const code = await response.text();
  const link = [...code.matchAll(/^\/\/[#@] sourceMappingURL=(\S+)\s*$/gm)].pop()?.[1];
  if (!link) return null;
  const inline = /^data:[^,]*;base64,(.*)$/.exec(link);
  let map: SourceMap;
  if (inline) {
    map = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(inline[1]!), letter => letter.charCodeAt(0))));
  } else {
    const url = new URL(link, file);
    if (url.origin !== location.origin) return null;
    map = await (await fetch(url)).json();
  }
  if (typeof map.mappings !== "string") return null;
  const root = map.sourceRoot ? `${map.sourceRoot.replace(/\/$/, "")}/` : "";
  return { sources: map.sources.map(name => root + (name ?? "")), lines: decodeMappings(map.mappings) };
}

export async function toSource(origin: Origin): Promise<Origin> {
  try {
    if (!/^https?:/.test(origin.file)) return origin;
    let table = tables.get(origin.file);
    if (!table) {
      if (tables.size >= MAX_FILES) tables.clear();
      table = load(origin.file).catch(() => null);
      tables.set(origin.file, table);
    }
    const found = await table;
    const hit = found?.lines[origin.line - 1]?.filter(segment => segment[0] <= origin.column - 1).pop();
    const source = hit && found?.sources[hit[1]];
    if (!hit || !source) return origin;
    let file = source;
    try {
      file = new URL(source, origin.file).href;
    } catch {}
    return { name: origin.name, file, line: hit[2] + 1, column: hit[3] + 1 };
  } catch {
    return origin;
  }
}
