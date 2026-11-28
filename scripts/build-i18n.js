// Тарҷумаи масъалаҳои курс: content/i18n/*.tsv (id → русӣ, англисӣ) → server/seed/i18n.json ({ матни тоҷикӣ: [русӣ, англисӣ] }).
// id-ҳо бо ҳамон тартиб сохта мешаванд: масъалаҳои course.json, майдонҳои title, statement, input, output, constraints, examples[].explain.
import fs from 'node:fs';
import path from 'node:path';
const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const course = JSON.parse(fs.readFileSync(path.join(root, 'server/seed/course.json'), 'utf8'));
const seen = new Map();
const add = s => { if (s && /[Ѐ-ӿ]/.test(s) && !seen.has(s)) seen.set(s, seen.size); };
for (const p of course.problems) { add(p.title); add(p.statement); add(p.input); add(p.output); add(p.constraints); for (const e of p.examples || []) add(e.explain); }
const src = [...seen.keys()];
const tr = new Map();
const dir = path.join(root, 'content/i18n');
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.tsv')).sort()) {
  for (const line of fs.readFileSync(path.join(dir, f), 'utf8').split('\n')) {
    if (!line.trim()) continue;
    const [id, ru, en] = line.split('\t');
    if (ru === undefined || en === undefined) throw new Error(`${f}: сатри нопурра: ${line.slice(0, 80)}`);
    tr.set(Number(id), [ru.replace(/\\n/g, '\n'), en.replace(/\\n/g, '\n')]);
  }
}
const missing = src.map((s, i) => i).filter(i => !tr.has(i));
const out = Object.fromEntries(src.map((s, i) => [s, tr.get(i)]).filter(([, v]) => v));
fs.writeFileSync(path.join(root, 'server/seed/i18n.json'), JSON.stringify(out));
console.log(`Тарҷума: ${Object.keys(out).length} аз ${src.length} ибора${missing.length ? `; намерасад: ${missing.slice(0, 20).join(', ')}` : ''}.`);
if (missing.length) process.exit(1);
