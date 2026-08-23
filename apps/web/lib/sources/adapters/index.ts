import type { DiscoveredEvent, DiscoveryQuery } from '@/lib/domain/types';
import {
  canonicalCatalogArtistName,
  eventArtistIdentityIsCompatible,
  getCatalogArtistIdentityProfile,
  normalizeArtistIdentity,
} from '@/db/artists';
import { isAmbiguousArtistName } from '@/lib/domain/ambiguous-artist-names';
import { APAC_COUNTRY_CODES } from '@/lib/sources/query';
import { predictHqAdapter } from './predicthq';
import { ticketmasterAdapter } from './ticketmaster';
import { liveNationAdapter } from './livenation';
import { matchesPredictHqArtistQuery } from './predicthq-matcher';
import { resolveExactKoreanArtistIdentity } from '../artists';
import { officialCalendarAdapter } from './official-calendar';

export const eventSourceAdapters = [officialCalendarAdapter, ticketmasterAdapter, liveNationAdapter, predictHqAdapter];

export async function discoverAcrossSources(
  query: DiscoveryQuery,
): Promise<{
  events: DiscoveredEvent[];
  errors: Array<{ provider: string; message: string }>;
  providers: Array<{ provider: string; eventsSeen: number; errorsSeen: number }>;
}> {
  const results = await Promise.allSettled(
    eventSourceAdapters.map(async (adapter) => ({
      provider: adapter.id,
      events: await adapter.discover(query),
    })),
  );

  const events: DiscoveredEvent[] = [];
  const errors: Array<{ provider: string; message: string }> = [];
  const providers: Array<{ provider: string; eventsSeen: number; errorsSeen: number }> = [];
  let targetArtist = query.artist ? canonicalCatalogArtistName(query.artist) : undefined;
  if (query.artist && !targetArtist) {
    const ticketmasterCandidate = results.flatMap((result) => (
      result.status === 'fulfilled' && result.value.provider === 'ticketmaster-discovery'
        ? result.value.events
        : []
    )).find((event) => (
      event.artist
      && normalizeArtistIdentity(event.artist) === normalizeArtistIdentity(query.artist!)
      && event.artistProviderId
    ));
    if (ticketmasterCandidate) {
      try {
        await resolveExactKoreanArtistIdentity(query.artist, ticketmasterCandidate.artistType, {
          provider: ticketmasterCandidate.provider,
          providerArtistId: ticketmasterCandidate.artistProviderId!,
        });
        targetArtist = canonicalCatalogArtistName(query.artist);
      } catch {
        // An external identity outage or ambiguity keeps the event unpublished.
      }
    }
  }
  const targetProfile = targetArtist ? getCatalogArtistIdentityProfile(targetArtist) : undefined;
  results.forEach((result, index) => {
    if (result.status === 'fulfilled') {
      const accepted = result.value.events
        .filter((event) => !event.countryCode || APAC_COUNTRY_CODES.has(event.countryCode.toUpperCase()))
        .filter((event) => {
          if (query.artist && !targetArtist) return false;
          if (!targetArtist) return true;
          const exactAttraction = event.artist
            && normalizeArtistIdentity(event.artist) === normalizeArtistIdentity(targetArtist);
          const titleEvidence = matchesPredictHqArtistQuery({
            title: event.name,
            entities: event.artist ? [{
              name: event.artist,
              type: event.artistType === 'group' ? 'organization' : 'person',
            }] : [],
          }, targetArtist, targetProfile?.artistType);
          if (canonicalCatalogArtistName(targetArtist)
            && !eventArtistIdentityIsCompatible(targetArtist, event)) return false;
          return isAmbiguousArtistName(targetArtist)
            ? titleEvidence
            : Boolean(exactAttraction) || titleEvidence;
        })
        .map((event) => targetArtist ? { ...event, artist: targetArtist } : event);
      events.push(...accepted);
      providers.push({ provider: result.value.provider, eventsSeen: accepted.length, errorsSeen: 0 });
    } else {
      providers.push({ provider: eventSourceAdapters[index].id, eventsSeen: 0, errorsSeen: 1 });
      errors.push({
        provider: eventSourceAdapters[index].id,
        message: result.reason instanceof Error ? result.reason.message : 'Connector failed',
      });
    }
  });

  const unique = new Map<string, DiscoveredEvent>();
  for (const event of events) {
    const key = `${event.name.toLowerCase()}|${event.startsAt}|${event.city ?? ''}`;
    if (!unique.has(key) || event.confidence === 'official') unique.set(key, event);
  }

  return {
    events: [...unique.values()].sort(
      (left, right) => new Date(left.startsAt).getTime() - new Date(right.startsAt).getTime(),
    ),
    errors,
    providers,
  };
}
