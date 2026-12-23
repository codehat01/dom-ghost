const STYLES = `display position top right bottom left float clear z-index box-sizing width height min-width min-height max-width max-height
margin-top margin-right margin-bottom margin-left padding-top padding-right padding-bottom padding-left
border-top-width border-right-width border-bottom-width border-left-width border-top-style border-right-style border-bottom-style border-left-style
border-top-color border-right-color border-bottom-color border-left-color border-top-left-radius border-top-right-radius border-bottom-left-radius border-bottom-right-radius
border-collapse border-spacing background-color background-image background-size background-position background-repeat background-clip box-shadow opacity visibility overflow-x overflow-y transform transform-origin
color font-family font-size font-weight font-style font-variant line-height letter-spacing text-align text-decoration-line text-decoration-color text-transform text-overflow text-shadow white-space word-break overflow-wrap vertical-align direction
flex-direction flex-wrap flex-grow flex-shrink flex-basis justify-content align-items align-content align-self order row-gap column-gap
grid-template-columns grid-template-rows grid-column-start grid-column-end grid-row-start grid-row-end grid-auto-flow
list-style-type list-style-position object-fit object-position appearance fill stroke stroke-width stroke-linecap stroke-linejoin`.split(/\s+/);

const PLAIN = new Set(["iframe", "object", "embed", "audio", "video", "canvas", "portal", "frame"]);
const SKIP = new Set(["script", "style", "link", "template", "noscript", "meta", "base"]);
const SVG = "http://www.w3.org/2000/svg";

function copyStyle(from: Element, to: Element): void {
  const computed = getComputedStyle(from);
  const style = (to as HTMLElement).style;
  for (const name of STYLES) style.setProperty(name, computed.getPropertyValue(name));
  style.setProperty("animation", "none");
  style.setProperty("transition", "none");
}

function copyOne(from: Element): Element {
  const tag = from.localName;
  if (from.namespaceURI === SVG) {
    const copy = document.createElementNS(SVG, tag);
    for (const { name, value } of from.attributes) {
      if (!/^on/i.test(name) && !/^(xlink:)?href$/i.test(name)) copy.setAttribute(name, value);
    }
    return copy;
  }
  if (PLAIN.has(tag) || tag.includes("-")) return document.createElement("div");
  const copy = document.createElement(tag);
  if (from instanceof HTMLImageElement) {
    (copy as HTMLImageElement).src = from.currentSrc || from.src;
  } else if (from instanceof HTMLInputElement) {
    const input = copy as HTMLInputElement;
    if (from.type !== "file" && from.type !== "image") {
      input.type = from.type;
      input.value = from.type === "password" ? "" : from.value;
    }
    input.checked = from.checked;
    input.placeholder = from.placeholder;
  } else if (from instanceof HTMLTableCellElement) {
    (copy as HTMLTableCellElement).colSpan = from.colSpan;
    (copy as HTMLTableCellElement).rowSpan = from.rowSpan;
  }
  return copy;
}

function copyTree(from: Element): Element {
  const copy = copyOne(from);
  copyStyle(from, copy);
  if (from instanceof HTMLTextAreaElement) {
    (copy as HTMLTextAreaElement).value = from.value;
    return copy;
  }
  for (const child of from.childNodes) {
    if (child.nodeType === 3) copy.append(child.nodeValue ?? "");
    else if (child.nodeType === 1 && !SKIP.has((child as Element).localName)) copy.append(copyTree(child as Element));
  }
  if (from instanceof HTMLSelectElement) (copy as HTMLSelectElement).selectedIndex = from.selectedIndex;
  return copy;
}

export function takePicture(element: Element, width: number, height: number): Element {
  const picture = copyTree(element);
  const style = (picture as HTMLElement).style;
  const display = style.getPropertyValue("display");
  if (/^(inline|table-|contents)/.test(display)) {
    style.setProperty("display", display === "inline-flex" ? "flex" : display === "inline-grid" ? "grid" : "block");
  }
  const fixed: Record<string, string> = {
    position: "relative", top: "auto", right: "auto", bottom: "auto", left: "auto", float: "none", transform: "none", opacity: "1",
    "margin-top": "0", "margin-right": "0", "margin-bottom": "0", "margin-left": "0",
    "box-sizing": "border-box", width: `${width}px`, height: `${height}px`, "max-width": "none", "max-height": "none", "min-width": "0", "min-height": "0"
  };
  for (const name in fixed) style.setProperty(name, fixed[name]!);
  return picture;
}
