// Loaded years in memory, most recent last. Bounded, so twenty year
// switches hold at most `size` years and the heap stays flat. Only good
// results are kept: a failed topic is fetched again next time.
//   entry: { index, topics: Map(topic → { data, card }) }

export function createYearCache({ size = 6 } = {}) {
  const years = new Map();

  function touch(year) {
    const entry = years.get(year);
    if (entry) {
      years.delete(year);
      years.set(year, entry);
    }
    return entry ?? null;
  }

  function entryFor(year) {
    let entry = touch(year);
    if (!entry) {
      entry = { index: null, topics: new Map() };
      years.set(year, entry);
      while (years.size > size) years.delete(years.keys().next().value);
    }
    return entry;
  }

  return {
    get: touch,
    has: (year) => years.has(year),
    get size() {
      return years.size;
    },
    putIndex(year, index) {
      entryFor(year).index = index;
    },
    putTopic(year, topic, value) {
      entryFor(year).topics.set(topic, value);
    },
    topic(year, topic) {
      return years.get(year)?.topics.get(topic) ?? null;
    },
    // True when nothing is left to fetch for this year.
    complete(year) {
      const entry = years.get(year);
      return Boolean(entry?.index) && entry.index.topics.every((t) => entry.topics.has(t.topic));
    },
    clear: () => years.clear(),
  };
}
