import { getArtistCatalogSummary } from '@/db/artists';
import { syncArtistCatalog } from '@/lib/sources/artists';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function POST(request: Request): Promise<Response> {
  const secret = process.env.INGESTION_CRON_SECRET;
  if (!secret) return Response.json({ error: 'Scheduler is not configured.' }, { status: 503 });
  if (request.headers.get('authorization') !== `Bearer ${secret}`) {
    return Response.json({ error: 'Unauthorized.' }, { status: 401 });
  }
  const result = await syncArtistCatalog();
  return Response.json({ ...result, catalog: getArtistCatalogSummary() }, {
    status: result.status === 'failed' ? 502 : 200,
  });
}
