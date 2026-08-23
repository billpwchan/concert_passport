'use client';

import Link from 'next/link';
import { motion } from 'motion/react';
import { useState } from 'react';
import type { PassportEntryRecord } from '@/db/passport';
import type { MarketCode } from '@/lib/domain/types';
import { usePreferences } from './preferences-provider';
import styles from './passport-ledger.module.css';

const markets: MarketCode[] = ['SG', 'HK', 'TW', 'TH', 'KR', 'MY', 'PH', 'ID', 'VN', 'JP', 'AU', 'NZ'];

export function PassportLedger({ entries, displayName }: { entries: PassportEntryRecord[]; displayName?: string }) {
  const { dateLocale, t } = usePreferences();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const distance = entries.reduce((total, entry) => total + entry.travelDistanceKm, 0);
  const artists = new Set(entries.map((entry) => entry.artist.toLocaleLowerCase('en-US'))).size;
  const cities = new Set(entries.map((entry) => `${entry.city}:${entry.market}`)).size;

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    const data = new FormData(event.currentTarget);
    const response = await fetch('/api/v1/passport', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        artist: data.get('artist'),
        eventName: data.get('eventName'),
        attendedAt: `${data.get('attendedAt')}T12:00:00Z`,
        venue: data.get('venue'),
        city: data.get('city'),
        market: data.get('market'),
        travelDistanceKm: Number(data.get('travelDistanceKm') ?? 0),
      }),
    });
    if (response.ok) window.location.reload();
    else {
      setMessage(t('passport.saveError'));
      setBusy(false);
    }
  }

  return (
    <div className={styles.passport}>
      <section className={styles.hero}>
        <span className={styles.eyebrow}>{t('passport.heroEyebrow')}</span>
        <motion.h1 initial={{ opacity: 0, y: 35 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .85, ease: [0.16, 1, 0.3, 1] }}>
          {t('passport.heroTitle')}
        </motion.h1>
        <p className={styles.owner}>{t('passport.ownerSummary', { owner: displayName ?? t('passport.ownerDefault'), count: entries.length })}</p>

        <dl className={styles.stats}>
          <div><dt>{t('passport.statsShows')}</dt><dd>{entries.length}</dd></div>
          <div><dt>{t('passport.statsArtists')}</dt><dd>{artists}</dd></div>
          <div><dt>{t('passport.statsCities')}</dt><dd>{cities}</dd></div>
          <div><dt>{t('passport.statsDistance')}</dt><dd>{distance.toLocaleString(dateLocale)} <small>{t('common.km')}</small></dd></div>
        </dl>
      </section>

      <section className={styles.archive}>
        <header className={styles.archiveHead}>
          <div><span>{t('passport.archiveEyebrow')}</span><h2>{t('passport.archiveTitle')}</h2></div>
          <Link href="/atlas">{t('passport.findNext')} ↗</Link>
        </header>

        {entries.length ? (
          <div className={styles.stampGrid}>
            {entries.map((entry, index) => (
              <motion.article className={styles.stampCard} style={{ '--stamp': entry.accent } as React.CSSProperties} initial={{ opacity: 0, y: 36 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: .18 }} transition={{ delay: Math.min(index * .07, .25), duration: .65, ease: [0.16, 1, 0.3, 1] }} key={entry.id}>
                <div className={styles.stampTop}><span>CP—{entry.market}</span><span>{String(index + 1).padStart(2, '0')}</span></div>
                <div className={styles.stampSeal}>{entry.market}</div>
                <strong className={styles.stampArtist}>{entry.artist}</strong>
                <span className={styles.stampEvent}>{entry.eventName ?? entry.venue ?? entry.city}</span>
                <footer className={styles.stampFoot}>
                  <span>{entry.city.toUpperCase()}</span>
                  <time>{new Intl.DateTimeFormat(dateLocale, { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(entry.attendedAt)).toUpperCase()}</time>
                </footer>
              </motion.article>
            ))}
          </div>
        ) : (
          <div className={styles.empty}>
            <div className={styles.emptyCopy}>
              <span>{t('passport.emptyEyebrow')}</span>
              <h3>{t('passport.emptyShortTitle')}</h3>
              <p>{t('passport.emptyShortDescription')}</p>
            </div>
            <div className={styles.emptyVisual} aria-hidden="true">
              <div className={styles.blankStamp}><span><i>CONCERT PASSPORT</i><i>CP—001</i></span><strong>01</strong><small>YOUR FIRST SHOW</small></div>
            </div>
          </div>
        )}
      </section>

      <section className={styles.entry}>
        <div className={styles.entryIntro}>
          <span>{t('passport.addNightEyebrow')}</span>
          <h2>{t('passport.addShortTitle')}</h2>
          <p>{t('passport.addShortDescription')}</p>
        </div>
        <form onSubmit={submit}>
          <label><span>{t('passport.artist')}</span><input name="artist" required minLength={2} maxLength={100} /></label>
          <label><span>{t('passport.eventName')}</span><input name="eventName" maxLength={160} /></label>
          <label><span>{t('passport.date')}</span><input name="attendedAt" type="date" max={new Date().toISOString().slice(0, 10)} required /></label>
          <label><span>{t('passport.city')}</span><input name="city" required minLength={2} maxLength={100} /></label>
          <label><span>{t('passport.market')}</span><select name="market" defaultValue="SG">{markets.map((market) => <option value={market} key={market}>{t(`market.${market}`)}</option>)}</select></label>
          <label><span>{t('passport.venue')}</span><input name="venue" maxLength={120} /></label>
          <label className={styles.full}><span>{t('passport.distanceInput')}</span><input name="travelDistanceKm" type="number" min="0" max="100000" step="1" defaultValue="0" /></label>
          <button type="submit" disabled={busy}>{t(busy ? 'passport.savingEntry' : 'passport.saveEntry')}</button>
          <small className={styles.message} role="status">{message}</small>
        </form>
      </section>
    </div>
  );
}
