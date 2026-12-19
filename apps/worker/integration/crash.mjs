import { createWorker, mirror } from '../dist/worker.js';
import { localUrls } from '@parkos/db';
const org = process.argv[2];
if (!org) throw Error('Falta organización');
const worker = createWorker(
  localUrls().worker,
  [
    mirror,
    {
      name: 'pause',
      async run() {
        process.send('committed');
        await new Promise(() => {});
      },
    },
  ],
  [org],
);
try {
  await worker.one();
} finally {
  await worker.close();
}
