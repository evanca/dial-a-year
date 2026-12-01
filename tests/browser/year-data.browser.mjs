// The client data layer checks in a real browser,
// opt-in and slow: npm run test:browser -- --data-checks.
// Each check is its own suite (--only heap) and prints its measurements as
// test diagnostics.
import slow3g from './data/slow-3g.mjs';
import blocked from './data/blocked.mjs';
import redial from './data/redial.mjs';
import longTasks from './data/long-tasks.mjs';
import heap from './data/heap.mjs';
import tunnelHold from './data/tunnel-hold.mjs';
import growth from './data/growth.mjs';

export default [slow3g, blocked, redial, longTasks, heap, tunnelHold, growth];
