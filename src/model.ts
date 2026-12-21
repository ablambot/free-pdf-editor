import { useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
export const uid = () => crypto.randomUUID();
export type Source = {
  pdf: PDFDocumentProxy;
  bytes: Uint8Array;
  locked: boolean;
  xfa: boolean;
  dispose: () => void;
};
export type Box = { x: number; y: number; w: number; h: number };
export type Item = Box & {
  id: string;
  kind: string;
  color: string;
  size: number;
  line: number;
  opacity: number;
  text: string;
  assetId?: string;
  signature?: boolean;
  font: string;
  bold?: boolean;
  italic?: boolean;
  align: "left" | "center" | "right";
  bg?: string;
  border?: boolean;
  angle: number;
  points?: number[][];
  mask?: Box & { color: string };
  lock?: boolean;
};
export type Page = {
  id: string;
  src?: string;
  crop?: Box;
  index: number;
  w: number;
  h: number;
  r: number;
  items: Item[];
  values: Record<string, string>;
};
export const sources = new Map<string, Source>(),
  imagesById = new Map<string, string>();
export function storeImage(data: string) {
  const id = uid();
  imagesById.set(id, data);
  return id;
}
export function asset(o: Item) {
  const data = imagesById.get(o.assetId!);
  if (!data) throw Error("Image unavailable. Replace it before exporting.");
  return data;
}
export function source(p: Page) {
  return sources.get(p.src!);
}
export function duplicate(p: Page) {
  const q = structuredClone(p);
  q.id = uid();
  for (const i of q.items) i.id = uid();
  return q;
}
export function useHistory() {
  const last = useRef({ key: "", time: 0 });
  function boundary() {
    last.current.key = "";
  }
  const [state, set] = useState<{
    past: Page[][];
    pages: Page[];
    future: Page[][];
  }>({ past: [], pages: [], future: [] });
  function commit(pages: Page[], reset = false, key = "") {
    const now = Date.now(),
      merge = key && last.current.key === key && now - last.current.time < 700;
    last.current = { key, time: now };
    set((s) => ({
      pages,
      past: reset ? [] : merge ? s.past : [...s.past.slice(-79), s.pages],
      future: [],
    }));
  }
  function step(back: boolean) {
    boundary();
    set((s) => {
      const from = back ? s.past : s.future,
        to = back ? s.future : s.past;
      if (!from.length) return s;
      const a = from.slice(0, -1),
        b = [...to, s.pages];
      return { pages: from.at(-1)!, past: back ? a : b, future: back ? b : a };
    });
  }
  return { ...state, commit, step, boundary };
}
