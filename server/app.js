// ILMSPACE CodeLab — сервер (node:http, бе фреймворк)
import http from 'node:http';
import crypto from 'node:crypto';
import { AsyncLocalStorage } from 'node:async_hooks';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { promisify } from 'node:util';
import { openDb, q } from './db.js';
import { judgeAll, runOnce, judgeStatus, normalizeOutput, queueDepth } from './judge.js';
import { persistStatus } from './persist.js';
import { buildXlsx, pctStyle } from './xlsx.js';
import { telegramOn, botUsername, sendTelegram, startTelegramPolling, setDbToken, tokenFromEnv } from './telegram.js';
import { explainCompile, explainRuntime } from './explain.js';
import { seedDemo, createGroup, applyTemplate, problemData, ensureTeacher, migrateCourse, migrateIntSolutions, coursePlan, fillLesson, COURSE } from './seed.js';
import { TOPICS, DEFAULT_STARTER } from './seed/problems.js';
import { HttpError, bad, forbidden, notFound, J, token, hashPasswordAsync, checkPasswordAsync, inviteCode, dushanbeDate, localToUtcIso } from './util.js';

// Тарҷумаи масъалаҳои курс (русӣ, англисӣ). Забонро браузер дар сарлавҳаи X-Lang мефиристад.
// Калид — матни тоҷикии аслӣ; агар устод масъаларо таҳрир кунад, матни нав тоҷикӣ мемонад.
const I18N = (() => { try { return JSON.parse(fs.readFileSync(new URL('./seed/i18n.json', import.meta.url), 'utf8')); } catch { return {}; } })();
const langStore = new AsyncLocalStorage();
const tx = s => { const l = langStore.getStore(); if (!s || !l || l === 'tg') return s; const v = I18N[s]; return v ? v[l === 'ru' ? 0 : 1] || s : s; };
const L = (tg, ru, en) => { const l = langStore.getStore(); return l === 'ru' ? ru : l === 'en' ? en : tg; };
const txProblem = d => d && { ...d, title: tx(d.title), statement: tx(d.statement), input: tx(d.input), output: tx(d.output), constraints: tx(d.constraints),
  examples: (d.examples || []).map(e => e.explain ? { ...e, explain: tx(e.explain) } : e), ...(d.hints ? { hints: d.hints.map(tx) } : {}) };

const STARTED_AT = new Date().toISOString();
// Пароли намоишӣ дар README-и оммавӣ навишта шудааст — дар сайти воқеӣ бояд иваз шавад
const PUBLIC_DEMO_PASSWORDS = new Set(['ilmspace']);
const DEMO_LOGINS = ['ustod', 'shogird', 'begona'];
// Огоҳӣ дар бораи пароли намоишӣ танҳо дар сайти воқеӣ (Render) ё бо WARN_DEMO_PASSWORD=1
const DEMO_WARN = !!(process.env.RENDER || process.env.WARN_DEMO_PASSWORD);
const pubUser = u => u && { id: u.id, login: u.login, name: u.name, role: u.role, weak_pw: DEMO_WARN && u.weak_pw ? 1 : 0 };
export function createApp({ dbFile, staticDir, seed = true } = {}) {
  const db = openDb(dbFile);
  const Q = q(db);
  if (seed) seedDemo(Q);
  if (migrateCourse(Q)) console.log(`Курси нав (${COURSE.problems.length} масъала) ба база илова шуд.`);
  { const n = migrateIntSolutions(Q); if (n) console.log(`Ҳалли намунавӣ: ${n} масъала ба int гузашт.`); }
  const t = ensureTeacher(Q);
  if (t) console.log(`Ҳисоби устод омода аст: ${t.login}${t.fromDemo ? ' (гурӯҳҳо ва дарси омода ба он гузаштанд)' : ''}${t.reset ? ' — пароли TEACHER_PASSWORD гузошта шуд' : ' — парол бетағйир (TEACHER_PASSWORD иваз нашудааст)'}`);
  // Як бора: пароли муваққати устоди асосӣ (устод логин/паролро фаромӯш кард). Пас аз воридшавӣ паролро дар Профил иваз кунед.
  // Як бора: ҳисоби устоди дуюм «ustod2» (устоди асосӣ хоҳиш кард). Паролро дар Профил иваз кунед.
  if (!Q.get("SELECT 1 FROM meta WHERE key='teacher2_v1'") && (process.env.RENDER || process.env.RESCUE_TEST) && !Q.get("SELECT 1 FROM users WHERE login='ustod2'")) {
    const main = Q.get("SELECT u.id FROM users u WHERE u.role='teacher' ORDER BY (SELECT COUNT(*) FROM groups g WHERE g.teacher_id=u.id) DESC, u.id LIMIT 1");
    if (main) Q.tx(() => {
      const tid = Number(Q.run("INSERT INTO users (login, name, pass_hash, role) VALUES ('ustod2', 'Устоди дуюм', ?, 'teacher')", 'd0abc4408ee71f4c7e994b512395a939:e5f6fc9df3d57a0e5ec95c5398b82aa6d4b6c224091ca121d547d5546c855934').lastInsertRowid);
      Q.run('INSERT INTO teacher_links (teacher_id, created_by) VALUES (?,?)', tid, main.id);
      Q.run("INSERT INTO meta (key, value) VALUES ('teacher2_v1', '1')");
    });
  }
  let rescue = null;
  if (!Q.get("SELECT 1 FROM meta WHERE key='teacher_rescue_v1'")) {
    const envLogin = String(process.env.TEACHER_LOGIN || '').trim().toLowerCase();
    const main = (envLogin && Q.get("SELECT id, login FROM users WHERE login=? AND role='teacher'", envLogin))
      || Q.get("SELECT u.id, u.login FROM users u WHERE u.role='teacher' ORDER BY (SELECT COUNT(*) FROM groups g WHERE g.teacher_id=u.id) DESC, u.id LIMIT 1");
    if (main && (process.env.RENDER || process.env.RESCUE_TEST)) {
      Q.run('UPDATE users SET pass_hash=? WHERE id=?', '4e1a1afdca4ce05bdb4c98050ae95e96:5a80314d932540fb5c793ef7c3828fe6225cc2ab2f76f6ef9aa6bf6eaecc75f0', main.id);
      Q.run("INSERT INTO meta (key, value) VALUES ('teacher_rescue_v1', ?)", main.login);
      console.log('Пароли муваққати устод гузошта шуд.');
    }
  }
  { const r = Q.get("SELECT value FROM meta WHERE key='teacher_rescue_v1'")?.value; if (r) rescue = crypto.createHash('sha256').update(r).digest('hex').slice(0, 12); }
  // Ҳисобҳое, ки ҳанӯз пароли намоишии оммавӣ доранд (устодҳо ва ҳисобҳои намоишӣ)
  // (дар пасманзар — сайт интизори ин намешавад)
  (async () => {
    for (const u of Q.all(`SELECT id, pass_hash, weak_pw FROM users WHERE role='teacher' OR login IN (${DEMO_LOGINS.map(() => '?').join(',')})`, ...DEMO_LOGINS)) {
      let weak = 0;
      for (const pw of PUBLIC_DEMO_PASSWORDS) if (await checkPasswordAsync(pw, u.pass_hash)) weak = 1;
      if (weak !== u.weak_pw) Q.run('UPDATE users SET weak_pw=? WHERE id=? AND pass_hash=?', weak, u.id, u.pass_hash);
    }
  })().catch(e => console.error('weak_pw', e.message));
  // Воридшавӣ 60 рӯз эътибор дорад (мисли cookie) — сабтҳои кӯҳна тоза мешаванд, то база бе сабаб калон нашавад
  Q.run("DELETE FROM sessions WHERE created_at < strftime('%Y-%m-%dT%H:%M:%fZ','now','-61 days')");

  // Версияи барнома: хэши app.js ва styles.css. Браузер нусхаи кӯҳнаро нигоҳ намедорад ва пас аз навсозӣ худаш аз нав бор мешавад.
  let build = { at: 0, key: '', id: 'dev' };
  function buildId() {
    if (Date.now() - build.at < 2000) return build.id;
    try {
      const fa = path.join(staticDir, 'app.js'), fc = path.join(staticDir, 'styles.css');
      const a = fs.statSync(fa), c = fs.statSync(fc);
      const key = `${a.mtimeMs}:${a.size}:${c.mtimeMs}:${c.size}`;
      if (key !== build.key) build = { ...build, key, id: crypto.createHash('sha1').update(fs.readFileSync(fa)).update(fs.readFileSync(fc)).digest('hex').slice(0, 12) };
    } catch {}
    build.at = Date.now();
    return build.id;
  }

  // ───────── Realtime (SSE) ─────────
  const streams = new Map(); // userId -> Set(res)
  function publish(userIds, ev) {
    const data = `data: ${JSON.stringify(ev)}\n\n`;
    for (const u of new Set(userIds)) for (const res of streams.get(u) || []) {
      if (res.writableLength > 262144) res.destroy();   // дастгоҳи «хобида» — хотираи серверро пур намекунад, баъд худаш аз нав пайваст мешавад
      else res.write(data);
    }
  }
  const groupAudience = gid => {
    const g = Q.get('SELECT teacher_id FROM groups WHERE id=?', gid);
    if (!g) return [];
    return [g.teacher_id, ...Q.all("SELECT user_id FROM group_members WHERE group_id=? AND status='active'", gid).map(r => r.user_id)];
  };
  const teachersOf = uid => Q.all("SELECT DISTINCT g.teacher_id t, g.id gid FROM groups g JOIN group_members m ON m.group_id=g.id WHERE m.user_id=?", uid);
  setInterval(() => { for (const set of streams.values()) for (const r of set) r.write(': ping\n\n'); }, 25000).unref();

  // ───────── Ёрирасонҳо ─────────
  const userBy = sid => sid && Q.get('SELECT u.id, u.login, u.name, u.role, u.weak_pw FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=?', sid);
  const ownsGroup = (u, gid) => u.role === 'teacher' && !!Q.get('SELECT 1 FROM groups WHERE id=? AND teacher_id=?', gid, u.id);
  const isMember = (uid, gid) => !!Q.get("SELECT 1 FROM group_members WHERE group_id=? AND user_id=? AND status='active'", gid, uid);
  function lessonFor(u, id) {
    const l = Q.get('SELECT * FROM lessons WHERE id=?', id);
    if (!l) throw notFound('Дарс ёфт нашуд.');
    if (u.role === 'teacher' ? !ownsGroup(u, l.group_id) : !isMember(u.id, l.group_id)) throw forbidden('Шумо ба ин дарс дастрасӣ надоред.');
    return l;
  }
  function teacherSeesUser(t, uid) {
    return t.role === 'teacher' && !!Q.get('SELECT 1 FROM groups g JOIN group_members m ON m.group_id=g.id WHERE g.teacher_id=? AND m.user_id=?', t.id, uid);
  }
  // Натиҷаи санҷиш дар база кӯтоҳ нигоҳ дошта мешавад: барои тестҳои гузашта танҳо ҳолат, барои
  // тестҳои нагузашта баромади барнома (то 4 КБ). Вуруд ва ҷавоби интизорӣ аз худи масъала гирифта мешаванд.
  const cut = (s, n) => (typeof s === 'string' && s.length > n ? s.slice(0, n) + '\n…' : s);
  function slimDetails(d) {
    let shown = 0;
    const tests = (d.tests || []).map(t => {
      const base = { i: t.i, hidden: !!t.hidden, tags: t.tags || [], status: t.status, ms: t.ms ?? null };
      if (t.status === 'AC') return base;
      const diff = t.diff ? { ...t.diff, expected: cut(t.diff.expected, 300), actual: cut(t.diff.actual, 300) } : null;
      if (t.hidden) return { ...base, explain: t.explain, diff };   // баромади тести пинҳонӣ ба касе нишон дода намешавад
      const n = shown++ ? 1500 : 4000;
      return { ...base, explain: t.explain, actual: cut(t.actual ?? '', n), stderr: cut(t.stderr || '', 1500), diff };
    });
    return { ...d, tests, compile: cut(d.compile, 8000) };
  }
  {
    const old = Q.all(`SELECT submission_id id FROM gradings WHERE instr(details, '"input":') > 0`);
    if (old.length) {
      let before = 0, after = 0;
      Q.tx(() => { for (const { id } of old) {
        const row = Q.get('SELECT details FROM gradings WHERE submission_id=?', id); const d = J(row.details); if (!d) continue;
        const s = JSON.stringify(slimDetails(d)); before += row.details.length; after += s.length;
        Q.run('UPDATE gradings SET details=? WHERE submission_id=?', s, id);
      } });
      console.log(`Натиҷаҳои санҷиш кӯтоҳ шуданд: ${old.length} кӯшиш, ${Math.round(before / 1024)} КБ → ${Math.round(after / 1024)} КБ.`);
    }
  }
  // Версияҳои нашршудаи масъала тағйир намеёбанд — маълумоти таҳлилшударо дар хотира нигоҳ медорем
  // (рӯйхати 700+ масъала ва ҷадвалҳо ҳар дафъа JSON-и калонро аз нав намехонанд). Натиҷаро тағйир надиҳед.
  // Рӯйхати масъалаҳо ва масъалаҳои ҳар рӯз қариб тағйир намеёбанд, вале дар ҳар саҳифа лозиманд — дар хотира мемонанд.
  // Ҳар навиштан ба ин ҷадвалҳо (аз куҷое набошад) нусхаи хотираро фавран бекор мекунад.
  let probCache = null; const stepIds = new Map();
  {
    const { run, tx: tx0 } = Q;
    const forget = () => { probCache = null; stepIds.clear(); };
    Q.run = (sql, ...p) => { if (/\b(problems|problem_versions)\b/.test(sql)) probCache = null; if (/\blesson_steps\b|DELETE FROM (lessons|groups|users)\b/.test(sql)) stepIds.clear(); return run(sql, ...p); };
    Q.tx = fn => { try { return tx0(fn); } catch (e) { forget(); throw e; } };
  }
  function problemsAll() {
    if (probCache) return probCache;
    const list = Q.all('SELECT * FROM problems ORDER BY position, id').map(p => ({ ...p, tags: J(p.practice_tags) || [] }));
    return (probCache = { list, live: list.filter(p => p.current_version > 0), byId: new Map(list.map(p => [p.id, p])) });
  }
  const problemRow = pid => problemsAll().byId.get(Number(pid));
  const PV = new Map();   // версияи нашршуда тағйир намеёбад
  const VC = new Map();
  function pvData(pid, v) {
    const k = pid + ':' + v;
    if (VC.has(k)) return VC.get(k);
    const row = Q.get('SELECT data FROM problem_versions WHERE problem_id=? AND version=?', pid, v);
    const d = row ? J(row.data) : null;
    if (row) VC.set(k, d);
    return d;
  }
  function versionData(pid, v) {
    const p = problemRow(pid);
    if (!p) throw notFound('Масъала ёфт нашуд.');
    const ver = v || p.current_version, k = p.id + ':' + ver;
    let row = PV.get(k);
    if (!row) { row = Q.get('SELECT version, published_at FROM problem_versions WHERE problem_id=? AND version=?', p.id, ver); if (row) PV.set(k, row); }
    return { p, row, data: row ? pvData(pid, ver) : null };
  }
  function publicProblem(pid, v) {
    const { p, row, data } = versionData(pid, v);
    if (!row) throw notFound('Масъала ҳанӯз нашр нашудааст.');
    const { solution, tests, ...rest } = data;
    return { id: p.id, slug: p.slug, topic: p.topic, version: row.version, currentVersion: p.current_version, published_at: row.published_at, ...txProblem(rest),
      testCount: tests.length, hiddenCount: tests.filter(t => t.hidden).length };
  }
  // Масъалаҳои ҳалшудаи шогирд — дар хотира; пас аз ҳар санҷиши ӯ аз нав ҳисоб мешавад (ниг. grade)
  const solvedCache = new Map();
  const solvedSet = uid => {
    let s = solvedCache.get(uid);
    if (!s) {
      s = new Set(Q.all("SELECT DISTINCT s.problem_id pid FROM submissions s JOIN gradings g ON g.submission_id=s.id WHERE s.user_id=? AND g.verdict='AC'", uid).map(r => r.pid));
      if (solvedCache.size >= 20000) solvedCache.delete(solvedCache.keys().next().value);
      solvedCache.set(uid, s);
    }
    return s;
  };

  function gradingView(g, forTeacher, pd) {
    if (!g) return null;
    const d = J(g.details) || {};
    // Вуруд ва баромади интизории тест дар база такрор нигоҳ дошта намешавад — аз версияи масъала гирифта мешавад
    const tests = (d.tests || []).map(t => (t.hidden && !forTeacher)
      ? { i: t.i, hidden: true, tags: t.tags, status: t.status, ms: t.ms, explain: t.explain }
      : (t.status === 'AC' || t.input !== undefined) ? t
      : { ...t, input: cut(pd?.tests?.[t.i - 1]?.input ?? '', 4000), expected: cut(pd?.tests?.[t.i - 1]?.output ?? '', 4000) });
    return { verdict: g.verdict, passed: g.passed, total: g.total, failedTags: J(g.failed_tags) || [], finished_at: g.finished_at,
      compile: d.compile, compileExplain: d.compileExplain, detail: d.detail, notConfigured: d.notConfigured, steps: d.steps, tests };
  }
  function submissionView(s, viewer) {
    const forTeacher = viewer.role === 'teacher';
    const g = Q.get('SELECT * FROM gradings WHERE submission_id=?', s.id);
    const pd = pvData(s.problem_id, s.problem_version) || {};
    const cur = problemRow(s.problem_id);
    const comments = Q.all('SELECT c.id, c.line, c.text, c.created_at, u.name author FROM comments c JOIN users u ON u.id=c.author_id WHERE submission_id=? ORDER BY c.id', s.id);
    const user = Q.get('SELECT id, name, login FROM users WHERE id=?', s.user_id);
    return { id: s.id, number: s.number, problem_id: s.problem_id, problem_title: tx(pd.title), problem_version: s.problem_version,
      version_is_old: cur && cur.current_version !== s.problem_version, lesson_id: s.lesson_id, assignment_id: s.assignment_id,
      code: s.code, status: s.status, queue: s.status === 'queued' ? pending.indexOf(s.id) + 1 || undefined : undefined, created_at: s.created_at, grading: gradingView(g, forTeacher, pd), comments, user: forTeacher || viewer.id === s.user_id ? user : undefined };
  }
  function canSeeSub(u, s) { return s.user_id === u.id || teacherSeesUser(u, s.user_id); }

  // ───────── Навбати санҷиш ─────────
  const pending = []; let pumping = 0;
  function enqueue(id) { pending.push(id); pump(); }
  function pump() {
    while (pumping < 4 && pending.length) { pumping++; const id = pending.shift(); grade(id).catch(e => console.error('grade', e)).finally(() => { pumping--; pump(); }); }
  }
  // Танҳо фосилаи аввал/охири сатрҳо ва сатрҳои холӣ ба назар гирифта намешаванд (маънои барнома иваз намешавад)
  const verdicts = new Map();
  const sameCode = code => crypto.createHash('sha256').update(/R"|\\\r?\n/.test(code) ? code : code.split('\n').map(l => l.trim()).filter(Boolean).join('\n')).digest('hex');
  async function grade(id) {
    const s = Q.get('SELECT * FROM submissions WHERE id=?', id);
    if (!s || s.status === 'done') return;
    Q.run("UPDATE submissions SET status='running' WHERE id=?", id);
    notifySub(s, 'running');
    const { data } = versionData(s.problem_id, s.problem_version);
    // Дар синф бисёриҳо айнан як ҳалли содаро менависанд: коди якхела барои ҳамон масъала дубора санҷида намешавад
    const key = `${s.problem_id}:${s.problem_version}:${sameCode(s.code)}`;
    let r = verdicts.get(key);
    if (!r) {
      r = await judgeAll(s.code, data.tests, { timeMs: data.timeMs, memoryMb: data.memoryMb });
      if ((r.verdict === 'AC' || r.verdict === 'WA') && (r.tests || []).reduce((n, t) => n + (t.actual || '').length, 0) < 20000) { if (verdicts.size >= 400) verdicts.delete(verdicts.keys().next().value); verdicts.set(key, r); }
    }
    for (const t of r.tests || []) t.explain = explainRuntime({ status: t.status, signal: t.signal, exitCode: t.exitCode });
    const failedTags = r.verdict === 'SE' ? [] : [...new Set((r.tests || []).filter(t => t.status !== 'AC').flatMap(t => t.tags || []))];
    const details = slimDetails({ tests: r.tests, compile: r.compile, compileExplain: explainCompile(r.compile), detail: r.detail, notConfigured: r.notConfigured, steps: r.steps });
    Q.tx(() => {
      Q.run('INSERT OR REPLACE INTO gradings (submission_id, verdict, passed, total, failed_tags, details, driver) VALUES (?,?,?,?,?,?,?)',
        id, r.verdict, r.passed || 0, r.total || 0, JSON.stringify(failedTags), JSON.stringify(details), r.driver || null);
      Q.run("UPDATE submissions SET status='done' WHERE id=?", id);
    });
    solvedCache.delete(s.user_id);
    notifySub(s, 'done');
    try { checkCopies(s); } catch (e) { console.error('copy check', e); }
  }
  // ───────── Коди якхела (нусхабардорӣ) ─────────
  // Код рад карда намешавад — танҳо ба устод хабар меравад; устод як бор мебинад ва қарор медиҳад.
  const KW = new Set('int long double float char bool void return if else for while do break continue using namespace std include iostream cin cout endl main const auto string vector struct class switch case default true false bits stdc unsigned short signed sizeof static getline max min swap abs sqrt pow size push_back begin end sort'.split(' '));
  function fingerprint(code) {
    const src = String(code).replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
    const toks = src.match(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[A-Za-z_]\w*|\d+(?:\.\d+)?|\S/g) || [];
    return { n: toks.length, exact: toks.join(' '), ren: toks.map(t => /^[A-Za-z_]\w*$/.test(t) && !KW.has(t) ? 'ID' : t).join(' ') };
  }
  const tgChat = tid => Q.get('SELECT tg_chat FROM teacher_settings WHERE user_id=?', tid)?.tg_chat;
  const siteUrl = () => process.env.RENDER_EXTERNAL_URL || process.env.PUBLIC_URL || '';
  // ───────── Хабар ба волидон дар Telegram (ҳозирӣ ва холи рӯз) ─────────
  // Устод ҳозирӣ ё холро мегузорад → пас аз 2 дақиқа (агар боз иваз накунад) волидон як паём мегиранд.
  const parentTimers = new Map(), parentSent = new Map();
  const ATT_TG = { present: '✅ Ба дарс омад', late: '⏰ Ба дарс дер омад', absent: '❌ Ба дарс наомад (ғоиб)', excused: '📝 Бо сабаби узрнок наомад' };
  function notifyParents(lid, uid) {
    if (!telegramOn()) return;
    const k = `${lid}:${uid}`; clearTimeout(parentTimers.get(k));
    parentTimers.set(k, setTimeout(async () => {
      parentTimers.delete(k);
      try {
        const chats = Q.all('SELECT t.tg_chat FROM parent_links l JOIN parent_tg t ON t.user_id=l.parent_id WHERE l.student_id=? AND t.tg_chat IS NOT NULL', uid).map(r => r.tg_chat);
        if (!chats.length) return;
        const l = Q.get('SELECT l.id, l.title, l.kind, l.scheduled_at, l.max_score, g.name gname FROM lessons l JOIN groups g ON g.id=l.group_id WHERE l.id=?', lid); if (!l) return;
        const st = Q.get('SELECT name FROM users WHERE id=?', uid)?.name || '';
        const att = Q.get('SELECT status FROM attendance WHERE lesson_id=? AND user_id=?', lid, uid)?.status;
        const sc = Q.get('SELECT score FROM day_scores WHERE lesson_id=? AND user_id=?', lid, uid)?.score;
        if (!att && sc == null) return;
        const d = String(l.scheduled_at || '').slice(0, 10).split('-').reverse().join('.');
        const tgEsc = x => String(x).replace(/[<>&]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' })[c]);
        const lines = [`👦 <b>${tgEsc(st)}</b>`, `📅 ${d} · ${l.kind === 'exam' ? '🛡️ Имтиҳон' : tgEsc(tx(l.title) || 'Дарс')}`];
        if (att) lines.push(ATT_TG[att] || att);
        if (sc != null) lines.push(`⭐ Хол: <b>${sc}</b> аз ${l.max_score || 5}`);
        const text = lines.join('\n') + (siteUrl() ? `\n\n🌐 ${siteUrl()}` : '');
        if (parentSent.get(k) === text) return; parentSent.set(k, text);
        for (const c of chats) await sendTelegram(c, text);
      } catch (e) { console.error('parent notify', e.message); }
    }, Number(process.env.PARENT_TG_DELAY_MS || 120000)));
  }
  const parentTgCode = pid => { const c = 'p' + token(6); Q.run('INSERT INTO parent_tg (user_id, tg_code) VALUES (?,?) ON CONFLICT(user_id) DO UPDATE SET tg_code=excluded.tg_code', pid, c); return c; };
  function checkCopies(s) {
    const me = fingerprint(s.code);
    if (me.n < 45) return;                                    // коди хеле кӯтоҳ (масалан, «Салом») — ҳама якхела менависанд
    // Агар код ба ҳалли «стандартӣ»-и масъала баробар бошад — бисёр шогирдон худашон ҳамин тавр менависанд, нусха нест
    const ref = fingerprint(versionData(s.problem_id, s.problem_version).data?.solution || '');
    if (ref.exact === me.exact || ref.ren === me.ren) return;
    const exam = studentAccess(s.user_id).exam.get(s.problem_id) || (s.lesson_id && Q.get("SELECT id FROM lessons WHERE id=? AND kind='exam'", s.lesson_id)?.id) || null;
    for (const { t: teacher, gid } of teachersOf(s.user_id)) {
      const others = Q.all(`SELECT s.id, s.user_id, s.code, s.created_at FROM submissions s JOIN group_members m ON m.user_id=s.user_id AND m.group_id=? AND m.status='active'
        WHERE s.problem_id=? AND s.user_id!=? ORDER BY s.id DESC LIMIT 400`, gid, s.problem_id, s.user_id);
      const seen = new Set();
      for (const o of others) {
        if (seen.has(o.user_id)) continue;
        const f = fingerprint(o.code);
        const kind = f.exact === me.exact ? 'same' : (me.n >= 70 && f.ren === me.ren ? 'renamed' : null);
        if (!kind) continue;
        seen.add(o.user_id);
        const [ua, sa, ub, sb] = o.id < s.id ? [o.user_id, o.id, s.user_id, s.id] : [s.user_id, s.id, o.user_id, o.id];
        const r = Q.run(`INSERT OR IGNORE INTO copy_flags (problem_id, group_id, teacher_id, user_a, user_b, sub_a, sub_b, kind, exam_lesson) VALUES (?,?,?,?,?,?,?,?,?)`,
          s.problem_id, gid, teacher, Math.min(ua, ub), Math.max(ua, ub), sa, sb, kind, exam);
        if (!r.changes) continue;
        const nm = id => Q.get('SELECT name FROM users WHERE id=?', id)?.name || '?';
        const title = titleOf(s.problem_id), first = nm(ua), second = nm(ub);
        publish([teacher], { type: 'copy', id: Number(r.lastInsertRowid), exam: !!exam, group_id: gid, a: first, b: second, problem: title });
        const g = Q.get('SELECT name FROM groups WHERE id=?', gid)?.name || '';
        const esc = x => String(x).replace(/[<>&]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' })[c]);
        const msg = `${exam ? '🚨 <b>ИМТИҲОН: коди якхела!</b>' : '🕵️ <b>Коди якхела</b>'}\n👥 ${esc(g)}\n📝 ${esc(title)}\n1) ${esc(first)} — аввал фиристод\n2) ${esc(second)}\n${kind === 'renamed' ? 'Код якхела, танҳо номи тағйирёбандаҳо дигар аст.' : 'Код айнан якхела аст.'}${siteUrl() ? `\n\nБинед: ${siteUrl()}/#/copies` : ''}`;
        if (exam) sendTelegram(tgChat(teacher), msg);
        else if (Q.get("SELECT COUNT(*) c FROM copy_flags WHERE teacher_id=? AND status='new'", teacher).c <= 20) sendTelegram(tgChat(teacher), msg);
      }
    }
  }
  function notifySub(s, state) {
    publish([s.user_id], { type: 'submission', id: s.id, problem_id: s.problem_id, state });
    if (state !== 'running') for (const t of teachersOf(s.user_id)) publish([t.t], { type: 'activity', group_id: t.gid, user_id: s.user_id, lesson_id: s.lesson_id });
  }
  for (const r of Q.all("SELECT id FROM submissions WHERE status!='done' ORDER BY id")) enqueue(r.id);

  // ───────── Ҳисобҳои синф ─────────
  // Тартиби табиӣ: «Шогирд 2» пеш аз «Шогирд 10»
  const coll = new Intl.Collator(['tg', 'ru'], { numeric: true, sensitivity: 'base' });
  const byName = (a, b) => coll.compare(a.name, b.name) || a.id - b.id;
  function members(gid) {
    return Q.all("SELECT u.id, u.name, u.login FROM group_members m JOIN users u ON u.id=m.user_id WHERE m.group_id=? AND m.status='active'", gid).sort(byName);
  }
  function subsFor(uids, pid) {
    if (!uids.length) return [];
    return Q.all(`SELECT s.id, s.user_id, s.number, s.status, s.created_at, g.verdict, g.passed, g.total, g.failed_tags
      FROM submissions s LEFT JOIN gradings g ON g.submission_id=s.id
      WHERE s.problem_id=? AND s.user_id IN (${uids.map(() => '?').join(',')}) ORDER BY s.id`, pid, ...uids);
  }
  function problemCells(uids, pid) {
    const by = new Map(uids.map(u => [u, []]));
    for (const s of subsFor(uids, pid)) by.get(s.user_id).push(s);
    const cells = new Map();
    for (const [u, list] of by) {
      const counted = list.filter(s => s.verdict && s.verdict !== 'SE');
      const solvedSub = counted.find(s => s.verdict === 'AC');
      const last = list[list.length - 1];
      const lastGraded = [...counted].reverse()[0];
      cells.set(u, {
        attempts: counted.length, solved: !!solvedSub, solvedAt: solvedSub?.created_at, solvedAttempts: solvedSub ? counted.indexOf(solvedSub) + 1 : null,
        pending: !!last && last.status !== 'done', lastId: last?.id, lastGraded: lastGraded ? { id: lastGraded.id, verdict: lastGraded.verdict, passed: lastGraded.passed, total: lastGraded.total, failedTags: J(lastGraded.failed_tags) || [], created_at: lastGraded.created_at } : null,
        lastSE: last?.verdict === 'SE',
      });
    }
    return cells;
  }
  function lessonSteps(lid) {
    return Q.all('SELECT * FROM lesson_steps WHERE lesson_id=? ORDER BY position', lid).map(s => {
      const payload = J(s.payload) || {};
      let problem = null;
      if (s.problem_id) { const v = problemRow(s.problem_id)?.current_version; const d = v && pvData(s.problem_id, v); if (d) problem = { id: s.problem_id, title: tx(d.title), version: v }; }
      return { id: s.id, position: s.position, kind: s.kind, title: s.title, payload, problem, skipped: !!s.skipped };
    });
  }
  function tagSummary(lesson, uids, steps) {
    const tags = new Map(); // tag -> {students:Set, subIds:[], problems:Set}
    let ce = { students: new Set(), subIds: [] };
    for (const st of steps.filter(s => s.kind === 'problem' && s.problem && !s.skipped)) {
      const cells = problemCells(uids, st.problem.id);
      for (const [u, c] of cells) {
        if (c.solved || !c.lastGraded) continue;
        if (c.lastGraded.verdict === 'CE') { ce.students.add(u); ce.subIds.push(c.lastGraded.id); continue; }
        for (const t of c.lastGraded.failedTags) {
          if (!tags.has(t)) tags.set(t, { students: new Set(), subIds: [], problems: new Set() });
          const e = tags.get(t); e.students.add(u); e.subIds.push(c.lastGraded.id); e.problems.add(st.problem.title);
        }
      }
    }
    const list = [...tags].map(([tag, e]) => ({ tag, count: e.students.size, subIds: e.subIds, problems: [...e.problems] })).sort((a, b) => b.count - a.count);
    return { tags: list, compileErrors: { count: ce.students.size, subIds: ce.subIds } };
  }
  function boardData(l) {
    const g = Q.get('SELECT * FROM groups WHERE id=?', l.group_id);
    const ms = members(l.group_id); const uids = ms.map(m => m.id);
    const steps = lessonSteps(l.id);
    const cols = steps.map(st => {
      if (st.kind === 'problem' && st.problem) return { stepId: st.id, cells: Object.fromEntries(problemCells(uids, st.problem.id)) };
      const rs = Q.all('SELECT user_id, answer, correct, created_at FROM step_responses WHERE step_id=?', st.id);
      return { stepId: st.id, cells: Object.fromEntries(rs.map(r => [r.user_id, { answered: true, answer: r.answer, correct: r.correct, at: r.created_at }])) };
    });
    const help = Q.all("SELECT h.*, u.name FROM help_requests h JOIN users u ON u.id=h.user_id WHERE h.group_id=? AND h.status!='done' ORDER BY h.created_at", l.group_id);
    return { lesson: l, group: { id: g.id, name: g.name }, students: ms, steps, cols, summary: tagSummary(l, uids, steps), help, helpCount: help.length };
  }
  function lessonReport(l) {
    const ms = members(l.group_id); const uids = ms.map(m => m.id);
    const name = Object.fromEntries(ms.map(m => [m.id, m.name]));
    const steps = lessonSteps(l.id).filter(s => s.kind === 'problem' && s.problem);
    const problems = steps.map(st => {
      const all = subsFor(uids, st.problem.id).filter(s => s.verdict && s.verdict !== 'SE');
      const cells = problemCells(uids, st.problem.id);
      const attempted = [...cells.values()].filter(c => c.attempts > 0).length;
      const solved = [...cells.values()].filter(c => c.solved).length;
      const stuck = [...cells].filter(([, c]) => c.attempts > 0 && !c.solved).map(([u]) => u);
      return { stepId: st.id, problem: st.problem, participants: uids.length, attempted, solved, stuck: stuck.length,
        attempts: all.length, failed: all.filter(s => s.verdict !== 'AC').length,
        subIds: { all: all.map(s => s.id), failed: all.filter(s => s.verdict !== 'AC').map(s => s.id), stuck: all.filter(s => stuck.includes(s.user_id)).map(s => s.id), solved: all.filter(s => s.verdict === 'AC').map(s => s.id) } };
    });
    const hardest = [...problems].filter(p => p.attempted > 0).sort((a, b) => (b.stuck / Math.max(1, b.attempted)) - (a.stuck / Math.max(1, a.attempted)) || b.failed - a.failed)[0] || null;
    // кӣ ҳанӯз ёрӣ мехоҳад
    const need = new Map();
    for (const h of Q.all("SELECT * FROM help_requests WHERE group_id=? AND status!='done'", l.group_id)) {
      if (!need.has(h.user_id)) need.set(h.user_id, { user: { id: h.user_id, name: name[h.user_id] }, reasons: [], subIds: [] });
      need.get(h.user_id).reasons.push(L(`дархости ёрӣ: «${h.question}»`, `запрос помощи: «${h.question}»`, `help request: “${h.question}”`)); if (h.submission_id) need.get(h.user_id).subIds.push(h.submission_id);
    }
    for (const p of problems) for (const id of p.subIds.stuck) {
      const s = Q.get('SELECT user_id FROM submissions WHERE id=?', id);
      if (!need.has(s.user_id)) need.set(s.user_id, { user: { id: s.user_id, name: name[s.user_id] }, reasons: [], subIds: [] });
      const e = need.get(s.user_id); const r = L(`«${p.problem.title}» ҳал нашуд`, `«${p.problem.title}» не решено`, `“${p.problem.title}” not solved`); if (!e.reasons.includes(r)) e.reasons.push(r); e.subIds.push(id);
    }
    const summ = tagSummary(l, uids, lessonSteps(l.id));
    const topTag = summ.tags[0] || null;
    let repeat = null;
    if (topTag) {
      const practice = problemsAll().live.filter(p => p.tags.includes(topTag.tag))
        .map(p => ({ id: p.id, title: tx(pvData(p.id, p.current_version).title) }));
      const topic = TOPICS.find(t => t.key === l.topic)?.title || l.topic;
      repeat = { topic, tag: topTag.tag, count: topTag.count, subIds: topTag.subIds, practice };
    } else if (hardest && hardest.stuck > 0) {
      repeat = { topic: TOPICS.find(t => t.key === l.topic)?.title || l.topic, tag: null, count: hardest.stuck, subIds: hardest.subIds.stuck, practice: [] };
    }
    return { lesson: l, problems, hardest, needHelp: [...need.values()], repeat, summary: summ, students: ms.length };
  }

  // ───────── Хона барои шогирд ─────────
  function studentHome(u) {
    const groups = Q.all("SELECT g.id, g.name, g.lesson_time, m.status FROM group_members m JOIN groups g ON g.id=m.group_id WHERE m.user_id=?", u.id);
    const active = groups.filter(g => g.status === 'active').map(g => g.id);
    const today = dushanbeDate();
    let todayLesson = null;
    if (active.length) {
      const ph = active.map(() => '?').join(',');
      const l = Q.get(`SELECT * FROM lessons WHERE group_id IN (${ph}) AND status='live' ORDER BY started_at DESC LIMIT 1`, ...active)
        || Q.all(`SELECT * FROM lessons WHERE group_id IN (${ph}) AND status!='finished' ORDER BY scheduled_at`, ...active).find(x => dushanbeDate(x.scheduled_at) >= today);
      if (l) {
        const steps = lessonSteps(l.id).filter(s => !s.skipped);
        const solved = solvedSet(u.id);
        const done = steps.map(s => s.kind === 'problem' ? (s.problem && solved.has(s.problem.id)) : !!Q.get('SELECT 1 FROM step_responses WHERE step_id=? AND user_id=?', s.id, u.id));
        const cur = done.findIndex(d => !d);
        const ls = lessonSets(l);
        const cnt = ids => ({ total: ids.length, solved: ids.filter(id => solved.has(id)).length });
        const ex = l.kind === 'exam' ? examRow(l.id, u.id) : null;
        todayLesson = { ...l, opened: isOpen(l), isToday: dushanbeDate(l.scheduled_at) === today,
          steps: steps.map((s, i) => ({ id: s.id, title: s.problem?.title || s.title, kind: s.kind, done: done[i] })), currentStep: cur < 0 ? null : cur + 1,
          sets: { class: cnt(ls.class), home: cnt(ls.home), extra: cnt(ls.extra) },
          exam: ex ? { accepted: !!ex.accepted_at, finished: !!ex.finished_at || examEnded(l), blocked: !!ex.blocked, variant: ex.variant || null } : undefined,
          feedback: Q.get('SELECT mood, text FROM lesson_feedback WHERE lesson_id=? AND user_id=?', l.id, u.id) || null };
      }
    }
    const lastDraft = Q.get('SELECT d.problem_id, d.updated_at FROM drafts d WHERE d.user_id=? ORDER BY d.updated_at DESC LIMIT 1', u.id);
    let cont = null;
    if (lastDraft) {
      const pp = publicProblem(lastDraft.problem_id);
      const last = Q.get('SELECT s.number, g.verdict FROM submissions s LEFT JOIN gradings g ON g.submission_id=s.id WHERE s.user_id=? AND s.problem_id=? ORDER BY s.id DESC LIMIT 1', u.id, lastDraft.problem_id);
      cont = { problem_id: pp.id, title: pp.title, topic: TOPICS.find(t => t.key === pp.topic)?.title, updated_at: lastDraft.updated_at, last };
    }
    const asg = active.length ? Q.all(`SELECT * FROM assignments WHERE group_id IN (${active.map(() => '?').join(',')}) ORDER BY due_at`, ...active) : [];
    const solved = solvedSet(u.id);
    const assignments = asg.map(a => ({ ...a, problems: assignmentStatus(a, u.id) }));
    const nearest = assignments.find(a => a.due_at >= new Date().toISOString() && a.problems.some(p => p.state !== 'submitted' && p.state !== 'late'))
      || assignments.find(a => a.due_at >= new Date().toISOString()) || null;
    const acc = studentAccess(u.id);
    const all = problemsAll().live;
    const inPlan = all.filter(p => acc.plan.has(p.id) && !acc.exam.has(p.id));
    const openList = inPlan.filter(p => acc.open.has(p.id));
    // Пешрафт танҳо аз рӯи масъалаҳои кушодашуда (рӯзҳои пӯшида ҳисоб намешаванд)
    const progress = TOPICS.map(t => { const ps = openList.filter(p => p.topic === t.key); return { topic: t.key, title: t.title, total: ps.length, solved: ps.filter(p => solved.has(p.id)).length }; }).filter(p => p.total > 0);
    // Вазифаҳои хонагии рӯзҳои кушода, ки ҳанӯз пурра иҷро нашудаанд (аз рӯзи навтарин)
    const homework = [];
    for (const gid of active) {
      let w = 0, d = 0;
      for (const l of Q.all('SELECT * FROM lessons WHERE group_id=? ORDER BY scheduled_at, number', gid)) {
        if (d === 0 || d === 6) { w++; d = 0; } d++;
        if (l.kind === 'exam' || !isOpen(l)) continue;
        const h = lessonSets(l).home; const n = h.filter(id => solved.has(id)).length;
        if (h.length && n < h.length) homework.push({ lesson_id: l.id, title: l.title, week: w, day: d, scheduled_at: l.scheduled_at, total: h.length, solved: n });
      }
    }
    homework.sort((a, b) => b.scheduled_at.localeCompare(a.scheduled_at));
    const contOk = cont && acc.open.has(cont.problem_id) && !acc.exam.has(cont.problem_id);
    return { now: new Date().toISOString(), groups, todayLesson, continue: contOk ? cont : null, nearestAssignment: nearest, assignments, homework: homework.slice(0, 3), progress, recommendation: recommend(u.id, solved, openList) };
  }
  function recommend(uid, solved, all) {
    const failed = Q.all(`SELECT g.failed_tags, s.problem_id FROM submissions s JOIN gradings g ON g.submission_id=s.id
      WHERE s.user_id=? AND g.verdict NOT IN ('AC','SE','CE') ORDER BY s.id DESC LIMIT 50`, uid);
    const allowed = new Set(all.map(p => p.id));
    const practice = problemsAll().live.filter(p => allowed.has(p.id));
    for (const f of failed) for (const tag of J(f.failed_tags) || []) {
      const p = practice.find(p => p.tags.includes(tag) && !solved.has(p.id) && p.id !== f.problem_id);
      if (p) {
        const src = publicProblem(f.problem_id).title;
        return { problem_id: p.id, title: publicProblem(p.id).title, reason: `Барои такрори ҳолати «${tag}» ин масъаларо ҳал кун — дар «${src}» тести «${tag}» нагузашт.` };
      }
    }
    for (const t of TOPICS) {
      const next = all.find(p => p.topic === t.key && !solved.has(p.id));
      if (next) { const ps = all.filter(p => p.topic === t.key); return { problem_id: next.id, title: publicProblem(next.id).title, reason: `Дар мавзӯи «${t.title}» ${ps.filter(p => solved.has(p.id)).length} аз ${ps.length} масъала ҳал шуд — ин масъалаи навбатии ҳамин мавзӯъ аст.` }; }
    }
    return null;
  }
  function assignmentStatus(a, uid) {
    return (J(a.problem_ids) || []).map(pid => {
      const first = Q.get("SELECT MIN(s.created_at) t FROM submissions s JOIN gradings g ON g.submission_id=s.id WHERE s.user_id=? AND s.problem_id=? AND g.verdict='AC'", uid, pid).t;
      const tried = Q.get("SELECT COUNT(*) c FROM submissions s JOIN gradings g ON g.submission_id=s.id WHERE s.user_id=? AND s.problem_id=? AND g.verdict!='SE'", uid, pid).c;
      const state = first ? (first <= a.due_at ? 'submitted' : 'late') : tried ? 'started' : 'not_started';
      let title; try { title = publicProblem(pid).title; } catch { title = '—'; }
      return { problem_id: pid, title, state, solved_at: first };
    });
  }

  // ───────── Проектор: танҳо маълумоти тозашуда ─────────
  function projectorContent(l, body) {
    if (body.kind === 'clear') return { kind: 'clear' };
    if (body.kind === 'example') {
      const pp = publicProblem(Number(body.problem_id));
      const ex = pp.examples[Number(body.index) || 0];
      if (!ex) throw bad('Мисол ёфт нашуд.');
      return { kind: 'example', title: pp.title, statement: pp.statement, example: { input: ex.input, output: ex.output, explain: ex.explain } };
    }
    if (body.kind === 'code') {
      const s = Q.get('SELECT * FROM submissions WHERE id=?', Number(body.submission_id));
      if (!s || !isMember(s.user_id, l.group_id)) throw bad('Кӯшиш ёфт нашуд.');
      const lines = s.code.split('\n'); const from = Math.max(1, Number(body.from) || 1); const to = Math.min(lines.length, Number(body.to) || lines.length);
      return { kind: 'code', title: body.title || 'Порчаи код', from, code: lines.slice(from - 1, to).join('\n') };
    }
    if (body.kind === 'votes') {
      const st = Q.get('SELECT * FROM lesson_steps WHERE id=? AND lesson_id=?', Number(body.step_id), l.id);
      if (!st) throw bad('Қадам ёфт нашуд.');
      return { kind: 'votes', step_id: st.id, ...votes(st) };
    }
    throw bad('Навъи номаълум.');
  }
  function votes(st) {
    const p = J(st.payload) || {};
    const rs = Q.all('SELECT answer FROM step_responses WHERE step_id=?', st.id);
    if (st.kind === 'quiz') {
      const counts = p.options.map((o, i) => ({ label: o, count: rs.filter(r => Number(r.answer) === i).length, correct: i === p.correct }));
      return { question: p.question, total: rs.length, options: counts };
    }
    const m = new Map();
    for (const r of rs) { const k = normalizeOutput(r.answer).trim().toLowerCase(); m.set(k, { label: r.answer.trim(), count: (m.get(k)?.count || 0) + 1 }); }
    return { question: p.question, total: rs.length, options: [...m.values()].sort((a, b) => b.count - a.count).slice(0, 8) };
  }

  // ───────── Масирҳо ─────────
  const routes = [];
  const R = (method, pattern, handler, opts = {}) => {
    const keys = []; const rx = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '$');
    routes.push({ method, rx, keys, handler, ...opts });
  };
  const need = (u, role) => { if (!u) throw new HttpError(401, 'Аввал ворид шавед.'); if (role && u.role !== role) throw forbidden(); return u; };

  // Воридшавӣ
  R('POST', '/api/register', async ({ body }) => {
    const name = String(body.name || '').trim(), login = String(body.login || '').trim().toLowerCase(), pw = String(body.password || '');
    if (name.length < 2) throw bad('Ном ва насабро нависед.');
    if (login.length < 3 || login.length > 32 || /\s/.test(login)) throw bad('Логин бояд аз 3 то 32 аломат бошад ва фосила надошта бошад. Ҳар гуна ҳарф (тоҷикӣ ё лотинӣ), рақам ва аломат мумкин аст.');
    if (pw.length < 8) throw bad('Парол бояд ҳадди ақал 8 аломат бошад (ҳар гуна ҳарф, рақам ё аломат).');
    if (PUBLIC_DEMO_PASSWORDS.has(pw)) throw bad('Ин парол ба ҳама маълум аст. Пароли дигар интихоб кунед.');
    const taken = () => { if (Q.get('SELECT 1 FROM users WHERE login=?', login) || Q.get('SELECT 1 FROM teacher_requests WHERE login=?', login)) throw bad('Ин логин аллакай банд аст.'); };
    taken(); const hash = await hashPasswordAsync(pw); taken();   // дар байн каси дигар ҳамин логинро гирифта метавонад
    const id = Number(Q.run("INSERT INTO users (login, name, pass_hash, role) VALUES (?,?,?,'student')", login, name, hash).lastInsertRowid);
    const t = token(); Q.run('INSERT INTO sessions (token, user_id) VALUES (?,?)', t, id);
    return { cookie: t, user: { id, login, name, role: 'student' } };
  });
  // Ҳимоя аз тахмини парол: пас аз 8 хатои паёпай барои як логин (ё 200 аз як суроға — тамоми мактаб як Wi-Fi дорад) — 30/10 сония интизорӣ
  // байни кӯшишҳо. Қулф намешавад: корбари ҳақиқӣ ҳадди аксар 30 сония сабр мекунад.
  const fails = new Map();
  const ipOf = req => String(req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket?.remoteAddress || '';
  function throttled(keys) {
    const now = Date.now();
    for (const [k, free, gap] of keys) {
      const f = fails.get(k);
      if (f && now - f.first < 15 * 60000 && f.n >= free && now - f.last < gap) return Math.ceil((f.last + gap - now) / 1000);
    }
    return 0;
  }
  function noteFail(keys) {
    const now = Date.now();
    for (const [k] of keys) { const f = fails.get(k); if (!f || now - f.first >= 15 * 60000) fails.set(k, { n: 1, first: now, last: now }); else { f.n++; f.last = now; } }
    if (fails.size > 10000) for (const [k, f] of fails) if (now - f.first >= 15 * 60000) fails.delete(k);
  }
  R('POST', '/api/login', async ({ body, req }) => {
    const login = String(body.login || '').trim().toLowerCase();
    const keys = [['l:' + login, 8, 30000], ['i:' + ipOf(req), 200, 5000]];
    const wait = throttled(keys);
    if (wait) throw new HttpError(429, `Пароли нодуруст бисёр ворид шуд. ${wait} сония сабр кунед ва боз кӯшиш кунед.`, { wait });
    const u = Q.get('SELECT * FROM users WHERE login=?', login);
    if (!u) { const tr = Q.get('SELECT pass_hash FROM teacher_requests WHERE login=?', login);
      if (tr && await checkPasswordAsync(String(body.password || ''), tr.pass_hash)) throw bad('Дархости шумо ҳамчун устод ҳанӯз тасдиқ нашудааст. Устоди асосӣ онро қабул кунад — баъд ворид шуда метавонед.'); }
    if (!u || !await checkPasswordAsync(String(body.password || ''), u.pass_hash)) { noteFail(keys); throw bad('Логин ё парол нодуруст аст.'); }
    fails.delete('l:' + login);
    const weak = PUBLIC_DEMO_PASSWORDS.has(String(body.password)) ? 1 : 0;
    if (weak !== u.weak_pw) Q.run('UPDATE users SET weak_pw=? WHERE id=?', weak, u.id);
    const t = token(); Q.run('INSERT INTO sessions (token, user_id) VALUES (?,?)', t, u.id);
    return { cookie: t, user: pubUser({ ...u, weak_pw: weak }) };
  });
  R('POST', '/api/logout', ({ sid }) => { Q.run('DELETE FROM sessions WHERE token=?', sid || ''); return { cookie: '' }; });
  // Оё файли база дар диски доимӣ аст? (дар Render-и ройгон /data диски муваққатӣ аст)
  const onMountedDisk = () => { try { const dir = path.dirname(path.resolve(dbFile)); return fs.readFileSync('/proc/mounts', 'utf8').split('\n').some(l => { const mp = l.split(' ')[1]; return mp && mp !== '/' && (dir === mp || dir.startsWith(mp + '/')) && /^\/(data|var\/data|mnt)/.test(mp); }); } catch { return false; } };
  const storage = () => { const p = persistStatus(); return { ...p, ephemeral: p.mode !== 'postgres' && (p.mode === 'invalid' || (!!process.env.RENDER && !onMountedDisk())) }; };

  R('GET', '/api/me', ({ user }) => ({ user: pubUser(user) || null, judge: judgeStatus(), storage: user?.role === 'teacher' ? storage() : undefined }));
  R('GET', '/api/health', () => ({ ok: true, startedAt: STARTED_AT, build: buildId(), storage: storage(), judge: judgeStatus().ok, rescue }));
  // Профил: ном, логин ва паролро худи корбар иваз мекунад (пароли ҷорӣ лозим аст)
  R('PUT', '/api/me', async ({ user, body, sid }) => {
    need(user);
    const row = Q.get('SELECT * FROM users WHERE id=?', user.id);
    if (!await checkPasswordAsync(String(body.current_password || ''), row.pass_hash)) throw bad('Пароли ҷорӣ нодуруст аст.');
    const name = String(body.name ?? row.name).trim();
    const login = String(body.login ?? row.login).trim().toLowerCase();
    const pw = String(body.new_password || '');
    if (name.length < 2) throw bad('Ном ва насабро нависед.');
    if (login.length < 3 || login.length > 32 || /\s/.test(login)) throw bad('Логин бояд аз 3 то 32 аломат бошад ва фосила надошта бошад.');
    const free = () => { if (login !== row.login && Q.get('SELECT 1 FROM users WHERE login=?', login)) throw bad('Ин логин аллакай банд аст.'); };
    free();
    if (pw && pw.length < 8) throw bad('Пароли нав бояд ҳадди ақал 8 аломат бошад.');
    if (pw && PUBLIC_DEMO_PASSWORDS.has(pw)) throw bad('Ин парол ба ҳама маълум аст. Пароли дигар интихоб кунед.');
    const weak = pw ? 0 : row.weak_pw;
    const hash = pw ? await hashPasswordAsync(pw) : row.pass_hash; free();
    Q.run('UPDATE users SET name=?, login=?, pass_hash=?, weak_pw=? WHERE id=?', name, login, hash, weak, row.id);
    if (pw) Q.run('DELETE FROM sessions WHERE user_id=? AND token!=?', row.id, sid || '');
    return { user: pubUser({ id: row.id, login, name, role: row.role, weak_pw: weak }) };
  });
  R('GET', '/api/judge/status', () => ({ ...judgeStatus(), queue: queueDepth() }));

  // Шогирд: гурӯҳ
  R('POST', '/api/join', ({ user, body }) => {
    need(user, 'student');
    const g = Q.get('SELECT * FROM groups WHERE invite_code=?', String(body.code || '').trim().toUpperCase());
    if (!g) throw bad('Рамзи даъват нодуруст аст ё иваз шудааст. Аз устод рамзи навро пурсед.');
    const ex = Q.get('SELECT status FROM group_members WHERE group_id=? AND user_id=?', g.id, user.id);
    if (!ex) Q.run("INSERT INTO group_members (group_id, user_id, status) VALUES (?,?,'pending')", g.id, user.id);
    publish([g.teacher_id], { type: 'members', group_id: g.id });
    return { group: { id: g.id, name: g.name }, status: ex?.status || 'pending' };
  });
  R('GET', '/api/student/home', ({ user }) => studentHome(need(user, 'student')));

  // Устод: гурӯҳҳо
  // Огоҳиҳои устод: шогирдони блокшуда дар ҳамаи гурӯҳҳо (дар сарлавҳа ва саҳифаи асосӣ нишон дода мешаванд)
  R('GET', '/api/teacher/alerts', ({ user }) => {
    need(user, 'teacher');
    const blocked = Q.all(`SELECT v.user_id, u.name, u.login, v.lesson_id, l.title AS lesson_title, g.id AS group_id, g.name AS group_name, v.count, v.last_type, v.updated_at
      FROM exam_violations v JOIN lessons l ON l.id=v.lesson_id JOIN groups g ON g.id=l.group_id JOIN users u ON u.id=v.user_id
      WHERE g.teacher_id=? AND v.blocked=1 ORDER BY v.updated_at DESC`, user.id);
    return { blocked };
  });
  R('GET', '/api/groups', ({ user }) => {
    need(user, 'teacher');
    const today = dushanbeDate();
    return Q.all('SELECT * FROM groups WHERE teacher_id=? ORDER BY id', user.id).map(g => {
      const ls = Q.all('SELECT id, number, title, scheduled_at, status, kind, opened, exam_start, exam_end FROM lessons WHERE group_id=? ORDER BY scheduled_at', g.id);
      const tl = ls.find(l => l.status === 'live') || ls.find(l => dushanbeDate(l.scheduled_at) === today);
      const today_lesson = tl ? { ...tl, opened: isOpen(tl),
        attendance: Q.get('SELECT COUNT(*) c FROM attendance WHERE lesson_id=?', tl.id).c,
        scored: Q.get('SELECT COUNT(*) c FROM day_scores WHERE lesson_id=? AND score IS NOT NULL', tl.id).c,
        submissions: Q.get('SELECT COUNT(*) c FROM submissions WHERE lesson_id=?', tl.id).c,
        feedback: Q.get('SELECT COUNT(*) n, SUM(mood=3) good, SUM(mood=2) ok, SUM(mood=1) bad FROM lesson_feedback WHERE lesson_id=?', tl.id) } : null;
      const live = ls.find(l => l.status === 'live');
      const next = ls.find(l => l.status !== 'finished' && dushanbeDate(l.scheduled_at) >= today);
      return { ...g, students: Q.get("SELECT COUNT(*) c FROM group_members WHERE group_id=? AND status='active'", g.id).c,
        pendingCount: Q.get("SELECT COUNT(*) c FROM group_members WHERE group_id=? AND status='pending'", g.id).c,
        lessonsTotal: ls.length, lessonsDone: ls.filter(l => l.status === 'finished').length, live, next, today_lesson,
        hasLessonToday: !!ls.find(l => dushanbeDate(l.scheduled_at) === today), helpOpen: Q.get("SELECT COUNT(*) c FROM help_requests WHERE group_id=? AND status!='done'", g.id).c,
        blocked: Q.get('SELECT COUNT(*) c FROM exam_violations v JOIN lessons l ON l.id=v.lesson_id WHERE l.group_id=? AND v.blocked=1', g.id).c };
    });
  });
  R('POST', '/api/groups', ({ user, body }) => {
    need(user, 'teacher');
    const name = String(body.name || '').trim(); if (!name) throw bad('Номи гурӯҳро нависед.');
    const start = /^\d{4}-\d{2}-\d{2}$/.test(body.start_date) ? body.start_date : dushanbeDate();
    const time = /^\d{2}:\d{2}$/.test(body.lesson_time) ? body.lesson_time : '14:00';
    const wd = String(body.weekdays || '1,2,3,4,5,6').split(',').map(Number).filter(n => n >= 1 && n <= 7);
    if (!wd.length) throw bad('Ҳадди ақал як рӯзи ҳафтаро интихоб кунед.');
    const count = Math.min(60, Math.max(1, Number(body.count) || 24));
    const id = Q.tx(() => createGroup(Q, { teacherId: user.id, name, startDate: start, lessonTime: time, weekdays: wd.join(','), count }));
    return { id };
  });
  R('GET', '/api/groups/:id', ({ user, params }) => {
    need(user, 'teacher'); const gid = Number(params.id); if (!ownsGroup(user, gid)) throw forbidden();
    const g = Q.get('SELECT * FROM groups WHERE id=?', gid);
    const mem = Q.all('SELECT u.id, u.name, u.login, m.status, m.created_at FROM group_members m JOIN users u ON u.id=m.user_id WHERE m.group_id=?', gid)
      .sort((a, b) => a.status.localeCompare(b.status) || byName(a, b)).map(m => {
        const exams = Q.all('SELECT v.lesson_id, l.title, v.count, v.blocked, v.finished_at FROM exam_violations v JOIN lessons l ON l.id=v.lesson_id WHERE v.user_id=? AND l.group_id=? AND (v.blocked=1 OR v.count>0) ORDER BY l.scheduled_at', m.id, gid);
        for (const e of exams) e.reasons = examReasons(e.lesson_id, m.id, e.count);
        return { ...m, exams, exam_blocked: exams.filter(e => e.blocked) };
      });
    const lessons = Q.all('SELECT * FROM lessons WHERE group_id=? ORDER BY scheduled_at', gid).map(l => ({ ...l, steps: Q.get('SELECT COUNT(*) c FROM lesson_steps WHERE lesson_id=?', l.id).c, homework_problem_ids: J(l.homework_problem_ids) }));
    const asg = Q.all('SELECT * FROM assignments WHERE group_id=? ORDER BY due_at', gid).map(a => {
      const active = mem.filter(m => m.status === 'active');
      return { ...a, problem_ids: J(a.problem_ids), students: active.map(m => ({ id: m.id, name: m.name, problems: assignmentStatus(a, m.id) })) };
    });
    return { group: g, members: mem, lessons, assignments: asg };
  });
  R('PATCH', '/api/groups/:id', ({ user, params, body }) => {
    need(user, 'teacher'); const gid = Number(params.id); if (!ownsGroup(user, gid)) throw forbidden();
    if ('lock_days' in body) Q.run('UPDATE groups SET lock_days=? WHERE id=?', body.lock_days ? 1 : 0, gid);
    if (body.name) Q.run('UPDATE groups SET name=? WHERE id=?', String(body.name).trim(), gid);
    publish(groupAudience(gid), { type: 'lesson', group_id: gid }); return { ok: true };
  });
  R('POST', '/api/groups/:id/invite', ({ user, params }) => {
    need(user, 'teacher'); const gid = Number(params.id); if (!ownsGroup(user, gid)) throw forbidden();
    let code; do { code = inviteCode(); } while (Q.get('SELECT 1 FROM groups WHERE invite_code=?', code));
    Q.run('UPDATE groups SET invite_code=? WHERE id=?', code, gid); return { invite_code: code };
  });
  R('POST', '/api/groups/:id/members', ({ user, params, body }) => {
    need(user, 'teacher'); const gid = Number(params.id); if (!ownsGroup(user, gid)) throw forbidden();
    let uid = Number(body.user_id);
    if (!uid && body.login) { const s = Q.get("SELECT id FROM users WHERE login=? AND role='student'", String(body.login).trim().toLowerCase()); if (!s) throw bad('Шогирд бо ин логин ёфт нашуд. Аввал ӯ бояд худаш сабти ном кунад.'); uid = s.id; }
    if (!Q.get("SELECT 1 FROM users WHERE id=? AND role='student'", uid)) throw bad('Шогирд ёфт нашуд.');
    Q.run("INSERT INTO group_members (group_id, user_id, status) VALUES (?,?,'active') ON CONFLICT(group_id,user_id) DO UPDATE SET status='active'", gid, uid);
    publish([uid], { type: 'membership', group_id: gid });
    return { ok: true };
  });
  // Пароли муваққатӣ барои шогирде, ки паролашро фаромӯш кард
  R('POST', '/api/groups/:id/members/:uid/password', async ({ user, params }) => {
    need(user, 'teacher'); const gid = Number(params.id), uid = Number(params.uid);
    if (!ownsGroup(user, gid) || !Q.get('SELECT 1 FROM group_members WHERE group_id=? AND user_id=?', gid, uid)) throw forbidden();
    const pw = randPw();
    Q.run('UPDATE users SET pass_hash=?, weak_pw=0 WHERE id=?', await hashPasswordAsync(pw), uid);
    Q.run('DELETE FROM sessions WHERE user_id=?', uid);
    return { password: pw, login: Q.get('SELECT login FROM users WHERE id=?', uid).login };
  });
  // ───────── Ҳисоби волидон ─────────
  const randPw = () => { const A = 'abcdefghkmnpqrstuvwxyz23456789'; let pw = ''; for (let i = 0; i < 8; i++) pw += A[crypto.randomInt(A.length)]; return pw; };
  const parentOf = sid => Q.get("SELECT u.id, u.login, u.name FROM parent_links l JOIN users u ON u.id=l.parent_id WHERE l.student_id=? AND u.role='parent'", sid);
  R('GET', '/api/students/:uid/parent', ({ user, params }) => {
    need(user, 'teacher'); const uid = Number(params.uid); if (!teacherSeesUser(user, uid)) throw forbidden();
    const p = parentOf(uid); return { exists: !!p, login: p?.login || null, name: p?.name || null };
  });
  // Сохтан ё аз нав додани пароли волидон (паролро танҳо дар ҳамин лаҳза мебинед)
  R('POST', '/api/students/:uid/parent', async ({ user, params, body }) => {
    need(user, 'teacher'); const uid = Number(params.uid); if (!teacherSeesUser(user, uid)) throw forbidden();
    const st = Q.get('SELECT id, login, name FROM users WHERE id=?', uid);
    const pw = randPw(), hash = await hashPasswordAsync(pw); let p = parentOf(uid);
    const nm = String(body.name || '').trim().slice(0, 80) || `Волидони ${st.name}`;
    if (p) { Q.run('UPDATE users SET pass_hash=?, name=?, weak_pw=0 WHERE id=?', hash, nm, p.id); Q.run('DELETE FROM sessions WHERE user_id=?', p.id); }
    else {
      let login = `p-${st.login}`.toLowerCase().slice(0, 32); let k = 2;
      while (Q.get('SELECT 1 FROM users WHERE login=?', login)) login = `p${k++}-${st.login}`.toLowerCase().slice(0, 32);
      const r = Q.run("INSERT INTO users (login, name, pass_hash, role) VALUES (?,?,?,'parent')", login, nm, hash);
      Q.run('INSERT INTO parent_links (parent_id, student_id) VALUES (?,?)', Number(r.lastInsertRowid), uid);
      p = { login };
    }
    const pid = Q.get('SELECT id FROM users WHERE login=?', p.login).id;
    const bot = telegramOn() ? await botUsername() : null;
    return { login: p.login, password: pw, name: nm, student: st.name, tg: bot ? `https://t.me/${bot}?start=${parentTgCode(pid)}` : null };
  });
  R('DELETE', '/api/students/:uid/parent', ({ user, params }) => {
    need(user, 'teacher'); const uid = Number(params.uid); if (!teacherSeesUser(user, uid)) throw forbidden();
    const p = parentOf(uid); if (p) Q.run('DELETE FROM users WHERE id=?', p.id);
    return { ok: true };
  });
  // ───────── Устодони дигар (ҳамкорон) ─────────
  // Устод метавонад ба ҳамкор ҳисоби устод созад. Паролро танҳо ҳамон лаҳза мебинад.
  const myTeachers = uid => Q.all("SELECT u.id, u.login, u.name, (SELECT COUNT(*) FROM groups g WHERE g.teacher_id=u.id) groups FROM teacher_links l JOIN users u ON u.id=l.teacher_id WHERE l.created_by=? AND u.role='teacher' ORDER BY u.id", uid);
  R('GET', '/api/teachers', ({ user }) => { need(user, 'teacher'); return myTeachers(user.id); });
  R('POST', '/api/teachers', async ({ user, body }) => {
    need(user, 'teacher');
    const name = String(body.name || '').trim().slice(0, 80), login = String(body.login || '').trim().toLowerCase();
    if (name.length < 2) throw bad('Ном ва насабро нависед.');
    if (login.length < 3 || login.length > 32 || /\s/.test(login)) throw bad('Логин бояд аз 3 то 32 аломат бошад ва фосила надошта бошад.');
    if (Q.get('SELECT 1 FROM users WHERE login=?', login)) throw bad('Ин логин аллакай банд аст.');
    if (myTeachers(user.id).length >= 20) throw bad('Ҳадди ниҳоӣ — 20 устод.');
    const pw = randPw(), hash = await hashPasswordAsync(pw);
    if (Q.get('SELECT 1 FROM users WHERE login=?', login)) throw bad('Ин логин аллакай банд аст.');
    const id = Q.tx(() => { const r = Q.run("INSERT INTO users (login, name, pass_hash, role) VALUES (?,?,?,'teacher')", login, name, hash); const tid = Number(r.lastInsertRowid); Q.run('INSERT INTO teacher_links (teacher_id, created_by) VALUES (?,?)', tid, user.id); return tid; });
    return { id, login, name, password: pw };
  });
  const ownTeacher = (user, id) => { const t = myTeachers(user.id).find(x => x.id === id); if (!t) throw notFound(); return t; };
  R('POST', '/api/teachers/:id/password', async ({ user, params }) => {
    need(user, 'teacher'); const t = ownTeacher(user, Number(params.id)); const pw = randPw();
    Q.run('UPDATE users SET pass_hash=?, weak_pw=0 WHERE id=?', await hashPasswordAsync(pw), t.id); Q.run('DELETE FROM sessions WHERE user_id=?', t.id);
    return { id: t.id, login: t.login, name: t.name, password: pw };
  });
  R('DELETE', '/api/teachers/:id', ({ user, params }) => {
    need(user, 'teacher'); const t = ownTeacher(user, Number(params.id));
    if (t.groups) throw bad('Ин устод гурӯҳ дорад — аввал гурӯҳҳоро нест кунед.');
    Q.tx(() => {   // шарҳҳо ва масъалаҳои ӯ гум намешаванд — ба устоди асосӣ мегузаранд
      Q.run('UPDATE comments SET author_id=? WHERE author_id=?', user.id, t.id);
      Q.run('UPDATE journal_comments SET author_id=? WHERE author_id=?', user.id, t.id);
      Q.run('UPDATE problems SET owner_id=? WHERE owner_id=?', user.id, t.id);
      Q.run('UPDATE help_requests SET taken_by=NULL WHERE taken_by=?', t.id);
      Q.run('DELETE FROM users WHERE id=?', t.id);
    });
    return { ok: true };
  });
  // ───────── Сабти номи устод (бо тасдиқи устоди асосӣ) ─────────
  R('POST', '/api/register-teacher', async ({ body, req }) => {
    const name = String(body.name || '').trim().slice(0, 80), login = String(body.login || '').trim().toLowerCase(), pw = String(body.password || '');
    const keys = [['rt:' + ipOf(req), 5, 60000]]; const wait = throttled(keys);
    if (wait) throw new HttpError(429, `Бисёр кӯшиш. ${wait} сония сабр кунед.`, { wait });
    if (name.length < 2) throw bad('Ном ва насабро нависед.');
    if (login.length < 3 || login.length > 32 || /\s/.test(login)) throw bad('Логин бояд аз 3 то 32 аломат бошад ва фосила надошта бошад.');
    if (pw.length < 8) throw bad('Парол бояд ҳадди ақал 8 аломат бошад.');
    if (PUBLIC_DEMO_PASSWORDS.has(pw)) throw bad('Ин парол ба ҳама маълум аст. Пароли дигар интихоб кунед.');
    const taken = () => { if (Q.get('SELECT 1 FROM users WHERE login=?', login) || Q.get('SELECT 1 FROM teacher_requests WHERE login=?', login)) throw bad('Ин логин аллакай банд аст.'); };
    taken();
    if (Q.get('SELECT COUNT(*) n FROM teacher_requests').n >= 30) throw bad('Дархостҳо зиёданд. Баъдтар кӯшиш кунед ё ба маъмур муроҷиат кунед.');
    noteFail(keys);
    const hash = await hashPasswordAsync(pw); taken();
    Q.run('INSERT INTO teacher_requests (login, name, pass_hash) VALUES (?,?,?)', login, name, hash);
    const mains = Q.all("SELECT u.id FROM users u WHERE u.role='teacher' AND NOT EXISTS (SELECT 1 FROM teacher_links l WHERE l.teacher_id=u.id)").map(r => r.id);
    publish(mains, { type: 'teacher_request' });
    const tgEsc = x => String(x).replace(/[<>&]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' })[c]);
    for (const id of mains) { const chat = tgChat(id); if (chat) sendTelegram(chat, `👩‍🏫 <b>Устоди нав сабти ном кард</b>\n${tgEsc(name)} (${tgEsc(login)})\n\nБарои қабул: Профил → «Устоди нав илова кун».${siteUrl() ? `\n🌐 ${siteUrl()}/#/profile` : ''}`); }
    return { ok: true, pending: true };
  });
  R('GET', '/api/teachers/requests', ({ user }) => { need(user, 'teacher'); if (!isMainTeacher(user)) return []; return Q.all('SELECT id, login, name, created_at FROM teacher_requests ORDER BY id'); });
  R('POST', '/api/teachers/requests/:id', ({ user, params, body }) => {
    need(user, 'teacher'); if (!isMainTeacher(user)) throw forbidden();
    const r = Q.get('SELECT * FROM teacher_requests WHERE id=?', Number(params.id)); if (!r) throw notFound();
    if (body.action === 'reject') { Q.run('DELETE FROM teacher_requests WHERE id=?', r.id); return { ok: true, rejected: true }; }
    if (Q.get('SELECT 1 FROM users WHERE login=?', r.login)) { Q.run('DELETE FROM teacher_requests WHERE id=?', r.id); throw bad('Ин логин аллакай банд аст.'); }
    Q.tx(() => {
      const tid = Number(Q.run("INSERT INTO users (login, name, pass_hash, role) VALUES (?,?,?,'teacher')", r.login, r.name, r.pass_hash).lastInsertRowid);
      Q.run('INSERT INTO teacher_links (teacher_id, created_by) VALUES (?,?)', tid, user.id);
      Q.run('DELETE FROM teacher_requests WHERE id=?', r.id);
    });
    return { ok: true, approved: true };
  });
  // Волидон: танҳо фарзанди худ — ҳозирӣ, хол, фоиз, вазифаи хонагӣ
  R('GET', '/api/parent/telegram', async ({ user }) => {
    need(user, 'parent'); const r = Q.get('SELECT tg_chat FROM parent_tg WHERE user_id=?', user.id);
    const bot = await botUsername();
    return { on: telegramOn() && !!bot, linked: !!r?.tg_chat, url: bot && !r?.tg_chat ? `https://t.me/${bot}?start=${parentTgCode(user.id)}` : null };
  });
  R('DELETE', '/api/parent/telegram', ({ user }) => { need(user, 'parent'); Q.run('UPDATE parent_tg SET tg_chat=NULL, tg_code=NULL WHERE user_id=?', user.id); return { ok: true }; });
  R('GET', '/api/parent/home', ({ user }) => {
    need(user, 'parent');
    const kids = Q.all('SELECT u.id, u.name, u.login FROM parent_links l JOIN users u ON u.id=l.student_id WHERE l.parent_id=?', user.id);
    const today = dushanbeDate();
    return { now: new Date().toISOString(), children: kids.map(k => {
      const g = Q.get("SELECT g.id, g.name, t.name teacher FROM group_members m JOIN groups g ON g.id=m.group_id JOIN users t ON t.id=g.teacher_id WHERE m.user_id=? AND m.status='active' ORDER BY m.created_at LIMIT 1", k.id);
      if (!g) return { id: k.id, name: k.name, group: null };
      const j = journalData(g.id, false); const me = j.students.find(x => x.id === k.id);
      const flat = j.weeks.flatMap((w, wi) => w.days.map((d, di) => ({ ...d, week: w.week, att: me?.weeks[wi].days[di].att || null, score: me?.weeks[wi].days[di].score ?? null })));
      const past = flat.filter(d => d.date <= today);
      const solved = solvedSet(k.id);
      const opened = Q.all('SELECT * FROM lessons WHERE group_id=? ORDER BY scheduled_at', g.id).filter(l => isOpen(l) && l.kind !== 'exam');
      const homework = opened.slice(-6).reverse().map(l => { const ids = lessonSets(l).home; return { date: dushanbeDate(l.scheduled_at), title: tx(l.title), solved: ids.filter(id => solved.has(id)).length, total: ids.length }; });
      const last = Q.get('SELECT MAX(created_at) t FROM submissions WHERE user_id=?', k.id)?.t || null;
      return { id: k.id, name: k.name, group: { name: g.name, teacher: g.teacher }, overall: me?.overall ?? null,
        weeks: (me?.weeks || []).map((w, wi) => ({ week: w.week, percent: w.percent, bonus: w.bonus, days: flat.filter(d => d.week === w.week) })),
        attendance: { present: past.filter(d => d.att === 'present').length, late: past.filter(d => d.att === 'late').length, absent: past.filter(d => d.att === 'absent').length, days: past.filter(d => d.att).length },
        homework, solvedTotal: solved.size, lastActive: last };
    }) };
  });
  // Пешрафти пурраи як шогирд
  R('GET', '/api/groups/:id/students/:uid', ({ user, params }) => {
    need(user, 'teacher'); const gid = Number(params.id), uid = Number(params.uid);
    if (!ownsGroup(user, gid) || !isMember(uid, gid)) throw forbidden();
    const st = Q.get('SELECT id, name, login, created_at FROM users WHERE id=?', uid);
    const rows = Q.all(`SELECT s.problem_id pid, COUNT(*) n, SUM(g.verdict='AC') ac, MIN(CASE WHEN g.verdict='AC' THEN s.created_at END) solved_at, MAX(s.id) last_id
      FROM submissions s JOIN gradings g ON g.submission_id=s.id WHERE s.user_id=? AND g.verdict!='SE' GROUP BY s.problem_id`, uid);
    const by = new Map(rows.map(r => [r.pid, r]));
    // Як сатр барои масъала; масъалаи кӯшишнашуда — танҳо ном (ҷавоб сабук мемонад)
    const row = pid => {
      const r = by.get(pid); if (!r) return { id: pid, title: titleOf(pid) };
      const last = Q.get('SELECT verdict, passed, total, failed_tags FROM gradings WHERE submission_id=?', r.last_id);
      return { id: pid, title: titleOf(pid), attempts: r.n, solved: !!r.ac, solved_at: r.solved_at || null, last_id: r.last_id, last: last ? { ...last, failed_tags: J(last.failed_tags) } : null };
    };
    // Пешрафт аз рӯи рӯзҳои курс (ҳафта → рӯз → синфӣ/хонагӣ/иловагӣ)
    const inPlan = new Set();
    let w = 0, d = 0;
    const days = Q.all('SELECT * FROM lessons WHERE group_id=? ORDER BY scheduled_at, number', gid).map(l => {
      if (d === 0 || d === 6) { w++; d = 0; } d++;
      const s = lessonSets(l);
      [...s.class, ...s.home, ...s.extra].forEach(id => inPlan.add(id));
      const e = l.kind === 'exam' ? examRow(l.id, uid) : null;
      return { id: l.id, week: w, day: d, kind: l.kind, title: l.title, scheduled_at: l.scheduled_at, opened: isOpen(l), status: l.status,
        exam: e ? { accepted: !!e.accepted_at, finished: !!e.finished_at, blocked: !!e.blocked, count: e.count } : undefined,
        sets: { class: s.class.map(row), home: s.home.map(row), extra: s.extra.map(row) } };
    });
    const other = rows.filter(r => !inPlan.has(r.pid)).map(r => row(r.pid));
    const help = Q.all('SELECT question, status, created_at FROM help_requests WHERE user_id=? AND group_id=? ORDER BY id DESC LIMIT 20', uid, gid);
    const asg = Q.all('SELECT * FROM assignments WHERE group_id=? ORDER BY due_at', gid).map(a => ({ id: a.id, title: a.title, due_at: a.due_at, problems: assignmentStatus(a, uid) }));
    return { student: st, days, other, help, assignments: asg };
  });
  // Натиҷаҳои гурӯҳ барои Excel (CSV)
  R('GET', '/api/groups/:id/export.csv', ({ user, params, res }) => {
    need(user, 'teacher'); const gid = Number(params.id); if (!ownsGroup(user, gid)) throw forbidden();
    const g = Q.get('SELECT name FROM groups WHERE id=?', gid);
    const ps = problemsAll().live.filter(p => !pvData(p.id, p.current_version).lessonOnly);
    const esc = v => { const t = String(v ?? ''); return /[",;\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
    const head = ['Шогирд', 'Логин', 'Ҳал шуд (ҳамагӣ)', ...TOPICS.map(t => t.title), 'Кӯшишҳо', ...ps.map(p => publicProblem(p.id).title)];
    const lines = [head.map(esc).join(';')];
    for (const m of members(gid)) {
      const solved = solvedSet(m.id);
      const att = Q.get("SELECT COUNT(*) c FROM submissions s JOIN gradings g ON g.submission_id=s.id WHERE s.user_id=? AND g.verdict!='SE'", m.id).c;
      lines.push([m.name, m.login, ps.filter(p => solved.has(p.id)).length, ...TOPICS.map(t => `${ps.filter(p => p.topic === t.key && solved.has(p.id)).length}/${ps.filter(p => p.topic === t.key).length}`), att,
        ...ps.map(p => solved.has(p.id) ? 'ҳал шуд' : (Q.get('SELECT 1 FROM submissions WHERE user_id=? AND problem_id=?', m.id, p.id) ? 'кӯшиш' : ''))].map(esc).join(';'));
    }
    const name = encodeURIComponent(`${g.name} — натиҷаҳо ${dushanbeDate()}.csv`);
    res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename*=UTF-8''${name}` });
    res.end('﻿' + lines.join('\r\n'));
  }, { raw: true });
  // Нест кардани гурӯҳ
  R('DELETE', '/api/groups/:id', ({ user, params }) => {
    need(user, 'teacher'); const gid = Number(params.id); if (!ownsGroup(user, gid)) throw forbidden();
    const aud = groupAudience(gid);
    Q.tx(() => {
      Q.run('DELETE FROM help_requests WHERE group_id=?', gid);
      Q.run('UPDATE submissions SET lesson_id=NULL WHERE lesson_id IN (SELECT id FROM lessons WHERE group_id=?)', gid);
      Q.run('UPDATE submissions SET assignment_id=NULL WHERE assignment_id IN (SELECT id FROM assignments WHERE group_id=?)', gid);
      Q.run('DELETE FROM groups WHERE id=?', gid);
    });
    publish(aud, { type: 'membership', group_id: gid }); return { ok: true };
  });
  R('DELETE', '/api/groups/:id/members/:uid', ({ user, params }) => {
    need(user, 'teacher'); const gid = Number(params.id); if (!ownsGroup(user, gid)) throw forbidden();
    Q.run('DELETE FROM group_members WHERE group_id=? AND user_id=?', gid, Number(params.uid)); publish([Number(params.uid)], { type: 'membership', group_id: gid }); return { ok: true };
  });

  // Дарсҳо
  R('GET', '/api/lessons/:id', ({ user, params }) => {
    need(user); const l = lessonFor(user, Number(params.id));
    if (isLocked(user, l)) throw forbidden('Ин рӯз пӯшида аст — устод онро мекушояд.');
    const steps = lessonSteps(l.id).filter(s => user.role === 'teacher' || !s.skipped).map(s => {
      if (user.role === 'teacher') return s;
      const p = { ...s.payload }; delete p.correct; delete p.explain;
      const resp = Q.get('SELECT answer, correct, created_at FROM step_responses WHERE step_id=? AND user_id=?', s.id, user.id);
      let reveal = null;
      if (resp && s.kind === 'quiz') reveal = { correct: s.payload.correct, explain: s.payload.explain };
      if (resp && s.kind === 'predict') { const o = Q.get('SELECT * FROM predict_outputs WHERE step_id=?', s.id); reveal = o ? { status: o.status, stdout: o.stdout } : null; }
      return { ...s, payload: p, response: resp, reveal, solved: s.problem ? solvedSet(user.id).has(s.problem.id) : undefined };
    });
    const g = Q.get('SELECT id, name FROM groups WHERE id=?', l.group_id);
    return { lesson: l, group: g, steps };
  });
  const lessonEvent = l => publish(groupAudience(l.group_id), { type: 'lesson', lesson_id: l.id, group_id: l.group_id });
  R('POST', '/api/lessons/:id/start', ({ user, params }) => {
    need(user, 'teacher'); const l = lessonFor(user, Number(params.id));
    Q.run("UPDATE lessons SET status='finished', ended_at=COALESCE(ended_at, strftime('%Y-%m-%dT%H:%M:%fZ','now')) WHERE group_id=? AND status='live' AND id!=?", l.group_id, l.id);
    Q.run("UPDATE lessons SET status='live', opened=1, opened_at=COALESCE(opened_at, strftime('%Y-%m-%dT%H:%M:%fZ','now')), started_at=COALESCE(started_at, strftime('%Y-%m-%dT%H:%M:%fZ','now')), ended_at=NULL WHERE id=?", l.id);
    lessonEvent(l); return { ok: true };
  });
  R('POST', '/api/lessons/:id/finish', ({ user, params }) => {
    need(user, 'teacher'); const l = lessonFor(user, Number(params.id));
    Q.run("UPDATE lessons SET status='finished', ended_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?", l.id);
    lessonEvent(l); return { ok: true };
  });
  R('PATCH', '/api/lessons/:id', ({ user, params, body }) => {
    need(user, 'teacher'); const l = lessonFor(user, Number(params.id));
    if (Array.isArray(body.order)) Q.tx(() => body.order.forEach((sid, i) => Q.run('UPDATE lesson_steps SET position=? WHERE id=? AND lesson_id=?', i + 1, Number(sid), l.id)));
    if (body.title) Q.run('UPDATE lessons SET title=? WHERE id=?', String(body.title), l.id);
    if (Array.isArray(body.homework_problem_ids)) Q.run('UPDATE lessons SET homework_problem_ids=? WHERE id=?', JSON.stringify(body.homework_problem_ids.map(Number)), l.id);
    lessonEvent(l); return { ok: true };
  });
  R('POST', '/api/steps/:id/skip', ({ user, params, body }) => {
    need(user, 'teacher'); const st = Q.get('SELECT * FROM lesson_steps WHERE id=?', Number(params.id)); if (!st) throw notFound();
    const l = lessonFor(user, st.lesson_id);
    Q.run('UPDATE lesson_steps SET skipped=? WHERE id=?', body.skipped ? 1 : 0, st.id); lessonEvent(l); return { ok: true };
  });
  const predictRuns = new Map();
  R('POST', '/api/steps/:id/respond', async ({ user, params, body }) => {
    need(user, 'student'); const st = Q.get('SELECT * FROM lesson_steps WHERE id=?', Number(params.id)); if (!st) throw notFound();
    const l = lessonFor(user, st.lesson_id); const p = J(st.payload) || {};
    const answer = String(body.answer ?? '').slice(0, 500);
    if (!answer.trim()) throw bad('Аввал ҷавоб нависед.');
    if (Q.get('SELECT 1 FROM step_responses WHERE step_id=? AND user_id=?', st.id, user.id)) throw bad('Шумо аллакай ҷавоб додаед.');
    let correct = null, reveal = null;
    if (st.kind === 'quiz') { correct = Number(answer) === p.correct ? 1 : 0; reveal = { correct: p.correct, explain: p.explain }; }
    if (st.kind === 'predict') {
      let o = Q.get('SELECT * FROM predict_outputs WHERE step_id=?', st.id);
      if (!o) {
        // Тамоми синф якбора ҷавоб медиҳад — код танҳо як бор иҷро мешавад, дигарон ҳамон натиҷаро мегиранд
        if (!predictRuns.has(st.id)) predictRuns.set(st.id, runOnce(p.code, p.input || '').finally(() => predictRuns.delete(st.id)));
        const r = await predictRuns.get(st.id);
        if (r.status === 'SE') throw new HttpError(503, 'Санҷанда ҳоло ҷавоб намедиҳад, бинобар ин натиҷаи воқеиро гирифта натавонистем. Ҷавоби шумо сабт нашуд — баъдтар дубора фиристед.', { notConfigured: r.notConfigured, steps: r.steps });
        Q.run('INSERT OR REPLACE INTO predict_outputs (step_id, status, stdout, detail) VALUES (?,?,?,?)', st.id, r.status, r.stdout ?? '', r.compile || r.detail || null);
        o = Q.get('SELECT * FROM predict_outputs WHERE step_id=?', st.id);
      }
      const norm = s => normalizeOutput(s).trim().replace(/^["«]|["»]$/g, '').toLowerCase();
      correct = norm(answer) === norm(o.stdout) ? 1 : 0;
      reveal = { status: o.status, stdout: o.stdout };
    }
    if (!Q.run('INSERT OR IGNORE INTO step_responses (step_id, user_id, answer, correct) VALUES (?,?,?,?)', st.id, user.id, answer, correct).changes) throw bad('Шумо аллакай ҷавоб додаед.');
    publish([Q.get('SELECT teacher_id FROM groups WHERE id=?', l.group_id).teacher_id], { type: 'activity', group_id: l.group_id, lesson_id: l.id });
    return { answer, correct, reveal };
  });
  R('GET', '/api/lessons/:id/board', ({ user, params }) => { need(user, 'teacher'); return boardData(lessonFor(user, Number(params.id))); });
  R('GET', '/api/lessons/:id/report', ({ user, params }) => { need(user, 'teacher'); return lessonReport(lessonFor(user, Number(params.id))); });
  R('GET', '/api/lessons/:id/votes/:step', ({ user, params }) => {
    need(user, 'teacher'); const l = lessonFor(user, Number(params.id));
    const st = Q.get('SELECT * FROM lesson_steps WHERE id=? AND lesson_id=?', Number(params.step), l.id); if (!st) throw notFound();
    const rs = Q.all('SELECT r.answer, r.correct, u.name FROM step_responses r JOIN users u ON u.id=r.user_id WHERE step_id=?', st.id);
    return { ...votes(st), responses: rs };
  });
  R('POST', '/api/lessons/:id/projector/preview', ({ user, params, body }) => { need(user, 'teacher'); return projectorContent(lessonFor(user, Number(params.id)), body); });
  R('POST', '/api/lessons/:id/projector', ({ user, params, body }) => {
    need(user, 'teacher'); const l = lessonFor(user, Number(params.id));
    const c = projectorContent(l, body);
    Q.run("INSERT INTO projector_state (lesson_id, content, updated_at) VALUES (?,?,strftime('%Y-%m-%dT%H:%M:%fZ','now')) ON CONFLICT(lesson_id) DO UPDATE SET content=excluded.content, updated_at=excluded.updated_at", l.id, JSON.stringify(c));
    publish([user.id], { type: 'projector', lesson_id: l.id }); return c;
  });
  R('GET', '/api/lessons/:id/projector', ({ user, params }) => {
    need(user, 'teacher'); const l = lessonFor(user, Number(params.id));
    const r = Q.get('SELECT content FROM projector_state WHERE lesson_id=?', l.id);
    let content = r ? J(r.content) : { kind: 'clear' };
    if (content.kind === 'votes') { const st = Q.get('SELECT * FROM lesson_steps WHERE id=?', content.step_id); if (st) content = { kind: 'votes', step_id: st.id, ...votes(st) }; }
    return { lesson: { id: l.id, title: l.title }, content };
  });

  // ───── Нақшаи курс: ҳафта → рӯз → маҷмӯаҳо (синфӣ, хонагӣ, иловагӣ) ─────
  // Рӯзро танҳо устод мекушояд (ё бо оғози дарс). То кушодан шогирд ба он даромада наметавонад.
  // Рӯз танҳо бо қарори устод кушода аст («Рӯзро кушо» ё оғози «Дарси зинда»). «Рӯзро пӯш» ҳамеша мепӯшад.
  // Имтиҳон бо вақт: аз оғоз худкор кушода мешавад, баъди анҷом — худкор тамом
  const nowMs = () => Date.now();
  // Агар устод рӯзро дастӣ кушода ё дарси зиндаро оғоз карда бошад — имтиҳон фавран кушода аст (интизории вақт нест)
  const examBefore = l => l.kind === 'exam' && !!l.exam_start && !l.opened && l.status !== 'live' && nowMs() < Date.parse(l.exam_start);
  const examEnded = l => l.kind === 'exam' && !!l.exam_end && nowMs() >= Date.parse(l.exam_end);
  const examWin = l => l.kind === 'exam' ? { exam_start: l.exam_start || null, exam_end: l.exam_end || null } : {};
  const isOpen = l => !!l.opened || (l.kind === 'exam' && !!l.exam_start && !examBefore(l));
  const isLocked = (u, l) => u.role !== 'teacher' && !isOpen(l);
  // Масъалаҳое, ки шогирд дида метавонад: аз рӯзҳои кушода ва вазифаҳои хонагии гурӯҳҳояш
  function studentAccess(uid) {
    const open = new Set(), exam = new Map(), plan = new Set();
    for (const { group_id } of Q.all("SELECT group_id FROM group_members WHERE user_id=? AND status='active'", uid)) {
      for (const l of Q.all('SELECT * FROM lessons WHERE group_id=?', group_id)) {
        const s = lessonSets(l); const ids = [...s.class, ...s.home, ...s.extra];
        ids.forEach(id => plan.add(id));
        if (l.kind === 'exam') ids.forEach(id => exam.set(id, l.id));
        if (isOpen(l)) ids.forEach(id => open.add(id));
      }
      for (const a of Q.all('SELECT problem_ids FROM assignments WHERE group_id=?', group_id)) (J(a.problem_ids) || []).forEach(id => open.add(id));
    }
    return { open, exam, plan };
  }
  const examRow = (lid, uid) => Q.get('SELECT count, blocked, last_type, accepted_at, finished_at, variant FROM exam_violations WHERE lesson_id=? AND user_id=?', lid, uid) || { count: 0, blocked: 0, accepted_at: null, finished_at: null, variant: null };
  const VARIANTS = ['class', 'home', 'extra'];
  // Сабаби огоҳӣ/блок: вайронкуниҳои охир (пас аз «Блокро бардор» шумора аз 0 сар мешавад)
  const examReasons = (lid, uid, count) => count > 0 ? Q.all('SELECT type, created_at FROM exam_events WHERE lesson_id=? AND user_id=? ORDER BY id DESC LIMIT ?', lid, uid, Math.min(count, 10)).reverse() : [];
  // Масъалаҳои имтиҳон барои шогирд: агар вариант интихоб шуда бошад — танҳо ҳамон, вагарна ҳама (сабтҳои кӯҳна)
  const examIdsFor = (sets, e) => e && VARIANTS.includes(e.variant) && sets[e.variant]?.length ? sets[e.variant] : [...sets.class, ...sets.home, ...sets.extra];
  function assertProblemAccess(u, pid) {
    if (u.role === 'teacher') return;
    const { open, exam } = studentAccess(u.id);
    if (!open.has(pid)) throw forbidden('Ин масъала ҳанӯз кушода нашудааст — устод рӯзро мекушояд.');
    const lid = exam.get(pid);
    if (lid) {
      const e = examRow(lid, u.id);
      const xl = Q.get('SELECT * FROM lessons WHERE id=?', lid);
      if (xl && examEnded(xl)) throw new HttpError(403, 'Вақти имтиҳон тамом шуд.', { finished: true, lesson_id: lid });
      if (e.blocked) throw new HttpError(403, 'Шумо аз ин имтиҳон блок шудед (3 вайронкунӣ). Ба устод муроҷиат кунед.', { blocked: true });
      if (!e.accepted_at) throw new HttpError(403, 'Аввал шартҳои имтиҳонро хонед ва қабул кунед.', { needAccept: true, lesson_id: lid });
      if (e.finished_at) throw new HttpError(403, 'Шумо ин имтиҳонро тамом кардед.', { finished: true, lesson_id: lid });
      if (xl && !e.variant) throw new HttpError(403, 'Аввал вариантро интихоб кунед (A, B ё Мураккаб).', { needVariant: true, lesson_id: lid });
      if (xl && !(lessonSets(xl)[e.variant] || []).includes(pid)) throw new HttpError(403, 'Ин масъала аз варианти дигар аст. Шумо танҳо варианти интихобкардаатонро ҳал мекунед.', { otherVariant: true, lesson_id: lid });
    }
  }
  function lessonSets(l) {
    let cls = stepIds.get(l.id);
    if (!cls) stepIds.set(l.id, cls = [...new Set(Q.all("SELECT problem_id FROM lesson_steps WHERE lesson_id=? AND kind='problem' AND skipped=0 AND problem_id IS NOT NULL ORDER BY position", l.id).map(r => r.problem_id))]);
    return { class: [...cls], home: J(l.homework_problem_ids) || [], extra: J(l.extra_problem_ids) || [] };
  }
  const titleOf = pid => { try { return publicProblem(pid).title; } catch { return '—'; } };
  function courseFor(u, gid) {
    const g = Q.get('SELECT * FROM groups WHERE id=?', gid);
    if (!g) throw notFound('Гурӯҳ ёфт нашуд.');
    if (u.role === 'teacher' ? !ownsGroup(u, gid) : !isMember(u.id, gid)) throw forbidden('Шумо дар ин гурӯҳ нестед.');
    const today = dushanbeDate();
    const solved = u.role === 'student' ? solvedSet(u.id) : null;
    const uids = u.role === 'teacher' ? members(gid).map(m => m.id) : [];
    const solvedBy = u.role === 'teacher' ? new Map(uids.map(id => [id, solvedSet(id)])) : null;
    const ls = Q.all('SELECT * FROM lessons WHERE group_id=? ORDER BY scheduled_at, number', gid);
    let w = 0, d = 0;
    const days = ls.map(l => {
      if (d === 0 || d === 6) { w++; d = 0; } d++;
      let sets = lessonSets(l);
      const myEx = u.role === 'student' && l.kind === 'exam' ? examRow(l.id, u.id) : null;
      const choices = myEx ? { class: sets.class.length, home: sets.home.length, extra: sets.extra.length } : undefined;
      if (myEx?.variant && sets[myEx.variant]?.length) sets = { class: [], home: [], extra: [], [myEx.variant]: sets[myEx.variant] };
      const count = ids => u.role === 'student'
        ? { total: ids.length, solved: ids.filter(id => solved.has(id)).length }
        : { total: ids.length, complete: uids.filter(id => ids.length && ids.every(p => solvedBy.get(id).has(p))).length, students: uids.length };
      const date = dushanbeDate(l.scheduled_at);
      const locked = isLocked(u, l);
      const all = [...sets.class, ...sets.home, ...sets.extra];
      const state = locked ? 'locked' : u.role === 'teacher' && !isOpen(l) ? 'closed' : l.status === 'live' ? 'live' : date === today ? 'today'
        : (u.role === 'student' && all.length && all.every(id => solved.has(id))) || (u.role === 'teacher' && l.status === 'finished') ? 'done'
        : date < today ? 'progress' : 'planned';
      const examStat = u.role === 'teacher' && l.kind === 'exam'
        ? Q.get('SELECT SUM(blocked) blocked, SUM(CASE WHEN count>0 AND blocked=0 THEN 1 ELSE 0 END) warned, SUM(CASE WHEN accepted_at IS NOT NULL THEN 1 ELSE 0 END) entered FROM exam_violations WHERE lesson_id=?', l.id) : null;
      return { id: l.id, number: l.number, week: w, day: d, kind: l.kind, title: l.title, topic: l.topic, scheduled_at: l.scheduled_at, status: l.status, state, locked, opened: isOpen(l), ...examWin(l),
        exam: examStat ? { blocked: examStat.blocked || 0, warned: examStat.warned || 0, entered: examStat.entered || 0 } : undefined,
        my: myEx ? { finished: !!myEx.finished_at || examEnded(l), blocked: !!myEx.blocked, variant: myEx.variant || null, choices } : undefined,
        sets: { class: count(sets.class), home: count(sets.home), extra: count(sets.extra) } };
    });
    const weeks = [];
    for (const x of days) { if (!weeks[x.week - 1]) weeks[x.week - 1] = { week: x.week, days: [] }; weeks[x.week - 1].days.push(x); }
    return { now: new Date().toISOString(), group: { id: g.id, name: g.name, lesson_time: g.lesson_time, lock_days: !!g.lock_days }, weeks, role: u.role };
  }
  R('GET', '/api/groups/:id/course', ({ user, params }) => courseFor(need(user), Number(params.id)));
  R('GET', '/api/course', ({ user }) => {
    need(user, 'student');
    const g = Q.get("SELECT group_id FROM group_members WHERE user_id=? AND status='active' ORDER BY created_at LIMIT 1", user.id);
    if (!g) throw notFound('Шумо ҳанӯз дар гурӯҳ нестед. Аз саҳифаи асосӣ ба гурӯҳ ҳамроҳ шавед.');
    return courseFor(user, g.group_id);
  });
  R('GET', '/api/lessons/:id/sets', ({ user, params }) => {
    need(user); const l = lessonFor(user, Number(params.id));
    if (user.role === 'student' && examBefore(l)) throw new HttpError(403, 'Имтиҳон ҳанӯз оғоз нашудааст.', { notStarted: true, ...examWin(l), now: new Date().toISOString(), title: l.title });
    if (isLocked(user, l)) throw forbidden('Ин рӯз ҳанӯз кушода нашудааст — устод онро мекушояд.');
    let exam;
    if (l.kind === 'exam' && user.role === 'student') {
      const e = examRow(l.id, user.id);
      if (e.blocked) throw new HttpError(403, 'Шумо аз ин имтиҳон блок шудед (3 вайронкунӣ). Танҳо устод метавонад шуморо боз кунад.', { blocked: true });
      exam = { count: e.count, max: 3, accepted: !!e.accepted_at, finished: !!e.finished_at || examEnded(l), timeUp: examEnded(l), variant: e.variant || null };
    }
    let sets = lessonSets(l);
    if (exam) {
      exam.choices = { class: sets.class.length, home: sets.home.length, extra: sets.extra.length };
      if (exam.variant && sets[exam.variant]?.length) sets = { class: [], home: [], extra: [], [exam.variant]: sets[exam.variant] };
      else if (!exam.finished) sets = { class: [], home: [], extra: [] };   // то интихоби вариант масъалаҳо пинҳон
    }
    const solved = user.role === 'student' ? solvedSet(user.id) : new Set();
    const mk = ids => ids.map(pid => ({ id: pid, title: titleOf(pid), solved: solved.has(pid) }));
    return { now: new Date().toISOString(), lesson: { id: l.id, number: l.number, title: l.title, kind: l.kind, status: l.status, group_id: l.group_id, scheduled_at: l.scheduled_at, opened: isOpen(l), ...examWin(l) },
      sets: { class: mk(sets.class), home: mk(sets.home), extra: mk(sets.extra) }, exam };
  });
  R('POST', '/api/lessons/:id/open', ({ user, params, body }) => {
    need(user, 'teacher'); const l = lessonFor(user, Number(params.id));
    Q.run('UPDATE lessons SET opened=? WHERE id=?', body.opened === false ? 0 : 1, l.id);
    if (body.opened !== false) Q.run("UPDATE lessons SET opened_at=COALESCE(opened_at, strftime('%Y-%m-%dT%H:%M:%fZ','now')) WHERE id=?", l.id);
    lessonEvent(l); return { ok: true, opened: body.opened !== false };
  });
  // Рӯзро аз нав аз рӯи нақшаи курс пур кардан (масалан, пас аз «Ба гурӯҳ деҳ»-и дарси омода)
  R('POST', '/api/lessons/:id/replan', ({ user, params }) => {
    need(user, 'teacher'); const l = lessonFor(user, Number(params.id));
    if (l.status === 'live') throw bad('Дарс ҳозир меравад. Аввал дарсро тамом кунед.');
    const i = Q.all('SELECT id FROM lessons WHERE group_id=? ORDER BY scheduled_at, number', l.group_id).findIndex(x => x.id === l.id);
    const plan = coursePlan();
    Q.tx(() => fillLesson(Q, l.id, plan[i % plan.length]));
    lessonEvent(l); return { ok: true };
  });
  // ───── Журнал (CRM) ─────
  // Ҳар рӯз: ҳозирӣ (☑) ва хол 0–5. Ҳар ҳафта: бонус. Рӯзи имтиҳон: агар устод хол нагузошта бошад — аз фоизи имтиҳон (100% → 5).
  // Фоизи ҳафта = (ҷамъи холҳо + бонус) / (5 × рӯзҳои холгузошта) × 100 (на зиёда аз 100).
  // Миёна = (Ҳ1 + Ҳ2 + …) / шумораи ҳафтаҳои холдор. Масалан, 100% ва 40% → 70%.
  // Шогирд ҷадвал ва холҳоро мебинад; шарҳҳо ва маълумоти падару модар танҳо барои устод.
  const ATT = ['present', 'late', 'absent', 'excused'];
  const CKINDS = ['auto', 'absent', 'late', 'behavior', 'other'];
  const INFO_FIELDS = ['phone', 'father_name', 'father_phone', 'mother_name', 'mother_phone', 'notes'];
  const EMPTY_INFO = Object.fromEntries(INFO_FIELDS.map(k => [k, '']));
  const infoOf = uid => Q.get(`SELECT ${INFO_FIELDS.join(', ')} FROM student_info WHERE user_id=?`, uid) || { ...EMPTY_INFO };
  function courseWeeks(gid) {
    const weeks = []; let w = 0, d = 0;
    for (const l of Q.all('SELECT * FROM lessons WHERE group_id=? ORDER BY scheduled_at, number', gid)) {
      if (d === 0 || d === 6) { w++; d = 0; } d++;   // як ҳафта = 6 рӯз (5 дарс + имтиҳон)
      (weeks[w - 1] ||= { week: w, days: [] }).days.push({ ...l, day: d });
    }
    return weeks.filter(Boolean).map(x => {
      const exam = x.days.find(l => l.kind === 'exam') || null;
      const held = !!exam && (!!exam.opened_at || !!Q.get('SELECT 1 FROM exam_violations WHERE lesson_id=? AND accepted_at IS NOT NULL', exam.id));
      const examSets = exam ? lessonSets(exam) : null;
      return { ...x, exam, held, examSets, examIds: examSets ? [...examSets.class, ...examSets.home, ...examSets.extra] : [] };
    });
  }
  function journalData(gid, teacher) {
    const weeks = courseWeeks(gid);
    const lids = weeks.flatMap(w => w.days.map(l => l.id));
    const ph = lids.map(() => '?').join(',');
    const by = (rows, k, v) => { const m = new Map(); for (const r of rows) { if (!m.has(r.user_id)) m.set(r.user_id, new Map()); m.get(r.user_id).set(r[k], r[v]); } return m; };
    const rowsIn = sql => lids.length ? Q.all(sql.replace('IN ()', `IN (${ph})`), ...lids) : [];
    const att = by(rowsIn('SELECT lesson_id, user_id, status FROM attendance WHERE lesson_id IN ()'), 'lesson_id', 'status');
    const scores = by(rowsIn('SELECT lesson_id, user_id, score FROM day_scores WHERE lesson_id IN ()'), 'lesson_id', 'score');
    const comm = teacher ? by(rowsIn('SELECT lesson_id, user_id, COUNT(*) n FROM journal_comments WHERE lesson_id IN () GROUP BY lesson_id, user_id'), 'lesson_id', 'n') : new Map();
    const bonus = by(Q.all('SELECT week, user_id, bonus FROM week_bonus WHERE group_id=?', gid), 'week', 'bonus');
    const ms = members(gid);
    // Хол дар ҳар рӯз (бо хол аз имтиҳон)
    const cells = new Map(ms.map(m => {
      const solved = solvedSet(m.id);
      return [m.id, weeks.map(w => w.days.map(l => {
        let sc = scores.get(m.id)?.get(l.id); let auto = false;
        if (sc == null && l.kind === 'exam' && w.held && w.examIds.length) {
          const e = examRow(l.id, m.id);
          if (!(isOpen(l) && !e.finished_at && !e.blocked && !examEnded(l))) { const ids = examIdsFor(w.examSets, e); sc = Math.round(((l.max_score || 5) * ids.filter(id => solved.has(id)).length) / ids.length); auto = true; }
        }
        return { id: l.id, att: att.get(m.id)?.get(l.id) || null, score: sc ?? null, auto, comments: teacher ? comm.get(m.id)?.get(l.id) || 0 : undefined };
      }))];
    }));
    // Рӯзи «холгузошта» — рӯзе, ки ҳадди ақал як шогирд хол дорад
    const graded = weeks.map((w, wi) => w.days.map((l, di) => ms.some(m => cells.get(m.id)[wi][di].score != null)));
    const students = ms.map(m => {
      const ws = weeks.map((w, wi) => {
        const days = cells.get(m.id)[wi];
        const n = graded[wi].filter(Boolean).length, b = bonus.get(m.id)?.get(w.week) || 0;
        const sum = days.reduce((a, d, di) => a + (graded[wi][di] ? d.score || 0 : 0), 0);
        const max = w.days.reduce((a, l, di) => a + (graded[wi][di] ? l.max_score || 5 : 0), 0);
        return { week: w.week, days, bonus: b, percent: n ? Math.max(0, Math.min(100, Math.round((100 * (sum + b)) / max))) : null };
      });
      const counted = ws.filter(x => x.percent != null);
      return { id: m.id, name: m.name, login: m.login, ...(teacher ? { info: infoOf(m.id) } : {}), weeks: ws,
        overall: counted.length ? Math.round(counted.reduce((a, x) => a + x.percent, 0) / counted.length) : null };
    });
    return { today: dushanbeDate(), students,
      weeks: weeks.map((w, wi) => ({ week: w.week, graded: graded[wi].filter(Boolean).length,
        days: w.days.map(l => ({ id: l.id, day: l.day, kind: l.kind, title: l.title, max: l.max_score || 5, date: dushanbeDate(l.scheduled_at) })) })) };
  }
  R('GET', '/api/groups/:id/journal', ({ user, params }) => {
    need(user, 'teacher'); const gid = Number(params.id); if (!ownsGroup(user, gid)) throw forbidden();
    return { group: Q.get('SELECT id, name FROM groups WHERE id=?', gid), role: 'teacher', ...journalData(gid, true) };
  });
  // Шогирд: ҷадвал ва холҳои гурӯҳ (бе шарҳҳо ва бе маълумоти падару модар)
  R('GET', '/api/my/journal', ({ user }) => {
    need(user, 'student');
    const g = Q.get("SELECT g.id, g.name FROM group_members m JOIN groups g ON g.id=m.group_id WHERE m.user_id=? AND m.status='active' ORDER BY m.created_at LIMIT 1", user.id);
    if (!g) throw notFound('Шумо ҳанӯз дар гурӯҳ нестед.');
    return { group: g, role: 'student', me: user.id, ...journalData(g.id, false) };
  });
  // Журнал ба Excel (.xlsx): варақи «Хулоса» ва як варақ барои ҳар ҳафта
  R('GET', '/api/groups/:id/journal.xlsx', ({ user, params, res }) => {
    need(user, 'teacher'); const gid = Number(params.id); if (!ownsGroup(user, gid)) throw forbidden();
    const g = Q.get('SELECT name FROM groups WHERE id=?', gid);
    const j = journalData(gid, true);
    const H = v => ({ v, s: 1 }), C = v => ({ v, s: 2 }), P = v => ({ v: v == null ? '–' : v / 100 * 100, s: pctStyle(v) });
    const absences = s => s.weeks.reduce((a, w) => a + w.days.filter(d => d.att === 'absent').length, 0);
    const lates = s => s.weeks.reduce((a, w) => a + w.days.filter(d => d.att === 'late').length, 0);
    const sumRows = [
      [{ v: `${g.name} — журнал`, s: 3 }], [{ v: `Сана: ${dushanbeDate()} · ${j.students.length} шогирд · фоиз = (холҳо + бонус) ÷ (5 × рӯзҳо) × 100` }], [],
      { h: 32, cells: [H('№'), H('Шогирд'), H('Логин'), ...j.weeks.map(w => H(`Ҳафтаи ${w.week}, %`)), H('Миёна, %'), H('Ғоибӣ'), H('Дермонӣ'), H('Телефони падар'), H('Телефони модар')] },
      ...j.students.map((st, i) => [C(i + 1), { v: st.name, s: 7 }, C(st.login), ...st.weeks.map(w => P(w.percent)), P(st.overall), C(absences(st)), C(lates(st)), C(st.info?.father_phone || ''), C(st.info?.mother_phone || '')]),
    ];
    const sheets = [{ name: 'Хулоса', cols: [5, 28, 14, ...j.weeks.map(() => 13), 12, 9, 10, 18, 18], rows: sumRows, merges: ['A1:H1'], freeze: [3, 4] }];
    const ATT = { present: 'Ҳ', late: 'Д', absent: 'Ғ' };
    j.weeks.forEach((w, wi) => {
      if (!w.graded && !j.students.some(st => st.weeks[wi].days.some(d => d.att))) return;
      sheets.push({ name: `Ҳафтаи ${w.week}`, cols: [5, 28, ...w.days.flatMap(() => [7, 7]), 9, 11],
        rows: [[{ v: `Ҳафтаи ${w.week} · ${w.days[0].date} – ${w.days.at(-1).date}`, s: 3 }], [{ v: 'Ҳ — ҳозир, Д — дер омад, Ғ — ғоиб; хол аз 0 то 5' }], [],
          { h: 30, cells: [H('№'), H('Шогирд'), ...w.days.flatMap(d => [H(`${d.date.slice(8)}.${d.date.slice(5, 7)} ${d.kind === 'exam' ? 'имтиҳон' : 'ҳоз.'}`), H('хол')]), H('Бонус'), H('Ҳафта, %')] },
          ...j.students.map((st, i) => { const sw = st.weeks[wi]; return [C(i + 1), { v: st.name, s: 7 }, ...sw.days.flatMap(d => [{ v: ATT[d.att] || '', s: d.att === 'absent' ? 6 : 2 }, C(d.score ?? '')]), C(sw.bonus || ''), P(sw.percent)]; })],
        freeze: [2, 4] });
    });
    const name = encodeURIComponent(`${g.name} — журнал ${dushanbeDate()}.xlsx`);
    res.writeHead(200, { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': `attachment; filename*=UTF-8''${name}` });
    res.end(buildXlsx(sheets));
  }, { raw: true });
  // Ҳисоботи ҳафта барои волидон: ҳозирӣ, хол ва шарҳҳои ҳар рӯз
  R('GET', '/api/groups/:id/parent-note/:uid', ({ user, params, query }) => {
    need(user, 'teacher'); const gid = Number(params.id), uid = Number(params.uid); if (!ownsGroup(user, gid) || !isMember(uid, gid)) throw forbidden();
    const j = journalData(gid, true); const st = j.students.find(x => x.id === uid); if (!st) throw notFound('Шогирд ёфт нашуд.');
    const wi = Math.max(0, Math.min(j.weeks.length - 1, query.week ? Number(query.week) - 1 : (() => { let k = 0; j.weeks.forEach((w, i) => { if (w.graded) k = i; }); return k; })()));
    const w = j.weeks[wi], sw = st.weeks[wi];
    const days = w.days.map((d, di) => ({ ...d, att: sw.days[di].att, score: sw.days[di].score,
      comments: Q.all('SELECT kind, text, late_min FROM journal_comments WHERE lesson_id=? AND user_id=? ORDER BY id', d.id, uid) }));
    const g = Q.get('SELECT name FROM groups WHERE id=?', gid);
    const solvedWeek = Q.get(`SELECT COUNT(DISTINCT s.problem_id) c FROM submissions s JOIN gradings gr ON gr.submission_id=s.id WHERE s.user_id=? AND gr.verdict='AC' AND s.created_at>=? AND s.created_at<?`,
      uid, localToUtcIso(w.days[0].date), localToUtcIso(w.days.at(-1).date, '23:59')).c;
    return { group: g.name, teacher: user.name, student: { id: st.id, name: st.name }, info: st.info, week: w.week, weeks: j.weeks.length,
      days, bonus: sw.bonus, percent: sw.percent, overall: st.overall, solved: solvedWeek };
  });
  // Танзимоти шаҳодатнома: мӯҳри марказ, имзо, номҳои ивазшуда (танҳо устод менависад)
  const certOf = tid => { const r = Q.get('SELECT cert FROM teacher_settings WHERE user_id=?', tid); return r ? J(r.cert) || {} : {}; };
  const IMG = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
  R('GET', '/api/teacher/cert', ({ user }) => { need(user, 'teacher'); return certOf(user.id); });
  R('PUT', '/api/teacher/cert', ({ user, body }) => {
    need(user, 'teacher');
    const cur = certOf(user.id), out = { ...cur };
    for (const k of ['stamp', 'signature']) if (k in body) {
      const v = body[k]; if (v === null || v === '') { delete out[k]; continue; }
      if (typeof v !== 'string' || !IMG.test(v) || v.length > 700_000) throw bad('Сурат бояд PNG ё JPG ва хурдтар аз 500 КБ бошад.');
      out[k] = v;
    }
    for (const k of ['center', 'teacher']) if (k in body) { const v = String(body[k] || '').trim().slice(0, 120); if (v) out[k] = v; else delete out[k]; }
    if (body.names && typeof body.names === 'object') {
      out.names = { ...(cur.names || {}) };
      for (const [id, n] of Object.entries(body.names)) { const v = String(n || '').trim().slice(0, 80); if (!teacherSeesUser(user, Number(id))) continue; if (v) out.names[id] = v; else delete out.names[id]; }
    }
    Q.run('INSERT INTO teacher_settings (user_id, cert) VALUES (?,?) ON CONFLICT(user_id) DO UPDATE SET cert=excluded.cert', user.id, JSON.stringify(out));
    return out;
  });
  // Устод: рӯйхати кодҳои якхела ва қарор (ok — мустақил, copied — нусхабардорӣ)
  const copyView = f => {
    const nm = id => Q.get('SELECT id, name, login FROM users WHERE id=?', id);
    const sub = id => Q.get('SELECT s.id, s.user_id, s.created_at, s.number, g.verdict FROM submissions s LEFT JOIN gradings g ON g.submission_id=s.id WHERE s.id=?', id);
    const a = sub(f.sub_a), b = sub(f.sub_b);
    return { id: f.id, kind: f.kind, status: f.status, exam: !!f.exam_lesson, exam_lesson: f.exam_lesson, created_at: f.created_at, problem: { id: f.problem_id, title: titleOf(f.problem_id) },
      group: Q.get('SELECT id, name FROM groups WHERE id=?', f.group_id), first: { ...nm(a?.user_id), sub: a }, second: { ...nm(b?.user_id), sub: b } };
  };
  R('GET', '/api/teacher/copies', ({ user, query }) => {
    need(user, 'teacher');
    const st = ['new', 'ok', 'copied'].includes(query.status) ? query.status : null;
    const rows = Q.all(`SELECT * FROM copy_flags WHERE teacher_id=? ${st ? 'AND status=?' : ''} ORDER BY (status='new') DESC, exam_lesson IS NULL, id DESC LIMIT 200`, ...(st ? [user.id, st] : [user.id]));
    return { items: rows.map(copyView), counts: Object.fromEntries(['new', 'ok', 'copied'].map(k => [k, Q.get('SELECT COUNT(*) c FROM copy_flags WHERE teacher_id=? AND status=?', user.id, k).c])) };
  });
  R('GET', '/api/copies/:id', ({ user, params }) => {
    need(user, 'teacher'); const f = Q.get('SELECT * FROM copy_flags WHERE id=? AND teacher_id=?', Number(params.id), user.id); if (!f) throw notFound();
    const v = copyView(f);
    v.first.code = Q.get('SELECT code FROM submissions WHERE id=?', f.sub_a)?.code || '';
    v.second.code = Q.get('SELECT code FROM submissions WHERE id=?', f.sub_b)?.code || '';
    return v;
  });
  R('POST', '/api/copies/:id', ({ user, params, body }) => {
    need(user, 'teacher'); const f = Q.get('SELECT * FROM copy_flags WHERE id=? AND teacher_id=?', Number(params.id), user.id); if (!f) throw notFound();
    const st = ['new', 'ok', 'copied'].includes(body.status) ? body.status : 'ok';
    Q.run('UPDATE copy_flags SET status=? WHERE id=?', st, f.id);
    publish([user.id], { type: 'copy', id: f.id });
    return { ok: true, status: st };
  });
  // Telegram-и устод
  R('GET', '/api/teacher/telegram', async ({ user }) => {
    need(user, 'teacher');
    const r = Q.get('SELECT tg_chat FROM teacher_settings WHERE user_id=?', user.id);
    return { on: telegramOn(), bot: await botUsername(), linked: !!r?.tg_chat, canSetup: isMainTeacher(user) && !tokenFromEnv() };
  });
  // Устоди асосӣ (на ҳамкоре, ки дар сайт сохта шудааст) токени ботро дар профил мегузорад
  const isMainTeacher = u => u.role === 'teacher' && !Q.get('SELECT 1 FROM teacher_links WHERE teacher_id=?', u.id);
  { const t = Q.get("SELECT value FROM meta WHERE key='tg_token'")?.value; if (t) setDbToken(t); }
  R('PUT', '/api/teacher/telegram/token', async ({ user, body }) => {
    need(user, 'teacher'); if (!isMainTeacher(user) || tokenFromEnv()) throw forbidden();
    const t = String(body.token || '').trim();
    if (!/^\d{5,}:[\w-]{30,}$/.test(t)) throw bad('Токен нодуруст аст. Онро аз @BotFather пурра нусха кунед (рақамҳо, «:» ва ҳарфҳо).');
    const prev = Q.get("SELECT value FROM meta WHERE key='tg_token'")?.value || '';
    setDbToken(t); const name = await botUsername();
    if (!name) { setDbToken(prev); throw bad('Telegram ин токенро қабул накард. Аз @BotFather аз нав нусха кунед.'); }
    Q.run("INSERT INTO meta (key, value) VALUES ('tg_token', ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", t);
    startTelegramPolling(onTgLink);
    return { ok: true, bot: name };
  });
  R('POST', '/api/teacher/telegram/link', async ({ user }) => {
    need(user, 'teacher');
    if (!telegramOn()) throw bad('Telegram ҳанӯз танзим нашудааст (TELEGRAM_BOT_TOKEN дар Render).');
    const code = token(6);
    Q.run(`INSERT INTO teacher_settings (user_id, tg_code) VALUES (?,?) ON CONFLICT(user_id) DO UPDATE SET tg_code=excluded.tg_code`, user.id, code);
    return { url: `https://t.me/${await botUsername()}?start=${code}` };
  });
  R('POST', '/api/teacher/telegram/test', async ({ user }) => {
    need(user, 'teacher'); const chat = tgChat(user.id); if (!chat) throw bad('Telegram пайваст нашудааст.');
    const ok = await sendTelegram(chat, '✅ Санҷиш: хабарҳои ILMSPACE CodeLab ба ин ҷо меоянд.');
    if (!ok) throw bad('Паём нарафт. Боз кӯшиш кунед.');
    return { ok: true };
  });
  R('DELETE', '/api/teacher/telegram', ({ user }) => { need(user, 'teacher'); Q.run('UPDATE teacher_settings SET tg_chat=NULL, tg_code=NULL WHERE user_id=?', user.id); return { ok: true }; });
  const onTgLink = (code, chatId) => {
    const pr = Q.get('SELECT user_id FROM parent_tg WHERE tg_code=?', code);
    if (pr) { Q.run('UPDATE parent_tg SET tg_chat=?, tg_code=NULL WHERE user_id=?', chatId, pr.user_id); publish([pr.user_id], { type: 'telegram', linked: true }); return true; }
    const r = Q.get('SELECT user_id FROM teacher_settings WHERE tg_code=?', code); if (!r) return false;
    Q.run('UPDATE teacher_settings SET tg_chat=?, tg_code=NULL WHERE user_id=?', chatId, r.user_id);
    publish([r.user_id], { type: 'telegram', linked: true });
    return true;
  };
  startTelegramPolling(onTgLink);
  // Фикри шогирд дар бораи дарс: 1 😟, 2 😐, 3 😀
  R('POST', '/api/lessons/:id/feedback', ({ user, params, body }) => {
    need(user, 'student'); const l = lessonFor(user, Number(params.id));
    if (!isOpen(l)) throw forbidden('Ин дарс ҳанӯз кушода нашудааст.');
    const mood = Number(body.mood); if (![1, 2, 3].includes(mood)) throw bad('Як эмодзиро интихоб кунед.');
    const text = String(body.text || '').trim().slice(0, 500);
    Q.run(`INSERT INTO lesson_feedback (lesson_id, user_id, mood, text) VALUES (?,?,?,?)
      ON CONFLICT(lesson_id, user_id) DO UPDATE SET mood=excluded.mood, text=excluded.text, created_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')`, l.id, user.id, mood, text);
    const t = Q.get('SELECT teacher_id FROM groups WHERE id=?', l.group_id);
    publish([t.teacher_id], { type: 'feedback', lesson_id: l.id, group_id: l.group_id });
    return { ok: true, mood, text };
  });
  const feedbackSummary = lid => {
    const rows = Q.all('SELECT f.mood, f.text, f.created_at, u.name FROM lesson_feedback f JOIN users u ON u.id=f.user_id WHERE f.lesson_id=? ORDER BY f.created_at DESC', lid);
    return { count: rows.length, good: rows.filter(r => r.mood === 3).length, ok: rows.filter(r => r.mood === 2).length, bad: rows.filter(r => r.mood === 1).length,
      comments: rows.filter(r => r.text).map(r => ({ mood: r.mood, text: r.text, name: r.name, at: r.created_at })) };
  };
  R('GET', '/api/lessons/:id/feedback', ({ user, params }) => {
    need(user); const l = lessonFor(user, Number(params.id));
    if (user.role === 'student') { const r = Q.get('SELECT mood, text FROM lesson_feedback WHERE lesson_id=? AND user_id=?', l.id, user.id); return { mine: r || null }; }
    return feedbackSummary(l.id);
  });
  const journalEvent = gid => { const t = Q.get('SELECT teacher_id FROM groups WHERE id=?', gid); publish([t.teacher_id, ...members(gid).map(m => m.id)], { type: 'journal', group_id: gid }); };
  // «Кӣ қафо мондааст»: шогирдоне, ки 2+ рӯз кор накардаанд, вазифаи хонагиашон боқӣ мондааст,
  // миёнаашон паст аст ё ғоибӣ доранд. Танҳо барои устод.
  R('GET', '/api/teacher/risk', ({ user }) => {
    need(user, 'teacher');
    const today = dushanbeDate(), now = Date.now(), out = [];
    for (const g of Q.all('SELECT id, name FROM groups WHERE teacher_id=? ORDER BY id', user.id)) {
      const ls = Q.all('SELECT * FROM lessons WHERE group_id=? ORDER BY scheduled_at, number', g.id);
      const opened = ls.filter(l => l.opened_at || l.opened);
      if (!opened.length) continue;
      const pastHome = opened.filter(l => l.kind !== 'exam' && dushanbeDate(l.scheduled_at) < today).flatMap(l => lessonSets(l).home);
      const j = journalData(g.id, true);
      for (const m of members(g.id)) {
        const reasons = [];
        const last = Q.get(`SELECT MAX(t) t FROM (SELECT MAX(created_at) t FROM submissions WHERE user_id=? UNION ALL SELECT MAX(updated_at) FROM drafts WHERE user_id=?)`, m.id, m.id)?.t;
        const days = last ? Math.floor((now - Date.parse(last)) / 86400000) : null;
        if (days === null) reasons.push({ kind: 'never', level: 2, text: 'Ҳанӯз ягон масъала накушодааст' });
        else if (days >= 2) reasons.push({ kind: 'inactive', level: days >= 4 ? 2 : 1, text: `${days} рӯз кор накардааст`, n: days });
        const solved = solvedSet(m.id);
        const left = pastHome.filter(id => !solved.has(id)).length;
        if (left >= 3) reasons.push({ kind: 'homework', level: left >= 10 ? 2 : 1, text: `Вазифаи хонагӣ: ${left} масъала ҳал нашуд`, n: left });
        const js = j.students.find(x => x.id === m.id);
        if (js?.overall != null && js.overall < 50) reasons.push({ kind: 'score', level: js.overall < 30 ? 2 : 1, text: `Миёна ${js.overall}%`, n: js.overall });
        const abs = Q.get(`SELECT COUNT(*) c FROM attendance a JOIN lessons l ON l.id=a.lesson_id WHERE a.user_id=? AND l.group_id=? AND a.status='absent'`, m.id, g.id).c;
        if (abs >= 2) reasons.push({ kind: 'absent', level: abs >= 4 ? 2 : 1, text: `${abs} ғоибӣ`, n: abs });
        if (reasons.length) out.push({ group_id: g.id, group_name: g.name, user_id: m.id, name: m.name, login: m.login, last_active: last || null, reasons,
          score: reasons.reduce((a, r) => a + r.level, 0) });
      }
    }
    out.sort((a, b) => b.score - a.score || byName(a, b));
    return { students: out };
  });
  // Ҳозирӣ: як шогирд (present | late | absent | excused | null)
  R('PUT', '/api/lessons/:id/attendance', ({ user, params, body }) => {
    need(user, 'teacher'); const l = lessonFor(user, Number(params.id));
    const uid = Number(body.user_id); if (!isMember(uid, l.group_id)) throw bad('Ин шогирд дар гурӯҳ нест.');
    const st = body.status == null || body.status === '' ? null : String(body.status);
    if (st && !ATT.includes(st)) throw bad('Ҳолати ҳозирӣ нодуруст аст.');
    if (st) Q.run(`INSERT INTO attendance (lesson_id, user_id, status) VALUES (?,?,?)
      ON CONFLICT(lesson_id, user_id) DO UPDATE SET status=excluded.status, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')`, l.id, uid, st);
    else Q.run('DELETE FROM attendance WHERE lesson_id=? AND user_id=?', l.id, uid);
    notifyParents(l.id, uid);
    journalEvent(l.group_id); return { ok: true, status: st };
  });
  // Ҳамаро «омад» қайд кардан (status: null — ҳамаро тоза кардан)
  R('POST', '/api/lessons/:id/attendance/all', ({ user, params, body }) => {
    need(user, 'teacher'); const l = lessonFor(user, Number(params.id));
    if (body.status === null) { Q.run('DELETE FROM attendance WHERE lesson_id=?', l.id); journalEvent(l.group_id); return { ok: true }; }
    const st = ATT.includes(body.status) ? body.status : 'present';
    let n = 0;
    Q.tx(() => { for (const m of members(l.group_id)) { const c = Number(Q.run('INSERT OR IGNORE INTO attendance (lesson_id, user_id, status) VALUES (?,?,?)', l.id, m.id, st).changes); n += c; if (c) notifyParents(l.id, m.id); } });
    journalEvent(l.group_id); return { ok: true, marked: n };
  });
  // Холи рӯз 0–5 (null — тоза)
  // Холи ҳадди аксари рӯз (масалан, имтиҳон аз 15)
  R('PUT', '/api/lessons/:id/max-score', ({ user, params, body }) => {
    need(user, 'teacher'); const l = lessonFor(user, Number(params.id));
    const mx = Number(body.max); if (!Number.isInteger(mx) || mx < 1 || mx > 100) throw bad('Холи ҳадди аксар бояд аз 1 то 100 бошад.');
    const over = Q.get('SELECT MAX(score) m FROM day_scores WHERE lesson_id=?', l.id).m;
    if (over != null && over > mx) throw bad(`Аллакай холи ${over} гузошта шудааст — ҳадди аксар аз ${over} кам буда наметавонад.`);
    Q.run('UPDATE lessons SET max_score=? WHERE id=?', mx === 5 ? null : mx, l.id);
    journalEvent(l.group_id); return { ok: true, max: mx };
  });
  R('PUT', '/api/lessons/:id/score', ({ user, params, body }) => {
    need(user, 'teacher'); const l = lessonFor(user, Number(params.id));
    const uid = Number(body.user_id); if (!isMember(uid, l.group_id)) throw bad('Ин шогирд дар гурӯҳ нест.');
    if (body.score == null || body.score === '') Q.run('DELETE FROM day_scores WHERE lesson_id=? AND user_id=?', l.id, uid);
    else {
      const mx = l.max_score || 5; const sc = Number(body.score); if (!Number.isInteger(sc) || sc < 0 || sc > mx) throw bad(`Хол бояд аз 0 то ${mx} бошад.`);
      Q.run('INSERT INTO day_scores (lesson_id, user_id, score) VALUES (?,?,?) ON CONFLICT(lesson_id, user_id) DO UPDATE SET score=excluded.score', l.id, uid, sc);
      // Шогирде, ки хол гирифт, дар дарс буд — агар ҳозирӣ ҳанӯз қайд нашуда бошад, «омад» мегузорем
      Q.run("INSERT OR IGNORE INTO attendance (lesson_id, user_id, status) VALUES (?,?,'present')", l.id, uid);
      notifyParents(l.id, uid);
    }
    journalEvent(l.group_id); return { ok: true };
  });
  // Бонуси ҳафта
  R('PUT', '/api/groups/:id/bonus', ({ user, params, body }) => {
    need(user, 'teacher'); const gid = Number(params.id); if (!ownsGroup(user, gid)) throw forbidden();
    const uid = Number(body.user_id), week = Number(body.week), b = Number(body.bonus) || 0;
    if (!isMember(uid, gid)) throw bad('Ин шогирд дар гурӯҳ нест.');
    if (!Number.isInteger(week) || week < 1 || week > 60) throw bad('Ҳафта нодуруст аст.');
    if (!Number.isInteger(b) || b < -30 || b > 30) throw bad('Бонус бояд аз −30 то 30 бошад.');
    Q.run('INSERT INTO week_bonus (group_id, week, user_id, bonus) VALUES (?,?,?,?) ON CONFLICT(group_id, week, user_id) DO UPDATE SET bonus=excluded.bonus', gid, week, uid, b);
    journalEvent(gid); return { ok: true };
  });
  // Шарҳҳои устод ба шогирд дар як рӯз (ғоибӣ, дермонӣ, рафтор…) — танҳо устод мебинад
  R('GET', '/api/lessons/:id/jcomments', ({ user, params, query }) => {
    need(user, 'teacher'); const l = lessonFor(user, Number(params.id));
    return Q.all('SELECT c.id, c.kind, c.text, c.late_min, c.created_at, u.name author FROM journal_comments c JOIN users u ON u.id=c.author_id WHERE c.lesson_id=? AND c.user_id=? ORDER BY c.id', l.id, Number(query.user_id));
  });
  R('POST', '/api/lessons/:id/jcomments', ({ user, params, body }) => {
    need(user, 'teacher'); const l = lessonFor(user, Number(params.id));
    const uid = Number(body.user_id); if (!isMember(uid, l.group_id)) throw bad('Ин шогирд дар гурӯҳ нест.');
    const kind = CKINDS.includes(body.kind) ? body.kind : 'other';
    const text = String(body.text || '').trim().slice(0, 1000);
    const late = body.late_min === '' || body.late_min == null ? null : Math.max(0, Math.min(600, Math.round(Number(body.late_min) || 0)));
    if (!text && late == null) throw bad('Шарҳ ё дақиқаи дермониро нависед.');
    Q.run('INSERT INTO journal_comments (lesson_id, user_id, author_id, kind, text, late_min) VALUES (?,?,?,?,?,?)', l.id, uid, user.id, kind, text, late);
    if (late != null && late > 0) Q.run(`INSERT INTO attendance (lesson_id, user_id, status) VALUES (?,?,'late') ON CONFLICT(lesson_id, user_id) DO UPDATE SET status='late'`, l.id, uid);
    if (kind === 'absent') Q.run(`INSERT INTO attendance (lesson_id, user_id, status) VALUES (?,?,'absent') ON CONFLICT(lesson_id, user_id) DO UPDATE SET status='absent'`, l.id, uid);
    if ((late != null && late > 0) || kind === 'absent') notifyParents(l.id, uid);
    journalEvent(l.group_id); return { ok: true };
  });
  R('DELETE', '/api/jcomments/:id', ({ user, params }) => {
    need(user, 'teacher');
    const c = Q.get('SELECT c.id, l.group_id FROM journal_comments c JOIN lessons l ON l.id=c.lesson_id WHERE c.id=?', Number(params.id));
    if (!c || !ownsGroup(user, c.group_id)) throw notFound();
    Q.run('DELETE FROM journal_comments WHERE id=?', c.id); journalEvent(c.group_id); return { ok: true };
  });
  // Маълумоти шогирд (телефонҳо, падар ва модар) — танҳо устод
  R('PUT', '/api/students/:uid/info', ({ user, params, body }) => {
    need(user, 'teacher'); const uid = Number(params.uid); if (!teacherSeesUser(user, uid)) throw forbidden();
    const v = Object.fromEntries(INFO_FIELDS.map(k => [k, String(body[k] ?? '').trim().slice(0, k === 'notes' ? 2000 : 120)]));
    Q.run(`INSERT INTO student_info (user_id, ${INFO_FIELDS.join(', ')}) VALUES (?, ${INFO_FIELDS.map(() => '?').join(', ')})
      ON CONFLICT(user_id) DO UPDATE SET ${INFO_FIELDS.map(k => `${k}=excluded.${k}`).join(', ')}, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')`, uid, ...INFO_FIELDS.map(k => v[k]));
    return { ok: true, info: v };
  });
  // Имтиҳон: вайронкунӣ (нусхабардорӣ, рафтан ба равзанаи дигар). 3 → блоки худкор.
  R('POST', '/api/lessons/:id/violation', ({ user, params, body }) => {
    need(user, 'student'); const l = lessonFor(user, Number(params.id));
    if (l.kind !== 'exam') throw bad('Ин имтиҳон нест.');
    const prev = Q.get('SELECT * FROM exam_violations WHERE lesson_id=? AND user_id=?', l.id, user.id);
    if (prev?.blocked) return { count: prev.count, blocked: true };
    if (!prev?.accepted_at || prev.finished_at) return { count: prev?.count || 0, blocked: false, ignored: true }; // ҳанӯз ворид нашудааст ё тамом кард
    const lastEv = Q.get('SELECT created_at FROM exam_events WHERE lesson_id=? AND user_id=? ORDER BY id DESC LIMIT 1', l.id, user.id);
    if (lastEv && Date.now() - Date.parse(lastEv.created_at) < 1000) return { count: prev.count, blocked: false, ignored: true }; // як амал (масалан, blur + visibilitychange) — як вайронкунӣ
    const type = String(body.type || 'other').slice(0, 20);
    Q.run(`INSERT INTO exam_violations (lesson_id, user_id, count, last_type) VALUES (?,?,1,?)
      ON CONFLICT(lesson_id, user_id) DO UPDATE SET count=count+1, last_type=excluded.last_type, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')`, l.id, user.id, type);
    Q.run('INSERT INTO exam_events (lesson_id, user_id, type) VALUES (?,?,?)', l.id, user.id, type);
    const r = Q.get('SELECT count FROM exam_violations WHERE lesson_id=? AND user_id=?', l.id, user.id);
    const blocked = r.count >= 3;
    if (blocked) Q.run('UPDATE exam_violations SET blocked=1 WHERE lesson_id=? AND user_id=?', l.id, user.id);
    publish([Q.get('SELECT teacher_id FROM groups WHERE id=?', l.group_id).teacher_id], { type: 'exam', lesson_id: l.id, group_id: l.group_id, user_id: user.id, name: user.name, count: r.count, blocked, vtype: type, lesson_title: l.title });
    return { count: r.count, blocked };
  });
  // Шогирд шартҳои имтиҳонро хонд ва қабул кард — баъд масъалаҳо кушода мешаванд
  R('POST', '/api/lessons/:id/exam/accept', ({ user, params, body }) => {
    need(user, 'student'); const l = lessonFor(user, Number(params.id));
    if (l.kind !== 'exam') throw bad('Ин имтиҳон нест.');
    if (examBefore(l)) throw forbidden('Имтиҳон ҳанӯз оғоз нашудааст.');
    if (examEnded(l)) throw forbidden('Вақти имтиҳон тамом шуд.');
    if (isLocked(user, l)) throw forbidden('Ин рӯз ҳанӯз кушода нашудааст — устод онро мекушояд.');
    const e = examRow(l.id, user.id);
    if (e.blocked) throw new HttpError(403, 'Шумо аз ин имтиҳон блок шудед. Танҳо устод метавонад шуморо боз кунад.', { blocked: true });
    if (e.finished_at) throw forbidden('Шумо ин имтиҳонро тамом кардед.');
    // Вариант (A, B ё Мураккаб) — як бор интихоб мешавад ва дигар иваз намешавад
    const sets = lessonSets(l);
    const want = VARIANTS.includes(body?.variant) && sets[body.variant].length ? body.variant : null;
    if (!want && !e.variant) throw bad('Вариантро интихоб кунед: A, B ё Мураккаб.');
    Q.run(`INSERT INTO exam_violations (lesson_id, user_id, count, accepted_at, variant) VALUES (?,?,0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),?)
      ON CONFLICT(lesson_id, user_id) DO UPDATE SET accepted_at=COALESCE(accepted_at, excluded.accepted_at), variant=COALESCE(variant, excluded.variant)`, l.id, user.id, want);
    const variant = examRow(l.id, user.id).variant;
    publish([Q.get('SELECT teacher_id FROM groups WHERE id=?', l.group_id).teacher_id], { type: 'exam', lesson_id: l.id, group_id: l.group_id, user_id: user.id, name: user.name, accepted: true, variant });
    return { ok: true, variant };
  });
  // Шогирд имтиҳонро худаш тамом кард — баъд аз ин назорат қатъ мешавад ва масъалаҳо баста мешаванд
  R('POST', '/api/lessons/:id/exam/finish', ({ user, params }) => {
    need(user, 'student'); const l = lessonFor(user, Number(params.id));
    if (l.kind !== 'exam') throw bad('Ин имтиҳон нест.');
    const e = examRow(l.id, user.id);
    if (!e.accepted_at) throw bad('Шумо ҳанӯз ба имтиҳон ворид нашудаед.');
    Q.run("UPDATE exam_violations SET finished_at=COALESCE(finished_at, strftime('%Y-%m-%dT%H:%M:%fZ','now')) WHERE lesson_id=? AND user_id=?", l.id, user.id);
    const ids = examIdsFor(lessonSets(l), e); const sv = solvedSet(user.id); const solved = ids.filter(id => sv.has(id)).length;
    publish([Q.get('SELECT teacher_id FROM groups WHERE id=?', l.group_id).teacher_id], { type: 'exam', lesson_id: l.id, group_id: l.group_id, user_id: user.id, name: user.name, finished: true,
      points: solved * 10, max: ids.length * 10, percent: ids.length ? Math.round((100 * solved) / ids.length) : 0 });
    return { ok: true };
  });
  R('GET', '/api/lessons/:id/exam', ({ user, params }) => {
    need(user, 'teacher'); const l = lessonFor(user, Number(params.id));
    const s = lessonSets(l);
    return members(l.group_id).map(m => {
      const e = examRow(l.id, m.id); const ids = examIdsFor(s, e); const sv = solvedSet(m.id); const solved = ids.filter(id => sv.has(id)).length;
      return { user: m, variant: e.variant || null, reasons: examReasons(l.id, m.id, e.count), count: e.count, blocked: !!e.blocked, last_type: e.last_type || null, accepted_at: e.accepted_at || null, finished_at: e.finished_at || null,
        solved, total: ids.length, points: solved * 10, max: ids.length * 10, percent: ids.length ? Math.round((100 * solved) / ids.length) : 0 };
    });
  });
  // Устод вақти имтиҳонро мегузорад: { start: 'HH:MM', end: 'HH:MM', date?: 'YYYY-MM-DD' } ё { clear: true }
  R('PUT', '/api/lessons/:id/exam-time', ({ user, params, body }) => {
    need(user, 'teacher'); const l = lessonFor(user, Number(params.id));
    if (l.kind !== 'exam') throw bad('Ин рӯз имтиҳон нест.');
    if (body.clear) { Q.run('UPDATE lessons SET exam_start=NULL, exam_end=NULL WHERE id=?', l.id); lessonEvent(l); return { exam_start: null, exam_end: null }; }
    const hm = /^([01]\d|2[0-3]):[0-5]\d$/;
    if (!hm.test(String(body.start || '')) || !hm.test(String(body.end || ''))) throw bad('Вақти оғоз ва анҷомро дар шакли СС:ДД нависед (масалан, 14:00 ва 16:00).');
    const date = /^\d{4}-\d{2}-\d{2}$/.test(body.date || '') ? body.date : dushanbeDate(l.scheduled_at);
    const start = localToUtcIso(date, body.start), end = localToUtcIso(date, body.end);
    if (Date.parse(end) <= Date.parse(start)) throw bad('Вақти анҷом бояд баъд аз оғоз бошад.');
    if (Date.parse(end) - Date.parse(start) > 12 * 3600000) throw bad('Имтиҳон аз 12 соат дароз буда наметавонад.');
    Q.run('UPDATE lessons SET exam_start=?, exam_end=? WHERE id=?', start, end, l.id);
    // Вақти оянда гузошта шуд — рӯз то оғоз пӯшида мемонад ва дар вақташ худкор кушода мешавад
    if (Date.parse(start) > Date.now() && l.status !== 'live') Q.run('UPDATE lessons SET opened=0 WHERE id=?', l.id);
    lessonEvent(l);
    return { exam_start: start, exam_end: end };
  });
  R('POST', '/api/lessons/:id/unblock', ({ user, params, body }) => {
    need(user, 'teacher'); const l = lessonFor(user, Number(params.id));
    Q.run('UPDATE exam_violations SET count=0, blocked=0, finished_at=NULL WHERE lesson_id=? AND user_id=?', l.id, Number(body.user_id));
    publish([Number(body.user_id)], { type: 'lesson', lesson_id: l.id, group_id: l.group_id, unblocked: true });
    publish([user.id], { type: 'exam', lesson_id: l.id, group_id: l.group_id, user_id: Number(body.user_id), unblocked: true });
    return { ok: true };
  });
  R('PUT', '/api/lessons/:id/sets', ({ user, params, body }) => {
    need(user, 'teacher'); const l = lessonFor(user, Number(params.id));
    const valid = a => (Array.isArray(a) ? a : []).map(Number).filter(id => Q.get('SELECT 1 FROM problems WHERE id=? AND current_version>0', id));
    Q.tx(() => {
      if (body.class) {
        const want = valid(body.class);
        const cur = Q.all("SELECT id, problem_id FROM lesson_steps WHERE lesson_id=? AND kind='problem'", l.id);
        for (const st of cur) if (!want.includes(st.problem_id)) Q.run('DELETE FROM lesson_steps WHERE id=?', st.id);
        let pos = Q.get('SELECT COALESCE(MAX(position),0) m FROM lesson_steps WHERE lesson_id=?', l.id).m;
        for (const pid of want) if (!cur.some(c => c.problem_id === pid))
          Q.run("INSERT INTO lesson_steps (lesson_id, position, kind, title, problem_id) VALUES (?,?,'problem',?,?)", l.id, ++pos, l.kind === 'exam' ? 'Имтиҳон' : 'Масъалаи синфӣ', pid);
      }
      if (body.home) Q.run('UPDATE lessons SET homework_problem_ids=? WHERE id=?', JSON.stringify(valid(body.home)), l.id);
      if (body.extra) Q.run('UPDATE lessons SET extra_problem_ids=? WHERE id=?', JSON.stringify(valid(body.extra)), l.id);
    });
    lessonEvent(l); return { ok: true };
  });

  // Қолабҳои дарс
  R('GET', '/api/templates', ({ user }) => { need(user, 'teacher'); return Q.all('SELECT * FROM lesson_templates WHERE owner_id=? OR owner_id IS NULL ORDER BY id', user.id).map(t => ({ ...t, steps: J(t.steps) })); });
  R('GET', '/api/templates/:id', ({ user, params }) => { need(user, 'teacher'); const t = Q.get('SELECT * FROM lesson_templates WHERE id=? AND owner_id=?', Number(params.id), user.id); if (!t) throw notFound(); return { ...t, steps: J(t.steps) }; });
  R('PUT', '/api/templates/:id', ({ user, params, body }) => {
    need(user, 'teacher'); const t = Q.get('SELECT * FROM lesson_templates WHERE id=? AND owner_id=?', Number(params.id), user.id); if (!t) throw notFound();
    const steps = validateSteps(body.steps);
    Q.run("UPDATE lesson_templates SET title=?, topic=?, steps=?, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?", String(body.title || t.title), String(body.topic || t.topic), JSON.stringify(steps), t.id);
    return { ok: true };
  });
  R('POST', '/api/templates/:id/copy', ({ user, params, body }) => {
    need(user, 'teacher'); const t = Q.get('SELECT * FROM lesson_templates WHERE id=? AND owner_id=?', Number(params.id), user.id); if (!t) throw notFound();
    const id = Number(Q.run('INSERT INTO lesson_templates (owner_id, title, topic, steps) VALUES (?,?,?,?)', user.id, String(body.title || t.title + ' (нусха)'), String(body.topic || t.topic), t.steps).lastInsertRowid);
    return { id };
  });
  R('POST', '/api/templates/:id/assign', ({ user, params, body }) => {
    need(user, 'teacher'); const t = Q.get('SELECT * FROM lesson_templates WHERE id=? AND owner_id=?', Number(params.id), user.id); if (!t) throw notFound();
    let lid = Number(body.lesson_id);
    if (!lid) {
      const gid = Number(body.group_id); if (!ownsGroup(user, gid)) throw forbidden();
      const today = dushanbeDate();
      // Дарси тайёр ба рӯзи имтиҳон гузошта намешавад — рӯзи дарсии навбатиро мегирем
      const ls = Q.all("SELECT * FROM lessons WHERE group_id=? AND status!='finished' AND kind!='exam' ORDER BY scheduled_at", gid);
      const l = ls.find(x => x.status === 'live') || ls.find(x => dushanbeDate(x.scheduled_at) >= today) || ls[0];
      if (!l) throw bad('Дар гурӯҳ дарси банақшагирифта нест.');
      lid = l.id;
    }
    const l = lessonFor(user, lid);
    if (l.kind === 'exam') throw bad('Ин рӯзи имтиҳон аст — дарси тайёрро ба рӯзи дигар гузоред.');
    Q.tx(() => applyTemplate(Q, l.id, { title: t.title, topic: t.topic, steps: J(t.steps) }));
    Q.run('DELETE FROM predict_outputs WHERE step_id NOT IN (SELECT id FROM lesson_steps)');
    lessonEvent(l); return { lesson_id: l.id };
  });
  function validateSteps(steps) {
    if (!Array.isArray(steps) || !steps.length) throw bad('Ҳадди ақал як қадам лозим аст.');
    return steps.map(s => {
      if (!['predict', 'problem', 'quiz'].includes(s.kind)) throw bad('Навъи қадам нодуруст аст.');
      const out = { kind: s.kind, title: String(s.title || '').trim() || 'Қадам', payload: s.payload || {} };
      if (s.kind === 'problem') { const pid = Number(s.problem_id) || Q.get('SELECT id FROM problems WHERE slug=?', s.problem_slug || '')?.id; if (!pid) throw bad(`Барои қадами «${out.title}» масъала интихоб нашудааст.`); out.problem_id = pid; }
      if (s.kind === 'quiz') { const o = out.payload.options; if (!Array.isArray(o) || o.length < 2) throw bad('Санҷиш ҳадди ақал 2 ҷавоб мехоҳад.'); }
      if (s.kind === 'predict' && !out.payload.code) throw bad('Қадами «Пешгӯӣ кун» код мехоҳад.');
      return out;
    });
  }

  // Масъалаҳо
  R('GET', '/api/problems', ({ user }) => {
    need(user);
    const solved = user.role === 'student' ? solvedSet(user.id) : new Set();
    const acc = user.role === 'student' ? studentAccess(user.id) : null;
    return problemsAll().list.map(p => {
      if (acc && (!acc.open.has(p.id) || acc.exam.has(p.id))) return null;
      const v = p.current_version ? pvData(p.id, p.current_version) : (J(p.draft) || {});
      if (user.role === 'student' && !p.current_version) return null;
      return { id: p.id, slug: p.slug, topic: p.topic, title: tx(v.title) || 'Масъалаи нав', level: v.level, version: p.current_version, hasDraft: !!p.draft, lessonOnly: !!v.lessonOnly, solved: solved.has(p.id), practice_tags: p.tags };
    }).filter(Boolean);
  });
  R('GET', '/api/problems/:id', ({ user, params, query }) => {
    need(user); const pid = Number(params.id);
    if (user.role === 'teacher') {
      const p = Q.get('SELECT * FROM problems WHERE id=?', pid); if (!p) throw notFound();
      const versions = Q.all('SELECT version, published_at FROM problem_versions WHERE problem_id=? ORDER BY version', pid);
      const cur = p.current_version ? J(Q.get('SELECT data FROM problem_versions WHERE problem_id=? AND version=?', pid, Number(query.v) || p.current_version)?.data) : null;
      return { id: p.id, slug: p.slug, topic: p.topic, current_version: p.current_version, practice_tags: J(p.practice_tags), versions, published: cur, draft: J(p.draft), public: p.current_version ? publicProblem(pid, Number(query.v) || undefined) : null };
    }
    assertProblemAccess(user, pid);
    // Масъалаи имтиҳон танҳо дар саҳифаи имтиҳон (бо назорат) кушода мешавад
    return { ...publicProblem(pid, Number(query.v) || undefined), exam_lesson: studentAccess(user.id).exam.get(pid) };
  });
  R('POST', '/api/problems', ({ user, body }) => {
    need(user, 'teacher');
    const topic = TOPICS.some(t => t.key === body.topic) ? body.topic : 'io';
    const blank = { title: 'Масъалаи нав', level: 'Осон', statement: '', input: '', output: '', constraints: '', examples: [{ input: '', output: '', explain: '' }], hints: ['', '', ''], solution: DEFAULT_STARTER, starter: DEFAULT_STARTER, tests: [], timeMs: 2000, memoryMb: 256 };
    const r = Q.run('INSERT INTO problems (slug, owner_id, topic, position, current_version, draft) VALUES (?,?,?,?,0,?)', 'p-' + token(4), user.id, topic, 500, JSON.stringify(blank));
    return { id: Number(r.lastInsertRowid) };
  });
  function cleanProblem(d) {
    const s = v => String(v ?? '');
    const data = {
      title: s(d.title).trim(), level: s(d.level || 'Осон'), statement: s(d.statement), input: s(d.input), output: s(d.output), constraints: s(d.constraints),
      examples: (d.examples || []).map(e => ({ input: s(e.input), output: s(e.output), explain: s(e.explain) })).filter(e => e.input.trim() || e.output.trim()),
      hints: (d.hints || []).map(s).slice(0, 3), solution: s(d.solution), starter: s(d.starter || DEFAULT_STARTER),
      tests: (d.tests || []).map(t => ({ input: s(t.input).endsWith('\n') ? s(t.input) : s(t.input) + '\n', output: s(t.output), hidden: !!t.hidden, tags: (Array.isArray(t.tags) ? t.tags : s(t.tags).split(',')).map(x => String(x).trim()).filter(Boolean) })).filter(t => t.input.trim() || t.output.trim()),
      timeMs: Math.min(10000, Math.max(200, Number(d.timeMs) || 2000)), memoryMb: Math.min(512, Math.max(16, Number(d.memoryMb) || 256)), lessonOnly: !!d.lessonOnly,
    };
    return data;
  }
  R('PUT', '/api/problems/:id/draft', ({ user, params, body }) => {
    need(user, 'teacher'); const p = Q.get('SELECT * FROM problems WHERE id=?', Number(params.id)); if (!p) throw notFound();
    const data = cleanProblem(body.data || {});
    Q.run('UPDATE problems SET draft=?, topic=?, practice_tags=? WHERE id=?', JSON.stringify(data), TOPICS.some(t => t.key === body.topic) ? body.topic : p.topic, JSON.stringify((body.practice_tags || J(p.practice_tags) || []).map(String)), p.id);
    return { ok: true };
  });
  R('POST', '/api/problems/:id/check', async ({ user, params, body }) => {
    need(user, 'teacher'); if (!Q.get('SELECT 1 FROM problems WHERE id=?', Number(params.id))) throw notFound();
    const d = cleanProblem(body.data || {});
    return await checkSolution(d);
  });
  async function checkSolution(d) {
    const exTests = d.examples.map((e, i) => ({ input: e.input.endsWith('\n') ? e.input : e.input + '\n', output: e.output, tags: [`мисол ${i + 1}`], hidden: false }));
    const all = [...exTests, ...d.tests];
    const r = await judgeAll(d.solution, all, { timeMs: d.timeMs, memoryMb: d.memoryMb });
    const mism = (r.tests || []).filter(t => t.status !== 'AC').map(t => ({ ...t, label: t.i <= exTests.length ? `Мисоли ${t.i}` : `Тести ${t.i - exTests.length}${t.hidden ? ' (пинҳонӣ)' : ''}` }));
    return { verdict: r.verdict, passed: r.passed, total: all.length, compile: r.compile, compileExplain: explainCompile(r.compile), detail: r.detail, notConfigured: r.notConfigured, steps: r.steps, mismatches: mism };
  }
  R('POST', '/api/problems/:id/publish', async ({ user, params }) => {
    need(user, 'teacher'); const p = Q.get('SELECT * FROM problems WHERE id=?', Number(params.id)); if (!p) throw notFound();
    const d = J(p.draft); if (!d) throw bad('Тағйироти нав барои нашр нест.');
    if (!d.title || !d.statement) throw bad('Ном ва шарти масъала лозим аст.');
    if (!d.tests.length) throw bad('Ҳадди ақал як тест лозим аст.');
    const chk = await checkSolution(d);
    if (chk.verdict !== 'AC') throw new HttpError(409, 'Ҳалли намунавӣ аз ҳамаи тестҳо нагузашт — нашр манъ аст.', { check: chk });
    const v = p.current_version + 1;
    Q.tx(() => {
      Q.run('INSERT INTO problem_versions (problem_id, version, data) VALUES (?,?,?)', p.id, v, JSON.stringify(d));
      Q.run('UPDATE problems SET current_version=?, draft=NULL WHERE id=?', v, p.id);
    });
    return { version: v };
  });

  // Нусхаи машқӣ (draft)
  R('GET', '/api/drafts/:pid', ({ user, params }) => {
    need(user, 'student'); const pid = Number(params.pid); assertProblemAccess(user, pid); const pp = publicProblem(pid);
    const d = Q.get('SELECT code, stdin, rev, device, updated_at FROM drafts WHERE user_id=? AND problem_id=?', user.id, pid);
    const saved = Q.all('SELECT id, code, device, created_at FROM draft_conflicts WHERE user_id=? AND problem_id=? ORDER BY id DESC LIMIT 10', user.id, pid);
    return d ? { ...d, saved } : { code: pp.starter || DEFAULT_STARTER, stdin: pp.examples?.[0]?.input || '', rev: 0, saved };
  });
  R('PUT', '/api/drafts/:pid', ({ user, params, body }) => {
    need(user, 'student'); const pid = Number(params.pid); assertProblemAccess(user, pid); publicProblem(pid);
    const code = String(body.code ?? '').slice(0, 100000), stdin = String(body.stdin ?? '').slice(0, 100000), device = String(body.device || '').slice(0, 64);
    const row = Q.get('SELECT * FROM drafts WHERE user_id=? AND problem_id=?', user.id, pid);
    if (!row) {
      Q.run('INSERT INTO drafts (user_id, problem_id, code, stdin, rev, device) VALUES (?,?,?,?,1,?)', user.id, pid, code, stdin, device);
      return { rev: 1 };
    }
    const base = Number(body.baseRev);
    if (!body.force && base !== row.rev && row.code !== code) {
      throw new HttpError(409, 'Ҳамоҳангсозӣ лозим аст', { server: { code: row.code, rev: row.rev, device: row.device, updated_at: row.updated_at } });
    }
    if (body.force && row.code !== code) Q.run('INSERT INTO draft_conflicts (user_id, problem_id, code, device) VALUES (?,?,?,?)', user.id, pid, row.code, row.device);
    Q.run("UPDATE drafts SET code=?, stdin=?, rev=rev+1, device=?, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE user_id=? AND problem_id=?", code, stdin, device, user.id, pid);
    return { rev: row.rev + 1 };
  });
  R('POST', '/api/drafts/:pid/keep', ({ user, params, body }) => {
    need(user, 'student'); const pid = Number(params.pid); publicProblem(pid);
    Q.run('INSERT INTO draft_conflicts (user_id, problem_id, code, device) VALUES (?,?,?,?)', user.id, pid, String(body.code ?? '').slice(0, 100000), String(body.device || '').slice(0, 64));
    return { ok: true };
  });

  // Иҷро ва кӯшиш
  const running = new Set();
  R('POST', '/api/run', async ({ user, body }) => {
    need(user);
    if (running.has(user.id)) throw new HttpError(429, 'Иҷрои қаблӣ ҳанӯз тамом нашудааст.');
    if (queueDepth() >= 60) throw new HttpError(503, 'Ҳоло бисёр шогирдон якбора кор мекунанд. Як дақиқа сабр карда, боз «Иҷро кун»-ро пахш кунед. Коди шумо нигоҳ дошта шудааст.');
    running.add(user.id);
    try {
      let lim = {};
      if (body.problem_id) { assertProblemAccess(user, Number(body.problem_id)); const { data } = versionData(Number(body.problem_id)); if (data) lim = { timeMs: data.timeMs, memoryMb: data.memoryMb }; }
      const r = await runOnce(String(body.code ?? ''), String(body.stdin ?? ''), lim);
      return { ...r, compileExplain: explainCompile(r.compile), explain: explainRuntime(r) };
    } finally { running.delete(user.id); }
  });
  R('POST', '/api/submissions', ({ user, body }) => {
    need(user, 'student');
    const pid = Number(body.problem_id); assertProblemAccess(user, pid); const pp = publicProblem(pid);
    const tok = String(body.client_token || '').slice(0, 80); if (tok.length < 8) throw bad('client_token лозим аст.');
    const ex = Q.get('SELECT * FROM submissions WHERE user_id=? AND client_token=?', user.id, tok);
    if (ex) return submissionView(ex, user);
    if (Q.get("SELECT COUNT(*) c FROM submissions WHERE user_id=? AND status!='done'", user.id).c >= 5) throw new HttpError(429, 'Кӯшишҳои пештараи шумо ҳанӯз санҷида мешаванд. Натиҷаи онҳоро интизор шавед.');
    let lessonId = Number(body.lesson_id) || null;
    if (lessonId) { const l = Q.get('SELECT group_id FROM lessons WHERE id=?', lessonId); if (!l || !isMember(user.id, l.group_id)) lessonId = null; }
    const code = String(body.code ?? '').slice(0, 100000); if (!code.trim()) throw bad('Код холӣ аст.');
    const id = Q.tx(() => {
      const n = Q.get('SELECT COALESCE(MAX(number),0)+1 n FROM submissions WHERE user_id=? AND problem_id=?', user.id, pid).n;
      return Number(Q.run('INSERT INTO submissions (user_id, problem_id, problem_version, number, lesson_id, assignment_id, code, client_token) VALUES (?,?,?,?,?,?,?,?)',
        user.id, pid, pp.version, n, lessonId, Number(body.assignment_id) || null, code, tok).lastInsertRowid);
    });
    enqueue(id);
    const s = Q.get('SELECT * FROM submissions WHERE id=?', id);
    notifySub(s, 'queued');
    return submissionView(s, user);
  });
  R('GET', '/api/submissions', ({ user, query }) => {
    need(user);
    const uid = user.role === 'teacher' ? Number(query.user_id) : user.id;
    if (user.role === 'teacher' && !teacherSeesUser(user, uid)) throw forbidden();
    const rows = Q.all('SELECT * FROM submissions WHERE user_id=? AND problem_id=? ORDER BY id DESC', uid, Number(query.problem_id));
    return rows.map(s => submissionView(s, user));
  });
  R('GET', '/api/attempts', ({ user, query }) => {
    need(user, 'teacher');
    const ids = String(query.ids || '').split(',').map(Number).filter(Boolean).slice(0, 500);
    return ids.map(id => Q.get('SELECT * FROM submissions WHERE id=?', id)).filter(s => s && canSeeSub(user, s)).map(s => {
      const v = submissionView(s, user); return { id: v.id, number: v.number, user: v.user, problem_title: v.problem_title, problem_version: v.problem_version, created_at: v.created_at, verdict: v.grading?.verdict, passed: v.grading?.passed, total: v.grading?.total, failedTags: v.grading?.failedTags };
    });
  });
  R('GET', '/api/submissions/:id', ({ user, params }) => {
    need(user); const s = Q.get('SELECT * FROM submissions WHERE id=?', Number(params.id)); if (!s || !canSeeSub(user, s)) throw notFound('Кӯшиш ёфт нашуд.');
    return submissionView(s, user);
  });
  R('POST', '/api/submissions/:id/comments', ({ user, params, body }) => {
    need(user, 'teacher'); const s = Q.get('SELECT * FROM submissions WHERE id=?', Number(params.id)); if (!s || !canSeeSub(user, s)) throw notFound();
    const line = Number(body.line); const lines = s.code.split('\n').length;
    if (!(line >= 1 && line <= lines)) throw bad('Рақами сатр нодуруст аст.');
    const text = String(body.text || '').trim(); if (!text) throw bad('Матни шарҳ холӣ аст.');
    Q.run('INSERT INTO comments (submission_id, author_id, line, text) VALUES (?,?,?,?)', s.id, user.id, line, text.slice(0, 2000));
    publish([s.user_id], { type: 'comment', submission_id: s.id, problem_id: s.problem_id });
    return submissionView(s, user);
  });

  // Навбати ёрӣ
  R('POST', '/api/help', ({ user, body }) => {
    need(user, 'student');
    const question = String(body.question || '').trim(); if (!question) throw bad('Саволи худро нависед.');
    let gid = null, lid = Number(body.lesson_id) || null;
    if (lid) { const l = Q.get('SELECT group_id FROM lessons WHERE id=?', lid); if (l && isMember(user.id, l.group_id)) gid = l.group_id; else lid = null; }
    if (!gid) gid = Q.get("SELECT group_id FROM group_members WHERE user_id=? AND status='active' LIMIT 1", user.id)?.group_id;
    if (!gid) throw bad('Шумо ҳанӯз дар гурӯҳ нестед.');
    let sid = Number(body.submission_id) || null;
    if (sid) { const s = Q.get('SELECT user_id FROM submissions WHERE id=?', sid); if (!s || s.user_id !== user.id) sid = null; }
    const open = Q.get("SELECT id FROM help_requests WHERE user_id=? AND group_id=? AND status!='done'", user.id, gid);
    if (open) Q.run('UPDATE help_requests SET question=?, submission_id=?, problem_id=?, lesson_id=? WHERE id=?', question.slice(0, 1000), sid, Number(body.problem_id) || null, lid, open.id);
    else Q.run('INSERT INTO help_requests (user_id, group_id, lesson_id, problem_id, submission_id, question) VALUES (?,?,?,?,?,?)', user.id, gid, lid, Number(body.problem_id) || null, sid, question.slice(0, 1000));
    publish(groupAudience(gid).slice(0, 1), { type: 'help', group_id: gid });
    return { ok: true, updated: !!open };
  });
  R('GET', '/api/help/mine', ({ user }) => { need(user, 'student'); return Q.all("SELECT id, question, status, created_at, submission_id FROM help_requests WHERE user_id=? AND status!='done'", user.id); });
  R('POST', '/api/help/:id/:action', ({ user, params }) => {
    need(user, 'teacher'); const h = Q.get('SELECT * FROM help_requests WHERE id=?', Number(params.id)); if (!h || !ownsGroup(user, h.group_id)) throw notFound();
    if (params.action === 'take') Q.run("UPDATE help_requests SET status='taken', taken_by=? WHERE id=?", user.id, h.id);
    else if (params.action === 'done') Q.run("UPDATE help_requests SET status='done', done_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?", h.id);
    else throw bad('Амали номаълум.');
    publish(groupAudience(h.group_id).slice(0, 1), { type: 'help', group_id: h.group_id });
    publish([h.user_id], { type: 'help', group_id: h.group_id, action: params.action });
    return { ok: true };
  });

  // Вазифаи хонагӣ
  R('POST', '/api/groups/:id/assignments', ({ user, params, body }) => {
    need(user, 'teacher'); const gid = Number(params.id); if (!ownsGroup(user, gid)) throw forbidden();
    const pids = (body.problem_ids || []).map(Number).filter(id => Q.get('SELECT 1 FROM problems WHERE id=? AND current_version>0', id));
    if (!pids.length) throw bad('Ҳадди ақал як масъала интихоб кунед.');
    const m = String(body.due_local || '').match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/); if (!m) throw bad('Муҳлатро интихоб кунед.');
    const due = localToUtcIso(m[1], m[2]);
    const id = Number(Q.run('INSERT INTO assignments (group_id, lesson_id, title, problem_ids, due_at) VALUES (?,?,?,?,?)', gid, Number(body.lesson_id) || null, String(body.title || 'Вазифаи хонагӣ'), JSON.stringify(pids), due).lastInsertRowid);
    publish(groupAudience(gid), { type: 'assignment', group_id: gid });
    return { id, due_at: due };
  });

  // Realtime
  R('GET', '/api/events', ({ user, res }) => {
    need(user);
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.write(`data: ${JSON.stringify({ type: 'hello', build: buildId() })}\n\n`);
    if (!streams.has(user.id)) streams.set(user.id, new Set());
    streams.get(user.id).add(res);
    res.on('close', () => { const s = streams.get(user.id); if (s) { s.delete(res); if (!s.size) streams.delete(user.id); } });
    return undefined;
  }, { raw: true });

  // ───────── HTTP ─────────
  const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
  // Файлҳо аз хотира ва фишурда (br/gzip) дода мешаванд: 1,2 МБ → ~0,25 МБ. Нусхаҳои фишурдаро scripts/build.js месозад.
  const files = new Map();
  const gz = promisify(zlib.gzip);
  const PACK = new Set(['.js', '.css', '.html', '.svg', '.json', '.webmanifest']);
  function fileOf(f) {
    const st = fs.statSync(f, { throwIfNoEntry: false });
    if (!st || !st.isFile()) { files.delete(f); return null; }
    const key = `${st.mtimeMs}:${st.size}`; let e = files.get(f);
    if (e && e.key === key) return e;
    const raw = fs.readFileSync(f);
    e = { key, raw, etag: `"${crypto.createHash('sha1').update(raw).digest('base64url').slice(0, 16)}"`, at: Date.now() };
    if (PACK.has(path.extname(f))) {
      for (const [k, ext] of [['br', '.br'], ['gzip', '.gz']]) {
        const z = fs.statSync(f + ext, { throwIfNoEntry: false });
        if (z && z.mtimeMs >= st.mtimeMs) e[k] = fs.readFileSync(f + ext);
      }
      if (!e.gzip && raw.length > 1024) gz(raw, { level: 6 }).then(b => { e.gzip = b; }, () => {});
    }
    files.set(f, e);
    return e;
  }
  function serveStatic(req, res, url) {
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { Allow: 'GET, HEAD' }); return res.end(); }
    let p;
    try { p = decodeURIComponent(url.pathname); } catch { p = null; }
    if (p === null || p.includes('\0')) { res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Суроға нодуруст аст.'); }
    if (p === '/' || !path.extname(p)) p = '/index.html';
    const f = path.join(staticDir, path.normalize(p).replace(/^(\.\.[/\\])+/, ''));
    const e = f.startsWith(staticDir + path.sep) ? fileOf(f) : null;
    if (!e) { res.writeHead(404); return res.end('Not found'); }
    const ext = path.extname(f);
    const head = { 'Content-Type': MIME[ext] || 'application/octet-stream' };
    let body = e.raw;
    if (p === '/index.html') {
      // Ба app.js ва styles.css версия илова мешавад (?v=…): пас аз навсозӣ браузер ҳатман нусхаи навро мегирад
      const b = buildId();
      if (e.build !== b) { e.build = b; e.page = Buffer.from(e.raw.toString('utf8').replace(/\.\/(app\.js|styles\.css)"/g, `./$1?v=${b}"`).replace('<head>', `<head>\n<meta name="build" content="${b}">`)); }
      body = e.page; head['Cache-Control'] = 'no-cache';
    } else {
      head['Cache-Control'] = p !== '/sw.js' && (url.searchParams.has('v') || p.startsWith('/fonts/')) ? 'public, max-age=31536000, immutable' : 'no-cache';
      head.ETag = e.etag;
      if (req.headers['if-none-match'] === e.etag || req.headers['if-none-match'] === 'W/' + e.etag) { res.writeHead(304, head); return res.end(); }
      const ae = String(req.headers['accept-encoding'] || '');
      const enc = e.br && /\bbr\b/.test(ae) ? 'br' : e.gzip && /\bgzip\b/.test(ae) ? 'gzip' : null;
      if (e.br || e.gzip) head.Vary = 'Accept-Encoding';
      if (enc) { body = e[enc]; head['Content-Encoding'] = enc; }
    }
    head['Content-Length'] = body.length;
    res.writeHead(200, head);
    res.end(req.method === 'HEAD' ? undefined : body);
  }
  // Навбати одилона: ҳангоми серодамӣ сервер дар як давр танҳо ~6 мс кор мекунад ва ба пайвастҳои нав, хабарҳои зинда
  // ва санҷиши саломатии Render ҳам навбат медиҳад (вагарна сайт «мемонад» ва Render онро аз нав оғоз мекунад).
  // Дар байни қисмҳо чанд даври холӣ: дар ҳар давр Node танҳо як пайвасти навро қабул мекунад.
  let jobs = [], head = 0, draining = false, rest = 0; const GONE = Symbol('gone');
  function inTurn(fn) {
    return new Promise((ok, no) => {
      jobs.push(() => { try { ok(fn()); } catch (e) { no(e); } });
      if (!draining) { draining = true; setImmediate(drain); }
    });
  }
  function drain() {
    if (rest > 0) { rest--; return void setImmediate(drain); }
    const t = performance.now();
    while (head < jobs.length && performance.now() - t < 6) { const j = jobs[head]; jobs[head++] = null; j(); }
    if (head >= jobs.length) { jobs = []; head = 0; draining = false; return; }
    if (head > 1000) { jobs = jobs.slice(head); head = 0; }
    rest = 5;
    setImmediate(drain);
  }
  const URGENT = new Set(['/api/health', '/api/judge/status', '/api/events', '/api/logout']);
  const cookieOf = req => Object.fromEntries((req.headers.cookie || '').split(';').map(c => c.trim().split('=')).filter(x => x[0]));

  // Ҳар хато (суроғаи шикаста, файли нодида…) танҳо ҳамон як дархостро рад мекунад — сервер ҳеҷ гоҳ намеафтад
  const server = http.createServer((req, res) => {
    handle(req, res).catch(e => {
      console.error(e);
      try { if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' }); res.end('{"error":"Хатои дохилии сервер."}'); } catch {}
    });
  });
  // Пайвастҳои кушода аз прокси-и Render тез баста намешаванд (вагарна гоҳ-гоҳ хатои 502 мебарояд)
  server.keepAliveTimeout = 120000; server.headersTimeout = 125000;
  server.on('clientError', (e, sock) => { if (sock.writable) sock.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n'); });
  async function handle(req, res) {
    let url;
    try { url = new URL(req.url, 'http://x'); } catch { try { url = new URL('http://x/' + req.url.replace(/^\/+/, '')); } catch { res.writeHead(400); return res.end(); } }
    if (!url.pathname.startsWith('/api/')) return serveStatic(req, res, url);
    const route = routes.find(r => r.method === req.method && r.rx.test(url.pathname));
    const send = (status, obj, headers = {}) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Build': buildId(), ...headers }); res.end(JSON.stringify(obj)); };
    if (!route) return send(404, { error: 'Масир ёфт нашуд.' });
    try {
      let body = {};
      if (req.method !== 'GET') {
        const chunks = []; let size = 0;
        for await (const c of req) { size += c.length; if (size > 2_000_000) throw bad('Дархост хеле калон аст.'); chunks.push(c); }
        if (chunks.length) body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
        if (!body || typeof body !== 'object' || Array.isArray(body)) body = {};
      }
      const sid = cookieOf(req).sid;
      const m = url.pathname.match(route.rx);
      const params = Object.fromEntries(route.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
      const lang = ['ru', 'en'].includes(req.headers['x-lang']) ? req.headers['x-lang'] : 'tg';
      const work = () => {
        if (res.destroyed) return GONE;   // корбар рафт (саҳифаро пӯшид ё аз нав бор кард) — кори беҳуда намекунем
        const user = userBy(sid);
        if (user?.role === 'parent' && !/^\/api\/(parent\/|me$|logout$|health$|events$|login$)/.test(url.pathname)) throw forbidden('Ин саҳифа барои волидон нест.');
        return langStore.run(lang, () => route.handler({ req, res, body, user, sid, params, query: Object.fromEntries(url.searchParams) }));
      };
      const out = await (URGENT.has(url.pathname) ? work() : inTurn(work));
      if (route.raw || out === GONE) return;
      if (out && 'cookie' in out) {
        const { cookie, ...rest } = out;
        return send(200, rest, { 'Set-Cookie': `sid=${cookie}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${cookie ? 60 * 60 * 24 * 60 : 0}` });
      }
      send(200, out ?? {});
    } catch (e) {
      if (e instanceof HttpError) return send(e.status, { error: e.message, ...(e.extra || {}) });
      if (e instanceof SyntaxError) return send(400, { error: 'JSON нодуруст.' });
      if (e instanceof URIError) return send(400, { error: 'Суроға нодуруст аст.' });
      if (e?.code === 'ECONNRESET' || res.destroyed) return;   // корбар саҳифаро пӯшид
      if (res.headersSent) { console.error(e); return res.end(); }
      console.error(e); send(500, { error: 'Хатои дохилии сервер.' });
    }
  }
  return { server, db, Q };
}
