import { useState, type FormEvent } from 'react';
import { ArrowRight, Eye, EyeOff, Lock } from 'lucide-react';
import { api } from '../../lib/api';
import { setCachedAuthStatus } from '../../lib/publicCache';
import { useWorkspace } from '../../lib/workspaceContext';

interface AdminLoginProps {
  onSuccess: () => void;
  onNavigate: (path: string) => void;
}

export function AdminLogin({ onSuccess, onNavigate }: AdminLoginProps) {
  const { lang } = useWorkspace();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const performLogin = async (user: string, pass: string) => {
    if (!user.trim() || !pass) {
      setError(lang === 'en' ? 'Enter username and password' : '请输入管理员账号与密码');
      return;
    }
    setError('');
    setLoading(true);
    try {
      await api.login(user.trim(), pass);
      setCachedAuthStatus(true);
      onSuccess();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await performLogin(username, password);
  };

  return (
    <div className="px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-md rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-6 shadow-md sm:p-8">
        <div className="flex items-center justify-between gap-2.5 text-[var(--ink)]">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-md bg-[var(--bg-active)] text-[var(--accent)]">
              <Lock className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight">
                {lang === 'en' ? 'Beifeng Studio · Admin' : '北风工作台 · 后台配置'}
              </h1>
              <p className="text-[11px] text-[var(--ink-subtle)]">
                {lang === 'en'
                  ? 'Graphic editor, homepage profile, QQ & friend links'
                  : '图文编辑台 · 首页卡片 · QQ群与友链全量配置'}
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="admin-username" className="block text-xs font-medium text-[var(--ink)]">
              {lang === 'en' ? 'Username' : '账号'}
            </label>
            <input
              id="admin-username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              className="mt-1.5 h-9 w-full rounded-[5px] border border-[var(--border)] bg-[var(--bg-subtle)] px-3 text-sm text-[var(--ink)] focus:border-[var(--accent)] focus:bg-[var(--bg-card)] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="admin-password" className="block text-xs font-medium text-[var(--ink)]">
              {lang === 'en' ? 'Password' : '密码'}
            </label>
            <div className="relative mt-1.5">
              <input
                id="admin-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                placeholder={lang === 'en' ? 'Enter password' : '请输入密码'}
                className="h-9 w-full rounded-[5px] border border-[var(--border)] bg-[var(--bg-subtle)] pl-3 pr-9 text-sm text-[var(--ink)] focus:border-[var(--accent)] focus:bg-[var(--bg-card)] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? '隐藏密码' : '显示密码'}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-[var(--ink-subtle)] hover:text-[var(--ink)] cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-[5px] border border-red-400/30 bg-red-500/10 px-3 py-2 text-xs text-red-500"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="btn-3d-accent inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-[5px] bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--accent-contrast)] transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-50 cursor-pointer"
          >
            <span>
              {loading
                ? lang === 'en'
                  ? 'Signing in...'
                  : '正在进入工作台...'
                : lang === 'en'
                  ? 'Sign In'
                  : '登录后台'}
            </span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </form>

        <div className="mt-4 text-center">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/');
            }}
            className="text-xs font-medium text-[var(--ink-subtle)] hover:text-[var(--ink)]"
          >
            {lang === 'en' ? 'Back to Blog' : '返回博客首页'}
          </a>
        </div>
      </div>
    </div>
  );
}
