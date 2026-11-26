import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { motion } from 'motion/react';
import { ArrowLeft, Languages, Moon, Sun } from 'lucide-react';
import { api } from './lib/api';
import {
  getCachedArticles,
  getCachedCounts,
  getCachedFriends,
  getCachedHome,
  getCachedResources,
  getCachedSettings,
  invalidatePublicCache,
  setCachedArticles,
  setCachedCounts,
  setCachedFriends,
  setCachedHome,
  setCachedResources,
  setCachedSettings,
} from './lib/publicCache';
import {
  DEFAULT_SITE_APPEARANCE,
  normalizeAppearanceSettings,
  resolvePanelSurfaceAlpha,
  type SiteAppearanceConfig,
} from './lib/contentUtils';
import { useRouter } from './lib/router';
import { resolveAvatarUrl } from './lib/animeAssets';
import { UI_TEXT } from './lib/i18n';
import { WorkspaceProvider, useWorkspace } from './lib/workspaceContext';
import { BeifengLogo } from './components/BeifengLogo';
import { BlogShell } from './components/BlogShell';
import { ClickInkSparks, SiteParallaxBackdrop } from './components/MagazineEffects';
import { ContactModal } from './components/Modals';
import { HomePage } from './pages/HomePage';
import { ArticleFavoritesPage } from './pages/ArticleFavoritesPage';
import { FriendsPage } from './pages/FriendsPage';
import {
  ArticlesPage,
  ToolsPage,
} from './pages/ListingPages';
import {
  ArticleDetailPage,
  ProjectDetailPage,
} from './pages/DetailPages';
import {
  AboutPage,
  NotFoundPage,
  SearchPage,
} from './pages/UtilityPages';
import { AdminPage } from './pages/AdminPage';
import type { ExplorerCounts, SiteSettings } from './lib/types';

const adminPagePath = document.querySelector('meta[name="cunying-admin"]') ? window.location.pathname : null;

const DEFAULT_SETTINGS: SiteSettings = {
  basic: {
    siteName: '北风博客',
    siteEnName: 'BEIFENG BLOG',
    creatorHandle: '博客作者',
    creatorUid: 'UID 公开示例',
    creatorAvatarUrl: '',
    cardStatusText: '北风小站 · 营业中',
    creatorBio: '恰似用星空煮酒，醉了满河星辰 ✨',
    creatorMood: '摸鱼看番中 🍡',
    heroTitle: '恰似用星空煮酒，醉了满河星辰',
    heroIntro: '写点可爱的字，做点好玩的小东西 ✨',
    heroBannerUrl: '',
    aboutContent: '',
    bilibiliTitle: 'B站小窝',
    bilibiliSubtitle: '看点好玩视频 ✦',
    bilibiliSpaceUrl: 'https://www.bilibili.com/',
    qqCardTitle: 'QQ交流群',
    qqCardSubtitle: '来群里摸鱼 ✨',
    feishuSpaceUrl: '',
  },
  nav: [
    { id: 'home', label: '首页', path: '/', visible: true, order: 1 },
    { id: 'articles', label: '文章', path: '/articles', visible: true, order: 2 },
    { id: 'projects', label: '项目', path: '/projects', visible: true, order: 3 },
    { id: 'friends', label: '友链', path: '/friends', visible: true, order: 4 },
  ],
  homeModules: [],
  contact: {
    qqModalTitle: '加入北风 QQ 交流群',
    qqGroup: '',
    qqGroupNote: '加群请备注来源与关注方向。',
    qrImageUrl: '/covers/contact-qr.svg',
    email: 'contact@example.com',
    contactNote: '日常回复以 B站私信、邮件与 QQ 交流群为主。',
  },
  footer: {
    copyright: '© 北风博客',
    beian: '',
    showAboutLink: true,
    showAdminLink: true,
  },
  appearance: { ...DEFAULT_SITE_APPEARANCE },
};

const DEFAULT_COUNTS: ExplorerCounts = {
  articles: 4,
  videos: 3,
  tutorials: 2,
  projects: 2,
  resources: 4,
  friends: 4,
};

function getInitialSettings(): SiteSettings {
  const cached = getCachedSettings();
  if (cached) return cached;
  const settings = document.getElementById('site-settings')?.textContent;
  return settings ? JSON.parse(settings) as SiteSettings : DEFAULT_SETTINGS;
}

function AdminShell({
  settings,
  onNavigate,
  onSettingsUpdated,
  onAppearancePreviewChange,
}: {
  settings: SiteSettings;
  onNavigate: (path: string) => void;
  onSettingsUpdated: (next: SiteSettings) => void;
  onAppearancePreviewChange: (next: SiteAppearanceConfig | null) => void;
}) {
  const { lang, toggleLang, theme, toggleTheme } = useWorkspace();
  const t = UI_TEXT[lang];
  const displaySiteName =
    lang === 'en' ? settings.basic.siteEnName || t.siteName : settings.basic.siteName || t.siteName;

  const handleBackToBlog = () => {
    onAppearancePreviewChange(null);
    invalidatePublicCache();
    onNavigate('/');
  };

  return (
    <div className="anime-backdrop relative z-10 min-h-screen p-2 sm:p-4 lg:p-6">
      <div className="glass-panel mx-auto flex min-h-[calc(100vh-1rem)] max-w-[1280px] flex-col overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--bg-window)] shadow-[0_24px_60px_-28px_rgba(0,0,0,0.22)] sm:min-h-[calc(100vh-2rem)] lg:min-h-[calc(100vh-3rem)]">
        <header className="site-chrome flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--bg-chrome)] px-4 py-2.5">
          <div className="flex items-center gap-3">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                handleBackToBlog();
              }}
              className="rounded-[5px] px-1 py-0.5 hover:bg-[var(--bg-hover)]"
            >
              <BeifengLogo siteName={displaySiteName} avatarUrl={resolveAvatarUrl(settings.basic.creatorAvatarUrl)} size="sm" />
            </a>
            <span className="hidden sm:inline-block font-mono text-[11px] font-medium text-[var(--accent)]">
              ADMIN
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleLang}
              className="hidden sm:inline-flex h-8 items-center gap-1 rounded-[5px] border border-[var(--border)] bg-[var(--bg-card)] px-2.5 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)] cursor-pointer"
            >
              <Languages className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
              <span>{lang === 'zh' ? '中 / EN' : 'EN / 中'}</span>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="hidden sm:inline-flex h-8 items-center gap-1 rounded-[5px] border border-[var(--border)] bg-[var(--bg-card)] px-2.5 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)] cursor-pointer"
            >
              {theme === 'light' ? (
                <Moon className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
              ) : (
                <Sun className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
              )}
              <span>{theme === 'light' ? t.darkMode : t.lightMode}</span>
            </button>
            <button
              type="button"
              onClick={handleBackToBlog}
              className="inline-flex h-8 items-center gap-1 rounded-[5px] bg-[var(--accent)] px-3 text-xs font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.backToExplorer}</span>
            </button>
          </div>
        </header>

        <main className="flex-1">
          <AdminPage
            onNavigate={(path) => {
              onAppearancePreviewChange(null);
              invalidatePublicCache();
              onNavigate(path);
            }}
            onAppearancePreviewChange={onAppearancePreviewChange}
            onSettingsUpdated={(next) => {
              onAppearancePreviewChange(null);
              invalidatePublicCache();
              setCachedSettings(next);
              onSettingsUpdated(next);
            }}
          />
        </main>
      </div>
    </div>
  );
}

function WorkspaceApp() {
  const { route, navigate } = useRouter();
  const { setSiteDefaultTheme } = useWorkspace();
  const [settings, setSettings] = useState(getInitialSettings);
  const [previewAppearance, setPreviewAppearance] = useState<SiteAppearanceConfig | null>(null);
  const [counts, setCounts] = useState<ExplorerCounts>(() => getCachedCounts() || DEFAULT_COUNTS);
  const [contactOpen, setContactOpen] = useState(false);
  const wasAdminRef = useRef(false);
  const logoUrl = resolveAvatarUrl(settings.basic.creatorAvatarUrl);
  const defaultTheme = settings.appearance?.defaultTheme;

  useEffect(() => {
    if (defaultTheme) setSiteDefaultTheme(defaultTheme);
  }, [defaultTheme, setSiteDefaultTheme]);

  useEffect(() => {
    const icon = document.querySelector<HTMLLinkElement>('#blog-favicon') || document.createElement('link');
    icon.id = 'blog-favicon';
    icon.rel = 'icon';
    icon.href = logoUrl;
    if (!icon.isConnected) document.head.appendChild(icon);
  }, [logoUrl]);

  const refreshAndWarmCache = () => {
    api
      .getSettings()
      .then((res) => {
        setCachedSettings(res);
        setSettings(res);
      })
      .catch(() => {});
    api
      .getExplorerMeta()
      .then((res) => {
        if (res?.counts) {
          setCachedCounts(res.counts);
          setCounts(res.counts);
        }
      })
      .catch(() => {});
    if (!getCachedHome()) {
      api
        .getHome()
        .then((res) => {
          setCachedHome(res);
          if (res.counts) setCounts(res.counts);
        })
        .catch(() => {});
    }
    if (!getCachedResources('')) {
      api
        .getResources()
        .then((res) => setCachedResources('', res))
        .catch(() => {});
    }
    if (!getCachedFriends()) {
      api
        .getFriends()
        .then((res) => setCachedFriends(res))
        .catch(() => {});
    }
    if (!getCachedArticles('|||1')) {
      api
        .getArticles({ page: 1, pageSize: 9 })
        .then((res) => setCachedArticles('|||1', res))
        .catch(() => {});
    }
  };

  useEffect(() => {
    refreshAndWarmCache();
  }, []);

  const { pathname, params } = route;
  const searchQuery = params.get('s') || '';
  const isPreview = params.get('preview') === '1';
  const isAdminRoute = pathname === adminPagePath;

  useEffect(() => {
    if (isAdminRoute || isPreview) return;
    let sent = false;
    const recordVisit = () => {
      if (sent || document.visibilityState !== 'visible') return;
      sent = true;
      void fetch('/api/public/page-view', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pathname }),
        keepalive: true,
      }).catch(() => {});
    };
    recordVisit();
    document.addEventListener('visibilitychange', recordVisit);
    return () => document.removeEventListener('visibilitychange', recordVisit);
  }, [pathname, isAdminRoute, isPreview]);

  useEffect(() => {
    if (wasAdminRef.current && !isAdminRoute) {
      setPreviewAppearance(null);
      refreshAndWarmCache();
    }
    wasAdminRef.current = isAdminRoute;
  }, [isAdminRoute]);

  const effectiveAppearance = normalizeAppearanceSettings(
    isAdminRoute && previewAppearance ? previewAppearance : settings.appearance
  );
  const hasCustomBg = Boolean(effectiveAppearance.backgroundUrl);
  const panelAlpha = resolvePanelSurfaceAlpha(effectiveAppearance.panelOpacity, hasCustomBg);
  const panelBlurPx = hasCustomBg ? `${effectiveAppearance.panelBlurPx}px` : '0px';

  useLayoutEffect(() => {
    const rootEl = document.documentElement;
    rootEl.setAttribute('data-custom-bg', hasCustomBg ? 'true' : 'false');
    rootEl.style.setProperty('--site-panel-alpha', String(panelAlpha));
    rootEl.style.setProperty('--site-panel-blur', panelBlurPx);
  }, [hasCustomBg, panelAlpha, panelBlurPx]);

  const shellVars = {
    '--site-panel-alpha': String(panelAlpha),
    '--site-panel-blur': panelBlurPx,
  } as CSSProperties;

  const transitionKey =
    pathname === '/' && searchQuery
      ? '/search'
      : pathname === '/tools'
        ? '/projects'
        : pathname.startsWith('/articles/')
          ? '/articles/:slug'
          : pathname;

  const renderPage = () => {
    if (pathname === '/' && searchQuery) {
      return <SearchPage query={searchQuery} onNavigate={navigate} />;
    }
    if (pathname === '/') {
      return (
        <HomePage
          onNavigate={navigate}
          onOpenContact={() => setContactOpen(true)}
          initialSettings={settings}
          counts={counts}
        />
      );
    }
    if (pathname === '/tools' || pathname === '/projects') {
      return <ToolsPage settings={settings} onNavigate={navigate} />;
    }
    if (pathname.startsWith('/projects/')) {
      const slug = decodeURIComponent(pathname.slice('/projects/'.length));
      return <ProjectDetailPage slug={slug} preview={isPreview} onNavigate={navigate} />;
    }
    if (pathname === '/friends') {
      return <FriendsPage settings={settings} onOpenContact={() => setContactOpen(true)} />;
    }
    if (pathname === '/search') {
      return <SearchPage query={searchQuery} onNavigate={navigate} />;
    }
    if (pathname === '/articles') {
      if (params.get('view') === 'favorites') return <ArticleFavoritesPage onNavigate={navigate} />;
      return <ArticlesPage params={params} settings={settings} onNavigate={navigate} />;
    }
    if (pathname === '/tutorials') {
      return (
        <ArticlesPage
          params={new URLSearchParams('category=教程')}
          settings={settings}
          onNavigate={navigate}
        />
      );
    }
    if (pathname.startsWith('/articles/')) {
      const slug = decodeURIComponent(pathname.slice('/articles/'.length));
      return <ArticleDetailPage key={slug} slug={slug} preview={isPreview} onNavigate={navigate} />;
    }
    if (pathname === '/about') {
      return <AboutPage settings={settings} onOpenContact={() => setContactOpen(true)} />;
    }
    return <NotFoundPage onNavigate={navigate} />;
  };

  return (
    <div
      data-custom-bg={hasCustomBg ? 'true' : 'false'}
      style={shellVars}
      className="relative min-h-screen text-[var(--ink)]"
    >
      <SiteParallaxBackdrop
        backgroundUrl={effectiveAppearance.backgroundUrl}
        backgroundOpacity={effectiveAppearance.backgroundOpacity}
        motionEnhanced={effectiveAppearance.motionEnhanced}
      />
      <ClickInkSparks enabled={effectiveAppearance.clickParticlesEnabled} />

      {isAdminRoute ? (
        <motion.div
          key="admin-console"
          initial={{ opacity: 0.92, y: 3 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
        >
          <AdminShell
            settings={settings}
            onNavigate={navigate}
            onSettingsUpdated={setSettings}
            onAppearancePreviewChange={setPreviewAppearance}
          />
        </motion.div>
      ) : (
        <BlogShell
          pathname={pathname}
          settings={settings}
          onNavigate={navigate}
          onOpenContact={() => setContactOpen(true)}
        >
          <motion.div
            key={transitionKey}
            initial={{ opacity: 0.92, y: 3 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
          >
            {renderPage()}
          </motion.div>
        </BlogShell>
      )}

      <ContactModal
        open={contactOpen}
        onClose={() => setContactOpen(false)}
        settings={settings}
      />
    </div>
  );
}

export default function App() {
  return (
    <WorkspaceProvider>
      <WorkspaceApp />
    </WorkspaceProvider>
  );
}
