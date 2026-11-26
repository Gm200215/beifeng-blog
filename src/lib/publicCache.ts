import type { HomeResponse } from './api';
import type {
  ArticleItem,
  ExplorerCounts,
  FriendLinkItem,
  PaginatedResult,
  ProjectItem,
  ResourceItem,
  SiteSettings,
} from './types';

export interface ArticlesPagePayload extends PaginatedResult<ArticleItem> {
  categories: string[];
  tags: string[];
}

export interface ResourcesPagePayload {
  projects: ProjectItem[];
  resources: ResourceItem[];
  categories: string[];
}

export interface FriendsPagePayload {
  items: FriendLinkItem[];
}

interface PublicCacheState {
  settings: SiteSettings | null;
  counts: ExplorerCounts | null;
  home: HomeResponse | null;
  resources: Record<string, ResourcesPagePayload>;
  friends: FriendsPagePayload | null;
  articles: Record<string, ArticlesPagePayload>;
  authAuthenticated: boolean | null;
}

const cache: PublicCacheState = {
  settings: null,
  counts: null,
  home: null,
  resources: {},
  friends: null,
  articles: {},
  authAuthenticated: null,
};

export function getCachedSettings(): SiteSettings | null {
  return cache.settings;
}

export function setCachedSettings(next: SiteSettings): void {
  cache.settings = next;
}

export function getCachedCounts(): ExplorerCounts | null {
  return cache.counts;
}

export function setCachedCounts(next: ExplorerCounts): void {
  cache.counts = next;
}

export function getCachedHome(): HomeResponse | null {
  return cache.home;
}

export function setCachedHome(next: HomeResponse): void {
  cache.home = next;
  if (next.settings) cache.settings = next.settings;
  if (next.counts) cache.counts = next.counts;
}

export function getCachedResources(category = ''): ResourcesPagePayload | null {
  const key = category || 'ALL';
  return cache.resources[key] || cache.resources.ALL || null;
}

export function setCachedResources(
  categoryOrNext: string | ResourcesPagePayload,
  maybeNext?: ResourcesPagePayload
): void {
  if (typeof categoryOrNext === 'string' && maybeNext) {
    const key = categoryOrNext || 'ALL';
    cache.resources[key] = maybeNext;
  } else if (typeof categoryOrNext === 'object' && categoryOrNext !== null) {
    cache.resources.ALL = categoryOrNext;
  }
}

export function getCachedFriends(): FriendsPagePayload | null {
  return cache.friends;
}

export function setCachedFriends(next: FriendsPagePayload | FriendLinkItem[]): void {
  if (Array.isArray(next)) {
    cache.friends = { items: next };
  } else {
    cache.friends = next;
  }
}

export function getCachedArticles(key: string): ArticlesPagePayload | null {
  return cache.articles[key] || null;
}

export function setCachedArticles(key: string, next: ArticlesPagePayload): void {
  cache.articles[key] = next;
}

export function getCachedAuthStatus(): boolean | null {
  return cache.authAuthenticated;
}

export function setCachedAuthStatus(val: boolean): void {
  cache.authAuthenticated = val;
}

export function invalidatePublicCache(): void {
  cache.home = null;
  cache.resources = {};
  cache.friends = null;
  cache.articles = {};
}
