import { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Hand,
  ArrowUp,
  ArrowDown,
  MousePointer2,
  TextCursor,
  ImageUpscale,
  Type,
  ImagePlus,
  Signature,
  Highlighter,
  Underline,
  Strikethrough,
  Pen,
  Square,
  Circle,
  MoveUpRight,
  Minus,
  Check,
  MessageSquare,
  Eraser,
  ListChecks,
  Undo2,
  Redo2,
  Plus,
  PanelLeft,
  PanelRight,
  Download,
  RotateCw,
  RotateCcw,
  Copy,
  Trash2,
  Scissors,
  X,
  Scaling,
  MoveHorizontal,
} from "lucide-react";
import { capture, mobile, useMobileLayout } from "./mobile";
import { SaveFile, downloadFile, type Prepared } from "./SaveFile";
import { Home, Brand, Credit } from "./Home";
import { Paper, Surface, picture, position, Art } from "./Canvas";
import { Settings, SignaturePad, pick, images } from "./Controls";
import { type Page, type Item, uid, useHistory } from "./model";
import { read, output } from "./lib/pdf";
import "@fontsource-variable/inter";
import "@fontsource/dancing-script/latin-400.css";
import {
  asset,
  source,
  sources,
  imagesById,
  storeImage,
  duplicate,
} from "./model";
import { restore, persist } from "./lib/draft";
import "./style.css";
const tools: Record<string, typeof Type> = {
  Select: MousePointer2,
  "Edit text": TextCursor,
  "Edit image": ImageUpscale,
  Text: Type,
  Image: ImagePlus,
  Signature,
  Highlight: Highlighter,
  Underline,
  Strike: Strikethrough,
  Pen,
  Rectangle: Square,
  Ellipse: Circle,
  Line: Minus,
  Arrow: MoveUpRight,
  Check,
  Note: MessageSquare,
  Eraser,
  Forms: ListChecks,
};
function defaults(kind: string): Item {
  return {
    id: "",
    kind,
    x: 0,
    y: 0,
    w: 1,
    h: 1,
    color:
      kind === "Cover"
        ? "#ffffff"
        : kind === "Highlight"
          ? "#ffc928"
          : "#222439",
    size: 18,
    line: 2,
    opacity: kind === "Highlight" ? 0.45 : 1,
    text: "",
    font: "Arial",
    align: "left",
    angle: 0,
  };
}
function range(input: string, pages: Page[]) {
  const ids = new Set<number>();
  for (const part of input.split(",")) {
    if (!/^\s*\d+\s*(-\s*\d+\s*)?$/.test(part)) return [];
    const [a, b = a] = part.split("-").map(Number);
    if (!a || b < a || b > pages.length) return [];
    for (let i = a; i <= b; i++) ids.add(i);
  }
  return [...ids].map((i) => pages[i - 1]);
}
function App() {
  const small = useMobileLayout();
  const [drawer, setDrawer] = useState(""),
    [view, setView] = useState(false),
    [prepared, prepare] = useState<Prepared>();
  const closeSheet = () => setDrawer("");
  useEffect(() => {
    closeSheet();
    setView(false);
  }, [small]);
  const sheetClose = (
    <button className="sheetClose" title="Close panel" onClick={closeSheet}>
      <X />
    </button>
  );
  const { pages, commit, past, future, step, boundary } = useHistory();
  const [current, go] = useState(""),
    [selected, select] = useState(""),
    [group, mark] = useState<string[]>([]),
    [base, setBase] = useState(defaults("Select")),
    [modal, setModal] = useState(""),
    [name, rename] = useState(""),
    [busy, wait] = useState(""),
    [msg, tell] = useState(""),
    [left, rail] = useState(true),
    [right, panel] = useState(true),
    [zoom, scale] = useState<number | string>("page"),
    [area, measure] = useState([800, 800]),
    [pan, hand] = useState(false),
    [drag, over] = useState(""),
    [flat, flatten] = useState(false),
    [split, extract] = useState("1"),
    [individual, zip] = useState(false),
    [saved, save] = useState<string[]>([]),
    [after, insert] = useState(false),
    [comments, list] = useState(false);
  function show(value: string) {
    prepare(undefined);
    setModal(value);
    closeSheet();
  }
  const [password, ask] = useState<{
    retry: boolean;
    reply: (s: string | null) => void;
  }>();
  const [dpi, resolution] = useState(150);
  const [ready, setReady] = useState(false);
  const [savedVersion, snapshot] = useState<Page[]>([]);
  const clean = useRef<Page[]>(pages),
    workspace = useRef<HTMLDivElement>(null),
    timer = useRef(0);
  const p = pages.find((a) => a.id === current) ?? pages[0],
    index = pages.indexOf(p),
    o = p?.items.find((i) => i.id === selected),
    tool = base.kind;
  const z =
    typeof zoom === "number"
      ? zoom
      : !p
        ? 1
        : Math.max(
            0.05,
            Math.min(
              (area[0] - 60) / (p.r % 180 ? p.h : p.w),
              zoom === "page" ? (area[1] - 56) / (p.r % 180 ? p.w : p.h) : 5,
            ),
          );
  const targets = group.includes(p?.id) ? group : [p?.id],
    subset = range(split, pages);
  function error(e: unknown) {
    tell(e instanceof Error ? e.message : String(e));
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => tell(""), 6000);
  }
  function storageError() {
    error("Local draft unavailable. Download your work before closing.");
  }
  useEffect(() => {
    restore()
      .then((d) => {
        if (d) {
          commit(d.pages, true);
          rename(d.name);
          jump(d.pages[0].id);
        }
      })
      .catch(storageError)
      .finally(() => setReady(true));
  }, []);
  useEffect(() => {
    if (!ready || !pages.length) return;
    const timer = setTimeout(
      () =>
        persist(pages === clean.current ? [] : pages, name).catch(storageError),
      750,
    );
    return () => clearTimeout(timer);
  }, [ready, pages, name, savedVersion]);
  function change(q: Page) {
    const field = Object.keys(q.values).find(
      (k) => q.values[k] !== p.values[k],
    );
    const typed = q.items.find(
      (a, i) => a.id === p.items[i]?.id && a.text !== p.items[i].text,
    );
    const key = field ? "field:" + field : typed ? "text:" + typed.id : "";
    commit(
      pages.map((a) => (a === p ? q : a)),
      false,
      key ? p.id + key : "",
    );
  }
  function update(props: Partial<Item>) {
    if (o)
      change({
        ...p,
        items: p.items.map((a) => (a === o ? { ...a, ...props } : a)),
      });
    else setBase({ ...base, ...props });
  }
  function remove() {
    if (o?.mask && o.kind !== "Mask") update({ kind: "Mask", ...o.mask });
    else change({ ...p, items: p.items.filter((a) => a !== o) });
    select("");
  }
  function mode(kind: string) {
    setBase(defaults(kind));
  }
  function jump(id: string) {
    closeSheet();
    go(id);
    select("");
    mark([]);
    workspace.current?.scrollTo(0, 0);
  }
  function append(add: Page[], at = after ? index + 1 : pages.length) {
    const next = pages.slice();
    next.splice(at, 0, ...add);
    commit(next);
    jump(add[0].id);
  }
  async function load(files: File[]) {
    if (!files.length || busy || !ready) return;
    const before = new Set(sources.keys());
    wait("Opening PDF…");
    try {
      const add: Page[] = [];
      for (const file of files)
        add.push(
          ...(await read(file, (retry, reply) => ask({ retry, reply }))),
        );
      if (!add.length) throw Error("No pages found.");
      if (p) append(add);
      else {
        commit(add, true);
        clean.current = files.length === 1 ? add : [];
        rename(files[0].name.replace(/\.pdf$/i, ""));
        jump(add[0].id);
      }
    } catch (e) {
      for (const [id, src] of sources)
        if (!before.has(id)) {
          src.dispose();
          sources.delete(id);
        }
      error(e);
    } finally {
      wait("");
    }
  }
  const open = (multi = true) => pick("application/pdf,.pdf", multi, load);
  async function image(data: string, signature = false) {
    setView(false);
    const img = new Image();
    img.src = data;
    await img.decode();
    if (signature && !saved.includes(data)) save([...saved, data]);
    show("");
    select("");
    setBase({
      ...defaults("Image"),
      assetId: storeImage(data),
      signature,
      w: img.width,
      h: img.height,
      lock: true,
    });
  }
  function activate(k: string) {
    setView(false);
    if (k === "Image") {
      pick(images, false, ([f]) =>
        picture(f)
          .then((s) => image(s))
          .catch(error),
      );
      return;
    }
    if (k === "Signature") {
      show(k);
      return;
    }
    mode(k);
    select("");
    if (k === "Note") list(true);
  }
  function rotate(ids: string[], angle = 90) {
    commit(
      pages.map((q) =>
        ids.includes(q.id) ? { ...q, r: (q.r + angle + 360) % 360 } : q,
      ),
    );
  }
  function del(ids: string[]) {
    const next = pages.filter((q) => !ids.includes(q.id));
    if (!next.length) {
      error("Keep at least one page.");
      return;
    }
    commit(next);
    mark([]);
  }
  function move(i: number, to: number) {
    if (i < 0 || to < 0 || to >= pages.length || i === to) return;
    const next = pages.slice();
    next.splice(to, 0, ...next.splice(i, 1));
    commit(next);
  }
  async function download() {
    const part = modal === "Extract",
      set = part ? subset : pages;
    if (!set.length) return;
    const skipped = new Set<string>();
    if (
      set.some((q) => source(q)?.locked || source(q)?.xfa) &&
      !confirm(
        "Rasterize protected or XFA pages at " +
          dpi +
          " DPI (subject to canvas limits)? The copy will have no encryption or restrictions. Source text will not be selectable and dynamic fields may be missing. Cancel to keep viewing.",
      )
    )
      return;
    wait("Preparing PDF…");
    try {
      let blob: Blob;
      if (part && individual) {
        const Zip = (await import("jszip")).default,
          archive = new Zip();
        for (const q of set)
          archive.file(
            "page-" + (pages.indexOf(q) + 1) + ".pdf",
            await output([q], flat, dpi, skipped),
          );
        blob = await archive.generateAsync({ type: "blob" });
      } else
        blob = new Blob(
          [new Uint8Array(await output(set, flat, dpi, skipped))],
          {
            type: "application/pdf",
          },
        );
      const stem =
        name
          .replace(/[\\/:*?"<>|\x00-\x1F]/g, "_")
          .trim()
          .replace(/\.pdf$/i, "")
          .slice(0, 160) || "document";
      const file = new File(
        [blob],
        stem + (part ? (individual ? ".zip" : "-extract.pdf") : ".pdf"),
        { type: blob.type },
      );
      if (skipped.size)
        error("Review export warnings · " + [...skipped].join(", "));
      const complete = () => {
        if (!skipped.size && !part) {
          clean.current = pages;
          boundary();
          snapshot(pages);
          void persist([], name).catch(storageError);
        }
        show("");
      };
      if (mobile.matches) prepare({ file, complete });
      else {
        downloadFile(file);
        complete();
      }
    } catch (e) {
      error(e);
    } finally {
      wait("");
    }
  }
  useEffect(() => {
    if (!workspace.current) return;
    const obs = new ResizeObserver(([e]) =>
      measure([e.contentRect.width, e.contentRect.height]),
    );
    obs.observe(workspace.current);
    return () => obs.disconnect();
  }, [!!p]);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (!p || busy) return;
      const cmd = e.metaKey || e.ctrlKey,
        k = e.key.toLowerCase();
      if (k === "escape") {
        show("");
        select("");
        mode("Select");
        return;
      }
      if (modal) return;
      if (cmd && k === "s") {
        e.preventDefault();
        show("Export");
        return;
      }
      if (
        cmd &&
        k === "z" &&
        !(e.target as HTMLElement).matches('[aria-label="Filename"]')
      ) {
        e.preventDefault();
        step(!e.shiftKey);
        return;
      }
      if ((e.target as HTMLElement).matches("input,textarea,select")) return;
      if (o && ["delete", "backspace"].includes(k)) remove();
      if (k === " ") {
        e.preventDefault();
        hand(true);
      }
    }
    function up(e: KeyboardEvent) {
      if (e.key === " ") hand(false);
    }
    function warn(e: BeforeUnloadEvent) {
      if (p && pages !== clean.current) {
        e.preventDefault();
        e.returnValue = true;
      }
    }
    function paste(e: ClipboardEvent) {
      const f = e.clipboardData?.files[0];
      if (p && !modal && f?.type.startsWith("image"))
        picture(f)
          .then((s) => image(s))
          .catch(error);
    }
    window.addEventListener("keydown", key);
    window.addEventListener("keyup", up);
    window.addEventListener("beforeunload", warn);
    window.addEventListener("paste", paste);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("keyup", up);
      window.removeEventListener("beforeunload", warn);
      window.removeEventListener("paste", paste);
    };
  });
  return (
    <div
      className="app"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        over("");
        const files = [...e.dataTransfer.files];
        if (p && files[0]?.type.startsWith("image"))
          picture(files[0])
            .then((s) => image(s))
            .catch(error);
        else load(files);
      }}
    >
      {!p ? (
        <Home open={open} help={() => show("Help")} />
      ) : (
        <>
          <header className="top">
            <Brand />
            <button
              title="Pages"
              onClick={() => (small ? setDrawer("pages") : rail(!left))}
            >
              <PanelLeft />
            </button>
            <input
              aria-label="Filename"
              value={name}
              onChange={(e) => rename(e.target.value)}
            />
            <div className="navigation">
              {mobile.matches && (
                <button
                  title="Hand"
                  aria-pressed={view}
                  className={view ? "on" : ""}
                  onClick={() => {
                    setView(!view);
                    select("");
                  }}
                >
                  <Hand />
                </button>
              )}
              <button
                title="Undo"
                disabled={!past.length}
                onClick={() => step(true)}
              >
                <Undo2 />
              </button>
              <button
                title="Redo"
                disabled={!future.length}
                onClick={() => step(false)}
              >
                <Redo2 />
              </button>
              <button
                title="Zoom out"
                onClick={() => scale(Math.max(0.05, z / 1.2))}
              >
                <Minus />
              </button>
              {Math.round(z * 100)}%
              <button
                title="Zoom in"
                onClick={() => scale(Math.min(8, z * 1.2))}
              >
                <Plus />
              </button>
              <button title="Fit width" onClick={() => scale("width")}>
                <MoveHorizontal />
              </button>
              <button title="Fit page" onClick={() => scale("page")}>
                <Scaling />
              </button>
            </div>
            <span className="mode">{tool}</span>
            <div className="grow" />
            <button
              title="Inspector"
              onClick={() => (small ? setDrawer("settings") : panel(!right))}
            >
              <PanelRight />
            </button>
            <button
              aria-label="Export PDF"
              className="primary"
              onClick={() => show("Export")}
            >
              <Download />
              <span>Export PDF</span>
            </button>
            <button
              title="Close document"
              onClick={() => {
                if (
                  clean.current === pages ||
                  confirm("Discard unsaved changes?")
                ) {
                  setView(false);
                  commit([], true);
                  clean.current = [];
                  snapshot([]);
                  void persist([], name).catch(storageError);
                  for (const s of sources.values()) void s.dispose();
                  sources.clear();
                  imagesById.clear();
                  save([]);
                  mode("Select");
                  scale("page");
                }
              }}
            >
              <X />
            </button>
          </header>
          <div className="dock">
            {Object.entries(tools).map(([k, Icon]) => (
              <button
                key={k}
                title={k}
                aria-label={k}
                className={!view && tool === k ? "on" : ""}
                onClick={() => activate(k)}
              >
                <Icon />
                {small && <span>{k}</span>}
              </button>
            ))}
          </div>
          <div className="desk">
            {small && drawer && (
              <div className="sheetShade" onClick={closeSheet} />
            )}
            {(small ? drawer === "pages" : left) && (
              <aside>
                <h3>
                  Pages · {pages.length}
                  {small && sheetClose}
                </h3>
                <div className="flex">
                  <button
                    title="Rotate selected left"
                    onClick={() => rotate(targets, -90)}
                  >
                    <RotateCcw />
                  </button>
                  <button
                    title="Rotate selected right"
                    onClick={() => rotate(targets)}
                  >
                    <RotateCw />
                  </button>
                  <button title="Delete selected" onClick={() => del(targets)}>
                    <Trash2 />
                  </button>
                  <button
                    title="Extract pages"
                    onClick={() => {
                      extract("1-" + pages.length);
                      show("Extract");
                    }}
                  >
                    <Scissors />
                  </button>
                </div>
                <button
                  onClick={() =>
                    mark(group.length ? [] : pages.map((q) => q.id))
                  }
                >
                  {group.length ? "Clear selection" : "Select all"}
                </button>
                <div className="thumbs">
                  {pages.map((q, i) => {
                    const s = 104 / Math.max(q.w, q.h);
                    return (
                      <div
                        tabIndex={0}
                        key={q.id}
                        draggable={!mobile.matches}
                        className={
                          "thumb " +
                          (targets.includes(q.id) ? "chosen " : "") +
                          (drag === q.id ? "over" : "")
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter") jump(q.id);
                          if (e.altKey && e.key.startsWith("Arrow")) {
                            e.preventDefault();
                            move(i, i + (e.key === "ArrowUp" ? -1 : 1));
                          }
                        }}
                        onDragStart={(e) =>
                          e.dataTransfer.setData("text/plain", q.id)
                        }
                        onDragEnd={() => over("")}
                        onDragOver={(e) => {
                          e.preventDefault();
                          over(q.id);
                        }}
                        onDrop={(e) => {
                          if (e.dataTransfer.files.length) return;
                          e.stopPropagation();
                          e.preventDefault();
                          move(
                            pages.findIndex(
                              (a) =>
                                a.id === e.dataTransfer.getData("text/plain"),
                            ),
                            i,
                          );
                          over("");
                        }}
                        onClick={(e) => {
                          if (e.ctrlKey || e.metaKey) {
                            mark(
                              targets.includes(q.id)
                                ? targets.filter((a) => a !== q.id)
                                : [...targets, q.id],
                            );
                          } else jump(q.id);
                        }}
                      >
                        <div
                          style={{
                            width: q.w * s,
                            height: q.h * s,
                            transform: "rotate(" + q.r + "deg)",
                          }}
                        >
                          <Paper p={q} z={s} />
                          <div
                            className="absolute top-0 left-0 overflow-hidden origin-top-left"
                            style={{
                              width: q.w,
                              height: q.h,
                              transform: "scale(" + s + ")",
                            }}
                          >
                            {q.items.map((a, n) => (
                              <div key={a.id}>
                                {a.mask && (
                                  <div
                                    className="absolute"
                                    style={{
                                      ...position(a.mask),
                                      background: a.mask.color,
                                    }}
                                  />
                                )}
                                <div
                                  className="absolute"
                                  style={{
                                    ...position(a),
                                    transform: "rotate(" + a.angle + "deg)",
                                    opacity: a.opacity,
                                    color: a.color,
                                    fontFamily: a.font,
                                    fontSize: a.size,
                                    textAlign: a.align,
                                    lineHeight: 1.2,
                                    whiteSpace: "pre",
                                    background: a.bg,
                                  }}
                                >
                                  {a.kind === "Text" ? (
                                    a.text
                                  ) : a.kind === "Image" ? (
                                    <img
                                      className="w-full h-full"
                                      src={asset(a)}
                                    />
                                  ) : a.kind === "Note" ? (
                                    <b className="pin">{n + 1}</b>
                                  ) : a.kind !== "Mask" ? (
                                    <Art o={a} />
                                  ) : null}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                        <b>{i + 1}</b>
                        <div
                          className="quick"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {(small || mobile.matches) && (
                            <>
                              <button
                                title="Move up"
                                disabled={i === 0}
                                onClick={() => move(i, i - 1)}
                              >
                                <ArrowUp />
                              </button>
                              <button
                                title="Move down"
                                disabled={i === pages.length - 1}
                                onClick={() => move(i, i + 1)}
                              >
                                <ArrowDown />
                              </button>
                            </>
                          )}
                          <button title="Rotate" onClick={() => rotate([q.id])}>
                            <RotateCw />
                          </button>
                          <button
                            title="Duplicate"
                            onClick={() => append([duplicate(q)], i + 1)}
                          >
                            <Copy />
                          </button>
                          <button
                            title="Delete page"
                            onClick={() => del([q.id])}
                          >
                            <Trash2 />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <select
                  aria-label="Insert position"
                  value={after ? "after" : "end"}
                  onChange={(e) => insert(e.target.value === "after")}
                >
                  <option value="end">At end</option>
                  <option value="after">After current</option>
                </select>
                <button
                  onClick={() =>
                    append([
                      {
                        ...p,
                        id: uid(),
                        src: undefined,
                        crop: undefined,
                        items: [],
                        values: {},
                      },
                    ])
                  }
                >
                  + Add blank page
                </button>
                <button onClick={() => open()}>+ Merge PDF</button>
              </aside>
            )}
            <main
              ref={workspace}
              className={"workspace" + (view || pan ? " panning" : "")}
              style={{ cursor: pan ? "grab" : "" }}
              onPointerDown={(e) => {
                if ((pan || view) && e.pointerType !== "touch") {
                  const el = e.currentTarget;
                  if (!capture(el, e.pointerId)) return;
                  el.onpointermove = (a) => {
                    el.scrollBy(-a.movementX, -a.movementY);
                  };
                  el.onlostpointercapture = () => (el.onpointermove = null);
                }
              }}
            >
              <Surface
                key={p.id}
                {...{
                  p,
                  z,
                  tool,
                  base,
                  change,
                  activate,
                  select,
                  selected,
                  mode,
                  pan: pan || view,
                  error,
                }}
              />
            </main>
            {(small ? drawer === "settings" : right) && (
              <aside className="inspector">
                <h3>
                  {o?.kind ?? tool}
                  {small && sheetClose}
                </h3>
                {o?.mask && (
                  <p>
                    Solid masks may show on tinted, gradient or patterned
                    backgrounds.{" "}
                    {o.kind === "Text" &&
                      "Embedded fonts are approximated with a local substitute."}
                  </p>
                )}
                <Settings o={o ?? base} update={update} />
                {o ? (
                  <>
                    {o.kind === "Image" && (
                      <button
                        onClick={() =>
                          pick(images, false, ([f]) =>
                            picture(f)
                              .then((text) =>
                                update({
                                  assetId: storeImage(text),
                                  signature: false,
                                }),
                              )
                              .catch(error),
                          )
                        }
                      >
                        Replace image
                      </button>
                    )}
                    <button
                      onClick={() =>
                        change({
                          ...p,
                          items: [...p.items.filter((i) => i !== o), o],
                        })
                      }
                    >
                      Bring to front
                    </button>
                    <button
                      onClick={() =>
                        change({
                          ...p,
                          items: [o, ...p.items.filter((i) => i !== o)],
                        })
                      }
                    >
                      Send to back
                    </button>
                    <button onClick={remove}>
                      <Trash2 />
                      {o.mask && o.kind !== "Mask" ? "Mask original" : "Delete"}
                    </button>
                    {o.mask && (
                      <button
                        onClick={() => {
                          change({
                            ...p,
                            items: p.items.filter((i) => i !== o),
                          });
                          select("");
                        }}
                      >
                        Restore original
                      </button>
                    )}
                  </>
                ) : (
                  <p>
                    {tool === "Select"
                      ? mobile.matches
                        ? "Select an object or fill a field. Tap Hand to pan."
                        : "Select an object or fill a form field. Hold Space and drag to pan."
                      : tool === "Edit text"
                        ? "Click a text run to replace it. Custom fonts are approximated. Masks do not redact underlying content."
                        : tool === "Edit image"
                          ? "Click an image or drop a replacement onto it. Masks are visual only."
                          : tool === "Eraser"
                            ? "Click an added object to erase it."
                            : tool === "Forms"
                              ? "Fill the shaded fields directly on the page."
                              : ["Image", "Text", "Check", "Note"].includes(
                                    tool,
                                  )
                                ? "Click the page to place it."
                                : "Drag across the page."}
                  </p>
                )}
                <button className="mt-3" onClick={() => list(!comments)}>
                  <MessageSquare />
                  Comments {comments ? "−" : "+"}
                </button>
                {comments &&
                  pages.flatMap((q, i) =>
                    q.items
                      .filter((a) => a.kind === "Note")
                      .map((a) => (
                        <button
                          key={q.id + a.id}
                          onClick={() => {
                            jump(q.id);
                            mode("Select");
                            select(a.id);
                          }}
                        >
                          {i + 1} · {a.text || "Empty note"}
                        </button>
                      )),
                  )}
                <small>Files stay on your device</small>
                <button onClick={() => show("Help")}>
                  Help &amp; feedback
                </button>
              </aside>
            )}
          </div>
        </>
      )}
      {modal && (
        <div
          className="shade"
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) show("");
          }}
        >
          <section className="dialog" role="dialog">
            <button
              title="Close"
              className="absolute right-3 top-3"
              onClick={() => show("")}
            >
              <X />
            </button>
            {prepared ? (
              <SaveFile prepared={prepared} error={error} />
            ) : modal === "Help" ? (
              <>
                <h2>Using FoldPDF</h2>
                <p>
                  Open a PDF or drop several files to combine them. Choose a
                  tool above the page. Click to place text or images, or drag to
                  draw.
                </p>
                <p>
                  Ctrl-click pages to select several. Drag thumbnails or use Alt
                  + ↑ / ↓ to reorder. Use Ctrl or ⌘ with Z to undo, Shift + Z to
                  redo, and S to export.
                </p>
                <p>
                  Unsaved drafts are stored in this browser except for protected
                  files. Download your work before closing.
                </p>
                <Credit details />
                <p>
                  GitHub issues are public. Keep personal details and private
                  PDFs out of your report.
                </p>
              </>
            ) : modal === "Signature" ? (
              <SignaturePad
                saved={saved}
                done={(s) => image(s, true).catch(error)}
                error={error}
              />
            ) : (
              <>
                <h2>{modal} PDF</h2>
                {modal === "Extract" && (
                  <>
                    <input
                      aria-label="Page ranges"
                      value={split}
                      placeholder="1-3, 5, 8-10"
                      onChange={(e) => extract(e.target.value)}
                    />
                    <p>
                      {subset.length
                        ? "Pages " +
                          subset.map((q) => pages.indexOf(q) + 1).join(", ")
                        : "Enter valid page numbers."}
                    </p>
                    <label>
                      <input
                        type="checkbox"
                        checked={individual}
                        onChange={() => zip(!individual)}
                      />{" "}
                      Separate PDFs in ZIP
                    </label>
                  </>
                )}
                <label>
                  <input
                    type="checkbox"
                    checked={flat}
                    onChange={() => flatten(!flat)}
                  />{" "}
                  Flatten forms and comments
                </label>
                <p>
                  Added graphics and text become page content. Covered originals
                  can still be recovered.
                </p>
                {pages.some((q) => source(q)?.locked || source(q)?.xfa) && (
                  <>
                    <p>
                      Protected and XFA pages become static, unencrypted images.
                      Review the preview first. Text on these pages loses
                      selectability.
                    </p>
                    <select
                      aria-label="Raster resolution"
                      value={dpi}
                      onChange={(e) => resolution(+e.target.value)}
                    >
                      <option value={150}>150 DPI</option>
                      <option value={200}>200 DPI</option>
                    </select>
                    <button onClick={() => show("")}>
                      Cancel and view only
                    </button>
                  </>
                )}
                <button
                  className="primary"
                  disabled={modal === "Extract" && !subset.length}
                  onClick={download}
                >
                  <Download />
                  {mobile.matches ? "Prepare" : "Download"}{" "}
                  {modal === "Extract" && individual ? "ZIP" : "PDF"}
                </button>
              </>
            )}
          </section>
        </div>
      )}
      {password && (
        <div className="shade">
          <form
            role="dialog"
            className="dialog"
            onSubmit={(e) => {
              e.preventDefault();
              const value = String(new FormData(e.currentTarget).get("pw"));
              ask(undefined);
              password.reply(value);
            }}
          >
            <h2>Protected PDF</h2>
            {password.retry && <p>Incorrect password. Try again.</p>}
            <input
              autoFocus
              aria-label="PDF password"
              type="password"
              autoComplete="off"
              name="pw"
              required
            />
            <button className="primary">Open PDF</button>
            <button
              type="button"
              onClick={() => {
                ask(undefined);
                password.reply(null);
              }}
            >
              Cancel
            </button>
          </form>
        </div>
      )}
      {!password && (busy || !ready) && (
        <div className="shade">
          <b>{busy}</b>
        </div>
      )}
      {msg && (
        <div className="toast" role="alert">
          {msg}
        </div>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
