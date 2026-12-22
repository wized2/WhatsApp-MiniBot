/** Resolve whether a message is from the configured owner. */

/** Phone digits of a phone-number id. LIDs, groups and channels are not phone numbers. */
function digits(x) {
  const [user, server] = String(x || '').split('@');
  if (server && server !== 's.whatsapp.net') return '';
  return user.split(':')[0].replace(/\D/g, '');
}

/**
 * Ids of whoever SENT the message. Never add quoted-message context or the bot's
 * own account here: either one lets other people pass as owner.
 */
function senderIds(m, jid, sender) {
  const key = (m && m.key) || {};
  const chat = String(key.remoteJid || jid || '');
  if (chat.endsWith('@g.us')) {
    return [sender, key.participant, key.participantAlt, key.participantPn, key.senderPn];
  }
  return [sender, key.remoteJid, key.remoteJidAlt, key.senderPn];
}

/**
 * Accepts either full handler ctx OR legacy (sender, config) mistake — both work.
 */
function isOwner(ctxOrSender, maybeConfig) {
  let ids;
  let cfg;
  if (ctxOrSender && typeof ctxOrSender === 'object' && !Array.isArray(ctxOrSender)) {
    const { m, jid, sender } = ctxOrSender;
    cfg = ctxOrSender.config || maybeConfig;
    // fromMe = message from the linked account (YOU chat / same phone)
    if (m && m.key && m.key.fromMe) return true;
    ids = senderIds(m, jid, sender);
  } else {
    // Legacy wrong call: isOwner(sender, config)
    ids = [ctxOrSender];
    cfg = maybeConfig;
  }

  const owners = [
    cfg && cfg.ownerNumber,
    cfg && cfg.pairNumber,
    process.env.PHONE,
    process.env.OWNER,
    process.env.PAIR_NUMBER,
  ]
    .map(digits)
    .filter(Boolean);

  // Exact match only. No configured owner means nobody but the linked account.
  return ids.map(digits).some((d) => d && owners.includes(d));
}

module.exports = { isOwner, digits };
