import type { VideoPlatform } from './types';

export interface UrlValidationResult {
  valid: boolean;
  normalized?: string;
  error?: string;
}

const FORBIDDEN_SCHEMES = ['javascript:', 'data:', 'vbscript:', 'file:'];

export function validateExternalUrl(rawUrl: string): UrlValidationResult {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, error: '请输入有效的外部链接地址' };
  }

  const lower = trimmed.toLowerCase();
  for (const scheme of FORBIDDEN_SCHEMES) {
    if (lower.startsWith(scheme)) {
      return { valid: false, error: '不允许使用不安全的协议，仅支持 http:// 或 https://' };
    }
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: '链接格式不正确，请包含完整的 https:// 或 http://' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { valid: false, error: '仅支持 http 或 https 协议链接' };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, error: '外部链接不允许包含账号或密码凭据' };
  }

  return { valid: true, normalized: parsed.toString() };
}

export function validateProjectRelatedUrl(rawUrl: string): UrlValidationResult {
  const url = rawUrl.trim();
  if (!url) return { valid: true, normalized: '' };
  if (url.startsWith('/') && !/^\/[/\\]/.test(url) && !/[\\\r\n\t]/.test(url)) {
    const parsed = new URL(url, 'https://blog.invalid');
    if (!parsed.pathname.startsWith('//')) return { valid: true, normalized: url };
  }
  return validateExternalUrl(url);
}

export function validateVideoExternalUrl(
  rawUrl: string,
  platform: VideoPlatform
): UrlValidationResult {
  const base = validateExternalUrl(rawUrl);
  if (!base.valid || !base.normalized) {
    return base;
  }

  if (platform === 'bilibili') {
    const parsed = new URL(base.normalized);
    const host = parsed.hostname.toLowerCase();
    const isBilibili =
      host === 'bilibili.com' ||
      host.endsWith('.bilibili.com') ||
      host === 'b23.tv' ||
      host.endsWith('.b23.tv');

    if (!isBilibili) {
      return {
        valid: false,
        error: '平台选择为 B站 时，链接域名必须属于 bilibili.com 或 b23.tv',
      };
    }
  }

  return base;
}

export function generateSlug(input: string, fallbackPrefix = 'item'): string {
  const cleaned = input
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, '-')
    .replace(/[^\u4e00-\u9fa5a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');

  if (cleaned) {
    return cleaned;
  }
  return `${fallbackPrefix}-${Date.now().toString(36)}`;
}

export function validateSlug(slug: string): boolean {
  const trimmed = slug.trim();
  if (!trimmed || trimmed.length > 120) return false;
  return /^[\u4e00-\u9fa5a-zA-Z0-9-]+$/.test(trimmed);
}
