// Drop-in replacement for <input type="date" | "month" | "datetime-local">.
// Values stay in the browser formats (YYYY-MM-DD, YYYY-MM, YYYY-MM-DDTHH:mm)
// and onChange receives an event-like object, so callers need no changes.
// Dates can be typed Tally style (8, 8-10, 8/10/26, 08-10-2026, 2026-10-08)
// or picked from our own calendar.
import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import Popover from "./Popover";
import { MONTHS, formatDate, key, pad, parseTyped, todayKey } from "../../utils/dateText.js";

const DAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];


// Complete typed dates are applied as you type (like the native control).
const isComplete = (s, kind) => (kind === "month" ? /^\d{4}-\d{2}$|^[a-z]{3,}\s*\d{4}$/i.test(s.trim()) : /^\d{4}-\d{2}-\d{2}$|^\d{1,2}[/.\s-]\S+[/.\s-]\d{4}$/i.test(s.trim()));

function splitClasses(className) {
  const outer = [];
  const inner = [];
  for (const c of className.split(/\s+/).filter(Boolean)) {
    const base = c.replace(/^([a-z0-9]+:)+/, "");
    if (/^-?(w-|min-w-|max-w-|flex-1|flex-none|flex-auto|grow|shrink|basis-|col-|row-|self-|order-|m[trblxy]?-|hidden$|block$|inline-block$)/.test(base)) outer.push(c);
    else inner.push(c);
  }
  return { outer: outer.join(" "), inner: inner.join(" ") };
}

function Calendar({ value, min, max, onPick }) {
  const initial = value || (max && todayKey() > max ? max : min && todayKey() < min ? min : todayKey());
  const [view, setView] = useState({ y: +initial.slice(0, 4), m: +initial.slice(5, 7) - 1 });
  const [mode, setMode] = useState("days");
  const [cursor, setCursor] = useState(initial.slice(0, 10));
  const gridRef = useRef(null);
  const out = (k) => (min && k < min.slice(0, 10)) || (max && k > max.slice(0, 10));

  useEffect(() => {
    if (mode === "days") gridRef.current?.focus();
  }, [mode]);

  const cells = useMemo(() => {
    const first = new Date(view.y, view.m, 1);
    const lead = (first.getDay() + 6) % 7;
    const days = new Date(view.y, view.m + 1, 0).getDate();
    const list = [];
    for (let i = 0; i < lead; i++) list.push(null);
    for (let d = 1; d <= days; d++) list.push(d);
    return list;
  }, [view]);

  const shift = (months) => setView((v) => {
    const t = new Date(v.y, v.m + months, 1);
    return { y: t.getFullYear(), m: t.getMonth() };
  });

  const moveCursor = (days) => {
    const [y, m, d] = cursor.split("-").map(Number);
    const t = new Date(y, m - 1, d + days);
    const k = key(t.getFullYear(), t.getMonth(), t.getDate());
    setCursor(k);
    setView({ y: t.getFullYear(), m: t.getMonth() });
  };

  const onKey = (e) => {
    const map = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (map[e.key]) {
      e.preventDefault();
      moveCursor(map[e.key]);
    } else if (e.key === "PageUp" || e.key === "PageDown") {
      e.preventDefault();
      const [y, m, d] = cursor.split("-").map(Number);
      const t = new Date(y, m - 1 + (e.key === "PageUp" ? -1 : 1), 1);
      const k = key(t.getFullYear(), t.getMonth(), Math.min(d, new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate()));
      setCursor(k);
      setView({ y: t.getFullYear(), m: t.getMonth() });
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      e.stopPropagation();
      if (!out(cursor)) onPick(cursor);
    }
  };

  const today = todayKey();
  return (
    <div className="w-72 p-3 select-none">
      <div className="mb-2 flex items-center justify-between">
        <button type="button" tabIndex={-1} onClick={() => (mode === "days" ? shift(-1) : setView((v) => ({ ...v, y: v.y - (mode === "years" ? 12 : 1) })))} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800" aria-label="Previous">
          <ChevronLeft size={16} />
        </button>
        <button type="button" tabIndex={-1} onClick={() => setMode(mode === "days" ? "months" : mode === "months" ? "years" : "days")} className="rounded-lg px-2 py-1 text-sm font-semibold text-slate-800 hover:bg-slate-100">
          {mode === "days" ? `${MONTHS[view.m]} ${view.y}` : mode === "months" ? view.y : `${view.y - 5} – ${view.y + 6}`}
        </button>
        <button type="button" tabIndex={-1} onClick={() => (mode === "days" ? shift(1) : setView((v) => ({ ...v, y: v.y + (mode === "years" ? 12 : 1) })))} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800" aria-label="Next">
          <ChevronRight size={16} />
        </button>
      </div>

      {mode === "days" && (
        <div ref={gridRef} tabIndex={0} onKeyDown={onKey} className="focus:outline-none">
          <div className="mb-1 grid grid-cols-7 text-center text-[11px] font-semibold uppercase text-slate-400">
            {DAYS.map((d) => (
              <div key={d} className="py-1">{d}</div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-0.5">
            {cells.map((d, i) => {
              if (!d) return <div key={`e${i}`} />;
              const k = key(view.y, view.m, d);
              const sel = value && value.slice(0, 10) === k;
              const disabled = out(k);
              return (
                <button
                  key={k}
                  type="button"
                  tabIndex={-1}
                  disabled={disabled}
                  onClick={() => onPick(k)}
                  className={`h-9 rounded-lg text-sm transition-colors ${
                    sel ? "bg-blue-600 font-semibold text-white" : disabled ? "cursor-not-allowed text-slate-300" : "text-slate-700 hover:bg-blue-50 hover:text-blue-700"
                  } ${!sel && k === today ? "font-semibold text-blue-600 ring-1 ring-inset ring-blue-200" : ""} ${!sel && k === cursor ? "bg-slate-100" : ""}`}
                >
                  {d}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {mode === "months" && (
        <div className="grid grid-cols-3 gap-1">
          {MONTHS.map((name, m) => (
            <button key={name} type="button" tabIndex={-1} onClick={() => (setView((v) => ({ ...v, m })), setMode("days"))} className={`rounded-lg py-2.5 text-sm ${view.m === m ? "bg-blue-600 font-semibold text-white" : "text-slate-700 hover:bg-blue-50 hover:text-blue-700"}`}>
              {name}
            </button>
          ))}
        </div>
      )}

      {mode === "years" && (
        <div className="grid grid-cols-3 gap-1">
          {Array.from({ length: 12 }, (_, i) => view.y - 5 + i).map((y) => (
            <button key={y} type="button" tabIndex={-1} onClick={() => (setView((v) => ({ ...v, y })), setMode("months"))} className={`rounded-lg py-2.5 text-sm ${view.y === y ? "bg-blue-600 font-semibold text-white" : "text-slate-700 hover:bg-blue-50 hover:text-blue-700"}`}>
              {y}
            </button>
          ))}
        </div>
      )}

      <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2">
        <button type="button" tabIndex={-1} onClick={() => onPick("")} className="rounded-lg px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100">
          Clear
        </button>
        <button type="button" tabIndex={-1} disabled={out(today)} onClick={() => onPick(today)} className="rounded-lg px-2 py-1 text-xs font-semibold text-blue-600 hover:bg-blue-50 disabled:text-slate-300">
          Today
        </button>
      </div>
    </div>
  );
}

function MonthGrid({ value, min, max, onPick }) {
  const now = todayKey().slice(0, 7);
  const [y, setY] = useState(+(value || now).slice(0, 4));
  const out = (k) => (min && k < min.slice(0, 7)) || (max && k > max.slice(0, 7));
  return (
    <div className="w-64 p-3 select-none">
      <div className="mb-2 flex items-center justify-between">
        <button type="button" tabIndex={-1} onClick={() => setY(y - 1)} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" aria-label="Previous year">
          <ChevronLeft size={16} />
        </button>
        <span className="text-sm font-semibold text-slate-800">{y}</span>
        <button type="button" tabIndex={-1} onClick={() => setY(y + 1)} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" aria-label="Next year">
          <ChevronRight size={16} />
        </button>
      </div>
      <div className="grid grid-cols-3 gap-1">
        {MONTHS.map((name, m) => {
          const k = `${y}-${pad(m + 1)}`;
          return (
            <button key={k} type="button" tabIndex={-1} disabled={out(k)} onClick={() => onPick(k)} className={`rounded-lg py-2.5 text-sm ${value === k ? "bg-blue-600 font-semibold text-white" : out(k) ? "text-slate-300" : `text-slate-700 hover:bg-blue-50 hover:text-blue-700 ${k === now ? "font-semibold text-blue-600" : ""}`}`}>
              {name}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function TimeField({ value, onCommit }) {
  const [t, setT] = useState(value);
  useEffect(() => setT(value), [value]);
  return (
    <input
      value={t}
      placeholder="HH:MM"
      inputMode="numeric"
      maxLength={5}
      onChange={(e) => {
        const v = e.target.value.replace(/[^\d:]/g, "");
        setT(v);
        const m = v.match(/^(\d{1,2}):?(\d{2})$/);
        if (m && +m[1] < 24 && +m[2] < 60) onCommit(`${pad(m[1])}:${m[2]}`);
      }}
      className="w-20 rounded-lg border border-slate-200 px-2 py-1 text-sm focus:border-blue-500 focus:outline-none"
    />
  );
}

export default function DateInput({ type = "date", value, defaultValue, onChange, className = "", disabled = false, readOnly = false, required = false, name, id, min, max, placeholder, onBlur, onFocus, onKeyDown, style, ...rest }) {
  const kind = type === "month" || type === "datetime-local" ? type : "date";
  const controlled = value !== undefined;
  const [inner, setInner] = useState(defaultValue || "");
  const current = (controlled ? value : inner) || "";
  const [text, setText] = useState(null); // null = not editing
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const inputRef = useRef(null);
  const { outer, inner: innerClass } = useMemo(() => splitClasses(className), [className]);
  const datePart = kind === "datetime-local" ? current.slice(0, 10) : current;
  const timePart = kind === "datetime-local" ? current.slice(11, 16) : "";

  const emit = (v) => {
    if (v === current) return;
    if (!controlled) setInner(v);
    const target = { value: v, name, id, type: kind };
    onChange?.({ target, currentTarget: target, preventDefault() {}, stopPropagation() {}, persist() {} });
  };

  const inRange = (v) => !v || ((!min || v >= min.slice(0, v.length)) && (!max || v <= max.slice(0, v.length)));
  const withTime = (d, t = timePart) => (kind === "datetime-local" && d ? `${d}T${t || "00:00"}` : d);

  const commitText = () => {
    if (text === null) return;
    const parsed = parseTyped(text, kind === "month" ? "month" : "date");
    if (parsed !== null && inRange(parsed)) emit(withTime(parsed));
    setText(null);
  };

  const pick = (v) => {
    emit(withTime(v));
    setText(null);
    if (kind !== "datetime-local" || !v) {
      setOpen(false);
      inputRef.current?.focus();
    }
  };

  const shown = text !== null ? text : formatDate(current, kind);

  return (
    <div ref={wrapRef} className={`relative ${outer || "inline-block"}`}>
      <input
        {...rest}
        ref={inputRef}
        id={id}
        type="text"
        inputMode={kind === "month" ? "text" : "numeric"}
        autoComplete="off"
        disabled={disabled}
        readOnly={readOnly}
        required={required}
        name={name ? `${name}__display` : undefined}
        style={style}
        value={shown}
        placeholder={placeholder || (kind === "month" ? "Mon YYYY" : "DD-MM-YYYY")}
        data-autocomplete-open={open ? "true" : undefined}
        onFocus={(e) => onFocus?.(e)}
        onClick={() => !disabled && !readOnly && setOpen(true)}
        onChange={(e) => {
          const s = e.target.value;
          setText(s);
          if (!s) return emit("");
          if (isComplete(s, kind)) {
            const parsed = parseTyped(s, kind === "month" ? "month" : "date");
            if (parsed && inRange(parsed)) emit(withTime(parsed));
          }
        }}
        onBlur={(e) => {
          commitText();
          onBlur?.(e);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            if (text !== null) {
              e.preventDefault();
              commitText();
            }
            setOpen(false);
          } else if (e.key === "Escape") {
            setText(null);
            setOpen(false);
          } else if (e.key === "ArrowDown" && (e.altKey || !open)) {
            e.preventDefault();
            setOpen(true);
          } else if (e.key === "Tab") setOpen(false);
          onKeyDown?.(e);
        }}
        className={`w-full pr-9 ${innerClass} ${disabled ? "cursor-not-allowed opacity-60" : ""}`}
      />
      <button
        type="button"
        tabIndex={-1}
        disabled={disabled || readOnly}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          setOpen((o) => !o);
          inputRef.current?.focus();
        }}
        className="absolute inset-y-0 right-0 flex items-center px-2.5 text-slate-400 hover:text-blue-600 disabled:hover:text-slate-400"
        aria-label="Open calendar"
      >
        <CalendarDays size={16} />
      </button>
      {name && <input type="hidden" name={name} value={current} />}
      <Popover anchorRef={wrapRef} open={open} onClose={() => setOpen(false)} matchWidth={false}>
        {kind === "month" ? (
          <MonthGrid value={current} min={min} max={max} onPick={pick} />
        ) : (
          <>
            <Calendar value={datePart} min={min} max={max} onPick={pick} />
            {kind === "datetime-local" && (
              <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-3 py-2">
                <span className="text-xs font-medium text-slate-500">Time</span>
                <TimeField value={timePart} onCommit={(t) => emit(withTime(datePart || todayKey(), t))} />
                <button type="button" onClick={() => setOpen(false)} className="rounded-lg bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700">
                  Done
                </button>
              </div>
            )}
          </>
        )}
      </Popover>
    </div>
  );
}
