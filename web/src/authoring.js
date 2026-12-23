// Муҳаррири масъала ва муҳаррири қолаби дарс: як ҷараён аз боло ба поён, дар чап — номи қисм, дар рост — майдонҳо
import { html, useState, useEffect, api, useLoad, Loading, ErrorBox, Modal, ask, toast, TOPIC, TOPIC_KEYS, fDateTime } from './lib.js';
import { Icon } from './ui.js';
import { CodeEditor } from './editor.js';
import { CompileError, NotConfigured, Io } from './result.js';

const BAD = { tone: 'bad' }, OK = { tone: 'ok' };
/** Қисми форма */
const Part = ({ title, hint, side, children }) => html`<section class="epart"><div class="ep-h"><h2>${title}</h2>${hint ? html`<p class="hint">${hint}</p>` : ''}${side || ''}</div><div class="ep-b">${children}</div></section>`;
const AddBtn = ({ t, onClick }) => html`<button type="button" class="btn sm" onClick=${onClick}><${Icon} n="plus" s=${16} />${t}</button>`;
const DelBtn = ({ onClick }) => html`<button type="button" class="tool del" onClick=${onClick} aria-label="Нест кун" title="Нест кун"><${Icon} n="trash" /></button>`;
const CodeBox = ({ value, onChange, label, big }) => html`<div class=${'edbox ce' + (big ? ' big' : '')}><${CodeEditor} value=${value} onChange=${onChange} fontSize=${15} label=${label} /></div>`;

export function ProblemEditor({ id }) {
  const [{ data, loading, error }, reload] = useLoad(() => api(`/api/problems/${id}`), [id]);
  const [d, setD] = useState(null);
  const [topic, setTopic] = useState('io');
  const [ptags, setPtags] = useState('');
  const [check, setCheck] = useState(null); const [busy, setBusy] = useState(''); const [preview, setPreview] = useState(false); const [dirty, setDirty] = useState(false);
  useEffect(() => {
    if (!data) return;
    setD(structuredClone(data.draft || data.published)); setTopic(data.topic); setPtags((data.practice_tags || []).join(', ')); setDirty(false);
  }, [data]);
  if (loading || (data && !d)) return html`<${Loading} />`;
  if (error) return html`<div class="page"><${ErrorBox} error=${error} retry=${reload} /></div>`;
  const set = (k, v) => { setD(x => ({ ...x, [k]: v })); setDirty(true); };
  const setArr = (k, i, f, v) => { setD(x => { const a = [...x[k]]; a[i] = typeof a[i] === 'object' ? { ...a[i], [f]: v } : v; return { ...x, [k]: a }; }); setDirty(true); };
  const drop = (k, i) => set(k, d[k].filter((_, j) => j !== i));
  const saveDraft = async () => { await api(`/api/problems/${id}/draft`, { method: 'PUT', body: { data: d, topic, practice_tags: ptags.split(',').map(s => s.trim()).filter(Boolean) } }); setDirty(false); };
  const toTop = () => scrollTo({ top: 0, behavior: 'smooth' });   // натиҷаи санҷиш дар болои саҳифа мебарояд
  const doSave = async () => { setBusy('save'); try { await saveDraft(); toast('Тағйирот захира шуд (ҳанӯз нашр нашудааст).', OK); } catch (e) { toast(e.message, BAD); } finally { setBusy(''); } };
  const doCheck = async () => { setBusy('check'); setCheck(null); try { setCheck(await api(`/api/problems/${id}/check`, { method: 'POST', body: { data: d } })); toTop(); } catch (e) { toast(e.message, BAD); } finally { setBusy(''); } };
  const doPublish = async () => {
    setBusy('pub'); setCheck(null);
    try { await saveDraft(); const r = await api(`/api/problems/${id}/publish`, { method: 'POST' }); toast(`Версияи ${r.version} нашр шуд. Кӯшишҳои пешина бо версияи худ мемонанд.`, OK); reload(); }
    catch (e) { if (e.data?.check) { setCheck(e.data.check); toTop(); } toast(e.message, BAD); } finally { setBusy(''); }
  };
  const tags = t => Array.isArray(t) ? t.join(', ') : t;
  const T = (k, t, rows, mono) => html`<label class="f">${t}<textarea class=${'i' + (mono ? ' mono' : '')} rows=${rows} value=${d[k]} onInput=${e => set(k, e.target.value)}></textarea></label>`;
  return html`<div class="page peditor">
    <${BackLink} />
    <header class="ph"><div><h1>${d.title || 'Масъалаи нав'}</h1>
      <div class="kicker"><span>${data.current_version ? `нашр: версияи ${data.current_version}` : 'нашр нашудааст'}</span>${(data.draft || dirty) ? html`<span class="v-warn">тағйироти нашрнашуда</span>` : ''}</div></div></header>
    <div class="ebar"><button class="btn" onClick=${() => setPreview(true)}><${Icon} n="eye" /><span>Аз назари шогирд бин</span></button>
      <button class="btn" onClick=${doCheck} disabled=${!!busy}>${busy === 'check' ? html`<span class="spin"></span>` : html`<${Icon} n="inspect" />`}<span>Ҳалли намунавиро бисанҷ</span></button>
      <span class="spacer"></span>
      <span class="e-acts"><button class="btn" onClick=${doSave} disabled=${!!busy}>${busy === 'save' ? html`<span class="spin"></span>` : ''}<span>Захира кун</span></button>
      <button class="btn p" onClick=${doPublish} disabled=${!!busy}>${busy === 'pub' ? html`<span class="spin"></span>` : ''}<span>Нашр кун</span></button></span></div>
    ${check && html`<${CheckResult} c=${check} />`}
    <${Part} title="Шарт">
      <div class="form3 ef"><label class="f">Ном<input class="i" value=${d.title} onInput=${e => set('title', e.target.value)} /></label>
        <label class="f">Мавзӯъ<select class="i" value=${topic} onChange=${e => { setTopic(e.target.value); setDirty(true); }}>${TOPIC_KEYS.map(k => html`<option value=${k}>${TOPIC[k]}</option>`)}</select></label>
        <label class="f">Сатҳ<select class="i" value=${d.level} onChange=${e => set('level', e.target.value)}>${['Осон', 'Миёна', 'Душвор'].map(x => html`<option>${x}</option>`)}</select></label></div>
      ${T('statement', 'Матни шарт', 5)}
      <div class="form2">${T('input', 'Формати вуруд', 2)}${T('output', 'Формати баромад', 2)}</div>
      <div class="form3 ef"><label class="f">Маҳдудиятҳо<input class="i" value=${d.constraints} onInput=${e => set('constraints', e.target.value)} /></label>
        <label class="f">Вақт (мс)<input class="i" type="number" value=${d.timeMs} onInput=${e => set('timeMs', Number(e.target.value))} /></label>
        <label class="f">Хотира (МБ)<input class="i" type="number" value=${d.memoryMb} onInput=${e => set('memoryMb', Number(e.target.value))} /></label></div><//>
    <${Part} title="Мисолҳо (кушода)" side=${html`<${AddBtn} t="Мисол" onClick=${() => set('examples', [...d.examples, { input: '', output: '', explain: '' }])} />`}>
      ${d.examples.map((ex, i) => html`<fieldset class="ex-e"><legend>${`Мисоли ${i + 1}`}</legend><${DelBtn} onClick=${() => drop('examples', i)} />
        <div class="form2"><label class="f">Вуруд<textarea class="i mono" rows="2" value=${ex.input} onInput=${e => setArr('examples', i, 'input', e.target.value)}></textarea></label>
          <label class="f">Баромад<textarea class="i mono" rows="2" value=${ex.output} onInput=${e => setArr('examples', i, 'output', e.target.value)}></textarea></label></div>
        <label class="f">Шарҳ<textarea class="i" rows="2" value=${ex.explain} onInput=${e => setArr('examples', i, 'explain', e.target.value)}></textarea></label></fieldset>`)}<//>
    <${Part} title="Ҳалли намунавӣ" hint="танҳо барои устод"><${CodeBox} big value=${d.solution} onChange=${v => set('solution', v)} label="Ҳалли намунавӣ" /><//>
    <${Part} title="Қолаби ибтидоӣ барои шогирд"><${CodeBox} value=${d.starter} onChange=${v => set('starter', v)} label="Қолаби ибтидоӣ барои шогирд" /><//>
    <${Part} title="Се ишораи пайдарпай">
      ${[0, 1, 2].map(i => html`<label class="f">${`Ишораи ${i + 1}`}<input class="i" value=${d.hints[i] || ''} onInput=${e => setArr('hints', i, null, e.target.value)} /></label>`)}
      <label class="f">Машқ барои тамғаҳо (тавсия ба шогирдоне, ки дар ин тамғаҳо афтоданд)<input class="i" value=${ptags} onInput=${e => { setPtags(e.target.value); setDirty(true); }} placeholder="баробарӣ, сифр" /></label><//>
    <${Part} title="Тестҳо" hint=${`${d.tests.length}; пинҳонӣ: ${d.tests.filter(t => t.hidden).length}`} side=${html`<${AddBtn} t="Тест" onClick=${() => set('tests', [...d.tests, { input: '', output: '', hidden: true, tags: [] }])} />`}>
      <ol class="tsts">${d.tests.map((t, i) => { const huge = t.input.length > 2000; return html`<li><b class="tnum muted">${i + 1}</b>
        <label class="f"><span>Вуруд</span><textarea class="i mono" rows="2" value=${huge ? t.input.slice(0, 200) + '…' : t.input} disabled=${huge} onInput=${e => setArr('tests', i, 'input', e.target.value)}></textarea>${huge && html`<small class="muted">${`Тести калон (${t.input.length} аломат)`}</small>`}</label>
        <label class="f"><span>Баромади интизоршуда</span><textarea class="i mono" rows="2" value=${t.output} onInput=${e => setArr('tests', i, 'output', e.target.value)}></textarea></label>
        <label class="f"><span>Тамғаҳо</span><input class="i" value=${tags(t.tags)} onInput=${e => setArr('tests', i, 'tags', e.target.value.split(',').map(x => x.trim()).filter(Boolean))} placeholder="баробарӣ, сифр" /></label>
        <label class="ck"><input type="checkbox" checked=${t.hidden} onChange=${e => setArr('tests', i, 'hidden', e.target.checked)} /><span>пинҳонӣ</span></label>
        <${DelBtn} onClick=${() => drop('tests', i)} /></li>`; })}</ol><//>
    ${data.versions.length > 0 && html`<p class="hint e-foot">Версияҳо: ${data.versions.map(v => `в.${v.version} (${fDateTime(v.published_at)})`).join(' · ')}. Кӯшишҳои кӯҳна ба версияи худ пайваст мемонанд.</p>`}
    ${preview && html`<${Modal} title="Аз назари шогирд" onClose=${() => setPreview(false)} wide><${StudentPreview} d=${d} topic=${topic} /><//>`}
  </div>`;
}

function CheckResult({ c }) {
  if (c.notConfigured) return html`<${NotConfigured} detail=${c.detail} steps=${c.steps} />`;
  if (c.verdict === 'SE') return html`<div class="notice warn">Хидмати санҷиш ҷавоб надод: ${c.detail}</div>`;
  if (c.verdict === 'CE') return html`<div class="notice bad"><b>Ҳалли намунавӣ компилятсия намешавад.</b><${CompileError} compile=${c.compile} explain=${c.compileExplain} /></div>`;
  if (c.verdict === 'AC') return html`<div class="notice ok"><b>Ҳалли намунавӣ аз ҳамаи ${c.total} мисол ва тест гузашт.</b> Масъаларо нашр кардан мумкин.</div>`;
  return html`<div class="notice bad"><b>${`Ҳалли намунавӣ аз ${c.mismatches.length} мисол/тест нагузашт`}</b> <span>${`(${c.passed}/${c.total} гузашт). Тест ё ҳалро ислоҳ кунед:`}</span>
    ${c.mismatches.map(m => html`<div class="testd"><div class="res-h"><b>${m.label}</b><span class="muted small">${m.status}</span></div>
      <div class="ios three"><${Io} t="Вуруд"><pre>${m.input.length > 300 ? m.input.slice(0, 300) + '…' : m.input}</pre><//><${Io} t="Дар тест навишта шуда"><pre>${m.expected}</pre><//><${Io} t="Ҳалли намунавӣ чоп кард" bad><pre>${m.actual || '(ҳеҷ чиз)'}</pre><//></div></div>`)}
  </div>`;
}

/** Ҳамон намуде, ки шогирд дар саҳифаи масъала мебинад */
function StudentPreview({ d, topic }) {
  return html`<h3 class="wsx-title">${d.title}</h3>
    <div class="wsx-meta"><span>${TOPIC[topic]}</span><span>${d.level}</span><span>${`${d.timeMs / 1000} с · ${d.memoryMb} МБ`}</span></div>
    <div class="stmt">${d.statement}</div>
    ${(d.input || d.output || d.constraints) && html`<dl class="io-desc">${d.input && html`<div><dt class="lbl">Вуруд</dt><dd><p>${d.input}</p></dd></div>`}${d.output && html`<div><dt class="lbl">Баромад</dt><dd><p>${d.output}</p></dd></div>`}${d.constraints && html`<div><dt class="lbl">Маҳдудиятҳо</dt><dd class="mono">${d.constraints}</dd></div>`}</dl>`}
    ${d.examples.map((ex, i) => html`<section class="sample"><h4 class="lbl">${`Мисоли ${i + 1}`}</h4><div class="ios two"><${Io} t="Вуруд"><pre>${ex.input}</pre><//><${Io} t="Баромад"><pre>${ex.output}</pre><//></div>${ex.explain && html`<div class="sample-why">${ex.explain}</div>`}</section>`)}
    <p class="notice info small e-note"><span>${`Тестҳои пинҳонӣ: ${d.tests.filter(t => t.hidden).length}`}</span> — шогирд онҳоро намебинад. Ҳалли намунавӣ ба шогирд нишон дода намешавад. Ишораҳо як-як кушода мешаванд.</p>`;
}

const KINDS = { predict: 'Пешгӯӣ кун', problem: 'Масъала', quiz: 'Санҷиш' };
const blank = k => k === 'quiz' ? { question: '', options: ['', ''], correct: 0 } : k === 'predict' ? { question: '', code: '', input: '' } : {};
export function TemplateEditor({ id }) {
  const [{ data, loading, error }, reload] = useLoad(() => Promise.all([api(`/api/templates/${id}`), api('/api/problems'), api('/api/groups')]), [id]);
  const [t, setT] = useState(null); const [err, setErr] = useState(null);
  useEffect(() => { if (data) setT(structuredClone(data[0])); }, [data]);
  if (loading || (data && !t)) return html`<${Loading} />`;
  if (error) return html`<div class="page"><${ErrorBox} error=${error} retry=${reload} /></div>`;
  const [, problems, groups] = data;
  const setStep = (i, f) => setT(x => ({ ...x, steps: x.steps.map((s, j) => j === i ? f(s) : s) }));
  const setP = (i, k, v) => setStep(i, s => ({ ...s, payload: { ...s.payload, [k]: v } }));
  const move = (i, d) => setT(x => { const a = [...x.steps]; const j = i + d; if (j < 0 || j >= a.length) return x; [a[i], a[j]] = [a[j], a[i]]; return { ...x, steps: a }; });
  const save = async () => { setErr(null); try { await api(`/api/templates/${id}`, { method: 'PUT', body: { title: t.title, topic: t.topic, steps: t.steps.map(s => ({ ...s, problem_id: s.problem_id || problems.find(p => p.slug === s.problem_slug)?.id })) } }); toast('Қолаб захира шуд.', OK); reload(); } catch (e) { setErr(e.message); scrollTo({ top: 0, behavior: 'smooth' }); } };
  const copy = async () => { const title = await ask({ title: 'Нусхаи дарс', ok: 'Нусха бардор', input: { label: 'Номи дарси нав', value: 'Даврҳо дар C++' } }); if (!title) return; try { const r = await api(`/api/templates/${id}/copy`, { method: 'POST', body: { title } }); location.hash = '#/template/' + r.id; } catch (e) { toast(e.message, BAD); } };
  const pidOf = s => s.problem_id || problems.find(p => p.slug === s.problem_slug)?.id || '';
  return html`<div class="page peditor">
    <a href="#/" class="lnk back"><${Icon} n="left" /><span>Асосӣ</span></a>
    <header class="ph"><h1>Қолаби дарс</h1></header>
    <div class="ebar"><button class="btn" onClick=${copy}><${Icon} n="copy" /><span>Нусха бардор (масалан, «Даврҳо»)</span></button><span class="spacer"></span><span class="e-acts"><button class="btn p" onClick=${save}><span>Захира кун</span></button></span></div>
    ${err && html`<div class="notice bad" role="alert">${err}</div>`}
    <${Part} title="Дарс"><div class="form3 ef"><label class="f">Номи дарс<input class="i" value=${t.title} onInput=${e => setT({ ...t, title: e.target.value })} /></label>
      <label class="f">Мавзӯъ<select class="i" value=${t.topic} onChange=${e => setT({ ...t, topic: e.target.value })}>${TOPIC_KEYS.map(k => html`<option value=${k}>${TOPIC[k]}</option>`)}</select></label></div><//>
    ${t.steps.map((s, i) => html`<${Part} title=${`Қадами ${i + 1}`} hint=${KINDS[s.kind]} side=${html`<div class="ep-t">
        <button type="button" class="tool" onClick=${() => move(i, -1)} disabled=${i === 0} aria-label="Боло" title="Боло"><${Icon} n="up" /></button><button type="button" class="tool" onClick=${() => move(i, 1)} disabled=${i === t.steps.length - 1} aria-label="Поён" title="Поён"><${Icon} n="down" /></button><${DelBtn} onClick=${() => setT({ ...t, steps: t.steps.filter((_, j) => j !== i) })} /></div>`}>
      <div class="form2 est"><label class="f">Намуди қадам<select class="i" value=${s.kind} onChange=${e => setStep(i, x => ({ ...x, kind: e.target.value, payload: blank(e.target.value) }))}>${Object.entries(KINDS).map(([k, v]) => html`<option value=${k}>${v}</option>`)}</select></label>
        <label class="f">Номи қадам<input class="i" value=${s.title} onInput=${e => setStep(i, x => ({ ...x, title: e.target.value }))} /></label></div>
      ${s.kind === 'problem' && html`<label class="f">Масъала<select class="i" value=${pidOf(s)} onChange=${e => setStep(i, x => ({ ...x, problem_id: Number(e.target.value), problem_slug: undefined }))}><option value="">— интихоб кунед —</option>${problems.filter(p => p.version > 0).map(p => html`<option value=${p.id}>${TOPIC[p.topic]} · ${p.title}${p.lessonOnly ? ' (дарсӣ)' : ''}</option>`)}</select></label>
        <label class="ck"><input type="checkbox" checked=${s.payload?.mode === 'fix'} onChange=${e => setP(i, 'mode', e.target.checked ? 'fix' : undefined)} /><span>«Хаторо ёб»</span></label>`}
      ${s.kind === 'predict' && html`<label class="f">Савол<input class="i" value=${s.payload.question} onInput=${e => setP(i, 'question', e.target.value)} /></label>
        <label class="f">Код (воқеан иҷро мешавад; натиҷа паҳлуи пешгӯӣ нишон дода мешавад)<textarea class="i mono" rows="8" value=${s.payload.code} onInput=${e => setP(i, 'code', e.target.value)} spellcheck=${false}></textarea></label>
        <label class="f">Вуруд<input class="i mono" value=${s.payload.input} onInput=${e => setP(i, 'input', e.target.value)} /></label>`}
      ${s.kind === 'quiz' && html`<label class="f">Савол<input class="i" value=${s.payload.question} onInput=${e => setP(i, 'question', e.target.value)} /></label>
        <fieldset class="eq"><legend>Ҷавобҳо</legend>${s.payload.options.map((o, j) => html`<div><label class="rd" title="Ҷавоби дуруст"><input type="radio" name=${'c' + i} checked=${s.payload.correct === j} onChange=${() => setP(i, 'correct', j)} aria-label="Ҷавоби дуруст" /></label><input class="i" value=${o} aria-label=${`Ҷавоби ${j + 1}`} onInput=${e => setP(i, 'options', s.payload.options.map((x, k) => k === j ? e.target.value : x))} /><${DelBtn} onClick=${() => setP(i, 'options', s.payload.options.filter((_, k) => k !== j))} /></div>`)}
          <${AddBtn} t="Ҷавоб" onClick=${() => setP(i, 'options', [...s.payload.options, ''])} /></fieldset>
        <label class="f">Шарҳ пас аз ҷавоб<input class="i" value=${s.payload.explain || ''} onInput=${e => setP(i, 'explain', e.target.value)} /></label>`}<//>`)}
    <${Part} title="Қадами нав"><div class="row">${Object.entries(KINDS).map(([k, v]) => html`<${AddBtn} t=${v} onClick=${() => setT({ ...t, steps: [...t.steps, { kind: k, title: v, payload: blank(k) }] })} />`)}</div>
      <p class="hint">Барои додан ба гурӯҳ: дар саҳифаи асосӣ «Ба гурӯҳ деҳ» ё дар ҷадвали дарсҳои гурӯҳ «Қолаб гузор». <span>${`${groups.length} гурӯҳ дастрас аст.`}</span></p><//>
  </div>`;
}

// «Бозгашт»: ба ҳамон ҷое, ки муаллим аз он омад (рӯзи курс, гурӯҳ, ҳисобот), на ҳамеша ба бонки масъалаҳо
const BACK = [[/^#\/set\//, 'Ба маҷмӯаи рӯз'], [/^#\/g\//, 'Ба гурӯҳ'], [/^#\/live\//, 'Ба дарси зинда'], [/^#\/report\//, 'Ба ҳисобот'], [/^#\/problems/, 'Масъалаҳо']];
function BackLink() {
  const prev = window.__prevHash && !/^#\/problem\//.test(window.__prevHash) ? window.__prevHash : null;
  return html`<a href=${prev || '#/problems'} class="lnk back"><${Icon} n="left" /><span>${!prev ? 'Масъалаҳо' : BACK.find(([rx]) => rx.test(prev))?.[1] || 'Бозгашт'}</span></a>`;
}
