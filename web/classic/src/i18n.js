// Се забон: тоҷикӣ (асосӣ), русӣ, англисӣ.
// Матнҳои тоҷикӣ дар саҳифа худкор тарҷума мешаванд (MutationObserver): калимаҳои интерфейс, тугмаҳо,
// паёмҳои сервер. Код, шарти масъала ва номи шогирдон тарҷума намешаванд.
import { DICT } from './i18n-dict.js';

export const LANGS = [['tg', 'ТҶ', 'Тоҷикӣ'], ['ru', 'RU', 'Русский'], ['en', 'EN', 'English']];
let lang = 'tg';
try { lang = localStorage.getItem('lang') || 'tg'; } catch {}
if (!LANGS.some(l => l[0] === lang)) lang = 'tg';
export const getLang = () => lang;

const norm = s => s.replace(/\s+/g, ' ').trim();
const exact = { ru: new Map(), en: new Map() };
const scoped = { ru: [], en: [] };
for (const [tg, ru, en, scope] of DICT) {
  const k = norm(tg);
  if (scope) { scoped.ru.push([k, ru, scope]); scoped.en.push([k, en, scope]); continue; }
  if (!exact.ru.has(k)) { exact.ru.set(k, ru); exact.en.set(k, en); }
}
// Ибораҳои дароз дар дохили матни калонтар (масалан, паёме бо рақам дар мобайн)
const parts = {};
function partsFor(l) {
  if (parts[l]) return parts[l];
  const keys = [...exact[l].keys()].filter(k => k.length >= 6).sort((a, b) => b.length - a.length);
  const esc = k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  parts[l] = keys.length ? new RegExp(`(?<![\\p{L}])(?:${keys.map(esc).join('|')})(?![\\p{L}])`, 'gu') : null;
  return parts[l];
}
const CYR = /[А-Яа-яЁёӢӣӮӯҲҳҶҷҚқҒғ]/;
// Қолабҳо барои матнҳо бо рақам (Ҳ1 · Рӯзи 2 ва ғ.)
const T = (w, ru, en) => lang === 'ru' ? ru : en;
const units = s => lang === 'ru' ? s.replace(/дақ\./g, 'мин.').replace(/сония/g, 'сек.').replace(/соат/g, 'ч').replace(/рӯз/g, 'дн.') : s.replace(/(\d+) дақ\./g, '$1 min').replace(/(\d+) сония/g, '$1 s').replace(/(\d+) соат/g, '$1 h').replace(/(\d+) рӯз/g, '$1 d');
const PATTERNS = [
  [/^Рақами шумо дар навбат: (\d+)$/, m => T(0, `Ваше место в очереди: ${m[1]}`, `Your place in the queue: ${m[1]}`)],
  [/^Имрӯз (\d+) дарс доред$/, m => T(0, `Сегодня уроков: ${m[1]}`, `You have ${m[1]} lessons today`)],
  [/^ИМРӮЗ · (\S+)$/, m => T(0, `СЕГОДНЯ · ${m[1]}`, `TODAY · ${m[1]}`)],
  [/^Дарси (\d+)$/, m => T(0, `Урок ${m[1]}`, `Lesson ${m[1]}`)],
  [/^Ҳафтаи (\d+) · Рӯзи (\d+)$/, m => T(0, `Неделя ${m[1]} · День ${m[2]}`, `Week ${m[1]} · Day ${m[2]}`)],
  [/^нашр: версияи (\d+)$/, m => T(0, `опубликовано: версия ${m[1]}`, `published: version ${m[1]}`)],
  [/^в\.(\d+) \((.+)\)$/, m => T(0, `в.${m[1]} (${m[2]})`, `v.${m[1]} (${m[2]})`)],
  [/^(\d+) масъала аз осон то душвор$/, m => T(0, `${m[1]} задач от простых до сложных`, `${m[1]} problems from easy to hard`)],
  [/^C\+\+ асосӣ — гурӯҳи (\d+)$/, m => T(0, `C++ базовый — группа ${m[1]}`, `C++ basics — group ${m[1]}`)],
  [/^Масалан: (.+)$/, m => T(0, `Например: ${m[1]}`, `For example: ${m[1]}`)],
  [/^Ҳ(\d+) · Рӯзи (\d+)$/, m => T(0, `Н${m[1]} · День ${m[2]}`, `W${m[1]} · Day ${m[2]}`)],
  [/^Ҳ(\d+) · Имтиҳон$/, m => T(0, `Н${m[1]} · Экзамен`, `W${m[1]} · Exam`)],
  [/^Ҳ(\d+)$/, m => T(0, `Н${m[1]}`, `W${m[1]}`)],
  [/^Ҳ$/, () => T(0, 'Н', 'W')],
  [/^· Рӯзи$/, () => T(0, '· День', '· Day')],
  [/^Рӯзи (\d+)$/, m => T(0, `День ${m[1]}`, `Day ${m[1]}`)],
  [/^Ҳафтаи (\d+)$/, m => T(0, `Неделя ${m[1]}`, `Week ${m[1]}`)],
  [/^Имтиҳони ҳафтаи (\d+)$/, m => T(0, `Экзамен недели ${m[1]}`, `Week ${m[1]} exam`)],
  [/^(\d+) · (\d+)\/(\d+) ҳал$/, m => T(0, `${m[1]} · ${m[2]}/${m[3]} решено`, `${m[1]} · ${m[2]}/${m[3]} solved`)],
  [/^Синфӣ \((\d+)\/(\d+)\)$/, m => T(0, `Классные (${m[1]}/${m[2]})`, `Class (${m[1]}/${m[2]})`)],
  [/^Хонагӣ \((\d+)\/(\d+)\)$/, m => T(0, `Домашние (${m[1]}/${m[2]})`, `Homework (${m[1]}/${m[2]})`)],
  [/^Иловагӣ \((\d+)\/(\d+)\)$/, m => T(0, `Доп. (${m[1]}/${m[2]})`, `Extra (${m[1]}/${m[2]})`)],
  [/^(\d+) рӯз кор накардааст$/, m => T(0, `${m[1]} дн. без работы`, `${m[1]} days inactive`)],
  [/^Вазифаи хонагӣ: (\d+) масъала ҳал нашуд$/, m => T(0, `Домашка: не решено ${m[1]} задач`, `Homework: ${m[1]} problems unsolved`)],
  [/^Миёна (\d+)%$/, m => T(0, `Среднее ${m[1]}%`, `Average ${m[1]}%`)],
  [/^(\d+) ғоибӣ$/, m => T(0, `${m[1]} пропуска`, `${m[1]} absences`)],
  [/^Ҳамаро нишон деҳ \((\d+)\)$/, m => T(0, `Показать всех (${m[1]})`, `Show all (${m[1]})`)],
  [/^(\d+) шогирд$/, m => T(0, `${m[1]} учеников`, `${m[1]} students`)],
  [/^(\d+) аз (\d+) ҳал шуд$/, m => T(0, `${m[1]} из ${m[2]} решено`, `${m[1]} of ${m[2]} solved`)],
  [/^Қисми (\S+) · (\d+)\/(\d+)$/, m => T(0, `Часть ${tr(m[1])} · ${m[2]}/${m[3]}`, `Part ${tr(m[1])} · ${m[2]}/${m[3]}`)],
  [/^Қисми (\S+)$/, m => T(0, `Часть ${tr(m[1])}`, `Part ${tr(m[1])}`)],
  [/^(\d+) аз (\d+)$/, m => T(0, `${m[1]} из ${m[2]}`, `${m[1]} of ${m[2]}`)],
  [/^ба нақша: (.+)$/, m => T(0, `по плану: ${m[1]}`, `scheduled: ${m[1]}`)],
  [/^(.+) · (.+) гузашт$/, m => T(0, `${m[1]} · прошло ${units(m[2])}`, `${m[1]} · ${units(m[2])} ago`)],
  [/^(\d+) гурӯҳ дастрас аст\.$/, m => T(0, `Доступно групп: ${m[1]}.`, `${m[1]} groups available.`)],
  [/^⏰ Имтиҳон соати (\S+) худкор кушода мешавад$/, m => T(0, `⏰ Экзамен откроется сам в ${m[1]}`, `⏰ The exam opens automatically at ${m[1]}`)],
  [/^✓ Вақти имтиҳон: (\S+) – (\S+)$/, m => T(0, `✓ Время экзамена: ${m[1]} – ${m[2]}`, `✓ Exam time: ${m[1]} – ${m[2]}`)],
  [/^Соати (\S+) имтиҳон худкор тамом мешавад$/, m => T(0, `В ${m[1]} экзамен закончится сам`, `The exam ends automatically at ${m[1]}`)],
  [/^⏰ Вақти имтиҳон соати (\S+) тамом шуд\.$/, m => T(0, `⏰ Время экзамена закончилось в ${m[1]}.`, `⏰ Exam time ended at ${m[1]}.`)],
  [/^Имрӯз (\d+) гурӯҳ дарс дорад$/, m => T(0, `Сегодня уроки у групп: ${m[1]}`, `${m[1]} groups have lessons today`)],
  [/^Имрӯз · (\S+)$/, m => T(0, `Сегодня · ${m[1]}`, `Today · ${m[1]}`)],
  [/^Навбатӣ: (.+)$/, m => T(0, `Следующий: ${tr(m[1])}`, `Next: ${tr(m[1])}`)],
  [/^Ҳозирӣ: (\d+)\/(\d+) · хол: (\d+)\/(\d+)$/, m => T(0, `Присутствие: ${m[1]}/${m[2]} · баллы: ${m[3]}/${m[4]}`, `Attendance: ${m[1]}/${m[2]} · scores: ${m[3]}/${m[4]}`)],
  [/^Вақт: (\S+)–(\S+)$/, m => T(0, `Время: ${m[1]}–${m[2]}`, `Time: ${m[1]}–${m[2]}`)],
  [/^✋ (\d+) шогирд ёрӣ мехоҳад$/, m => T(0, `✋ ${m[1]} учеников просят помощи`, `✋ ${m[1]} students need help`)],
  [/^Дарси (\d+):$/, m => T(0, `Урок ${m[1]}:`, `Lesson ${m[1]}:`)],
  [/^🆕 (\d+)$/, m => `🆕 ${m[1]}`],
  [/^Беҳтаринҳои ҳафтаи (\d+)$/, m => T(0, `Лучшие недели ${m[1]}`, `Top students of week ${m[1]}`)],
  [/^💬 Фикри шогирдон: (.+)$/, m => T(0, `💬 Отзывы учеников: ${m[1]}`, `💬 Students’ feedback: ${m[1]}`)],
  [/^📩 Паём ба волидон — (.+)$/, m => T(0, `📩 Сообщение родителям — ${m[1]}`, `📩 Message to parents — ${m[1]}`)],
  [/^(\d+) шаҳодатнома · барои PDF дар равзанаи чоп «Сохранить как PDF»-ро интихоб кунед$/, m => T(0, `Сертификатов: ${m[1]} · для PDF выберите «Сохранить как PDF» в окне печати`, `${m[1]} certificates · for PDF choose “Save as PDF” in the print dialog`)],
  [/^Салом, (.+)! 👋$/, m => T(0, `Привет, ${m[1]}! 👋`, `Hi, ${m[1]}! 👋`)],
  [/^Салом, (.+)!$/, m => T(0, `Привет, ${m[1]}!`, `Hi, ${m[1]}!`)],
  [/^аз (\d+) ҳал шуд$/, m => T(0, `из ${m[1]} решено`, `of ${m[1]} solved`)],
  [/^(\d+) рӯз$/, m => T(0, `${m[1]} дн.`, `${m[1]} days`)],
  [/^(\d+) нав( · (\d+) дар имтиҳон)?$/, m => T(0, `${m[1]} новых${m[3] ? ` · ${m[3]} на экзамене` : ''}`, `${m[1]} new${m[3] ? ` · ${m[3]} in exams` : ''}`)],
  [/^Нав \((\d+)\)$/, m => T(0, `Новые (${m[1]})`, `New (${m[1]})`)],[/^Нусхабардорӣ \((\d+)\)$/, m => T(0, `Списывание (${m[1]})`, `Copied (${m[1]})`)],[/^Мустақил \((\d+)\)$/, m => T(0, `Самостоятельно (${m[1]})`, `Independent (${m[1]})`)],
  [/^Ҳозирӣ (\d+)\/(\d+) · хол (\d+)\/(\d+)$/, m => T(0, `Присутствие ${m[1]}/${m[2]} · баллы ${m[3]}/${m[4]}`, `Attendance ${m[1]}/${m[2]} · scores ${m[3]}/${m[4]}`)],
  [/^Вақт: (\S+)–(\S+) · назорат$/, m => T(0, `Время: ${m[1]}–${m[2]} · контроль`, `Time: ${m[1]}–${m[2]} · monitor`)],
  [/^Ҳафтаи (\d+) · (Рӯзи (\d+)|Имтиҳон) · (.+)$/, m => T(0, `Неделя ${m[1]} · ${m[3] ? 'День ' + m[3] : 'Экзамен'} · ${tr(m[4])}`, `Week ${m[1]} · ${m[3] ? 'Day ' + m[3] : 'Exam'} · ${tr(m[4])}`)],
  [/^Натиҷаи ҳафтаи (\d+):$/, m => T(0, `Итог недели ${m[1]}:`, `Week ${m[1]} result:`)],
  [/^Волидони (.+)$/, m => T(0, `Родители: ${m[1]}`, `Parents of ${m[1]}`)],
  [/^👨‍👩‍👦 Ҳисоби волидон — (.+)$/, m => T(0, `👨‍👩‍👦 Аккаунт родителей — ${m[1]}`, `👨‍👩‍👦 Parent account — ${m[1]}`)],
  [/^Дар мавзӯи «(.+)» (\d+) аз (\d+) масъала ҳал шуд — ин масъалаи навбатии ҳамин мавзӯъ аст\.$/,
    m => T(0, `В теме «${tr(m[1])}» решено ${m[2]} из ${m[3]} задач — это следующая задача этой темы.`, `In “${tr(m[1])}” ${m[2]} of ${m[3]} problems are solved — this is the next problem of the topic.`)],
];
export function tr(text, el) {
  if (lang === 'tg' || !text || !CYR.test(text)) return text;
  const k = norm(text);
  for (const [rx, f] of PATTERNS) { const m = k.match(rx); if (m) return keep(text, f(m)); }
  for (const [sk, v, scope] of scoped[lang]) if (sk === k && el?.closest?.(scope)) return keep(text, v);
  if (exact[lang].has(k)) return keep(text, exact[lang].get(k));
  // Ҷойгузинкунии қисмӣ: танҳо агар қисми зиёди матн шинохта шавад (номи масъала ва шогирд дахл намешаванд)
  const rx = partsFor(lang); if (!rx) return text;
  let hit = 0;
  const out = k.replace(rx, m => { hit += m.length; return exact[lang].get(m); });
  const cyr = (k.match(/[А-Яа-яЁёӢӣӮӯҲҳҶҷҚқҒғ]/g) || []).length;
  return hit && hit >= cyr * 0.5 ? keep(text, out) : text;
}
const keep = (orig, v) => (orig.match(/^\s*/)[0]) + v + (orig.match(/\s*$/)[0]);

const SKIP = 'script, style, pre, code, textarea, .cm-editor, .codeview, [data-noi18n], .stmt, .io-desc p, .sample-pre, .sample-why, .ttl, .setitem .t';
const orig = new WeakMap();          // гиреҳ → матни аслии тоҷикӣ
const mine = new WeakMap();          // гиреҳ → матне, ки мо гузоштем
const ATTRS = ['placeholder', 'title', 'aria-label'];
function doText(n) {
  const p = n.parentElement; if (!p || (p.closest(SKIP) && !p.closest('.i18n'))) return;
  const cur = n.data;
  if (mine.get(n) === cur) return;               // худамон гузоштем
  orig.set(n, cur);
  const v = tr(cur, p);
  if (v !== cur) { mine.set(n, v); n.data = v; } else mine.delete(n);
}
function doAttrs(el) {
  // Матни дохили textarea тарҷума намешавад, вале placeholder-и он тарҷума мешавад
  if (el.tagName === 'TEXTAREA' ? el.parentElement?.closest(SKIP) : el.closest(SKIP)) return;
  for (const a of ATTRS) {
    if (!el.hasAttribute(a)) continue;
    const key = 'i18n' + a, cur = el.getAttribute(a);
    if (el[key + 'Out'] === cur) continue;
    el[key] = cur;
    const v = tr(cur, el);
    if (v !== cur) { el[key + 'Out'] = v; el.setAttribute(a, v); }
  }
}
function walk(root) {
  if (root.nodeType === 3) return doText(root);
  if (root.nodeType !== 1) return;
  doAttrs(root);
  const it = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let n = it.nextNode(); n; n = it.nextNode()) n.nodeType === 3 ? doText(n) : doAttrs(n);
}
let obs;
export function startI18n() {
  document.documentElement.lang = lang === 'tg' ? 'tg' : lang;
  if (lang === 'tg' || obs) return;
  walk(document.body);
  obs = new MutationObserver(ms => {
    for (const m of ms) {
      if (m.type === 'characterData') doText(m.target);
      else if (m.type === 'attributes') doAttrs(m.target);
      else m.addedNodes.forEach(walk);
    }
  });
  obs.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  // Равзанаҳои confirm/prompt/alert ҳам
  for (const f of ['confirm', 'prompt', 'alert']) { const o = window[f].bind(window); window[f] = (msg, ...r) => o(tr(String(msg ?? '')), ...r); }
}
export function setLang(l) {
  try { localStorage.setItem('lang', l); } catch {}
  location.reload();   // соддатарин ва бехатартарин роҳ: ҳамаи матнҳо аз нав
}
