const util = require('util');

const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor;
const PARAMS = ['sock', 'm', 'jid', 'config', 'reply', 'require'];
const TIMEOUT_MS = 30000;
const MAX_OUTPUT = 3500;

/**
 * Stricter than isOwner(): only a live message typed on the linked account.
 * 'notify' excludes the bot's own sends (.send, forwards, replies) and replayed history.
 */
function allowed({ m, type }) {
  return !!(m && m.key && m.key.fromMe === true && type === 'notify');
}

function compile(code) {
  try {
    return new AsyncFunction(...PARAMS, 'return (\n' + code + '\n)');
  } catch (_) {
    return new AsyncFunction(...PARAMS, code);
  }
}

module.exports = {
  name: 'eval',
  pattern: 'eval',
  aliases: ['js'],
  desc: 'Run JavaScript inside the bot (linked account only)',
  category: 'owner',
  async handler(ctx) {
    if (!allowed(ctx)) return;
    const { reply, sock, m, jid, config, text } = ctx;
    const code = String(text || '').replace(/^\s*\S\s*(?:eval|js)\b/i, '').trim();
    if (!code) return reply('Usage: .eval <javascript>\nExample: .eval sock.user.id');

    let out;
    let timer;
    try {
      const result = await Promise.race([
        compile(code)(sock, m, jid, config, reply, require),
        new Promise((_, rej) => {
          timer = setTimeout(() => rej(new Error('Timed out after 30s')), TIMEOUT_MS);
        }),
      ]);
      out = typeof result === 'string' ? result : util.inspect(result, { depth: 2 });
    } catch (e) {
      out = 'Error: ' + ((e && e.message) || e);
    } finally {
      clearTimeout(timer);
    }
    if (out.length > MAX_OUTPUT) out = out.slice(0, MAX_OUTPUT) + '\n…(cut)';
    return reply('Result:\n' + (out || '(empty)'));
  },
};
