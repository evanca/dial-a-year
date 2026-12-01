// What the accessibility suites find, kept for the
// whole run and written to screenshots/a11y/report.json (git-ignored) with
// the evidence screenshots beside it. A11Y_OUT picks another folder.
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

export const OUT = resolve(process.env.A11Y_OUT ?? new URL('../../../screenshots/a11y', import.meta.url).pathname);

function load(file) {
  try {
    return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  } catch {
    return {};
  }
}

// One report per suite run; suites run one at a time, so each merges its
// own section into the file and a single suite can be rerun alone.
export function createReport(section) {
  mkdirSync(OUT, { recursive: true });
  const file = join(OUT, 'report.json');
  const data = { scenes: {}, flashes: {} };
  const save = () => {
    const all = load(file);
    all[section] = data;
    writeFileSync(file, `${JSON.stringify(all, null, 2)}\n`);
  };
  return {
    data,
    // Merges `entry` into the scene's record.
    scene(name, entry) {
      data.scenes[name] = { ...(data.scenes[name] ?? {}), ...entry };
      save();
    },
    flash(name, entry) {
      data.flashes[name] = entry;
      save();
    },
    shot: (name) => join(OUT, name),
  };
}
