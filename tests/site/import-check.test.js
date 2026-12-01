import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { checkBoundaries } from '../../tools/import-check.mjs';

function mkfixture(files) {
  const dir = mkdtempSync(join(tmpdir(), 'import-check-'));
  for (const [rel, body] of Object.entries(files)) {
    const abs = join(dir, rel);
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, body);
  }
  return dir;
}

test('a static import from src/scene/ fails the boundary check', () => {
  const dir = mkfixture({
    'board/board.js': "import { x } from '../scene/main.js';\n",
  });
  try {
    const { failed, errors } = checkBoundaries(dir);
    assert.ok(failed, 'expected failed=true');
    assert.ok(errors.some((e) => e.includes('/src/scene/')), `no scene mention in: ${errors.join('; ')}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a dynamic import from src/scene/ fails the boundary check', () => {
  const dir = mkfixture({
    'board/board.js': "const m = import('../scene/main.js');\n",
  });
  try {
    const { failed, errors } = checkBoundaries(dir);
    assert.ok(failed, 'expected failed=true');
    assert.ok(errors.some((e) => e.includes('/src/scene/')), `no scene mention in: ${errors.join('; ')}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a file with no scene imports passes the boundary check', () => {
  const dir = mkfixture({
    'board/board.js': "import { y } from '../ui/dom.js';\n",
  });
  try {
    const { failed } = checkBoundaries(dir);
    assert.ok(!failed, 'expected failed=false');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
