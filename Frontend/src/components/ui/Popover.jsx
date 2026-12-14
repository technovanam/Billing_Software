// Floating panel anchored to a trigger element. Rendered in a portal so it is
// never clipped by tables, cards or modals, and flips above the trigger when
// there is no room below.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export default function Popover({ anchorRef, open, onClose, children, minWidth = 0, matchWidth = true, className = "" }) {
  const panelRef = useRef(null);
  const [pos, setPos] = useState(null);

  useLayoutEffect(() => {
    if (!open) return undefined;
    const place = () => {
      const a = anchorRef.current;
      const p = panelRef.current;
      if (!a || !p) return;
      const r = a.getBoundingClientRect();
      const h = p.offsetHeight;
      const w = Math.max(matchWidth ? r.width : 0, minWidth, p.offsetWidth);
      const below = window.innerHeight - r.bottom;
      const top = below < h + 8 && r.top > below ? Math.max(8, r.top - h - 4) : r.bottom + 4;
      const left = Math.min(Math.max(8, r.left), window.innerWidth - Math.min(w, window.innerWidth - 16) - 8);
      setPos({ top, left, width: matchWidth ? Math.max(r.width, minWidth) : undefined });
    };
    place();
    // Re-place once the panel has its real size.
    const raf = requestAnimationFrame(place);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, anchorRef, minWidth, matchWidth]);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (panelRef.current?.contains(e.target) || anchorRef.current?.contains(e.target)) return;
      onClose?.();
    };
    document.addEventListener("mousedown", onDown, true);
    document.addEventListener("touchstart", onDown, true);
    return () => {
      document.removeEventListener("mousedown", onDown, true);
      document.removeEventListener("touchstart", onDown, true);
    };
  }, [open, onClose, anchorRef]);

  if (!open) return null;
  return createPortal(
    <div
      ref={panelRef}
      data-lenis-prevent
      style={{ position: "fixed", top: pos?.top ?? -9999, left: pos?.left ?? -9999, width: pos?.width, visibility: pos ? "visible" : "hidden" }}
      className={`z-[10050] rounded-xl border border-slate-200 bg-white shadow-xl shadow-slate-900/10 ring-1 ring-black/5 ${className}`}
    >
      {children}
    </div>,
    document.body,
  );
}
