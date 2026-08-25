import { SavedShowsDirectory } from '@/components/saved-shows-directory';
import { getSavedEventsForCurrentSession } from '@/lib/server/saved-events';

export const metadata = {
  title: 'Saved — Concert Passport',
  description: 'The shows you want to keep close.',
};

export default async function PlansPage() {
  const events = await getSavedEventsForCurrentSession();
  return <SavedShowsDirectory events={events} nowIso={new Date().toISOString()} />;
}
