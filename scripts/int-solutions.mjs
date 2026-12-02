// Ҳалли намунавӣ: «long long» → «int», агар бо int ҳамаи мисолҳо ва тестҳо гузаранд.
// Натиҷа: server/seed/course.json нав мешавад; рӯйхати масъалаҳое, ки long long лозим аст, чоп мешавад.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { judgeAll, judgeStatus } from '../server/judge.js';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const file = path.join(root, 'server/seed/course.json');
const course = JSON.parse(fs.readFileSync(file, 'utf8'));
if (!judgeStatus().ok) { console.error('Санҷанда нест'); process.exit(2); }
const toInt = s => s.replace(/\blong long\b/g, 'int').replace(/\bLLONG_MAX\b/g, 'INT_MAX').replace(/\bLLONG_MIN\b/g, 'INT_MIN').replace(/(\d)LL\b/g, '$1');
const todo = course.problems.filter(p => /long long/.test(p.solution) && !/long long/.test(p.statement + (p.input || '') + (p.output || '')));
let ok = 0, keep = [], i = 0;
async function one(p) {
  const code = toInt(p.solution);
  const tests = [...(p.examples || []).map(e => ({ input: e.input, output: e.output, tags: [], hidden: false })), ...(p.tests || [])];
  const r = await judgeAll(code, tests);
  if (r.verdict === 'AC') { p.solution = code; ok++; } else keep.push(`${p.slug} ${p.title} (${r.verdict} ${r.passed}/${r.total})`);
  if (++i % 50 === 0) console.log(i, '/', todo.length, 'int:', ok, 'long long:', keep.length);
}
let k = 0; await Promise.all(Array.from({ length: 3 }, async () => { while (k < todo.length) await one(todo[k++]); }));
fs.writeFileSync(file, JSON.stringify(course, null, 1) + "\n");
console.log(`Тайёр: ${ok} ба int гузашт; ${keep.length} long long мемонад:`); console.log(keep.join('\n'));
