// Ҳисоби волидон: саҳифаи волидон ва тугмаи устод барои сохтани ҳисоб
import { html, useState, api, useLoad, useEvents, Loading, ErrorBox, Empty, Modal, toast, copyText, fDate } from './lib.js';
import { Icon, Stage, Sec, Num, Meter, PwCard, weekPhoto, intoView, nb } from './ui.js';

const ATT = { present: ['Ҳозир', 'v-ok', 'check'], late: ['Дер омад', 'v-warn', 'clock'], absent: ['Ғоиб', 'v-bad', 'x'] };
const ddmm = d => d.split('-').reverse().slice(0, 2).join('.');
const curWeek = k => [...(k.weeks || [])].reverse().find(w => w.percent != null) || k.weeks?.[0];
const BAD = { tone: 'bad' };

export function ParentHome() {
  const [{ data, loading, error }, reload] = useLoad(() => api('/api/parent/home'));
  if (loading) return html`<${Loading} />`;
  if (error && !data) return html`<div class="page"><${ErrorBox} error=${error} retry=${reload} /></div>`;
  return html`<${Stage} photo=${weekPhoto(data.children[0]?.group && curWeek(data.children[0])?.week)} title="Ассалому алейкум!" sub="Дар ин ҷо мебинед, ки фарзанди шумо чӣ тавр мехонад: ҳозирӣ, холҳо ва вазифаи хонагӣ." />
  <div class="page parent">
    <${ParentTelegram} />
    ${!data.children.length && html`<${Empty} title="Фарзанд пайваст нест" icon="family">Ҳанӯз ягон шогирд ба ин ҳисоб пайваст нашудааст. Ба устод муроҷиат кунед.<//>`}
    ${data.children.map(k => html`<${ChildCard} k=${k} key=${k.id || k.name} />`)}
  </div>`;
}

function ParentTelegram() {
  const [{ data }, reload] = useLoad(() => api('/api/parent/telegram'));
  if (!data?.on) return null;
  return html`<section class="ptg"><${Icon} n="send" s=${24} /><div><b>Хабар дар Telegram</b>
      <p>${data.linked ? 'Пайваст аст. Вақте устод ҳозирӣ ё хол мегузорад, ба Telegram-и шумо хабар меояд.' : 'Пахш кунед → дар Telegram «Start»-ро пахш кунед. Баъд ҳозирӣ ва холи фарзандатон ба Telegram меояд.'}</p></div>
    ${data.linked ? html`<span class="v v-ok"><${Icon} n="check" />Пайваст</span>` : html`<a class="btn p" href=${data.url} target="_blank" rel="noopener" onClick=${() => setTimeout(reload, 15000)}>Пайваст кун<${Icon} n="out" s=${16} /></a>`}
  </section>`;
}

function ChildCard({ k }) {
  const cur = curWeek(k);
  const [wk, setWk] = useState(cur?.week || 1);
  if (!k.group) return html`<section class="child"><h2 class="ch-n">${k.name}</h2><p class="muted">Ҳанӯз дар гурӯҳ нест.</p></section>`;
  const w = k.weeks.find(x => x.week === wk) || cur, a = k.attendance;
  return html`<section class="child">
    <header class="ch-h"><h2 class="ch-n">${k.name}</h2><div class="kicker"><span>${nb(k.group.name)}</span><span>Устод: ${k.group.teacher}</span>${k.lastActive ? html`<span>${`Охирин бор масъала фиристод: ${fDate(k.lastActive)}`}</span>` : ''}</div></header>
    <div class="figs four">
      <div><div class="fig">${k.overall == null ? '–' : html`<${Num} v=${k.overall} /><small>%</small>`}</div><div class="lab">Натиҷаи умумӣ</div></div>
      <div><div class="fig"><${Num} v=${a.present + a.late} /><small>/${a.days}</small></div><div class="lab">Ба дарс омад</div></div>
      <div class=${a.absent ? 'bad' : ''}><div class="fig"><${Num} v=${a.absent} /></div><div class="lab">Ғоибӣ</div></div>
      <div><div class="fig"><${Num} v=${k.solvedTotal} /></div><div class="lab">Масъала ҳал кард</div></div>
    </div>
    <div class="grid2">
      <${Sec} title="Журнал" aside=${html`Натиҷаи ҳафтаи ${w.week}: <b class="ch-wk">${w.percent == null ? '–' : w.percent + '%'}</b>${w.bonus ? ` · бонус +${w.bonus}` : ''}`}>
        <div class="seg">${k.weeks.map(x => html`<button ref=${x.week === wk ? intoView : null} class=${x.week === wk ? 'on' : ''} onClick=${() => setWk(x.week)}>${`Ҳафтаи ${x.week}`}</button>`)}</div>
        <ul class="rows ch-days" key=${wk}>${w.days.map(d => { const t = ATT[d.att]; return html`<li class="rw"><span class="ch-d tnum">${ddmm(d.date)}</span><span class="grow t1">${d.kind === 'exam' ? 'Имтиҳон' : d.title}</span>
          ${t ? html`<span class=${'v small ' + t[1]}><${Icon} n=${t[2]} s=${16} /><span>${t[0]}</span></span>` : ''}
          <span class="ch-s tnum">${d.score == null ? html`<span class="muted">–</span>` : html`<b>${d.score}</b><small>/${d.max}</small>`}</span></li>`; })}</ul><//>
      <${Sec} title="Вазифаи хонагӣ">${!k.homework.length ? html`<p class="muted">Ҳанӯз вазифа нест.</p>`
        : html`<ul class="prog">${k.homework.map(h => html`<li><span class="pg-t">${h.title} <span class="muted small tnum">${ddmm(h.date)}</span></span><span class="pg-n tnum">${`${h.solved}/${h.total}`}</span><span class=${'bar' + (h.solved >= h.total ? ' full' : '')}><i style=${`--v:${h.total ? (100 * h.solved) / h.total : 0}%`}></i></span></li>`)}</ul>`}<//>
    </div>
  </section>`;
}

const tgShare = msg => `https://t.me/share/url?url=${encodeURIComponent(location.origin)}&text=${encodeURIComponent(msg)}`;
const TgLink = ({ msg }) => html`<a class="btn" href=${tgShare(msg)} target="_blank" rel="noopener">Telegram<${Icon} n="out" s=${16} /></a>`;
const CopyMsg = ({ msg }) => html`<button class="btn p" onClick=${() => copyText(msg, 'Нусха шуд.')}><${Icon} n="copy" />Нусха бардор</button>`;

// Устод: сохтани ҳисоби волидон ва фиристодани логин/парол
export function ParentAccount({ s, onClose }) {
  const [{ data, loading }] = useLoad(() => api(`/api/students/${s.id}/parent`), [s.id]);
  const [res, setRes] = useState(null); const [busy, setBusy] = useState(false);
  const make = async () => { setBusy(true); try { setRes(await api(`/api/students/${s.id}/parent`, { method: 'POST', body: {} })); } catch (e) { toast(e.message, BAD); } finally { setBusy(false); } };
  const msg = res && `Ассалому алейкум!\nБарои дидани натиҷаҳои ${res.student} дар ILMSPACE CodeLab:\nСайт: ${location.origin}\nЛогин: ${res.login}\nПарол: ${res.password}\n\nДар сайт ҳозирӣ, холҳо ва вазифаи хонагии фарзандатонро мебинед.${res.tg ? `\n\nБарои гирифтани хабар дар Telegram (ҳозирӣ ва хол) ин силкаро пахш кунед ва «Start»-ро пахш кунед:\n${res.tg}` : ''}`;
  const phone = s.info?.father_phone || s.info?.mother_phone || '';
  const wa = (() => { let d = String(phone).replace(/\D/g, ''); if (d.length === 9) d = '992' + d; return d.length >= 10 ? d : ''; })();
  return html`<${Modal} title=${'Ҳисоби волидон — ' + s.name} onClose=${onClose}>
    ${loading ? html`<${Loading} inline />` : res ? html`<div class="form">
      <div class="notice warn">Паролро ҳозир нусха кунед ё фиристед — баъд он дигар нишон дода намешавад.</div>
      <${PwCard} login=${res.login} password=${res.password} />
      <div class="ask-b wrap"><a class=${'btn' + (wa ? '' : ' disabled')} href=${wa ? `https://wa.me/${wa}?text=${encodeURIComponent(msg)}` : undefined} target="_blank" rel="noopener" aria-disabled=${wa ? 'false' : 'true'}>WhatsApp<${Icon} n="out" s=${16} /></a><${TgLink} msg=${msg} /><${CopyMsg} msg=${msg} /></div>
      ${!wa && html`<p class="hint">Барои WhatsApp рақами падар ё модарро дар «Маълумоти шогирд» нависед.</p>`}
    </div>` : html`<div class="form">
      <p>Волидон бо ин ҳисоб медароянд ва <b>танҳо фарзанди худро</b> мебинанд: ҳозирӣ, холҳо, фоизи ҳафта ва вазифаи хонагӣ. Шогирдони дигар, код ва шарҳҳои шумо нишон дода намешаванд.</p>
      ${data?.exists ? html`<div class="notice">Ҳисоб аллакай ҳаст: <b class="mono">${data.login}</b>. Агар волидон паролро гум карда бошанд — пароли нав диҳед.</div>` : ''}
      <div><button class="btn p" disabled=${busy} onClick=${make}><${Icon} n=${data?.exists ? 'key' : 'plus'} />${data?.exists ? 'Пароли нав деҳ' : 'Ҳисоби волидон соз'}</button></div>
    </div>`}
  <//>`;
}

// Ҳисоби устоди нав (барои ҳамкор) — дар профили устод
export function TeacherAccounts() {
  const [{ data, loading }, reload] = useLoad(() => api('/api/teachers'), []);
  const [f, setF] = useState({ name: '', login: '' }); const [res, setRes] = useState(null); const [busy, setBusy] = useState(false);
  const run = async fn => { setBusy(true); try { setRes(await fn()); reload(true); } catch (e) { toast(e.message, BAD); } finally { setBusy(false); } };
  const make = e => { e.preventDefault(); run(async () => { const r = await api('/api/teachers', { method: 'POST', body: f }); setF({ name: '', login: '' }); return r; }); };
  const msg = res && `Ассалому алейкум, ${res.name}!\nҲисоби устод дар ILMSPACE CodeLab:\nСайт: ${location.origin}\nЛогин: ${res.login}\nПарол: ${res.password}`;
  return html`<div class="tacc">
    <${TeacherRequests} onDone=${() => reload(true)} />
    ${loading ? html`<${Loading} inline />` : data?.length ? html`<div class="rows">${data.map(t => html`<div class="rw" key=${t.id}><span class="grow"><span class="t1">${t.name}</span><span class="t2 mono">${t.login}</span></span>
      <button class="btn sm" disabled=${busy} onClick=${() => run(() => api(`/api/teachers/${t.id}/password`, { method: 'POST', body: {} }))}>Пароли нав</button></div>`)}</div>` : ''}
    <form class="form" onSubmit=${make}><div><h3>Устоди нав илова кун</h3><p class="muted small">Барои ҳамкоратон ҳисоби устод созед. Ӯ гурӯҳҳои худро месозад ва шогирдони шуморо намебинад.</p></div>
      <label class="f">Ном ва насаб<input class="i" value=${f.name} onInput=${e => setF({ ...f, name: e.target.value })} placeholder="Ном ва насаби устод" autocomplete="off" /></label>
      <label class="f">Логин<input class="i mono" autocapitalize="off" autocomplete="off" spellcheck=${false} value=${f.login} onInput=${e => setF({ ...f, login: e.target.value })} placeholder="масалан: ustod2" /></label>
      <div><button class="btn" disabled=${busy || f.name.trim().length < 2 || f.login.trim().length < 3}><${Icon} n="plus" />Соз</button></div></form>
    ${res && html`<${Modal} title=${res.name} onClose=${() => setRes(null)}><div class="form">
      <div class="notice warn">Паролро ҳозир нусха кунед — баъд он дигар нишон дода намешавад.</div>
      <${PwCard} login=${res.login} password=${res.password} />
      <div class="ask-b wrap"><${TgLink} msg=${msg} /><${CopyMsg} msg=${msg} /></div></div><//>`}
  </div>`;
}

// Дархостҳои устодони нав (аз саҳифаи «Сабти ном → Устод»)
export function TeacherRequests({ onDone, banner }) {
  const [{ data }, reload] = useLoad(() => api('/api/teachers/requests'));
  const [busy, setBusy] = useState(false);
  useEvents(ev => { if (ev.type === 'teacher_request') reload(true); });
  if (!data?.length) return null;
  if (banner) return html`<section class="att"><div class="att-h"><h2><${Icon} n="user" />Устоди нав</h2></div><div class="rows"><a class="rw" href="#/profile"><span class="grow t1">${`${data.length} устоди нав интизори тасдиқ`}</span><${Icon} n="right" cls="go" /></a></div></section>`;
  const act = async (r, action) => { setBusy(true); try { await api(`/api/teachers/requests/${r.id}`, { method: 'POST', body: { action } }); toast(action === 'reject' ? 'Дархост рад шуд.' : `${r.name} акнун устод аст.`, { tone: 'ok' }); reload(true); onDone?.(); } catch (e) { toast(e.message, BAD); } finally { setBusy(false); } };
  return html`<section class="att"><div class="att-h"><h2><${Icon} n="userplus" />${`Дархостҳои устодон: ${data.length}`}</h2></div>
    <div class="rows">${data.map(r => html`<div class="rw two" key=${r.id}><span class="grow"><span class="t1">${r.name}</span><span class="t2">${r.login} · ${fDate(r.created_at)}</span></span>
      <button class="btn sm ghost" disabled=${busy} onClick=${() => act(r, 'reject')}>Рад</button><button class="btn p sm" disabled=${busy} onClick=${() => act(r, 'approve')}>Қабул</button></div>`)}</div></section>`;
}
