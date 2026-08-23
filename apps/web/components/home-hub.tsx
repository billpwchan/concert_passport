'use client';

import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import type { CanonicalEventRecord, SavedEventRecord } from '@/db/events';
import { toggleEditorialSavedShow, useEditorialSavedShows } from '@/lib/client/editorial-saves';
import { primaryEventHref } from '@/lib/domain/event-link';
import { editorialShows, editorialSources, type EditorialShow } from '@/lib/editorial/spotlights';
import type { MessageKey } from '@/lib/i18n';
import { usePreferences } from './preferences-provider';
import styles from './home-hub.module.css';

type DiscoveryShow = EditorialShow & { source: 'editorial' | 'catalog' };
type MarketFilter = 'ALL' | string;

const heroShows = [editorialShows[0], editorialShows[1], editorialShows[3], editorialShows[5]];
const editorialStatusKeys: Record<string, MessageKey> = {
  'Tickets available': 'showStatus.ticketsAvailable',
  'Three nights': 'showStatus.threeNights',
  'Sold out': 'showStatus.soldOut',
  'Second night added': 'showStatus.secondNightAdded',
};
const marketOrder = ['TW', 'HK', 'SG', 'JP', 'AU', 'NZ', 'TH', 'MY', 'PH', 'KR'];
const fallbackPalettes = [
  ['#695cff', '#ff315f'],
  ['#00a6a6', '#c9fbff'],
  ['#ff6d38', '#ffe16b'],
  ['#a63fff', '#ff91c8'],
  ['#0747a6', '#61dafb'],
] as const;

function artistPalette(artist: string) {
  const hash = [...artist].reduce((sum, character) => sum + character.charCodeAt(0), 0);
  return fallbackPalettes[hash % fallbackPalettes.length];
}

function catalogToShow(event: CanonicalEventRecord, dateLocale: string): DiscoveryShow {
  const target = primaryEventHref(event);
  const [accent, glow] = artistPalette(event.artist ?? event.name);
  const date = new Intl.DateTimeFormat(dateLocale, {
    day: '2-digit', month: 'short', timeZone: event.timezone ?? 'UTC',
  }).format(new Date(event.startsAt)).toUpperCase();
  return {
    id: event.id,
    artist: event.artist ?? event.name,
    tour: event.name,
    city: event.city ?? event.countryCode ?? '—',
    market: event.countryCode ?? '—',
    venue: event.venue ?? '',
    startsAt: event.startsAt,
    dateLabel: date,
    status: event.bestLinkRole === 'ticket' ? 'Official tickets' : 'Official event',
    image: `/api/v1/events/${encodeURIComponent(event.id)}/image`,
    href: target.href,
    external: target.external,
    accent,
    glow,
    source: 'catalog',
  };
}

function ShowLink({ show, children, className }: { show: Pick<DiscoveryShow, 'external' | 'href'>; children: React.ReactNode; className?: string }) {
  return show.external
    ? <a className={className} href={show.href} target="_blank" rel="noreferrer">{children}</a>
    : <Link className={className} href={show.href}>{children}</Link>;
}

export function HomeHub({
  events,
  catalogEvents,
  nowIso,
}: {
  events: SavedEventRecord[];
  catalogEvents: CanonicalEventRecord[];
  signedIn: boolean;
  nowIso: string;
}) {
  const { dateLocale, locale, t } = usePreferences();
  const [market, setMarket] = useState<MarketFilter>('ALL');
  const [heroIndex, setHeroIndex] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);
  const [savedCatalog, setSavedCatalog] = useState(() => new Set(events.map((event) => event.id)));
  const savedEditorial = useEditorialSavedShows();
  const spotlight = heroShows[heroIndex];
  const spotlightCatalogId = catalogEvents.find((event) => (
    (event.artist ?? event.name).toLowerCase() === spotlight.artist.toLowerCase()
    && event.countryCode === spotlight.market
    && event.startsAt.slice(0, 10) === spotlight.startsAt.slice(0, 10)
  ))?.id;
  const spotlightSaved = spotlightCatalogId
    ? savedCatalog.has(spotlightCatalogId)
    : savedEditorial.has(spotlight.id);
  const now = Date.parse(nowIso);
  const today = Date.parse(`${nowIso.slice(0, 10)}T00:00:00Z`);
  const showDay = Date.parse(`${spotlight.startsAt.slice(0, 10)}T00:00:00Z`);
  const daysToGo = Math.max(0, Math.round((showDay - today) / 86_400_000));
  const nextSaved = events.find((event) => Date.parse(event.startsAt) >= now);

  useEffect(() => {
    if (heroPaused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const interval = window.setInterval(
      () => setHeroIndex((current) => (current + 1) % heroShows.length),
      6500,
    );
    return () => window.clearInterval(interval);
  }, [heroPaused]);

  async function saveSpotlight() {
    if (spotlightSaved) return;
    if (!spotlightCatalogId) {
      toggleEditorialSavedShow(spotlight.id);
      return;
    }
    const response = await fetch('/api/v1/plans', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ eventId: spotlightCatalogId }),
    });
    if (response.ok) {
      setSavedCatalog((current) => new Set(current).add(spotlightCatalogId));
    }
  }

  const allShows = useMemo<DiscoveryShow[]>(() => {
    const current = now - 86_400_000;
    const editorial = editorialShows
      .filter((show) => Date.parse(show.startsAt) >= current)
      .map((show) => ({
        ...show,
        status: t(editorialStatusKeys[show.status] ?? 'common.officialEvent'),
        source: 'editorial' as const,
      }));
    const coveredShows = new Set(editorial.map((show) => (
      `${show.artist.toLowerCase()}|${show.market}|${show.startsAt.slice(0, 10)}`
    )));
    const catalog = catalogEvents
      .filter((event) => {
        const key = `${(event.artist ?? event.name).toLowerCase()}|${event.countryCode}|${event.startsAt.slice(0, 10)}`;
        return !coveredShows.has(key);
      })
      .map((event) => ({
        ...catalogToShow(event, dateLocale),
        status: t(event.bestLinkRole === 'ticket' ? 'common.officialTickets' : 'common.officialEvent'),
      }));
    return [...editorial, ...catalog].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  }, [catalogEvents, dateLocale, now, t]);

  const availableMarkets = useMemo(() => new Set(allShows.map((show) => show.market)), [allShows]);
  const marketFilters = ['ALL', ...marketOrder.filter((item) => availableMarkets.has(item))];
  const visibleShows = useMemo(() => {
    const candidates = market === 'ALL' ? allShows : allShows.filter((show) => show.market === market);
    const selected: DiscoveryShow[] = [];
    const counts = new Map<string, number>();
    for (const perArtistLimit of [1, 2]) {
      for (const show of candidates) {
        if (selected.some((candidate) => candidate.id === show.id)) continue;
        const key = show.artist.toLocaleLowerCase('en-US');
        if ((counts.get(key) ?? 0) >= perArtistLimit) continue;
        selected.push(show);
        counts.set(key, (counts.get(key) ?? 0) + 1);
        if (selected.length >= 14) return selected;
      }
    }
    return selected;
  }, [allShows, market]);

  return (
    <div className={styles.home}>
      <section className={styles.hero} onMouseEnter={() => setHeroPaused(true)} onMouseLeave={() => setHeroPaused(false)}>
        <AnimatePresence initial={false} mode="sync">
          <motion.div className={styles.heroMedia} key={spotlight.id} initial={{ opacity: 0, scale: 1.045, clipPath: 'inset(0 0 0 12%)' }} animate={{ opacity: 1, scale: 1, clipPath: 'inset(0 0 0 0%)' }} exit={{ opacity: 0, scale: 1.02 }} transition={{ duration: 1.05, ease: [0.16, 1, 0.3, 1] }}>
            <div className={styles.heroImage} style={{ backgroundImage: `url("${spotlight.image}")` }} role="img" aria-label={`${spotlight.artist} ${spotlight.tour}`} />
            <div className={styles.heroGhost} style={{ backgroundImage: `url("${spotlight.image}")` }} aria-hidden="true" />
          </motion.div>
        </AnimatePresence>
        <div className={styles.heroGrid} aria-hidden="true" />
        <div className={styles.heroGlow} aria-hidden="true" />

        <div className={styles.heroCopy}>
          <motion.div key={spotlight.id} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: .16, duration: .72, ease: [0.16, 1, 0.3, 1] }}>
            <span className={styles.heroMeta}><i />{t('home.heroNext', { city: spotlight.city.toUpperCase() })}</span>
            <h1 className={styles.heroTitle}>{spotlight.artist}</h1>
            <p className={styles.heroTour}>{spotlight.tour}</p>
            <p className={styles.heroPlace}>{spotlight.dateLabel} · {spotlight.venue.toUpperCase()}</p>
            <div className={styles.heroActions}>
              <ShowLink className={styles.primaryAction} show={spotlight}>{t(spotlight.external ? 'home.viewShow' : 'home.enterShow')}<span>↗</span></ShowLink>
              <button className={`${styles.saveAction} ${spotlightSaved ? styles.saved : ''}`} type="button" onClick={() => void saveSpotlight()}>
                {t(spotlightSaved ? 'home.savedShort' : 'home.saveShow')}
              </button>
            </div>
          </motion.div>
        </div>

        <motion.div className={styles.countdown} initial={{ opacity: 0, x: 18 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: .9 }}>
          <span>{t('home.countdownLabel')}</span><div><strong>{daysToGo}</strong><small>{t('home.daysToGo', { days: daysToGo })}</small></div>
        </motion.div>

        {nextSaved ? (
          <Link className={styles.savedSignal} href="/plans">
            <small>{t('home.nextSavedLabel')}</small>
            <strong>{nextSaved.artist ?? nextSaved.name}</strong>
            <span>{nextSaved.city ?? nextSaved.venue} · {new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' }).format(new Date(nextSaved.startsAt))}</span>
          </Link>
        ) : null}

        <div className={styles.heroRail} aria-label={t('home.featuredShows')}>
          {heroShows.map((show, index) => (
            <button className={heroIndex === index ? styles.activeHero : ''} type="button" onClick={() => setHeroIndex(index)} aria-pressed={heroIndex === index} key={show.id}>
              <span>0{index + 1}</span><strong>{show.artist}</strong><small>{show.city} · {show.dateLabel}</small>
              {heroIndex === index ? <i className={`${styles.heroProgress} ${heroPaused ? styles.paused : ''}`} key={show.id} /> : null}
            </button>
          ))}
        </div>
      </section>

      <section className={styles.discover}>
        <div className={styles.discoverLead}>
          <div>
            <span className={styles.sectionIndex}>01 / DISCOVER</span>
            <h2>{t('home.discoverTitle')}</h2>
            <p>{t('home.discoverDescription')}</p>
          </div>
          <div>
            <form className={styles.searchForm} action="/atlas" method="get">
              <input type="hidden" name="mode" value="artist" />
              <input name="artist" aria-label={t('home.searchArtistLabel')} placeholder={t('home.searchArtistPlaceholder')} autoComplete="off" />
              <button type="submit" aria-label={t('common.search')}>↗</button>
            </form>
            <div className={styles.quickSearches}>
              {['ITZY', 'IVE', 'BABYMONSTER', 'BTS'].map((artist) => <Link href={`/atlas?mode=artist&artist=${encodeURIComponent(artist)}`} key={artist}>{artist}</Link>)}
            </div>
          </div>
        </div>

        <div className={styles.calendarHead}>
          <div><span className={styles.sectionIndex}>02 / UPCOMING</span><h3>{t('home.upcomingTitle')}</h3></div>
          <div className={styles.marketFilters} aria-label={t('home.marketLabel')}>
            {marketFilters.map((item) => (
              <button className={market === item ? styles.activeMarket : ''} type="button" onClick={() => setMarket(item)} aria-pressed={market === item} key={item}>
                {item === 'ALL' ? t('market.ALL') : item}
              </button>
            ))}
          </div>
        </div>

        <motion.div className={styles.showGrid} layout>
          {visibleShows.map((show, index) => (
            <motion.article className={styles.showCard} style={{ '--card-accent': show.accent } as React.CSSProperties} layout initial={{ opacity: 0, y: 36 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: .15 }} transition={{ delay: Math.min(index * .06, .24), duration: .65, ease: [0.16, 1, 0.3, 1] }} key={show.id}>
              <ShowLink className={styles.cardLink} show={show}>
                <div className={styles.cardVisual}>
                  {show.image
                    ? <div className={styles.cardImage} style={{ backgroundImage: `url("${show.image}")` }} role="img" aria-label={`${show.artist} ${show.tour}`} />
                    : <div className={styles.cardFallback} style={{ '--fallback-a': show.accent, '--fallback-b': show.glow } as React.CSSProperties} role="img" aria-label={show.artist}><span>{show.artist}</span><i>{show.market} · {show.dateLabel}</i></div>}
                  {show.albumImage ? <div className={styles.albumTile} style={{ backgroundImage: `url("${show.albumImage}")` }} aria-hidden="true" /> : null}
                  <span className={styles.cardStatus}>{show.status.toUpperCase()}</span>
                  <time className={styles.cardDate}>{show.dateLabel} · {new Date(show.startsAt).getUTCFullYear()}</time>
                </div>
                <div className={styles.cardCopy}>
                  <span><strong>{show.artist}</strong><small>{show.city} · {show.venue}</small></span>
                  <i aria-hidden="true">{show.external ? '↗' : '→'}</i>
                </div>
              </ShowLink>
            </motion.article>
          ))}
          {!visibleShows.length ? <p className={styles.empty}>{t('home.noPublishedMarket')}</p> : null}
        </motion.div>
      </section>

      <section className={styles.passportTeaser}>
        <div className={styles.passportCopy}>
          <span className={styles.sectionIndex}>03 / PASSPORT</span>
          <h2>KEEP<br />THE NIGHT.</h2>
          <p>{t('home.passportPitch')}</p>
          <Link href="/passport">{t('home.openPassport')}<span>↗</span></Link>
        </div>
        <div className={styles.passportVisual} aria-hidden="true">
          <div className={styles.passportOrb} />
          <div className={styles.passportPoster} style={{ backgroundImage: `url("${spotlight.image}")` }}>
            <div className={styles.posterTop}><span>CONCERT PASSPORT</span><span>CP—TPE</span></div>
            <div className={styles.posterTitle}><small>MY NEXT SHOW</small>ITZY</div>
            <div className={styles.posterDate}><strong>05</strong><span>SEP<br />2026</span></div>
            <div className={styles.posterFoot}><span>TAIPEI ARENA</span><span>25.0514° N / 121.5497° E</span></div>
          </div>
        </div>
      </section>

      <footer className={styles.sourceLine}>
        <strong>OFFICIAL EVENT SOURCES</strong>
        {editorialSources.map((source) => <a href={source.href} target="_blank" rel="noreferrer" key={source.label}>{source.label} ↗</a>)}
      </footer>
    </div>
  );
}
