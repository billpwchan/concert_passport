import type { DiscoveredEvent, DiscoveryQuery } from '@/lib/domain/types';
import {
  selectTicketmasterImage,
  ticketmasterConfigured,
  ticketmasterRequest,
  type TicketmasterImage,
} from '@/lib/sources/ticketmaster-client';
import type { EventSourceAdapter } from './types';

type TicketmasterEvent = {
  id: string;
  name: string;
  url: string;
  dates: {
    start: { dateTime?: string; localDate?: string; localTime?: string };
    timezone?: string;
  };
  images?: TicketmasterImage[];
  classifications?: Array<{
    genre?: { name?: string };
    subGenre?: { name?: string };
    type?: { name?: string };
    subType?: { name?: string };
  }>;
  _embedded?: {
    venues?: Array<{
      name: string;
      city?: { name: string };
      country?: { countryCode: string };
      location?: { latitude?: string; longitude?: string };
    }>;
    attractions?: Array<{
      id: string;
      name: string;
      images?: TicketmasterImage[];
      classifications?: Array<{ type?: { name?: string } }>;
    }>;
  };
};

type TicketmasterResponse = {
  _embedded?: { events?: TicketmasterEvent[] };
};

const ARTIST_FANOUT_MARKETS = ['SG', 'HK', 'AU'] as const;

function normalizeAttractionText(value: string): string {
  return value
    .normalize('NFKC')
    .toLocaleLowerCase('en-US')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function selectNamedAttraction(event: TicketmasterEvent) {
  const attractions = event._embedded?.attractions ?? [];
  const title = ` ${normalizeAttractionText(event.name)} `;
  return [...attractions]
    .sort((left, right) => right.name.length - left.name.length)
    .find((candidate) => title.includes(` ${normalizeAttractionText(candidate.name)} `))
    ?? attractions[0];
}

function attractionArtistType(attraction: ReturnType<typeof selectNamedAttraction>): 'group' | 'person' | 'unknown' {
  const type = attraction?.classifications?.find((item) => item.type?.name)?.type?.name
    ?.toLocaleLowerCase('en-US');
  if (type === 'group') return 'group';
  if (type === 'individual' || type === 'person') return 'person';
  return 'unknown';
}

export const ticketmasterAdapter: EventSourceAdapter = {
  id: 'ticketmaster-discovery',
  name: 'Ticketmaster Discovery API',
  health() {
    return ticketmasterConfigured()
      ? { id: this.id, name: this.name, status: 'connected', detail: 'Discovery API configured' }
      : {
          id: this.id,
          name: this.name,
          status: 'configuration_required',
          detail: 'Add TICKETMASTER_API_KEY to activate live discovery',
        };
  },
  async discover(query: DiscoveryQuery): Promise<DiscoveredEvent[]> {
    if (!ticketmasterConfigured()) return [];
    const markets = query.countryCode
      ? [query.countryCode]
      : query.artist && !query.city
        ? [...ARTIST_FANOUT_MARKETS]
        : [undefined];
    const responses = await Promise.allSettled(markets.map(async (market) => {
      const params = new URLSearchParams({
        classificationName: 'music',
        size: '50',
        sort: 'date,asc',
      });
      if (query.artist) params.set('keyword', query.artist);
      if (query.city) params.set('city', query.city);
      if (market) params.set('countryCode', market);
      if (query.startDateTime) params.set('startDateTime', query.startDateTime);
      if (query.endDateTime) params.set('endDateTime', query.endDateTime);
      return ticketmasterRequest<TicketmasterResponse>('/discovery/v2/events.json', params);
    }));
    const fulfilled = responses.filter((result): result is PromiseFulfilledResult<TicketmasterResponse | undefined> => (
      result.status === 'fulfilled'
    ));
    if (!fulfilled.length && responses[0]?.status === 'rejected') throw responses[0].reason;
    const providerEvents = fulfilled.flatMap((result) => result.value?._embedded?.events ?? []);
    return [...new Map(providerEvents.map((event) => [event.id, event])).values()].map((event) => {
      const venue = event._embedded?.venues?.[0];
      const attraction = selectNamedAttraction(event);
      const image = selectTicketmasterImage(event.images)
        ?? selectTicketmasterImage(attraction?.images);
      const start = event.dates.start;
      const classificationTags = (event.classifications ?? []).flatMap((classification) => [
        classification.genre?.name,
        classification.subGenre?.name,
        classification.type?.name,
        classification.subType?.name,
      ]).filter((value): value is string => Boolean(value));
      const startsAt =
        start.dateTime ?? `${start.localDate ?? ''}T${start.localTime ?? '00:00:00'}`;
      return {
        provider: this.id,
        providerEventId: event.id,
        name: event.name,
        artist: attraction?.name,
        artistType: attractionArtistType(attraction),
        artistProviderId: attraction?.id,
        startsAt,
        timezone: event.dates.timezone,
        venue: venue?.name,
        city: venue?.city?.name,
        countryCode: venue?.country?.countryCode,
        latitude: venue?.location?.latitude ? Number(venue.location.latitude) : undefined,
        longitude: venue?.location?.longitude ? Number(venue.location.longitude) : undefined,
        officialUrl: event.url,
        confidence: 'official',
        bestLinkUrl: event.url,
        bestLinkRole: 'ticket',
        bestLinkSource: this.id,
        bestLinkScore: 100,
        bestLinkVerifiedAt: new Date().toISOString(),
        imageUrl: image?.url,
        imageWidth: image?.width,
        imageHeight: image?.height,
        imageAttribution: image?.attribution,
        imageSourceUrl: event.url,
        imageFallback: image?.fallback,
        classificationTags,
      } satisfies DiscoveredEvent;
    });
  },
};
