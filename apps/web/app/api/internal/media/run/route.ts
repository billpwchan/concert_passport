import { getUpcomingArtistsForMediaRefresh } from '@/db/events';
import { syncArtistMedia } from '@/lib/sources/media';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

function boundedLimit(value: string | undefined): number {
  const parsed = Number(value ?? 12);
  return Number.isFinite(parsed) ? Math.max(1, Math.min(24, Math.floor(parsed))) : 12;
}

export async function POST(request: Request): Promise<Response> {
  const secret = process.env.INGESTION_CRON_SECRET;
  if (!secret) return Response.json({ error: 'Scheduler is not configured.' }, { status: 503 });
  if (request.headers.get('authorization') !== `Bearer ${secret}`) {
    return Response.json({ error: 'Unauthorized.' }, { status: 401 });
  }
  const artists = getUpcomingArtistsForMediaRefresh(
    boundedLimit(process.env.MEDIA_REFRESH_ARTIST_LIMIT),
  );
  const results: Array<{ artist: string; status: 'updated' | 'unchanged' | 'failed'; provider?: string; message?: string }> = [];
  for (const artist of artists) {
    try {
      const media = await syncArtistMedia(artist, true);
      results.push({
        artist,
        status: media ? 'updated' : 'unchanged',
        provider: media?.provider,
      });
    } catch (error) {
      results.push({
        artist,
        status: 'failed',
        message: error instanceof Error ? error.message : 'Media refresh failed',
      });
    }
  }
  const failures = results.filter((result) => result.status === 'failed').length;
  return Response.json({
    artistsChecked: artists.length,
    imagesAvailable: results.filter((result) => result.status === 'updated').length,
    failures,
    results,
  }, { status: failures === artists.length && artists.length ? 502 : 200 });
}
