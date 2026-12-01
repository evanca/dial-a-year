// Which decade skin a board wears. The year's
// index carries `theme` ("1950s"); a missing or unknown theme falls back to
// the decade of the year, and a year with no known decade wears instant.
export const SKINS = ['instant', 'faded', 'kodachrome', 'mixtape', 'printout'];

const BY_THEME = {
  '1940s': 'faded',
  '1950s': 'faded',
  '1960s': 'kodachrome',
  '1970s': 'kodachrome',
  '1980s': 'instant',
  '1990s': 'mixtape',
  '2000s': 'printout',
  '2010s': 'printout',
  '2020s': 'printout',
};

export function decadeOf(year) {
  const y = Number(year);
  return Number.isInteger(y) ? `${Math.floor(y / 10) * 10}s` : null;
}

export function skinFor(theme, year) {
  const decade = Object.hasOwn(BY_THEME, theme ?? '') ? theme : decadeOf(year);
  return BY_THEME[decade] ?? 'instant';
}
