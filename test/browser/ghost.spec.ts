import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

async function open(page: Page, options: object = {}, target = "#app, #scroller") {
  await page.goto("/test/browser/plain.html");
  await page.waitForFunction(() => (window as any).ready);
  await page.evaluate(([options, target]) => { (window as any).g = (window as any).haunt(target, options); }, [options, target] as const);
}
const count = (page: Page) => page.evaluate(() => (window as any).g.ghosts.length);

test("leaves a ghost where the element was and names the code", async ({ page }) => {
  await open(page);
  const before = await page.locator("#b").boundingBox();
  await page.evaluate(() => (window as any).closeCard("b"));
  const ghost = page.locator(".ghost");
  await expect(ghost).toHaveCount(1);
  expect(await ghost.boundingBox()).toEqual(before);
  await expect(ghost).toContainText("Card B");
  expect(await ghost.locator("> div").evaluate(node => getComputedStyle(node).backgroundColor)).toBe("rgb(255, 220, 100)");
  const info = await page.evaluate(() => { const { label, method, origin } = (window as any).g.ghosts[0]; return { label, method, origin }; });
  expect(info.label).toBe('div#b.card "Card B"');
  expect(info.method).toBe("remove");
  expect(info.origin.name).toContain("closeCard");
  expect(info.origin.file).toContain("plain.html");
  await page.mouse.move(before!.x + 20, before!.y + 20);
  await expect(page.locator(".tip")).toContainText("closeCard");
});

for (const [name, code, expected] of [
  ["removeChild", "app.removeChild(b)", 1],
  ["replaceChild", "app.replaceChild(document.createElement('p'), b)", 1],
  ["replaceWith", "b.replaceWith('x')", 1],
  ["replaceChildren", "app.replaceChildren()", 3],
  ["innerHTML", "app.innerHTML = ''", 3],
  ["textContent", "app.textContent = ''", 3],
  ["innerText", "app.innerText = ''", 3],
  ["outerHTML", "b.outerHTML = '<p>new</p>'", 1],
  ["appendChild", "document.createElement('div').appendChild(b)", 1],
  ["append", "document.createDocumentFragment().append(b)", 1]
] as const) {
  test(`sees ${name}`, async ({ page }) => {
    await open(page);
    await page.evaluate(code);
    expect(await count(page)).toBe(expected);
    expect(await page.evaluate(() => (window as any).g.ghosts[0].method)).toBe(name);
  });
}

test("ignores moves, identical re-renders and elements outside", async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    const app = document.querySelector("#app")!;
    app.append(document.querySelector("#a")!);
    const b = document.querySelector("#b")!;
    b.remove();
    app.prepend(b);
    app.innerHTML = app.innerHTML;
    document.querySelector("#outside")!.remove();
  });
  expect(await count(page)).toBe(0);
});

test("a removed twin still leaves a ghost", async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    const app = document.querySelector("#app")!;
    app.innerHTML = '<div class="card">same</div><div class="card">same</div>';
  });
  await page.evaluate(() => { (window as any).g.clear(); document.querySelector("#app .card")!.remove(); });
  expect(await count(page)).toBe(1);
});

test("follows page and container scrolling", async ({ page }) => {
  await open(page);
  await page.evaluate(() => document.querySelectorAll("#scroller .card")[0]!.remove());
  const ghost = page.locator(".ghost");
  const start = (await ghost.boundingBox())!.y;
  await page.evaluate(() => { document.querySelector("#scroller")!.scrollTop = 30; });
  await expect.poll(async () => (await ghost.boundingBox())!.y).toBe(start - 30);
  await page.evaluate(() => scrollTo(0, 50));
  await expect.poll(async () => (await ghost.boundingBox())!.y).toBe(start - 80);
});

test("fades, and the panel brings it back", async ({ page }) => {
  await open(page, { fade: 100 });
  await page.evaluate(() => { (window as any).closeCard("a"); });
  await page.evaluate(() => { (window as any).closeCard("b"); });
  await expect(page.locator(".ghost")).toHaveCount(0);
  await page.locator(".pill").click();
  await expect(page.locator(".row")).toHaveCount(2);
  await page.locator(".row").first().click();
  await expect(page.locator(".ghost.lit")).toContainText("Card B");
  await page.locator("input[type=range]").first().focus();
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator(".ghost.lit")).toContainText("Card A");
  await page.getByRole("button", { name: "clear" }).click();
  await expect(page.locator(".ghost")).toHaveCount(0);
  await expect(page.locator(".empty")).toBeVisible();
});

test("does not block clicks, copy handlers or show passwords", async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    const app = document.querySelector("#app")!;
    app.innerHTML = '<div id="form" onclick="window.bad=1"><input type="password" value="secret"><script>window.bad=1<\/script><x-tag>hi</x-tag></div>';
    const under = document.createElement("button");
    under.textContent = "under";
    under.onclick = () => { (window as any).clicked = true; };
    document.querySelector("#form")!.remove();
    app.append(under);
  });
  await page.getByRole("button", { name: "under" }).click();
  expect(await page.evaluate(() => [(window as any).clicked, (window as any).bad])).toEqual([true, undefined]);
  expect(await page.locator(".ghost input").inputValue()).toBe("");
  expect(await page.locator(".ghost [onclick], .ghost script, .ghost x-tag").count()).toBe(0);
});

test("keeps to the limit and stays quick on big removals", async ({ page }) => {
  await open(page, { limit: 20 });
  const time = await page.evaluate(() => {
    const app = document.querySelector("#app")!;
    app.innerHTML = Array.from({ length: 2000 }, (_, i) => `<div class="card"><b>${i}</b></div>`).join("");
    const start = performance.now();
    for (const child of [...app.children]) app.removeChild(child);
    return performance.now() - start;
  });
  expect(await count(page)).toBe(20);
  expect(time).toBeLessThan(1000);
});

test("points at the line in the source file", async ({ page }) => {
  await page.goto("/test/browser/mapped.html");
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.locator(".ghost")).toHaveCount(1);
  const line = readFileSync("test/browser/mapped.ts", "utf8").split("\n").findIndex(text => text.includes("card.remove()")) + 1;
  await expect.poll(() => page.evaluate(() => (window as any).seen)).toEqual({ name: "removeCard", file: "mapped.ts", line, label: 'article "Notebook $12 Remove"' });
});

test("stop puts the browser back", async ({ page }) => {
  await page.goto("/test/browser/plain.html");
  await page.waitForFunction(() => (window as any).ready);
  expect(await page.evaluate(() => {
    const read = () => [Node.prototype.removeChild, Element.prototype.remove, Object.getOwnPropertyDescriptor(Element.prototype, "innerHTML")!.set];
    const before = read();
    const one = (window as any).haunt();
    const two = (window as any).haunt();
    one.stop();
    const during = read().every((value, i) => value !== before[i]);
    two.stop();
    return [during, read().every((value, i) => value === before[i]), document.querySelectorAll("[data-dom-ghost]").length];
  })).toEqual([true, true, 0]);
});

test("names the React component and ignores reordering", async ({ page }) => {
  await page.goto("/test/browser/react.html");
  await page.getByRole("button", { name: "reverse" }).click();
  expect(await page.evaluate(() => (window as any).haunting.ghosts.length)).toBe(0);
  await page.getByRole("button", { name: "close two" }).click();
  await expect(page.locator(".ghost")).toHaveCount(1);
  expect(await page.evaluate(() => (window as any).haunting.ghosts[0].component)).toBe("Item");
  await page.getByRole("button", { name: "close one" }).click();
  await expect(page.locator("#app li")).toHaveCount(1);
});
