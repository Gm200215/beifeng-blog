import type {
  AdminUser,
  ArticleItem,
  DatabaseState,
  ExplorerCounts,
  MediaItem,
  PaginatedResult,
  ProjectItem,
  ResourceItem,
  SiteSettings,
  TaxonomyItem,
  TutorialItem,
  VideoItem,
} from './types';

try {
  window.localStorage.removeItem('cy_session_token');
  window.localStorage.removeItem('cy_session_nonce');
} catch {
  // Storage may be unavailable in restricted browser contexts.
}

let currentNonce = '';

export function setApiNonce(nonce: string) {
  currentNonce = nonce;
}

async function requestJson<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers || {});
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (currentNonce) {
    headers.set('X-CY-Nonce', currentNonce);
  }
  const res = await fetch(url, {
    ...init,
    credentials: 'include',
    headers,
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data.error || `请求失败 (${res.status})`);
  }
  return data;
}

const publicRequests = new Map<string, Promise<unknown>>();

function requestPublicJson<T>(url: string): Promise<T> {
  const pending = publicRequests.get(url);
  if (pending) return pending as Promise<T>;
  const request = requestJson<T>(url).finally(() => publicRequests.delete(url));
  publicRequests.set(url, request);
  return request;
}

export interface HomeResponse {
  settings: SiteSettings;
  friends: import('./types').FriendLinkItem[];
  counts?: ExplorerCounts;
  modules: Array<{
    id: 'articles' | 'videos' | 'tutorials' | 'projects' | 'resources';
    title: string;
    subtitle: string;
    limit: number;
    items: Array<ArticleItem | VideoItem | TutorialItem | ProjectItem | ResourceItem>;
  }>;
}

export const api = {
  getHeartCount: () => requestJson<{ count: number }>('/api/public/hearts', { cache: 'no-store' }),

  addHeart: () => requestJson<{ count: number }>('/api/public/hearts', {
    method: 'POST',
    body: '{}',
    keepalive: true,
  }),

  getSettings: () => requestJson<SiteSettings>('/api/public/settings'),
  getExplorerMeta: () => requestJson<{ counts: ExplorerCounts }>('/api/public/explorer-meta'),
  getHome: () => requestPublicJson<HomeResponse>('/api/public/home'),

  getArticles: (params: { q?: string; category?: string; tag?: string; page?: number; pageSize?: number; preview?: boolean }) => {
    const sp = new URLSearchParams();
    if (params.q) sp.set('q', params.q);
    if (params.category) sp.set('category', params.category);
    if (params.tag) sp.set('tag', params.tag);
    if (params.page) sp.set('page', String(params.page));
    if (params.pageSize) sp.set('pageSize', String(params.pageSize));
    if (params.preview) sp.set('preview', '1');
    return requestJson<PaginatedResult<ArticleItem> & { categories: string[]; tags: string[] }>(
      `/api/public/articles?${sp.toString()}`
    );
  },

  getArticleBySlug: (slug: string, preview = false) =>
    requestJson<{ item: ArticleItem; related: ArticleItem[] }>(
      `/api/public/articles/${encodeURIComponent(slug)}${preview ? '?preview=1' : ''}`
    ),

  getVideos: (params: { q?: string; category?: string; page?: number; pageSize?: number; preview?: boolean }) => {
    const sp = new URLSearchParams();
    if (params.q) sp.set('q', params.q);
    if (params.category) sp.set('category', params.category);
    if (params.page) sp.set('page', String(params.page));
    if (params.pageSize) sp.set('pageSize', String(params.pageSize));
    if (params.preview) sp.set('preview', '1');
    return requestJson<PaginatedResult<VideoItem> & { categories: string[] }>(
      `/api/public/videos?${sp.toString()}`
    );
  },

  getVideoBySlug: (slug: string, preview = false) =>
    requestJson<{ item: VideoItem }>(
      `/api/public/videos/${encodeURIComponent(slug)}${preview ? '?preview=1' : ''}`
    ),

  getTutorials: (params: { q?: string; category?: string; page?: number; pageSize?: number; preview?: boolean }) => {
    const sp = new URLSearchParams();
    if (params.q) sp.set('q', params.q);
    if (params.category) sp.set('category', params.category);
    if (params.page) sp.set('page', String(params.page));
    if (params.pageSize) sp.set('pageSize', String(params.pageSize));
    if (params.preview) sp.set('preview', '1');
    return requestJson<PaginatedResult<TutorialItem> & { categories: string[] }>(
      `/api/public/tutorials?${sp.toString()}`
    );
  },

  getTutorialBySlug: (slug: string, preview = false) =>
    requestJson<{
      item: TutorialItem;
      linkedProject: ProjectItem | null;
      linkedVideo: VideoItem | null;
    }>(`/api/public/tutorials/${encodeURIComponent(slug)}${preview ? '?preview=1' : ''}`),

  getResources: (category?: string, preview = false) => {
    const sp = new URLSearchParams();
    if (category) sp.set('category', category);
    if (preview) sp.set('preview', '1');
    const request = preview ? requestJson : requestPublicJson;
    return request<{
      projects: ProjectItem[];
      resources: ResourceItem[];
      categories: string[];
    }>(`/api/public/resources?${sp.toString()}`);
  },

  getProjectBySlug: (slug: string, preview = false) =>
    requestJson<{ item: ProjectItem; relatedTutorials: TutorialItem[] }>(
      `/api/public/projects/${encodeURIComponent(slug)}${preview ? '?preview=1' : ''}`
    ),

  searchAll: (q: string) =>
    requestJson<{
      query: string;
      articles: ArticleItem[];
      videos: VideoItem[];
      tutorials: TutorialItem[];
      projects: ProjectItem[];
      resources: ResourceItem[];
    }>(`/api/public/search?s=${encodeURIComponent(q)}`),

  // Auth & Admin
  getAuthMe: async () => {
    const res = await requestJson<{
      authenticated: boolean;
      user: AdminUser | null;
      nonce: string | null;
    }>('/api/auth/me');
    if (res.authenticated && res.nonce) {
      setApiNonce(res.nonce);
    }
    return res;
  },

  login: async (username: string, password: string) => {
    const res = await requestJson<{ user: AdminUser; nonce: string }>(
      window.location.pathname,
      {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      }
    );
    setApiNonce(res.nonce);
    return res;
  },

  logout: async () => {
    await requestJson<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setApiNonce('');
  },

  getAdminBootstrap: async () => {
    const res = await requestJson<{ user: AdminUser; nonce: string; data: DatabaseState }>(
      '/api/admin/bootstrap'
    );
    setApiNonce(res.nonce);
    return res;
  },

  getTrafficStats: () => requestJson<import('./types').TrafficStats>('/api/admin/traffic'),

  createArticle: (payload: Partial<ArticleItem>) =>
    requestJson<{ item: ArticleItem }>('/api/admin/articles', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateArticle: (id: string, payload: Partial<ArticleItem>) =>
    requestJson<{ item: ArticleItem }>(`/api/admin/articles/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteArticle: (id: string, permanent = false) =>
    requestJson<{ ok: boolean }>(
      `/api/admin/articles/${encodeURIComponent(id)}${permanent ? '?permanent=1' : ''}`,
      { method: 'DELETE' }
    ),
  restoreArticle: (id: string) =>
    requestJson<{ item: ArticleItem }>(`/api/admin/articles/${encodeURIComponent(id)}/restore`, {
      method: 'POST',
    }),
  emptyArticleTrash: (ids: string[]) =>
    requestJson<{ deletedCount: number }>('/api/admin/articles/trash/empty', {
      method: 'POST',
      body: JSON.stringify({ ids }),
    }),
  renameArticleTag: (oldTag: string, newTag: string) =>
    requestJson<{ ok: boolean; updatedCount: number }>('/api/admin/articles/tags/rename', {
      method: 'POST',
      body: JSON.stringify({ oldTag, newTag }),
    }),
  deleteArticleTag: (tag: string) =>
    requestJson<{ ok: boolean; updatedCount: number }>('/api/admin/articles/tags/delete', {
      method: 'POST',
      body: JSON.stringify({ tag }),
    }),
  renameArticleCategory: (oldCategory: string, newCategory: string) =>
    requestJson<{ ok: boolean; updatedCount: number }>('/api/admin/articles/categories/rename', {
      method: 'POST',
      body: JSON.stringify({ oldCategory, newCategory }),
    }),
  createArticleCategory: (newCategory: string) =>
    requestJson<{ ok: boolean }>('/api/admin/articles/categories/create', {
      method: 'POST',
      body: JSON.stringify({ newCategory }),
    }),
  deleteArticleCategory: (oldCategory: string) =>
    requestJson<{ ok: boolean; updatedCount: number }>('/api/admin/articles/categories/delete', {
      method: 'POST',
      body: JSON.stringify({ oldCategory }),
    }),

  createVideo: (payload: Partial<VideoItem>) =>
    requestJson<{ item: VideoItem }>('/api/admin/videos', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateVideo: (id: string, payload: Partial<VideoItem>) =>
    requestJson<{ item: VideoItem }>(`/api/admin/videos/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteVideo: (id: string, permanent = false) =>
    requestJson<{ ok: boolean }>(
      `/api/admin/videos/${encodeURIComponent(id)}${permanent ? '?permanent=1' : ''}`,
      { method: 'DELETE' }
    ),

  createTutorial: (payload: Partial<TutorialItem>) =>
    requestJson<{ item: TutorialItem }>('/api/admin/tutorials', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateTutorial: (id: string, payload: Partial<TutorialItem>) =>
    requestJson<{ item: TutorialItem }>(`/api/admin/tutorials/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteTutorial: (id: string, permanent = false) =>
    requestJson<{ ok: boolean }>(
      `/api/admin/tutorials/${encodeURIComponent(id)}${permanent ? '?permanent=1' : ''}`,
      { method: 'DELETE' }
    ),

  createProject: (payload: Partial<ProjectItem>) =>
    requestJson<{ item: ProjectItem }>('/api/admin/projects', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateProject: (id: string, payload: Partial<ProjectItem>) =>
    requestJson<{ item: ProjectItem }>(`/api/admin/projects/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteProject: (id: string, permanent = false) =>
    requestJson<{ ok: boolean }>(
      `/api/admin/projects/${encodeURIComponent(id)}${permanent ? '?permanent=1' : ''}`,
      { method: 'DELETE' }
    ),
  renameProjectCategory: (oldCategory: string, newCategory: string) =>
    requestJson<{ ok: boolean; updatedCount: number }>('/api/admin/projects/categories/rename', {
      method: 'POST',
      body: JSON.stringify({ oldCategory, newCategory }),
    }),

  createResource: (payload: Partial<ResourceItem>) =>
    requestJson<{ item: ResourceItem }>('/api/admin/resources', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateResource: (id: string, payload: Partial<ResourceItem>) =>
    requestJson<{ item: ResourceItem }>(`/api/admin/resources/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteResource: (id: string, permanent = false) =>
    requestJson<{ ok: boolean }>(
      `/api/admin/resources/${encodeURIComponent(id)}${permanent ? '?permanent=1' : ''}`,
      { method: 'DELETE' }
    ),

  getFriends: (preview = false) =>
    (preview ? requestJson : requestPublicJson)<{ items: import('./types').FriendLinkItem[] }>(
      `/api/public/friends${preview ? '?preview=1' : ''}`
    ),
  createFriend: (payload: Partial<import('./types').FriendLinkItem>) =>
    requestJson<{ item: import('./types').FriendLinkItem }>('/api/admin/friends', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateFriend: (id: string, payload: Partial<import('./types').FriendLinkItem>) =>
    requestJson<{ item: import('./types').FriendLinkItem }>(
      `/api/admin/friends/${encodeURIComponent(id)}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    ),
  deleteFriend: (id: string, permanent = false) =>
    requestJson<{ ok: boolean }>(
      `/api/admin/friends/${encodeURIComponent(id)}${permanent ? '?permanent=1' : ''}`,
      { method: 'DELETE' }
    ),

  createTaxonomy: (payload: Partial<TaxonomyItem>) =>
    requestJson<{ item: TaxonomyItem }>('/api/admin/taxonomies', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteTaxonomy: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/admin/taxonomies/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  uploadMedia: (payload: {
    filename?: string;
    originalName?: string;
    mimeType: string;
    base64Data?: string;
    dataUrl?: string;
    alt?: string;
  }) =>
    requestJson<{ item: MediaItem }>('/api/admin/media', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  uploadMediaFile: (
    file: File,
    options: { alt?: string; onProgress?: (pct: number) => void } = {}
  ) =>
    new Promise<{ item: MediaItem }>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/admin/media/upload');
      xhr.withCredentials = true;

      if (currentNonce) {
        xhr.setRequestHeader('X-CY-Nonce', currentNonce);
      }
      xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
      xhr.setRequestHeader('X-File-Name', encodeURIComponent(file.name || 'upload.bin'));
      if (file.type) {
        xhr.setRequestHeader('X-File-Mime', file.type);
      }
      if (options.alt?.trim()) {
        xhr.setRequestHeader('X-File-Alt', encodeURIComponent(options.alt.trim()));
      }

      if (options.onProgress) {
        xhr.upload.onprogress = (ev) => {
          if (ev.lengthComputable && ev.total > 0) {
            const pct = Math.max(1, Math.min(99, Math.round((ev.loaded / ev.total) * 100)));
            options.onProgress?.(pct);
          }
        };
      }

      xhr.onload = () => {
        let parsed: { item?: MediaItem; error?: string } = {};
        try {
          parsed = JSON.parse(xhr.responseText || '{}') as { item?: MediaItem; error?: string };
        } catch {
          parsed = {};
        }
        if (xhr.status >= 200 && xhr.status < 300 && parsed.item) {
          options.onProgress?.(100);
          resolve({ item: parsed.item });
        } else {
          reject(new Error(parsed.error || `上传失败 (${xhr.status})`));
        }
      };

      xhr.onerror = () => reject(new Error('网络异常，图片上传失败'));
      xhr.onabort = () => reject(new Error('上传已取消'));
      xhr.send(file);
    }),

  deleteMedia: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/admin/media/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  updateSettings: (payload: Partial<SiteSettings>) =>
    requestJson<{ settings: SiteSettings }>('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  restoreBackup: (database: DatabaseState) =>
    requestJson<{ ok: boolean; counts: Record<string, number> }>('/api/admin/backup/restore', {
      method: 'POST',
      body: JSON.stringify({ database }),
    }),
};
