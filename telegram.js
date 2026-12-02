const API_BASE = 'https://api.telegram.org';

function config() {
  return {
    token: String(process.env.TELEGRAM_BOT_TOKEN || '').trim(),
    chatId: String(process.env.TELEGRAM_CHAT_ID || '').trim(),
  };
}

function isConfigured() {
  const { token, chatId } = config();
  return Boolean(token && chatId);
}

const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;' };
const escapeHtml = (value) => String(value ?? '').replace(/[&<>]/g, (c) => HTML_ESCAPES[c]);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function sendMessage(text, { attempts = 2, timeout = 6000 } = {}) {
  const { token, chatId } = config();

  if (!token || !chatId) {
    throw new Error('Telegram не настроен: задайте TELEGRAM_BOT_TOKEN и TELEGRAM_CHAT_ID в .env');
  }

  let lastError;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const res = await fetch(`${API_BASE}/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text,
          parse_mode: 'HTML',
          disable_web_page_preview: true,
        }),
        signal: AbortSignal.timeout(timeout),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok || data.ok === false) {
        const description = data.description || `HTTP ${res.status}`;
        const error = new Error(`Telegram отклонил сообщение: ${description}`);
        if (res.status >= 400 && res.status < 500 && res.status !== 429) error.fatal = true;
        throw error;
      }

      return data.result;
    } catch (err) {
      lastError = err;
      if (err.fatal || attempt === attempts) break;
      await sleep(600 * attempt);
    }
  }

  throw lastError;
}

function formatBooking(booking = {}) {
  const when = new Intl.DateTimeFormat('ru-RU', {
    timeZone: 'Asia/Yekaterinburg',
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date());

  const lines = [
    '<b>Новая заявка с сайта «Мягкая сила»</b>',
    '',
    `<b>Имя:</b> ${escapeHtml(booking.name)}`,
    `<b>Телефон:</b> ${escapeHtml(booking.phone)}`,
  ];

  if (booking.serviceTitle) lines.push(`<b>Практика:</b> ${escapeHtml(booking.serviceTitle)}`);
  if (booking.comment) lines.push(`<b>Комментарий:</b> ${escapeHtml(booking.comment)}`);
  if (booking.id) lines.push(`<b>Заявка №:</b> ${escapeHtml(booking.id)}`);

  lines.push('', `<i>${escapeHtml(when)} (Оренбург)</i>`);

  return lines.join('\n');
}

function notifyBooking(booking, options) {
  return sendMessage(formatBooking(booking), options);
}

module.exports = { isConfigured, sendMessage, notifyBooking, formatBooking };
