// Telegram: хабар ба устод (масалан, «дар имтиҳон нусхабардорӣ шуд»).
// Танзим: дар Render тағйирёбандаи TELEGRAM_BOT_TOKEN (аз @BotFather). Бе он — ҳеҷ чиз намефиристад.
// Пайвастшавӣ: устод дар профил «Telegram-ро пайваст кун»-ро пахш мекунад → t.me/<бот>?start=<рамз>;
// бот /start <рамз>-ро мегирад ва chat_id-ро ба ҳамон устод мепайвандад.
const API = process.env.TELEGRAM_API || 'https://api.telegram.org';
let dbToken = '';
const token = () => process.env.TELEGRAM_BOT_TOKEN || dbToken;
// Токени бот, ки устод дар профили сайт гузоштааст (агар дар Render набошад)
export function setDbToken(t) { dbToken = String(t || ''); botName = null; }
export const tokenFromEnv = () => !!process.env.TELEGRAM_BOT_TOKEN;
export const telegramOn = () => !!token();
let botName = null, offset = 0, polling = false;

async function call(method, body) {
  const r = await fetch(`${API}/bot${token()}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}), signal: AbortSignal.timeout(35000) });
  const j = await r.json().catch(() => ({}));
  if (!j.ok) throw new Error(j.description || `Telegram ${r.status}`);
  return j.result;
}
export async function botUsername() {
  if (!telegramOn()) return null;
  if (!botName) { try { botName = (await call('getMe')).username; } catch (e) { console.error('telegram getMe', e.message); } }
  return botName;
}
export async function sendTelegram(chatId, text) {
  if (!telegramOn() || !chatId) return false;
  try { await call('sendMessage', { chat_id: chatId, text, parse_mode: 'HTML', disable_web_page_preview: true }); return true; }
  catch (e) { console.error('telegram send', e.message); return false; }
}
// Гӯш додан ба /start <рамз> (long polling). onLink(code, chatId, name) → true агар рамз дуруст бошад.
export function startTelegramPolling(onLink) {
  if (!telegramOn() || polling) return;
  polling = true;
  (async function loop() {
    while (polling) {
      try {
        const ups = await call('getUpdates', { offset, timeout: 25, allowed_updates: ['message'] });
        for (const u of ups) {
          offset = u.update_id + 1;
          const m = u.message; if (!m?.text) continue;
          const code = (m.text.match(/^\/start\s+(\S+)/) || [])[1];
          if (code) {
            const ok = await onLink(code, String(m.chat.id), [m.from?.first_name, m.from?.last_name].filter(Boolean).join(' '));
            await sendTelegram(m.chat.id, ok ? '✅ Telegram пайваст шуд. Акнун хабарҳои ILMSPACE CodeLab ба ин ҷо меоянд.' : '⚠️ Рамз нодуруст ё кӯҳна аст. Дар сайт аз нав «Telegram-ро пайваст кун»-ро пахш кунед.');
          } else if (/^\/start/.test(m.text)) {
            await sendTelegram(m.chat.id, 'Салом! Барои пайваст кардан дар сайт: Профил → «Telegram-ро пайваст кун».');
          }
        }
      } catch (e) { if (polling) { console.error('telegram poll', e.message); await new Promise(r => setTimeout(r, 15000)); } }
    }
  })();
}
export function stopTelegramPolling() { polling = false; }
