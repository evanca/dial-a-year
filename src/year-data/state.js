// One year's board state, built from fetch-year.js events. Pure, so every
// state is unit-tested. Updates replace only what changed: a topic that did
// not change keeps its object, so the board merges in place and never resets
// a pin, the open card or focus.
//
// Topic states: 'loading' → 'ready' | 'missing' | 'failed'.
// Year status:  'loading' while any topic is loading; then 'ready' (all
// ready), 'partial' (some ready, some gaps), 'missing' (nothing exists) or
// 'failed' (nothing came through). Gaps are state for the board to leave
// out, never text. `indexed` turns true once the topic list is known (or
// failed), which is when the board can become interactive.
import { TOPICS } from '../artifacts/copy.js';

const topicState = (state, extra = {}) => ({ state, kind: null, reason: null, card: null, ...extra });

export function initialYear(year) {
  const topics = Object.fromEntries(TOPICS.map((t) => [t, topicState('loading')]));
  return { year, revision: 0, indexed: false, status: 'loading', generatedAt: null, theme: null, images: null, topics };
}

function derive(state) {
  const all = Object.values(state.topics).map((t) => t.state);
  const count = (s) => all.filter((x) => x === s).length;
  let status;
  if (count('loading')) status = 'loading';
  else if (count('ready') === all.length) status = 'ready';
  else if (count('ready')) status = 'partial';
  else status = count('failed') ? 'failed' : 'missing';
  return { ...state, status, revision: state.revision + 1 };
}

function setTopics(state, patch) {
  return derive({ ...state, topics: { ...state.topics, ...patch } });
}

export function applyEvent(state, event) {
  switch (event?.type) {
    case 'index': {
      const { topics, unavailable, generatedAt, theme = null, images = null } = event.index;
      const listed = new Set(topics.map((t) => t.topic));
      const patch = {};
      for (const gap of unavailable) patch[gap.topic] = topicState(gap.status, { reason: gap.reason });
      // A listed topic that already arrived (from cache) keeps its object.
      for (const topic of TOPICS) if (listed.has(topic) && state.topics[topic].state !== 'ready') patch[topic] = topicState('loading');
      return setTopics({ ...state, indexed: true, generatedAt, theme, images }, patch);
    }
    case 'index-failed': {
      const patch = {};
      // Whatever is still loading fails; ready pins and known gaps stay.
      for (const topic of TOPICS) if (state.topics[topic].state === 'loading') patch[topic] = topicState('failed', { kind: event.kind });
      return setTopics({ ...state, indexed: true }, patch);
    }
    case 'topic':
      return setTopics(state, { [event.topic]: topicState('ready', { card: event.card }) });
    case 'topic-failed':
      return setTopics(state, { [event.topic]: topicState('failed', { kind: event.kind }) });
    case 'retry': {
      // A quiet retry: failed topics go back to loading; ready ones stay as they are.
      const patch = {};
      for (const topic of TOPICS) if (state.topics[topic].state === 'failed') patch[topic] = topicState('loading');
      return setTopics(state, patch);
    }
    default:
      return state;
  }
}
