import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';
import { Popover } from './popover';
import { Input } from './input';
import { cn } from '../utils';

export interface SelectOption {
  value: string;
  label: string;
  shortLabel?: string;
  description?: string;
  group?: string;
  badge?: string;
}

export interface SelectGroup {
  id: string;
  label: string;
}

export interface SelectProps {
  value: string;
  onValueChange: (val: string) => void;
  options: SelectOption[];
  groups?: SelectGroup[];
  placeholder?: string;
  searchPlaceholder?: string;
  searchable?: boolean;
  emptyText?: string;
  ariaLabel?: string;
  popoverWidth?: number;
  className?: string;
  triggerProps?: Record<string, string | undefined>;
}

function fold(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

/**
 * Accessible Portal Combobox / Select matching Hexline Obsidian & Gold tokens.
 * Replaces native <select> everywhere with zero OS blue highlight, dark scrollbars,
 * instant diacritic-insensitive search, category headers, keyboard arrows + Enter + Esc.
 */
export function Select({
  value,
  onValueChange,
  options,
  groups,
  placeholder = 'Select...',
  searchPlaceholder = 'Search...',
  searchable = true,
  emptyText = 'No matches',
  ariaLabel,
  popoverWidth = 340,
  className,
  triggerProps,
}: SelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);

  const selected = useMemo(
    () => options.find((o) => o.value === value) ?? null,
    [options, value],
  );

  const filtered = useMemo(() => {
    const q = fold(query.trim());
    if (!q) return options;
    return options.filter((o) =>
      fold(`${o.label} ${o.shortLabel ?? ''} ${o.description ?? ''} ${o.group ?? ''}`).includes(q),
    );
  }, [options, query]);

  const flatVisible = useMemo(() => {
    if (!groups || groups.length === 0) return filtered;
    const out: SelectOption[] = [];
    for (const g of groups) {
      for (const o of filtered) {
        if (o.group === g.id) out.push(o);
      }
    }
    for (const o of filtered) {
      if (!o.group || !groups.some((g) => g.id === o.group)) out.push(o);
    }
    return out;
  }, [filtered, groups]);

  useEffect(() => {
    if (open) {
      setQuery('');
      const idx = flatVisible.findIndex((o) => o.value === value);
      setActiveIdx(idx >= 0 ? idx : 0);
      if (searchable) {
        requestAnimationFrame(() => searchRef.current?.focus());
      }
    }
  }, [open]);

  useEffect(() => {
    setActiveIdx((prev) => (flatVisible.length === 0 ? 0 : Math.min(prev, flatVisible.length - 1)));
  }, [flatVisible.length]);

  const pickOption = (opt: SelectOption) => {
    onValueChange(opt.value);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (flatVisible.length > 0) setActiveIdx((i) => (i + 1) % flatVisible.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (flatVisible.length > 0) setActiveIdx((i) => (i - 1 + flatVisible.length) % flatVisible.length);
    } else if (e.key === 'Enter' && flatVisible[activeIdx]) {
      e.preventDefault();
      pickOption(flatVisible[activeIdx]);
    }
  };

  const renderGroupRows = () => {
    if (flatVisible.length === 0) {
      return <div className="px-2.5 py-4 text-center ui-text-xs text-ink-muted">{emptyText}</div>;
    }

    if (!groups || groups.length === 0) {
      return flatVisible.map((opt, idx) => (
        <OptionRow
          key={opt.value}
          opt={opt}
          selected={opt.value === value}
          active={idx === activeIdx}
          onHover={() => setActiveIdx(idx)}
          onPick={() => pickOption(opt)}
        />
      ));
    }

    let cursor = 0;
    return groups.map((g) => {
      const items = flatVisible.filter((o) => o.group === g.id);
      if (items.length === 0) return null;
      return (
        <div key={g.id} className="space-y-0.5">
          <div className="px-2 pt-2 pb-0.5 text-[10px] font-mono uppercase tracking-wider text-amber-accent/85">
            {g.label}
          </div>
          {items.map((opt) => {
            const idx = cursor++;
            return (
              <OptionRow
                key={opt.value}
                opt={opt}
                selected={opt.value === value}
                active={idx === activeIdx}
                onHover={() => setActiveIdx(idx)}
                onPick={() => pickOption(opt)}
              />
            );
          })}
        </div>
      );
    });
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={cn(
          'ui-btn justify-between gap-1.5 px-2 rounded border border-border bg-canvas text-ink font-mono hover:border-amber-border focus:outline-none focus-visible:ring-1 focus-visible:ring-amber-400/70 transition-colors duration-100 cursor-pointer',
          open && 'border-amber-accent bg-elevated',
          className,
        )}
        {...triggerProps}
      >
        <span className="truncate">{selected?.shortLabel ?? selected?.label ?? placeholder}</span>
        <ChevronDown
          className={cn('w-3.5 h-3.5 text-ink-muted shrink-0 transition-transform duration-150', open && 'rotate-180 text-amber-accent')}
          strokeWidth={1.75}
        />
      </button>

      <Popover
        open={open}
        onClose={() => setOpen(false)}
        triggerRef={triggerRef}
        width={popoverWidth}
        maxHeight={420}
        align="left"
        role="listbox"
        zIndex={90}
        className="p-1.5 space-y-1"
      >
        {searchable && (
          <div className="relative sticky top-0 bg-elevated pb-1 z-10" onKeyDown={handleKeyDown}>
            <Search className="w-3.5 h-3.5 text-ink-muted absolute left-2 top-1/2 -translate-y-1/2 -mt-0.5 pointer-events-none" strokeWidth={1.75} />
            <Input
              ref={searchRef}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActiveIdx(0);
              }}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              className="pl-7 h-8"
            />
          </div>
        )}
        <div className="space-y-0.5" onKeyDown={handleKeyDown}>
          {renderGroupRows()}
        </div>
      </Popover>
    </>
  );
}

function OptionRow({
  opt,
  selected,
  active,
  onHover,
  onPick,
}: {
  opt: SelectOption;
  selected: boolean;
  active: boolean;
  onHover: () => void;
  onPick: () => void;
}) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={selected}
      data-select-option={opt.value}
      onMouseEnter={onHover}
      onClick={onPick}
      className={cn(
        'w-full text-left px-2 py-1.5 rounded border transition-colors duration-75 cursor-pointer flex items-start justify-between gap-2',
        selected
          ? 'border-amber-border bg-amber-soft/65 text-ink'
          : active
            ? 'border-border-strong bg-surface text-ink'
            : 'border-transparent hover:bg-surface/80 text-ink-secondary',
      )}
    >
      <div className="min-w-0 space-y-0.5">
        <div className="flex items-center gap-1.5">
          <span className={cn('text-xs font-medium leading-tight', selected && 'text-amber-accent font-semibold')}>
            {opt.label}
          </span>
          {opt.badge && (
            <span className="px-1 py-0 text-[10px] font-mono rounded border border-ok/40 bg-ok-soft text-ok">
              {opt.badge}
            </span>
          )}
        </div>
        {opt.description && (
          <div className="text-[11px] text-ink-muted leading-snug">{opt.description}</div>
        )}
      </div>
      {selected && <Check className="w-3.5 h-3.5 text-amber-accent shrink-0 mt-0.5" strokeWidth={2.2} />}
    </button>
  );
}
