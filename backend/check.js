// Checks every file under data/ against the schemas and against its year's
// index.json. Returns plain messages that name the file (and the artifact id
// when one is at fault); an empty list means the data is good.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { validate } from './validate.js';
import { TOPICS, contentVersionOf, indexSchema, isPlayableYear, topicSchema } from './schemas.js';

// A year file the browser downloads: anything bigger is a build mistake.
export const MAX_FILE_BYTES = 256 * 1024;

function read(file, rel, problems) {
  if (statSync(file).size > MAX_FILE_BYTES) {
    problems.push(`${rel}: larger than ${MAX_FILE_BYTES} bytes`);
    return null;
  }
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (err) {
    problems.push(`${rel}: not valid JSON: ${err.message}`);
    return null;
  }
}

// Schema errors inside /artifacts/<n> name the artifact by id.
function describe(rel, doc, { path, message }) {
  const match = /^\/artifacts\/(\d+)(.*)$/.exec(path);
  if (!match) return `${rel}: ${path} ${message}`;
  const id = doc.artifacts[match[1]]?.id;
  const who = typeof id === 'string' ? `artifact ${id}` : `artifact #${match[1]}`;
  return `${rel}: ${who}: ${match[2] ? `${match[2]} ` : ''}${message}`;
}

function checkTopic(dir, entry, year, rel, problems) {
  const doc = read(join(dir, entry.file), rel, problems);
  if (!doc) return;
  const errors = validate(topicSchema, doc);
  errors.forEach((e) => problems.push(describe(rel, doc, e)));
  if (errors.length) return;

  if (doc.year !== year || doc.topic !== entry.topic) problems.push(`${rel}: year or topic does not match its path`);
  if (doc.contentVersion !== contentVersionOf(doc.artifacts)) problems.push(`${rel}: contentVersion does not match its artifacts`);
  if (doc.contentVersion !== entry.contentVersion || doc.generatedAt !== entry.generatedAt || doc.artifacts.length !== entry.count) {
    problems.push(`${rel}: does not match its entry in index.json`);
  }
  const ref = doc.reference;
  if (ref && doc.topic !== 'prices') problems.push(`${rel}: only prices carries a reference`);
  if (ref && ref.through !== `${ref.year}-${String(ref.months).padStart(2, '0')}`) {
    problems.push(`${rel}: reference through ${ref.through} is not month ${ref.months} of ${ref.year}`);
  }
  const ids = new Set();
  for (const a of doc.artifacts) {
    if (a.category !== doc.topic) problems.push(`${rel}: artifact ${a.id}: category is ${a.category}, not ${doc.topic}`);
    if (ids.has(a.id)) problems.push(`${rel}: artifact ${a.id}: id is used twice`);
    ids.add(a.id);
  }
  return doc;
}

// Headlines (hl-<year>-<hash>) and events (wp-<year>-<hash>) come from the
// same Wikipedia lines; one line on both pins is a repeat.
function checkRepeats(docs, name, problems) {
  const lineOf = (id) => /^(?:hl|wp)-\d{4}-([0-9a-f]{10})$/.exec(id)?.[1];
  const events = new Set((docs.events?.artifacts ?? []).map((a) => lineOf(a.id)).filter(Boolean));
  for (const a of docs.news?.artifacts ?? []) {
    if (events.has(lineOf(a.id))) problems.push(`data/${name}/news.json: artifact ${a.id}: repeats an events line`);
  }
}

function checkYear(root, name, problems) {
  const dir = join(root, name);
  const year = Number(name);
  if (!/^\d{4}$/.test(name) || !isPlayableYear(year)) return problems.push(`data/${name}: not a playable year`);
  if (!existsSync(join(dir, 'index.json'))) return problems.push(`data/${name}/index.json: missing`);

  const index = read(join(dir, 'index.json'), `data/${name}/index.json`, problems);
  if (!index) return;
  const errors = validate(indexSchema, index);
  errors.forEach((e) => problems.push(`data/${name}/index.json: ${e.path} ${e.message}`));
  if (errors.length) return;
  if (index.year !== year) problems.push(`data/${name}/index.json: year is ${index.year}`);

  const listed = [...index.topics.map((t) => t.topic), ...index.unavailable.map((u) => u.topic)];
  for (const topic of TOPICS) {
    const n = listed.filter((t) => t === topic).length;
    if (n !== 1) problems.push(`data/${name}/index.json: ${topic} is listed ${n} times, not once`);
  }
  const docs = {};
  for (const entry of index.topics) {
    const rel = `data/${name}/${entry.file}`;
    if (entry.file !== `${entry.topic}.json`) problems.push(`data/${name}/index.json: ${entry.topic} points at ${entry.file}`);
    else if (!existsSync(join(dir, entry.file))) problems.push(`${rel}: listed in index.json but missing`);
    else docs[entry.topic] = checkTopic(dir, entry, year, rel, problems);
  }
  checkRepeats(docs, name, problems);
  const files = new Set(['index.json', ...index.topics.map((t) => t.file)]);
  for (const file of readdirSync(dir)) {
    if (!files.has(file) && file !== '.DS_Store') problems.push(`data/${name}/${file}: not listed in index.json`);
  }
}

export function checkData(root) {
  const problems = [];
  if (!existsSync(root)) return [`data: ${root} does not exist`];
  for (const name of readdirSync(root).sort()) {
    if (name === '.DS_Store') continue;
    if (!statSync(join(root, name)).isDirectory()) problems.push(`data/${name}: only year folders belong here`);
    else checkYear(root, name, problems);
  }
  return problems;
}
