import { useEffect, useState } from 'react';
import { LayoutGroup, motion } from 'motion/react';
import { ArrowUpRight, Bookmark, PlaySquare } from 'lucide-react';
import { api } from '../lib/api';
import {
  getCachedArticles,
  getCachedResources,
  setCachedArticles,
  setCachedResources,
} from '../lib/publicCache';
import { UI_TEXT } from '../lib/i18n';
import { ARTICLE_FAVORITES_PATH } from '../lib/articleLinks';
import { useWorkspace } from '../lib/workspaceContext';
import {
  ArticleCard,
  ProjectCard,
  ResourceCard,
  TutorialCard,
  VideoCard,
} from '../components/Cards';
import { FilterBar, Pagination } from '../components/Pagination';
import type {
  ArticleItem,
  ProjectItem,
  ResourceItem,
  SiteSettings,
  TutorialItem,
  VideoItem,
} from '../lib/types';

function EmptyState({ message, onReset }: { message: string; onReset?: () => void }) {
  const { lang } = useWorkspace();
  const t = UI_TEXT[lang];
  return (
    <div className="glass-panel card-3d rounded-lg border border-[var(--border)] bg-[var(--bg-card)] px-6 py-12 text-center">
      <p className="text-sm text-[var(--ink-muted)]">{message}</p>
      {onReset && (
        <button
          type="button"
          onClick={onReset}
          className="btn-3d-surface mt-4 inline-flex h-9 items-center rounded-[5px] border border-[var(--border)] bg-[var(--bg-card)] px-4 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)] cursor-pointer"
        >
          {t.resetFilter}
        </button>
      )}
    </div>
  );
}

function CardSkeletonGrid({ cols = 3, count = 3 }: { cols?: 2 | 3; count?: number }) {
  const gridCls =
    cols === 2
      ? 'grid grid-cols-1 gap-5 md:grid-cols-2'
      : 'grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3';
  return (
    <div className={gridCls} aria-hidden="true">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="glass-panel overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--bg-card)]"
        >
          <div className="aspect-[16/9] animate-pulse bg-[var(--bg-subtle)]" />
          <div className="space-y-3 p-5">
            <div className="h-3 w-20 animate-pulse rounded bg-[var(--bg-subtle)]" />
            <div className="h-5 w-4/5 animate-pulse rounded bg-[var(--bg-subtle)]" />
            <div className="h-3 w-full animate-pulse rounded bg-[var(--bg-subtle)]" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ToolsPage({
  settings,
  onNavigate,
}: {
  settings?: SiteSettings;
  onNavigate: (path: string) => void;
}) {
  const { lang } = useWorkspace();
  const t = UI_TEXT[lang];
  const initialCached = getCachedResources('');
  const [projects, setProjects] = useState<ProjectItem[]>(() => initialCached?.projects || []);
  const [loading, setLoading] = useState(() => !initialCached);
  const [loadedOnce, setLoadedOnce] = useState(() => Boolean(initialCached));
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const cached = getCachedResources('');
    if (!cached) setLoading(true);
    api
      .getResources()
      .then((res) => {
        if (!active) return;
        setCachedResources('', res);
        setProjects(res.projects);
        setLoadedOnce(true);
        setError('');
      })
      .catch((err: Error) => {
        if (active && !cached) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="canvas-heading font-display text-2xl font-bold tracking-tight text-[var(--ink)] sm:text-3xl">
            {lang === 'zh' && settings?.basic?.projectsTitle
              ? settings.basic.projectsTitle
              : t.toolsTitle}
          </h1>
          <p className="canvas-subtext mt-1.5 text-sm text-[var(--ink-muted)]">
            {lang === 'zh' && settings?.basic?.projectsSubtitle
              ? settings.basic.projectsSubtitle
              : t.toolsSubtitle}
          </p>
        </div>
        {loadedOnce && (
          <span className="glass-panel rounded-[5px] border border-[var(--border)] bg-[var(--bg-card)] px-2.5 py-1 font-mono text-xs font-semibold text-[var(--accent)] shadow-2xs tabular-nums">
            {projects.length} {lang === 'en' ? 'projects' : '个项目'}
          </span>
        )}
      </header>

      {loading && !loadedOnce && <CardSkeletonGrid cols={2} count={2} />}
      {error && (
        <div className="rounded-lg border border-red-400/30 bg-red-500/10 p-4 text-xs text-red-500">
          {error}
        </div>
      )}

      {loadedOnce && !error && (
        <div className="space-y-6">
          {projects.length === 0 ? (
            <EmptyState message={t.emptyFolder} />
          ) : (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              {projects.map((item) => (
                <ProjectCard key={item.id} project={item} onNavigate={onNavigate} />
              ))}
            </div>
          )}

        </div>
      )}
    </div>
  );
}

export const ProjectsPage = ToolsPage;

type ResourceHubTab = 'all' | 'videos' | 'tutorials' | 'links';

export function ResourcesPage({
  params,
  onNavigate,
}: {
  params: URLSearchParams;
  onNavigate: (path: string) => void;
}) {
  const { lang } = useWorkspace();
  const t = UI_TEXT[lang];
  const category = params.get('category') || '';
  const [hubTab, setHubTab] = useState<ResourceHubTab>('all');
  const [resources, setResources] = useState<ResourceItem[]>([]);
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [tutorials, setTutorials] = useState<TutorialItem[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadedOnce, setLoadedOnce] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      api.getResources(category),
      api.getVideos({ page: 1, pageSize: 6 }),
      api.getTutorials({ page: 1, pageSize: 6 }),
    ])
      .then(([resData, vidData, tutData]) => {
        if (!active) return;
        setResources(resData.resources);
        setCategories(resData.categories);
        setVideos(vidData.items);
        setTutorials(tutData.items);
        setLoadedOnce(true);
        setError('');
      })
      .catch((err: Error) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [category]);

  const hubTabs: Array<{ id: ResourceHubTab; label: string }> = [
    { id: 'all', label: lang === 'en' ? 'All Resources' : '全部资源' },
    { id: 'links', label: lang === 'en' ? 'Tools & Docs' : '常用工具与飞书' },
    { id: 'videos', label: lang === 'en' ? 'Bilibili Videos' : 'B站视频' },
    { id: 'tutorials', label: lang === 'en' ? 'Tutorials' : '分步教程' },
  ];

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="canvas-heading font-display text-2xl font-bold tracking-tight text-[var(--ink)] sm:text-3xl">
            {t.resourcesNav}
          </h1>
          <p className="canvas-subtext mt-1.5 max-w-2xl text-sm text-[var(--ink-muted)]">{t.resourcesSubtitle}</p>
        </div>

        <a
          href="https://www.bilibili.com/"
          target="_blank"
          rel="noopener noreferrer"
          className="glass-panel btn-3d-surface inline-flex h-9 items-center gap-1.5 rounded-[5px] border border-[var(--border)] bg-[var(--bg-card)] px-3.5 text-xs font-medium text-[var(--accent)] hover:border-[var(--accent)] whitespace-nowrap shrink-0"
        >
          <PlaySquare className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{t.biliChannel}</span>
          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
      </header>

      {/* Segmented Hub Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <LayoutGroup id="resources-hub-tabs">
          <div className="flex flex-wrap items-center gap-1.5">
            {hubTabs.map((tab) => {
              const active = hubTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setHubTab(tab.id)}
                  className={`relative rounded-[5px] border px-3.5 py-1.5 text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'border-transparent text-[var(--accent-contrast)]'
                      : 'border-[var(--border)] bg-[var(--bg-card)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="resources-hub-tab"
                      transition={{ type: 'spring', stiffness: 520, damping: 38, mass: 0.8 }}
                      className="absolute inset-0 rounded-[5px] bg-[var(--accent)] shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_2px_0_0_#b83d1e,0_6px_12px_-4px_rgba(232,90,52,0.35)]"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </LayoutGroup>

        {(hubTab === 'all' || hubTab === 'links') && categories.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {[t.allCategory, ...categories].map((cat) => {
              const isAll = cat === t.allCategory;
              const active = isAll ? !category : category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() =>
                    onNavigate(
                      isAll ? '/resources' : `/resources?category=${encodeURIComponent(cat)}`
                    )
                  }
                  className={`px-2 py-1 rounded-[4px] transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'font-semibold text-[var(--accent)] bg-[var(--bg-active)]'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {loading && !loadedOnce && <CardSkeletonGrid cols={2} count={4} />}
      {error && (
        <div className="rounded-lg border border-red-400/30 bg-red-500/10 p-4 text-xs text-red-500">
          {error}
        </div>
      )}

      {loadedOnce && !error && (
        <div className="space-y-8">
          {(hubTab === 'all' || hubTab === 'links') && (
            <section className="space-y-4">
              <h2 className="canvas-heading font-display text-lg font-bold text-[var(--ink)]">
                {lang === 'en' ? 'Curated Links & Knowledge Portals' : '常用工具与飞书导航'}
              </h2>
              {resources.length === 0 ? (
                <EmptyState message={t.emptyFolder} onReset={() => onNavigate('/resources')} />
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {resources.map((r) => (
                    <ResourceCard key={r.id} resource={r} />
                  ))}
                </div>
              )}
            </section>
          )}

          {(hubTab === 'all' || hubTab === 'videos') && videos.length > 0 && (
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="canvas-heading font-display text-lg font-bold text-[var(--ink)]">{t.videosTab}</h2>
                <a
                  href="/videos"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('/videos');
                  }}
                  className="canvas-heading-action text-xs font-medium text-[var(--accent)] hover:underline"
                >
                  {t.viewAllFolder} →
                </a>
              </div>
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                {videos.map((v) => (
                  <VideoCard key={v.id} video={v} onNavigate={onNavigate} />
                ))}
              </div>
            </section>
          )}

          {(hubTab === 'all' || hubTab === 'tutorials') && tutorials.length > 0 && (
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="canvas-heading font-display text-lg font-bold text-[var(--ink)]">
                  {t.tutorialsTab}
                </h2>
                <a
                  href="/tutorials"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('/tutorials');
                  }}
                  className="canvas-heading-action text-xs font-medium text-[var(--accent)] hover:underline"
                >
                  {t.viewAllFolder} →
                </a>
              </div>
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                {tutorials.map((tut) => (
                  <TutorialCard key={tut.id} tutorial={tut} onNavigate={onNavigate} />
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

export function ArticlesPage({
  params,
  settings,
  onNavigate,
}: {
  params: URLSearchParams;
  settings?: SiteSettings;
  onNavigate: (path: string) => void;
}) {
  const { lang } = useWorkspace();
  const t = UI_TEXT[lang];
  const category = params.get('category') || '';
  const tag = params.get('tag') || '';
  const q = params.get('q') || '';
  const page = Number(params.get('page') || 1);
  const queryKey = `${category}|${tag}|${q}|${page}`;
  const initialCached = getCachedArticles(queryKey) || getCachedArticles('|||1');

  const [items, setItems] = useState<ArticleItem[]>(() => initialCached?.items || []);
  const [categories, setCategories] = useState<string[]>(() => initialCached?.categories || []);
  const [total, setTotal] = useState(() => initialCached?.total || 0);
  const [totalPages, setTotalPages] = useState(() => initialCached?.totalPages || 1);
  const [loading, setLoading] = useState(() => !getCachedArticles(queryKey));
  const [loadedOnce, setLoadedOnce] = useState(() => Boolean(initialCached));
  const [renderedKey, setRenderedKey] = useState(() => queryKey);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const cached = getCachedArticles(queryKey);
    if (cached) {
      setItems(cached.items);
      setCategories(cached.categories);
      setTotal(cached.total);
      setTotalPages(cached.totalPages);
      setRenderedKey(queryKey);
      setLoadedOnce(true);
      setLoading(false);
    } else {
      setLoading(true);
    }

    api
      .getArticles({ category, tag, q, page, pageSize: 9 })
      .then((res) => {
        if (!active) return;
        setCachedArticles(queryKey, res);
        setItems(res.items);
        setCategories(res.categories);
        setTotal(res.total);
        setTotalPages(res.totalPages);
        setRenderedKey(queryKey);
        setLoadedOnce(true);
        setError('');
      })
      .catch((err: Error) => {
        if (active && !cached) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [category, tag, q, page, queryKey]);

  const updateParams = (next: { category?: string; q?: string; page?: number }) => {
    const sp = new URLSearchParams();
    const nextCat = next.category !== undefined ? next.category : category;
    const nextQ = next.q !== undefined ? next.q : q;
    const nextPage = next.page !== undefined ? next.page : 1;
    if (nextCat) sp.set('category', nextCat);
    if (nextQ) sp.set('q', nextQ);
    if (nextPage > 1) sp.set('page', String(nextPage));
    const qs = sp.toString();
    onNavigate(qs ? `/articles?${qs}` : '/articles');
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="canvas-heading font-display text-2xl font-bold tracking-tight text-[var(--ink)] sm:text-3xl">
            {lang === 'zh' && settings?.basic?.articlesTitle
              ? settings.basic.articlesTitle
              : t.articlesTab}
          </h1>
          <p className="canvas-subtext mt-1.5 text-sm text-[var(--ink-muted)]">
            {lang === 'zh' && settings?.basic?.articlesSubtitle
              ? settings.basic.articlesSubtitle
              : t.articlesSubtitle}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {loadedOnce && (
            <span className="glass-panel rounded-[5px] border border-[var(--border)] bg-[var(--bg-card)] px-2.5 py-1 font-mono text-xs font-semibold text-[var(--accent)] shadow-2xs tabular-nums">
              {t.itemsCount(total)}
            </span>
          )}
          <a
            href={ARTICLE_FAVORITES_PATH}
            onClick={event => {
              if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              onNavigate(ARTICLE_FAVORITES_PATH);
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--bg-card)] px-2.5 text-xs font-semibold text-[var(--ink)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
          >
            <Bookmark className="size-3.5" aria-hidden="true" />
            {lang === 'en' ? 'Favorites' : '收藏夹'}
          </a>
        </div>
      </header>

      <div>
        <FilterBar
          categories={categories}
          activeCategory={category}
          onCategoryChange={(c) => updateParams({ category: c, page: 1 })}
          searchValue={q}
          onSearchSubmit={(val) => updateParams({ q: val, page: 1 })}
          placeholder={t.searchPlaceholder}
        />
      </div>

      {loading && !loadedOnce && <CardSkeletonGrid cols={3} count={3} />}
      {error && (
        <div className="rounded-lg border border-red-400/30 bg-red-500/10 p-4 text-xs text-red-500">
          {error}
        </div>
      )}
      {loadedOnce && !error && items.length === 0 && (
        <EmptyState message={t.emptyFolder} onReset={() => onNavigate('/articles')} />
      )}
      {loadedOnce && !error && items.length > 0 && (
        <motion.div
          key={renderedKey}
          initial={{ opacity: 0.72, y: 5 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        >
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => (
              <ArticleCard key={item.id} article={item} onNavigate={onNavigate} />
            ))}
          </div>
          <Pagination
            page={page}
            totalPages={totalPages}
            total={total}
            onPageChange={(p) => updateParams({ page: p })}
          />
        </motion.div>
      )}
    </div>
  );
}

export function VideosPage({
  params,
  onNavigate,
}: {
  params: URLSearchParams;
  onNavigate: (path: string) => void;
}) {
  const { lang } = useWorkspace();
  const t = UI_TEXT[lang];
  const category = params.get('category') || '';
  const q = params.get('q') || '';
  const page = Number(params.get('page') || 1);

  const [items, setItems] = useState<VideoItem[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadedOnce, setLoadedOnce] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getVideos({ category, q, page, pageSize: 9 })
      .then((res) => {
        if (!active) return;
        setItems(res.items);
        setCategories(res.categories);
        setTotal(res.total);
        setTotalPages(res.totalPages);
        setLoadedOnce(true);
        setError('');
      })
      .catch((err: Error) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [category, q, page]);

  const updateParams = (next: { category?: string; q?: string; page?: number }) => {
    const sp = new URLSearchParams();
    const nextCat = next.category !== undefined ? next.category : category;
    const nextQ = next.q !== undefined ? next.q : q;
    const nextPage = next.page !== undefined ? next.page : 1;
    if (nextCat) sp.set('category', nextCat);
    if (nextQ) sp.set('q', nextQ);
    if (nextPage > 1) sp.set('page', String(nextPage));
    const qs = sp.toString();
    onNavigate(qs ? `/videos?${qs}` : '/videos');
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="canvas-heading font-display text-2xl font-bold tracking-tight text-[var(--ink)] sm:text-3xl">
            {t.videosTab}
          </h1>
          <p className="canvas-subtext mt-1.5 text-sm text-[var(--ink-muted)]">{t.videosSubtitle}</p>
        </div>
        <a
          href="https://www.bilibili.com/"
          target="_blank"
          rel="noopener noreferrer"
          className="glass-panel btn-3d-surface inline-flex h-9 items-center gap-1 rounded-[5px] border border-[var(--border)] bg-[var(--bg-card)] px-3.5 text-xs font-medium text-[var(--accent)] hover:border-[var(--accent)] whitespace-nowrap shrink-0"
        >
          <span>{t.biliChannel}</span>
          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
      </header>

      <div>
        <FilterBar
          categories={categories}
          activeCategory={category}
          onCategoryChange={(c) => updateParams({ category: c, page: 1 })}
          searchValue={q}
          onSearchSubmit={(val) => updateParams({ q: val, page: 1 })}
          placeholder={t.searchPlaceholder}
        />
      </div>

      {loading && !loadedOnce && <CardSkeletonGrid cols={3} count={3} />}
      {error && (
        <div className="rounded-lg border border-red-400/30 bg-red-500/10 p-4 text-xs text-red-500">
          {error}
        </div>
      )}
      {loadedOnce && !error && items.length === 0 && (
        <EmptyState message={t.emptyFolder} onReset={() => onNavigate('/videos')} />
      )}
      {loadedOnce && !error && items.length > 0 && (
        <div>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => (
              <VideoCard key={item.id} video={item} onNavigate={onNavigate} />
            ))}
          </div>
          <Pagination
            page={page}
            totalPages={totalPages}
            total={total}
            onPageChange={(p) => updateParams({ page: p })}
          />
        </div>
      )}
    </div>
  );
}

export function TutorialsPage({
  params,
  onNavigate,
}: {
  params: URLSearchParams;
  onNavigate: (path: string) => void;
}) {
  const { lang } = useWorkspace();
  const t = UI_TEXT[lang];
  const category = params.get('category') || '';
  const q = params.get('q') || '';
  const page = Number(params.get('page') || 1);

  const [items, setItems] = useState<TutorialItem[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadedOnce, setLoadedOnce] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getTutorials({ category, q, page, pageSize: 8 })
      .then((res) => {
        if (!active) return;
        setItems(res.items);
        setCategories(res.categories);
        setTotal(res.total);
        setTotalPages(res.totalPages);
        setLoadedOnce(true);
        setError('');
      })
      .catch((err: Error) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [category, q, page]);

  const updateParams = (next: { category?: string; q?: string; page?: number }) => {
    const sp = new URLSearchParams();
    const nextCat = next.category !== undefined ? next.category : category;
    const nextQ = next.q !== undefined ? next.q : q;
    const nextPage = next.page !== undefined ? next.page : 1;
    if (nextCat) sp.set('category', nextCat);
    if (nextQ) sp.set('q', nextQ);
    if (nextPage > 1) sp.set('page', String(nextPage));
    const qs = sp.toString();
    onNavigate(qs ? `/tutorials?${qs}` : '/tutorials');
  };

  return (
    <div className="space-y-5">
      <header>
        <h1 className="canvas-heading font-display text-2xl font-bold tracking-tight text-[var(--ink)] sm:text-3xl">
          {t.tutorialsTab}
        </h1>
        <p className="canvas-subtext mt-1.5 text-sm text-[var(--ink-muted)]">{t.tutorialsSubtitle}</p>
      </header>

      <div>
        <FilterBar
          categories={categories}
          activeCategory={category}
          onCategoryChange={(c) => updateParams({ category: c, page: 1 })}
          searchValue={q}
          onSearchSubmit={(val) => updateParams({ q: val, page: 1 })}
          placeholder={t.searchPlaceholder}
        />
      </div>

      {loading && !loadedOnce && <CardSkeletonGrid cols={2} count={2} />}
      {error && (
        <div className="rounded-lg border border-red-400/30 bg-red-500/10 p-4 text-xs text-red-500">
          {error}
        </div>
      )}
      {loadedOnce && !error && items.length === 0 && (
        <EmptyState message={t.emptyFolder} onReset={() => onNavigate('/tutorials')} />
      )}
      {loadedOnce && !error && items.length > 0 && (
        <div>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {items.map((item) => (
              <TutorialCard key={item.id} tutorial={item} onNavigate={onNavigate} />
            ))}
          </div>
          <Pagination
            page={page}
            totalPages={totalPages}
            total={total}
            onPageChange={(p) => updateParams({ page: p })}
          />
        </div>
      )}
    </div>
  );
}
