// A board over the real year-data layer (fake network, frames by hand) and
// the fake DOM. The panel is a stand-in that records opens and closes the
// way the real one does: focus back to the opener, then onClose(landed).
import { readManifest } from '../../src/artifacts/media.js';
import { mountBoard } from '../../src/board/board.js';
import { createExperience } from '../../src/experience/controller.js';
import { createYearFetcher } from '../../src/year-data/fetch-year.js';
import { createInlineTransport } from '../../src/year-data/transport.js';
import { createYearData } from '../../src/year-data/year-data.js';
import { BASE, dataFetch, manualFrames, settle } from '../year-data/fake-net.js';
import { readFileSync } from 'node:fs';
import { installDom } from './fake-dom.js';

export function manifest(year) {
  try {
    return readManifest(JSON.parse(readFileSync(new URL(`../../media/${year}/manifest.json`, import.meta.url))), year);
  } catch {
    return {};
  }
}

export function fakePanel() {
  const opened = [];
  let current = null;
  return {
    opened,
    open(options) {
      opened.push(options);
      current = options;
    },
    // Closes like the real panel: focus to the opener, then onClose.
    close(landed = Promise.resolve()) {
      if (!current) return;
      const { opener, onClose } = current;
      current = null;
      opener.focus();
      onClose?.(landed);
    },
    get isOpen() {
      return Boolean(current);
    },
  };
}

export async function setupBoard({ year = 1985, override, reduced = false, machine = true, onShare, onExit, sound, birthday = null, birthDate = null, retry = { attempts: 1 } } = {}) {
  const { doc, win } = installDom();
  const net = dataFetch(override);
  const frames = manualFrames();
  const data = createYearData({
    transport: createInlineTransport({ fetchYear: createYearFetcher({ fetch: net.fetch, base: BASE, retry, random: () => 0.5 }) }),
    schedule: frames.schedule,
    idle: () => () => {},
    log: () => {},
    fallbackLoader: () => Promise.reject(new Error('fallback used')),
  });
  const experience = createExperience({ yearParam: String(year) });
  const events = [];
  const send = (event) => {
    events.push(event.type);
    return machine ? experience.send(event) : true;
  };
  experience.send({ type: 'ENTER_YEAR' });
  experience.send({ type: 'SKIP' });
  const panel = fakePanel();
  const preference = { reduced, subscribe: () => () => {} };
  let clock = 0;
  data.select(year);
  const board = mountBoard({
    year, data, media: async () => manifest(year), panel, send, preference, sound, onShare, onExit, birthday, birthDate,
    parent: doc.body, win, now: () => clock,
  });
  async function drain() {
    for (let i = 0; i < 40; i++) {
      await settle();
      if (!frames.waiting) break;
      frames.frame();
    }
    await settle();
  }
  const pin = (topic) => board.pins.find((p) => p.topic === topic);
  return { doc, win, net, data, experience, events, panel, board, drain, pin, tick: (ms) => (clock += ms) };
}
