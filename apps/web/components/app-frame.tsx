'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { localeOptions, type MessageKey, type ThemePreference } from '@/lib/i18n';
import type { PublicAccount } from '@/lib/server/auth';
import { usePreferences } from './preferences-provider';
import styles from './app-frame.module.css';

type AppFrameProps = { children: React.ReactNode; account?: PublicAccount };

const navItems: Array<{ href: string; labelKey: MessageKey; compact: string }> = [
  { href: '/', labelKey: 'nav.today', compact: 'DISCOVER' },
  { href: '/atlas', labelKey: 'nav.atlas', compact: 'SEARCH' },
  { href: '/plans', labelKey: 'nav.plans', compact: 'SAVED' },
  { href: '/passport', labelKey: 'nav.passport', compact: 'PASSPORT' },
];

const appearanceOptions: Array<{ value: ThemePreference; labelKey: MessageKey }> = [
  { value: 'system', labelKey: 'preferences.system' },
  { value: 'light', labelKey: 'preferences.light' },
  { value: 'dark', labelKey: 'preferences.dark' },
];

export function AppFrame({ children, account }: AppFrameProps) {
  const pathname = usePathname();
  const { locale, setLocale, appearance, setAppearance, t } = usePreferences();
  const immersive = pathname === '/experience-lab' || pathname.startsWith('/shows/itzy-taipei-2026');
  const isHome = pathname === '/';
  const isActive = (href: string) => href === '/'
    ? pathname === '/'
    : pathname === href || pathname.startsWith(`${href}/`);

  if (immersive) {
    return <div className={styles.shell}><main className={styles.immersiveWorkspace}>{children}</main></div>;
  }

  return (
    <div className={`${styles.shell} ${isHome ? styles.homeShell : ''}`}>
      <header className={styles.header}>
        <Link className={styles.wordmark} href="/" aria-label={t('brand.name')}>
          <span>CP</span><i>°</i><small>CONCERT PASSPORT</small>
        </Link>

        <nav className={styles.desktopNav} aria-label={t('nav.primary')}>
          {navItems.map((item) => (
            <Link
              className={isActive(item.href) ? styles.active : ''}
              href={item.href}
              aria-current={isActive(item.href) ? 'page' : undefined}
              key={item.href}
            >
              {t(item.labelKey)}
            </Link>
          ))}
        </nav>

        <div className={styles.actions}>
          <label className={styles.languageControl}>
            <span className="sr-only">{t('preferences.language')}</span>
            <select value={locale} onChange={(event) => setLocale(event.target.value as typeof locale)} aria-label={t('preferences.language')}>
              {localeOptions.map((option) => <option value={option.value} key={option.value}>{t(option.labelKey)}</option>)}
            </select>
          </label>

          <details className={styles.appearanceMenu}>
            <summary aria-label={t('preferences.openTheme')} title={t('preferences.openTheme')}><span aria-hidden="true" /></summary>
            <div className={styles.appearancePopover}>
              {appearanceOptions.map((option) => (
                <button
                  className={appearance === option.value ? styles.selected : ''}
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
          </details>

          <Link className={styles.account} href="/account">{account?.displayName ?? t('account.signIn')}</Link>
        </div>
      </header>

      <main className={`${styles.workspace} ${isHome ? styles.homeWorkspace : ''}`}>{children}</main>

      <nav className={styles.mobileNav} aria-label={t('nav.primary')}>
        {navItems.map((item) => (
          <Link className={isActive(item.href) ? styles.active : ''} href={item.href} aria-current={isActive(item.href) ? 'page' : undefined} key={item.href}>
            <i aria-hidden="true" /><span>{item.compact}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}
