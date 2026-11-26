import { useEffect, useState } from 'react';
import { LayoutGroup, motion } from 'motion/react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { UI_TEXT } from '../lib/i18n';
import { useWorkspace } from '../lib/workspaceContext';

interface PaginationProps {
  page: number;
  totalPages: number;
  total: number;
  onPageChange: (nextPage: number) => void;
}

export function Pagination({ page, totalPages, total, onPageChange }: PaginationProps) {
  const { lang } = useWorkspace();
  if (totalPages <= 1) {
    return null;
  }

  const pages = Array.from({ length: totalPages }, (_, i) => i + 1);

  return (
    <nav
      aria-label={lang === 'en' ? 'Pagination' : '分页导航'}
      className="mt-8 flex flex-wrap items-center justify-between gap-4"
    >
      <p className="canvas-subtext text-xs text-[var(--ink-subtle)] tabular-nums">
        {lang === 'en'
          ? `${total} items · Page ${page} of ${totalPages}`
          : `共 ${total} 条内容 · 第 ${page} / ${totalPages} 页`}
      </p>
      <div className="flex items-center gap-1.5">
        <motion.button
          type="button"
          whileHover={page > 1 ? { y: -1.5, scale: 1.03 } : undefined}
          whileTap={page > 1 ? { scale: 0.94 } : undefined}
          transition={{ type: 'spring', stiffness: 480, damping: 24 }}
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1}
          aria-label={lang === 'en' ? 'Previous page' : '上一页'}
          className="glass-panel btn-3d-surface inline-flex h-8 items-center gap-1 rounded-[5px] border border-[var(--border)] bg-[var(--bg-card)] px-2.5 text-xs font-medium text-[var(--ink)] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{lang === 'en' ? 'Prev' : '上一页'}</span>
        </motion.button>

        {pages.map((p) => (
          <motion.button
            key={p}
            type="button"
            whileHover={{ y: -2, scale: 1.06 }}
            whileTap={{ scale: 0.92 }}
            transition={{ type: 'spring', stiffness: 480, damping: 22 }}
            onClick={() => onPageChange(p)}
            aria-current={p === page ? 'page' : undefined}
            className={`inline-flex h-8 min-w-[32px] items-center justify-center rounded-[5px] px-2 text-xs font-medium tabular-nums whitespace-nowrap shrink-0 cursor-pointer ${
              p === page
                ? 'btn-3d-accent btn-shimmer bg-[var(--accent)] text-[var(--accent-contrast)]'
                : 'glass-panel btn-3d-surface border border-[var(--border)] bg-[var(--bg-card)] text-[var(--ink-muted)] hover:border-[var(--accent)]/60 hover:text-[var(--ink)]'
            }`}
          >
            {p}
          </motion.button>
        ))}

        <motion.button
          type="button"
          whileHover={page < totalPages ? { y: -1.5, scale: 1.03 } : undefined}
          whileTap={page < totalPages ? { scale: 0.94 } : undefined}
          transition={{ type: 'spring', stiffness: 480, damping: 24 }}
          onClick={() => onPageChange(page + 1)}
          disabled={page >= totalPages}
          aria-label={lang === 'en' ? 'Next page' : '下一页'}
          className="glass-panel btn-3d-surface inline-flex h-8 items-center gap-1 rounded-[5px] border border-[var(--border)] bg-[var(--bg-card)] px-2.5 text-xs font-medium text-[var(--ink)] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>{lang === 'en' ? 'Next' : '下一页'}</span>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </motion.button>
      </div>
    </nav>
  );
}

interface FilterBarProps {
  categories: string[];
  activeCategory: string;
  onCategoryChange: (cat: string) => void;
  searchValue: string;
  onSearchSubmit: (val: string) => void;
  placeholder?: string;
}

export function FilterBar({
  categories,
  activeCategory,
  onCategoryChange,
  searchValue,
  onSearchSubmit,
  placeholder,
}: FilterBarProps) {
  const { lang } = useWorkspace();
  const t = UI_TEXT[lang];
  const allCats = [t.allCategory, ...categories];
  const effectivePlaceholder =
    placeholder || (lang === 'en' ? 'Filter current folder...' : '筛选当前栏目...');
  const [inputValue, setInputValue] = useState(searchValue);

  useEffect(() => {
    setInputValue(searchValue);
  }, [searchValue]);

  return (
    <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
      <LayoutGroup id="filter-bar-tabs">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t.filterBtn}>
          {allCats.map((cat) => {
            const isAll = cat === t.allCategory;
            const isActive = isAll ? !activeCategory : activeCategory === cat;
            return (
              <motion.button
                key={cat}
                type="button"
                whileHover={{ y: -2, scale: 1.04 }}
                whileTap={{ scale: 0.93 }}
                transition={{ type: 'spring', stiffness: 480, damping: 22 }}
                onClick={() => onCategoryChange(isAll ? '' : cat)}
                className={`btn-shimmer relative rounded-[5px] border px-3 py-1.5 text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'border-transparent text-[var(--accent-contrast)]'
                    : 'glass-panel border-[var(--border)] bg-[var(--bg-card)] text-[var(--ink-muted)] shadow-2xs hover:border-[var(--accent)]/70 hover:bg-[var(--bg-active)]/45 hover:text-[var(--ink)] hover:shadow-[0_6px_14px_-6px_rgba(232,90,52,0.28)]'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="filter-active-tab"
                    transition={{ type: 'spring', stiffness: 520, damping: 36, mass: 0.78 }}
                    className="absolute inset-0 rounded-[5px] bg-gradient-to-r from-[var(--accent)] to-[#f06d47] shadow-[inset_0_1px_0_rgba(255,255,255,0.3),0_2px_0_0_#b83d1e,0_8px_16px_-5px_rgba(232,90,52,0.42)]"
                  />
                )}
                <span className="relative z-10">{cat}</span>
              </motion.button>
            );
          })}
        </div>
      </LayoutGroup>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSearchSubmit(inputValue.trim());
        }}
        className="flex w-full items-center gap-2 md:w-64"
      >
        <label htmlFor="filter-search-input" className="sr-only">
          {effectivePlaceholder}
        </label>
        <div className="relative flex-1">
          <input
            id="filter-search-input"
            name="q"
            type="text"
            value={inputValue}
            onChange={(e) => {
              const next = e.target.value;
              setInputValue(next);
              if (next.trim() === '' && searchValue !== '') {
                onSearchSubmit('');
              }
            }}
            aria-label={effectivePlaceholder}
            className="glass-panel h-8 w-full rounded-[5px] border border-[var(--border)] bg-[var(--bg-card)] pl-3 pr-7 text-xs text-[var(--ink)] shadow-2xs transition-colors focus:border-[var(--accent)] focus:outline-none"
          />
          {inputValue && (
            <motion.button
              type="button"
              whileHover={{ scale: 1.15 }}
              whileTap={{ scale: 0.85 }}
              onClick={() => {
                setInputValue('');
                if (searchValue !== '') {
                  onSearchSubmit('');
                }
              }}
              aria-label={lang === 'en' ? 'Clear search' : '清空搜索并返回全部'}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-0.5 text-[var(--ink-subtle)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--ink)] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </motion.button>
          )}
        </div>
        <motion.button
          type="submit"
          whileHover={{ y: -1.5, scale: 1.04 }}
          whileTap={{ scale: 0.94 }}
          transition={{ type: 'spring', stiffness: 480, damping: 22 }}
          className="glass-panel btn-3d-surface btn-shimmer h-8 rounded-[5px] border border-[var(--border)] bg-[var(--bg-card)] px-3 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)] whitespace-nowrap shrink-0 cursor-pointer"
        >
          {t.filterBtn}
        </motion.button>
      </form>
    </div>
  );
}
