import { useEffect, useState } from 'react';
import { validateSlug } from './validation';

const FAVORITES_KEY = 'beifeng_article_favorites';

interface ArticleFavorite {
  slug: string;
  title: string;
}

function readFavorites(): ArticleFavorite[] {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(FAVORITES_KEY) || '[]');
    if (!Array.isArray(saved)) return [];
    return saved.filter((item): item is ArticleFavorite =>
      typeof item?.slug === 'string' && validateSlug(item.slug) && typeof item?.title === 'string');
  } catch {
    return [];
  }
}

export function useArticleFavorites() {
  const [items, setItems] = useState(readFavorites);

  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === FAVORITES_KEY || event.key === null) setItems(readFavorites());
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  const setSaved = (article: ArticleFavorite, saved: boolean) => {
    const remaining = readFavorites().filter(item => item.slug !== article.slug);
    const next = saved ? [article, ...remaining] : remaining;
    window.localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
    setItems(next);
  };

  return { items, setSaved };
}
