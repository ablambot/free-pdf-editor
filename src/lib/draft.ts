import { sources, imagesById, source, type Page } from "../model";
import { read } from "./pdf";
type Draft = {
  name: string;
  pages: Page[];
  files: Map<string, Uint8Array>;
  images: Map<string, string>;
};
async function access(mode: "save" | "load" | "clear", data?: Draft) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open("foldpdf-v1", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("drafts");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  try {
    return await new Promise<Draft | undefined>((resolve, reject) => {
      const tx = db.transaction(
        "drafts",
        mode === "load" ? "readonly" : "readwrite",
      );
      const store = tx.objectStore("drafts");
      const req =
        mode === "load"
          ? store.get("latest")
          : mode === "clear"
            ? store.delete("latest")
            : store.put(data, "latest");
      tx.oncomplete = () => resolve(mode === "load" ? req.result : undefined);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
export async function restore() {
  const d = await access("load");
  if (!d) return;
  if (
    !confirm(
      "Recover unsaved changes to " +
        d.name +
        "? Cancel discards the local draft.",
    )
  ) {
    await access("clear");
    return;
  }
  for (const [id, bytes] of d.files)
    await read(new Blob([new Uint8Array(bytes)]), undefined, id);
  for (const [id, data] of d.images) imagesById.set(id, data);
  return d;
}
export async function persist(pages: Page[], name: string) {
  if (!pages.length || pages.some((p) => source(p)?.locked))
    return access("clear");
  const files = new Map<string, Uint8Array>(),
    images = new Map<string, string>();
  for (const p of pages) {
    if (p.src) files.set(p.src, sources.get(p.src)!.bytes);
    for (const o of p.items)
      if (o.assetId) images.set(o.assetId, imagesById.get(o.assetId)!);
  }
  return access("save", { pages, name, files, images });
}
