import { ShowFinder } from '@/components/show-finder';
import { getUpcomingCatalogEvents } from '@/db/events';
import { getSavedEventsForCurrentSession } from '@/lib/server/saved-events';

export const metadata = {
  title: 'Find shows — Concert Passport',
  description: 'Follow an artist across the tour, or find a show around your next trip.',
};

export default async function AtlasPage() {
  const nowIso = new Date().toISOString();
  const [savedEvents, catalogEvents] = await Promise.all([
    getSavedEventsForCurrentSession(),
    Promise.resolve(getUpcomingCatalogEvents(240)),
  ]);
  return <ShowFinder savedEvents={savedEvents} catalogEvents={catalogEvents} nowIso={nowIso} />;
}
