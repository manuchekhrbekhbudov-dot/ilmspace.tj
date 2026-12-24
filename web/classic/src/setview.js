// Саҳифаи ҳалли масъала: рӯйхати маҷмӯа дар чап, масъала дар рост. Ҳамин намуд ҳам дар телефон, ҳам дар компютер аст
// (web/src/course.js онро дар дохили <Classic> нишон медиҳад).
import { html, useState, api, toast, fTime, Countdown, Modal } from './lib.js';
import { Workspace } from './workspace.js';

const SET = { class: 'Синфӣ', home: 'Хонагӣ', extra: 'Иловагӣ' };
const SET_LONG = { class: 'Вазифаи синфӣ', home: 'Вазифаи хонагӣ', extra: 'Вазифаи иловагӣ' };
const EXAM = { class: 'Имтиҳон A', home: 'Имтиҳон B', extra: 'Имтиҳони мураккаб' };
export const setName = (kind, k, long) => kind === 'exam' ? EXAM[k] : (long ? SET_LONG : SET)[k];
export const VNAME = { class: 'A', home: 'B', extra: 'Мураккаб' };

// Номи вайронкунӣ ва огоҳӣ ба шогирд
export const VIOL = {
  copy: ['нусха кард (copy)', 'Нусха кардан (copy) дар имтиҳон манъ аст.'],
  cut: ['бурид (cut)', 'Буридани матн (cut) дар имтиҳон манъ аст.'],
  paste: ['гузошт (paste)', 'Гузоштани матн (paste) дар имтиҳон манъ аст.'],
  drop: ['матн кашида овард', 'Кашида овардани матн дар имтиҳон манъ аст.'],
  leave: ['ба равзанаи дигар рафт', 'Рафтан ба равзана, ҷадвалча ё барномаи дигар манъ аст.'],
  back: ['аз имтиҳон баромад', 'Баромадан аз саҳифаи имтиҳон (тугмаи «Ақиб») манъ аст.'],
  fullscreen: ['аз экрани пурра баромад', 'Баромадан аз экрани пурра (Esc) манъ аст.'],
  key: ['тугмаи Windows', 'Пахш кардани тугмаи Windows манъ аст.'],
  print: ['скриншот', 'Скриншот (PrintScreen) манъ аст.'],
};

function ExamWarn({ w, onClose }) {
  const left = 3 - w.count;
  return html`<div class="examwarn-bg" role="alertdialog" aria-modal="true" aria-labelledby="ew-h"><div class="examwarn">
    <div class="ew-ico">⚠️</div>
    <h2 id="ew-h">Вайронкунӣ ${w.count} аз 3</h2>
    <p class="ew-why">${VIOL[w.type]?.[1] || 'Ин амал дар имтиҳон манъ аст.'}</p>
    <div class="ew-dots" aria-hidden="true">${[1, 2, 3].map(i => html`<span class=${i <= w.count ? 'on' : ''}></span>`)}</div>
    <p class="ew-left">${left === 1 ? 'Боз 1 вайронкунӣ — ва шумо блок мешавед!' : `Боз ${left} вайронкунӣ — ва шумо блок мешавед.`}</p>
    <button class="btn p lg" onClick=${onClose} autofocus>Фаҳмидам, идома медиҳам</button>
  </div></div>`;
}

export function SetView({ user, lid, data, kind, i, isExam, reload, needFull, goFull, leaveFull, warn, onWarnClose, Main = 'main' }) {
  const [ask, setAsk] = useState(false); const [busy, setBusy] = useState(false);
  const L = data.lesson, ex = data.exam, ps = data.sets[kind];
  const sv = ps.filter(p => p.solved).length, count = ex?.count ?? 0;
  const all = ['class', 'home', 'extra'].flatMap(k => data.sets[k] || []);
  const href = (k, j) => `#/set/${lid}/${k}/${j}`;
  const finish = async () => { setBusy(true); try { await api(`/api/lessons/${lid}/exam/finish`, { method: 'POST' }); setAsk(false); leaveFull(); reload(true); } catch (e) { toast(e.message); } finally { setBusy(false); } };
  return html`<div class=${'setlay' + (isExam ? ' examlay' : '')}>
    <aside class="setside" aria-label="Масъалаҳои маҷмӯа">
      ${!isExam && html`<a class="small backlink" href="#/course">← Нақшаи курс</a>`}
      <div class="kicker acc">${isExam ? 'Имтиҳон' : setName(L.kind, kind, true)}</div>
      <div class="small muted setlesson">${L.title}</div>
      ${isExam && ex.variant ? html`<div class="examvar">Варианти <b>${VNAME[ex.variant]}</b></div>` : html`<div class="settabs" role="tablist">${['class', 'home', 'extra'].filter(k => (data.sets[k] || []).length).map(k => { const s2 = data.sets[k]; return html`<a role="tab" aria-selected=${k === kind} class=${'settab' + (k === kind ? ' on' : '')} href=${href(k, 0)}>${L.kind === 'exam' ? { class: 'A', home: 'B', extra: 'Мураккаб' }[k] : setName(L.kind, k)}<small>${s2.filter(p => p.solved).length}/${s2.length}</small></a>`; })}</div>`}
      ${isExam && L.exam_end && html`<${Countdown} to=${L.exam_end} label="То анҷоми имтиҳон" size="side" note=${`Соати ${fTime(L.exam_end)} имтиҳон худкор тамом мешавад`} onEnd=${() => reload(true)} />`}
      ${isExam && html`<div class=${'examguard' + (count ? ' warn' : '')}>🛡️ Вайронкунӣ: <b>${count} аз 3</b><div class="small">Copy, paste, рафтан ба равзанаи дигар, Esc ва «Ақиб» манъ аст.</div></div>`}
      <div class="progcard">
        <div class="row"><span class="pico" aria-hidden="true">🔥</span><b>Пешрафт</b><div class="spacer"></div><b class="pnum">${sv}/${ps.length}</b></div>
        <div class="bar"><i style=${`width:${(100 * sv) / ps.length}%`}></i></div>
        ${sv === ps.length ? html`<div class="pdone">🎉 Ҳамаи масъалаҳо ҳал шуданд!</div>` : ''}
      </div>
      <div class="listcard">
        <div class="small muted">Гузашт: <b class="pnum2">${sv} / ${ps.length}</b></div>
        <nav class="setlist">${ps.map((p, j) => html`<a href=${href(kind, j)} class=${'setitem' + (j === i ? ' on' : '') + (p.solved ? ' solved' : '')} aria-current=${j === i ? 'page' : undefined}>
          <span class="n">${j + 1}</span><span class="t">${p.title}</span><span class=${'ok' + (p.solved ? '' : ' no')} aria-label=${p.solved ? 'ҳал шуд' : 'ҳал нашуд'}>${p.solved ? '✓' : ''}</span></a>`)}</nav>
      </div>
      ${isExam && html`<button class="btn finishbtn" onClick=${() => setAsk(true)}>✓ Имтиҳонро тамом кардам</button>`}
    </aside>
    ${isExam && L.exam_end && html`<div class="examtimer-pill"><${Countdown} to=${L.exam_end} size="pill" /></div>`}
    <${Main} class="setmain">
      <${Workspace} key=${ps[i].id} user=${user} pid=${ps[i].id} lessonId=${Number(lid)} exam=${isExam} num=${i + 1}
        nav=${{ prev: i > 0 ? href(kind, i - 1) : null, next: i < ps.length - 1 ? href(kind, i + 1) : null }} exitHref=${isExam ? null : '#/course'} />
    <//>
    ${needFull && html`<div class="examwarn-bg"><div class="examwarn calm"><div class="ew-ico">⛶</div><h2>Имтиҳон дар экрани пурра мегузарад</h2>
      <p class="ew-why">Барои идома додан тугмаро пахш кунед.</p>${L.exam_end && html`<${Countdown} to=${L.exam_end} label="То анҷоми имтиҳон" size="mid" />`}<button class="btn p lg" onClick=${goFull}>Ба экрани пурра баргард</button></div></div>`}
    ${warn && html`<${ExamWarn} w=${warn} onClose=${onWarnClose} />`}
    ${ask && html`<${Modal} title="Имтиҳонро тамом мекунед?" onClose=${() => setAsk(false)}>
      <p>Ҳал шуд: <b>${all.filter(p => p.solved).length}</b> аз ${all.length} масъала — <b>${all.filter(p => p.solved).length * 10} / ${all.length * 10} хол (${Math.round((100 * all.filter(p => p.solved).length) / all.length)}%)</b>.</p>
      <p>Баъд аз тамом кардан шумо ба ин имтиҳон <b>баргашта наметавонед</b> (танҳо устод метавонад боз кушояд).</p>
      <div class="row"><button class="btn p" disabled=${busy} onClick=${finish}>Ҳа, тамом кардам</button><button class="btn" onClick=${() => setAsk(false)}>Не, идома медиҳам</button></div>
    <//>`}
  </div>`;
}
