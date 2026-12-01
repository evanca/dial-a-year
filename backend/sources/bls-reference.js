// The year BLS prices are compared to (owner decision):
// 2026, the year players live in. BLS publishes a year's annual
// average only once the year is over, so until then the reference is the
// average of its first `through` months. A deliberate setting, never the
// clock: a rebuild averages exactly these months even after BLS publishes
// more, so it changes no file and the cache stays warm.
// When BLS publishes all of 2026 (January 2027), set `through: 12`: the
// full annual average, and the footnote goes away.
export const REFERENCE = { year: 2026, through: 9 };

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// BLS monthly periods M01..M<through>, the months the reference averages.
export const periodsOf = (through) => Array.from({ length: through }, (_, i) => `M${String(i + 1).padStart(2, '0')}`);

export function checkReference({ year, through }) {
  if (!Number.isInteger(year) || !Number.isInteger(through) || through < 1 || through > 12) {
    throw new Error(`bls: reference ${year} through ${through} is not a year and month count 1-12`);
  }
}

// The prices file's `reference` field: which year, which months, and from
// where. `through` is the last month averaged, as YYYY-MM.
export const referenceField = ({ year, through }, source) => ({
  year,
  through: `${year}-${String(through).padStart(2, '0')}`,
  months: through,
  source,
});

// 'Jan–Sep 2026 average' for a partial year, '2026 average' for a full one.
export const referenceLabel = ({ year, through }) => (through === 12 ? `${year} average`
  : `${through === 1 ? MONTHS[0] : `${MONTHS[0]}–${MONTHS[through - 1]}`} ${year} average`);
