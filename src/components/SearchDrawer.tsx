import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  FileText,
  FolderGit2,
  Search,
  X,
} from 'lucide-react';
import { CoverImage } from './CoverImage';
import { resolveCoverUrl } from '../lib/animeAssets';
import { localizeContent, UI_TEXT } from '../lib/i18n';
import { useWorkspace } from '../lib/workspaceContext';
import type {
  ArticleItem,
  ProjectItem,
  ResourceItem,
  TutorialItem,
  VideoItem,
} from '../lib/types';

export interface SearchAllPayload {
  query: string;
  articles: ArticleItem[];
  videos: VideoItem[];
  tutorials: TutorialItem[];
  projects: ProjectItem[];
  resources: ResourceItem[];
}

interface SearchDrawerProps {
  open: boolean;
  query: string;
  loading: boolean;
  results: SearchAllPayload | null;
  onQueryChange: (next: string) => void;
  onClose: () => void;
  onNavigate: (path: string) => void;
  onSubmitFullSearch: (query: string) => void;
  anchorRef?: React.RefObject<HTMLElement | null>;
}

function HighlightMatch({ text, query }: { text: string; query: string }): ReactNode {
  const clean = query.trim();
  if (!clean || !text) return text;
  const tokens = clean
    .split(/\s+/)
    .filter(Boolean)
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (tokens.length === 0) return text;

  const regex = new RegExp(`(${tokens.join('|')})`, 'gi');
  const parts = text.split(regex);
  return parts.map((part, idx) =>
    idx % 2 === 1 ? (
      <mark
        key={idx}
        className="rounded bg-[var(--bg-active)] px-0.5 font-semibold text-[var(--accent)]"
      >
        {part}
      </mark>
    ) : (
      <span key={idx}>{part}</span>
    )
  );
}

export function SearchDrawer({
  open,
  query,
  loading,
  results,
  onQueryChange,
  onClose,
  onNavigate,
  onSubmitFullSearch,
  anchorRef,
}: SearchDrawerProps) {
  const { lang } = useWorkspace();
  const t = UI_TEXT[lang];
  const drawerRef = useRef<HTMLElement | null>(null);

  // Close cleanly on Escape or clicking outside both the search bar and drawer
  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (drawerRef.current?.contains(target)) return;
      if (anchorRef?.current?.contains(target)) return;
      onClose();
    };

    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open, onClose, anchorRef]);

  const counts = useMemo(() => {
    if (!results) return { articles: 0, projects: 0, total: 0 };
    const articles = results.articles.length;
    const projects = results.projects.length;
    return {
      articles,
      projects,
      total: articles + projects,
    };
  }, [results]);

  const handleOpenInternal = (path: string) => {
    onClose();
    onNavigate(path);
  };

  if (typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.aside
          ref={drawerRef}
          role="dialog"
          aria-label={t.searchDrawerTitle}
          initial={{ x: '100%', opacity: 0.75 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: '100%', opacity: 0.75 }}
          transition={{ type: 'spring', stiffness: 360, damping: 34 }}
          className="glass-modal fixed top-[44px] right-0 bottom-0 z-50 flex w-full max-w-[440px] flex-col border-l border-[var(--border)] shadow-[-20px_0_54px_-18px_rgba(23,22,21,0.28)] dark:shadow-[-20px_0_54px_-18px_rgba(0,0,0,0.75)]"
        >
          {/* Drawer Header */}
          <div className="bg-[var(--bg-subtle)]/55 px-4 py-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-[5px] bg-[var(--bg-active)] text-[var(--accent)]">
                  <Search className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <h2 className="text-sm font-bold text-[var(--ink)]">{t.searchDrawerTitle}</h2>
                {query.trim() && (
                  <span className="rounded-[4px] border border-[var(--border)] bg-[var(--bg-card)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--accent)] tabular-nums">
                    {loading ? '...' : counts.total}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label={lang === 'en' ? 'Close search drawer' : '关闭搜索抽屉'}
                className="inline-flex h-7 w-7 items-center justify-center rounded-[5px] border border-[var(--border)] bg-[var(--bg-card)] text-[var(--ink-muted)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            {/* Editable synced input inside drawer */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!query.trim()) return;
                onClose();
                onSubmitFullSearch(query.trim());
              }}
              className="mt-3 flex items-center gap-2"
            >
              <div className="relative flex-1">
                <input
                  type="search"
                  value={query}
                  onChange={(e) => onQueryChange(e.target.value)}
                  aria-label={t.searchShort}
                  className="h-9 w-full rounded-[5px] border border-[var(--border)] bg-[var(--bg-card)] pl-3 pr-8 text-xs text-[var(--ink)] shadow-2xs focus:border-[var(--accent)] focus:outline-none"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => onQueryChange('')}
                    aria-label={lang === 'en' ? 'Clear query' : '清空关键词'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-[var(--ink-subtle)] hover:text-[var(--ink)] cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
              <button
                type="submit"
                className="btn-3d-accent inline-flex h-9 items-center rounded-[5px] bg-[var(--accent)] px-3.5 text-xs font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t.searchSubmit}
              </button>
            </form>
          </div>

          {/* Drawer Body — Grouped Clickable Matches */}
          <div className="no-scrollbar flex-1 overflow-y-auto px-4 py-4">
            {loading && !results && (
              <div className="space-y-3">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="h-20 animate-pulse rounded-md border border-[var(--border)] bg-[var(--bg-subtle)]/70"
                  />
                ))}
              </div>
            )}

            {!loading && results && counts.total === 0 && (
              <div className="mt-6 rounded-lg border border-dashed border-[var(--border-strong)] bg-[var(--bg-subtle)]/55 px-5 py-10 text-center">
                <p className="text-xs leading-relaxed text-[var(--ink-muted)]">
                  {t.searchDrawerEmpty}
                </p>
              </div>
            )}

            {results && counts.total > 0 && (
              <div className={`space-y-5 transition-opacity duration-150 ${loading ? 'opacity-65' : 'opacity-100'}`}>
                {/* Articles Group */}
                {results.articles.length > 0 && (
                  <section className="space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--ink-subtle)]">
                      <span className="inline-flex items-center gap-1.5">
                        <FileText className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                        <span>{t.articlesTab}</span>
                      </span>
                      <span className="font-mono tabular-nums">{results.articles.length}</span>
                    </div>

                    <div className="space-y-2">
                      {results.articles.slice(0, 6).map((item, idx) => {
                        const loc = localizeContent(
                          item.slug,
                          item.title,
                          item.summary,
                          item.category,
                          lang
                        );
                        return (
                          <motion.a
                            key={item.id}
                            initial={{ opacity: 0, x: 10 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ duration: 0.18, delay: Math.min(idx * 0.03, 0.15) }}
                            whileHover={{ x: -3 }}
                            whileTap={{ scale: 0.985 }}
                            href={`/articles/${item.slug}`}
                            onClick={(e) => {
                              e.preventDefault();
                              handleOpenInternal(`/articles/${item.slug}`);
                            }}
                            className="card-3d group flex items-center gap-3 rounded-md border border-[var(--border)] bg-[var(--bg-card)] p-2.5 hover:border-[var(--accent)]"
                          >
                            <div className="h-14 w-20 shrink-0 overflow-hidden rounded-[5px] border border-[var(--border)]">
                              <CoverImage
                                src={resolveCoverUrl(item.slug, item.coverUrl)}
                                alt={loc.title}
                                aspect="16/10"
                                className="h-full"
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <h3 className="line-clamp-1 text-xs font-bold text-[var(--ink)] group-hover:text-[var(--accent)]">
                                <HighlightMatch text={loc.title} query={query} />
                              </h3>
                              <p className="mt-1 line-clamp-1 text-[11px] text-[var(--ink-muted)]">
                                <HighlightMatch text={loc.summary} query={query} />
                              </p>
                            </div>
                            <ArrowRight
                              className="h-3.5 w-3.5 shrink-0 text-[var(--ink-subtle)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--accent)]"
                              aria-hidden="true"
                            />
                          </motion.a>
                        );
                      })}
                    </div>
                  </section>
                )}

                {/* Projects Group */}
                {results.projects.length > 0 && (
                  <section className="space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--ink-subtle)]">
                      <span className="inline-flex items-center gap-1.5">
                        <FolderGit2 className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                        <span>{t.projectsTab}</span>
                      </span>
                      <span className="font-mono tabular-nums">{results.projects.length}</span>
                    </div>

                    <div className="space-y-2">
                      {results.projects.slice(0, 4).map((prj, idx) => {
                        const loc = localizeContent(
                          prj.slug,
                          prj.name,
                          prj.summary,
                          prj.category,
                          lang
                        );
                        return (
                          <motion.a
                            key={prj.id}
                            initial={{ opacity: 0, x: 10 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ duration: 0.18, delay: Math.min(idx * 0.03, 0.15) }}
                            whileHover={{ x: -3 }}
                            whileTap={{ scale: 0.985 }}
                            href={`/projects/${prj.slug}`}
                            onClick={(e) => {
                              e.preventDefault();
                              handleOpenInternal(`/projects/${prj.slug}`);
                            }}
                            className="card-3d group flex items-center gap-3 rounded-md border border-[var(--border)] bg-[var(--bg-card)] p-2.5 hover:border-[var(--accent)]"
                          >
                            <div className="h-14 w-20 shrink-0 overflow-hidden rounded-[5px] border border-[var(--border)]">
                              <CoverImage
                                src={resolveCoverUrl(prj.slug, prj.coverUrl)}
                                alt={loc.title}
                                aspect="16/10"
                                className="h-full"
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <h3 className="line-clamp-1 text-xs font-bold text-[var(--ink)] group-hover:text-[var(--accent)]">
                                <HighlightMatch text={loc.title} query={query} />
                              </h3>
                              <p className="mt-1 line-clamp-1 text-[11px] text-[var(--ink-muted)]">
                                <HighlightMatch text={loc.summary} query={query} />
                              </p>
                            </div>
                            <ArrowRight
                              className="h-3.5 w-3.5 shrink-0 text-[var(--ink-subtle)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--accent)]"
                              aria-hidden="true"
                            />
                          </motion.a>
                        );
                      })}
                    </div>
                  </section>
                )}
              </div>
            )}
          </div>

          {/* Drawer Footer CTA */}
          {query.trim() && (
            <div className="border-t border-[var(--border)] bg-[var(--bg-chrome)]/85 px-4 py-3">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSubmitFullSearch(query.trim());
                }}
                className="btn-3d-surface flex h-9 w-full items-center justify-between rounded-[5px] border border-[var(--border)] bg-[var(--bg-card)] px-3.5 text-xs font-semibold text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
              >
                <span className="truncate">
                  {lang === 'en'
                    ? `Open full search page for "${query.trim()}"`
                    : `${t.searchViewAllPage} · 「${query.trim()}」`}
                </span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" aria-hidden="true" />
              </button>
            </div>
          )}
        </motion.aside>
      )}
    </AnimatePresence>,
    document.body
  );
}
