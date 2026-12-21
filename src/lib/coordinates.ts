import { mobile } from "../mobile";
import type { Box, Page } from "../model";
export function screenPoint(
  p: Page,
  b: DOMRect,
  z: number,
  e: { clientX: number; clientY: number },
) {
  const x = (e.clientX - b.left) / z,
    y = (e.clientY - b.top) / z;
  return p.r === 90
    ? [y, p.h - x]
    : p.r === 180
      ? [p.w - x, p.h - y]
      : p.r === 270
        ? [p.w - y, x]
        : [x, y];
}
export function coordinates(p: Page, original = true) {
  const box = original && p.crop ? p.crop : { x: 0, y: 0, w: p.w, h: p.h };
  const s = box.w / p.w;
  return {
    s,
    X: (x: number) => box.x + x * s,
    Y: (y: number) => box.y + box.h - y * s,
    field: ([l, b, r, t]: number[]) => ({
      x: (Math.min(l, r) - box.x) / s,
      y: (box.y + box.h - Math.max(t, b)) / s,
      w: Math.abs(r - l) / s,
      h: Math.abs(t - b) / s,
    }),
  };
}
export function safeScale(w: number, h: number, z: number) {
  return Math.min(
    z,
    8192 / Math.max(w, h),
    Math.sqrt((mobile.matches ? 8980000 : 15980000) / (w * h)),
  );
}
