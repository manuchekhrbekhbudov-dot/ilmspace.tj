// Се забон: тоҷикӣ (асосӣ), русӣ, англисӣ.
// Матнҳои тоҷикӣ дар саҳифа худкор тарҷума мешаванд (MutationObserver): калимаҳои интерфейс, тугмаҳо,
// паёмҳои сервер. Код, шарти масъала ва номи шогирдон тарҷума намешаванд.
import { DICT, TAGS } from './i18n-dict.js';
import { tr as classicTr } from '../classic/src/i18n.js';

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
const tags = { ru: new Map(TAGS.map(([tg, ru]) => [tg, ru])), en: new Map(TAGS.map(([tg, , en]) => [tg, en])) };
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

// ── Шумора бо калима: русӣ се шакл дорад (1 ученик, 2 ученика, 5 учеников), англисӣ — ду ──
const form = (n, one, few, many) => { const a = Math.abs(n) % 100, b = a % 10; return a > 10 && a < 20 ? many : b === 1 ? one : b > 1 && b < 5 ? few : many; };
const WORDS = {
  student: ['ученик', 'ученика', 'учеников', 'student', 'students'], fresh: ['новый ученик', 'новых ученика', 'новых учеников', 'new student', 'new students'],
  problem: ['задача', 'задачи', 'задач', 'problem', 'problems'], step: ['шаг', 'шага', 'шагов', 'step', 'steps'], attempt: ['попытка', 'попытки', 'попыток', 'attempt', 'attempts'],
  viol: ['нарушение', 'нарушения', 'нарушений', 'violation', 'violations'], absent: ['пропуск', 'пропуска', 'пропусков', 'absence', 'absences'], day: ['день', 'дня', 'дней', 'day', 'days'],
  open: ['открытый день', 'открытых дня', 'открытых дней', 'open day', 'open days'], task: ['задание', 'задания', 'заданий', 'assignment', 'assignments'], answer: ['ответ', 'ответа', 'ответов', 'answer', 'answers'],
  cert: ['сертификат', 'сертификата', 'сертификатов', 'certificate', 'certificates'], group: ['группа', 'группы', 'групп', 'group', 'groups'], sign: ['символ', 'символа', 'символов', 'character', 'characters'],
};
/** «5 шогирд» → ['5 учеников', '5 students'] */
const num = (n, w) => { const [a, b, c, one, many] = WORDS[w]; return [`${n} ${form(n, a, b, c)}`, `${n} ${Number(n) === 1 ? one : many}`]; };
/** Давомнокӣ: «2 соат 5 дақ.», «3 рӯз» */
const span = s => [s.replace(/дақ\.|дақиқа/g, 'мин').replace(/сония/g, 'с').replace(/соат/g, 'ч').replace(/рӯз/g, 'дн.'), s.replace(/дақ\.|дақиқа/g, 'min').replace(/сония/g, 's').replace(/соат/g, 'h').replace(/рӯз/g, 'd')];
/** Калимаи ягона аз луғат: тамғаҳои тайёри тестҳо тарҷума мешаванд, тамғаи худи устод ҳамон тавр мемонад */
const word = s => [tags.ru.get(s) || s, tags.en.get(s) || s];
const SPAN = '\\d+ рӯз|(?:\\d+ соат )?\\d+ дақ\\.';

// ── Қолабҳо: матн бо рақам ё ном → [русӣ, англисӣ] ──
const PATTERNS = [
  // Рӯз, ҳафта, вақт
  [/^Рӯзи (\d+)$/, m => [`День ${m[1]}`, `Day ${m[1]}`]],
  [/^Ҳафтаи (\d+)$/, m => [`Неделя ${m[1]}`, `Week ${m[1]}`]],
  [/^Ҳ(\d+)$/, m => [`Н${m[1]}`, `W${m[1]}`]],
  [/^Ҳ(\d+) · Рӯзи (\d+)$/, m => [`Н${m[1]} · День ${m[2]}`, `W${m[1]} · Day ${m[2]}`]],
  [/^Ҳафтаи (\d+)( ·|,) (?:[Рр]ӯзи (\d+)|[Ии]мтиҳон)$/, m => [`Неделя ${m[1]}${m[2]} ${m[3] ? `день ${m[3]}` : 'экзамен'}`, `Week ${m[1]}${m[2]} ${m[3] ? `day ${m[3]}` : 'exam'}`]],
  [/^Имтиҳони ҳафтаи (\d+)$/, m => [`Экзамен недели ${m[1]}`, `Week ${m[1]} exam`]],
  [/^Вазифаи (\d+)$/, m => [`Задание ${m[1]}`, `Assignment ${m[1]}`]],
  [/^Дарси (\d+)$/, m => [`Урок ${m[1]}`, `Lesson ${m[1]}`]],
  [/^(\d+) рӯз$/, m => num(m[1], 'day')],
  [/^(\d+) дақ\.$/, m => span(m[0])],
  [/^(\d+) соат (\d+) дақ\.$/, m => span(m[0])],
  [new RegExp(`^(${SPAN}) гузашт$`), m => { const [r, e] = span(m[1]); return [`прошло ${r}`, `${e} ago`]; }],
  [new RegExp(`^(${SPAN}) пеш$`), m => { const [r, e] = span(m[1]); return [`${r} назад`, `${e} ago`]; }],
  [/^(.*?) ?(\d+) соат (\d+) дақиқа (\d+) сония$/, m => { const [r, e] = span(`${m[2]} соат ${m[3]} дақиқа ${m[4]} сония`); return [`${tr(m[1])} ${r}`.trim(), `${tr(m[1])} ${e}`.trim()]; }],
  [/^(.+): (соат|дақиқа)$/, m => [`${tr(m[1])}: ${m[2] === 'соат' ? 'часы' : 'минуты'}`, `${tr(m[1])}: ${m[2] === 'соат' ? 'hours' : 'minutes'}`]],
  [/^соати (\S+)$/, m => [`в ${m[1]}`, `at ${m[1]}`]],
  [/^ба нақша: (.+)$/, m => [`по плану: ${m[1]}`, `scheduled: ${m[1]}`]],
  [/^Навбатӣ: (.+)$/, m => [`Следующий: ${tr(m[1])}`, `Next: ${tr(m[1])}`]],
  [/^Масалан: (.+)$/, m => [`Например: ${m[1]}`, `For example: ${m[1]}`]],

  // Шумораҳо
  [/^(\d+) аз (\d+)$/, m => [`${m[1]} из ${m[2]}`, `${m[1]} of ${m[2]}`]],
  [/^аз (\d+)$/, m => [`из ${m[1]}`, `of ${m[1]}`]],
  [/^(\d+) шогирд$/, m => num(m[1], 'student')],
  [/^(\d+) шогирди нав$/, m => num(m[1], 'fresh')],
  [/^(\d+) масъала$/, m => num(m[1], 'problem')],
  [/^(\d+) кӯшиш$/, m => num(m[1], 'attempt')],
  [/^(\d+) ҷавоб$/, m => num(m[1], 'answer')],
  [/^(\d+) вазифа$/, m => num(m[1], 'task')],
  [/^(\d+) вайронкунӣ$/, m => num(m[1], 'viol')],
  [/^(\d+) ғоибӣ$/, m => num(m[1], 'absent')],
  [/^(\d+) блок$/, m => [`${m[1]} в блоке`, `${m[1]} blocked`]],
  [/^(\d+)\/(\d+) дарс$/, m => [`${m[1]}/${m[2]} уроков`, `${m[1]}/${m[2]} lessons`]],
  [/^(\d+) аз (\d+) рӯз кушода$/, m => [`открыто дней: ${m[1]} из ${m[2]}`, `${m[1]} of ${m[2]} days open`]],
  [/^(\d+) аз (\d+) ҳал шуд$/, m => [`решено ${m[1]} из ${m[2]}`, `${m[1]} of ${m[2]} solved`]],
  [/^Ҳал шуд (\d+) аз (\d+)$/, m => [`Решено ${m[1]} из ${m[2]}`, `Solved ${m[1]} of ${m[2]}`]],
  [/^(Ҳал шуд|Ҳал нашуд) · (\d+) кӯшиш$/, m => { const [r, e] = num(m[2], 'attempt'); return [`${tr(m[1])} · ${r}`, `${tr(m[1])} · ${e}`]; }],
  [/^кӯшиши №(\d+)(?: — (дуруст|нодуруст))?$/, m => [`попытка №${m[1]}${m[2] ? ` — ${m[2] === 'дуруст' ? 'верно' : 'неверно'}` : ''}`, `attempt #${m[1]}${m[2] ? ` — ${m[2] === 'дуруст' ? 'correct' : 'wrong'}` : ''}`]],
  [/^(\d+) с · (\d+) МБ$/, m => [m[0], `${m[1]} s · ${m[2]} MB`]],
  [/^(\d+) мс$/, m => [m[0], `${m[1]} ms`]],
  [/^Миёна (\d+)%$/, m => [`Среднее ${m[1]}%`, `Average ${m[1]}%`]],
  [/^Ҳамаро нишон деҳ \((\d+)\)$/, m => [`Показать всех (${m[1]})`, `Show all (${m[1]})`]],

  // Хол
  [/^(· )?(\d+) ?\/ ?(\d+) хол$/, m => [`${m[1] || ''}${m[2]} / ${m[3]} ${form(m[3], 'балла', 'баллов', 'баллов')}`, `${m[1] || ''}${m[2]} / ${m[3]} points`]],
  [/^(\d+) фоиз, (\d+) аз (\d+) хол$/, m => [`${m[1]} процентов, ${m[2]} из ${m[3]} баллов`, `${m[1]} percent, ${m[2]} of ${m[3]} points`]],
  [/^Натиҷаи имтиҳон: (\d+) \/ (\d+) хол$/, m => [`Результат экзамена: ${m[1]} / ${m[2]} баллов`, `Exam result: ${m[1]} / ${m[2]} points`]],
  [/^Хол (\d+)$/, m => [`Балл ${m[1]}`, `Score ${m[1]}`]],
  [/^Холи (\d+) барои (.+)$/, m => [`Балл ${m[1]} — ${m[2]}`, `Score ${m[1]} — ${m[2]}`]],
  [/^(Хол|Ҳозирӣ|Шарҳ|Паём ба волидон|Пароли нав|Тамға): (.+)$/, m => [`${tr(m[1])}: ${m[2]}`, `${tr(m[1])}: ${m[2]}`]],
  [/^(.+) сабт шуд\. Иваз кардан мумкин аст — қимати дигарро интихоб кунед\.$/, m => [`Сохранено: ${tr(m[1])}. Можно изменить — выберите другое значение.`, `Saved: ${tr(m[1])}. To change it, choose another value.`]],
  [/^Натиҷаи ҳафтаи (\d+):$/, m => [`Итог недели ${m[1]}:`, `Week ${m[1]} result:`]],
  [/^· бонус \+(\d+)$/, m => [m[0], `· bonus +${m[1]}`]],
  [/^Беҳтаринҳои ҳафтаи (\d+)$/, m => [`Лучшие недели ${m[1]}`, `Top students of week ${m[1]}`]],

  // Имтиҳон
  [/^Имтиҳон соати (\S+) худкор кушода мешавад$/, m => [`Экзамен откроется сам в ${m[1]}`, `The exam opens automatically at ${m[1]}`]],
  [/^Соати (\S+) имтиҳон худкор тамом мешавад$/, m => [`В ${m[1]} экзамен закончится сам`, `The exam ends automatically at ${m[1]}`]],
  [/^Вақти имтиҳон соати (\S+) тамом шуд\.$/, m => [`Время экзамена закончилось в ${m[1]}.`, `Exam time ended at ${m[1]}.`]],
  [/^Варианти шумо: (.+) — (\d+) масъала, ҳар кадом 10 хол\.$/, m => { const [r, e] = num(m[2], 'problem'); return [`Ваш вариант: ${tr(m[1])} — ${r}, каждая по 10 баллов.`, `Your variant: ${tr(m[1])} — ${e}, 10 points each.`]; }],
  [/^3 вариант: A, B ва Мураккаб\. Шумо танҳо якеро интихоб мекунед \(ҳар вариант (\d+) масъала, ҳар масъала 10 хол\)\.$/, m => { const [r, e] = num(m[1], 'problem'); return [`3 варианта: A, B и Сложный. Вы выбираете только один (в каждом ${r}, каждая по 10 баллов).`, `3 variants: A, B and Advanced. You choose only one (${e} each, 10 points per problem).`]; }],
  [/^Бо варианти (.+) ворид шав$/, m => [`Войти: вариант ${tr(m[1])}`, `Enter: variant ${tr(m[1])}`]],
  [/^Қисми (\S+)$/, m => [`Часть ${tr(m[1])}`, `Part ${tr(m[1])}`]],
  [/^Вайронкунӣ (\d+) аз 3$/, m => [`Нарушение ${m[1]} из 3`, `Violation ${m[1]} of 3`]],
  [/^Боз (\d+) вайронкунӣ — ва шумо блок мешавед\.$/, m => { const [r, e] = num(m[1], 'viol'); return [`Ещё ${r} — и вас заблокируют.`, `${e[0]}${e.slice(1).replace('violation', 'more violation')} — and you will be blocked.`]; }],
  [/^(.+): вайронкунӣ (\d+) аз 3 — (.+)$/, m => [`${m[1]}: нарушение ${m[2]} из 3 — ${tr(m[3])}`, `${m[1]}: violation ${m[2]} of 3 — ${tr(m[3])}`]],
  [/^(.+) имтиҳонро тамом кард: (\d+)\/(\d+) хол \((\d+)%\)\.$/, m => [`${m[1]}: экзамен завершён, ${m[2]}/${m[3]} баллов (${m[4]}%).`, `${m[1]} finished the exam: ${m[2]}/${m[3]} points (${m[4]}%).`]],
  [/^Блоки (.+) бардошта шуд(?: — ӯ боз ба имтиҳон медарояд)?\.$/, m => [`Блок снят: ${m[1]} снова может войти на экзамен.`, `Block removed: ${m[1]} can enter the exam again.`]],

  // Дарси зинда ва натиҷаҳо
  [/^(\d+) шогирд ёрӣ мехоҳад$/, m => [`${m[1]} ${form(m[1], 'ученик просит', 'ученика просят', 'учеников просят')} помощи`, `${num(m[1], 'student')[1]} ${m[1] === '1' ? 'needs' : 'need'} help`]],
  [/^(\d+)\/(\d+) ҷавоб · (\d+) дуруст$/, m => [`ответов ${m[1]}/${m[2]} · верно ${m[3]}`, `${m[1]}/${m[2]} answers · ${m[3]} correct`]],
  [/^Тамға «(.+)»: кӯшишҳои охирин$/, m => { const [r, e] = word(m[1]); return [`Метка «${r}»: последние попытки`, `Tag “${e}”: latest attempts`]; }],
  [/^— «(.+)»$/, m => { const [r, e] = word(m[1]); return [`— «${r}»`, `— “${e}”`]; }],
  [/^Коди кӯшиши №(\d+)$/, m => [`Код попытки №${m[1]}`, `Code of attempt #${m[1]}`]],
  [/^Сатри (\d+)$/, m => [`Строка ${m[1]}`, `Line ${m[1]}`]],
  [/^Сатри (\d+) ба проектор$/, m => [`Строка ${m[1]} на проектор`, `Line ${m[1]} to projector`]],
  [/^Сатрҳои (\S+) ба проектор$/, m => [`Строки ${m[1]} на проектор`, `Lines ${m[1]} to projector`]],
  [/^Шарҳ ба сатри (\d+) \(кӯшиши №(\d+)\)$/, m => [`Комментарий к строке ${m[1]} (попытка №${m[2]})`, `Comment on line ${m[1]} (attempt #${m[2]})`]],
  [/^Шарҳ ба сатри (\d+)-и кӯшиши №(\d+) гузошта шуд\.$/, m => [`Комментарий к строке ${m[1]} попытки №${m[2]} добавлен.`, `Comment added to line ${m[1]} of attempt #${m[2]}.`]],
  [/^(Фарқи аввал|Фарқ): сатри (\d+), аломати (\d+) — интизор$/, m => [`${m[1] === 'Фарқ' ? 'Отличие' : 'Первое отличие'}: строка ${m[2]}, символ ${m[3]} — ожидалось`, `${m[1] === 'Фарқ' ? 'Difference' : 'First difference'}: line ${m[2]}, character ${m[3]} — expected`]],
  [/^Тести пинҳонии №(\d+) нагузашт(?: \(бахш: (.+)\))?\. Вуруди тестҳои пинҳонӣ нишон дода намешавад\.$/, m => [`Скрытый тест №${m[1]} не пройден${m[2] ? ` (раздел: ${m[2]})` : ''}. Ввод скрытых тестов не показывается.`, `Hidden test #${m[1]} failed${m[2] ? ` (section: ${m[2]})` : ''}. Hidden test input is not shown.`]],
  [/^Рақами шумо дар навбат: (\d+)$/, m => [`Ваше место в очереди: ${m[1]}`, `Your place in the queue: ${m[1]}`]],
  [/^Ишораи (\d+)-ро кушо$/, m => [`Открыть подсказку ${m[1]}`, `Open hint ${m[1]}`]],
  [/^Боз (\d+) масъала нишон деҳ$/, m => [`Показать ещё ${num(m[1], 'problem')[0]}`, `Show ${m[1]} more problems`]],
  [/^(\d+) масъала аз осон то душвор$/, m => [`${num(m[1], 'problem')[0]} от простых до сложных`, `${m[1]} problems from easy to hard`]],
  [/^Дар мавзӯи «(.+)» (\d+) аз (\d+) масъала ҳал шуд — ин масъалаи навбатии ҳамин мавзӯъ аст\.$/,
    m => [`В теме «${tr(m[1])}» решено ${m[2]} из ${m[3]} — это следующая задача этой темы.`, `In “${tr(m[1])}” ${m[2]} of ${m[3]} problems are solved — this is the next problem of the topic.`]],

  [/^Ин масъала дар дастгоҳи дигар(?: \((.+)\))?(?: соати (\S+))? тағйир ёфтааст\.$/, m => [`Эта задача изменена на другом устройстве${m[1] ? ` (${m[1]})` : ''}${m[2] ? ` в ${m[2]}` : ''}.`, `This problem was changed on another device${m[1] ? ` (${m[1]})` : ''}${m[2] ? ` at ${m[2]}` : ''}.`]],

  // Гурӯҳ ва шогирдон
  [/^C\+\+ асосӣ — гурӯҳи (\d+)$/, m => [`C++ базовый — группа ${m[1]}`, `C++ basics — group ${m[1]}`]],
  [/^(\d+) шогирди нав мехоҳад ба гурӯҳ ҳамроҳ шавад$/, m => [`${num(m[1], 'fresh')[0]} ${form(m[1], 'хочет', 'хотят', 'хотят')} вступить в группу`, `${num(m[1], 'fresh')[1]} ${m[1] === '1' ? 'wants' : 'want'} to join the group`]],
  [/^Дар гурӯҳ (\d+) шогирд — рӯйхатро кушо$/, m => [`В группе ${num(m[1], 'student')[0]} — открыть список`, `${num(m[1], 'student')[1]} in the group — open the list`]],
  [/^Ба ҷои дарси (\d+) — «(.+)»$/, m => [`Вместо урока ${m[1]} — «${m[2]}»`, `Instead of lesson ${m[1]} — “${m[2]}”`]],
  [/^(.+) · (\d+) қадам$/, m => { const [r, e] = num(m[2], 'step'); return [`${tr(m[1])} · ${r}`, `${tr(m[1])} · ${e}`]; }],
  [/^(\d+) · барои дарси махсус$/, m => [`${m[1]} · для особого занятия`, `${m[1]} · for a special lesson`]],
  [/^Маҷмӯаҳо: (.+)$/, m => [`Наборы: ${m[1]}`, `Sets: ${m[1]}`]],
  [/^Барои (.+) пароли нав созем\? Пароли кӯҳна дигар кор намекунад\.$/, m => [`Создать новый пароль: ${m[1]}? Старый пароль перестанет работать.`, `Create a new password for ${m[1]}? The old password will stop working.`]],
  [/^(.+)-ро аз гурӯҳ хориҷ кунем\?$/, m => [`Убрать из группы: ${m[1]}?`, `Remove ${m[1]} from the group?`]],
  [/^Барои нест кардан номи гурӯҳро нависед: (.+)$/, m => [`Чтобы удалить, введите название группы: ${m[1]}`, `To delete, type the group name: ${m[1]}`]],
  [/^(\d+) аз (\d+) шогирд пурра супорид$/, m => [`Полностью сдали: ${m[1]} из ${m[2]}`, `Fully handed in: ${m[1]} of ${m[2]}`]],
  [/^Вазифаи хонагӣ: (\d+) масъала ҳал нашуд$/, m => [`Домашнее задание: не решено ${num(m[1], 'problem')[0]}`, `Homework: ${num(m[1], 'problem')[1]} unsolved`]],
  [/^(\d+) рӯз кор накардааст$/, m => [`${num(m[1], 'day')[0]} без работы`, `${num(m[1], 'day')[1]} inactive`]],
  [/^дар (\d+) рӯзи кушода$/, m => [`за ${num(m[1], 'open')[0]}`, `over ${num(m[1], 'open')[1]}`]],
  [/^(\d+) гурӯҳ дастрас аст\.$/, m => [`Доступно групп: ${m[1]}.`, `${num(m[1], 'group')[1]} available.`]],

  // Ҳисобот
  [/^(\d+) кӯшиш\. Барои дидани код сатрро пахш кунед\.$/, m => { const [r, e] = num(m[1], 'attempt'); return [`${r}. Нажмите на строку, чтобы увидеть код.`, `${e}. Click a row to see the code.`]; }],
  [/^Кӯшишҳои шогирдоне, ки «(.+)»-ро ҳал накарданд$/, m => [`Попытки учеников, не решивших «${m[1]}»`, `Attempts of students who have not solved “${m[1]}”`]],
  [/^Кӯшишҳое, ки тестҳои «(.*)»-ро нагузаштанд$/, m => [`Попытки, не прошедшие тесты «${m[1]}»`, `Attempts that failed the “${m[1]}” tests`]],
  [/^Кӯшишҳои (.+)$/, m => [`Попытки: ${m[1]}`, `Attempts: ${m[1]}`]],
  [/^(\d+) ҳал карданд, (\d+) ҳанӯз не, аз (\d+)$/, m => [`решили ${m[1]}, ещё нет ${m[2]}, всего ${m[3]}`, `${m[1]} solved, ${m[2]} not yet, of ${m[3]}`]],
  [/^шогирд ҳоло аз тестҳои бахши «(.+)» нагузаштаанд$/, m => { const [r, e] = word(m[1]); return [`не проходят сейчас тесты раздела «${r}»`, `now failing the tests of section “${e}”`]; }],

  // Коди якхела
  [/^ИМТИҲОН: (.+) ва (.+) коди якхела фиристоданд \(«(.*)»\)\. «Коди якхела»-ро бинед\.$/, m => [`ЭКЗАМЕН: ${m[1]} и ${m[2]} отправили одинаковый код («${m[3]}»). Откройте «Одинаковый код».`, `EXAM: ${m[1]} and ${m[2]} submitted identical code (“${m[3]}”). Open “Identical code”.`]],
  [/^(.+) ва (.+) коди якхела фиристоданд \(«(.*)»\)\.$/, m => [`${m[1]} и ${m[2]} отправили одинаковый код («${m[3]}»).`, `${m[1]} and ${m[2]} submitted identical code (“${m[3]}”).`]],
  [/^(\d+) нав(?: · (\d+) дар имтиҳон)?$/, m => [`новых: ${m[1]}${m[2] ? ` · на экзамене: ${m[2]}` : ''}`, `${m[1]} new${m[2] ? ` · ${m[2]} in the exam` : ''}`]],
  [/^(Нав|Нусхабардорӣ|Мустақил) \((\d+)\)$/, m => { const [r, e] = { Нав: ['Новые', 'New'], Нусхабардорӣ: ['Списывание', 'Copied'], Мустақил: ['Самостоятельно', 'Independent'] }[m[1]]; return [`${r} (${m[2]})`, `${e} (${m[2]})`]; }],
  [/^(\d+) сатр тағйир ёфт \(− хориҷ, \+ илова\)$/, m => [`Изменено строк: ${m[1]} (− убрано, + добавлено)`, `Lines changed: ${m[1]} (− removed, + added)`]],

  // Ҳисобҳо ва волидон
  [/^Салом, (.+)!$/, m => [`Здравствуйте, ${m[1]}!`, `Hello, ${m[1]}!`]],
  [/^Захира шуд\. Акнун бо логини «(.+)» ворид мешавед\.$/, m => [`Сохранено. Теперь ваш логин для входа — «${m[1]}».`, `Saved. Your login is now “${m[1]}”.`]],
  [/^(\d+) устоди нав интизори тасдиқ$/, m => [`Новые учителя ждут подтверждения: ${m[1]}`, `New teachers awaiting approval: ${m[1]}`]],
  [/^(.+) акнун устод аст\.$/, m => [`${m[1]}: права учителя выданы.`, `${m[1]} is now a teacher.`]],
  [/^Ҳисоби волидон — (.+)$/, m => [`Аккаунт родителей — ${m[1]}`, `Parent account — ${m[1]}`]],
  [/^Паём ба волидон — (.+)$/, m => [`Сообщение родителям — ${m[1]}`, `Message to parents — ${m[1]}`]],
  [/^Волидони (.+)$/, m => [`Родители: ${m[1]}`, `Parents of ${m[1]}`]],
  [/^Бот (@\S+) кор мекунад\.$/, m => [`Бот ${m[1]} работает.`, `The bot ${m[1]} is working.`]],
  [/^(\d+) шаҳодатнома · барои PDF дар равзанаи чоп «Сохранить как PDF»-ро интихоб кунед$/, m => { const [r, e] = num(m[1], 'cert'); return [`${r} · для PDF выберите «Сохранить как PDF» в окне печати`, `${e} · for PDF choose “Save as PDF” in the print dialog`]; }],

  // Муҳаррири масъала ва қолаби дарс
  [/^(Мисоли|Ишораи|Қадами|Ҷавоби|Хато) (\d+)$/, m => { const [r, e] = { Мисоли: ['Пример', 'Example'], Ишораи: ['Подсказка', 'Hint'], Қадами: ['Шаг', 'Step'], Ҷавоби: ['Ответ', 'Answer'], Хато: ['Ошибка', 'Error'] }[m[1]]; return [`${r} ${m[2]}`, `${e} ${m[2]}`]; }],
  [/^нашр: версияи (\d+)$/, m => [`опубликовано: версия ${m[1]}`, `published: version ${m[1]}`]],
  [/^в\.(\d+) \((.+)\)$/, m => [`в.${m[1]} (${m[2]})`, `v.${m[1]} (${m[2]})`]],
  [/^Тести калон \((\d+) аломат\)$/, m => { const [r, e] = num(m[1], 'sign'); return [`Большой тест (${r})`, `Large test (${e})`]; }],
  [/^Ҳалли намунавӣ аз (\d+) мисол\/тест нагузашт$/, m => [`Эталонное решение не прошло примеры/тесты: ${m[1]}`, `The reference solution failed ${m[1]} samples/tests`]],
  [/^\((\d+)\/(\d+) гузашт\)\. Тест ё ҳалро ислоҳ кунед:$/, m => [`(пройдено ${m[1]}/${m[2]}). Исправьте тест или решение:`, `(${m[1]}/${m[2]} passed). Fix the test or the solution:`]],
];
/** Саҳифае, ки намуди пештара дорад (web/src/classic.js), луғати пештараро ҳам дорад */
const isClassic = () => document.documentElement.classList.contains('classic');
export function tr(text, el) {
  if (lang === 'tg' || !text || !CYR.test(text)) return text;
  if (isClassic()) return classicTr(text, el);
  const k = norm(text);
  for (const [sk, v, scope] of scoped[lang]) if (sk === k && el?.closest?.(scope)) return keep(text, v);
  if (exact[lang].has(k)) return keep(text, exact[lang].get(k));
  if (tags[lang].has(k)) return keep(text, tags[lang].get(k));
  for (const [rx, f] of PATTERNS) { const m = k.match(rx); if (m) return keep(text, f(m)[lang === 'ru' ? 0 : 1]); }
  // Ҷойгузинкунии қисмӣ: танҳо агар қисми зиёди матн шинохта шавад (номи масъала ва шогирд дахл намешаванд)
  const rx = partsFor(lang); if (!rx) return text;
  let hit = 0;
  const out = k.replace(rx, m => { hit += m.length; return exact[lang].get(m); });
  const cyr = (k.match(/[А-Яа-яЁёӢӣӮӯҲҳҶҷҚқҒғ]/g) || []).length;
  return hit && hit >= cyr * 0.5 ? keep(text, out) : text;
}
// Фосилаҳои канор мемонанд; агар дар матни аслӣ тире ба калимаи пеш часпида бошад (ui.js, nb), дар тарҷума ҳам мечаспад
const keep = (orig, v) => {
  if (orig.includes('\u00A0—')) v = v.replace(/ — /g, '\u00A0— ');
  for (const [m] of orig.matchAll(/[^\s]+(?:\u00A0[^\s]+)+/g)) v = v.replace(m.replace(/\u00A0/g, ' '), () => m); // ном аз миёна намешиканад
  return (/^[.,;:!?…)»”]/.test(v) ? '' : orig.match(/^\s*/)[0]) + v + orig.match(/\s*$/)[0];   // пеш аз нуқта ва вергул фосила намешавад
};

const SKIP = 'script, style, pre, code, textarea, .cm-editor, .codeview, [data-noi18n], .stmt, .io-desc p, .sample-pre, .sample-why, .ttl, .setitem .t';
const orig = new WeakMap();          // гиреҳ → матни аслии тоҷикӣ
const mine = new WeakMap();          // гиреҳ → матне, ки мо гузоштем
const ATTRS = ['placeholder', 'title', 'aria-label'];
// «<b>17</b> шогирд»: рақам дар гиреҳи пеш аст — шакли калима (17 учеников, 17 students) аз рӯи он интихоб мешавад
const COUNT = { шогирд: 'student' };
const counted = (n, p, cur) => { const w = !isClassic() && COUNT[norm(cur)], q = w && (n.previousSibling || p.previousElementSibling)?.textContent.trim();
  return q && /^\d+$/.test(q) ? keep(cur, num(q, w)[lang === 'ru' ? 0 : 1].slice(q.length + 1)) : null; };
function doText(n) {
  const p = n.parentElement; if (!p || (p.closest(SKIP) && !p.closest('.i18n'))) return;
  const cur = n.data;
  if (mine.get(n) === cur) return;               // худамон гузоштем
  orig.set(n, cur);
  const v = counted(n, p, cur) ?? tr(cur, p);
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
}
export function setLang(l) {
  try { localStorage.setItem('lang', l); } catch {}
  location.reload();   // соддатарин ва бехатартарин роҳ: ҳамаи матнҳо аз нав
}
