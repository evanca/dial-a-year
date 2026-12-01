// Checks every file in data/ against the schemas; npm run check:data runs it.
// Usage: node tools/check-data.mjs [dataDir]
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkData } from '../backend/check.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const problems = checkData(resolve(root, process.argv[2] ?? 'data'));
problems.forEach((p) => console.error(p));
console.log(problems.length ? `data: ${problems.length} problem(s)` : 'data: all files valid');
process.exit(problems.length ? 1 : 0);
