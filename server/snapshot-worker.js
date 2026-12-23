// Нусхаи база дар риштаи алоҳида: нусхабардорӣ ва фишурдан сайтро ҳеҷ гоҳ намебоздорад (базаи 100+ МБ ҳам).
import { parentPort } from 'node:worker_threads';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { pipeline } from 'node:stream/promises';

parentPort.on('message', async ({ dbFile, tmp }) => {
  try {
    fs.rmSync(tmp, { force: true });
    const db = new DatabaseSync(dbFile);
    try { db.exec('PRAGMA busy_timeout = 10000'); db.exec(`VACUUM INTO '${tmp.replace(/'/g, "''")}'`); } finally { db.close(); }
    const size = fs.statSync(tmp).size;
    const chunks = [];
    // Порча-порча мехонем (на якбора дар хотира); базаи калон — фишурдани тезтар
    await pipeline(fs.createReadStream(tmp, { highWaterMark: 1 << 20 }), zlib.createGzip({ level: size > 30e6 ? 3 : 6 }), async src => { for await (const c of src) chunks.push(c); });
    const data = Buffer.concat(chunks);
    const out = new Uint8Array(data.length); out.set(data);
    parentPort.postMessage({ data: out, size }, [out.buffer]);
  } catch (e) { parentPort.postMessage({ error: e.message }); }
  finally { fs.rmSync(tmp, { force: true }); }
});
