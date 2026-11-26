import animeHeroBanner from '../assets/images/anime_hero_banner_1794747945963.webp';
import animeCreatorAvatar from '../assets/images/anime_creator_avatar_1794747945262.webp';
import animeArticleDesk from '../assets/images/anime_article_desk_1794747947124.webp';
import animeStoryboardArt from '../assets/images/anime_storyboard_art_1794747947960.webp';
import animeToolsStudio from '../assets/images/anime_tools_studio_1794747945678.webp';

export const ANIME_HERO_BANNER = animeHeroBanner;
export const ANIME_CREATOR_AVATAR = animeCreatorAvatar;
export const ANIME_ARTICLE_DESK = animeArticleDesk;
export const ANIME_STORYBOARD_ART = animeStoryboardArt;
export const ANIME_TOOLS_STUDIO = animeToolsStudio;

const DEFAULT_SVG_COVERS = new Set([
  '/covers/video-workflow.svg',
  '/covers/video-timeline.svg',
  '/covers/project-24zhen.svg',
  '/covers/editorial-architecture.svg',
  '/covers/tutorial-toolkit.svg',
]);

const SLUG_TO_ANIME_COVER: Record<string, string> = {
  'gribo-ai-comic-workflow-notes': animeArticleDesk,
  'grid-storyboard-consistency-prompt-guide': animeStoryboardArt,
  'open-source-24zhen-overview': animeToolsStudio,
  'explorer-style-blog-architecture': animeHeroBanner,
  '540-grid-ai-comic-pipeline': animeStoryboardArt,
  '25-grid-consistency-prompts-demo': animeHeroBanner,
  'gribo-workflow-walkthrough': animeToolsStudio,
  '25-grid-prompt-setup-guide': animeStoryboardArt,
  'admin-bilibili-feishu-sync-guide': animeArticleDesk,
  gribo: animeArticleDesk,
  '24zhen': animeToolsStudio,
};

export function resolveCoverUrl(slug: string, coverUrl?: string): string {
  if (coverUrl && coverUrl.startsWith('/uploads/')) {
    return coverUrl;
  }
  if (SLUG_TO_ANIME_COVER[slug]) {
    return SLUG_TO_ANIME_COVER[slug];
  }
  if (!coverUrl || DEFAULT_SVG_COVERS.has(coverUrl)) {
    return animeStoryboardArt;
  }
  return coverUrl;
}

export function resolveHeroBannerUrl(url?: string): string {
  const trimmed = (url || '').trim();
  if (!trimmed || trimmed === '/covers/anime-hero-night.jpg') {
    return ANIME_HERO_BANNER;
  }
  return trimmed;
}

export function resolveAvatarUrl(url?: string): string {
  const trimmed = (url || '').trim();
  if (!trimmed) {
    return ANIME_CREATOR_AVATAR;
  }
  return trimmed;
}
