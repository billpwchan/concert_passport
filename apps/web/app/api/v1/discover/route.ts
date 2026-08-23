import { discoverAcrossSources, eventSourceAdapters } from '@/lib/sources/adapters';
import { searchUpcomingCatalogEvents, upsertDiscoveredEvents } from '@/db/events';
import { DiscoveryInputError, normalizeDiscoveryQuery } from '@/lib/sources/query';
import { discoverRateLimit } from '@/lib/server/rate-limit';
import { syncArtistMedia } from '@/lib/sources/media';
import { retainKnownKpopEvents } from '@/db/artists';

export const dynamic = 'force-dynamic';

type CacheEntry = {
  expiresAt: number;
  payload: Awaited<ReturnType<typeof discoverAcrossSources>>;
};

const resultCache = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 10 * 60_000;
const MAX_CACHE_ENTRIES = 100;

export async function GET(request: Request): Promise<Response> {
  const rateLimit = discoverRateLimit(request);
  if (!rateLimit.allowed) {
    return Response.json(
      { error: 'Too many live searches. Try again shortly.' },
      { status: 429, headers: { 'retry-after': String(rateLimit.retryAfter) } },
    );
  }
  const url = new URL(request.url);
  let query;
  try {
    query = normalizeDiscoveryQuery(url.searchParams);
  } catch (error) {
    if (error instanceof DiscoveryInputError) {
      return Response.json({ error: error.message }, { status: 400 });
    }
    throw error;
  }

  const storedMatches = searchUpcomingCatalogEvents(query);
  const needsLiveDiscovery = storedMatches.length === 0;
  const cacheKey = JSON.stringify(query);
  const cached = needsLiveDiscovery ? resultCache.get(cacheKey) : undefined;
  const cacheHit = Boolean(cached && cached.expiresAt > Date.now());
  const result: Awaited<ReturnType<typeof discoverAcrossSources>> = needsLiveDiscovery
    ? (cacheHit ? cached!.payload : await discoverAcrossSources(query))
    : {
        events: [],
        errors: [],
        providers: [{ provider: 'stored-catalog', eventsSeen: storedMatches.length, errorsSeen: 0 }],
      };

  if (needsLiveDiscovery && !cacheHit) {
    if (resultCache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = resultCache.keys().next().value;
      if (oldestKey) resultCache.delete(oldestKey);
    }
    resultCache.set(cacheKey, { payload: result, expiresAt: Date.now() + CACHE_TTL_MS });
  }

  let artistMedia;
  if (query.artist && needsLiveDiscovery) {
    try {
      const media = await syncArtistMedia(query.artist);
      if (media) {
        artistMedia = {
          artistName: media.artistName,
          imagePath: `/api/v1/artists/${encodeURIComponent(media.artistName)}/image`,
          width: media.imageWidth,
          height: media.imageHeight,
          attribution: media.imageAttribution,
          sourceUrl: media.sourceUrl,
          updatedAt: new Date(media.updatedAt).toISOString(),
        };
      }
    } catch {
      // Artist media is additive. A CDN or attraction lookup failure must not
      // turn a valid event search into an error state.
    }
  }

  const acceptedEvents = query.artist ? result.events : retainKnownKpopEvents(result.events);
  upsertDiscoveredEvents(acceptedEvents);
  const canonicalEvents = (acceptedEvents.length ? searchUpcomingCatalogEvents(query) : storedMatches).map((event) => ({
    ...event,
    canonicalId: event.id,
  }));
  return Response.json({
    ...result,
    events: canonicalEvents,
    catalogMatches: canonicalEvents.length,
    artistMedia,
    connectors: eventSourceAdapters.map((adapter) => adapter.health()),
    generatedAt: new Date().toISOString(),
    cached: cacheHit,
  }, {
    headers: {
      'cache-control': 'private, max-age=60',
      'x-ratelimit-remaining': String(rateLimit.remaining),
    },
  });
}
