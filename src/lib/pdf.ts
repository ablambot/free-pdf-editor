import "./promiseCompat.js";
import {
  getDocument,
  GlobalWorkerOptions,
  Util,
  OPS,
  AnnotationMode,
} from "pdfjs-dist/legacy/build/pdf.mjs";
// Both threads need the compatibility build on older Safari.
import worker from "./pdf.worker.js?worker&url";
import {
  PDFDocument,
  PDFName,
  PDFDict,
  PDFRef,
  PDFHexString,
  degrees,
  rgb,
  PDFTextField,
  PDFCheckBox,
  PDFRadioGroup,
  PDFDropdown,
  PDFOptionList,
} from "pdf-lib";
import { uid, type Page, type Item, type Box, type Source } from "../model";
import { source, sources, asset } from "../model";
import { coordinates, safeScale } from "./coordinates";
import { unicode, supported, missing } from "./fonts";
GlobalWorkerOptions.workerSrc = worker;
export async function read(
  file: Blob,
  password?: (retry: boolean, reply: (s: string | null) => void) => void,
  src: string = uid(),
) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const decoder = new TextDecoder();
  if (
    !decoder.decode(bytes.slice(0, 1024)).includes("%PDF-") ||
    !decoder.decode(bytes.slice(-8192)).includes("%%EOF")
  )
    throw Error("Invalid or incomplete PDF. Choose another file.");
  const assets = new URL(import.meta.env.BASE_URL + "pdfjs/", location.href)
    .href;
  const task = getDocument({
    data: bytes.slice(),
    wasmUrl: assets + "wasm/",
    standardFontDataUrl: assets + "standard_fonts/",
    cMapUrl: assets + "cmaps/",
    cMapPacked: true,
    iccUrl: assets + "iccs/",
  });
  let locked = false;
  task.onPassword = (send: (s: string | Error) => void, reason: number) => {
    locked = true;
    if (!password) return send(new Error("Password required"));
    password(reason === 2, (value) =>
      send(value === null ? new Error("Cancelled") : value),
    );
  };
  const pdf = await task.promise.catch(() => {
    void task.destroy();
    throw Error(
      locked
        ? "Opening protected PDF cancelled."
        : "Could not open this PDF. Check for corruption or choose a different file.",
    );
  });
  const meta = await pdf.getMetadata();
  const info = meta.info as {
    IsXFAPresent?: boolean;
    EncryptFilterName?: string;
  };
  const xfa = !!(info.IsXFAPresent || pdf.isPureXfa);
  locked =
    locked || !!info.EncryptFilterName || (await pdf.getPermissions()) !== null;
  sources.set(src, { pdf, bytes, locked, xfa, dispose: () => task.destroy() });
  const pages: Page[] = [];
  for (let index = 0; index < pdf.numPages; index++) {
    const p = await pdf.getPage(index + 1),
      v = p.getViewport({ scale: 1, rotation: 0 });
    pages.push({
      id: uid(),
      src,
      index,
      crop: {
        x: p.view[0],
        y: p.view[1],
        w: p.view[2] - p.view[0],
        h: p.view[3] - p.view[1],
      },
      w: v.width,
      h: v.height,
      r: p.rotate,
      items: [],
      values: {},
    });
  }
  return pages;
}
export async function render(
  p: Page,
  c: HTMLCanvasElement,
  scale: number,
  signal?: AbortSignal,
) {
  const page = await source(p)!.pdf.getPage(p.index + 1);
  signal?.throwIfAborted();
  const viewport = page.getViewport({
    scale: safeScale(p.w, p.h, scale),
    rotation: 0,
  });
  c.width = Math.ceil(viewport.width);
  c.height = Math.ceil(viewport.height);
  const task = page.render({
    canvas: c,
    viewport,
    annotationMode:
      source(p)!.locked || source(p)!.xfa
        ? AnnotationMode.ENABLE
        : AnnotationMode.ENABLE_FORMS,
  });
  const cancel = () => task.cancel();
  signal?.addEventListener("abort", cancel);
  try {
    await task.promise;
  } finally {
    signal?.removeEventListener("abort", cancel);
  }
  return page;
}
export type Field = Box & {
  name: string;
  type: string;
  value: string;
  option: string;
  options: { displayValue: string; exportValue: string }[];
  readonly: boolean;
};
export type Run = Box & Partial<Item>;
export async function inspect(p: Page, c: HTMLCanvasElement) {
  const page = await source(p)!.pdf.getPage(p.index + 1),
    v = page.getViewport({ scale: 1, rotation: 0 });
  const fields: Field[] = [],
    runs: Run[] = [];
  for (const a of await page.getAnnotations()) {
    if (
      source(p)!.locked ||
      source(p)!.xfa ||
      !a.fieldName ||
      !(a.checkBox || a.radioButton || ["Tx", "Ch"].includes(a.fieldType))
    )
      continue;
    fields.push({
      ...coordinates(p).field(a.rect),
      name: a.fieldName,
      type: a.checkBox
        ? "check"
        : a.radioButton
          ? "radio"
          : a.fieldType === "Ch"
            ? "choice"
            : a.multiLine
              ? "multi"
              : "text",
      value: [a.fieldValue ?? ""].flat()[0] ?? "",
      option: a.buttonValue || a.exportValue || "Yes",
      options: a.options ?? [],
      readonly: a.readOnly,
    });
  }
  // Some older WebKit streams lack async iteration. Keep forms and images usable.
  const content = await page.getTextContent().catch(() => null);
  if (content)
    for (const t of content.items) {
      if (!("str" in t) || !t.str.trim()) continue;
      const m = Util.transform(v.transform, t.transform),
        size = Math.hypot(m[2], m[3]),
        style = content.styles[t.fontName];
      const f = page.commonObjs.has(t.fontName)
        ? page.commonObjs.get(t.fontName)
        : null;
      runs.push({
        kind: "Text",
        text: t.str,
        size,
        x: m[4],
        y: m[5] - size * (style.ascent || 0.85),
        w: t.width * page.userUnit,
        h: size * 1.18,
        font: style.fontFamily.includes("sans")
          ? "Arial"
          : style.fontFamily.includes("mono")
            ? "Courier New"
            : "Times New Roman",
        bold: !!f?.bold,
        italic: !!f?.italic,
      });
    }
  const ops = await page.getOperatorList(),
    stack: number[][] = [];
  let m = v.transform;
  ops.fnArray.forEach((op, i) => {
    const a = ops.argsArray[i];
    if (op === OPS.save) stack.push(m);
    if (op === OPS.restore) m = stack.pop() || v.transform;
    if (op === OPS.transform) m = Util.transform(m, a);
    if (op === OPS.paintImageXObject || op === OPS.paintInlineImageXObject) {
      const [A, B, C, D, x, y] = m;
      runs.push({
        kind: "Image",
        x: x + Math.min(0, A) + Math.min(0, C),
        y: y + Math.min(0, B) + Math.min(0, D),
        w: Math.abs(A) + Math.abs(C),
        h: Math.abs(B) + Math.abs(D),
      });
    }
  });
  return { fields, runs };
}
// Estimate paper and ink inside a run. Outside pixels can belong to table lines.
function textColors(data: Uint8ClampedArray, width: number, height: number) {
  const counts = new Map<number, number>();
  const inset = width > 10 ? 2 : 0;
  const stride = Math.max(1, Math.ceil(Math.sqrt((width * height) / 60000)));
  let background = 0xffffff,
    most = 0;
  for (let y = 0; y < height; y += stride) {
    for (let x = inset; x < width - inset; x += stride) {
      const i = 4 * (width * y + x);
      if (data[i + 3] < 240) continue;
      const rgb = data[i] * 65536 + data[i + 1] * 256 + data[i + 2];
      const count = (counts.get(rgb) ?? 0) + 1;
      counts.set(rgb, count);
      if (count > most) {
        most = count;
        background = rgb;
      }
    }
  }
  let ink = background > 0x808080 ? 0 : 0xffffff,
    best = 0;
  for (const [value, count] of counts) {
    const distance =
      Math.abs((value >> 16) - (background >> 16)) +
      Math.abs(((value >> 8) & 255) - ((background >> 8) & 255)) +
      Math.abs((value & 255) - (background & 255));
    // Prefer solid strokes over isolated noise and antialiased edges.
    const score =
      distance * Math.min(1, count / Math.max(1, Math.min(8, most * 0.01)));
    if (score > best) {
      ink = value;
      best = score;
    }
  }
  const hex = (value: number) => "#" + value.toString(16).padStart(6, "0");
  return { background: hex(background), color: hex(ink), image: "" };
}
export function sample(c: HTMLCanvasElement, p: Page, b: Run) {
  const s = c.width / p.w,
    d = document.createElement("canvas");
  d.width = Math.max(1, Math.min(c.width, b.w * s));
  d.height = Math.max(1, Math.min(c.height, b.h * s));
  const ctx = d.getContext("2d")!;
  ctx.drawImage(c, -b.x * s, -b.y * s);
  if (b.kind === "Text") {
    const result = textColors(
      ctx.getImageData(0, 0, d.width, d.height).data,
      d.width,
      d.height,
    );
    d.width = d.height = 0;
    return result;
  }
  const outside = c
    .getContext("2d")!
    .getImageData(Math.round(b.x * s) - 2, Math.round(b.y * s) - 2, 1, 1).data;
  const background = outside[3]
    ? "#" +
      Array.from(outside.slice(0, 3))
        .map((n) => n.toString(16).padStart(2, "0"))
        .join("")
    : "#ffffff";
  const image = "kind" in b && b.kind === "Image" ? d.toDataURL() : "";
  d.width = d.height = 0;
  return { background, color: "#222439", image };
}
export function paint(ctx: CanvasRenderingContext2D, o: Item) {
  const { w, h, kind: k } = o;
  ctx.fillStyle = ctx.strokeStyle = o.color;
  ctx.lineWidth = o.line;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (k === "Highlight" || k === "Cover") ctx.fillRect(0, 0, w, h);
  else if (k === "Rectangle") ctx.strokeRect(0, 0, w, h);
  else if (k === "Ellipse")
    ctx.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
  else if (k === "Check") {
    ctx.moveTo(0, h * 0.5);
    ctx.lineTo(w * 0.38, h);
    ctx.lineTo(w, 0);
  } else if (k === "Underline" || k === "Strike") {
    const y = k === "Strike" ? h / 2 : h;
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
  } else if (o.points) {
    const pts = o.points.map(([x, y]) => [x * w, y * h]);
    pts.forEach(([x, y]) => ctx.lineTo(x, y));
    if (k === "Arrow") {
      const [x, y] = pts.at(-1)!,
        a = Math.atan2(y - pts[0][1], x - pts[0][0]);
      for (const sign of [-1, 1]) {
        ctx.moveTo(x, y);
        ctx.lineTo(
          x - 12 * Math.cos(a + sign * 0.5),
          y - 12 * Math.sin(a + sign * 0.5),
        );
      }
    }
  }
  ctx.stroke();
}
const color = (hex: string) =>
  rgb(
    ...([1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [
      number,
      number,
      number,
    ]),
  );
type Report = Set<string>;
async function fill(
  doc: PDFDocument,
  values: Page["values"],
  flat: boolean,
  skipped: Report,
) {
  const form = doc.getForm(),
    fields = form.getFields();
  if (!fields.length) return;
  const font = await unicode(doc, !flat);
  for (const f of fields) {
    let name: string;
    try {
      name = f.getName();
    } catch {
      skipped.add("Unnamed form field");
      continue;
    }
    const val = values[name];
    const text =
      f instanceof PDFTextField && val !== undefined
        ? supported(font, val, skipped)
        : val;
    try {
      if (text !== undefined) {
        if (f instanceof PDFTextField) f.setText(text);
        else if (f instanceof PDFCheckBox)
          text === "Off" ? f.uncheck() : f.check();
        else if (f instanceof PDFRadioGroup) {
          const i = f.acroField
            .getOnValues()
            .findIndex((v) => v.decodeText() === text);
          f.select(i < 0 ? text : f.getOptions()[i]);
        } else if (f instanceof PDFDropdown || f instanceof PDFOptionList)
          f.select(text);
      }
      if (
        f instanceof PDFTextField ||
        f instanceof PDFDropdown ||
        f instanceof PDFOptionList
      )
        f.updateAppearances(font);
      else if (f instanceof PDFCheckBox || f instanceof PDFRadioGroup)
        f.updateAppearances();
    } catch {
      skipped.add("Skipped field " + name);
      form.markFieldAsClean(f.ref);
    }
  }
  try {
    form.updateFieldAppearances(font);
  } catch {
    skipped.add("some field appearances");
  }
  if (flat) form.flatten({ updateFieldAppearances: false });
  else {
    const dr = doc.context.obj({ Font: { FoldSans: font.ref } });
    form.acroForm.dict.set(PDFName.of("DR"), dr);
  }
}
export async function output(
  pages: Page[],
  flat: boolean,
  dpi: number,
  skipped: Report,
) {
  const answers: Page["values"] = Object.create(null);
  const doc = await PDFDocument.create(),
    sources = new Map<Source, PDFDocument[]>();
  const counts = new Map<Source, Map<number, number>>();
  const roots = new Set<string>();
  for (const [idx, p] of pages.entries()) {
    const src = source(p);
    if (p.src && !src)
      throw Error("Source file unavailable. Reopen the document.");
    let page;
    if (src && !src.locked && !src.xfa) {
      if (!sources.has(src)) {
        sources.set(src, []);
        counts.set(src, new Map());
      }
      const seen = counts.get(src)!,
        copy = seen.get(p.index) ?? 0;
      seen.set(p.index, copy + 1);
      const docs = sources.get(src)!;
      if (!docs[copy]) {
        const input = await PDFDocument.load(src.bytes);
        const occurrences = new Map<number, number>();
        const siblings = pages.filter((q) => {
          if (source(q) !== src) return false;
          const n = occurrences.get(q.index) ?? 0;
          occurrences.set(q.index, n + 1);
          return n === copy;
        });
        if (flat)
          await fill(
            input,
            Object.assign(
              Object.create(null),
              ...siblings.map((q) => q.values),
            ),
            flat,
            skipped,
          );
        // A widget's back-reference can pull unrelated source pages into an extract.
        for (const sourcePage of input.getPages()) {
          const annotations = sourcePage.node.Annots();
          if (annotations)
            for (let i = annotations.size() - 1; i >= 0; i--) {
              const annotation = annotations.lookup(i);
              if (annotation instanceof PDFDict)
                annotation.delete(PDFName.of("P"));
              else annotations.remove(i);
            }
        }
        docs[copy] = input;
      }
      [page] = await doc.copyPages(docs[copy], [p.index]);
      doc.addPage(page);
      for (const [name, val] of Object.entries(p.values))
        answers[(pages.length > 1 ? "p" + (idx + 1) + "_" : "") + name] = val;
      const ann = page.node.Annots();
      if (!flat && ann)
        for (let j = 0; j < ann.size(); j++) {
          let ref = ann.get(j),
            field = ann.lookup(j, PDFDict);
          if (field.get(PDFName.of("Subtype"))?.toString() !== "/Widget")
            continue;
          field.set(PDFName.of("P"), page.ref);
          const parents = new Set<PDFDict>();
          while (field.has(PDFName.of("Parent"))) {
            if (parents.has(field))
              throw Error(
                "Invalid form hierarchy. Open a flattened copy instead.",
              );
            parents.add(field);
            ref = field.get(PDFName.of("Parent"))!;
            field = doc.context.lookup(ref, PDFDict);
          }
          if (ref instanceof PDFRef && !roots.has(ref.toString())) {
            roots.add(ref.toString());
            const key = PDFName.of("T"),
              name = field.lookup(key) as PDFHexString;
            if (name)
              field.set(
                key,
                PDFHexString.fromText(
                  (pages.length > 1 ? "p" + (idx + 1) + "_" : "") +
                    name.decodeText(),
                ),
              );
            doc.getForm().acroForm.addField(ref);
          }
        }
    } else {
      page = doc.addPage([p.w, p.h]);
      if (src) {
        const c = document.createElement("canvas");
        if (!dpi)
          throw Error("Choose a resolution to export protected or XFA pages.");
        try {
          await render(p, c, dpi / 72);
          const pixels = c
            .getContext("2d")!
            .getImageData(0, 0, c.width, c.height).data;
          if (!pixels.some((n, i) => i % 4 !== 3 && n < 250))
            throw Error(
              "Rendered page " +
                (idx + 1) +
                " appears blank. Export stopped. Open the source in a compatible viewer and print to PDF first.",
            );
          page.drawImage(await doc.embedPng(c.toDataURL()), {
            x: 0,
            y: 0,
            width: p.w,
            height: p.h,
          });
        } finally {
          c.width = c.height = 0;
        }
      }
    }
    page.setRotation(degrees(p.r));
    const { s, X, Y } = coordinates(p, !!src && !src.locked && !src.xfa);
    for (const o of p.items) {
      try {
        const { x, y, w, h, kind: k, mask } = o;
        if (mask)
          page.drawRectangle({
            x: X(mask.x),
            y: Y(mask.y + mask.h),
            width: mask.w * s,
            height: mask.h * s,
            color: color(mask.color),
          });
        if (k === "Mask") continue;
        if (k === "Note" && !flat && !src?.xfa && !src?.locked) {
          page.node.addAnnot(
            doc.context.register(
              doc.context.obj({
                Type: "Annot",
                Subtype: "Text",
                Rect: [X(x), Y(y + h), X(x + w), Y(y)],
                Contents: PDFHexString.fromText(o.text),
                Name: "Comment",
                C: [1, 0.76, 0.1],
              }),
            ),
          );
          continue;
        }
        const text = k === "Text" || k === "Note";
        if (text) {
          let font = await unicode(doc, false, o);
          if (o.font !== "Arial" && missing(font, o.text).length)
            font = await unicode(doc, false, { ...o, font: "Arial" });
          const size = k === "Note" ? 11 : o.size,
            lines = supported(font, o.text, skipped).split("\n");
          if (k === "Note" || o.bg || o.border)
            page.drawRectangle({
              x: X(x),
              y: Y(y + (k === "Note" ? lines.length * 14 + 5 : h)),
              width:
                (k === "Note"
                  ? Math.max(
                      30,
                      ...lines.map((l) => font.widthOfTextAtSize(l, size) + 6),
                    )
                  : w) * s,
              height: (k === "Note" ? lines.length * 14 + 5 : h) * s,
              color:
                k === "Note"
                  ? rgb(1, 0.91, 0.48)
                  : o.bg
                    ? color(o.bg)
                    : undefined,
              borderWidth: o.border ? 1 : 0,
              borderColor: color(o.color),
              opacity: o.opacity,
            });
          lines.forEach((l, i) => {
            const dx =
              (w - font.widthOfTextAtSize(l, size)) *
              (o.align === "left" ? 0 : o.align === "right" ? 1 : 0.5);
            page.drawText(l, {
              x: X(x + dx),
              y: Y(y + size * (0.93 + i * 1.2)),
              font,
              size: size * s,
              color: color(o.color),
              opacity: o.opacity,
            });
          });
          continue;
        }
        let data = k === "Image" ? asset(o) : "",
          pad = 0;
        if (o.signature && k === "Image") {
          const img = new Image();
          img.src = data;
          await img.decode();
          const c = document.createElement("canvas"),
            z = safeScale(w, h, 3);
          c.width = Math.ceil(w * z);
          c.height = Math.ceil(h * z);
          c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
          data = c.toDataURL();
          c.width = c.height = 0;
        }
        if (k !== "Image") {
          pad = o.line;
          const c = document.createElement("canvas"),
            scale = safeScale(w + 2 * pad, h + 2 * pad, 3);
          c.width = (w + 2 * pad) * scale;
          c.height = (h + 2 * pad) * scale;
          const ctx = c.getContext("2d")!;
          ctx.scale(scale, scale);
          ctx.translate(pad, pad);
          paint(ctx, o);
          data = c.toDataURL();
          c.width = c.height = 0;
        }
        const img = await doc.embedPng(data),
          a = (o.angle * Math.PI) / 180,
          W = w + 2 * pad,
          H = h + 2 * pad;
        page.drawImage(img, {
          x: X(x + w / 2 - (W / 2) * Math.cos(a) - (H / 2) * Math.sin(a)),
          y: Y(y + h / 2 - (W / 2) * Math.sin(a) + (H / 2) * Math.cos(a)),
          width: W * s,
          height: H * s,
          rotate: degrees(-o.angle),
          opacity: o.opacity,
        });
      } catch (e) {
        throw Error(
          "Page " +
            (idx + 1) +
            " · " +
            o.kind +
            ": " +
            (e instanceof Error
              ? e.message
              : "Could not export object. Remove it or try again."),
        );
      }
    }
  }
  if (roots.size && !flat) await fill(doc, answers, false, skipped);
  return doc.save({ updateFieldAppearances: false });
}
