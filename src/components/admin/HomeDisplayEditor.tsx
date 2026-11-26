import { useEffect, useId, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, GripVertical, Plus, X } from 'lucide-react';
import { HOME_DISPLAY_LIMITS } from '../../lib/homeDisplay';
import type { HomeDisplaySection, SiteSettings } from '../../lib/types';

export type HomeDisplayChoices = Record<HomeDisplaySection, { id: string; label: string }[]>;

const sections = [
  ['articles', '文章'],
  ['projects', '项目'],
  ['friends', '友链'],
] as const;

function HomeDisplayPicker({ label, items, full, onPick }: {
  label: string;
  items: HomeDisplayChoices[HomeDisplaySection];
  full: boolean;
  onPick: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const disabled = full || !items.length;

  useEffect(() => {
    if (!open) return;
    const dismissOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !container.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', dismissOutside);
    return () => document.removeEventListener('pointerdown', dismissOutside);
  }, [open]);

  return (
    <div
      ref={container}
      className="relative"
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={event => {
        if (event.key !== 'Escape' || !open) return;
        event.preventDefault();
        setOpen(false);
        trigger.current?.focus();
      }}
    >
      <button
        ref={trigger}
        type="button"
        aria-expanded={open && !disabled}
        aria-controls={open && !disabled ? menuId : undefined}
        disabled={disabled}
        onClick={() => setOpen(value => !value)}
        className={`flex h-8 w-full items-center gap-2 rounded-md border px-2.5 text-left text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--accent)] disabled:cursor-default disabled:opacity-50 ${open && !disabled ? 'border-[var(--accent)]/60 bg-[var(--bg-active)] text-[var(--accent)]' : 'border-[var(--border)] bg-[var(--bg-card)] text-[var(--ink)] enabled:hover:border-[var(--accent)]/70'}`}
      >
        <Plus className="size-3.5 shrink-0 text-[var(--accent)]" aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate">{full ? '位置已满' : items.length ? `添加${label}` : '暂无可添加内容'}</span>
        <ChevronDown aria-hidden="true" className={`size-3.5 shrink-0 text-[var(--ink-muted)] transition-transform ${open && !disabled ? 'rotate-180' : ''}`} />
      </button>
      {open && !disabled && (
        <div
          id={menuId}
          role="group"
          aria-label={`可添加的${label}`}
          className="absolute inset-x-0 top-full z-50 mt-1.5 max-h-56 space-y-0.5 overflow-y-auto overscroll-contain rounded-lg border border-[var(--border-strong)] bg-[var(--bg-overlay)] p-1 shadow-lg backdrop-blur-xl"
        >
          {items.map(item => (
            <button
              key={item.id}
              type="button"
              title={item.label}
              onClick={() => {
                setOpen(false);
                trigger.current?.focus();
                onPick(item.id);
              }}
              className="block w-full truncate rounded-md px-2.5 py-2 text-left text-xs text-[var(--ink)] transition-colors hover:bg-[var(--accent)]/12 hover:text-[var(--accent)] focus-visible:bg-[var(--accent)]/12 focus-visible:text-[var(--accent)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--accent)]"
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function HomeDisplayEditor({ choices, selection, onChange }: {
  choices: HomeDisplayChoices;
  selection: SiteSettings['homeSelection'];
  onChange: (section: HomeDisplaySection, ids: string[]) => void;
}) {
  const dragged = useRef<{ section: HomeDisplaySection; index: number } | null>(null);
  const rowButton = 'grid size-7 shrink-0 place-items-center rounded-md text-[var(--ink-muted)] hover:bg-[var(--bg-active)] hover:text-[var(--accent)] disabled:opacity-35';

  return (
    <section className="rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-4 sm:p-5 lg:col-span-12">
      <h3 className="text-sm font-semibold text-[var(--ink)]">首页陈列</h3>
      <p className="mt-1 text-xs text-[var(--ink-muted)]">首页只展示已添加的内容，按列表顺序排列。第一篇文章为横版卡。</p>
      <div className="mt-4 grid gap-3 md:grid-cols-3">
        {sections.map(([section, label]) => {
          const selected = (selection?.[section] ?? []).filter(id => choices[section].some(item => item.id === id));
          const remaining = choices[section].filter(item => !selected.includes(item.id));
          const limit = HOME_DISPLAY_LIMITS[section];
          const move = (from: number, to: number) => {
            if (from === to || from < 0 || to < 0 || from >= selected.length || to >= selected.length) return;
            const next = [...selected];
            next.splice(to, 0, next.splice(from, 1)[0]);
            onChange(section, next);
          };
          return (
            <div key={section} className="min-w-0 space-y-2 rounded-md border border-[var(--border)] p-3">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-semibold text-[var(--ink)]">{label} <span className="ml-1 font-normal tabular-nums text-[var(--ink-muted)]">{selected.length}/{limit}</span></h4>
                {selected.length > 0 && (
                  <button type="button" onClick={() => onChange(section, [])} className="text-[11px] text-[var(--ink-muted)] hover:text-[var(--accent)]">
                    清空已选
                  </button>
                )}
              </div>
              <HomeDisplayPicker
                label={label}
                items={remaining}
                full={selected.length >= limit}
                onPick={id => onChange(section, [...selected, id])}
              />
              {selected.length > 0 && (
                <ol className="space-y-1">
                  {selected.map((id, index) => {
                    const title = choices[section].find(item => item.id === id)?.label;
                    return (
                      <li
                        key={id}
                        onDragOver={event => { if (dragged.current?.section === section) event.preventDefault(); }}
                        onDrop={event => {
                          if (dragged.current?.section !== section) return;
                          event.preventDefault();
                          move(dragged.current.index, index);
                          dragged.current = null;
                        }}
                        className="flex items-center gap-1 rounded-md bg-[var(--bg-subtle)] px-1.5 py-1 text-xs text-[var(--ink)]"
                      >
                        <span
                          draggable
                          onDragStart={event => {
                            dragged.current = { section, index };
                            event.dataTransfer.effectAllowed = 'move';
                            event.dataTransfer.setData('text/plain', id);
                          }}
                          onDragEnd={() => { dragged.current = null; }}
                          className="cursor-grab text-[var(--ink-muted)]"
                          title="拖动排序"
                        ><GripVertical className="size-3.5" aria-hidden="true" /></span>
                        <span className="w-4 shrink-0 text-center text-[10px] tabular-nums text-[var(--ink-muted)]">{index + 1}</span>
                        <span className="min-w-0 flex-1 truncate" title={title}>{title}</span>
                        <button type="button" aria-label={`上移 ${title}`} className={rowButton} disabled={index === 0} onClick={() => move(index, index - 1)}><ArrowUp className="size-3.5" aria-hidden="true" /></button>
                        <button type="button" aria-label={`下移 ${title}`} className={rowButton} disabled={index === selected.length - 1} onClick={() => move(index, index + 1)}><ArrowDown className="size-3.5" aria-hidden="true" /></button>
                        <button type="button" aria-label={`取消固定 ${title}`} className={rowButton} onClick={() => onChange(section, selected.filter(itemId => itemId !== id))}><X className="size-3.5" aria-hidden="true" /></button>
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
