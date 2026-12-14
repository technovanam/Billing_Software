// Drop-in replacement for <select>: takes the same props and <option> /
// <optgroup> children, and calls onChange with an event-like object whose
// target.value is the chosen option's value as a string (like the native one).
// The list is our own styled panel with keyboard support and a search box for
// long lists.
import { Children, Fragment, isValidElement, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import Popover from "./Popover";

const textOf = (node) => {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement(node)) return textOf(node.props.children);
  return "";
};

// Flatten <option>/<optgroup>/fragments/arrays into a plain list.
function parseOptions(children, group = "", groupDisabled = false, out = []) {
  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return;
    if (child.type === Fragment) return parseOptions(child.props.children, group, groupDisabled, out);
    if (child.type === "optgroup") return parseOptions(child.props.children, child.props.label || "", groupDisabled || !!child.props.disabled, out);
    if (child.type === "option") {
      const label = textOf(child.props.children) || String(child.props.label ?? "");
      out.push({ value: String(child.props.value ?? label), label, disabled: groupDisabled || !!child.props.disabled, hidden: !!child.props.hidden, group });
    }
  });
  return out;
}

const SEARCH_AT = 8;

export default function Select({ value, defaultValue, onChange, children, className = "", disabled = false, required = false, name, id, placeholder, onBlur, onFocus, style, title, multiple: _multiple, size: _size, ...rest }) {
  const options = useMemo(() => parseOptions(children), [children]);
  const controlled = value !== undefined;
  const [inner, setInner] = useState(defaultValue !== undefined ? String(defaultValue) : undefined);
  const current = controlled ? (value == null ? "" : String(value)) : inner;
  // Like the browser: an unmatched value shows the first option.
  const selected = options.find((o) => o.value === current) ?? (current === undefined || !placeholder ? options.find((o) => !o.hidden) : undefined);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(-1);
  const btnRef = useRef(null);
  const listRef = useRef(null);
  const searchRef = useRef(null);
  const typeahead = useRef({ text: "", at: 0 });
  const listId = useId();

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return options.filter((o) => !o.hidden && (!q || o.label.toLowerCase().includes(q) || o.group.toLowerCase().includes(q)));
  }, [options, query]);
  const showSearch = options.length > SEARCH_AT;

  const close = useCallback((refocus = true) => {
    setOpen(false);
    setQuery("");
    if (refocus) btnRef.current?.focus();
  }, []);

  const openList = () => {
    if (disabled) return;
    setOpen(true);
    const i = options.filter((o) => !o.hidden).findIndex((o) => o.value === selected?.value);
    setActive(i);
  };

  const choose = (opt) => {
    if (!opt || opt.disabled) return;
    if (!controlled) setInner(opt.value);
    if (opt.value !== current) {
      const target = { value: opt.value, name, id, type: "select-one" };
      onChange?.({ target, currentTarget: target, preventDefault() {}, stopPropagation() {}, persist() {} });
    }
    close();
  };

  const move = (dir) => {
    if (!visible.length) return;
    let i = active;
    for (let step = 0; step < visible.length; step++) {
      i = (i + dir + visible.length) % visible.length;
      if (!visible[i].disabled) break;
    }
    setActive(i);
  };

  useEffect(() => {
    if (open && showSearch) requestAnimationFrame(() => searchRef.current?.focus());
    else if (open) requestAnimationFrame(() => listRef.current?.focus());
  }, [open, showSearch]);

  useEffect(() => {
    if (!open || active < 0) return;
    listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  const onListKey = (e) => {
    if (e.key === "ArrowDown") (e.preventDefault(), move(1));
    else if (e.key === "ArrowUp") (e.preventDefault(), move(-1));
    else if (e.key === "Home") (e.preventDefault(), setActive(0));
    else if (e.key === "End") (e.preventDefault(), setActive(visible.length - 1));
    else if (e.key === "Enter") {
      e.preventDefault();
      e.stopPropagation();
      choose(visible[active] ?? (visible.length === 1 ? visible[0] : undefined));
    } else if (e.key === "Escape") (e.preventDefault(), e.stopPropagation(), close());
    else if (e.key === "Tab") close(false);
    else if (!showSearch && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const t = typeahead.current;
      t.text = Date.now() - t.at > 700 ? e.key.toLowerCase() : t.text + e.key.toLowerCase();
      t.at = Date.now();
      const i = visible.findIndex((o) => !o.disabled && o.label.toLowerCase().startsWith(t.text));
      if (i >= 0) setActive(i);
    }
  };

  const onButtonKey = (e) => {
    if (open) return;
    if (["ArrowDown", "ArrowUp", " ", "Enter"].includes(e.key) || (e.altKey && e.key === "ArrowDown")) {
      e.preventDefault();
      openList();
    } else if (e.key.length === 1 && /\S/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
      // Typing on a closed list opens it with the search pre-filled (or jumps for short lists).
      e.preventDefault();
      openList();
      if (showSearch) setQuery(e.key);
      else {
        const i = options.filter((o) => !o.hidden).findIndex((o) => !o.disabled && o.label.toLowerCase().startsWith(e.key.toLowerCase()));
        if (i >= 0) setActive(i);
      }
    }
  };

  let lastGroup = null;
  const label = selected?.label ?? placeholder ?? "";
  const muted = !selected || selected.value === "";

  return (
    <>
      <button
        {...rest}
        ref={btnRef}
        id={id}
        type="button"
        title={title}
        style={style}
        disabled={disabled}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-required={required || undefined}
        data-form-field="true"
        data-autocomplete-open={open ? "true" : undefined}
        onClick={() => (open ? close() : openList())}
        onKeyDown={onButtonKey}
        onFocus={onFocus}
        onBlur={onBlur}
        className={`relative text-left cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/30 ${className}`}
      >
        <span className="flex w-full min-w-0 items-center justify-between gap-2">
          <span className={`truncate ${muted ? "text-slate-500" : ""}`}>{label || " "}</span>
          <ChevronDown size={15} className={`shrink-0 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
        </span>
      </button>
      {(name || required) && (
        <input
          tabIndex={-1}
          aria-hidden="true"
          name={name}
          required={required}
          value={selected && !selected.disabled ? selected.value : ""}
          onChange={() => {}}
          onInvalid={() => btnRef.current?.focus()}
          className="pointer-events-none absolute h-px w-px opacity-0"
        />
      )}
      <Popover anchorRef={btnRef} open={open} onClose={() => close(false)} minWidth={180} className="overflow-hidden">
        {showSearch && (
          <div className="flex items-center gap-2 border-b border-slate-100 px-3 py-2">
            <Search size={14} className="shrink-0 text-slate-400" />
            <input
              ref={searchRef}
              value={query}
              data-autocomplete-open="true"
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
              onKeyDown={onListKey}
              placeholder="Search…"
              className="w-full bg-transparent text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none"
            />
          </div>
        )}
        <ul ref={listRef} id={listId} role="listbox" tabIndex={-1} onKeyDown={onListKey} className="max-h-64 overflow-y-auto py-1 focus:outline-none">
          {visible.length === 0 && <li className="px-3 py-2 text-sm text-slate-400">No matches</li>}
          {visible.map((o, i) => {
            const header = o.group && o.group !== lastGroup ? o.group : null;
            lastGroup = o.group;
            const isSel = o.value === selected?.value;
            return (
              <Fragment key={`${o.group}|${o.value}|${i}`}>
                {header && <li className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{header}</li>}
                <li
                  role="option"
                  aria-selected={isSel}
                  aria-disabled={o.disabled || undefined}
                  data-index={i}
                  data-value={o.value}
                  onMouseEnter={() => !o.disabled && setActive(i)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => choose(o)}
                  className={`mx-1 flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm ${o.group ? "pl-5" : ""} ${
                    o.disabled ? "cursor-default text-slate-300" : i === active ? "bg-blue-50 text-blue-700" : "text-slate-700"
                  } ${isSel && !o.disabled ? "font-semibold text-blue-700" : ""}`}
                >
                  <span className="truncate">{o.label || " "}</span>
                  {isSel && !o.disabled && <Check size={14} className="shrink-0 text-blue-600" />}
                </li>
              </Fragment>
            );
          })}
        </ul>
      </Popover>
    </>
  );
}
