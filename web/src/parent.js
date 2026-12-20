// Ҳисоби волидон: саҳифаи волидон ва тугмаи устод барои сохтани ҳисоб
import { html, useState, api, useLoad, useEvents, Loading, ErrorBox, Modal, toast, fDate } from './lib.js';

const ATT = { present: ['✓', 'ok', 'Ҳозир'], late: ['⏰', 'warn', 'Дер омад'], absent: ['✗', 'bad', 'Ғоиб'] };
const pctClass = v => v == null ? '' : v >= 75 ? 'hi' : v >= 50 ? 'mid' : 'lo';
const ddmm = d => d.split('-').reverse().slice(0, 2).join('.');

export function ParentHome({ user }) {
  const [{ data, loading, error }, reload] = useLoad(() => api('/api/parent/home'));
  if (loading) return html`<${Loading} />`;
  if (error && !data) return html`<div class="page"><${ErrorBox} error=${error} retry=${reload} /></div>`;
  return html`<div class="page parentpage">
    <div class="shero"><div class="sh-txt"><h1>Ассалому алейкум! 👋</h1><div class="sh-sub">Дар ин ҷо мебинед, ки фарзанди шумо чӣ тавр мехонад: ҳозирӣ, холҳо ва вазифаи хонагӣ.</div></div></div>
    <${ParentTelegram} />
    ${!data.children.length && html`<div class="card">Ҳанӯз ягон шогирд ба ин ҳисоб пайваст нашудааст. Ба устод муроҷиат кунед.</div>`}
    ${data.children.map(k => html`<${ChildCard} k=${k} />`)}
  </div>`;
}

function ParentTelegram() {
  const [{ data }, reload] = useLoad(() => api('/api/parent/telegram'));
  if (!data?.on) return null;
  return html`<div class="card ptg">
    <div class="ptg-ic">📲</div>
    <div style="flex:1"><b>Хабар дар Telegram</b>
      <div class="small muted">${data.linked ? 'Пайваст аст. Вақте устод ҳозирӣ ё хол мегузорад, ба Telegram-и шумо хабар меояд.' : 'Пахш кунед → дар Telegram «Start»-ро пахш кунед. Баъд ҳозирӣ ва холи фарзандатон ба Telegram меояд.'}</div></div>
    ${data.linked ? html`<span class="badge ok">✓ Пайваст</span>`
      : html`<a class="btn p" href=${data.url} target="_blank" rel="noopener" onClick=${() => setTimeout(reload, 15000)}>Пайваст кун</a>`}
  </div>`;
}

function ChildCard({ k }) {
  if (!k.group) return html`<div class="card"><h2>${k.name}</h2><div class="muted">Ҳанӯз дар гурӯҳ нест.</div></div>`;
  const cur = [...k.weeks].reverse().find(w => w.percent != null) || k.weeks[0];
  const [wk, setWk] = useState(cur?.week || 1);
  const w = k.weeks.find(x => x.week === wk) || cur;
  const a = k.attendance;
  return html`<section class="pchild">
    <div class="pc-head"><span class="pc-av">${k.name.trim().charAt(0).toUpperCase()}</span>
      <div style="flex:1"><h2>${k.name}</h2><div class="muted">👥 ${k.group.name} · Устод: ${k.group.teacher}</div></div></div>
    <div class="pc-stats">
      <div class=${'pc-stat ' + pctClass(k.overall)}><b>${k.overall == null ? '–' : k.overall + '%'}</b><span>Натиҷаи умумӣ</span></div>
      <div class="pc-stat"><b>${a.present + a.late}<small> / ${a.days}</small></b><span>Ба дарс омад</span></div>
      <div class=${'pc-stat' + (a.absent ? ' lo' : '')}><b>${a.absent}</b><span>Ғоибӣ</span></div>
      <div class="pc-stat"><b>${k.solvedTotal}</b><span>Масъала ҳал кард</span></div>
    </div>
    ${k.lastActive && html`<div class="small muted" style="margin:-4px 0 12px">Охирин бор масъала фиристод: <b>${fDate(k.lastActive)}</b></div>`}
    <div class="pc-sec"><div class="row" style="align-items:center;gap:8px"><h3 style="margin:0;flex:1">📒 Журнал</h3>
      <div class="seg">${k.weeks.map(x => html`<button class=${x.week === wk ? 'on' : ''} onClick=${() => setWk(x.week)}>Ҳафтаи ${x.week}</button>`)}</div></div>
      <div class="pc-days">${w.days.map(d => { const t = ATT[d.att]; return html`<div class=${'pc-day' + (d.kind === 'exam' ? ' exam' : '')}>
        <div class="pc-dd">${ddmm(d.date)}</div><div class="pc-dt">${d.kind === 'exam' ? '🛡️ Имтиҳон' : d.title}</div>
        <div class=${'pc-att ' + (t ? t[1] : '')}>${t ? `${t[0]} ${t[2]}` : '—'}</div>
        <div class="pc-sc">${d.score == null ? '–' : html`<b>${d.score}</b><small>/${d.max}</small>`}</div></div>`; })}</div>
      <div class="pc-wk">Натиҷаи ҳафтаи ${w.week}: <b class=${'pct ' + pctClass(w.percent)}>${w.percent == null ? '–' : w.percent + '%'}</b>${w.bonus ? html` · бонус +${w.bonus}` : ''}</div></div>
    <div class="pc-sec"><h3>🏠 Вазифаи хонагӣ</h3>
      ${!k.homework.length ? html`<div class="muted">Ҳанӯз вазифа нест.</div>` : k.homework.map(h => { const p = h.total ? Math.round((100 * h.solved) / h.total) : 0; return html`<div class="pc-hw">
        <span class="pc-dd">${ddmm(h.date)}</span><span class="pc-dt">${h.title}</span><div class="tst-bar" style="flex:1;max-width:220px"><i style=${`width:${p}%`}></i></div><b>${h.solved}/${h.total}</b></div>`; })}</div>
  </section>`;
}

// Устод: сохтани ҳисоби волидон ва фиристодани логин/парол
export function ParentAccount({ s, onClose }) {
  const [{ data, loading }] = useLoad(() => api(`/api/students/${s.id}/parent`), [s.id]);
  const [res, setRes] = useState(null); const [busy, setBusy] = useState(false);
  const make = async () => { setBusy(true); try { setRes(await api(`/api/students/${s.id}/parent`, { method: 'POST', body: {} })); } catch (e) { toast(e.message); } finally { setBusy(false); } };
  const msg = res && `Ассалому алейкум!\nБарои дидани натиҷаҳои ${res.student} дар ILMSPACE CodeLab:\n🌐 ${location.origin}\n👤 Логин: ${res.login}\n🔑 Парол: ${res.password}\n\nДар сайт ҳозирӣ, холҳо ва вазифаи хонагии фарзандатонро мебинед.${res.tg ? `\n\n📲 Барои гирифтани хабар дар Telegram (ҳозирӣ ва хол) ин силкаро пахш кунед ва «Start»-ро пахш кунед:\n${res.tg}` : ''}`;
  const phone = s.info?.father_phone || s.info?.mother_phone || '';
  const wa = (() => { let d = String(phone).replace(/\D/g, ''); if (d.length === 9) d = '992' + d; return d.length >= 10 ? d : ''; })();
  return html`<${Modal} title=${'👨‍👩‍👦 Ҳисоби волидон — ' + s.name} onClose=${onClose}>
    ${loading ? html`<${Loading} />` : res ? html`<div class="col" style="gap:10px">
      <div class="notice warn">Паролро ҳозир нусха кунед ё фиристед — баъд он дигар нишон дода намешавад.</div>
      <div class="pa-cred"><div><span>Логин</span><b class="mono">${res.login}</b></div><div><span>Парол</span><b class="mono">${res.password}</b></div></div>
      <div class="row" style="gap:8px">
        <button class="btn p" onClick=${async () => { try { await navigator.clipboard.writeText(msg); toast('✓ Нусха шуд.'); } catch { toast('Нусха нашуд.'); } }}>📋 Нусха бардор</button>
        <a class=${'btn wa' + (wa ? '' : ' disabled')} href=${wa ? `https://wa.me/${wa}?text=${encodeURIComponent(msg)}` : undefined} target="_blank" rel="noopener">WhatsApp</a>
        <a class="btn tg" href=${`https://t.me/share/url?url=${encodeURIComponent(location.origin)}&text=${encodeURIComponent(msg)}`} target="_blank" rel="noopener">Telegram</a></div>
      ${!wa && html`<div class="small muted">Барои WhatsApp рақами падар ё модарро дар «Маълумоти шогирд» нависед.</div>`}
    </div>` : html`<div class="col" style="gap:12px">
      <p style="margin:0">Волидон бо ин ҳисоб медароянд ва <b>танҳо фарзанди худро</b> мебинанд: ҳозирӣ, холҳо, фоизи ҳафта ва вазифаи хонагӣ. Шогирдони дигар, код ва шарҳҳои шумо нишон дода намешаванд.</p>
      ${data?.exists ? html`<div class="notice">Ҳисоб аллакай ҳаст: <b class="mono">${data.login}</b>. Агар волидон паролро гум карда бошанд — пароли нав диҳед.</div>` : ''}
      <div><button class="btn p lg" disabled=${busy} onClick=${make}>${data?.exists ? '🔑 Пароли нав деҳ' : '➕ Ҳисоби волидон соз'}</button></div>
    </div>`}
  <//>`;
}

// Ҳисоби устоди нав (барои ҳамкор) — дар профили устод
export function TeacherAccounts() {
  const [{ data, loading }, reload] = useLoad(() => api('/api/teachers'), []);
  const [f, setF] = useState({ name: '', login: '' }); const [res, setRes] = useState(null); const [busy, setBusy] = useState(false);
  const run = async (fn) => { setBusy(true); try { setRes(await fn()); reload(); } catch (e) { toast(e.message); } finally { setBusy(false); } };
  const make = () => run(async () => { const r = await api('/api/teachers', { method: 'POST', body: f }); setF({ name: '', login: '' }); return r; });
  const msg = res && `Ассалому алейкум, ${res.name}!\nҲисоби устод дар ILMSPACE CodeLab:\n🌐 ${location.origin}\n👤 Логин: ${res.login}\n🔑 Парол: ${res.password}`;
  return html`<div class="card ta-card">
    <${TeacherRequests} onDone=${reload} />
    <h3 style="margin:0 0 6px">👩‍🏫 Устоди нав илова кун</h3>
    <p class="small muted" style="margin:0 0 12px">Барои ҳамкоратон ҳисоби устод созед. Ӯ гурӯҳҳои худро месозад ва шогирдони шуморо намебинад.</p>
    ${res && html`<div class="col" style="gap:10px;margin-bottom:14px">
      <div class="notice warn">Паролро ҳозир нусха кунед — баъд он дигар нишон дода намешавад.</div>
      <div class="pa-cred"><div><span>Логин</span><b class="mono">${res.login}</b></div><div><span>Парол</span><b class="mono">${res.password}</b></div></div>
      <div class="row" style="gap:8px">
        <button class="btn p" onClick=${async () => { try { await navigator.clipboard.writeText(msg); toast('✓ Нусха шуд.'); } catch { toast('Нусха нашуд.'); } }}>📋 Нусха бардор</button>
        <a class="btn tg" href=${`https://t.me/share/url?url=${encodeURIComponent(location.origin)}&text=${encodeURIComponent(msg)}`} target="_blank" rel="noopener">Telegram</a>
        <button class="btn" onClick=${() => setRes(null)}>Пӯшидан</button></div>
    </div>`}
    <div class="ta-form">
      <label class="f">Ном ва насаб<input class="i" value=${f.name} onInput=${e => setF({ ...f, name: e.target.value })} placeholder="Ном ва насаби устод" /></label>
      <label class="f">Логин<input class="i mono" autocapitalize="off" value=${f.login} onInput=${e => setF({ ...f, login: e.target.value })} placeholder="масалан: ustod2" /></label>
      <button class="btn p" disabled=${busy || f.name.trim().length < 2 || f.login.trim().length < 3} onClick=${make}>➕ Соз</button>
    </div>
    ${loading ? html`<${Loading} />` : data?.length ? html`<div class="ta-list">
      ${data.map(t => html`<div class="ta-row" key=${t.id}><div><b>${t.name}</b> <span class="mono muted">${t.login}</span></div>
        <button class="btn sm" disabled=${busy} onClick=${() => run(() => api(`/api/teachers/${t.id}/password`, { method: 'POST', body: {} }))}>🔑 Пароли нав</button></div>`)}
    </div>` : ''}
  </div>`;
}

// Дархостҳои устодони нав (аз саҳифаи «Сабти ном → Устод»)
export function TeacherRequests({ onDone, banner }) {
  const [{ data }, reload] = useLoad(() => api('/api/teachers/requests'));
  const [busy, setBusy] = useState(false);
  useEvents(ev => { if (ev.type === 'teacher_request') reload(true); });
  if (!data?.length) return null;
  if (banner) return html`<a class="treq-banner" href="#/profile">👩‍🏫 <b>${data.length}</b> устоди нав интизори тасдиқ — пахш кунед</a>`;
  const act = async (r, action) => { setBusy(true); try { await api(`/api/teachers/requests/${r.id}`, { method: 'POST', body: { action } }); toast(action === 'reject' ? 'Дархост рад шуд.' : `✅ ${r.name} акнун устод аст.`); reload(true); onDone?.(); } catch (e) { toast(e.message); } finally { setBusy(false); } };
  return html`<div class="treq">
    <h3 style="margin:0 0 8px">🔔 Дархостҳои устодон: ${data.length}</h3>
    ${data.map(r => html`<div class="ta-row" key=${r.id}><div><b>${r.name}</b> <span class="mono muted">${r.login}</span><div class="small muted">${fDate(r.created_at)}</div></div>
      <div class="row" style="gap:6px"><button class="btn p sm" disabled=${busy} onClick=${() => act(r, 'approve')}>✓ Қабул</button><button class="btn sm" disabled=${busy} onClick=${() => act(r, 'reject')}>✕ Рад</button></div></div>`)}
  </div>`;
}
