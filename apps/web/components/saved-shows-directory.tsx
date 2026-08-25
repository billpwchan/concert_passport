'use client';

import Link from 'next/link';
import type { SavedEventRecord } from '@/db/events';
import { primaryEventHref } from '@/lib/domain/event-link';
import { eventLifecycleMessageKeys } from '@/lib/domain/event-status';
import { editorialShowCoversEvent, editorialShows } from '@/lib/editorial/spotlights';
import { useState } from 'react';
import { usePreferences } from './preferences-provider';
import styles from './saved-shows-directory.module.css';

type SavedView = {
  id: string;
  artist: string;
  tour: string;
  city: string;
  venue: string;
  startsAt: string;
  lifecycleStatus?: SavedEventRecord['lifecycleStatus'];
  dateLabel: string;
  image: string;
  href: string;
  external: boolean;
  source: 'catalog';
};

const fallbackPalettes = [['#695cff','#ff315f'],['#007c82','#c9fbff'],['#ef5b24','#ffe16b'],['#8c31d8','#ff9dcc'],['#083b92','#61dafb']] as const;
function fallbackPalette(value:string){const hash=[...value].reduce((sum,character)=>sum+character.charCodeAt(0),0);return fallbackPalettes[hash%fallbackPalettes.length];}

function ViewLink({ show, children, className }: { show: SavedView; children: React.ReactNode; className?: string }) {
  return show.external
    ? <a className={className} href={show.href} target="_blank" rel="noreferrer">{children}</a>
    : <Link className={className} href={show.href}>{children}</Link>;
}

export function SavedShowsDirectory({ events, nowIso }: { events: SavedEventRecord[]; nowIso: string }) {
  const { dateLocale, t } = usePreferences();
  const [removed, setRemoved] = useState(() => new Set<string>());
  const catalog: SavedView[] = events.map((event) => {
    const target = primaryEventHref(event);
    const editorialMatch = editorialShows.find((show) => (
      editorialShowCoversEvent(show, event)
    ));
    return {
      id: event.id,
      artist: event.artist ?? event.name,
      tour: editorialMatch?.tour ?? event.name,
      city: editorialMatch?.city ?? event.city ?? event.countryCode ?? '—',
      venue: editorialMatch?.venue ?? event.venue ?? '',
      startsAt: event.startsAt,
      lifecycleStatus: event.lifecycleStatus,
      dateLabel: editorialMatch?.dateLabel ?? new Intl.DateTimeFormat(dateLocale, { day: '2-digit', month: 'short', timeZone: event.timezone ?? 'UTC' }).format(new Date(event.startsAt)).toUpperCase(),
      image: editorialMatch?.image ?? `/api/v1/events/${encodeURIComponent(event.id)}/image`,
      href: editorialMatch?.external ? target.href : editorialMatch?.href ?? target.href,
      external: false,
      source: 'catalog',
    };
  });
  const saved = catalog
    .filter((show) => !removed.has(show.id))
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  const upcoming = saved.filter((show) => Date.parse(show.startsAt) >= Date.parse(nowIso)
    && !show.lifecycleStatus?.match(/cancelled|deleted/));
  const changed = saved.filter((show) => show.lifecycleStatus?.match(/cancelled|deleted|postponed|rescheduled/));
  const memories = saved.filter((show) => Date.parse(show.startsAt) < Date.parse(nowIso)
    && !changed.some((candidate) => candidate.id === show.id));
  const next = upcoming[0] ?? changed[0] ?? memories.at(-1);
  const remaining = next ? saved.filter((show) => show.id !== next.id) : [];

  if (!next) {
    return (
      <section className={styles.empty}>
        <div>
          <span>{t('saved.eyebrow')}</span>
          <h1>{t('saved.emptyTitle')}</h1>
          <p>{t('saved.emptyDescription')}</p>
          <Link href="/atlas">{t('saved.findShow')}<i>↗</i></Link>
        </div>
      </section>
    );
  }

  const [nextFallbackA,nextFallbackB] = fallbackPalette(next.artist);

  async function remove(show: SavedView) {
    const response = await fetch('/api/v1/plans', {
      method: 'DELETE', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ eventId: show.id }),
    });
    if (response.ok) setRemoved((current) => new Set(current).add(show.id));
  }

  return (
    <div className={styles.savedPage}>
      <section className={styles.hero}>
        {next.image?<div className={styles.heroImage} style={{ backgroundImage: `url("${next.image}")` }} role="img" aria-label={`${next.artist} ${next.tour}`} />:<div className={styles.heroFallback} style={{'--fallback-a':nextFallbackA,'--fallback-b':nextFallbackB} as React.CSSProperties} role="img" aria-label={next.artist}><span>{next.artist}</span></div>}
        <div className={styles.heroDate}><strong>{next.dateLabel.split(/[— ]/)[0]}</strong><span>{next.dateLabel} · {new Date(next.startsAt).getUTCFullYear()}</span></div>
        <div className={styles.heroCopy}>
          <span className={styles.eyebrow}>{t(upcoming.some((show) => show.id === next.id)
            ? 'saved.next' : changed.some((show) => show.id === next.id) ? 'saved.changed' : 'saved.memory')}</span>
          <h1>{next.artist}</h1>
          <p className={styles.heroTour}>{next.tour}</p>
          <p className={styles.heroMeta}>{next.city.toUpperCase()} · {next.venue.toUpperCase()}{next.lifecycleStatus ? ` · ${t(eventLifecycleMessageKeys[next.lifecycleStatus])}` : ''}</p>
          <div className={styles.heroActions}>
            <ViewLink className={styles.heroAction} show={next}>{t('saved.openShow')}<span>↗</span></ViewLink>
            <button className={styles.removeAction} type="button" onClick={()=>void remove(next)}>{t('saved.remove')}</button>
          </div>
        </div>
      </section>

      {remaining.length ? (
        <section className={styles.more}>
          <header className={styles.moreHead}><div><span>{t('saved.alsoEyebrow')}</span><h2>{t('saved.alsoTitle')}</h2></div><strong>{String(remaining.length).padStart(2,'0')}</strong></header>
          <div className={styles.showList}>
            {remaining.map((show) => {
              const [fallbackA,fallbackB]=fallbackPalette(show.artist);
              return <article className={styles.showCard} key={show.id}>
                <ViewLink show={show}>
                  <div className={styles.cardImage} style={show.image?{ backgroundImage: `url("${show.image}")` }:{'--fallback-a':fallbackA,'--fallback-b':fallbackB} as React.CSSProperties}>{!show.image?<span className={styles.cardFallback}>{show.artist}</span>:null}<time>{show.dateLabel} · {new Date(show.startsAt).getUTCFullYear()}</time></div>
                  <div className={styles.cardCopy}><span><strong>{show.artist}</strong><small>{show.city} · {show.venue}</small></span><i>↗</i></div>
                </ViewLink>
                <button className={styles.cardRemove} type="button" onClick={()=>void remove(show)} aria-label={t('saved.remove')}>×</button>
              </article>;
            })}
          </div>
        </section>
      ) : null}
    </div>
  );
}
