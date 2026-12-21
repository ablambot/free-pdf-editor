import PDFKit from "pdfkit";
function protectedFixture(ownerOnly = false) {
  return new Promise((resolve, reject) => {
    const doc = new PDFKit({
      pdfVersion: "1.7",
      userPassword: ownerOnly ? undefined : "demo",
      ownerPassword: "sample-owner",
    });
    const chunks = [];
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("error", reject);
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.text("Static PDF test");
    doc.end();
  });
}
import { chromium } from "playwright";
import { preview } from "vite";
import { PDFDocument, PDFName, degrees, rgb } from "pdf-lib";
import { readFile, mkdir } from "node:fs/promises";
import assert from "node:assert/strict";
await mkdir(".test", { recursive: true });
const doc = await PDFDocument.create();
const p = doc.addPage([500, 650]);
// A dark table rule just outside the text must not become the mask or ink.
p.drawRectangle({ x: 36, y: 480, width: 4, height: 60, color: rgb(0, 0, 0) });
p.drawText("Hello world", { x: 40, y: 500, color: rgb(0.1, 0.3, 0.8) });
const f = doc.getForm();
f.createTextField("name").addToPage(p, {
  x: 80,
  y: 400,
  width: 150,
  height: 25,
});
f.createCheckBox("agree").addToPage(p, {
  x: 50,
  y: 330,
  width: 20,
  height: 20,
});
const radio = f.createRadioGroup("plan");
for (const [i, v] of ["A", "B"].entries())
  radio.addOptionToPage(v, p, {
    x: 200 + i * 40,
    y: 300,
    width: 20,
    height: 20,
  });
const menu = f.createDropdown("city");
menu.addOptions(["Paris", "Manila"]);
menu.addToPage(p, { x: 250, y: 400, width: 100, height: 25 });
const memo = f.createTextField("memo");
memo.enableMultiline();
memo.addToPage(p, { x: 300, y: 250, width: 150, height: 60 });
const pic = await doc.embedPng(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
);
p.drawImage(pic, { x: 50, y: 100, width: 80, height: 80 });
doc.addPage([500, 650]);
const bytes = await doc.save();
const base = process.env.TEST_BASE || "/";
const server = await preview({
  base,
  build: { outDir: process.env.TEST_DIR || "dist" },
  preview: { host: "127.0.0.1" },
});
const browser = await chromium.launch({ channel: "chrome" });
try {
  const t = await browser.newPage({ deviceScaleFactor: 2 });
  await t.addInitScript(() => {
    delete Promise.withResolvers;
    delete Promise.try;
  });
  const requests = [],
    external = [],
    errors = [];
  const origin = new URL(server.resolvedUrls.local[0]).origin;
  await t.context().route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (u.protocol.startsWith("http") && u.origin !== origin) {
      external.push(u.href);
      return route.abort();
    }
    requests.push(u.pathname);
    return route.continue();
  });
  t.on("pageerror", (e) => errors.push(e.message));
  const sample = "₱1,250.00 — Café naïve résumé “quoted”";
  t.setDefaultTimeout(12000);
  t.on("pageerror", (e) => console.log(e.message));
  t.on("console", (m) => {
    if (m.type() !== "debug") console.log(m.text().slice(0, 160));
  });
  await t.goto(server.resolvedUrls.local[0]);
  const click = (s) =>
    t
      .locator('[title="' + s + '"]')
      .first()
      .click();
  const shot = async (path) => {
    await t.evaluate(() => document.fonts.ready);
    await t.screenshot({ path: ".test/" + path + ".png" });
  };
  await t.waitForSelector(".hero");
  await shot("home");
  assert.equal(
    await t.locator('link[rel="icon"]').getAttribute("href"),
    base + "favicon.svg",
  );
  assert(!requests.some((s) => s.endsWith(".ttf")));
  const picker = t.waitForEvent("filechooser");
  await t.click(".choose");
  await (
    await picker
  ).setFiles({
    name: "test.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(bytes),
  });
  await t.waitForSelector(".field");
  await shot("edit");
  await t.fill("[title=name]", sample);
  await t.check("[title=agree]");
  await t.locator("[title=plan]").last().check();
  await t.selectOption("[title=city]", "Manila");
  await t.fill("[title=memo]", "Line one\nCafé");
  await click("Edit text");
  await t.locator(".run").first().click();
  await t.locator(".object textarea").fill("Replacement");
  const replacement = t.locator(".surface .object textarea");
  assert.equal(
    await replacement.evaluate(
      (el) =>
        el.closest(".object").previousElementSibling.style.backgroundColor,
    ),
    "rgb(255, 255, 255)",
  );
  assert(
    await replacement.evaluate(
      (el) => Number(getComputedStyle(el).color.match(/\d+/g)[2]) > 170,
    ),
  );
  await click("Edit image");
  await t.locator(".run").first().click();
  const imageBox = () => t.locator(".surface .active img").boundingBox();
  async function stretch(axis, dx, dy) {
    const b = await t.locator(".surface .stretch" + axis).boundingBox();
    const x = b.x + b.width / 2,
      y = b.y + b.height / 2;
    await t.mouse.move(x, y);
    await t.mouse.down();
    await t.mouse.move(x + dx, y + dy, { steps: 5 });
    await t.mouse.up();
  }
  const initial = await imageBox();
  await stretch("Width", 40, 0);
  const wider = await imageBox();
  assert(
    Math.abs(wider.width - initial.width - 40) < 1 &&
      wider.height === initial.height,
  );
  await stretch("Height", 0, 22);
  const taller = await imageBox();
  assert(
    Math.abs(taller.height - wider.height - 22) < 1 &&
      taller.width === wider.width,
  );
  const finalSize = await t
    .locator(".surface .active")
    .evaluate((el) => [
      parseFloat(el.style.width),
      parseFloat(el.style.height),
    ]);
  await click("Rotate selected right");
  await click("Text");
  await t.locator(".surface").click({ position: { x: 120, y: 180 } });
  await t.locator(".active textarea").fill(sample);
  async function download(flat) {
    await t.getByText("Export PDF", { exact: true }).click();
    if (flat) await t.locator(".dialog input").check();
    const event = t.waitForEvent("download");
    await t.click(".dialog .primary");
    const d = await event;
    const pdf = await PDFDocument.load(await readFile(await d.path()));
    assert.equal(pdf.getPageCount(), 2);
    assert.equal(pdf.getPage(0).getRotation().angle, 90);
    if (!flat) {
      const reopened = await browser.newPage();
      await reopened.goto(server.resolvedUrls.local[0]);
      const input = reopened.waitForEvent("filechooser");
      await reopened.click(".choose");
      await (
        await input
      ).setFiles({
        name: "edited.pdf",
        mimeType: "application/pdf",
        buffer: await readFile(await d.path()),
      });
      await reopened.waitForSelector(".field");
      const paper = await reopened
        .locator(".surface .paper canvas")
        .evaluate((c) => {
          const z = c.width / 500;
          const data = c
            .getContext("2d")
            .getImageData(45 * z, 130 * z, 90 * z, 20 * z).data;
          let white = 0,
            blue = 0;
          for (let i = 0; i < data.length; i += 4) {
            if (data[i] > 240 && data[i + 1] > 240 && data[i + 2] > 240)
              white++;
            if (data[i + 2] - data[i] > 100) blue++;
          }
          return { white: (white * 4) / data.length, blue };
        });
      assert(paper.white > 0.5 && paper.blue > 10, JSON.stringify(paper));
      await reopened.click('[title="Edit image"]');
      await reopened.waitForSelector(".run");
      const sizes = await reopened
        .locator(".run")
        .evaluateAll((nodes) =>
          nodes.map((el) => [
            parseFloat(el.style.width),
            parseFloat(el.style.height),
          ]),
        );
      assert(
        sizes.some(
          ([w, h]) =>
            Math.abs(w - finalSize[0]) < 0.1 &&
            Math.abs(h - finalSize[1]) < 0.1,
        ),
        JSON.stringify(sizes),
      );
      console.log(
        "Verified exported text colors and stretched image",
        finalSize,
      );
      await reopened.close();
    }
    const fields = pdf.getForm().getFields();
    console.log(fields.map((f) => f.getName()));
    if (flat) assert.equal(fields.length, 0);
    else {
      assert.equal(fields[0].getText(), sample);
      assert(fields[1].isChecked());
      assert.equal(pdf.getForm().getRadioGroup("p1_plan").getSelected(), "B");
      assert.deepEqual(pdf.getForm().getDropdown("p1_city").getSelected(), [
        "Manila",
      ]);
      assert.equal(
        pdf.getForm().getTextField("p1_memo").getText(),
        "Line one\nCafé",
      );
    }
  }
  assert(!requests.some((s) => s.endsWith(".ttf")));
  await download(false);
  await download(true);
  await click("Note");
  await t.locator(".surface").click({ position: { x: 220, y: 220 } });
  await t.fill(".note", "Review");
  await t.getByText("+ Add blank page").click();
  assert.equal(await t.locator(".thumb").count(), 3);
  await click("Undo");
  assert.equal(await t.locator(".thumb").count(), 2);
  await click("Redo");
  await click("Extract pages");
  for (const bad of ["0", "3-1", "2,", "4", "a"]) {
    await t.fill('[aria-label="Page ranges"]', bad);
    assert(await t.locator(".dialog .primary").isDisabled());
  }
  await t.fill('[aria-label="Page ranges"]', "1, 3");
  await t.locator(".dialog input[type=checkbox]").last().uncheck();
  const extract = t.waitForEvent("download");
  await t.click(".dialog .primary");
  const subset = await PDFDocument.load(
    await readFile(await (await extract).path()),
  );
  assert.equal(subset.getPageCount(), 2);
  assert.equal(subset.getPage(0).node.Annots().size(), 7);
  await t.locator(".thumb").first().click();
  for (let i = 0; i < 3; i++) await click("Rotate selected right");
  await click("Pen");
  const b = await t.locator(".surface").boundingBox();
  await t.mouse.move(b.x + 50, b.y + 70);
  await t.mouse.down();
  await t.mouse.move(b.x + 150, b.y + 100, { steps: 10 });
  await t.mouse.up();
  await click("Signature");
  await t.locator(".dialog").getByText("Type").click();
  await t.fill('[placeholder="Your name"]', "Alex");
  await t.getByText("Use signature").click();
  await t.locator(".surface").click({ position: { x: 200, y: 250 } });
  await t.locator(".thumb").first().hover();
  await click("Duplicate");
  assert.equal(await t.locator(".thumb").count(), 4);
  await t.fill("[title=name]", "Blair");
  const merge = t.waitForEvent("filechooser");
  await t.getByText("+ Merge PDF").click();
  await (
    await merge
  ).setFiles({
    name: "more.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(bytes),
  });
  await t.locator(".thumb").nth(5).waitFor();
  await t.getByText("Export PDF", { exact: true }).click();
  const merged = t.waitForEvent("download");
  await t.click(".dialog .primary");
  const result = await PDFDocument.load(
    await readFile(await (await merged).path()),
  );
  assert.equal(result.getPageCount(), 6);
  assert.equal(result.getForm().getTextField("p1_name").getText(), sample);
  assert.equal(result.getForm().getTextField("p2_name").getText(), "Blair");
  await click("Close document");
  async function upload(data) {
    const choose = t.waitForEvent("filechooser");
    await t.click(".choose");
    await (
      await choose
    ).setFiles({
      name: "fixture.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from(data),
    });
  }
  await upload("fake");
  await t.getByText(/Invalid or incomplete/).waitFor();
  const mixed = await PDFDocument.create();
  const sizes = [
    [612, 792],
    [595, 842],
    [1008, 612],
    [612, 792],
  ];
  for (const [i, [w, h]] of sizes.entries()) {
    const pg = mixed.addPage([w + 36, h + 36]);
    pg.setCropBox(18, 18, w, h);
    pg.setRotation(degrees(90 * i));
    pg.drawText("Page " + i, { x: 50, y: 50 });
  }
  await upload(await mixed.save());
  await t.waitForSelector(".surface canvas");
  const expected = [];
  for (let i = 0; i < 4; i++) {
    await t.locator(".thumb").nth(i).click();
    await click(i % 2 ? "Fit width" : "Fit page");
    await t.waitForSelector(".surface canvas");
    if (i === 0 || i === 2) {
      const expectedWidth = sizes[i][0];
      for (let n = 0; n < 16; n++) {
        const zoom =
          (await t.locator(".surface").boundingBox()).width / expectedWidth;
        if (i === 0 ? zoom <= 0.5 : zoom >= 3) break;
        await click(i === 0 ? "Zoom out" : "Zoom in");
      }
      await t.locator(".workspace").evaluate((el) => {
        el.scrollLeft = el.scrollWidth * 0.65 - el.clientWidth / 2;
        el.scrollTop = el.scrollHeight * 0.52 - el.clientHeight / 2;
      });
    }
    await click("Note");
    const rect = await t.locator(".surface").boundingBox();
    const [w, h] = sizes[i];
    if (i === 0) assert(rect.width / w <= 0.501);
    if (i === 2) assert(rect.width / w >= 2.99);
    const px = 0.35,
      py = 0.48;
    const [u, v] = [
      [px, py],
      [1 - py, px],
      [1 - px, 1 - py],
      [py, 1 - px],
    ][i];
    await t.mouse.click(rect.x + rect.width * u, rect.y + rect.height * v);
    await t.fill(".note", "Point " + i);
    expected.push([18 + w * px, 18 + h * (1 - py)]);
    await click("Rotate selected right");
  }
  await t.waitForTimeout(1200);
  const dialogs = [];
  t.on("dialog", (d) => {
    dialogs.push(d.message());
    return d.accept();
  });
  await t.reload();
  await t.waitForSelector(".surface .pin");
  await t.getByText("Export PDF", { exact: true }).click();
  const cropDownload = t.waitForEvent("download");
  await t.click(".dialog .primary");
  const rotated = await PDFDocument.load(
    await readFile(await (await cropDownload).path()),
  );
  for (const [i, pg] of rotated.getPages().entries()) {
    assert.equal(pg.getRotation().angle, 90 * ((i + 1) % 4));
    const r = pg.node
      .Annots()
      .lookup(0)
      .lookup(PDFName.of("Rect"))
      .asRectangle();
    assert(
      Math.abs(r.x - expected[i][0]) < 3 &&
        Math.abs(r.y + r.height - expected[i][1]) < 3,
      JSON.stringify({ i, r, expected }),
    );
  }
  console.log("Crop, rotation and recovery passed");
  await click("Close document");
  const large = await PDFDocument.create();
  for (let i = 0; i < 105; i++) large.addPage([500, 680]);
  await upload(await large.save());
  await t.getByText(/Little or no text/).waitFor();
  assert.equal(await t.locator(".thumb").count(), 105);
  await t.locator(".thumb").last().click();
  await t.waitForSelector(".surface canvas");
  assert((await t.locator(".thumb canvas").count()) < 16);
  await t.getByText("Cover/Mask").click();
  await click("Close document");
  const xfa = await PDFDocument.create();
  xfa.addPage().drawText("Static fallback", { x: 30, y: 120 });
  const stream = xfa.context.stream(
    '<xdp:xdp xmlns:xdp="http://ns.adobe.com/xdp/"/>',
  );
  xfa
    .getForm()
    .acroForm.dict.set(PDFName.of("XFA"), xfa.context.register(stream));
  await upload(await xfa.save({ updateFieldAppearances: false }));
  await t.getByText(/XFA form/).waitFor();
  await click("Text");
  await t.locator(".surface").click({ position: { x: 100, y: 100 } });
  await t.locator(".active textarea").fill("Smile 😀");
  await click("Delete selected");
  await t.getByText(/Keep at least/).waitFor();
  async function raster() {
    await t.getByText("Export PDF", { exact: true }).click();
    await t.selectOption('[aria-label="Raster resolution"]', "200");
    const download = t.waitForEvent("download");
    await t.click(".dialog .primary");
    const copy = await PDFDocument.load(
      await readFile(await (await download).path()),
    );
    assert(!copy.isEncrypted);
    assert.equal(copy.getPageCount(), 1);
    assert(!copy.catalog.has(PDFName.of("AcroForm")));
    await click("Close document");
  }
  await raster();
  assert(dialogs.some((s) => s.includes("😀")));
  {
    const encrypted = await protectedFixture();
    await upload(encrypted);
    await t.getByText("Cancel", { exact: true }).click();
    await t.waitForSelector(".shade", { state: "detached" });
    await upload(encrypted);
    for (const pw of ["wrong", "demo"]) {
      await t.fill("[type=password]", pw);
      await t.click("form .primary");
      if (pw === "wrong") await t.getByText(/Incorrect password/).waitFor();
    }
    await t.getByText(/Protected PDF\. Export/).waitFor();
    await raster();
    await upload(await protectedFixture(true));
    await t.getByText(/Protected PDF\. Export/).waitFor();
    await raster();
    console.log(
      "Password retry, cancel, owner restrictions and raster export passed",
    );
  }
  console.log("105 pages and synthetic XFA passed");
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
  const worker = requests.find((s) => s.startsWith(base + "assets/pdf.worker"));
  assert.match(worker, /pdf\.worker-[\w-]+\.mjs$/);
  const response = await t.request.get(origin + worker);
  assert.equal(response.status(), 200);
  assert.match(
    response.headers()["content-type"],
    /^(application|text)\/javascript\b/,
  );
  for (const part of ["fonts/400Regular.ttf", "assets/pdf.worker"])
    assert(
      requests.some((s) => s.startsWith(base + part)),
      part,
    );
  console.log("Passed", base);
} catch (e) {
  console.log(
    await browser.contexts()[0].pages()[0].locator("body").innerText(),
  );
  throw e;
} finally {
  await browser.close();
  await server.close();
}
