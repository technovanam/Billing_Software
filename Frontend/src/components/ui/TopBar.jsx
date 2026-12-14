// Page top bar. The layout renders <TopBarSlot> at the top of the content
// area (flush with the sidebar's logo block); each page renders <TopBar> with
// its own title and buttons, which is placed into that slot. Outside a layout
// with a slot (e.g. a locked-account screen) the bar renders in place.
import { createContext, useContext, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft } from "lucide-react";

const SlotContext = createContext(undefined);

// `height` matches the sidebar's logo block of the layout using it.
export function TopBarSlot({ className = "", children }) {
  const [slot, setSlot] = useState(null);
  return (
    <SlotContext.Provider value={slot}>
      <div ref={setSlot} className={`sticky top-0 z-30 ${className}`} />
      {children}
    </SlotContext.Provider>
  );
}

export default function TopBar({ title, subtitle, onBack, backLabel = "Back", actions }) {
  const slot = useContext(SlotContext);
  const bar = (
    <header className="flex min-h-[var(--topbar-h,84px)] flex-col justify-center gap-3 border-b border-slate-200 bg-white/95 px-6 py-3 backdrop-blur sm:flex-row sm:items-center sm:justify-between lg:px-10">
      <div className="flex min-w-0 items-center gap-3">
        {onBack && (
          <button type="button" onClick={onBack} className="-ml-2 shrink-0 rounded-lg p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900" aria-label={backLabel} title={backLabel}>
            <ArrowLeft className="h-5 w-5" />
          </button>
        )}
        <div className="min-w-0">
          <h1 className="text-lg font-bold leading-7 text-slate-900">{title}</h1>
          {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 sm:justify-end">{actions}</div>}
    </header>
  );
  // undefined: no layout slot at all -> render in place. null: slot not mounted yet.
  if (slot === undefined) return bar;
  return slot ? createPortal(bar, slot) : null;
}
