import { chromium, webkit } from "playwright";
import { preview } from "vite";
import { PDFDocument } from "pdf-lib";
import assert from "node:assert/strict";
import { readFile, mkdir } from "node:fs/promises";
await mkdir(".test", { recursive: true });
const doc = await PDFDocument.create();
const p = doc.addPage([612, 792]);
p.drawText("Travel request", { x: 60, y: 700 });
doc
  .getForm()
  .createTextField("City")
  .addToPage(p, { x: 60, y: 590, width: 240, height: 28 });
doc.addPage();
const file = {
  name: "Example.pdf",
  mimeType: "application/pdf",
  buffer: Buffer.from(await doc.save()),
};
const server = await preview({ preview: { host: "127.0.0.1" } });
try {
  for (const engine of process.env.WEBKIT ? [webkit] : [chromium]) {
    const browser = await engine.launch(
      engine === webkit ? {} : { channel: "chrome" },
    );
    try {
      for (const [width, height] of [
        [1440, 900],
        [390, 844],
        [375, 667],
        [667, 375],
      ]) {
        const touch = width < 1024;
        const t = await browser.newPage({
          viewport: { width, height },
          hasTouch: touch,
          isMobile: touch,
          deviceScaleFactor: touch ? 3 : 1,
        });
        t.setDefaultTimeout(6000);
        const errors = [];
        t.on("pageerror", (e) => {
          console.log(e.message);
          errors.push(e.message);
        });
        await t.addInitScript(() => {
          Object.defineProperty(navigator, "canShare", {
            value: ({ files }) => files[0].type === "application/pdf",
          });
          Object.defineProperty(navigator, "share", {
            value: async ({ files }) => {
              window.shared = [
                navigator.userActivation?.isActive,
                files[0].name,
                files[0].size,
              ];
              throw new DOMException("Cancelled", "AbortError");
            },
          });
        });
        const shot = async (name) => {
          await t.waitForTimeout(240);
          await t.screenshot({
            path: ".test/" + engine.name() + width + name + ".png",
            scale: "css",
          });
        };
        const tap = async (title) =>
          t
            .locator('[title="' + title + '"]')
            .first()
            .tap();
        await t.goto(server.resolvedUrls.local[0]);
        await t.waitForSelector(".choose");
        if (width === 375 || width === 667) await shot("home");
        const picker = t.waitForEvent("filechooser");
        await t.click(".choose");
        const input = await picker;
        assert.equal(
          await input.element().getAttribute("accept"),
          "application/pdf,.pdf",
        );
        await input.setFiles(file);
        await t.waitForSelector(".field");
        await shot("editor");
        console.log(
          engine.name(),
          width,
          await t
            .locator(".top")
            .evaluate((el) => [el.scrollWidth, el.clientWidth]),
          await t
            .locator(".surface canvas")
            .evaluate((el) => [el.width, el.height]),
        );
        if (touch) {
          assert.equal(
            await t
              .locator(".top")
              .evaluate((el) => el.scrollWidth <= el.clientWidth),
            true,
          );
          assert(
            await t
              .locator(".field")
              .evaluate(
                (el) => parseFloat(getComputedStyle(el).fontSize) >= 16,
              ),
          );
          await tap("Pages");
          await shot("pages");
          await tap("Move down");
          await t.locator('[title="Move up"]:enabled').first().tap();
          await tap("Close panel");
          await tap("Inspector");
          await tap("Close panel");
          await tap("Signature");
          await t.waitForSelector(".sign");
          const pad = await t.locator(".sign").boundingBox();
          await t.mouse.move(pad.x + 30, pad.y + 20);
          await t.mouse.down();
          await t.mouse.move(pad.x + 100, pad.y + 40, { steps: 8 });
          await t.mouse.up();
          await t.getByText("Use signature").tap();
          await t.locator(".surface").tap({ position: { x: 55, y: 48 } });
          await t.waitForSelector(".object img");
          await tap("Zoom in");
          await tap("Hand");
          await tap("Text");
          await t.locator(".surface").tap({ position: { x: 60, y: 90 } });
          await t.locator(".active textarea").fill("₱1,250");
          await t.locator(".top .primary").tap();
          await t.getByText("Prepare PDF", { exact: true }).tap();
          await t.getByText("Share / Save PDF", { exact: true }).tap();
          const shared = await t.evaluate(() => window.shared);
          assert.equal(shared[1], "Example.pdf");
          assert(shared[2] > 0);
          assert.notEqual(shared[0], false);
          assert.equal(await t.locator(".toast").count(), 0);
          if (width === 390) await shot("save");
          const event = t.waitForEvent("download");
          await t.getByText("Download PDF", { exact: true }).tap();
          const downloaded = await event;
          assert.equal(
            (
              await PDFDocument.load(await readFile(await downloaded.path()))
            ).getPageCount(),
            2,
          );
        }
        assert.deepEqual(errors, []);
        await t.close();
      }
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}
