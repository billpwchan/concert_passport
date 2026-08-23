import { isAmbiguousArtistName } from '../../domain/ambiguous-artist-names.ts';

type PredictHqArtistEvent = {
  title: string;
  entities?: Array<{ name: string; type: string }>;
};

function normalizeSearchText(value: string): string {
  return value.toLocaleLowerCase('en-US').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

const LIVE_INTENT = /\b(world tour|asia tour|arena tour|tour|concert|fancon|fan concert|fan meeting|fanmeeting|showcase|the stage|live in)\b/;
const LIVE_INTENT_PREFIX = /^(world tour|asia tour|arena tour|tour|concert|fancon|fan concert|fan meeting|fanmeeting|showcase|the stage|live in)\b/;

export function matchesPredictHqArtistQuery(event: PredictHqArtistEvent, artist?: string): boolean {
  if (!artist) return true;
  const needle = normalizeSearchText(artist);
  const shortNeedle = needle.replace(/ (bts|exo|shinee)$/, '');
  const identities = new Set([needle, shortNeedle]);
  const normalizedTitle = normalizeSearchText(event.title);
  const matchTitle = normalizedTitle.replace(/^20\d{2}\s+/, '');
  const title = ` ${matchTitle} `;
  const titleIdentity = [...identities].find((identity) => title.includes(` ${identity} `));
  const exactTitle = identities.has(matchTitle);
  const performerMatch = (event.entities ?? []).some((entity) => (
    entity.type === 'person' && identities.has(normalizeSearchText(entity.name))
  ));
  if (exactTitle) return true;
  if (isAmbiguousArtistName(shortNeedle)) {
    return [...identities].some((identity) => (
      matchTitle.startsWith(`${identity} `) && LIVE_INTENT_PREFIX.test(matchTitle.slice(identity.length + 1))
    ));
  }
  if (performerMatch && titleIdentity) return true;
  return [...identities].some((identity) => (
    matchTitle.startsWith(`${identity} `) && LIVE_INTENT.test(matchTitle.slice(identity.length + 1))
  ));
}
