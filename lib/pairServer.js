const express = require('express');
const path = require('path');
const fs = require('fs');
const health = require('./health');
const botState = require('./botState');

function startPairServer(config, state) {
  const app = express();
  app.use(express.json({ limit: '32kb' }));
  app.use(express.static(path.join(__dirname, '..', 'public')));

  // For uptime monitors and the host runner. 200 means the process is alive; `ok` says if WhatsApp is connected.
  // Add ?strict=1 to get 503 while disconnected.
  const healthRoute = (req, res) => {
    let pending = 0;
    try { pending = require('./cfwdEngine').status().pending; } catch (_) {}
    const snap = health.snapshot({ idle: botState.isIdle(), pending });
    const strict = req.query && req.query.strict === '1';
    res.status(strict && !snap.connected ? 503 : 200).json(snap);
  };
  app.get('/health', healthRoute);
  app.get('/api/health', healthRoute);

  app.get('/api/status', (_req, res) => {
    res.json({
      botName: config.botName || 'ChannelFwd',
      connected: !!state.connected,
      registered: !!state.registered,
      socketReady: !!state.socketReady,
      user: state.user || null,
      lastQrDataUrl: state.lastQrDataUrl || null,
      pairingCode: state.pairingCode || null,
      pairNumber: config.pairNumber,
      message: state.message || '',
      lastError: state.lastError || null,
      phase: state.phase || null,
      updatedAt: state.updatedAt || null,
    });
  });

  app.post('/api/request-code', async (req, res) => {
    try {
      const number = String(req.body?.number || config.pairNumber || '').replace(/\D/g, '');
      if (number.length < 10 || number.length > 15) {
        return res.status(400).json({
          ok: false,
          error: 'Use country code + number, digits only. Example: 923001234567',
        });
      }
      if (typeof state.requestPairingCode !== 'function') {
        return res.status(503).json({ ok: false, error: 'Bot still starting — wait 3–5 seconds' });
      }
      // Only a LIVE connection counts as linked (not a stale registered flag)
      if (state.connected) {
        return res.status(400).json({
          ok: false,
          error: 'Already linked. Tap Clear session, wait for Ready, then Get code.',
        });
      }
      if (!state.socketReady) {
        return res.status(503).json({
          ok: false,
          error: 'WhatsApp handshake not ready. Wait until status says Ready, then try again.',
        });
      }

      const code = await state.requestPairingCode(number);
      res.json({
        ok: true,
        code,
        number,
        hint: 'WhatsApp → Linked devices → Link a device → Link with phone number instead. Enter within ~1 minute.',
      });
    } catch (e) {
      res.status(500).json({ ok: false, error: e.message || String(e) });
    }
  });

  app.post('/api/clear-session', async (_req, res) => {
    try {
      if (typeof state.clearSessionAndRestart === 'function') {
        await state.clearSessionAndRestart();
        return res.json({
          ok: true,
          message: 'Session cleared. Wait for Ready, then Get code.',
        });
      }
      const sessionDir = path.resolve(config.sessionDir || './session');
      if (fs.existsSync(sessionDir)) {
        for (const f of fs.readdirSync(sessionDir)) {
          try {
            fs.unlinkSync(path.join(sessionDir, f));
          } catch (_) {}
        }
      }
      state.connected = false;
      state.registered = false;
      state.pairingCode = null;
      state.lastQrDataUrl = null;
      state.user = null;
      state.message = 'Session cleared — restart the bot process, then Get code';
      state.updatedAt = Date.now();
      res.json({ ok: true, message: state.message });
    } catch (e) {
      res.status(500).json({ ok: false, error: e.message || String(e) });
    }
  });

  const port = Number(process.env.PORT) || Number(config.port) || 3000;
  const host = '0.0.0.0';

  const server = app.listen(port, host, () => {
    console.log('[pair] listening on http://' + host + ':' + port);
  });

  server.on('error', (err) => {
    console.error('[pair] server error:', err.code || err.message);
    if (err.code === 'EADDRNOTAVAIL') {
      console.error(
        '[pair] Do not set host to a public IP. Use 0.0.0.0 and process.env.PORT only.'
      );
    }
    if (err.code === 'EADDRINUSE') {
      console.error('[pair] Port', port, 'already in use.');
    }
  });

  return server;
}

module.exports = { startPairServer };
