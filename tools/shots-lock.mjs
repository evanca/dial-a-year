// The shared browser lock (/tmp/dial-a-year-shots.lock): one headless Chrome
// at a time on this machine. Import it, or run it as a CLI; see
// tools/shots-lock/cli.mjs for the commands.
import { pathToFileURL } from 'node:url';
import { main } from './shots-lock/cli.mjs';

export { LOCK_PATH, MAX_AGE_MS, acquireLock, release, status, tryAcquire } from './shots-lock/lock.mjs';

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (error) => {
      process.stderr.write(`${error.message}\n`);
      process.exit(2);
    },
  );
}
