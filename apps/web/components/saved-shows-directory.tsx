'use client';

import Link from 'next/link';
import type { SavedEventRecord } from '@/db/events';
import { primaryEventHref } from '@/lib/domain/event-link';
import { editorialShows } from '@/lib/editorial/spotlights';
import { useEditorialSavedShows } from '@/lib/client/editorial-saves';
import { usePreferences } from './preferences-provider';
import styles from './saved-shows-directory.module.css';

type SavedView = {
  id: string;
  artist: string;
  tour: string;
  city: string;
  venue: string;
  startsAt: string;
  dateLabel: string;
  image: string;
  href: string;
  external: boolean;
};

const fallbackPalettes = [['#695cff','#ff315f'],['#007c82','#c9fbff'],['#ef5b24','#ffe16b'],['#8c31d8','#ff9dcc'],['#083b92','#61dafb']] as const;
function fallbackPalette(value:string){const hash=[...value].reduce((sum,character)=>sum+character.charCodeAt(0),0);return fallbackPalettes[hash%fallbackPalettes.length];}

function ViewLink({ show, children, className }: { show: SavedView; children: React.ReactNode; className?: string }) {
  return show.external
    ? <a className={className} href={show.href} target="_blank" rel="noreferrer">{children}</a>
    : <Link className={className} href={show.href}>{children}</Link>;
}

export function SavedShowsDirectory({ events }: { events: SavedEventRecord[] }) {
  const { locale } = usePreferences();
  const zh = locale.startsWith('zh');
  const editorialSaved = useEditorialSavedShows();
  const catalog: SavedView[] = events.map((event) => {
    const target = primaryEventHref(event);
    const editorialMatch = editorialShows.find((show) => (
      show.artist.toLowerCase() === (event.artist ?? event.name).toLowerCase()
      && show.market === event.countryCode
      && show.startsAt.slice(0, 10) === event.startsAt.slice(0, 10)
    ));
    return {
      id: event.id,
      artist: event.artist ?? event.name,
      tour: editorialMatch?.tour ?? event.name,
      city: editorialMatch?.city ?? event.city ?? event.countryCode ?? '—',
      venue: editorialMatch?.venue ?? event.venue ?? '',
      startsAt: event.startsAt,
      dateLabel: editorialMatch?.dateLabel ?? new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', timeZone: event.timezone ?? 'UTC' }).format(new Date(event.startsAt)).toUpperCase(),
      image: editorialMatch?.image ?? (event.imageUrl ? `/api/v1/events/${encodeURIComponent(event.id)}/image` : ''),
      href: editorialMatch?.href ?? target.href,
      external: editorialMatch?.external ?? target.external,
    };
  });
  const catalogKeys = new Set(events.map((event) => `${(event.artist ?? event.name).toLowerCase()}|${event.countryCode}|${event.startsAt.slice(0,10)}`));
  const editorial: SavedView[] = editorialShows
    .filter((show) => editorialSaved.has(show.id))
    .filter((show) => !catalogKeys.has(`${show.artist.toLowerCase()}|${show.market}|${show.startsAt.slice(0,10)}`))
    .map((show) => ({ ...show }));
  const saved = [...editorial, ...catalog].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  const next = saved[0];
  const remaining = saved.slice(1);

  if (!next) {
    return (
      <section className={styles.empty}>
        <div>
          <span>YOUR SAVED SHOWS</span>
          <h1>{zh ? <>还没有<br />收藏。</> : <>NOTHING<br />SAVED.</>}</h1>
          <p>{zh ? '找到想看的场次后，收藏会留在这里。' : 'When you find a show you want, it will stay here.'}</p>
          <Link href="/atlas">{zh ? '找演出' : 'FIND A SHOW'}<i>↗</i></Link>
        </div>
      </section>
    );
  }

  const [nextFallbackA,nextFallbackB] = fallbackPalette(next.artist);

  return (
    <div className={styles.savedPage}>
      <section className={styles.hero}>
        {next.image?<div className={styles.heroImage} style={{ backgroundImage: `url("${next.image}")` }} role="img" aria-label={`${next.artist} ${next.tour}`} />:<div className={styles.heroFallback} style={{'--fallback-a':nextFallbackA,'--fallback-b':nextFallbackB} as React.CSSProperties} role="img" aria-label={next.artist}><span>{next.artist}</span></div>}
        <div className={styles.heroDate}><strong>{next.dateLabel.split(/[— ]/)[0]}</strong><span>{next.dateLabel} · {new Date(next.startsAt).getUTCFullYear()}</span></div>
        <div className={styles.heroCopy}>
          <span className={styles.eyebrow}>{zh ? '下一场' : 'UP NEXT'}</span>
          <h1>{next.artist}</h1>
          <p className={styles.heroTour}>{next.tour}</p>
          <p className={styles.heroMeta}>{next.city.toUpperCase()} · {next.venue.toUpperCase()}</p>
          <ViewLink className={styles.heroAction} show={next}>{zh ? '打开这场' : 'OPEN SHOW'}<span>↗</span></ViewLink>
        </div>
      </section>

      {remaining.length ? (
        <section className={styles.more}>
          <header className={styles.moreHead}><div><span>ALSO SAVED</span><h2>{zh ? '还想去这些现场' : 'Also on your list'}</h2></div><strong>{String(remaining.length).padStart(2,'0')}</strong></header>
          <div className={styles.showList}>
            {remaining.map((show) => {
              const [fallbackA,fallbackB]=fallbackPalette(show.artist);
              return <article className={styles.showCard} key={show.id}>
                <ViewLink show={show}>
                  <div className={styles.cardImage} style={show.image?{ backgroundImage: `url("${show.image}")` }:{'--fallback-a':fallbackA,'--fallback-b':fallbackB} as React.CSSProperties}>{!show.image?<span className={styles.cardFallback}>{show.artist}</span>:null}<time>{show.dateLabel} · {new Date(show.startsAt).getUTCFullYear()}</time></div>
                  <div className={styles.cardCopy}><span><strong>{show.artist}</strong><small>{show.city} · {show.venue}</small></span><i>↗</i></div>
                </ViewLink>
              </article>;
            })}
          </div>
        </section>
      ) : null}
    </div>
  );
}
