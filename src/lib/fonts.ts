import type { PDFDocument, PDFFont } from "pdf-lib";
import type { Item } from "../model";
const bytes = new Map<string, Promise<ArrayBuffer>>();
const cache = new WeakMap<PDFDocument, Map<string, PDFFont>>();
export async function unicode(doc: PDFDocument, editable: boolean, o?: Item) {
  const family =
    o?.font === "Courier New"
      ? "Cousine"
      : o?.font === "Times New Roman"
        ? "NotoSerif"
        : "";
  const variant =
    family +
    (o?.bold ? "700Bold" : "400Regular") +
    (o?.italic ? "_Italic" : "");
  const key = variant + editable;
  if (!cache.has(doc)) cache.set(doc, new Map());
  const fonts = cache.get(doc)!;
  if (!fonts.has(key)) {
    doc.registerFontkit((await import("@pdf-lib/fontkit")).default);
    if (!bytes.has(variant))
      bytes.set(
        variant,
        fetch(import.meta.env.BASE_URL + "fonts/" + variant + ".ttf")
          .then((r) => {
            if (!r.ok)
              throw Error(
                "Local font unavailable. Reload the editor and retry.",
              );
            return r.arrayBuffer();
          })
          .catch((e) => {
            bytes.delete(variant);
            throw e;
          }),
      );
    fonts.set(
      key,
      await doc.embedFont(await bytes.get(variant)!, {
        subset: !editable,
        customName: editable ? "FoldSans" : undefined,
        features: { liga: false, clig: false },
      }),
    );
  }
  return fonts.get(key)!;
}
const sets = new WeakMap<PDFFont, Set<number>>();
export function missing(font: PDFFont, s: string) {
  if (!sets.has(font)) sets.set(font, new Set(font.getCharacterSet()));
  return [...new Set(s)].filter(
    (c) => !/[\r\n]/.test(c) && !sets.get(font)!.has(c.codePointAt(0)!),
  );
}
export function supported(font: PDFFont, value: string, report: Set<string>) {
  const bad = missing(font, value);
  if (!bad.length) return value;
  if (
    !confirm(
      "Unsupported characters: " +
        bad.join(" ") +
        "\nRemove these characters in the downloaded copy? Cancel to return to editing.",
    )
  )
    throw new Error(
      "Export cancelled. Replace unsupported characters and try again.",
    );
  report.add("Removed unsupported characters " + bad.join(" "));
  return [...value].filter((c) => !bad.includes(c)).join("");
}
