import type { DiscoveredEvent, DiscoveryQuery } from '@/lib/domain/types';
import { canonicalCatalogArtistName, getCatalogArtistIdentityProfile } from '@/db/artists';
import { buildPredictHqSearchWindows } from '@/lib/sources/coverage-windows';
import { matchesPredictHqArtistQuery } from './predicthq-matcher';
import type { EventSourceAdapter } from './types';

const APAC_COUNTRIES = 'AU,HK,ID,JP,KR,MY,NZ,PH,SG,TH,TW,VN';

type PredictHqResponse = {
  count?: number;
  next?: string | null;
  overflow?: boolean;
  results?: Array<{
    id: string;
    title: string;
    start: string;
    timezone?: string;
    description?: string;
    entities?: Array<{ name: string; type: string }>;
    location?: [number, number];
    country?: string;
    geo?: { geometry?: { coordinates?: [number, number]; type?: string } };
  }>;
};

function accessToken(): string | undefined {
  return process.env.PREDICTHQ_ACCESS_TOKEN;
}

function boundedPageLimit(): number {
  const parsed = Number(process.env.PREDICTHQ_MAX_PAGES_PER_WINDOW ?? 4);
  return Number.isFinite(parsed) ? Math.max(1, Math.min(10, Math.floor(parsed))) : 4;
}

async function fetchPredictHqPage(token: string, target: string): Promise<PredictHqResponse> {
  const url = new URL(target, 'https://api.predicthq.com/v1/events/');
  if (url.protocol !== 'https:' || url.hostname !== 'api.predicthq.com'
    || !url.pathname.startsWith('/v1/events')) throw new Error('PredictHQ returned an unsafe pagination URL');
  const response = await fetch(url, {
    headers: { accept: 'application/json', authorization: `Bearer ${token}` },
    cache: 'no-store',
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) throw new Error(`PredictHQ responded ${response.status}`);
  return response.json() as Promise<PredictHqResponse>;
}

async function fetchPredictHqWindow(token: string, query: DiscoveryQuery): Promise<PredictHqResponse> {
  const params = new URLSearchParams({ category: 'concerts', limit: '50' });
  if (query.artist) params.set('q', query.artist);
  params.set('country', query.countryCode ?? APAC_COUNTRIES);
  if (query.startDateTime) params.set('start.gte', query.startDateTime);
  if (query.endDateTime) params.set('start.lte', query.endDateTime);
  params.set('sort', 'start');

  let target = `https://api.predicthq.com/v1/events/?${params}`;
  const collected: NonNullable<PredictHqResponse['results']> = [];
  let count: number | undefined;
  let overflow = false;
  let next: string | null | undefined;
  for (let page = 0; page < boundedPageLimit(); page += 1) {
    const response = await fetchPredictHqPage(token, target);
    collected.push(...(response.results ?? []));
    count ??= response.count;
    overflow ||= Boolean(response.overflow);
    next = response.next;
    if (!next) break;
    target = next;
  }
  return { count, overflow, next, results: collected };
}

export const predictHqAdapter: EventSourceAdapter = {
  id: 'predicthq',
  name: 'PredictHQ Events API',
  health() {
    return accessToken()
      ? { id: this.id, name: this.name, status: 'connected', detail: 'Events API configured' }
      : {
          id: this.id,
          name: this.name,
          status: 'configuration_required',
          detail: 'Add PREDICTHQ_ACCESS_TOKEN to activate broad discovery',
        };
  },
  async discover(query: DiscoveryQuery): Promise<DiscoveredEvent[]> {
    const token = accessToken();
    if (!token) return [];
    const windows = buildPredictHqSearchWindows(query);
    const responses: PredictHqResponse[] = [];
    for (let offset = 0; offset < windows.length; offset += 2) {
      const batch = await Promise.all(windows.slice(offset, offset + 2).map((window) => (
        fetchPredictHqWindow(token, window)
      )));
      responses.push(...batch);
    }
    const providerEvents = [...new Map(
      responses.flatMap((data) => data.results ?? []).map((event) => [event.id, event]),
    ).values()];
    const expectedArtistType = query.artist
      ? getCatalogArtistIdentityProfile(query.artist)?.artistType
      : undefined;
    return providerEvents.filter((event) => (
      matchesPredictHqArtistQuery(event, query.artist, expectedArtistType)
    )).map((event) => {
      const coordinates = event.geo?.geometry?.coordinates ?? event.location;
      const venue = event.entities?.find((entity) => entity.type === 'venue');
      const performer = event.entities?.find((entity) => entity.type === 'person')
        ?? event.entities?.find((entity) => entity.type === 'organization');
      return {
        provider: this.id,
        providerEventId: event.id,
        name: event.title,
        artist: canonicalCatalogArtistName(query.artist ?? '')
          ?? performer?.name
          ?? query.artist,
        artistType: performer?.type === 'person'
          ? 'person'
          : performer?.type === 'organization' ? 'group' : 'unknown',
        startsAt: event.start,
        timezone: event.timezone,
        venue: venue?.name,
        countryCode: event.country,
        longitude: coordinates?.[0],
        latitude: coordinates?.[1],
        officialUrl: `/events/${encodeURIComponent(`predicthq:${event.id}`)}`,
        confidence: 'reported',
      } satisfies DiscoveredEvent;
    });
  },
};
