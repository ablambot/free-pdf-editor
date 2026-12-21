import { useRef, useState } from "react";
import { capture } from "./mobile";
import { picture } from "./Canvas";
import type { Item } from "./model";
export function pick(
  accept: string,
  multiple: boolean,
  action: (files: File[]) => void,
) {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = accept;
  input.multiple = multiple;
  input.onchange = () => {
    if (input.files?.length) action([...input.files]);
  };
  input.click();
}
export const images = "image/png,image/jpeg,image/webp";
export function SignaturePad({
  saved,
  done,
  error,
}: {
  saved: string[];
  done: (s: string) => void;
  error: (e: unknown) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null),
    [mode, set] = useState("Draw"),
    [name, type] = useState(""),
    [clean, toggle] = useState(true);
  function endStroke(e: React.PointerEvent<HTMLCanvasElement>) {
    const c = e.currentTarget;
    if (c.hasPointerCapture(e.pointerId)) {
      c.getContext("2d")?.beginPath();
      c.releasePointerCapture(e.pointerId);
    }
  }
  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const b = e.currentTarget.getBoundingClientRect();
    return [
      ((e.clientX - b.left) * 900) / b.width,
      ((e.clientY - b.top) * 300) / b.height,
    ] as const;
  };
  return (
    <>
      <h2>Signature</h2>
      <div className="flex">
        {["Draw", "Type", "Upload"].map((s) => (
          <button
            className={s === mode ? "on" : ""}
            key={s}
            onClick={() => set(s)}
          >
            {s}
          </button>
        ))}
      </div>
      {mode === "Upload" ? (
        <>
          <label>
            <input
              type="checkbox"
              checked={clean}
              onChange={() => toggle(!clean)}
            />{" "}
            Remove light background
          </label>
          <button
            onClick={() =>
              pick(images, false, ([f]) =>
                picture(f, clean).then(done).catch(error),
              )
            }
          >
            Choose image
          </button>
        </>
      ) : (
        <>
          {mode === "Type" && (
            <input
              placeholder="Your name"
              value={name}
              onChange={(e) => type(e.target.value)}
            />
          )}
          <canvas
            className="sign"
            key={mode}
            width={900}
            height={300}
            ref={ref}
            hidden={mode === "Type"}
            onPointerDown={(e) => {
              const c = e.currentTarget;
              if (!e.isPrimary || !capture(c, e.pointerId)) return;
              const ctx = c.getContext("2d")!;
              ctx.beginPath();
              ctx.moveTo(...point(e));
            }}
            onPointerUp={endStroke}
            onPointerCancel={endStroke}
            onPointerMove={(e) => {
              if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
              const ctx = e.currentTarget.getContext("2d")!;
              ctx.lineWidth = 3 + 6 * e.pressure;
              ctx.lineCap = "round";
              ctx.lineTo(...point(e));
              ctx.stroke();
              ctx.beginPath();
              ctx.moveTo(...point(e));
            }}
          />
          {mode === "Type" && (
            <div style={{ fontFamily: "Dancing Script", fontSize: 40 }}>
              {name || "Signature"}
            </div>
          )}
          <div className="flex">
            <button
              onClick={() => {
                type("");
                ref.current!.getContext("2d")!.clearRect(0, 0, 900, 300);
              }}
            >
              Clear
            </button>
            <button
              className="primary"
              onClick={async () => {
                await document.fonts.load('140px "Dancing Script"');
                const c = ref.current!,
                  ctx = c.getContext("2d")!;
                if (mode === "Type") {
                  ctx.clearRect(0, 0, 900, 300);
                  ctx.font = '140px "Dancing Script"';
                  ctx.fillText(name, 15, 185, 870);
                }
                if (ctx.getImageData(0, 0, 900, 300).data.some((x) => x))
                  done(c.toDataURL());
                else error("Add your signature first.");
              }}
            >
              Use signature
            </button>
          </div>
        </>
      )}
      {saved.length > 0 && (
        <>
          Saved this session
          <div className="flex flex-wrap">
            {saved.map((s) => (
              <button key={s} onClick={() => done(s)}>
                <img width={90} src={s} />
              </button>
            ))}
          </div>
        </>
      )}
    </>
  );
}
export function Settings({
  o,
  update,
}: {
  o: Item;
  update: (a: Partial<Item>) => void;
}) {
  const text = o.kind === "Text",
    image = o.kind === "Image";
  if (
    [
      "Select",
      "Mask",
      "Forms",
      "Edit text",
      "Edit image",
      "Note",
      "Eraser",
    ].includes(o.kind)
  )
    return null;
  return (
    <>
      {text && (
        <>
          <select
            value={o.font}
            onChange={(e) => update({ font: e.target.value })}
          >
            <option value="Arial">Helvetica</option>
            <option value="Times New Roman">Times</option>
            <option value="Courier New">Courier</option>
          </select>
          <label>
            Size
            <input
              type="number"
              min={3}
              max={300}
              value={Math.round(o.size)}
              onChange={(e) => update({ size: Math.max(3, +e.target.value) })}
            />
          </label>
          <div className="flex">
            <button
              className={o.bold ? "on" : ""}
              onClick={() => update({ bold: !o.bold })}
            >
              <b>B</b>
            </button>
            <button
              className={o.italic ? "on" : ""}
              onClick={() => update({ italic: !o.italic })}
            >
              <em>I</em>
            </button>
            <select
              value={o.align}
              onChange={(e) =>
                update({ align: e.target.value as Item["align"] })
              }
            >
              <option>left</option>
              <option>center</option>
              <option>right</option>
            </select>
          </div>
          <label>
            Border
            <input
              type="checkbox"
              checked={!!o.border}
              onChange={() => update({ border: !o.border })}
            />
          </label>
          <label>
            Fill
            <input
              type="checkbox"
              checked={!!o.bg}
              onChange={() => update({ bg: o.bg ? undefined : "#ffffff" })}
            />
            {o.bg && (
              <input
                type="color"
                value={o.bg}
                onChange={(e) => update({ bg: e.target.value })}
              />
            )}
          </label>
        </>
      )}
      {o.kind === "Text" && o.mask && (
        <label>
          Mask color
          <input
            type="color"
            aria-label="Mask color"
            value={o.mask.color}
            onChange={(e) =>
              update({ mask: { ...o.mask!, color: e.target.value } })
            }
          />
        </label>
      )}
      {image ? (
        <>
          <p>
            Drag the right edge to stretch the width or the bottom edge to
            stretch the height.
          </p>
          <label>
            Lock corner ratio
            <input
              type="checkbox"
              checked={!!o.lock}
              onChange={() => update({ lock: !o.lock })}
            />
          </label>
        </>
      ) : (
        <>
          <label>
            Color
            <input
              type="color"
              value={o.color}
              onChange={(e) => update({ color: e.target.value })}
            />
          </label>
          <div className="flex gap-2">
            {["#222439", "#6355ed", "#ed4949", "#ffc928", "#29bb96"].map(
              (color) => (
                <button
                  title={color}
                  className="dot"
                  key={color}
                  style={{ background: color }}
                  onClick={() => update({ color })}
                />
              ),
            )}
          </div>
        </>
      )}
      {!text && !image && o.kind !== "Highlight" && (
        <label>
          Stroke
          <input
            type="range"
            min={1}
            max={25}
            value={o.line}
            onChange={(e) => update({ line: +e.target.value })}
          />
        </label>
      )}
      <label>
        Opacity
        <input
          type="range"
          min={0.05}
          step={0.05}
          max={1}
          value={o.opacity}
          onChange={(e) => update({ opacity: +e.target.value })}
        />
      </label>
    </>
  );
}
