import process from 'node:process';

process.on('message', (job) => {
  if (!job.describe) process.send({ ok: true, result: { bytes: new Uint8Array([1, 2, 3]) } });
});
