import { haunt } from "../src/index.js";

const board = document.querySelector<HTMLElement>("#board")!;
const goods = [["Desk lamp", "$48"], ["Notebook", "$12"], ["Headphones", "$129"], ["Coffee beans", "$18"], ["Plant pot", "$24"], ["Wool socks", "$15"]];

function removeCard(card: Element) {
  card.remove();
}

function expireOldest() {
  board.firstElementChild?.remove();
}

function emptyCart() {
  board.innerHTML = "";
}

function refill() {
  board.replaceChildren(...goods.map(([name, price]) => {
    const card = document.createElement("article");
    card.className = "card";
    const title = document.createElement("h2");
    title.textContent = name!;
    const text = document.createElement("p");
    text.textContent = price!;
    const button = document.createElement("button");
    button.textContent = "Remove";
    button.onclick = () => removeCard(card);
    card.append(title, text, button);
    return card;
  }));
}

refill();
haunt("#board");
document.querySelector<HTMLElement>("#expire")!.onclick = expireOldest;
document.querySelector<HTMLElement>("#empty")!.onclick = emptyCart;
document.querySelector<HTMLElement>("#refill")!.onclick = refill;
