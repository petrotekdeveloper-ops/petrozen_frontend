import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

/**
 * Grouped list of insertable blocks. `activeIndex` is the keyboard-highlighted item.
 * Uses onMouseDown so clicking never takes focus away from the editor.
 */
export default function BlockMenu({ items, activeIndex = -1, onPick, onHover, className, style, emptyText = "No matching blocks" }) {
  const listRef = useRef(null);

  useEffect(() => {
    const el = listRef.current?.querySelector(`[data-index="${activeIndex}"]`);
    el?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  let lastGroup = null;
  return (
    <div
      ref={listRef}
      role="listbox"
      style={style}
      onMouseDown={(e) => e.preventDefault()}
      className={cn(
        "z-50 max-h-80 w-72 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-2xl shadow-slate-900/10",
        className,
      )}
    >
      {items.length === 0 ? <p className="px-3 py-2 text-sm text-slate-500">{emptyText}</p> : null}
      {items.map((item, i) => {
        const showGroup = item.group !== lastGroup;
        lastGroup = item.group;
        const Icon = item.icon;
        return (
          <div key={item.id}>
            {showGroup ? (
              <p className="px-2.5 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">{item.group}</p>
            ) : null}
            <button
              type="button"
              role="option"
              aria-selected={i === activeIndex}
              data-index={i}
              data-testid={`block-item-${item.id}`}
              onMouseDown={(e) => {
                e.preventDefault();
                onPick(item);
              }}
              onMouseEnter={() => onHover?.(i)}
              className={cn(
                "flex w-full items-center gap-3 rounded-lg px-2.5 py-1.5 text-left transition-colors",
                i === activeIndex ? "bg-primary/10" : "hover:bg-slate-50",
              )}
            >
              <span
                className={cn(
                  "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border bg-white",
                  i === activeIndex ? "border-primary/30 text-primary" : "border-slate-200 text-slate-600",
                )}
              >
                <Icon className="h-4 w-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-medium text-slate-800">{item.label}</span>
                <span className="block truncate text-xs text-slate-500">{item.hint}</span>
              </span>
            </button>
          </div>
        );
      })}
    </div>
  );
}
