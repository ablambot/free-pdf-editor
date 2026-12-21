import { useState, useEffect, useRef, type PointerEvent as PE } from "react";
import {
  render,
  inspect,
  sample,
  paint,
  type Run,
  type Field,
} from "./lib/pdf";
import { type Page, type Item, uid } from "./model";
import { asset, storeImage, source } from "./model";
import { screenPoint, safeScale } from "./lib/coordinates";
import { capture, mobile, inputStyle } from "./mobile";
import { RotateCw } from "lucide-react";
export function Paper({
  p,
  z,
  ready,
  error,
}: {
  p: Page;
  z: number;
  ready?: (c: HTMLCanvasElement) => void;
  error?: (e: unknown) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current!;
    if (!p.src) return;
    let dispose = () => {};
    const observer = new IntersectionObserver(
      ([entry]) => {
        dispose();
        if (!entry.isIntersecting) return;
        const c = document.createElement("canvas"),
          controller = new AbortController();
        dispose = () => {
          controller.abort();
          c.remove();
          c.width = c.height = 0;
        };
        render(
          p,
          c,
          Math.max(
            ready ? 1.5 : 0,
            z *
              Math.min(mobile.matches ? 1.5 : 2, window.devicePixelRatio || 1),
          ),
          controller.signal,
        )
          .then(() => {
            if (controller.signal.aborted) return;
            el.replaceChildren(c);
            ready?.(c);
          })
          .catch((e) => {
            if (!controller.signal.aborted) (error ?? console.error)(e);
          });
      },
      { rootMargin: mobile.matches ? (ready ? "150px" : "100px") : "0px" },
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      dispose();
    };
  }, [p.src, p.index, z]);
  return <div className="paper" ref={ref} />;
}
export const position = (o: {
  x: number;
  y: number;
  w: number;
  h: number;
}) => ({ left: o.x, top: o.y, width: o.w, height: o.h });
export function Art({ o }: { o: Item }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const scale = safeScale(o.w + 2 * o.line, o.h + 2 * o.line, 3);
    c.width = (o.w + 2 * o.line) * scale;
    c.height = (o.h + 2 * o.line) * scale;
    const ctx = c.getContext("2d")!;
    ctx.scale(scale, scale);
    ctx.translate(o.line, o.line);
    paint(ctx, o);
    return () => {
      c.width = c.height = 0;
    };
  }, [o]);
  return (
    <canvas
      ref={ref}
      style={{
        position: "absolute",
        left: -o.line,
        top: -o.line,
        width: o.w + 2 * o.line,
        height: o.h + 2 * o.line,
      }}
    />
  );
}
export function picture(file: File, clean = false): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image(),
      url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const c = document.createElement("canvas");
      const scale = Math.min(1, 2000 / Math.max(img.width, img.height));
      c.width = Math.max(1, Math.round(img.width * scale));
      c.height = Math.max(1, Math.round(img.height * scale));
      const ctx = c.getContext("2d")!;
      ctx.drawImage(img, 0, 0, c.width, c.height);
      if (clean) {
        const pixels = ctx.getImageData(0, 0, c.width, c.height),
          d = pixels.data;
        for (let i = 0; i < d.length; i += 4)
          if (Math.min(d[i], d[i + 1], d[i + 2]) > 210) d[i + 3] = 0;
        ctx.putImageData(pixels, 0, 0);
      }
      resolve(c.toDataURL());
      c.width = c.height = 0;
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(Error("Choose a PNG or JPEG image."));
    };
    img.src = url;
  });
}
export function Surface({
  activate,
  p,
  z,
  tool,
  base,
  change,
  select,
  selected,
  mode,
  pan,
  error,
}: {
  p: Page;
  z: number;
  tool: string;
  base: Item;
  activate: (k: string) => void;
  change: (p: Page) => void;
  select: (id: string) => void;
  selected: string;
  mode: (s: string) => void;
  pan: boolean;
  error: (e: unknown) => void;
}) {
  const [runs, setRuns] = useState<Run[]>([]),
    [fields, setFields] = useState<Field[]>([]),
    [draft, setDraft] = useState<Item>(),
    [editing, edit] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null),
    el = useRef<HTMLDivElement>(null);
  const drag = useRef<((e: PE, end: boolean) => void) | null>(null);
  const swap = p.r % 180 !== 0,
    W = swap ? p.h : p.w,
    H = swap ? p.w : p.h;
  useEffect(() => {
    if (!selected || tool !== "Select") edit("");
  }, [selected, tool]);
  const [scan, scanned] = useState(false),
    [hidden, dismiss] = useState(false);
  const frame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  function point(e: PE) {
    return screenPoint(p, el.current!.getBoundingClientRect(), z, e);
  }
  function put(o: Item) {
    change({
      ...p,
      items: p.items.some((i) => i.id === o.id)
        ? p.items.map((i) => (i.id === o.id ? o : i))
        : [...p.items, o],
    });
  }
  function add(o: Item) {
    put(o);
    select(o.id);
    mode("Select");
    edit(o.id);
  }
  function start(e: PE, o?: Item, action = "move") {
    if (pan || drag.current || !e.isPrimary || e.button !== 0) return;
    e.stopPropagation();
    if (o && tool === "Eraser") {
      change({ ...p, items: p.items.filter((i) => i !== o) });
      return;
    }
    const [x, y] = point(e);
    if (!o) {
      select("");
      edit("");
      if (
        ["Select", "Edit text", "Edit image", "Eraser", "Forms"].includes(tool)
      )
        return;
      if (["Text", "Note", "Check", "Image"].includes(tool)) {
        const w =
          tool === "Text"
            ? Math.min(200, p.w - x)
            : tool === "Image"
              ? Math.min(160, p.w * 0.4)
              : 24;
        const height =
          tool === "Text"
            ? base.size * 1.4
            : tool === "Image"
              ? (w * base.h) / base.w
              : 24;
        const item = {
          ...base,
          id: uid(),
          x: Math.max(0, Math.min(x, p.w - w)),
          y: Math.max(0, Math.min(y, p.h - height)),
          w,
          h: height,
        };
        add(item);
        return;
      }
    } else select(o.id);
    if (!capture(el.current!, e.pointerId)) return;
    const points = [[x, y]],
      id = uid();
    let left = x,
      top = y,
      right = x,
      bottom = y;
    drag.current = (ev, end) => {
      const [X, Y] = point(ev),
        dx = X - x,
        dy = Y - y;
      cancelAnimationFrame(frame.current);
      let item: Item;
      if (o) {
        item = { ...o, x: o.x + dx, y: o.y + dy };
        if (o.kind === "Image" && action !== "rotate" && action !== "move") {
          // Project the drag onto the image axes and hold the opposite edge fixed.
          const angle = (o.angle * Math.PI) / 180,
            cos = Math.cos(angle),
            sin = Math.sin(angle);
          const localX = dx * cos + dy * sin,
            localY = dy * cos - dx * sin;
          let w = action === "height" ? o.w : Math.max(6, o.w + localX);
          let h = action === "width" ? o.h : Math.max(6, o.h + localY);
          if (action === "resize" && o.lock) {
            const scale = Math.max(
              6 / o.w,
              6 / o.h,
              1 + (localX * o.w + localY * o.h) / (o.w ** 2 + o.h ** 2),
            );
            w = o.w * scale;
            h = o.h * scale;
          }
          const dw = (w - o.w) / 2,
            dh = (h - o.h) / 2;
          item = {
            ...o,
            w,
            h,
            x: o.x + dw * (cos - 1) - dh * sin,
            y: o.y + dw * sin + dh * (cos - 1),
          };
        } else if (action === "resize") {
          const w = Math.max(6, o.w + dx);
          item = {
            ...o,
            w,
            h: o.lock ? (w * o.h) / o.w : Math.max(6, o.h + dy),
          };
        }
        if (action === "rotate")
          item = {
            ...o,
            angle:
              (Math.atan2(Y - o.y - o.h / 2, X - o.x - o.w / 2) * 180) /
                Math.PI +
              90,
          };
      } else {
        if (tool === "Pen") points.push([X, Y]);
        else points[1] = [X, Y];
        if (tool !== "Pen") {
          left = right = x;
          top = bottom = y;
        }
        left = Math.min(left, X);
        top = Math.min(top, Y);
        right = Math.max(right, X);
        bottom = Math.max(bottom, Y);
        const w = Math.max(1, right - left),
          h = Math.max(1, bottom - top);
        item = {
          ...base,
          id,
          x: left,
          y: top,
          w,
          h,
        };
      }
      function draw() {
        if (!o)
          item.points = points.map(([a, b]) => [
            (a - item.x) / item.w,
            (b - item.y) / item.h,
          ]);
        return item;
      }
      if (end) {
        draw();
        setDraft(undefined);
        if (!o || dx || dy) {
          put(item);
          select(item.id);
        }
      } else frame.current = requestAnimationFrame(() => setDraft(draw()));
    };
  }
  function replace(b: Run, data?: string) {
    if (!canvas.current?.width) {
      error("Wait for the page to render before editing.");
      return;
    }
    const { x, y, w, h } = b,
      { background, color, image } = sample(canvas.current!, p, b);
    add({
      ...base,
      ...b,
      id: uid(),
      mask: { x, y, w, h, color: background },
      color,
      text: b.text ?? "",
      assetId: b.kind === "Image" ? storeImage(data ?? image) : undefined,
      lock: b.kind === "Image",
    });
  }
  const items = draft
    ? [...p.items.filter((i) => i.id !== draft.id), draft]
    : p.items;
  return (
    <>
      {(source(p)?.xfa || source(p)?.locked || scan) && !hidden && (
        <div className="notice" role="status">
          {source(p)?.xfa &&
            "XFA form. Only the static preview can be exported. Check all pages first. "}
          {source(p)?.locked &&
            "Protected PDF. Export removes restrictions and encryption. Draft recovery is off. "}
          {scan && (
            <>
              Little or no text detected. Direct editing requires OCR.
              <button onClick={() => activate("Text")}>Add Text</button>
              <button onClick={() => activate("Cover")}>Cover/Mask</button>
              <button onClick={() => activate("Signature")}>Signature</button>
            </>
          )}
          <button title="Dismiss notice" onClick={() => dismiss(true)}>
            ×
          </button>
        </div>
      )}
      <div className="frame" style={{ width: W * z, height: H * z }}>
        <div
          className="surface"
          ref={el}
          style={{
            width: p.w,
            height: p.h,
            ...{ "--handle-size": 44 / z + "px", "--knob-size": 16 / z + "px" },
            transform:
              "translate(" +
              (W * z) / 2 +
              "px," +
              (H * z) / 2 +
              "px) rotate(" +
              p.r +
              "deg) scale(" +
              z +
              ") translate(-50%,-50%)",
            pointerEvents: pan ? "none" : undefined,
            cursor: tool === "Select" ? "default" : "crosshair",
          }}
          onPointerDown={(e) => start(e)}
          onPointerMove={(e) => {
            if (e.isPrimary) drag.current?.(e, false);
          }}
          onPointerUp={(e) => {
            if (!e.isPrimary) return;
            drag.current?.(e, true);
            drag.current = null;
          }}
          onPointerCancel={(e) => {
            if (!e.isPrimary) return;
            cancelAnimationFrame(frame.current);
            drag.current = null;
            setDraft(undefined);
          }}
        >
          <Paper
            p={p}
            z={z}
            error={error}
            ready={(c) => {
              canvas.current = c;
              inspect(p, c)
                .then((a) => {
                  if (canvas.current !== c) return;
                  scanned(
                    a.runs
                      .filter((r) => r.kind === "Text")
                      .map((r) => r.text)
                      .join("")
                      .trim().length < 2,
                  );
                  setRuns(a.runs);
                  setFields(a.fields);
                })
                .catch(error);
            }}
          />
          {fields.map((f, i) => {
            const value = p.values[f.name] ?? f.value;
            const props = {
              className: "field",
              title: f.name,
              disabled: f.readonly,
              style: {
                ...position(f),
                ...inputStyle(Math.min(14, f.h * 0.72), f),
                pointerEvents:
                  tool === "Select" || tool === "Forms"
                    ? ("auto" as const)
                    : ("none" as const),
              },
              onPointerDown: (e: PE) => e.stopPropagation(),
              onChange: (
                e: React.ChangeEvent<
                  HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
                >,
              ) =>
                change({
                  ...p,
                  values: {
                    ...p.values,
                    [f.name]:
                      f.type === "check"
                        ? value === f.option
                          ? "Off"
                          : f.option
                        : e.target.value,
                  },
                }),
            };
            return f.type === "choice" ? (
              <select key={i} {...props} value={value}>
                {f.options.map((a) => (
                  <option key={a.exportValue} value={a.exportValue}>
                    {a.displayValue}
                  </option>
                ))}
              </select>
            ) : f.type === "multi" ? (
              <textarea key={i} {...props} value={value} />
            ) : ["check", "radio"].includes(f.type) ? (
              <input
                key={i}
                {...props}
                type={f.type === "radio" ? "radio" : "checkbox"}
                checked={value === f.option}
                value={f.option}
              />
            ) : (
              <input key={i} {...props} value={value} />
            );
          })}
          {runs
            .filter((b) =>
              tool === "Edit text"
                ? !scan && b.kind === "Text"
                : tool === "Edit image" && b.kind === "Image",
            )
            .sort((a, b) => b.w * b.h - a.w * a.h)
            .map((b, i) => (
              <div
                key={i}
                className="run"
                style={position(b)}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  replace(b);
                }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  if (b.kind === "Image") {
                    e.preventDefault();
                    e.stopPropagation();
                    picture(e.dataTransfer.files[0])
                      .then((d) => replace(b, d))
                      .catch(error);
                  }
                }}
              />
            ))}
          {items.map((o, i) => {
            const active = o.id === selected,
              k = o.kind;
            return (
              <div key={o.id}>
                {o.mask && (
                  <div
                    className="absolute"
                    style={{
                      ...position(o.mask),
                      background: o.mask.color,
                      pointerEvents: "none",
                    }}
                  />
                )}
                <div
                  className={"object " + (active ? "active" : "")}
                  style={{
                    ...position(o),
                    transform:
                      "translate3d(" +
                      o.x +
                      "px," +
                      o.y +
                      "px,0) rotate(" +
                      o.angle +
                      "deg)",
                    left: 0,
                    top: 0,
                    pointerEvents: ["Select", "Eraser"].includes(tool)
                      ? "auto"
                      : "none",
                  }}
                  onPointerDown={(e) => start(e, o)}
                  onDoubleClick={() => edit(o.id)}
                >
                  <div
                    style={{
                      opacity: o.opacity,
                      height: "100%",
                      position: "relative",
                    }}
                  >
                    {k === "Text" ? (
                      <textarea
                        key={String(active && editing === o.id)}
                        autoFocus={active && editing === o.id}
                        wrap="off"
                        placeholder="Type here"
                        onFocus={(e) => e.target.select()}
                        onPointerDown={(e) => {
                          if (active) e.stopPropagation();
                        }}
                        style={{
                          pointerEvents: active ? "auto" : "none",
                          fontFamily: o.font,
                          ...inputStyle(o.size),
                          color: o.color,
                          fontWeight: o.bold ? "bold" : "normal",
                          fontStyle: o.italic ? "italic" : "normal",
                          textAlign: o.align,
                          background: o.bg,
                          border: o.border ? "1px solid" : "",
                        }}
                        value={o.text}
                        onChange={(e) =>
                          put({
                            ...o,
                            text: e.target.value,
                            h: Math.max(
                              o.h,
                              e.target.value.split("\n").length * o.size * 1.2,
                            ),
                          })
                        }
                      />
                    ) : k === "Image" ? (
                      <img draggable={false} src={asset(o)} />
                    ) : k === "Note" ? (
                      <b className="pin">
                        {
                          items.slice(0, i + 1).filter((a) => a.kind === "Note")
                            .length
                        }
                      </b>
                    ) : k !== "Mask" ? (
                      <Art o={o} />
                    ) : null}
                  </div>
                  {active && (
                    <>
                      {k === "Image" && (
                        <>
                          <span
                            title="Stretch width"
                            className="handle stretchWidth"
                            onPointerDown={(e) => start(e, o, "width")}
                          />
                          <span
                            title="Stretch height"
                            className="handle stretchHeight"
                            onPointerDown={(e) => start(e, o, "height")}
                          />
                        </>
                      )}
                      <span className="move">✥</span>
                      <span
                        className="handle"
                        title={o.lock ? "Resize proportionally" : "Resize"}
                        onPointerDown={(e) => start(e, o, "resize")}
                      />
                      {k === "Image" && (
                        <span
                          className="turn"
                          onPointerDown={(e) => start(e, o, "rotate")}
                        >
                          <RotateCw size={14} />
                        </span>
                      )}
                      {k === "Note" && (
                        <textarea
                          autoFocus
                          placeholder="Add a comment"
                          className="note"
                          style={{ left: o.x > p.w / 2 ? -180 : 25 }}
                          onPointerDown={(e) => e.stopPropagation()}
                          value={o.text}
                          onChange={(e) => put({ ...o, text: e.target.value })}
                        />
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
          {tool === "Forms" && !fields.length && (
            <div className="hint">
              No interactive fields. Use Text or Check.
            </div>
          )}
        </div>
      </div>
    </>
  );
}
