import { useCallback, useEffect, useRef, useState } from 'react';
import {
  FileText,
  FolderGit2,
  LayoutDashboard,
  Link2,
  LogOut,
  SlidersHorizontal,
} from 'lucide-react';
import { api } from '../lib/api';
import {
  getCachedAuthStatus,
  invalidatePublicCache,
  setCachedAuthStatus,
} from '../lib/publicCache';
import { useWorkspace } from '../lib/workspaceContext';
import { AdminLogin } from '../components/admin/AdminLogin';
import {
  FeishuBlockEditor,
  FeishuProjectStudio,
} from '../components/admin/FeishuBlockEditor';
import { FriendsManager } from '../components/admin/ContentManagers';
import { BackupManager, SettingsManager } from '../components/admin/SettingsAndBackup';
import type { SiteAppearanceConfig } from '../lib/contentUtils';
import type { AdminUser, DatabaseState, SiteSettings, TrafficStats } from '../lib/types';

type AdminTab =
  | 'overview'
  | 'articles'
  | 'projects'
  | 'friends'
  | 'settings';

const ADMIN_TABS: Array<{
  id: AdminTab;
  labelZh: string;
  labelEn: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'overview', labelZh: '概览', labelEn: 'Overview', icon: LayoutDashboard },
  { id: 'articles', labelZh: '写文章', labelEn: 'Articles', icon: FileText },
  { id: 'projects', labelZh: '项目管理', labelEn: 'Projects', icon: FolderGit2 },
  { id: 'friends', labelZh: '友链管理', labelEn: 'Friends', icon: Link2 },
  { id: 'settings', labelZh: 'UI管理', labelEn: 'UI Config', icon: SlidersHorizontal },
];

export function AdminPage({
  onNavigate,
  onSettingsUpdated,
  onAppearancePreviewChange,
}: {
  onNavigate: (path: string) => void;
  onSettingsUpdated: (next: SiteSettings) => void;
  onAppearancePreviewChange?: (next: SiteAppearanceConfig | null) => void;
}) {
  const { lang } = useWorkspace();
  const [user, setUser] = useState<AdminUser | null>(null);
  const [db, setDb] = useState<DatabaseState | null>(null);
  const [loading, setLoading] = useState(() => getCachedAuthStatus() !== false);
  const [tab, setTab] = useState<AdminTab>('overview');
  const [traffic, setTraffic] = useState<TrafficStats | null>(null);
  const [trafficError, setTrafficError] = useState(false);
  const onSettingsUpdatedRef = useRef(onSettingsUpdated);
  onSettingsUpdatedRef.current = onSettingsUpdated;

  const loadBootstrap = useCallback(
    async () => {
      invalidatePublicCache();
      try {
        const res = await api.getAdminBootstrap();
        setCachedAuthStatus(true);
        setUser(res.user);
        setDb(res.data);
        onSettingsUpdatedRef.current(res.data.settings);
      } catch {
        setCachedAuthStatus(false);
        setUser(null);
        setDb(null);
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    void loadBootstrap();
  }, [loadBootstrap]);

  useEffect(() => {
    if (!user || (tab !== 'overview' && tab !== 'articles')) return;
    let active = true;
    setTrafficError(false);
    api.getTrafficStats().then((stats) => {
      if (active) setTraffic(stats);
    }).catch(() => {
      if (active) setTrafficError(true);
    });
    return () => { active = false; };
  }, [tab, user]);

  if (loading && !user) {
    return (
      <div className="py-20 text-center text-sm text-[var(--ink-subtle)]">
        {lang === 'en' ? 'Opening Admin...' : '正在加载工作台...'}
      </div>
    );
  }

  if (!user || !db) {
    return (
      <AdminLogin
        onSuccess={() => void loadBootstrap()}
        onNavigate={onNavigate}
      />
    );
  }

  const isAdmin = user.role === 'admin';

  return (
    <div className="mx-auto max-w-[1380px] px-3 py-4 sm:px-6">
      {/* Concise Top Admin Navigation Bar */}
      <div className="glass-panel mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] px-4 py-2.5 shadow-2xs">
        <nav
          aria-label="Admin Workspace Tabs"
          className="flex flex-wrap items-center gap-1.5"
        >
          {ADMIN_TABS.map((t) => {
            const active = tab === t.id;
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex h-8 items-center gap-1.5 rounded-[5px] px-3.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[var(--accent)] text-white shadow-xs'
                    : 'text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{lang === 'en' ? t.labelEn : t.labelZh}</span>
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2.5">
          <span className="hidden xl:inline-block text-xs text-[var(--ink-subtle)]">
            {user.displayName}
          </span>
          <button
            type="button"
            onClick={async () => {
              await api.logout();
              setCachedAuthStatus(false);
              setUser(null);
              setDb(null);
            }}
            className="inline-flex h-8 items-center gap-1 rounded-[5px] border border-[var(--border)] bg-[var(--bg-subtle)] px-2.5 text-xs font-medium text-[var(--ink-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--ink)] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{lang === 'en' ? 'Logout' : '退出'}</span>
          </button>
        </div>
      </div>

      {/* Main Workspace Viewport */}
      <div>
        {tab === 'overview' && (
          <div className="space-y-4">
            <section aria-labelledby="traffic-heading" className="glass-panel rounded-lg border border-[var(--border)] bg-[var(--bg-card)] px-4 py-3 sm:px-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 id="traffic-heading" className="text-sm font-semibold text-[var(--ink)]">博客浏览量</h2>
                {trafficError && <span role="status" className="text-xs text-[var(--ink-muted)]">暂时无法获取</span>}
              </div>
              <dl className="grid grid-cols-3 divide-x divide-[var(--border)]">
                {[
                  { label: '今日', value: traffic?.today },
                  { label: '近 7 天', value: traffic?.last7Days },
                  { label: '累计', value: traffic?.total },
                ].map(({ label, value }, index) => (
                  <div key={label} className={index ? 'min-w-0 px-3 sm:px-5' : 'min-w-0 pr-3'}>
                    <dt className="text-xs text-[var(--ink-muted)]">{label}</dt>
                    <dd className="mt-1 break-all text-lg font-semibold text-[var(--ink)] tabular-nums sm:text-2xl">
                      {value?.toLocaleString('zh-CN') ?? '—'}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
            <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
              {[
                {
                  label: '写文章',
                  count: db.articles.length,
                  sub: `${db.articles.filter((x) => x.status === 'published').length} 篇已发布`,
                  target: 'articles' as AdminTab,
                },
                {
                  label: '项目管理',
                  count: db.projects.length,
                  sub: `${db.projects.filter((x) => x.status === 'published').length} 个已发布`,
                  target: 'projects' as AdminTab,
                },
                {
                  label: '友链管理',
                  count: (db.friends || []).length,
                  sub: `${(db.friends || []).filter((x) => x.status === 'published').length} 个已发布`,
                  target: 'friends' as AdminTab,
                },
                {
                  label: 'UI管理',
                  count: 7,
                  sub: '首页 · 自定义背景 · 文章 · 项目 · 友链 · 页眉页脚',
                  target: 'settings' as AdminTab,
                },
              ].map((stat) => (
                <button
                  key={stat.label}
                  type="button"
                  onClick={() => setTab(stat.target)}
                  className="glass-panel rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-4 text-left transition-colors hover:border-[var(--accent)] cursor-pointer"
                >
                  <p className="text-xs font-medium text-[var(--ink-muted)]">{stat.label}</p>
                  <p className="mt-1.5 font-mono text-2xl font-bold text-[var(--ink)] tabular-nums">
                    {stat.count}
                  </p>
                  <p className="mt-1 text-[11px] text-[var(--ink-subtle)] truncate">{stat.sub}</p>
                </button>
              ))}
            </div>

            <BackupManager isAdmin={isAdmin} onRestored={loadBootstrap} />
          </div>
        )}

        {tab === 'articles' && (
          <FeishuBlockEditor
            items={db.articles}
            categories={db.articleCategories}
            articleViews={traffic?.articles}
            media={db.media}
            onRefresh={loadBootstrap}
            onNavigate={onNavigate}
          />
        )}

        {tab === 'projects' && (
          <FeishuProjectStudio
            items={db.projects}
            media={db.media}
            onRefresh={loadBootstrap}
            onNavigate={onNavigate}
          />
        )}

        {tab === 'friends' && (
          <FriendsManager
            items={db.friends || []}
            onRefresh={loadBootstrap}
          />
        )}

        {tab === 'settings' && (
          <SettingsManager
            settings={db.settings}
            homeChoices={{
              articles: db.articles.filter(item => item.status === 'published').map(item => ({ id: item.id, label: item.title })),
              projects: db.projects.filter(item => item.status === 'published').map(item => ({ id: item.id, label: item.name })),
              friends: (db.friends || []).filter(item => item.status === 'published').map(item => ({ id: item.id, label: item.name })),
            }}
            media={db.media}
            isAdmin={isAdmin}
            onMediaUploaded={(item) =>
              setDb((prev) => (prev ? { ...prev, media: [item, ...prev.media] } : prev))
            }
            onAppearancePreviewChange={onAppearancePreviewChange}
            onSaved={(next) => {
              invalidatePublicCache();
              setDb({ ...db, settings: next });
              onSettingsUpdated(next);
            }}
          />
        )}
      </div>
    </div>
  );
}
