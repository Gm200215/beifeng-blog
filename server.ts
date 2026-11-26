import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { articleLinkTitle, articlePath } from './src/lib/articleLinks.ts';
import { HOME_DISPLAY_LIMITS } from './src/lib/homeDisplay.ts';
import { getTrafficStats, recordPageView } from './src/server/traffic.ts';
import {
  ensureDirectories,
  getUploadsDir,
  loadDatabase,
  saveDatabase,
} from './src/server/store.ts';
import {
  canPublicView,
  detectMediaMagicHeader,
  escapeHtmlText,
  filterAndPaginate,
  normalizeAppearanceSettings,
  sortByDisplayOrder,
} from './src/lib/contentUtils.ts';
import {
  generateSlug,
  validateExternalUrl,
  validateProjectRelatedUrl,
  validateSlug,
  validateVideoExternalUrl,
} from './src/lib/validation.ts';
import type {
  AdminUser,
  ArticleItem,
  ContentStatus,
  DatabaseState,
  FriendLinkItem,
  MediaItem,
  ProjectItem,
  ResourceItem,
  SiteSettings,
  TaxonomyItem,
  TutorialItem,
  VideoItem,
} from './src/lib/types.ts';

const localEnvFile = path.resolve('.env.local');
if (fs.existsSync(localEnvFile)) process.loadEnvFile(localEnvFile);

const PORT = 3000;
const INITIAL_HEART_COUNT = 24;
const PUBLIC_PAGE_PATHS = new Set([
  '/', '/articles', '/projects', '/tools', '/friends', '/search', '/tutorials', '/about',
]);
const SESSION_COOKIE = 'cunying_session';
const SESSION_SECRET = process.env.SESSION_SECRET || '';
const ADMIN_PATH = process.env.ADMIN_PATH || '';
const ADMIN_USER = process.env.ADMIN_USER || 'admin';
const ADMIN_PASS = process.env.ADMIN_PASS || '';
const EDITOR_PASS = process.env.EDITOR_PASS || '';

interface SessionPayload {
  username: string;
  displayName: string;
  role: 'admin' | 'editor';
  nonce: string;
  exp: number;
}

function getLoginUser(username: unknown, password: unknown): AdminUser | null {
  if (typeof username !== 'string' || typeof password !== 'string') return null;
  const name = username.trim();
  const isAdmin = name === ADMIN_USER;
  const expected = isAdmin ? ADMIN_PASS : name === 'editor' ? EDITOR_PASS : '';
  if (!expected) return null;
  const digest = (value: string) => crypto.createHash('sha256').update(value).digest();
  if (!crypto.timingSafeEqual(digest(password), digest(expected))) return null;
  return isAdmin
    ? { username: name, displayName: '北风管理员', role: 'admin' }
    : { username: name, displayName: '内容编辑', role: 'editor' };
}

function signSession(payload: SessionPayload): string {
  const data = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifySession(token: string | undefined): SessionPayload | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = Object.create(null);
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      // Ignore a malformed cookie without blocking the rest.
    }
  }
  return out;
}

function getSessionFromReq(req: express.Request): SessionPayload | null {
  const cookies = parseCookies(req.headers.cookie);
  return verifySession(cookies[SESSION_COOKIE]);
}

function requireAuth(
  req: express.Request,
  res: express.Response,
  options: { requireAdmin?: boolean; checkNonce?: boolean } = {}
): SessionPayload | null {
  const session = getSessionFromReq(req);
  if (!session) {
    res.status(401).json({ error: '请先登录管理后台' });
    return null;
  }
  if (options.requireAdmin && session.role !== 'admin') {
    res.status(403).json({ error: '当前账号仅具备编辑权限，无权修改站点系统设置' });
    return null;
  }
  if (options.checkNonce) {
    const headerNonce = String(req.headers['x-cy-nonce'] || '');
    if (!headerNonce || headerNonce !== session.nonce) {
      res.status(403).json({ error: '安全校验令牌（Nonce）无效或已过期，请刷新重试' });
      return null;
    }
  }
  return session;
}

function detectImageExtension(buffer: Buffer, declaredMime: string): { ext: string; mime: string } | null {
  return detectMediaMagicHeader(buffer, declaredMime);
}

function buildPublicHomePayload(db: DatabaseState) {
  const publishedArticles = sortByDisplayOrder(
    db.articles.filter((a) => canPublicView(a.status, false))
  );
  const publishedVideos = sortByDisplayOrder(
    db.videos.filter((v) => canPublicView(v.status, false))
  );
  const publishedTutorials = sortByDisplayOrder(
    db.tutorials.filter((t) => canPublicView(t.status, false))
  );
  const publishedProjects = sortByDisplayOrder(
    db.projects.filter((p) => canPublicView(p.status, false))
  );
  const publishedResources = sortByDisplayOrder(
    db.resources.filter((r) => canPublicView(r.status, false))
  );
  const publishedFriends = sortByDisplayOrder((db.friends || []).filter(f => f.status === 'published'));
  const homeSelection = db.settings.homeSelection;
  const selectItems = <T extends { id: string }>(
    list: T[],
    section: keyof typeof HOME_DISPLAY_LIMITS,
  ) => {
    const byId = new Map(list.map(item => [item.id, item]));
    return (homeSelection?.[section] ?? []).flatMap(id => {
      const item = byId.get(id);
      if (!item) return [];
      byId.delete(id);
      return [item];
    }).slice(0, HOME_DISPLAY_LIMITS[section]);
  };

  const pickFeatured = <T extends { featured: boolean }>(list: T[], limit: number): T[] => {
    const featured = list.filter((x) => x.featured);
    const pool = featured.length > 0 ? featured : list;
    return pool.slice(0, limit);
  };

  const modules = [...db.settings.homeModules]
    .filter((m) => m.visible)
    .sort((a, b) => a.order - b.order)
    .map((m) => {
      if (m.id === 'articles') return { ...m, limit: HOME_DISPLAY_LIMITS.articles, items: selectItems(publishedArticles, 'articles') };
      if (m.id === 'videos') return { ...m, items: pickFeatured(publishedVideos, m.limit) };
      if (m.id === 'tutorials') return { ...m, items: pickFeatured(publishedTutorials, m.limit) };
      if (m.id === 'projects') return { ...m, limit: HOME_DISPLAY_LIMITS.projects, items: selectItems(publishedProjects, 'projects') };
      return { ...m, items: pickFeatured(publishedResources, m.limit) };
    });

  return {
    settings: db.settings,
    friends: selectItems(publishedFriends, 'friends'),
    counts: {
      articles: publishedArticles.length,
      videos: publishedVideos.length,
      tutorials: publishedTutorials.length,
      projects: publishedProjects.length,
      resources: publishedResources.length,
      friends: (db.friends || []).filter((f) => canPublicView(f.status, false)).length,
    },
    modules,
  };
}

async function startServer() {
  if (!/^\/[a-z0-9][a-z0-9-]{18,100}$/.test(ADMIN_PATH) || SESSION_SECRET.length < 32 ||
      ADMIN_PASS.length < 12 || (EDITOR_PASS && EDITOR_PASS.length < 12)) {
    throw new Error('Set ADMIN_PATH, a random SESSION_SECRET (at least 32 characters), and a strong ADMIN_PASS (at least 12 characters). EDITOR_PASS is optional.');
  }
  ensureDirectories();
  loadDatabase();

  const app = express();
  app.use((req, res, next) => {
    if (/^\/(?:admin|wp-admin|api\/auth\/login)(?:\/|$)/i.test(req.path)) {
      return res.sendStatus(404);
    }
    if (req.path === ADMIN_PATH) {
      res.set({
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
        'X-Robots-Tag': 'noindex, nofollow',
      });
    }
    next();
  });
  app.use('/api/admin', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  // --- Auth Routes ---
  app.post(ADMIN_PATH, express.json({ limit: '8kb' }), (req, res) => {
    if (req.path !== ADMIN_PATH) return res.sendStatus(404);
    const user = getLoginUser(req.body?.username, req.body?.password);
    if (!user) {
      res.status(401).json({ error: '账号或密码不正确' });
      return;
    }

    const nonce = crypto.randomBytes(16).toString('hex');
    const payload: SessionPayload = {
      ...user,
      nonce,
      exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
    };

    const token = signSession(payload);
    const isSecure = req.secure || req.headers['x-forwarded-proto'] === 'https';
    res.cookie(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isSecure,
      path: '/',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    res.json({ user, nonce });
  });

  app.post('/api/auth/logout', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.clearCookie(SESSION_COOKIE, { path: '/' });
    res.json({ ok: true });
  });

  app.get('/api/auth/me', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const session = getSessionFromReq(req);
    if (!session) {
      res.json({ authenticated: false, user: null, nonce: null });
      return;
    }
    res.json({
      authenticated: true,
      user: {
        username: session.username,
        displayName: session.displayName,
        role: session.role,
      },
      nonce: session.nonce,
    });
  });

  app.use('/uploads', express.static(getUploadsDir(), { maxAge: '7d' }));

  // --- Public Read APIs ---
  app.get(['/api/public/settings', '/wp-json/cunying/v1/public-settings'], (_req, res) => {
    const db = loadDatabase();
    res.json(db.settings);
  });

  app.get(['/api/public/home', '/wp-json/cunying/v1/home'], (_req, res) => {
    const db = loadDatabase();
    res.json(buildPublicHomePayload(db));
  });

  app.post('/api/public/page-view', express.json({ limit: '4kb' }), (req, res) => {
    const fetchSite = req.get('Sec-Fetch-Site');
    if ((fetchSite && fetchSite !== 'same-origin') || !req.is('application/json')) {
      return res.sendStatus(403);
    }
    if (getSessionFromReq(req)) return res.sendStatus(204);
    const pathname = req.body?.pathname;
    if (typeof pathname !== 'string' || pathname.length > 2048) return res.sendStatus(400);
    if (PUBLIC_PAGE_PATHS.has(pathname)) {
      recordPageView();
      return res.sendStatus(204);
    }
    const detail = /^\/(articles|projects)\/([^/]+)$/.exec(pathname);
    if (!detail) return res.sendStatus(204);
    let slug: string;
    try {
      slug = decodeURIComponent(detail[2]);
    } catch {
      return res.sendStatus(400);
    }
    const db = loadDatabase();
    if (detail[1] === 'articles') {
      const article = db.articles.find(item => item.slug === slug && item.status === 'published');
      if (article) recordPageView(article.id);
    } else if (db.projects.some(item => item.slug === slug && item.status === 'published')) {
      recordPageView();
    }
    return res.sendStatus(204);
  });

  app.get('/api/admin/traffic', (req, res) => {
    if (!requireAuth(req, res)) return;
    res.json(getTrafficStats());
  });

  app.use(express.json({ limit: '200mb' }));

  app.get('/api/public/hearts', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ count: loadDatabase().heartCount ?? INITIAL_HEART_COUNT });
  });

  app.post('/api/public/hearts', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!req.is('application/json')) {
      return res.status(415).json({ error: '请使用 JSON 请求' });
    }
    const db = loadDatabase();
    db.heartCount = (db.heartCount ?? INITIAL_HEART_COUNT) + 1;
    saveDatabase(db);
    return res.json({ count: db.heartCount });
  });

  app.get('/api/public/explorer-meta', (_req, res) => {
    const db = loadDatabase();
    const counts = {
      articles: db.articles.filter((a) => canPublicView(a.status, false)).length,
      videos: db.videos.filter((v) => canPublicView(v.status, false)).length,
      tutorials: db.tutorials.filter((t) => canPublicView(t.status, false)).length,
      projects: db.projects.filter((p) => canPublicView(p.status, false)).length,
      resources: db.resources.filter((r) => canPublicView(r.status, false)).length,
      friends: (db.friends || []).filter((f) => canPublicView(f.status, false)).length,
    };
    res.json({ counts });
  });

  app.get('/api/public/articles', (req, res) => {
    const db = loadDatabase();
    const session = getSessionFromReq(req);
    const preview = req.query.preview === '1' && Boolean(session);
    const list = sortByDisplayOrder(
      db.articles.filter((a) => canPublicView(a.status, preview))
    );
    const categories = db.articleCategories ?? [];
    const tags = Array.from(new Set(list.flatMap((a) => a.tags)));
    const result = filterAndPaginate(list, {
      query: String(req.query.q || ''),
      category: String(req.query.category || ''),
      tag: String(req.query.tag || ''),
      page: Number(req.query.page || 1),
      pageSize: Number(req.query.pageSize || 6),
    });
    res.json({ ...result, categories, tags });
  });

  app.get('/api/public/articles/:slug', (req, res) => {
    const db = loadDatabase();
    const session = getSessionFromReq(req);
    const preview = req.query.preview === '1' && Boolean(session);
    const item = db.articles.find(
      (a) => a.slug === req.params.slug && canPublicView(a.status, preview)
    );
    if (!item) {
      res.status(404).json({ error: '文章不存在或尚未发布' });
      return;
    }
    const related = sortByDisplayOrder(
      db.articles.filter((a) => a.id !== item.id && canPublicView(a.status, false))
    ).slice(0, 3);
    const storedAuthor = item.author?.trim();
    const author = !storedAuthor || storedAuthor === '北风管理员' || storedAuthor === '内容编辑'
      ? db.settings.basic.creatorHandle?.trim() || db.settings.basic.siteName?.trim() || ''
      : storedAuthor;
    res.json({ item: { ...item, author }, related });
  });

  app.get('/api/public/videos', (req, res) => {
    const db = loadDatabase();
    const session = getSessionFromReq(req);
    const preview = req.query.preview === '1' && Boolean(session);
    const list = sortByDisplayOrder(
      db.videos.filter((v) => canPublicView(v.status, preview))
    );
    const categories = Array.from(new Set(list.map((v) => v.category).filter(Boolean)));
    const result = filterAndPaginate(list, {
      query: String(req.query.q || ''),
      category: String(req.query.category || ''),
      tag: String(req.query.tag || ''),
      page: Number(req.query.page || 1),
      pageSize: Number(req.query.pageSize || 9),
    });
    res.json({ ...result, categories });
  });

  app.get('/api/public/videos/:slug', (req, res) => {
    const db = loadDatabase();
    const session = getSessionFromReq(req);
    const preview = req.query.preview === '1' && Boolean(session);
    const item = db.videos.find(
      (v) => v.slug === req.params.slug && canPublicView(v.status, preview)
    );
    if (!item) {
      res.status(404).json({ error: '视频介绍不存在或尚未发布' });
      return;
    }
    res.json({ item });
  });

  app.get('/api/public/tutorials', (req, res) => {
    const db = loadDatabase();
    const session = getSessionFromReq(req);
    const preview = req.query.preview === '1' && Boolean(session);
    const list = sortByDisplayOrder(
      db.tutorials.filter((t) => canPublicView(t.status, preview))
    );
    const categories = Array.from(new Set(list.map((t) => t.category).filter(Boolean)));
    const result = filterAndPaginate(list, {
      query: String(req.query.q || ''),
      category: String(req.query.category || ''),
      tag: String(req.query.tag || ''),
      page: Number(req.query.page || 1),
      pageSize: Number(req.query.pageSize || 6),
    });
    res.json({ ...result, categories });
  });

  app.get('/api/public/tutorials/:slug', (req, res) => {
    const db = loadDatabase();
    const session = getSessionFromReq(req);
    const preview = req.query.preview === '1' && Boolean(session);
    const item = db.tutorials.find(
      (t) => t.slug === req.params.slug && canPublicView(t.status, preview)
    );
    if (!item) {
      res.status(404).json({ error: '教程不存在或尚未发布' });
      return;
    }
    const linkedProject = item.linkedProjectSlug
      ? db.projects.find(
          (p) => p.slug === item.linkedProjectSlug && canPublicView(p.status, false)
        ) || null
      : null;
    const linkedVideo = item.linkedVideoSlug
      ? db.videos.find(
          (v) => v.slug === item.linkedVideoSlug && canPublicView(v.status, false)
        ) || null
      : null;
    res.json({ item, linkedProject, linkedVideo });
  });

  app.get('/api/public/resources', (req, res) => {
    const db = loadDatabase();
    const session = getSessionFromReq(req);
    const preview = req.query.preview === '1' && Boolean(session);
    const projects = sortByDisplayOrder(
      db.projects.filter((p) => canPublicView(p.status, preview))
    );
    const resources = sortByDisplayOrder(
      db.resources.filter((r) => canPublicView(r.status, preview))
    );
    const categories = Array.from(new Set(resources.map((r) => r.category).filter(Boolean)));
    const catFilter = String(req.query.category || '').trim();
    const filteredResources =
      catFilter && catFilter !== '全部'
        ? resources.filter((r) => r.category === catFilter)
        : resources;

    res.json({
      projects,
      resources: filteredResources,
      categories,
    });
  });

  app.get('/api/public/friends', (req, res) => {
    const db = loadDatabase();
    const session = getSessionFromReq(req);
    const preview = req.query.preview === '1' && Boolean(session);
    const items = sortByDisplayOrder(
      (db.friends || []).filter((f) => canPublicView(f.status, preview))
    );
    res.json({ items });
  });

  app.get('/api/public/projects/:slug', (req, res) => {
    const db = loadDatabase();
    const session = getSessionFromReq(req);
    const preview = req.query.preview === '1' && Boolean(session);
    const item = db.projects.find(
      (p) => p.slug === req.params.slug && canPublicView(p.status, preview)
    );
    if (!item) {
      res.status(404).json({ error: '项目介绍不存在或尚未发布' });
      return;
    }
    res.json({ item, relatedTutorials: [] });
  });

  app.get('/api/public/search', (req, res) => {
    const q = String(req.query.s || req.query.q || '').trim();
    const db = loadDatabase();
    if (!q) {
      res.json({ query: '', articles: [], videos: [], tutorials: [], projects: [], resources: [] });
      return;
    }

    const articles = filterAndPaginate(
      sortByDisplayOrder(db.articles.filter((a) => canPublicView(a.status, false))),
      { query: q, pageSize: 20 }
    ).items;
    const projects = filterAndPaginate(
      sortByDisplayOrder(db.projects.filter((p) => canPublicView(p.status, false))),
      { query: q, pageSize: 20 }
    ).items;

    res.json({ query: q, articles, videos: [], tutorials: [], projects, resources: [] });
  });

  // --- Admin Read & Overview ---
  app.get('/api/admin/bootstrap', (req, res) => {
    const session = requireAuth(req, res);
    if (!session) return;
    const db = loadDatabase();
    res.json({
      user: {
        username: session.username,
        displayName: session.displayName,
        role: session.role,
      },
      nonce: session.nonce,
      data: db,
    });
  });

  // --- Admin Article CRUD ---
  app.post('/api/admin/articles', (req, res) => {
    const session = requireAuth(req, res, { checkNonce: true });
    if (!session) return;
    const body = req.body as Partial<ArticleItem>;
    if (!body.title?.trim() || !body.summary?.trim()) {
      res.status(400).json({ error: '请填写文章标题和摘要' });
      return;
    }
    const slug = body.slug?.trim() ? body.slug.trim() : generateSlug(body.title, 'article');
    if (!validateSlug(slug)) {
      res.status(400).json({ error: '文章别名仅支持中文、字母、数字与连字符' });
      return;
    }
    const db = loadDatabase();
    if (db.articles.some((a) => a.slug === slug)) {
      res.status(400).json({ error: '文章别名已存在，请更换其他别名' });
      return;
    }
    let normalizedDocUrl = '';
    if (body.externalDocUrl?.trim()) {
      const check = validateExternalUrl(body.externalDocUrl);
      if (!check.valid || !check.normalized) {
        res.status(400).json({ error: `飞书/外部文档链接无效：${check.error}` });
        return;
      }
      normalizedDocUrl = check.normalized;
    }
    const now = new Date().toISOString();
    const status: ContentStatus = body.status || 'draft';
    const item: ArticleItem = {
      id: `art-${Date.now().toString(36)}`,
      title: body.title.trim(),
      slug,
      summary: body.summary.trim(),
      content: body.content || '',
      coverUrl: body.coverUrl || '/covers/editorial-architecture.svg',
      category: body.category?.trim() || '',
      tags: Array.isArray(body.tags) ? body.tags : [],
      externalDocUrl: normalizedDocUrl,
      status,
      featured: Boolean(body.featured),
      displayOrder: Number.isFinite(Number(body.displayOrder)) ? Number(body.displayOrder) : 10,
      author: '',
      publishedAt: status === 'published' ? now : '',
      updatedAt: now,
      revisions: [],
    };
    db.articles.unshift(item);
    saveDatabase(db);
    res.status(201).json({ item });
  });

  app.put('/api/admin/articles/:id', (req, res) => {
    const session = requireAuth(req, res, { checkNonce: true });
    if (!session) return;
    const db = loadDatabase();
    const idx = db.articles.findIndex((a) => a.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: '文章未找到' });
      return;
    }
    const existing = db.articles[idx];
    const body = req.body as Partial<ArticleItem>;
    if (existing.status === 'trash') {
      return res.status(409).json({ error: '请先从回收站恢复文章' });
    }
    if (body.title !== undefined && !body.title.trim()) {
      res.status(400).json({ error: '文章标题不能为空' });
      return;
    }
    const nextSlug = body.slug !== undefined ? body.slug.trim() : existing.slug;
    if (!validateSlug(nextSlug)) {
      res.status(400).json({ error: '文章别名格式不正确' });
      return;
    }
    if (db.articles.some((a) => a.id !== existing.id && a.slug === nextSlug)) {
      res.status(400).json({ error: '文章别名与现有内容冲突' });
      return;
    }
    let normalizedDocUrl = existing.externalDocUrl || '';
    if (body.externalDocUrl !== undefined) {
      if (body.externalDocUrl.trim() === '') {
        normalizedDocUrl = '';
      } else {
        const check = validateExternalUrl(body.externalDocUrl);
        if (!check.valid || !check.normalized) {
          res.status(400).json({ error: `飞书/外部文档链接无效：${check.error}` });
          return;
        }
        normalizedDocUrl = check.normalized;
      }
    }
    const now = new Date().toISOString();
    const nextStatus = body.status ?? existing.status;
    const revision = {
      id: `rev-${Date.now().toString(36)}`,
      title: existing.title,
      summary: existing.summary,
      content: existing.content,
      savedAt: existing.updatedAt,
      editor: session.displayName,
    };

    const updated: ArticleItem = {
      ...existing,
      ...body,
      title: (body.title ?? existing.title).trim(),
      slug: nextSlug,
      summary: (body.summary ?? existing.summary).trim(),
      category: (body.category ?? existing.category)?.trim() || '',
      externalDocUrl: normalizedDocUrl,
      status: nextStatus,
      statusBeforeTrash: nextStatus === 'trash' ? existing.status : undefined,
      trashedAt: nextStatus === 'trash' ? now : undefined,
      publishedAt:
        nextStatus === 'published' && !existing.publishedAt ? now : existing.publishedAt,
      updatedAt: now,
      revisions: [revision, ...(existing.revisions || [])].slice(0, 10),
    };
    db.articles[idx] = updated;
    saveDatabase(db);
    res.json({ item: updated });
  });

  app.delete('/api/admin/articles/:id', (req, res) => {
    const session = requireAuth(req, res, { checkNonce: true });
    if (!session) return;
    const db = loadDatabase();
    const idx = db.articles.findIndex((a) => a.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: '文章未找到' });
      return;
    }
    const article = db.articles[idx];
    if (req.query.permanent === '1') {
      if (article.status !== 'trash') {
        return res.status(409).json({ error: '只能彻底删除回收站里的文章' });
      }
      db.articles.splice(idx, 1);
    } else if (article.status !== 'trash') {
      const now = new Date().toISOString();
      article.statusBeforeTrash = article.status;
      article.status = 'trash';
      article.trashedAt = now;
      article.updatedAt = now;
    }
    saveDatabase(db);
    res.json({ ok: true });
  });

  app.post('/api/admin/articles/trash/empty', (req, res) => {
    if (!requireAuth(req, res, { checkNonce: true })) return;
    if (!Array.isArray(req.body?.ids) || req.body.ids.some((id: unknown) => typeof id !== 'string')) {
      return res.status(400).json({ error: '请选择要彻底删除的文章' });
    }
    const ids = new Set<string>(req.body.ids);
    const db = loadDatabase();
    const before = db.articles.length;
    db.articles = db.articles.filter(article => article.status !== 'trash' || !ids.has(article.id));
    saveDatabase(db);
    return res.json({ deletedCount: before - db.articles.length });
  });

  app.post('/api/admin/articles/:id/restore', (req, res) => {
    if (!requireAuth(req, res, { checkNonce: true })) return;
    const db = loadDatabase();
    const article = db.articles.find(item => item.id === req.params.id);
    if (!article) return res.status(404).json({ error: '文章未找到' });
    if (article.status === 'trash') {
      const previous = article.statusBeforeTrash;
      article.status = previous === 'published' || previous === 'pending' ? previous : 'draft';
      article.updatedAt = new Date().toISOString();
      delete article.statusBeforeTrash;
      delete article.trashedAt;
      saveDatabase(db);
    }
    return res.json({ item: article });
  });

  app.post('/api/admin/articles/tags/rename', (req, res) => {
    const session = requireAuth(req, res, { checkNonce: true });
    if (!session) return;
    const { oldTag, newTag } = req.body as { oldTag?: string; newTag?: string };
    const from = String(oldTag || '').trim();
    const to = String(newTag || '').trim();
    if (!from || !to) {
      res.status(400).json({ error: '请填写原标签与新标签名称' });
      return;
    }
    const db = loadDatabase();
    let updatedCount = 0;
    const now = new Date().toISOString();
    for (const art of db.articles) {
      if (art.tags.includes(from)) {
        art.tags = Array.from(new Set(art.tags.map((t) => (t === from ? to : t))));
        art.updatedAt = now;
        updatedCount++;
      }
    }
    saveDatabase(db);
    res.json({ ok: true, updatedCount });
  });

  app.post('/api/admin/articles/tags/delete', (req, res) => {
    const session = requireAuth(req, res, { checkNonce: true });
    if (!session) return;
    const { tag } = req.body as { tag?: string };
    const target = String(tag || '').trim();
    if (!target) {
      res.status(400).json({ error: '请指定要删除的标签' });
      return;
    }
    const db = loadDatabase();
    let updatedCount = 0;
    const now = new Date().toISOString();
    for (const art of db.articles) {
      if (art.tags.includes(target)) {
        art.tags = art.tags.filter((t) => t !== target);
        art.updatedAt = now;
        updatedCount++;
      }
    }
    saveDatabase(db);
    res.json({ ok: true, updatedCount });
  });

  const changeArticleCategory = (action: 'create' | 'rename' | 'delete'): express.RequestHandler => (req, res) => {
    if (!requireAuth(req, res, { checkNonce: true })) return;
    const { oldCategory, newCategory } = req.body || {};
    const from = typeof oldCategory === 'string' ? oldCategory.trim() : '';
    const to = typeof newCategory === 'string' ? newCategory.trim() : '';
    if ((action !== 'create' && !from) || (action !== 'delete' && !to)) {
      return res.status(400).json({ error: '请填写分类名称' });
    }

    const db = loadDatabase();
    const names = db.articleCategories ?? [];
    let updatedCount = 0;
    if (action === 'create') {
      db.articleCategories = [...names, to];
    } else if (from !== to) {
      const replacement = action === 'delete' ? '' : to;
      const updatedAt = new Date().toISOString();
      db.articleCategories = names.map(name => name === from ? replacement : name);
      for (const article of db.articles) {
        if (article.category?.trim() !== from) continue;
        article.category = replacement;
        article.updatedAt = updatedAt;
        updatedCount++;
      }
    }
    saveDatabase(db);
    return res.json({ ok: true, updatedCount, categories: db.articleCategories });
  };
  app.post('/api/admin/articles/categories/create', changeArticleCategory('create'));
  app.post('/api/admin/articles/categories/rename', changeArticleCategory('rename'));
  app.post('/api/admin/articles/categories/delete', changeArticleCategory('delete'));

  // --- Admin Video CRUD ---
  app.post('/api/admin/videos', (req, res) => {
    const session = requireAuth(req, res, { checkNonce: true });
    if (!session) return;
    const body = req.body as Partial<VideoItem>;
    if (!body.title?.trim() || !body.summary?.trim()) {
      res.status(400).json({ error: '请填写视频标题和简短介绍' });
      return;
    }
    const platform = body.platform || 'bilibili';
    const urlCheck = validateVideoExternalUrl(body.externalUrl || '', platform);
    if (!urlCheck.valid || !urlCheck.normalized) {
      res.status(400).json({ error: urlCheck.error });
      return;
    }
    const slug = body.slug?.trim() ? body.slug.trim() : generateSlug(body.title, 'video');
    if (!validateSlug(slug)) {
      res.status(400).json({ error: '视频别名仅支持中文、字母、数字与连字符' });
      return;
    }
    const db = loadDatabase();
    if (db.videos.some((v) => v.slug === slug)) {
      res.status(400).json({ error: '视频别名已存在' });
      return;
    }
    const now = new Date().toISOString();
    const status: ContentStatus = body.status || 'draft';
    const item: VideoItem = {
      id: `vid-${Date.now().toString(36)}`,
      title: body.title.trim(),
      slug,
      summary: body.summary.trim(),
      content: body.content || '',
      coverUrl: body.coverUrl || '/covers/video-timeline.svg',
      platform,
      externalUrl: urlCheck.normalized,
      playMode: body.playMode || 'external_link',
      videoCode: body.videoCode?.trim() || undefined,
      duration: body.duration?.trim() || undefined,
      author: body.author?.trim() || session.displayName,
      category: body.category?.trim() || '影像工作流',
      tags: Array.isArray(body.tags) ? body.tags : [],
      status,
      featured: Boolean(body.featured),
      displayOrder: Number.isFinite(Number(body.displayOrder)) ? Number(body.displayOrder) : 10,
      publishedAt: status === 'published' ? now : '',
      updatedAt: now,
    };
    db.videos.unshift(item);
    saveDatabase(db);
    res.status(201).json({ item });
  });

  app.put('/api/admin/videos/:id', (req, res) => {
    const session = requireAuth(req, res, { checkNonce: true });
    if (!session) return;
    const db = loadDatabase();
    const idx = db.videos.findIndex((v) => v.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: '视频条目未找到' });
      return;
    }
    const existing = db.videos[idx];
    const body = req.body as Partial<VideoItem>;
    const nextPlatform = body.platform ?? existing.platform;
    const nextRawUrl = body.externalUrl ?? existing.externalUrl;
    const urlCheck = validateVideoExternalUrl(nextRawUrl, nextPlatform);
    if (!urlCheck.valid || !urlCheck.normalized) {
      res.status(400).json({ error: urlCheck.error });
      return;
    }
    const nextSlug = body.slug !== undefined ? body.slug.trim() : existing.slug;
    if (!validateSlug(nextSlug)) {
      res.status(400).json({ error: '视频别名格式不正确' });
      return;
    }
    const now = new Date().toISOString();
    const nextStatus = body.status ?? existing.status;
    const updated: VideoItem = {
      ...existing,
      ...body,
      title: (body.title ?? existing.title).trim(),
      slug: nextSlug,
      summary: (body.summary ?? existing.summary).trim(),
      platform: nextPlatform,
      externalUrl: urlCheck.normalized,
      status: nextStatus,
      publishedAt:
        nextStatus === 'published' && !existing.publishedAt ? now : existing.publishedAt,
      updatedAt: now,
    };
    db.videos[idx] = updated;
    saveDatabase(db);
    res.json({ item: updated });
  });

  app.delete('/api/admin/videos/:id', (req, res) => {
    const session = requireAuth(req, res, { checkNonce: true });
    if (!session) return;
    const db = loadDatabase();
    const idx = db.videos.findIndex((v) => v.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: '视频条目未找到' });
      return;
    }
    if (req.query.permanent === '1') {
      db.videos.splice(idx, 1);
    } else {
      db.videos[idx].status = 'trash';
      db.videos[idx].updatedAt = new Date().toISOString();
    }
    saveDatabase(db);
    res.json({ ok: true });
  });

  // --- Admin Tutorial CRUD ---
  app.post('/api/admin/tutorials', (req, res) => {
    const session = requireAuth(req, res, { checkNonce: true });
    if (!session) return;
    const body = req.body as Partial<TutorialItem>;
    if (!body.title?.trim() || !body.summary?.trim()) {
      res.status(400).json({ error: '请填写教程标题和摘要' });
      return;
    }
    const slug = body.slug?.trim() ? body.slug.trim() : generateSlug(body.title, 'tutorial');
    if (!validateSlug(slug)) {
      res.status(400).json({ error: '教程别名格式不正确' });
      return;
    }
    const db = loadDatabase();
    if (db.tutorials.some((t) => t.slug === slug)) {
      res.status(400).json({ error: '教程别名已存在' });
      return;
    }
    const now = new Date().toISOString();
    const status: ContentStatus = body.status || 'draft';
    const item: TutorialItem = {
      id: `tut-${Date.now().toString(36)}`,
      title: body.title.trim(),
      slug,
      summary: body.summary.trim(),
      content: body.content || '',
      steps: Array.isArray(body.steps) ? body.steps : [],
      coverUrl: body.coverUrl || '/covers/tutorial-toolkit.svg',
      topic: body.topic?.trim() || '操作教程',
      difficulty: body.difficulty || '',
      linkedProjectSlug: body.linkedProjectSlug || undefined,
      linkedVideoSlug: body.linkedVideoSlug || undefined,
      category: body.category?.trim() || '内容管理',
      tags: Array.isArray(body.tags) ? body.tags : [],
      status,
      featured: Boolean(body.featured),
      displayOrder: Number.isFinite(Number(body.displayOrder)) ? Number(body.displayOrder) : 10,
      publishedAt: status === 'published' ? now : '',
      updatedAt: now,
    };
    db.tutorials.unshift(item);
    saveDatabase(db);
    res.status(201).json({ item });
  });

  app.put('/api/admin/tutorials/:id', (req, res) => {
    const session = requireAuth(req, res, { checkNonce: true });
    if (!session) return;
    const db = loadDatabase();
    const idx = db.tutorials.findIndex((t) => t.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: '教程未找到' });
      return;
    }
    const existing = db.tutorials[idx];
    const body = req.body as Partial<TutorialItem>;
    const nextSlug = body.slug !== undefined ? body.slug.trim() : existing.slug;
    if (!validateSlug(nextSlug)) {
      res.status(400).json({ error: '教程别名格式不正确' });
      return;
    }
    const now = new Date().toISOString();
    const nextStatus = body.status ?? existing.status;
    const updated: TutorialItem = {
      ...existing,
      ...body,
      title: (body.title ?? existing.title).trim(),
      slug: nextSlug,
      summary: (body.summary ?? existing.summary).trim(),
      status: nextStatus,
      publishedAt:
        nextStatus === 'published' && !existing.publishedAt ? now : existing.publishedAt,
      updatedAt: now,
    };
    db.tutorials[idx] = updated;
    saveDatabase(db);
    res.json({ item: updated });
  });

  app.delete('/api/admin/tutorials/:id', (req, res) => {
    const session = requireAuth(req, res, { checkNonce: true });
    if (!session) return;
    const db = loadDatabase();
    const idx = db.tutorials.findIndex((t) => t.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: '教程未找到' });
      return;
    }
    if (req.query.permanent === '1') {
      db.tutorials.splice(idx, 1);
    } else {
      db.tutorials[idx].status = 'trash';
      db.tutorials[idx].updatedAt = new Date().toISOString();
    }
    saveDatabase(db);
    res.json({ ok: true });
  });

  // --- Admin Project CRUD ---
  function readProjectDetailFields(body: Partial<ProjectItem>, res: express.Response) {
    const fields: Pick<Partial<ProjectItem>, 'showcaseNote' | 'relatedArticles'> = {};
    if (typeof body.showcaseNote === 'string') fields.showcaseNote = body.showcaseNote.trim();
    if (body.relatedArticles !== undefined) {
      const related = body.relatedArticles;
      if (!related || typeof related.url !== 'string' || typeof related.visible !== 'boolean' ||
          typeof related.title !== 'string' || typeof related.description !== 'string' ||
          typeof related.linkLabel !== 'string') {
        res.status(400).json({ error: '相关文章配置格式不正确' });
        return null;
      }
      const link = validateProjectRelatedUrl(related.url);
      if (!link.valid) {
        res.status(400).json({ error: '相关文章链接须为站内路径或完整的 HTTP / HTTPS 地址' });
        return null;
      }
      fields.relatedArticles = {
        visible: related.visible,
        title: related.title.trim(),
        description: related.description.trim(),
        linkLabel: related.linkLabel.trim(),
        url: link.normalized ?? '',
      };
    }
    return fields;
  }

  app.post('/api/admin/projects', (req, res) => {
    const session = requireAuth(req, res, { checkNonce: true });
    if (!session) return;
    const body = req.body as Partial<ProjectItem>;
    const detailFields = readProjectDetailFields(body, res);
    if (!detailFields) return;
    if (!body.name?.trim() || !body.summary?.trim()) {
      res.status(400).json({ error: '请填写项目名称与简介' });
      return;
    }
    const urlCheck = validateExternalUrl(body.officialUrl || '');
    if (!urlCheck.valid || !urlCheck.normalized) {
      res.status(400).json({ error: urlCheck.error });
      return;
    }
    const slug = body.slug?.trim() ? body.slug.trim() : generateSlug(body.name, 'project');
    if (!validateSlug(slug)) {
      res.status(400).json({ error: '项目别名格式不正确' });
      return;
    }
    const db = loadDatabase();
    const now = new Date().toISOString();
    const status: ContentStatus = body.status || 'draft';
    const item: ProjectItem = {
      id: `proj-${Date.now().toString(36)}`,
      name: body.name.trim(),
      slug,
      summary: body.summary.trim(),
      content: body.content || '',
      coverUrl: body.coverUrl || '/covers/project-24zhen.svg',
      projectStatus: body.projectStatus || '开源维护中',
      officialUrl: urlCheck.normalized,
      buttonLabel: body.buttonLabel?.trim() || '访问项目官网',
      isShowcaseOnly: body.isShowcaseOnly !== undefined ? Boolean(body.isShowcaseOnly) : true,
      ...detailFields,
      category: body.category?.trim() || '开源项目',
      status,
      featured: Boolean(body.featured),
      displayOrder: Number.isFinite(Number(body.displayOrder)) ? Number(body.displayOrder) : 10,
      publishedAt: status === 'published' ? now : '',
      updatedAt: now,
    };
    db.projects.unshift(item);
    saveDatabase(db);
    res.status(201).json({ item });
  });

  app.put('/api/admin/projects/:id', (req, res) => {
    const session = requireAuth(req, res, { checkNonce: true });
    if (!session) return;
    const db = loadDatabase();
    const idx = db.projects.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: '项目未找到' });
      return;
    }
    const existing = db.projects[idx];
    const body = req.body as Partial<ProjectItem>;
    const detailFields = readProjectDetailFields(body, res);
    if (!detailFields) return;
    const urlCheck = validateExternalUrl(body.officialUrl ?? existing.officialUrl);
    if (!urlCheck.valid || !urlCheck.normalized) {
      res.status(400).json({ error: urlCheck.error });
      return;
    }
    const now = new Date().toISOString();
    const nextStatus = body.status ?? existing.status;
    const updated: ProjectItem = {
      ...existing,
      ...body,
      showcaseNote: detailFields.showcaseNote ?? existing.showcaseNote,
      relatedArticles: detailFields.relatedArticles ?? existing.relatedArticles,
      name: (body.name ?? existing.name).trim(),
      summary: (body.summary ?? existing.summary).trim(),
      officialUrl: urlCheck.normalized,
      status: nextStatus,
      publishedAt:
        nextStatus === 'published' && !existing.publishedAt ? now : existing.publishedAt,
      updatedAt: now,
    };
    db.projects[idx] = updated;
    saveDatabase(db);
    res.json({ item: updated });
  });

  app.delete('/api/admin/projects/:id', (req, res) => {
    const session = requireAuth(req, res, { checkNonce: true });
    if (!session) return;
    const db = loadDatabase();
    const idx = db.projects.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: '项目未找到' });
      return;
    }
    if (req.query.permanent === '1') {
      db.projects.splice(idx, 1);
    } else {
      db.projects[idx].status = 'trash';
      db.projects[idx].updatedAt = new Date().toISOString();
    }
    saveDatabase(db);
    res.json({ ok: true });
  });

  app.post('/api/admin/projects/categories/rename', (req, res) => {
    const session = requireAuth(req, res, { checkNonce: true });
    if (!session) return;
    const { oldCategory, newCategory } = req.body as { oldCategory?: string; newCategory?: string };
    const from = String(oldCategory || '').trim();
    const to = String(newCategory || '').trim();
    if (!from || !to) {
      res.status(400).json({ error: '请填写原分类与新分类名称' });
      return;
    }
    const db = loadDatabase();
    let updatedCount = 0;
    const now = new Date().toISOString();
    for (const prj of db.projects) {
      if (prj.category === from) {
        prj.category = to;
        prj.updatedAt = now;
        updatedCount++;
      }
    }
    saveDatabase(db);
    res.json({ ok: true, updatedCount });
  });

  // --- Admin Resource CRUD ---
  app.post('/api/admin/resources', (req, res) => {
    const session = requireAuth(req, res, { checkNonce: true });
    if (!session) return;
    const body = req.body as Partial<ResourceItem>;
    if (!body.name?.trim() || !body.summary?.trim()) {
      res.status(400).json({ error: '请填写资源名称与简介' });
      return;
    }
    const urlCheck = validateExternalUrl(body.externalUrl || '');
    if (!urlCheck.valid || !urlCheck.normalized) {
      res.status(400).json({ error: urlCheck.error });
      return;
    }
    const slug = body.slug?.trim() ? body.slug.trim() : generateSlug(body.name, 'resource');
    const db = loadDatabase();
    const now = new Date().toISOString();
    const item: ResourceItem = {
      id: `res-${Date.now().toString(36)}`,
      name: body.name.trim(),
      slug,
      summary: body.summary.trim(),
      iconUrl: body.iconUrl || '/covers/tutorial-toolkit.svg',
      category: body.category?.trim() || '开发工具',
      externalUrl: urlCheck.normalized,
      sourceLabel: body.sourceLabel?.trim() || '外部网站',
      buttonLabel: body.buttonLabel?.trim() || '前往访问',
      status: body.status || 'draft',
      featured: Boolean(body.featured),
      displayOrder: Number.isFinite(Number(body.displayOrder)) ? Number(body.displayOrder) : 10,
      updatedAt: now,
    };
    db.resources.unshift(item);
    saveDatabase(db);
    res.status(201).json({ item });
  });

  app.put('/api/admin/resources/:id', (req, res) => {
    const session = requireAuth(req, res, { checkNonce: true });
    if (!session) return;
    const db = loadDatabase();
    const idx = db.resources.findIndex((r) => r.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: '资源未找到' });
      return;
    }
    const existing = db.resources[idx];
    const body = req.body as Partial<ResourceItem>;
    const urlCheck = validateExternalUrl(body.externalUrl ?? existing.externalUrl);
    if (!urlCheck.valid || !urlCheck.normalized) {
      res.status(400).json({ error: urlCheck.error });
      return;
    }
    const updated: ResourceItem = {
      ...existing,
      ...body,
      name: (body.name ?? existing.name).trim(),
      summary: (body.summary ?? existing.summary).trim(),
      externalUrl: urlCheck.normalized,
      updatedAt: new Date().toISOString(),
    };
    db.resources[idx] = updated;
    saveDatabase(db);
    res.json({ item: updated });
  });

  app.delete('/api/admin/resources/:id', (req, res) => {
    const session = requireAuth(req, res, { checkNonce: true });
    if (!session) return;
    const db = loadDatabase();
    const idx = db.resources.findIndex((r) => r.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: '资源未找到' });
      return;
    }
    if (req.query.permanent === '1') {
      db.resources.splice(idx, 1);
    } else {
      db.resources[idx].status = 'trash';
      db.resources[idx].updatedAt = new Date().toISOString();
    }
    saveDatabase(db);
    res.json({ ok: true });
  });

  // --- Admin Friend Link CRUD ---
  app.post('/api/admin/friends', (req, res) => {
    const session = requireAuth(req, res, { checkNonce: true });
    if (!session) return;
    const body = req.body as Partial<FriendLinkItem>;
    if (!body.name?.trim() || !body.description?.trim()) {
      res.status(400).json({ error: '请填写友链名称与简介' });
      return;
    }
    const urlCheck = validateExternalUrl(body.url || '');
    if (!urlCheck.valid || !urlCheck.normalized) {
      res.status(400).json({ error: urlCheck.error });
      return;
    }
    const db = loadDatabase();
    if (!Array.isArray(db.friends)) db.friends = [];
    const item: FriendLinkItem = {
      id: `fr-${Date.now().toString(36)}`,
      name: body.name.trim(),
      url: urlCheck.normalized,
      avatarUrl: body.avatarUrl?.trim() || '/covers/editorial-architecture.svg',
      description: body.description.trim(),
      tag: body.tag?.trim() || '个人博客',
      status: body.status || 'published',
      displayOrder: Number.isFinite(Number(body.displayOrder)) ? Number(body.displayOrder) : 10,
      updatedAt: new Date().toISOString(),
    };
    db.friends.unshift(item);
    saveDatabase(db);
    res.status(201).json({ item });
  });

  app.put('/api/admin/friends/:id', (req, res) => {
    const session = requireAuth(req, res, { checkNonce: true });
    if (!session) return;
    const db = loadDatabase();
    if (!Array.isArray(db.friends)) db.friends = [];
    const idx = db.friends.findIndex((f) => f.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: '友链未找到' });
      return;
    }
    const existing = db.friends[idx];
    const body = req.body as Partial<FriendLinkItem>;
    const urlCheck = validateExternalUrl(body.url ?? existing.url);
    if (!urlCheck.valid || !urlCheck.normalized) {
      res.status(400).json({ error: urlCheck.error });
      return;
    }
    const updated: FriendLinkItem = {
      ...existing,
      ...body,
      name: (body.name ?? existing.name).trim(),
      description: (body.description ?? existing.description).trim(),
      url: urlCheck.normalized,
      updatedAt: new Date().toISOString(),
    };
    db.friends[idx] = updated;
    saveDatabase(db);
    res.json({ item: updated });
  });

  app.delete('/api/admin/friends/:id', (req, res) => {
    const session = requireAuth(req, res, { checkNonce: true });
    if (!session) return;
    const db = loadDatabase();
    if (!Array.isArray(db.friends)) db.friends = [];
    const idx = db.friends.findIndex((f) => f.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: '友链未找到' });
      return;
    }
    if (req.query.permanent === '1') {
      db.friends.splice(idx, 1);
    } else {
      db.friends[idx].status = 'trash';
      db.friends[idx].updatedAt = new Date().toISOString();
    }
    saveDatabase(db);
    res.json({ ok: true });
  });

  // --- Admin Taxonomies ---
  app.post('/api/admin/taxonomies', (req, res) => {
    const session = requireAuth(req, res, { checkNonce: true });
    if (!session) return;
    const body = req.body as Partial<TaxonomyItem>;
    if (!body.name?.trim()) {
      res.status(400).json({ error: '请输入分类或标签名称' });
      return;
    }
    const db = loadDatabase();
    const item: TaxonomyItem = {
      id: `tax-${Date.now().toString(36)}`,
      name: body.name.trim(),
      slug: body.slug?.trim() || generateSlug(body.name, 'term'),
      description: body.description?.trim() || '',
      type: body.type === 'tag' ? 'tag' : 'category',
    };
    db.taxonomies.push(item);
    saveDatabase(db);
    res.status(201).json({ item });
  });

  app.delete('/api/admin/taxonomies/:id', (req, res) => {
    const session = requireAuth(req, res, { checkNonce: true });
    if (!session) return;
    const db = loadDatabase();
    db.taxonomies = db.taxonomies.filter((t) => t.id !== req.params.id);
    saveDatabase(db);
    res.json({ ok: true });
  });

  // --- High-Speed Streaming Binary Media Upload (No Size or Pixel Caps) ---
  app.post('/api/admin/media/upload', (req, res) => {
    const session = requireAuth(req, res, { checkNonce: true });
    if (!session) return;

    const decodeHeader = (val: unknown, fallback = '') => {
      const raw = String(val || '').trim();
      if (!raw) return fallback;
      try {
        return decodeURIComponent(raw);
      } catch {
        return raw;
      }
    };

    const resolvedFilename = decodeHeader(req.headers['x-file-name'], 'upload.bin');
    const declaredMime = decodeHeader(
      req.headers['x-file-mime'] || req.headers['content-type'],
      ''
    );
    const resolvedAlt = decodeHeader(req.headers['x-file-alt'], '');

    const uploadsDir = getUploadsDir();
    const tempPath = path.join(
      uploadsDir,
      `.tmp-${Date.now().toString(36)}-${crypto.randomBytes(6).toString('hex')}`
    );
    const ws = fs.createWriteStream(tempPath);

    let totalBytes = 0;
    const headChunks: Buffer[] = [];
    let headLen = 0;
    let settled = false;

    const cleanupTemp = () => {
      try {
        if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
      } catch {
        // ignore
      }
    };

    const fail = (status: number, errorMsg: string) => {
      if (settled) return;
      settled = true;
      ws.destroy();
      cleanupTemp();
      if (!res.headersSent) {
        res.status(status).json({ error: errorMsg });
      }
    };

    req.on('data', (chunk: Buffer) => {
      if (settled) return;
      totalBytes += chunk.length;
      if (headLen < 8192) {
        const take = chunk.subarray(0, 8192 - headLen);
        headChunks.push(take);
        headLen += take.length;
      }
      if (!ws.write(chunk)) {
        req.pause();
        ws.once('drain', () => {
          if (!settled) req.resume();
        });
      }
    });

    req.on('end', () => {
      if (!settled) ws.end();
    });

    req.on('aborted', () => fail(499, '上传已取消'));
    req.on('error', () => fail(400, '读取上传流失败'));
    ws.on('error', () => fail(500, '写入上传文件失败'));

    ws.on('finish', () => {
      if (settled) return;
      if (totalBytes === 0) {
        fail(400, '请选择要上传的图片或视频文件');
        return;
      }
      const headBuf = Buffer.concat(headChunks);
      let verified = detectImageExtension(headBuf, declaredMime);
      if (!verified && declaredMime === 'image/svg+xml' && totalBytes <= 5 * 1024 * 1024) {
        const fullSvg = fs.readFileSync(tempPath);
        verified = detectImageExtension(fullSvg, declaredMime);
      }
      if (!verified) {
        fail(400, '支持上传 PNG、JPG、WebP、GIF、AVIF、BMP、SVG 图片或 MP4、WebM 视频文件');
        return;
      }

      settled = true;
      const safeName = `${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}${verified.ext}`;
      const targetPath = path.join(uploadsDir, safeName);
      fs.renameSync(tempPath, targetPath);

      const db = loadDatabase();
      const item: MediaItem = {
        id: `med-${Date.now().toString(36)}`,
        filename: safeName,
        originalName: resolvedFilename,
        url: `/uploads/${safeName}`,
        alt: resolvedAlt.trim() || resolvedFilename,
        mimeType: verified.mime,
        size: totalBytes,
        uploadedAt: new Date().toISOString(),
      };
      db.media.unshift(item);
      saveDatabase(db);
      res.status(201).json({ item });
    });
  });

  // --- Admin Media Library Upload (JSON Base64 fallback, no size/pixel limits) ---
  app.post('/api/admin/media', (req, res) => {
    const session = requireAuth(req, res, { checkNonce: true });
    if (!session) return;
    const { filename, originalName, mimeType, base64Data, dataUrl, alt } = req.body as {
      filename?: string;
      originalName?: string;
      mimeType?: string;
      base64Data?: string;
      dataUrl?: string;
      alt?: string;
    };
    const resolvedFilename = filename || originalName;
    const resolvedBase64 = base64Data || dataUrl;
    if (!resolvedBase64 || !resolvedFilename) {
      res.status(400).json({ error: '请选择要上传的图片文件' });
      return;
    }
    const cleanedBase64 = resolvedBase64.includes(',') ? resolvedBase64.split(',')[1] : resolvedBase64;
    const buffer = Buffer.from(cleanedBase64, 'base64');
    const verified = detectImageExtension(buffer, mimeType || '');
    if (!verified) {
      res.status(400).json({ error: '支持上传 PNG、JPG、WebP、GIF、AVIF、BMP、SVG 图片或 MP4、WebM 视频文件' });
      return;
    }
    const safeName = `${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}${verified.ext}`;
    const targetPath = path.join(getUploadsDir(), safeName);
    fs.writeFileSync(targetPath, buffer);

    const db = loadDatabase();
    const item: MediaItem = {
      id: `med-${Date.now().toString(36)}`,
      filename: safeName,
      originalName: resolvedFilename,
      url: `/uploads/${safeName}`,
      alt: alt?.trim() || resolvedFilename,
      mimeType: verified.mime,
      size: buffer.length,
      uploadedAt: new Date().toISOString(),
    };
    db.media.unshift(item);
    saveDatabase(db);
    res.status(201).json({ item });
  });

  app.delete('/api/admin/media/:id', (req, res) => {
    const session = requireAuth(req, res, { checkNonce: true });
    if (!session) return;
    const db = loadDatabase();
    const target = db.media.find((m) => m.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: '媒体记录未找到' });
      return;
    }
    if (target.url.startsWith('/uploads/')) {
      const filePath = path.join(getUploadsDir(), path.basename(target.url));
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    }
    db.media = db.media.filter((m) => m.id !== req.params.id);
    saveDatabase(db);
    res.json({ ok: true });
  });

  // --- Admin Site Settings (Admin Role Only) ---
  app.put('/api/admin/settings', (req, res) => {
    const session = requireAuth(req, res, { requireAdmin: true, checkNonce: true });
    if (!session) return;
    const incoming = req.body as Partial<SiteSettings>;
    const db = loadDatabase();
    const homeSelection = { ...db.settings.homeSelection };
    for (const section of ['articles', 'projects', 'friends'] as const) {
      const ids = incoming.homeSelection?.[section];
      if (Array.isArray(ids)) {
        const allowed = new Set((db[section] || []).map(item => item.id));
        homeSelection[section] = [...new Set(ids.filter(id => allowed.has(id)))].slice(0, HOME_DISPLAY_LIMITS[section]);
      }
    }
    db.settings = {
      homeSelection,
      basic: { ...db.settings.basic, ...(incoming.basic || {}) },
      nav: Array.isArray(incoming.nav) ? incoming.nav : db.settings.nav,
      homeModules: Array.isArray(incoming.homeModules)
        ? incoming.homeModules
        : db.settings.homeModules,
      contact: { ...db.settings.contact, ...(incoming.contact || {}) },
      footer: {
        ...db.settings.footer,
        ...(incoming.footer || {}),
        beian: typeof incoming.footer?.beian === 'string' ? incoming.footer.beian.trim() : db.settings.footer.beian,
      },
      appearance: normalizeAppearanceSettings({
        ...(db.settings.appearance || {}),
        ...(incoming.appearance || {}),
      }),
    };
    saveDatabase(db);
    res.json({ settings: db.settings });
  });

  // --- Admin Backup Export & Restore Verification (Admin Role Only) ---
  app.get('/api/admin/backup/export', (req, res) => {
    const session = requireAuth(req, res, { requireAdmin: true });
    if (!session) return;
    const db = loadDatabase();
    res.setHeader('Content-Disposition', 'attachment; filename="cunying-backup.json"');
    res.json({
      exportedAt: new Date().toISOString(),
      exportedBy: session.username,
      database: db,
    });
  });

  app.post('/api/admin/backup/restore', (req, res) => {
    const session = requireAuth(req, res, { requireAdmin: true, checkNonce: true });
    if (!session) return;
    const body = req.body as { database?: DatabaseState };
    const candidate = body.database;
    if (
      !candidate ||
      !Array.isArray(candidate.articles) ||
      !Array.isArray(candidate.videos) ||
      !Array.isArray(candidate.tutorials) ||
      !Array.isArray(candidate.projects) ||
      !Array.isArray(candidate.resources) ||
      !candidate.settings
    ) {
      res.status(400).json({ error: '备份文件格式无效，缺少必要的数据表字段' });
      return;
    }
    const currentHeartCount = loadDatabase().heartCount ?? INITIAL_HEART_COUNT;
    const backupHeartCount = Number.isSafeInteger(candidate.heartCount) ? candidate.heartCount! : INITIAL_HEART_COUNT;
    const normalized: DatabaseState = {
      ...candidate,
      heartCount: Math.max(currentHeartCount, backupHeartCount),
      friends: Array.isArray(candidate.friends) ? candidate.friends : [],
      media: Array.isArray(candidate.media) ? candidate.media : [],
      taxonomies: Array.isArray(candidate.taxonomies) ? candidate.taxonomies : [],
    };
    saveDatabase(normalized);
    res.json({
      ok: true,
      counts: {
        articles: normalized.articles.length,
        videos: normalized.videos.length,
        tutorials: normalized.tutorials.length,
        projects: normalized.projects.length,
        resources: normalized.resources.length,
        friends: normalized.friends.length,
      },
    });
  });

  // --- Vite / Static SPA Middleware ---
  app.use('/api', (_req, res) => res.status(404).json({ error: '接口不存在' }));

  const isProd = process.env.NODE_ENV === 'production';
  const vite = isProd ? null : await createViteServer({
    server: { middlewareMode: true },
    appType: 'custom',
  });
  const distDir = path.resolve(process.cwd(), 'dist');
  const pageTemplate = path.resolve(isProd ? distDir : process.cwd(), 'index.html');
  const readPageTemplate = (settings: SiteSettings, isHome = false) => {
    const appearance = normalizeAppearanceSettings(settings.appearance);
    const theme = appearance.defaultTheme;
    const themeClass = theme === 'dark' ? ' class="dark"' : '';
    const settingsJson = JSON.stringify({ ...settings, appearance }).replace(/</g, '\\u003c');
    const imageUrls: Array<string | undefined> = [appearance.backgroundUrl];
    if (isHome) imageUrls.push(settings.basic.creatorAvatarUrl, settings.basic.heroBannerUrl);
    const imagePreloads = [...new Set(imageUrls)]
      .filter((url): url is string => Boolean(url && (/^\/(?![/\\])/.test(url) || /^https?:\/\//i.test(url))))
      .map((url) => `<link rel="preload" as="image" referrerpolicy="no-referrer" href="${escapeHtmlText(url)}">`)
      .join('');
    return fs.readFileSync(pageTemplate, 'utf8')
      .replace('<html ', `<html data-site-theme="${theme}" data-theme="${theme}"${themeClass} `)
      .replace('</head>', () => `<script id="site-settings" type="application/json">${settingsJson}</script>${imagePreloads}</head>`);
  };
  app.get('/a/:articleId', (req, res) => {
    const article = loadDatabase().articles.find(item => item.id === req.params.articleId && item.status === 'published');
    res.setHeader('Cache-Control', 'no-store');
    if (!article) return res.status(404).type('text').send('文章不存在或尚未发布');
    return res.redirect(302, articlePath(article.slug));
  });
  app.get('/articles/:slug', async (req, res, next) => {
    const db = loadDatabase();
    const article = db.articles.find(item => item.slug === req.params.slug && item.status === 'published');
    if (!article) return next();
    try {
      const title = escapeHtmlText(articleLinkTitle(article.title));
      const summary = escapeHtmlText(article.summary);
      const index = readPageTemplate(db.settings)
        .replace(/<title>[^<]*<\/title>/, () => `<title>${title}</title>`)
        .replace(/<meta\s+name="description"[^>]*>/, () => `<meta name="description" content="${summary}" />`)
        .replace(/<meta\s+property="og:title"[^>]*>/, () => `<meta property="og:title" content="${title}" />`)
        .replace(/<meta\s+property="og:description"[^>]*>/, () => `<meta property="og:description" content="${summary}" />`)
        .replace(/<meta\s+property="og:type"[^>]*>/, '<meta property="og:type" content="article" />');
      res.setHeader('Cache-Control', 'no-cache');
      res.type('html').send(vite ? await vite.transformIndexHtml(req.originalUrl, index) : index);
    } catch (error) {
      next(error);
    }
  });
  app.get(ADMIN_PATH, async (req, res, next) => {
    if (req.path !== ADMIN_PATH) return res.sendStatus(404);
    try {
      const index = readPageTemplate(loadDatabase().settings).replace('<head>', '<head><meta name="cunying-admin" content="1">');
      res.type('html').send(vite ? await vite.transformIndexHtml(req.originalUrl, index) : index);
    } catch (error) {
      next(error);
    }
  });
  const serveSitePage: express.RequestHandler = async (req, res, next) => {
    try {
      res.setHeader('Cache-Control', 'no-cache');
      const index = readPageTemplate(loadDatabase().settings, req.path === '/' || req.path === '/index.html');
      res.type('html').send(vite ? await vite.transformIndexHtml(req.originalUrl, index) : index);
    } catch (error) {
      next(error);
    }
  };
  app.get('/index.html', serveSitePage);
  if (vite) {
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir, {
      index: false,
      setHeaders(res, file) {
        if (path.dirname(file) === path.join(distDir, 'assets') &&
            /-[a-zA-Z0-9_-]{8}\.[a-zA-Z0-9]+$/.test(path.basename(file))) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
      },
    }));
  }
  app.get('*', serveSitePage);

  app.listen(PORT, process.env.HOST || '0.0.0.0', () => {
    console.log(`Cunying server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
