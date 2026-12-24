// Crew share the two workshop areas. The private room is absent from this build.
export const HOME_ALLOWED = false;
export const IS_HOME = false;
export const IS_PAINT = new URLSearchParams(globalThis.location?.search ?? '').get('site') === 'paint';
export const SITE = IS_PAINT ? 'paint' : 'shop';
export const ROOM = null;

export function switchSite(next, hash) {
  if (!['shop','paint'].includes(next) || next === SITE) return false;
  const url = new URL(location.href);
  if (next === 'shop') url.searchParams.delete('site');
  else url.searchParams.set('site', next);
  if (hash !== undefined) url.hash = hash;
  location.assign(url.href);
  return true;
}
