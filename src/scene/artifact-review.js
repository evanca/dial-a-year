import { createMediaIndex, imagesFrom } from '../artifacts/media.js';
import { mountArtifactPanel } from '../artifacts/panel.js';
import { createCueSound } from '../audio/cue-sound.js';
import { createYearData } from '../year-data/year-data.js';

// Opens the artifact panel for review until the corkboard exists:
// ?artifact=1985/movies. The year loads through the data layer (worker,
// topic by topic), and the panel takes its topic from there.
// ?artifactDelay=ms holds the load back so the loading state can be seen.
// The panel is on window.__artifactPanel and the data layer on
// window.__yearData for screenshot steps.
export function setupArtifactReview({ params, settings, preference }) {
  const [year, topic] = (params.get('artifact') || '1985/movies').split('/');
  const delay = Number(params.get('artifactDelay')) || 0;
  const data = createYearData();
  const wait = () => new Promise((resolve) => setTimeout(resolve, delay));
  const loader = delay ? (y, t, options) => wait().then(() => data.loader(y, t, options)) : data.loader;
  const media = createMediaIndex({ imagesFor: imagesFrom(data) });
  const sound = createCueSound({ settings, root: '../../public/assets/audio/' });
  const panel = mountArtifactPanel({ store: settings, loader, media, preference, sound });
  window.__artifactPanel = panel;
  window.__yearData = data;
  data.select(Number(year));
  panel.open({ year: Number(year), topic });
}
