import { haunt } from "../../src/index.js";

interface Padding {
  one: string;
  two: string;
  three: string;
}

const padding: Padding | null = null;
void padding;

haunt("#app", {
  onVanish: ({ origin, label }) => {
    (window as any).seen = { name: origin?.name, file: origin?.file.split("/").pop(), line: origin?.line, label };
  }
});

type Unused = { a: number };

function removeCard(card: Element, _unused?: Unused): void {
  card.remove();
}

const app = document.querySelector("#app")!;
app.innerHTML = "<article><h2>Notebook</h2><p>$12</p><button>Remove</button></article>";
app.querySelector("button")!.onclick = () => removeCard(app.firstElementChild!);
