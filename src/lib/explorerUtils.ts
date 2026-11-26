import type { WorkspaceLang } from './workspaceContext';

export interface BreadcrumbSegment {
  label: string;
  path: string;
}

export type ExplorerViewMode = 'grid' | 'details';
export type ExplorerSortField = 'order' | 'name' | 'category' | 'date';
export type ExplorerSortDirection = 'asc' | 'desc';

const SECTION_LABELS: Record<'zh' | 'en', Record<string, string>> = {
  zh: {
    articles: '文章与飞书',
    videos: 'B站视频',
    tutorials: '实操教程',
    projects: '开源项目',
    resources: '工具与资源',
    about: '关于北风',
    search: '搜索结果',
    admin: '后台配置',
    'wp-admin': '后台配置',
  },
  en: {
    articles: 'Articles & Feishu',
    videos: 'Bilibili Videos',
    tutorials: 'Tutorials',
    projects: 'Projects',
    resources: 'Tools & Links',
    about: 'About',
    search: 'Search',
    admin: 'Admin',
    'wp-admin': 'Admin',
  },
};

export function buildBreadcrumbs(
  pathname: string,
  search = '',
  detailTitle?: string,
  lang: WorkspaceLang = 'zh'
): BreadcrumbSegment[] {
  const rootLabel = lang === 'en' ? 'Beifeng Drive' : '北风工作台';
  const crumbs: BreadcrumbSegment[] = [{ label: rootLabel, path: '/' }];
  const params = new URLSearchParams(search);
  const query = params.get('s');
  if (pathname === '/' && query) {
    crumbs.push({
      label: lang === 'en' ? `Search "${query}"` : `搜索 “${query}”`,
      path: `/?s=${encodeURIComponent(query)}`,
    });
    return crumbs;
  }
  if (pathname === '/' || !pathname) {
    return crumbs;
  }

  const parts = pathname.split('/').filter(Boolean);
  if (parts.length === 0) return crumbs;

  const rootSeg = parts[0];
  const segLabel = SECTION_LABELS[lang][rootSeg] || rootSeg;
  const rootPath = `/${rootSeg}`;
  crumbs.push({ label: segLabel, path: rootPath });

  if (parts.length > 1) {
    const rawSlug = decodeURIComponent(parts.slice(1).join('/'));
    crumbs.push({
      label: detailTitle || rawSlug,
      path: pathname,
    });
  }

  return crumbs;
}

export function getParentPath(pathname: string): string | null {
  if (!pathname || pathname === '/') return null;
  const parts = pathname.split('/').filter(Boolean);
  if (parts.length <= 1) return '/';
  if (parts[0] === 'tools') return '/';
  return `/${parts[0]}`;
}

export function sortExplorerItems<
  T extends {
    title?: string;
    name?: string;
    category: string;
    displayOrder: number;
    publishedAt?: string;
    updatedAt: string;
  }
>(items: T[], field: ExplorerSortField, direction: ExplorerSortDirection): T[] {
  const dir = direction === 'asc' ? 1 : -1;
  return [...items].sort((a, b) => {
    if (field === 'order') {
      if (a.displayOrder !== b.displayOrder) {
        return (a.displayOrder - b.displayOrder) * dir;
      }
      const da = Date.parse(a.publishedAt || a.updatedAt || '1970-01-01');
      const db = Date.parse(b.publishedAt || b.updatedAt || '1970-01-01');
      return db - da;
    }
    if (field === 'name') {
      const na = a.title || a.name || '';
      const nb = b.title || b.name || '';
      return na.localeCompare(nb, 'zh-CN') * dir;
    }
    if (field === 'category') {
      return (a.category || '').localeCompare(b.category || '', 'zh-CN') * dir;
    }
    const da = Date.parse(a.publishedAt || a.updatedAt || '1970-01-01');
    const db = Date.parse(b.publishedAt || b.updatedAt || '1970-01-01');
    return (da - db) * dir;
  });
}
