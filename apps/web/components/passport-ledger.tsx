'use client';

import Link from 'next/link';
import { motion } from 'motion/react';
import { useState } from 'react';
import type { PassportEntryRecord } from '@/db/passport';
import type { MarketCode } from '@/lib/domain/types';
import { usePreferences } from './preferences-provider';
import styles from './passport-ledger.module.css';

const markets: MarketCode[] = ['SG', 'HK', 'TW', 'TH', 'KR', 'MY', 'PH', 'ID', 'VN', 'JP', 'AU'];

export function PassportLedger({ entries, displayName }: { entries: PassportEntryRecord[]; displayName?: string }) {
  const { dateLocale, locale, t } = usePreferences();
  const zh = locale.startsWith('zh');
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
        <span className={styles.eyebrow}>MY CONCERT PASSPORT</span>
        <motion.h1 initial={{ opacity: 0, y: 35 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .85, ease: [0.16, 1, 0.3, 1] }}>
          LIVE<br />ARCHIVE
        </motion.h1>
        <p className={styles.owner}>{(displayName ?? (zh ? '我的现场' : 'PRIVATE PASSPORT')).toUpperCase()} · {String(entries.length).padStart(2, '0')} SHOWS</p>

        <dl className={styles.stats}>
          <div><dt>SHOWS</dt><dd>{entries.length}</dd></div>
          <div><dt>ARTISTS</dt><dd>{artists}</dd></div>
          <div><dt>CITIES</dt><dd>{cities}</dd></div>
          <div><dt>DISTANCE</dt><dd>{distance.toLocaleString(dateLocale)} <small>KM</small></dd></div>
        </dl>
      </section>

      <section className={styles.archive}>
        <header className={styles.archiveHead}>
          <div><span>01 / STAMPS</span><h2>{zh ? '去过的现场' : 'Nights you kept'}</h2></div>
          <Link href="/atlas">{zh ? '找下一场' : 'FIND THE NEXT SHOW'} ↗</Link>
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
              <span>NO STAMPS YET</span>
              <h3>{zh ? <>还没有<br />现场记录。</> : <>NO SHOWS<br />YET.</>}</h3>
              <p>{zh ? '添加一场看过的演出。' : 'Add a show you attended.'}</p>
            </div>
            <div className={styles.emptyVisual} aria-hidden="true">
              <div className={styles.blankStamp}><span><i>CONCERT PASSPORT</i><i>CP—001</i></span><strong>01</strong><small>YOUR FIRST SHOW</small></div>
            </div>
          </div>
        )}
      </section>

      <section className={styles.entry}>
        <div className={styles.entryIntro}>
          <span>02 / ADD A NIGHT</span>
          <h2>{zh ? <>写进<br />Passport</> : <>ADD TO<br />PASSPORT</>}</h2>
          <p>{zh ? '补上过去看过的演出，只需要艺人、城市和日期。' : 'Add a show from your past with the artist, city and date.'}</p>
        </div>
        <form onSubmit={submit}>
          <label><span>{zh ? '艺人' : 'ARTIST'}</span><input name="artist" required minLength={2} maxLength={100} /></label>
          <label><span>{zh ? '演出名称' : 'SHOW'}</span><input name="eventName" maxLength={160} /></label>
          <label><span>{zh ? '日期' : 'DATE'}</span><input name="attendedAt" type="date" max={new Date().toISOString().slice(0, 10)} required /></label>
          <label><span>{zh ? '城市' : 'CITY'}</span><input name="city" required minLength={2} maxLength={100} /></label>
          <label><span>{zh ? '地区' : 'MARKET'}</span><select name="market" defaultValue="SG">{markets.map((market) => <option value={market} key={market}>{market}</option>)}</select></label>
          <label><span>{zh ? '场馆' : 'VENUE'}</span><input name="venue" maxLength={120} /></label>
          <label className={styles.full}><span>{zh ? '为这场走了多远（KM）' : 'DISTANCE TRAVELLED (KM)'}</span><input name="travelDistanceKm" type="number" min="0" max="100000" step="1" defaultValue="0" /></label>
          <button type="submit" disabled={busy}>{busy ? (zh ? '保存中…' : 'SAVING…') : (zh ? '保存这一场' : 'SAVE THIS NIGHT')}</button>
          <small className={styles.message} role="status">{message}</small>
        </form>
      </section>
    </div>
  );
}
