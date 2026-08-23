'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  localeOptions,
  type MessageKey,
  type ThemePreference,
} from '@/lib/i18n';
import type { PublicAccount } from '@/lib/server/auth';
import { BrandMark } from './brand-mark';
import { usePreferences } from './preferences-provider';

type AppFrameProps = {
  children: React.ReactNode;
  account?: PublicAccount;
};

const navItems: Array<{ href: string; labelKey: MessageKey }> = [
  { href: '/', labelKey: 'nav.today' },
  { href: '/atlas', labelKey: 'nav.atlas' },
  { href: '/plans', labelKey: 'nav.plans' },
  { href: '/passport', labelKey: 'nav.passport' },
];

const appearanceOptions: Array<{ value: ThemePreference; labelKey: MessageKey }> = [
  { value: 'system', labelKey: 'preferences.system' },
  { value: 'light', labelKey: 'preferences.light' },
  { value: 'dark', labelKey: 'preferences.dark' },
];

export function AppFrame({ children, account }: AppFrameProps) {
  const pathname = usePathname();
  const {
    locale,
    setLocale,
    theme,
    appearance,
    setAppearance,
    t,
  } = usePreferences();
  const isActive = (href: string) =>
    href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <div className="app-shell">
      <header className="global-header">
        <div className="global-header-inner">
          <Link className="wordmark" href="/" aria-label={t('brand.name')}>
            <BrandMark className="wordmark-symbol" />
            <span><strong>{t('brand.name')}</strong><small>{t('brand.product')}</small></span>
          </Link>

          <nav className="desktop-nav" aria-label={t('nav.primary')}>
            {navItems.map((item) => (
              <Link
                className={isActive(item.href) ? 'active' : ''}
                href={item.href}
                aria-current={isActive(item.href) ? 'page' : undefined}
                key={item.href}
              >
                {t(item.labelKey)}
              </Link>
            ))}
          </nav>

          <div className="header-actions">
            <label className="language-control">
              <span className="sr-only">{t('preferences.language')}</span>
              <select
                value={locale}
                onChange={(event) => setLocale(event.target.value as typeof locale)}
                aria-label={t('preferences.language')}
              >
                {localeOptions.map((option) => (
                  <option value={option.value} key={option.value}>{t(option.labelKey)}</option>
                ))}
              </select>
            </label>

            <details className="theme-menu">
              <summary
                className="theme-control"
                role="button"
                aria-label={t('preferences.openTheme')}
                title={t('preferences.openTheme')}
              >
                <span className={`appearance-glyph ${theme}`} aria-hidden="true"><i /></span>
              </summary>
              <div className="theme-popover appearance-popover">
                <div className="appearance-control" aria-label={t('preferences.appearance')}>
                  <strong>{t('preferences.appearance')}</strong>
                  <div>
                    {appearanceOptions.map((option) => (
                      <button
                        className={appearance === option.value ? 'active' : ''}
                        type="button"
                        aria-pressed={appearance === option.value}
                        onClick={(event) => {
                          setAppearance(option.value);
                          event.currentTarget.closest('details')?.removeAttribute('open');
                        }}
                        key={option.value}
                      >
                        {t(option.labelKey)}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </details>

            <Link className="utility-link" href="/sources">{t('nav.sources')}</Link>
            <Link className="account-link" href="/account">
              {account?.displayName ?? t('account.signIn')}
            </Link>
          </div>
        </div>
      </header>

      <main className="workspace">{children}</main>

      <nav className="mobile-nav" aria-label={t('nav.primary')}>
        {navItems.map((item) => (
          <Link
            className={isActive(item.href) ? 'active' : ''}
            href={item.href}
            aria-current={isActive(item.href) ? 'page' : undefined}
            key={item.href}
          >
            {t(item.labelKey)}
          </Link>
        ))}
      </nav>
    </div>
  );
}
