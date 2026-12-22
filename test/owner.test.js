const test = require('node:test');
const assert = require('node:assert');
const { isOwner } = require('../lib/owner');

const config = { ownerNumber: '923001112233' };
const sock = { user: { id: '923001112233:5@s.whatsapp.net', lid: '111222333:5@lid' } };
const owner = '923001112233@s.whatsapp.net';
const other = '15550001111@s.whatsapp.net';
const group = '120363000@g.us';

function check(key, extra = {}) {
  const jid = key.remoteJid;
  const sender = key.participantPn || key.participant || jid;
  return isOwner({ m: { key, ...extra }, jid, sender, sock, config });
}

test('owner is recognised', () => {
  assert.ok(check({ remoteJid: owner, fromMe: true }));
  assert.ok(check({ remoteJid: owner }));
  assert.ok(check({ remoteJid: '999@lid', remoteJidAlt: owner }));
  assert.ok(check({ remoteJid: group, participant: '999@lid', participantAlt: owner }));
});

test('strangers are rejected', () => {
  assert.ok(!check({ remoteJid: other }));
  assert.ok(!check({ remoteJid: group, participant: other }));
  assert.ok(!check({ remoteJid: '999@lid' }));
  // same last 10 digits, different country code
  assert.ok(!check({ remoteJid: '13001112233@s.whatsapp.net' }));
});

test('quoting the owner does not grant access', () => {
  const quoted = { message: { extendedTextMessage: { contextInfo: { participant: owner } } } };
  assert.ok(!check({ remoteJid: group, participant: other }, quoted));
  assert.ok(!check({ remoteJid: other }, quoted));
});

test('no configured owner means nobody', () => {
  assert.ok(!isOwner({ m: { key: { remoteJid: other } }, jid: other, sender: other, config: {} }));
});
