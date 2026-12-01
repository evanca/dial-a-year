import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { PATTERNS, assertNoKeys, envSecrets, scanForKeys } from '../../tools/key-scan.mjs';

const ROOT = join(import.meta.dirname, '../..');
// Fake keys, built at run time so this file holds no key-shaped text itself.
const FAKE_TMDB = 'fake' + 'tmdbkey'.repeat(3);
const FAKE_BLS = 'fake-bls-' + 'x9'.repeat(8);
const FAKE_JWT = ['eyJ' + 'hbGciOiJIUzI1NiJ9', 'eyJ' + 'zdWIiOiJmYWtlLXRva2VuIn0', 'c2lnbmF0dXJlLWZha2U'].join('.');
const FAKE_HEX = 'deadbeef'.repeat(4);
const FAKE_AWS = 'AKIA' + 'FAKE'.repeat(4);

function site(files) {
  const dir = mkdtempSync(join(tmpdir(), 'key-scan-'));
  for (const [name, body] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), body);
  }
  return dir;
}

function withSite(files, fn) {
  const dir = site(files);
  try {
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const envFile = (dir, text) => {
  const file = join(dir, '..', `${dir.split('/').pop()}.env.local`);
  writeFileSync(file, text);
  return file;
};

test('a clean build passes', () => {
  withSite({ 'index.html': '<p>1985</p>', 'data/1985/index.json': '{"year":1985}', 'media/a.jpg': 'jpg' }, (dir) => {
    assert.deepEqual(scanForKeys(dir, { secrets: [['TMDB_API_KEY', FAKE_TMDB]] }), []);
  });
});

test('a .env.local value anywhere in the build is found by file and key name', () => {
  const files = {
    'data/1985/movies.json': `{"url":"https://api.themoviedb.org/3/movie/1?api_key=${FAKE_TMDB}"}`,
    '_v/abc/src/x.js': `const k = "${FAKE_BLS}";`,
    'media/1985/poster.jpg': Buffer.concat([Buffer.from([0xff, 0xd8, 0]), Buffer.from(FAKE_BLS)]),
  };
  withSite(files, (dir) => {
    const found = scanForKeys(dir, { secrets: [['TMDB_API_KEY', FAKE_TMDB], ['BLS_API_KEY', FAKE_BLS]] });
    assert.deepEqual(found, [
      { file: '_v/abc/src/x.js', key: 'BLS_API_KEY' },
      { file: 'data/1985/movies.json', key: 'TMDB_API_KEY' },
      { file: 'media/1985/poster.jpg', key: 'BLS_API_KEY' },
    ]);
  });
});

test('known key shapes are found without .env.local', () => {
  withSite({ 'a.js': FAKE_JWT, 'b.json': `"${FAKE_HEX}"`, 'c.txt': FAKE_AWS }, (dir) => {
    assert.deepEqual(scanForKeys(dir), [
      { file: 'a.js', key: 'JWT' },
      { file: 'b.json', key: '32-hex key' },
      { file: 'c.txt', key: 'AWS access key' },
    ]);
  });
});

test('every pattern has a name and matches a key of its shape', () => {
  const samples = {
    'GitHub token': 'ghp_' + 'a1'.repeat(18),
    'Google API key': 'AIza' + 'b'.repeat(35),
    'OpenAI or Anthropic key': 'sk-ant-' + 'c'.repeat(40),
    'Slack token': 'xoxb-' + '1'.repeat(12),
    'Stripe live key': 'sk_' + 'live_' + 'd'.repeat(20),
    'private key': '-----BEGIN RSA ' + 'PRIVATE KEY-----',
    JWT: FAKE_JWT,
    '32-hex key': FAKE_HEX,
    'AWS access key': FAKE_AWS,
  };
  for (const [name, pattern] of PATTERNS) {
    assert.ok(samples[name], `a sample for ${name}`);
    assert.match(samples[name], pattern, name);
  }
});

test('hashes and ids of other lengths are not keys', () => {
  const sha1 = 'ab12cd34ef'.repeat(4);
  const sha256 = 'ab12cd34'.repeat(8);
  withSite({ 'a.json': `{"cover":"https://i.scdn.co/image/${sha1}","v":"${sha256}","h":"511b3a70d1fc"}` }, (dir) => {
    assert.deepEqual(scanForKeys(dir), []);
  });
});

test('media are not read as text, and short .env.local values are skipped', () => {
  withSite({ 'media/a.png': FAKE_JWT }, (dir) => assert.deepEqual(scanForKeys(dir), []));
  withSite({ 'x.html': 'a1' }, (dir) => {
    const file = envFile(dir, 'SHORT=a1\nBLS_API_KEY=\n');
    try {
      assert.deepEqual(envSecrets(file), []);
    } finally {
      rmSync(file);
    }
  });
});

test('a finding names the file and key, never the value', () => {
  withSite({ 'data/x.json': `${FAKE_TMDB} ${FAKE_JWT}` }, (dir) => {
    const file = envFile(dir, `TMDB_API_KEY=${FAKE_TMDB}\n`);
    try {
      assert.throws(() => assertNoKeys(dir, { envFile: file, log: () => {} }), (err) => {
        assert.match(err.message, /data\/x\.json: TMDB_API_KEY/);
        assert.match(err.message, /data\/x\.json: JWT/);
        for (const secret of [FAKE_TMDB, FAKE_JWT, 'eyJ']) assert.ok(!err.message.includes(secret), err.message);
        return true;
      });
    } finally {
      rmSync(file);
    }
  });
});

test('with no .env.local the scan says so and still checks patterns', () => {
  const logs = [];
  const missing = join(tmpdir(), 'no-such-dir-key-scan', '.env.local');
  withSite({ 'a.js': 'ok' }, (dir) => assertNoKeys(dir, { envFile: missing, log: (l) => logs.push(l) }));
  assert.match(logs[0], /checking key patterns only/);
  withSite({ 'a.js': FAKE_AWS }, (dir) => assert.throws(() => assertNoKeys(dir, { envFile: missing, log: () => {} }), /AWS/));
});

test('the command exits 1 and prints only file and key name', () => {
  withSite({ 'data/x.json': FAKE_BLS }, (dir) => {
    const file = envFile(dir, `BLS_API_KEY="${FAKE_BLS}"\n`);
    try {
      let result;
      try {
        execFileSync(process.execPath, [join(ROOT, 'tools/key-scan.mjs'), dir], {
          env: { ...process.env, DIAL_ENV_FILE: file },
          stdio: 'pipe',
        });
      } catch (err) {
        result = err;
      }
      assert.equal(result?.status, 1);
      const output = `${result.stdout}${result.stderr}`;
      assert.match(output, /data\/x\.json: BLS_API_KEY/);
      assert.ok(!output.includes(FAKE_BLS), output);
    } finally {
      rmSync(file);
    }
  });
});
