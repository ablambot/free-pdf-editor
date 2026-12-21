import { useEffect, useState } from "react";
export const compact = matchMedia("(max-width:1023px)");
export const mobile = matchMedia("(max-width:1023px), (pointer:coarse)");
export function useMobileLayout() {
  const [small, set] = useState(compact.matches);
  useEffect(() => {
    const change = () => set(compact.matches);
    compact.addEventListener("change", change);
    const v = window.visualViewport,
      style = document.documentElement.style;
    let frame = 0;
    function sync() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const input = document.activeElement;
        const keyboard =
          v &&
          v.scale === 1 &&
          input instanceof HTMLElement &&
          input.matches("input,textarea,select");
        if (keyboard) {
          style.setProperty("--visible-height", v.height + "px");
          style.setProperty("--visible-top", v.offsetTop + "px");
          const rect = input.getBoundingClientRect();
          if (
            rect.bottom > v.offsetTop + v.height - 8 ||
            rect.top < v.offsetTop + 8
          )
            input.scrollIntoView({ block: "center", inline: "nearest" });
        } else {
          style.removeProperty("--visible-height");
          style.removeProperty("--visible-top");
        }
      });
    }
    v?.addEventListener("resize", sync);
    v?.addEventListener("scroll", sync);
    document.addEventListener("focusin", sync);
    document.addEventListener("focusout", sync);
    return () => {
      cancelAnimationFrame(frame);
      compact.removeEventListener("change", change);
      v?.removeEventListener("resize", sync);
      v?.removeEventListener("scroll", sync);
      document.removeEventListener("focusin", sync);
      document.removeEventListener("focusout", sync);
    };
  }, []);
  return small;
}
export function capture(el: Element, id: number) {
  try {
    el.setPointerCapture(id);
    return true;
  } catch {
    return false;
  }
}
// Keep the PDF type size and box dimensions while avoiding Safari focus zoom.
export function inputStyle(size: number, field?: { w: number; h: number }) {
  const ratio = mobile.matches && size < 16 ? Math.max(0.001, size / 16) : 1;
  if (ratio === 1) return { fontSize: size };
  return {
    fontSize: 16,
    transformOrigin: "top left",
    transform: "scale(" + ratio + ")",
    width: field ? field.w / ratio : 100 / ratio + "%",
    height: field ? field.h / ratio : 100 / ratio + "%",
  };
}
