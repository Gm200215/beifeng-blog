import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { LayoutGroup, motion } from 'motion/react';
import {
  ArrowLeft,
  Search,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { UI_TEXT } from '../lib/i18n';
import { useWorkspace } from '../lib/workspaceContext';
import { CoverImage } from '../components/CoverImage';
import { MarkdownBody } from '../components/MarkdownBody';
import {
  ArticleCard,
  ProjectCard,
} from '../components/Cards';
import type {
  ArticleItem,
  ProjectItem,
  ResourceItem,
  SiteSettings,
  TutorialItem,
  VideoItem,
} from '../lib/types';

export function AboutPage({
  settings,
  onOpenContact,
}: {
  settings: SiteSettings;
  onOpenContact: () => void;
}) {
  const { lang } = useWorkspace();
  const t = UI_TEXT[lang];
  return (
    <div className="pb-4">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        <article className="glass-panel card-3d rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-6 sm:p-8 lg:col-span-8">
          <h1 className="text-2xl font-bold tracking-tight text-[var(--ink)] sm:text-3xl">
            {lang === 'zh' && settings.basic.aboutTitle
              ? settings.basic.aboutTitle
              : `${t.aboutNav} · ${lang === 'en' ? settings.basic.siteEnName || t.siteName : settings.basic.siteName}`}
          </h1>
          <div className="mt-5">
            <MarkdownBody content={settings.basic.aboutContent} />
          </div>
        </article>

        <aside className="lg:col-span-4">
          <div className="glass-panel card-3d rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-6">
            <h2 className="text-base font-semibold text-[var(--ink)]">{t.contactTitle}</h2>
            <p className="mt-1.5 text-xs text-[var(--ink-subtle)]">{settings.contact.contactNote}</p>

            {settings.contact.qrImageUrl && (
              <div className="my-5 w-44 overflow-hidden rounded-md border border-[var(--border)] bg-[var(--bg-card)] p-2">
                <CoverImage src={settings.contact.qrImageUrl} alt="QR" aspect="1/1" />
              </div>
            )}

            <div className="space-y-2 text-sm text-[var(--ink-muted)]">
              <p>
                {t.qqLabel}：
                <span className="font-mono font-semibold text-[var(--ink)]">
                  {settings.contact.qqGroup}
                </span>
              </p>
              {settings.contact.email && (
                <p>
                  {t.emailLabel}：
                  <span className="font-mono text-xs text-[var(--accent)]">
                    {settings.contact.email}
                  </span>
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={onOpenContact}
              className="btn-3d-accent mt-5 inline-flex h-10 w-full items-center justify-center rounded-[5px] bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] cursor-pointer"
            >
              {t.contactNav}
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}

type SearchTypeTab = 'all' | 'articles' | 'projects';

export function SearchPage({
  query,
  onNavigate,
}: {
  query: string;
  onNavigate: (path: string) => void;
}) {
  const { lang } = useWorkspace();
  const t = UI_TEXT[lang];
  const [inputValue, setInputValue] = useState(query);
  const [activeTab, setActiveTab] = useState<SearchTypeTab>('all');
  const [results, setResults] = useState<{
    articles: ArticleItem[];
    videos: VideoItem[];
    tutorials: TutorialItem[];
    projects: ProjectItem[];
    resources: ResourceItem[];
  } | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setInputValue(query);
    setActiveTab('all');
    if (!query.trim()) {
      setResults(null);
      return;
    }
    let active = true;
    setLoading(true);
    api
      .searchAll(query)
      .then((res) => {
        if (active) setResults(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [query]);

  const counts = useMemo(() => {
    if (!results) {
      return { articles: 0, projects: 0, total: 0 };
    }
    const articles = results.articles.length;
    const projects = results.projects.length;
    return {
      articles,
      projects,
      total: articles + projects,
    };
  }, [results]);

  const availableTabs = useMemo(() => {
    const list: Array<{ id: SearchTypeTab; label: string; count: number }> = [
      { id: 'all', label: t.searchAllTypes, count: counts.total },
    ];
    if (counts.articles > 0) list.push({ id: 'articles', label: t.articlesTab, count: counts.articles });
    if (counts.projects > 0) list.push({ id: 'projects', label: t.projectsTab, count: counts.projects });
    return list;
  }, [counts, t]);

  const handleSubmit = (q: string) => {
    const trimmed = q.trim();
    if (!trimmed) {
      onNavigate('/search');
      return;
    }
    onNavigate(`/search?s=${encodeURIComponent(trimmed)}`);
  };

  return (
    <div className="space-y-6">
      {/* Top Editorial Search Header Card */}
      <section className="glass-panel card-3d rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--accent)]">
              {lang === 'en' ? 'SEARCH ARCHIVE' : '站内检索 · 模糊匹配'}
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-[var(--ink)] sm:text-3xl">
              {query ? (
                <>
                  <span>{lang === 'en' ? 'Results for ' : '搜索「'}</span>
                  <span className="text-[var(--accent)]">{query}</span>
                  <span>{lang === 'en' ? '' : '」'}</span>
                </>
              ) : (
                t.searchModalTitle
              )}
            </h1>
          </div>

          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/');
            }}
            className="btn-3d-surface inline-flex h-8 items-center gap-1.5 rounded-[5px] border border-[var(--border)] bg-[var(--bg-card)] px-3 text-xs font-medium text-[var(--ink-muted)] hover:border-[var(--accent)] hover:text-[var(--ink)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.backHome}</span>
          </a>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSubmit(inputValue);
          }}
          className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center"
        >
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-subtle)]"
              aria-hidden="true"
            />
            <label htmlFor="page-search-input" className="sr-only">
              {t.searchShort}
            </label>
            <input
              id="page-search-input"
              type="text"
              value={inputValue}
              onChange={(e) => {
                const next = e.target.value;
                setInputValue(next);
                if (next.trim() === '' && query !== '') {
                  onNavigate('/search');
                }
              }}
              aria-label={t.searchShort}
              className="h-10 w-full rounded-[5px] border border-[var(--border)] bg-[var(--bg-subtle)] pl-10 pr-9 text-sm text-[var(--ink)] focus:border-[var(--accent)] focus:bg-[var(--bg-card)] focus:outline-none"
            />
            {inputValue && (
              <button
                type="button"
                onClick={() => {
                  setInputValue('');
                  onNavigate('/search');
                }}
                aria-label={lang === 'en' ? 'Clear search' : '清空关键词'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-[4px] p-1 text-[var(--ink-subtle)] hover:text-[var(--ink)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
          <motion.button
            type="submit"
            whileHover={{ y: -1.5, scale: 1.03 }}
            whileTap={{ scale: 0.94 }}
            transition={{ type: 'spring', stiffness: 480, damping: 22 }}
            className="btn-3d-accent btn-shimmer inline-flex h-10 items-center justify-center gap-1.5 rounded-[5px] bg-[var(--accent)] px-5 text-xs font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Search className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.searchSubmit}</span>
          </motion.button>
        </form>

        {query && results && (
          <div className="mt-3 flex items-center justify-end">
            <p className="font-mono text-xs text-[var(--ink-muted)] tabular-nums">
              {lang === 'en'
                ? `${counts.total} matched`
                : `共命中 ${counts.total} 项内容`}
            </p>
          </div>
        )}

        {/* Animated Segmented Type Filter Tabs */}
        {query && results && counts.total > 0 && (
          <LayoutGroup id="search-type-tabs">
            <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
              {availableTabs.map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <motion.button
                    key={tab.id}
                    type="button"
                    whileHover={{ y: -2, scale: 1.04 }}
                    whileTap={{ scale: 0.93 }}
                    transition={{ type: 'spring', stiffness: 480, damping: 22 }}
                    onClick={() => setActiveTab(tab.id)}
                    className={`btn-shimmer relative inline-flex items-center gap-1.5 rounded-[5px] border px-3 py-1.5 text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'border-transparent text-[var(--accent-contrast)]'
                        : 'border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--ink-muted)] hover:border-[var(--accent)]/60 hover:bg-[var(--bg-active)]/45 hover:text-[var(--ink)]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="search-type-tab"
                        transition={{ type: 'spring', stiffness: 520, damping: 36, mass: 0.78 }}
                        className="absolute inset-0 rounded-[5px] bg-gradient-to-r from-[var(--accent)] to-[#f06d47] shadow-[inset_0_1px_0_rgba(255,255,255,0.3),0_2px_0_0_#b83d1e,0_8px_16px_-5px_rgba(232,90,52,0.42)]"
                      />
                    )}
                    <span className="relative z-10">{tab.label}</span>
                    <span
                      className={`relative z-10 font-mono text-[10px] tabular-nums ${
                        active ? 'opacity-90' : 'text-[var(--ink-subtle)]'
                      }`}
                    >
                      {tab.count}
                    </span>
                  </motion.button>
                );
              })}
            </div>
          </LayoutGroup>
        )}
      </section>

      {/* Initial Loading Skeletons */}
      {loading && !results && query && (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="glass-panel overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--bg-card)]"
            >
              <div className="aspect-[16/9] animate-pulse bg-[var(--bg-subtle)]" />
              <div className="space-y-3 p-5">
                <div className="h-4 w-3/4 animate-pulse rounded bg-[var(--bg-subtle)]" />
                <div className="h-3 w-full animate-pulse rounded bg-[var(--bg-subtle)]" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Results Body */}
      {query && results && (
        <div className="space-y-8">
          {counts.total === 0 && (
            <div className="glass-panel card-3d rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-10 text-center">
              <p className="text-sm font-medium text-[var(--ink)]">{t.emptyFolder}</p>
              <p className="mt-1.5 text-xs text-[var(--ink-muted)]">
                {lang === 'en'
                  ? 'Try another keyword or click one of the quick suggestions above.'
                  : '试试换个关键词，或点击上方推荐词快速检索。'}
              </p>
            </div>
          )}

          {(activeTab === 'all' || activeTab === 'articles') && results.articles.length > 0 && (
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="canvas-heading font-display text-lg font-bold tracking-tight text-[var(--ink)]">
                  {t.articlesTab}
                </h2>
                <span className="glass-panel rounded-[5px] border border-[var(--border)] bg-[var(--bg-card)] px-2 py-0.5 font-mono text-xs font-semibold text-[var(--accent)] tabular-nums">
                  {String(results.articles.length).padStart(2, '0')}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                {results.articles.map((item) => (
                  <ArticleCard key={item.id} article={item} onNavigate={onNavigate} />
                ))}
              </div>
            </section>
          )}

          {(activeTab === 'all' || activeTab === 'projects') && results.projects.length > 0 && (
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="canvas-heading font-display text-lg font-bold tracking-tight text-[var(--ink)]">
                  {t.projectsTab}
                </h2>
                <span className="glass-panel rounded-[5px] border border-[var(--border)] bg-[var(--bg-card)] px-2 py-0.5 font-mono text-xs font-semibold text-[var(--accent)] tabular-nums">
                  {String(results.projects.length).padStart(2, '0')}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                {results.projects.map((item) => (
                  <ProjectCard key={item.id} project={item} onNavigate={onNavigate} />
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

export function NotFoundPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { lang } = useWorkspace();
  const t = UI_TEXT[lang];
  return (
    <div className="py-10 sm:py-16">
      <div className="glass-panel card-3d mx-auto max-w-md rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-8 text-center">
        <p className="font-mono text-xs text-[var(--ink-subtle)] tabular-nums">404</p>
        <h1 className="mt-2 text-xl font-bold text-[var(--ink)]">{t.notFoundTitle}</h1>
        <p className="mt-2 text-xs text-[var(--ink-muted)]">{t.notFoundDesc}</p>
        <div className="mt-6 flex items-center justify-center gap-3">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/');
            }}
            className="btn-3d-accent inline-flex h-9 items-center rounded-[5px] bg-[var(--accent)] px-5 text-xs font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
          >
            {t.backHome}
          </a>
        </div>
      </div>
    </div>
  );
}
