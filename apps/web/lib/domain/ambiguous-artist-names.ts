export const ambiguousArtistNames = new Set([
  'alice', 'as one', 'chen', 'dawn', 'drop', 'haee', 'henry', 'i', 'jay',
  'jia', 'kai', 'key', 'moon', 'rain', 'saturday', 'sun', 'sunny', 'toy',
  'us', 'v',
]);

export function isAmbiguousArtistName(value: string): boolean {
  const normalized = value
    .normalize('NFKC')
    .toLocaleLowerCase('en-US')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
  return ambiguousArtistNames.has(normalized);
}
