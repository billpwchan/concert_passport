import {
  finishIngestionRun,
  getFollowedArtists,
  getUpcomingArtistsMissingMedia,
  recordConnectorRunItems,
  startIngestionRun,
  upsertDiscoveredEvents,
} from '@/db/events';
import {
  completeMarketSweep,
  getArtistsDueForIngestion,
  getNextMarketSweep,
  markArtistEventCheck,
  retainKnownKpopEvents,
} from '@/db/artists';
import { discoverAcrossSources } from '@/lib/sources/adapters';
import { syncArtistMedia } from '@/lib/sources/media';
import { resolveMarketArtistCandidates } from '@/lib/sources/artists';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

function boundedInteger(value: string | undefined, fallback: number, min: number, max: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.max(min, Math.min(max, Math.floor(parsed))) : fallback;
}

export async function POST(request: Request): Promise<Response> {
  const secret = process.env.INGESTION_CRON_SECRET;
  const authorization = request.headers.get('authorization');
  if (!secret) return Response.json({ error: 'Scheduler is not configured.' }, { status: 503 });
  if (authorization !== `Bearer ${secret}`) return Response.json({ error: 'Unauthorized.' }, { status: 401 });

  const artistTargetLimit = boundedInteger(process.env.INGESTION_ARTIST_TARGETS, 10, 4, 16);
  const artistBatchSize = boundedInteger(process.env.INGESTION_ARTIST_BATCH_SIZE, 4, 1, 6);
  const mediaBackfillLimit = boundedInteger(process.env.INGESTION_MEDIA_BACKFILL, 8, 0, 16);
  const runId = startIngestionRun('scheduled');
  const followed = getFollowedArtists(4);
  const scheduled = getArtistsDueForIngestion(Math.max(4, artistTargetLimit - followed.length));
  const targets = [
    ...followed,
    ...scheduled,
  ].filter((target, index, all) => (
    all.findIndex((candidate) => (
      candidate.artist.toLocaleLowerCase('en-US') === target.artist.toLocaleLowerCase('en-US')
      && candidate.market === target.market
    )) === index
  ));
  const sweepMarket = getNextMarketSweep();
  const start = new Date();
  const end = new Date(start.getTime() + 365 * 86_400_000);
  const errors: Array<{ provider: string; message: string }> = [];
  const providerTotals = new Map<string, { eventsSeen: number; errorsSeen: number }>();
  let eventsSeen = 0;

  const accumulateProviderTotals = (providers: Array<{ provider: string; eventsSeen: number; errorsSeen: number }>) => {
    for (const provider of providers) {
      const total = providerTotals.get(provider.provider) ?? { eventsSeen: 0, errorsSeen: 0 };
      total.eventsSeen += provider.eventsSeen;
      total.errorsSeen += provider.errorsSeen;
      providerTotals.set(provider.provider, total);
    }
  };

  try {
    for (let offset = 0; offset < targets.length; offset += artistBatchSize) {
      const batchTargets = targets.slice(offset, offset + artistBatchSize);
      const results = await Promise.all(batchTargets.map(async (target) => ({
        target,
        result: await discoverAcrossSources({
          artist: target.artist,
          countryCode: target.market === 'ALL' ? undefined : target.market,
          startDateTime: start.toISOString().replace(/\.\d{3}Z$/, 'Z'),
          endDateTime: end.toISOString().replace(/\.\d{3}Z$/, 'Z'),
        }),
      })));
      for (const { target, result } of results) {
        upsertDiscoveredEvents(result.events);
        eventsSeen += result.events.length;
        errors.push(...result.errors);
        accumulateProviderTotals(result.providers);
        markArtistEventCheck(target.artist, result.events.length);
      }
      for (const target of batchTargets) {
        try {
          await syncArtistMedia(target.artist);
        } catch (error) {
          errors.push({
            provider: 'ticketmaster-media',
            message: error instanceof Error ? error.message : 'Artist media refresh failed',
          });
        }
      }
    }
    if (sweepMarket) {
      const sweep = await discoverAcrossSources({
        countryCode: sweepMarket,
        startDateTime: start.toISOString().replace(/\.\d{3}Z$/, 'Z'),
        endDateTime: end.toISOString().replace(/\.\d{3}Z$/, 'Z'),
      });
      await resolveMarketArtistCandidates(sweep.events);
      const kpopEvents = retainKnownKpopEvents(sweep.events);
      upsertDiscoveredEvents(kpopEvents);
      eventsSeen += kpopEvents.length;
      errors.push(...sweep.errors);
      accumulateProviderTotals(sweep.providers);
      completeMarketSweep(
        sweepMarket,
        kpopEvents.length,
        sweep.errors.map((error) => `${error.provider}: ${error.message}`).join('; ') || undefined,
      );
    }
    const missingMediaArtists = getUpcomingArtistsMissingMedia(mediaBackfillLimit);
    for (let offset = 0; offset < missingMediaArtists.length; offset += 4) {
      const mediaBatch = missingMediaArtists.slice(offset, offset + 4);
      const mediaResults = await Promise.allSettled(
        mediaBatch.map((artist) => syncArtistMedia(artist, true)),
      );
      mediaResults.forEach((result, index) => {
        if (result.status === 'rejected') {
          errors.push({
            provider: 'artist-media',
            message: `${mediaBatch[index]}: ${result.reason instanceof Error ? result.reason.message : 'Media refresh failed'}`,
          });
        }
      });
    }
    recordConnectorRunItems(runId, [...providerTotals].map(([connectorId, totals]) => ({ connectorId, ...totals })));
    finishIngestionRun({
      id: runId,
      status: errors.length ? 'partial' : 'completed',
      artistsChecked: targets.length,
      eventsSeen,
      errors,
    });
    return Response.json({
      runId,
      artistsChecked: targets.length,
      marketSwept: sweepMarket,
      eventsSeen,
      mediaBackfillArtists: missingMediaArtists.length,
      artistTargetLimit,
      artistBatchSize,
      errors: errors.length,
    });
  } catch (error) {
    const fatal = { provider: 'scheduler', message: error instanceof Error ? error.message : 'Unknown error' };
    finishIngestionRun({ id: runId, status: 'failed', artistsChecked: targets.length, eventsSeen, errors: [...errors, fatal] });
    return Response.json({ error: 'Ingestion run failed.', runId }, { status: 500 });
  }
}
