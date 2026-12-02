// Назарияи ҳар рӯз: шарҳи кӯтоҳ, мисоли код (бо «▶ Иҷро кун»), хатои маъмул, саволи санҷишӣ
import { html, useState, api, useLoad, Loading, ErrorBox, store } from './lib.js';
import { getLang } from './i18n.js';
import W1 from '../../content/theory/w1.json';

const ALL = { ...W1 };
export const theoryOf = key => { const t = key && ALL[key]; if (!t) return null; return t[getLang()] || t.tg; };
export const hasTheory = key => !!(key && ALL[key]);
export const theorySeen = (key, uid) => !!store.get(`theory:${uid}:${key}`, false);

function RunCode({ b }) {
  const [out, setOut] = useState(null); const [busy, setBusy] = useState(false); const [stdin, setStdin] = useState(b.stdin || '');
  const run = async () => { setBusy(true); try { const r = await api('/api/run', { method: 'POST', body: { code: b.v, stdin } }); setOut(r.compile?.ok === false ? '⚠ ' + (r.compileExplain || 'Хатои компилятсия') : (r.stdout ?? '')); } catch (e) { setOut('⚠ ' + e.message); } finally { setBusy(false); } };
  return html`<div class="th-code">
    <pre class="th-pre" data-noi18n>${b.v}</pre>
    <div class="th-run">
      ${b.stdin !== undefined && html`<label class="th-in"><span>📥 Вуруд</span><input class="i mono" value=${stdin} onInput=${e => setStdin(e.target.value)} /></label>`}
      <button class="btn p" disabled=${busy} onClick=${run}>${busy ? html`<span class="spin"></span>` : '▶'} Иҷро кун</button>
      ${out == null && b.out !== undefined && html`<span class="small muted">Натиҷаи интизорӣ: <b class="mono" data-noi18n>${b.out}</b></span>`}
    </div>
    ${out != null && html`<div class="th-out"><span>📤 Натиҷа</span><pre data-noi18n>${out || '(ҳеҷ чиз чоп нашуд)'}</pre></div>`}
  </div>`;
}
function Quiz({ b }) {
  const [pick, setPick] = useState(null);
  return html`<div class="th-quiz"><div class="th-qh">🤔 Худро санҷед</div><pre class="th-q" data-noi18n>${b.q}</pre>
    <div class="th-opts">${b.options.map((o, i) => html`<button class=${'th-opt' + (pick == null ? '' : i === b.a ? ' ok' : i === pick ? ' bad' : '')} disabled=${pick != null} onClick=${() => setPick(i)} data-noi18n>${o}</button>`)}</div>
    ${pick != null && html`<div class=${'th-why ' + (pick === b.a ? 'ok' : 'bad')}>${pick === b.a ? '✓ Офарин, дуруст!' : '✗ Не. Ҷавоби дуруст: ' + b.options[b.a]} — ${b.why}</div>`}</div>`;
}
export function TheoryBody({ t }) {
  return html`<div class="theory">
    <div class="th-goal"><span>🎯</span><div><b>Имрӯз меомӯзем</b><p>${t.goal}</p></div></div>
    ${t.blocks.map(b => b.t === 'h' ? html`<h2 class="th-h">${b.v}</h2>`
      : b.t === 'p' ? html`<p class="th-p">${b.v}</p>`
      : b.t === 'code' ? html`<${RunCode} b=${b} />`
      : b.t === 'list' ? html`<ul class="th-list">${b.v.map(x => html`<li>${x}</li>`)}</ul>`
      : b.t === 'table' ? html`<table class="th-table"><tbody>${b.v.map(r => html`<tr><td class="mono" data-noi18n>${r[0]}</td><td>${r[1]}</td></tr>`)}</tbody></table>`
      : b.t === 'tip' ? html`<div class="th-tip"><span>💡</span><div>${b.v}</div></div>`
      : b.t === 'warn' ? html`<div class="th-warn"><span>⚠️</span><div>${b.v}</div></div>`
      : b.t === 'quiz' ? html`<${Quiz} b=${b} />`
      : b.t === 'sum' ? html`<div class="th-sum"><b>📌 Хулоса</b><ul>${b.v.map(x => html`<li>${x}</li>`)}</ul></div>` : null)}
  </div>`;
}
export function TheoryPage({ lid, user }) {
  const [{ data, loading, error }, reload] = useLoad(() => api(`/api/lessons/${lid}/sets`), [lid]);
  if (loading) return html`<${Loading} />`;
  if (error && !data) return html`<div class="page"><${ErrorBox} error=${error} retry=${reload} /></div>`;
  const L = data.lesson, t = theoryOf(L.key);
  if (user?.id && L.key) store.set(`theory:${user.id}:${L.key}`, true);
  return html`<div class="page theorypage">
    <a class="backbtn" href=${user?.role === 'teacher' ? `#/g/${L.group_id}?tab=course&day=${L.id}` : '#/'}>← Бозгашт</a>
    <div class="kicker" style="margin-top:8px">📖 Назарияи рӯз</div>
    <h1 style="margin:4px 0 16px">${L.title}</h1>
    ${t ? html`<${TheoryBody} t=${t} />` : html`<div class="card muted">Назарияи ин рӯз ҳанӯз омода нашудааст.</div>`}
    <div class="th-next"><a class="btn p lg" href=${`#/set/${L.id}/class`}>Ба масъалаҳо гузар →</a></div>
  </div>`;
}
