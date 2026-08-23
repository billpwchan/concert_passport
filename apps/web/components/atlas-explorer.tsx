'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { CanonicalEventRecord, SavedEventRecord } from '@/db/events';
import type { ArtistCatalogSummary, MarketCoverage } from '@/db/artists';
import type { DiscoveredEvent, MarketCode } from '@/lib/domain/types';
import { formatVenueTime } from '@/lib/domain/lifecycle';
import { eventLinkMessageKey, primaryEventHref } from '@/lib/domain/event-link';
import { cityKey, marketKey } from '@/lib/i18n/domain';
import { ConcertMap, type AtlasMapPoint } from './concert-map';
import { usePreferences } from './preferences-provider';

const MARKET_OPTIONS: Array<'ALL' | MarketCode> = [
  'ALL', 'SG', 'HK', 'TW', 'TH', 'KR', 'MY', 'PH', 'ID', 'VN', 'AU', 'NZ', 'JP',
];

type DiscoveryPayload = {
  events: DiscoveredEvent[];
  errors: Array<{ provider: string; message: string }>;
  artistMedia?: {
    artistName: string;
    imagePath: string;
    width: number;
    height: number;
    attribution?: string;
    sourceUrl: string;
    updatedAt: string;
  };
};

type AtlasResult = {
  id: string;
  canonicalId?: string;
  saved?: boolean;
  href: string;
  external: boolean;
  artist: string;
  subtitle: string;
  city: string;
  market: string;
  startsAt: string;
  timezone?: string;
  stage: string;
  provider: string;
  accent: string;
  latitude?: number;
  longitude?: number;
  imagePath?: string;
};

type ArtistSuggestion = {
  id: string;
  name: string;
  type: string;
  aliases: string[];
  verified: boolean;
};

const NEARBY_MARKETS: Partial<Record<MarketCode, MarketCode[]>> = {
  SG: ['MY', 'ID', 'TH', 'HK'], HK: ['TW', 'SG', 'TH', 'JP'],
  JP: ['KR', 'TW', 'HK'], TW: ['HK', 'JP', 'KR', 'PH'],
  TH: ['SG', 'MY', 'VN', 'HK'], KR: ['JP', 'TW', 'HK'],
  MY: ['SG', 'TH', 'ID'], PH: ['HK', 'TW', 'SG'],
  ID: ['SG', 'MY', 'AU'], VN: ['TH', 'SG', 'HK'], AU: ['NZ', 'SG', 'ID'],
  NZ: ['AU', 'SG', 'PH'],
};

export function AtlasExplorer({
  savedEvents,
  catalogEvents,
  catalogSummary,
  marketCoverage,
  windowStartsAt,
}: {
  savedEvents: SavedEventRecord[];
  catalogEvents: CanonicalEventRecord[];
  catalogSummary: ArtistCatalogSummary;
  marketCoverage: MarketCoverage[];
  windowStartsAt: string;
}) {
  const searchParams = useSearchParams();
  const { dateLocale, t } = usePreferences();
  const [mode, setMode] = useState<'artist' | 'trip'>(() => searchParams.get('mode') === 'trip' ? 'trip' : 'artist');
  const [market, setMarket] = useState<'ALL' | MarketCode>(() => {
    const requested = searchParams.get('market');
    return MARKET_OPTIONS.includes(requested as 'ALL' | MarketCode) ? requested as 'ALL' | MarketCode : 'ALL';
  });
  const [artist, setArtist] = useState(() => searchParams.get('artist')?.slice(0, 100) ?? '');
  const [startDate, setStartDate] = useState(() => windowStartsAt.slice(0, 10));
  const [endDate, setEndDate] = useState(() => new Date(
    new Date(windowStartsAt).getTime() + 365 * 86_400_000,
  ).toISOString().slice(0, 10));
  const [liveEvents, setLiveEvents] = useState<DiscoveredEvent[]>([]);
  const [artistMedia, setArtistMedia] = useState<DiscoveryPayload['artistMedia']>();
  const [searched, setSearched] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [selectedId, setSelectedId] = useState<string>();
  const [savedIds, setSavedIds] = useState(() => new Set(savedEvents.map((event) => event.id)));
  const [followed, setFollowed] = useState(false);
  const [suggestions, setSuggestions] = useState<ArtistSuggestion[]>([]);
  const featuredArtists = useMemo(() => {
    const seen = new Set<string>();
    return catalogEvents.filter((event) => {
      const name = event.artist?.trim();
      if (!name || !event.imageUrl || seen.has(name.toLocaleLowerCase('en-US'))) return false;
      seen.add(name.toLocaleLowerCase('en-US'));
      return true;
    }).slice(0, 5);
  }, [catalogEvents]);

  useEffect(() => {
    const term = artist.trim();
    if (mode !== 'artist' || !term || searched) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/v1/artists?q=${encodeURIComponent(term)}`, { signal: controller.signal });
        if (!response.ok) return;
        const payload = await response.json() as { artists?: ArtistSuggestion[] };
        setSuggestions(payload.artists ?? []);
      } catch (error) {
        if (!(error instanceof DOMException && error.name === 'AbortError')) setSuggestions([]);
      }
    }, 180);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [artist, mode, searched]);

  const travelWindow = useMemo(() => {
    return {
      start: `${startDate}T00:00:00.000Z`,
      end: `${endDate}T23:59:59.999Z`,
    };
  }, [endDate, startDate]);

  const savedResults = useMemo<AtlasResult[]>(
    () => savedEvents
      .filter((event) => market === 'ALL' || event.countryCode === market)
      .filter((event) => Date.parse(event.startsAt) >= Date.parse(travelWindow.start)
        && Date.parse(event.startsAt) <= Date.parse(travelWindow.end))
      .map((event) => ({
        id: `saved-${event.id}`,
        ...primaryEventHref(event),
        saved: true,
        artist: event.artist ?? event.name,
        subtitle: event.name,
        city: event.city ?? event.venue ?? event.countryCode ?? '—',
        market: event.countryCode ?? '—',
        startsAt: event.startsAt,
        timezone: event.timezone,
        stage: t('atlas.saved'),
        provider: t(eventLinkMessageKey(event.bestLinkRole)),
        accent: 'var(--accent)',
        latitude: event.latitude,
        longitude: event.longitude,
        imagePath: `/api/v1/events/${encodeURIComponent(event.id)}/image`,
      })),
    [market, savedEvents, t, travelWindow],
  );

  const liveResults = useMemo<AtlasResult[]>(
    () => liveEvents.map((event) => ({
      id: `live-${event.provider}-${event.providerEventId}`,
      canonicalId: event.canonicalId,
      ...primaryEventHref(event),
      artist: event.artist ?? (artist.trim() || event.name),
      subtitle: event.name,
      city: event.city ?? event.venue ?? event.countryCode ?? '—',
      market: event.countryCode ?? market,
      startsAt: event.startsAt,
      timezone: event.timezone,
      stage: t('atlas.liveListing'),
      provider: t(eventLinkMessageKey(event.bestLinkRole)),
      accent: event.bestLinkRole ? 'var(--accent)' : 'var(--positive)',
      latitude: event.latitude,
      longitude: event.longitude,
      imagePath: event.canonicalId
        ? `/api/v1/events/${encodeURIComponent(event.canonicalId)}/image`
        : `/api/v1/artists/${encodeURIComponent((event.artist ?? artist.trim()) || event.name)}/image`,
    })),
    [artist, liveEvents, market, t],
  );

  const allCatalogResults = useMemo<AtlasResult[]>(
    () => catalogEvents
      .filter((event) => !savedEvents.some((saved) => saved.id === event.id))
      .map((event) => ({
        id: `catalog-${event.id}`,
        canonicalId: event.id,
        ...primaryEventHref(event),
        artist: event.artist ?? event.name,
        subtitle: event.name,
        city: event.city ?? event.venue ?? event.countryCode ?? '—',
        market: event.countryCode ?? '—',
        startsAt: event.startsAt,
        timezone: event.timezone,
        stage: t('atlas.catalogListing'),
        provider: t(eventLinkMessageKey(event.bestLinkRole)),
        accent: event.bestLinkRole ? 'var(--accent)' : 'var(--positive)',
        latitude: event.latitude,
        longitude: event.longitude,
        imagePath: `/api/v1/events/${encodeURIComponent(event.id)}/image`,
      })),
    [catalogEvents, savedEvents, t],
  );

  const catalogResults = useMemo(
    () => allCatalogResults
      .filter((event) => market === 'ALL' || event.market === market)
      .filter((event) => Date.parse(event.startsAt) >= Date.parse(travelWindow.start)
        && Date.parse(event.startsAt) <= Date.parse(travelWindow.end)),
    [allCatalogResults, market, travelWindow],
  );

  const visible = useMemo(
    () => (searched ? liveResults : [...savedResults, ...catalogResults]),
    [catalogResults, liveResults, savedResults, searched],
  );
  const nearbyResults = useMemo(() => {
    if (searched || market === 'ALL' || visible.length) return [];
    const order = NEARBY_MARKETS[market] ?? [];
    return allCatalogResults
      .filter((event) => event.market !== market)
      .filter((event) => Date.parse(event.startsAt) >= Date.parse(travelWindow.start)
        && Date.parse(event.startsAt) <= Date.parse(travelWindow.end))
      .sort((left, right) => {
        const leftRank = order.indexOf(left.market as MarketCode);
        const rightRank = order.indexOf(right.market as MarketCode);
        return (leftRank < 0 ? 99 : leftRank) - (rightRank < 0 ? 99 : rightRank)
          || Date.parse(left.startsAt) - Date.parse(right.startsAt);
      })
      .slice(0, 6);
  }, [allCatalogResults, market, searched, travelWindow, visible.length]);
  const showingNearby = nearbyResults.length > 0;
  const displayedResults = showingNearby ? nearbyResults : visible;
  const selectedCoverage = market === 'ALL'
    ? undefined
    : marketCoverage.find((coverage) => coverage.market === market);
  const selectedMarketName = t(marketKey(market));
  const mapPoints = useMemo<AtlasMapPoint[]>(
    () => displayedResults
      .filter((event) => Number.isFinite(event.latitude) && Number.isFinite(event.longitude))
      .map((event) => ({
        id: event.id,
        latitude: event.latitude!,
        longitude: event.longitude!,
        artist: event.artist,
        city: event.city,
        accent: event.accent,
      })),
    [displayedResults],
  );

  async function searchLive() {
    const term = artist.trim();
    if (mode === 'artist' && !term) {
      setSearchError(t('atlas.artistRequired'));
      return;
    }
    if (mode === 'trip' && market === 'ALL') {
      setSearchError(t('atlas.marketRequired'));
      return;
    }
    if (Date.parse(travelWindow.end) <= Date.parse(travelWindow.start)) {
      setSearchError(t('atlas.invalidDates'));
      return;
    }
    setSearching(true);
    setSearchError('');
    const params = new URLSearchParams({
      startDateTime: travelWindow.start,
      endDateTime: travelWindow.end,
    });
    if (term) params.set('artist', term);
    if (market !== 'ALL') params.set('countryCode', market);

    try {
      const response = await fetch(`/api/v1/discover?${params.toString()}`);
      const payload = (await response.json()) as DiscoveryPayload & { error?: string };
      if (!response.ok) throw new Error(payload.error ?? t('atlas.searchFailed'));
      setLiveEvents(payload.events);
      setArtistMedia(payload.artistMedia);
      setSearched(true);
      setSuggestions([]);
      setSelectedId(payload.events[0] ? `live-${payload.events[0].provider}-${payload.events[0].providerEventId}` : undefined);
      if (payload.errors.length && !payload.events.length) setSearchError(t('atlas.providersUnavailable'));
    } catch (error) {
      setSearchError(error instanceof Error ? error.message : t('atlas.searchFailed'));
    } finally {
      setSearching(false);
    }
  }

  async function saveShow(event: AtlasResult) {
    if (!event.canonicalId || savedIds.has(event.canonicalId)) return;
    const response = await fetch('/api/v1/plans', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ eventId: event.canonicalId }),
    });
    if (response.ok) setSavedIds((current) => new Set(current).add(event.canonicalId!));
  }

  async function followSearch() {
    const term = artist.trim();
    if (!term) {
      setSearchError(t('atlas.artistRequired'));
      return;
    }
    const response = await fetch('/api/v1/follows', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ artist: term, market }),
    });
    if (response.ok) setFollowed(true);
  }

  const handleMapSelect = useCallback((id: string) => {
    setSelectedId(id);
    window.setTimeout(() => document.getElementById(`atlas-result-${id}`)?.focus({ preventScroll: true }), 0);
  }, []);

  return (
    <div className="page-body atlas-page">
      {featuredArtists.length ? (
        <section className="artist-radar" aria-label={t('atlas.onRadar')}>
          <span>{t('atlas.onRadar')}</span>
          <div>
            {featuredArtists.map((event) => (
              <button
                type="button"
                onClick={() => {
                  setMode('artist');
                  setArtist(event.artist ?? '');
                  setSearched(false);
                  setSearchError('');
                }}
                key={event.id}
              >
                <span><Image src={`/api/v1/events/${encodeURIComponent(event.id)}/image`} alt="" fill unoptimized sizes="120px" /></span>
                <strong>{event.artist}</strong>
                <small>{event.city ?? event.countryCode}</small>
              </button>
            ))}
          </div>
        </section>
      ) : null}
      <div className="atlas-mode-switch" aria-label={t('atlas.modeLabel')}>
        <button
          className={mode === 'artist' ? 'active' : ''}
          type="button"
          aria-pressed={mode === 'artist'}
          onClick={() => { setMode('artist'); setSearched(false); setSearchError(''); }}
        >
          <strong>{t('atlas.modeArtist')}</strong><small>{t('atlas.modeArtistHint')}</small>
        </button>
        <button
          className={mode === 'trip' ? 'active' : ''}
          type="button"
          aria-pressed={mode === 'trip'}
          onClick={() => { setMode('trip'); setSearched(false); setSearchError(''); setSuggestions([]); }}
        >
          <strong>{t('atlas.modeTrip')}</strong><small>{t('atlas.modeTripHint')}</small>
        </button>
      </div>
      <section className={`filter-bar mode-${mode}`} aria-label={t('atlas.marketLabel')}>
        {mode === 'artist' ? (
          <div className="search-field">
            <span>{t('atlas.searchLabel')}</span>
            <input
              aria-label={t('atlas.searchLabel')}
              autoComplete="off"
              value={artist}
              onChange={(event) => {
                setArtist(event.target.value);
                setSearched(false);
                setFollowed(false);
                if (!event.target.value.trim()) setSuggestions([]);
              }}
              onKeyDown={(event) => { if (event.key === 'Enter') void searchLive(); }}
              placeholder={t('atlas.searchPlaceholder')}
            />
            {suggestions.length ? (
              <div className="artist-suggestions" role="listbox" aria-label={t('atlas.artistSuggestions')}>
                {suggestions.map((suggestion) => (
                  <button
                    type="button"
                    role="option"
                    aria-selected="false"
                    key={suggestion.id}
                    onClick={() => { setArtist(suggestion.name); setSuggestions([]); }}
                  >
                    <strong>{suggestion.name}</strong>
                    <span>{suggestion.aliases.find((alias) => alias !== suggestion.name) ?? t(
                      suggestion.type === 'group'
                        ? 'atlas.group'
                        : suggestion.type === 'person'
                          ? 'atlas.soloArtist'
                          : 'atlas.artistProfile',
                    )}</span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
        <label className="select-field">
          <span>{t('atlas.marketLabel')}</span>
          <select value={market} onChange={(event) => { setMarket(event.target.value as typeof market); setSearched(false); }}>
            {MARKET_OPTIONS.map((item) => {
              const count = item === 'ALL'
                ? catalogEvents.length
                : marketCoverage.find((coverage) => coverage.market === item)?.eventCount ?? 0;
              const label = mode === 'trip' && item === 'ALL'
                ? t('atlas.chooseMarket')
                : t(marketKey(item));
              return <option value={item} key={item}>{label}{item === 'ALL' && mode === 'trip' ? '' : ` · ${count}`}</option>;
            })}
          </select>
        </label>
        <div className="date-filter">
          <span>{t('atlas.travelDates')}</span>
          <div className="date-range-fields">
            <input
              type="date"
              aria-label={t('atlas.startDate')}
              value={startDate}
              onChange={(event) => { setStartDate(event.target.value); setSearched(false); }}
            />
            <i aria-hidden="true">—</i>
            <input
              type="date"
              aria-label={t('atlas.endDate')}
              min={startDate}
              value={endDate}
              onChange={(event) => { setEndDate(event.target.value); setSearched(false); }}
            />
          </div>
        </div>
        <div className="search-action-cell">
          <button className="button-primary" type="button" onClick={() => void searchLive()} disabled={searching}>
            {searching ? t('atlas.searching') : t(mode === 'trip' ? 'atlas.browseTripAction' : 'atlas.searchAction')}
          </button>
        </div>
      </section>
      <div className="catalog-coverage-line" aria-label={t('atlas.coverageLabel')}>
        <span><strong>{catalogSummary.artists.toLocaleString(dateLocale)}</strong>{t('atlas.coverageArtists')}</span>
        <span><strong>{catalogSummary.upcomingShows.toLocaleString(dateLocale)}</strong>{t('atlas.coverageShows')}</span>
        <span><strong>{marketCoverage.length}</strong>{t('atlas.coverageMarkets')}</span>
        <small>{t('atlas.coverageAutomatic')}</small>
      </div>
      <p className="atlas-search-status" aria-live="polite">{searchError}</p>

      <div className="atlas-workspace">
        <section className="atlas-map-shell" aria-label={t('atlas.title')}>
          <ConcertMap points={mapPoints} selectedId={selectedId} onSelect={handleMapSelect} />
          <div className="map-key">
            <span><i className="artist" />{searched ? t('atlas.liveData') : showingNearby ? t('atlas.nearbyShows') : t('atlas.upcomingAsiaLegend')}</span>
          </div>
        </section>

        <aside className="atlas-results">
          <div className="results-heading">
            <div><span>{displayedResults.length} {t('common.matches')}</span><h2>{searched ? t('atlas.liveResults') : showingNearby ? t('atlas.nearbyShows') : t('atlas.savedInWindow')}</h2></div>
            {searched && mode === 'artist' ? (
              <button className="follow-artist-button" type="button" onClick={() => void followSearch()} disabled={followed}>
                {followed ? t('atlas.following') : t('atlas.followArtist')}
              </button>
            ) : null}
          </div>
          {searched && artistMedia ? (
            <section className="artist-media-strip">
              <Image src={artistMedia.imagePath} alt="" fill unoptimized sizes="(max-width: 760px) 100vw, 620px" />
              <span className="artist-media-scrim" aria-hidden="true" />
              <div>
                <small>{t('atlas.artistProfile')}</small>
                <strong>{artistMedia.artistName}</strong>
                <span>{t('atlas.imageUpdated')} · {new Intl.DateTimeFormat(dateLocale, { month: 'short', day: '2-digit' }).format(new Date(artistMedia.updatedAt))}</span>
              </div>
              <a href={artistMedia.sourceUrl} target="_blank" rel="noreferrer">{t('atlas.openArtistSource')} ↗</a>
            </section>
          ) : null}
          {showingNearby ? (
            <section className="market-gap-banner">
              <span>{selectedMarketName}</span>
              <h3>{t('atlas.marketEmptyTitle', { market: selectedMarketName })}</h3>
              <p>{t('atlas.marketEmptyBody')}</p>
              <dl>
                <div><dt>{t('atlas.marketSources')}</dt><dd>{selectedCoverage?.sourceCount ?? 0}</dd></div>
                <div><dt>{t('atlas.marketLastChecked')}</dt><dd>{selectedCoverage?.lastCheckedAt ? new Intl.DateTimeFormat(dateLocale, { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(selectedCoverage.lastCheckedAt)) : t('atlas.coverageActive')}</dd></div>
              </dl>
            </section>
          ) : null}
          <div className="atlas-result-list">
            {displayedResults.map((event) => {
              const translatedCity = cityKey(event.city);
              const content = (
                <>
                  <span className={`result-visual${event.imagePath ? ' has-image' : ''}`}>
                    {event.imagePath ? <Image src={event.imagePath} alt="" fill unoptimized sizes="72px" /> : null}
                    <i>{event.market}</i>
                  </span>
                  <span className="result-copy">
                    <small>{translatedCity ? t(translatedCity) : event.city}</small>
                    <strong>{event.artist}</strong>
                    <span>{event.subtitle}</span>
                  </span>
                  <span className="result-time">
                    <strong>{formatVenueTime(event.startsAt, event.timezone ?? 'UTC', dateLocale)}</strong>
                    <small>{event.stage} · {event.provider}</small>
                  </span>
                </>
              );
              const className = `atlas-result-row${selectedId === event.id ? ' is-selected' : ''}`;
              return event.external ? (
                <div id={`atlas-result-${event.id}`} tabIndex={-1} className={`${className} atlas-live-result`} onMouseEnter={() => setSelectedId(event.id)} key={event.id}>
                  <a className="atlas-result-main" href={event.href} target="_blank" rel="noreferrer">{content}</a>
                  <button className="save-show-button" type="button" onClick={() => void saveShow(event)} disabled={!event.canonicalId || savedIds.has(event.canonicalId)}>
                    {event.saved || (event.canonicalId && savedIds.has(event.canonicalId)) ? t('atlas.saved') : t('atlas.saveShow')}
                  </button>
                  <a className="row-arrow" href={event.href} target="_blank" rel="noreferrer" aria-label={t('atlas.openOfficial')}>↗</a>
                </div>
              ) : (
                <div id={`atlas-result-${event.id}`} tabIndex={-1} className={`${className} atlas-live-result`} onMouseEnter={() => setSelectedId(event.id)} key={event.id}>
                  <Link className="atlas-result-main" href={event.href}>{content}</Link>
                  <button className="save-show-button" type="button" onClick={() => void saveShow(event)} disabled={event.saved || !event.canonicalId || savedIds.has(event.canonicalId)}>
                    {event.saved || (event.canonicalId && savedIds.has(event.canonicalId)) ? t('atlas.saved') : t('atlas.saveShow')}
                  </button>
                  <Link className="row-arrow" href={event.href} aria-label={t('atlas.openListing')}>→</Link>
                </div>
              );
            })}
            {!displayedResults.length ? (
              <section className="market-empty-state">
                <h3>{searched
                  ? t(mode === 'trip' ? 'atlas.noTripResultsTitle' : 'atlas.noLiveResultsTitle')
                  : market === 'ALL'
                    ? t('atlas.catalogEmptyTitle')
                    : t('atlas.marketEmptyTitle', { market: selectedMarketName })}</h3>
                <p>{searched
                  ? t(mode === 'trip' ? 'atlas.noTripResults' : 'atlas.noLiveResults')
                  : market === 'ALL'
                    ? t('atlas.catalogEmpty')
                    : t('atlas.marketEmptyBody')}</p>
                {!searched && market !== 'ALL' ? (
                  <dl>
                    <div><dt>{t('atlas.marketSources')}</dt><dd>{selectedCoverage?.sourceCount ?? 0}</dd></div>
                    <div><dt>{t('atlas.marketLastChecked')}</dt><dd>{selectedCoverage?.lastCheckedAt ? new Intl.DateTimeFormat(dateLocale, { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(selectedCoverage.lastCheckedAt)) : t('atlas.scanPending')}</dd></div>
                  </dl>
                ) : null}
              </section>
            ) : null}
          </div>
          <p className="result-note">{searched ? t('atlas.liveNote') : t('atlas.catalogNote')}</p>
        </aside>
      </div>
    </div>
  );
}
