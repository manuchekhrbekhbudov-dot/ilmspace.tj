// Нишон додани натиҷаи иҷро/санҷиш бо забони фаҳмо
import { html, Verdict, Icon, fDateTime } from './lib.js';

export const NoOutput = () => html`<span class="muted">Барнома натиҷа чоп накард</span>`;
/** Қуттии вуруд/баромад бо сарлавҳа */
export const Io = ({ t, children, bad }) => html`<div class=${'io' + (bad ? ' bad' : '')}><div class="io-t">${t}</div><div class="io-b">${children}</div></div>`;

function Shown({ text, diffLine, diffCol }) {
  if (text == null || text === '') return html`<${NoOutput} />`;
  if (!diffLine) return html`<pre>${text}</pre>`;
  const lines = text.replace(/\n$/, '').split('\n');
  return html`<pre>${lines.map((l, i) => {
    const n = i + 1;
    if (n !== diffLine) return html`${l}${i < lines.length - 1 ? '\n' : ''}`;
    const c = Math.max(0, (diffCol || 1) - 1);
    return html`${l.slice(0, c)}<span class="diffmark">${l.slice(c) || ' '}</span>${i < lines.length - 1 ? '\n' : ''}`;
  })}</pre>`;
}

export function CompileError({ compile, explain = [], onLine }) {
  return html`<div class="col">
    ${explain.length > 0 && html`<ul class="cerr">${explain.map(e => html`<li><button class="linkbtn" onClick=${() => onLine?.(e.line)}>${`Сатри ${e.line}`}</button><span>${e.tj ? e.tj : html`<span class="mono">${e.original}</span>`}</span></li>`)}</ul>`}
    <details open=${!explain.some(e => e.tj)}>
      <summary>Паёми аслии компилятор</summary>
      <pre class="box raw">${compile}</pre>
    </details>
  </div>`;
}

export function NotConfigured({ detail, steps }) {
  return html`<div class="notice warn" role="alert">
    <b>Санҷандаи C++ пайваст нашудааст.</b> ${detail || ''}
    <p class="small">Ин хато ба кӯшиш ва баҳои шумо таъсир намерасонад. Ба устод хабар диҳед.</p>
    ${steps?.length > 0 && html`<ol class="small">${steps.map(s => html`<li>${s}</li>`)}</ol>`}
  </div>`;
}

/** Натиҷаи «Иҷро кун» */
export function RunResult({ r, expected, onLine }) {
  if (!r) return null;
  if (r.status === 'SE') return r.notConfigured ? html`<${NotConfigured} detail=${r.detail} steps=${r.steps} />`
    : html`<div class="notice warn"><b>Хидмати иҷро ҷавоб надод.</b> ${r.detail || ''} Баъдтар дубора кӯшиш кунед.</div>`;
  if (r.status === 'CE') return html`<div class="col"><div class="res-h"><${Verdict} v="CE" /></div><${CompileError} compile=${r.compile} explain=${r.compileExplain} onLine=${onLine} /></div>`;
  const matches = expected != null && r.status === 'OK' ? normalize(expected) === normalize(r.stdout) : null;
  return html`<div class="col">
    <div class="res-h">
      <${Verdict} v=${r.status} />
      ${matches === true && html`<span class="v v-ok"><${Icon} n="check" s=${16} />Бо натиҷаи интизоршуда мувофиқ аст</span>`}
      ${matches === false && html`<span class="v v-bad"><${Icon} n="x" s=${16} />Бо натиҷаи интизоршуда фарқ мекунад</span>`}
      ${r.ms != null && html`<span class="muted small">${`${r.ms} мс`}</span>`}
    </div>
    ${r.explain && html`<div class="notice bad">${r.explain}</div>`}
    <div class=${'ios' + (expected != null ? ' two' : '')}>
      ${expected != null && html`<${Io} t="Интизор"><pre>${expected}</pre><//>`}
      <${Io} t="Барномаи ту чоп кард" bad=${matches === false}><${Shown} text=${r.stdout} /><//>
    </div>
    ${r.stderr && html`<details><summary>stderr</summary><pre class="box">${r.stderr}</pre></details>`}
  </div>`;
}
const normalize = s => String(s ?? '').replace(/\r\n/g, '\n').split('\n').map(l => l.replace(/[ \t]+$/, '')).join('\n').replace(/\n+$/, '');

const TEST_STATUS = { AC: 'гузашт', WA: 'ҷавоби нодуруст', RE: 'хатои иҷро', TLE: 'вақт гузашт', MLE: 'хотира', OLE: 'баромади зиёд' };
const TestState = ({ s }) => html`<span class=${'v ' + (s === 'AC' ? 'v-ok' : 'v-bad')}><${Icon} n=${s === 'AC' ? 'check' : 'x'} s=${16} />${TEST_STATUS[s] || s}</span>`;

/** Натиҷаи як кӯшиш (санҷиш бо ҳамаи тестҳо) */
export function SubmissionResult({ s, onLine, currentCode }) {
  if (!s) return null;
  const g = s.grading;
  const stale = currentCode != null && currentCode !== s.code;
  return html`<div class="col">
    <div class="res-h">
      <b>${`Кӯшиши №${s.number}`}</b>
      ${g ? html`<${Verdict} v=${g.verdict} extra=${g.verdict !== 'CE' && g.verdict !== 'SE' ? `${g.passed}/${g.total}` : ''} />` : html`<${Verdict} v=${s.status} />`}
      <span class="muted small">${fDateTime(s.created_at)} · версияи ${s.problem_version}${s.version_is_old ? ' (масъала баъдтар таҳрир шуд)' : ''}</span>
    </div>
    ${stale && html`<p class="small muted">Ин натиҷа ба коди кӯшиши №${s.number} тааллуқ дорад. Коди ҳозираи муҳаррир аз он фарқ мекунад.</p>`}
    ${!g && html`<div class="notice info"><span class="spin"></span> Санҷиш идома дорад. Шумо метавонед навиштанро идома диҳед — натиҷа ба ҳамин кӯшиш часпонда мешавад.${s.queue > 3 ? html` <b data-testid="queue-pos">${`Рақами шумо дар навбат: ${s.queue}`}</b>` : ''}</div>`}
    ${g?.verdict === 'SE' && (g.notConfigured ? html`<${NotConfigured} detail=${g.detail} steps=${g.steps} />`
      : html`<div class="notice warn"><b>Хидмати санҷиш ҷавоб надод.</b> ${g.detail || ''} Ин кӯшиш ба пешрафт ва баҳо таъсир намерасонад — дубора фиристед.</div>`)}
    ${g?.verdict === 'CE' && html`<${CompileError} compile=${g.compile} explain=${g.compileExplain} onLine=${onLine} />`}
    ${g?.verdict === 'AC' && html`<div class="okbox"><${Icon} n="check" s=${32} /><div><b>Ҳал шуд!</b><span>Ҳамаи ${g.total} тест гузаштанд.</span></div></div>`}
    ${g && g.tests?.length > 0 && html`<${TestList} tests=${g.tests} />`}
  </div>`;
}

export function TestList({ tests }) {
  const firstBad = tests.find(t => t.status !== 'AC');
  return html`<div class="col">
    ${firstBad && !firstBad.hidden && html`<${OpenTestDetail} t=${firstBad} first />`}
    ${firstBad && firstBad.hidden && html`<div class="notice bad">${`Тести пинҳонии №${firstBad.i} нагузашт${firstBad.tags?.length ? ` (бахш: ${firstBad.tags.join(', ')})` : ''}. Вуруди тестҳои пинҳонӣ нишон дода намешавад.`}${firstBad.explain ? ' ' + firstBad.explain : ''}</div>`}
    <table class="t">
      <thead><tr><th>Тест</th><th>Бахш</th><th>Натиҷа</th></tr></thead>
      <tbody>${tests.map(t => html`<tr><td>${t.i} · <span>${t.hidden ? 'пинҳонӣ' : 'кушода'}</span></td><td class="muted">${(t.tags || []).join(', ')}</td><td><${TestState} s=${t.status} /></td></tr>`)}</tbody>
    </table>
    ${tests.filter(t => !t.hidden && t.status !== 'AC' && t !== firstBad).map(t => html`<${OpenTestDetail} t=${t} />`)}
  </div>`;
}

function OpenTestDetail({ t, first }) {
  const d = t.diff;
  return html`<div class="testd">
    <div class="res-h"><b>${`Тести №${t.i}`}</b><${TestState} s=${t.status} /><span class="muted small"><span>кушода</span>${t.tags?.length ? ' · ' + t.tags.join(', ') : ''}</span></div>
    ${t.explain && html`<div class="notice bad">${t.explain}</div>`}
    <div class="ios three">
      <${Io} t="Вуруд"><pre>${t.input}</pre><//>
      <${Io} t="Интизор"><pre>${t.expected}</pre><//>
      <${Io} t="Барномаи ту" bad><${Shown} text=${t.actual} diffLine=${d?.line} diffCol=${d?.col} /><//>
    </div>
    ${d && t.status === 'WA' && html`<p>${`${first ? 'Фарқи аввал' : 'Фарқ'}: сатри ${d.line}, аломати ${d.col} — интизор`} ${d.expected == null ? html`<i>сатр нест</i>` : html`<code>${d.expected || '(сатри холӣ)'}</code>`}, барномаи ту ${d.actual == null ? html`<i>ин сатрро чоп накард</i>` : html`<code>${d.actual || '(сатри холӣ)'}</code>`}.</p>`}
  </div>`;
}
