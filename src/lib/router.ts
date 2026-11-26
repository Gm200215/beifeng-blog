import { useCallback, useEffect, useState, type MouseEvent } from 'react';

export interface RouteState {
  pathname: string;
  search: string;
  params: URLSearchParams;
}

export function getSitePagePath(href: string, allowRelative = true): string {
  if (!href || href.startsWith('#')) return '';
  let url: URL;
  try {
    url = new URL(href, window.location.href);
  } catch {
    return '';
  }
  if (url.origin !== window.location.origin || url.hash || url.pathname.startsWith('//')) return '';
  if (url.pathname.startsWith('/a/')) return '';
  const isArticle = url.pathname === '/articles' || url.pathname.startsWith('/articles/');
  return isArticle || (allowRelative && href.startsWith('/')) ? url.pathname + url.search : '';
}

export function followSitePage(event: MouseEvent, path: string, navigate: (path: string) => void) {
  if (!path || event.defaultPrevented || event.button !== 0 ||
      event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  navigate(path);
}

function readLocation(): RouteState {
  const rawPath = window.location.pathname || '/';
  const normalized = rawPath.length > 1 && rawPath.endsWith('/') ? rawPath.slice(0, -1) : rawPath;
  return {
    pathname: normalized,
    search: window.location.search,
    params: new URLSearchParams(window.location.search),
  };
}

export function useRouter() {
  const [route, setRoute] = useState<RouteState>(readLocation);

  useEffect(() => {
    const onPop = () => setRoute(readLocation());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = useCallback((to: string) => {
    const targetUrl = new URL(to, window.location.origin);
    const samePathname = targetUrl.pathname === window.location.pathname;
    if (samePathname && targetUrl.search === window.location.search) {
      return;
    }
    window.history.pushState({}, '', `${targetUrl.pathname}${targetUrl.search}`);
    setRoute(readLocation());
    if (!samePathname) {
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }
  }, []);

  return { route, navigate };
}
