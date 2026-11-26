export const BLOG_TITLE = '北风博客';
export const ARTICLE_FAVORITES_PATH = '/articles?view=favorites';

export function articlePath(slug: string) {
  return '/articles/' + encodeURIComponent(slug);
}

export function articleSharePath(articleId: string) {
  return '/a/' + encodeURIComponent(articleId);
}

export function articleLinkTitle(title: string) {
  return BLOG_TITLE + '--' + title;
}
