const $ = (id) => document.getElementById(id);

const PHASE_LABEL = {
  starting: 'Starting',
  pairing: 'Pairing',
  ready: 'Ready',
  connecting: 'Connecting',
  connected: 'Connected',
  reconnecting: 'Reconnecting',
  logged_out: 'Logged out',
};

function prettyCode(code) {
  const d = String(code || '').replace(/\D/g, '');
  if (d.length === 8) return d.slice(0, 4) + '-' + d.slice(4);
  return String(code || '');
}

function setPhase(phase) {
  const p = phase || 'starting';
  const pill = $('phasePill');
  pill.dataset.phase = p;
  pill.textContent = PHASE_LABEL[p] || p;
}

function setDot(state) {
  $('dot').dataset.state = state;
}

function setBusy(busy) {
  $('progress').hidden = !busy;
}

async function refresh() {
  try {
    const r = await fetch('/api/status', { cache: 'no-store' });
    if (!r.ok) throw new Error('status ' + r.status);
    const d = await r.json();

    if (d.botName) $('botName').textContent = d.botName;

    const number = $('number');
    if (d.pairNumber && !number.dataset.touched) {
      number.value = String(d.pairNumber).replace(/\D/g, '');
    }

    const phase = d.phase || (d.connected ? 'connected' : d.socketReady ? 'ready' : 'starting');
    setPhase(phase);

    if (d.connected) {
      setDot('ok');
      setBusy(false);
      $('statusTitle').textContent = 'Connected';
      $('statusText').textContent =
        d.message || (d.user && d.user.id ? 'Linked as ' + d.user.id : 'WhatsApp session is live');
    } else if (d.socketReady) {
      setDot('wait');
      setBusy(false);
      $('statusTitle').textContent = 'Ready to pair';
      $('statusText').textContent = d.message || 'Scan the QR or request a pairing code';
    } else if (phase === 'pairing' || phase === 'starting' || phase === 'logged_out' || !d.registered) {
      // No session / still pairing — never show "Reconnecting"
      setDot('wait');
      setBusy(true);
      $('statusTitle').textContent = 'Waiting for WhatsApp';
      $('statusText').textContent =
        d.message || 'Connecting… the QR code will show here when WhatsApp is ready.';
    } else if (d.lastError) {
      setDot('wait');
      setBusy(true);
      $('statusTitle').textContent = 'Restoring session';
      $('statusText').textContent = d.message || d.lastError;
    } else {
      setDot('wait');
      setBusy(true);
      $('statusTitle').textContent = PHASE_LABEL[phase] || 'Starting';
      $('statusText').textContent = d.message || 'Starting…';
    }

    const qrCard = $('qrCard');
    const qr = $('qr');
    if (d.lastQrDataUrl && !d.connected) {
      qr.src = d.lastQrDataUrl;
      qrCard.hidden = false;
    } else {
      qrCard.hidden = true;
    }

    if (d.pairingCode && !d.connected) {
      $('codeBox').hidden = false;
      $('codeText').textContent = prettyCode(d.pairingCode);
    }

    $('btnCode').disabled = !!(d.connected || !d.socketReady);
  } catch (e) {
    setPhase('starting');
    setDot('bad');
    setBusy(false);
    $('statusTitle').textContent = 'Server offline';
    $('statusText').textContent = 'Is the bot process running on this host?';
    $('btnCode').disabled = true;
    $('qrCard').hidden = true;
  }
}

$('number').addEventListener('input', () => {
  $('number').dataset.touched = '1';
});

$('btnCode').onclick = async () => {
  const number = $('number').value.replace(/\D/g, '');
  if (number.length < 10 || number.length > 15) {
    alert('Use country code + number, digits only.\nExample: 923001234567');
    return;
  }
  $('btnCode').disabled = true;
  setBusy(true);
  $('statusTitle').textContent = 'Requesting code';
  $('statusText').textContent = 'Asking WhatsApp for a real pairing code…';
  try {
    const r = await fetch('/api/request-code', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ number }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.ok) throw new Error(d.error || 'Request failed (' + r.status + ')');
    $('codeBox').hidden = false;
    $('codeText').textContent = prettyCode(d.code);
    $('statusTitle').textContent = 'Code ready';
    $('statusText').textContent = d.hint || 'Enter this code in WhatsApp within about a minute.';
    setDot('wait');
  } catch (e) {
    alert(e.message || String(e));
  } finally {
    await refresh();
  }
};

$('btnCopy').onclick = async () => {
  const t = $('codeText').textContent.replace(/\D/g, '');
  try {
    await navigator.clipboard.writeText(t);
    $('btnCopy').textContent = 'Copied';
    setTimeout(() => ($('btnCopy').textContent = 'Copy'), 1200);
  } catch {
    alert(t);
  }
};

$('btnClear').onclick = async () => {
  if (!confirm('Clear the saved session and re-pair this device?')) return;
  setBusy(true);
  $('statusTitle').textContent = 'Clearing session';
  $('statusText').textContent = 'Removing local auth files…';
  try {
    const r = await fetch('/api/clear-session', { method: 'POST' });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.ok) throw new Error(d.error || 'Failed');
    $('codeBox').hidden = true;
    $('codeText').textContent = '••••-••••';
    $('qrCard').hidden = true;
  } catch (e) {
    alert(e.message || String(e));
  } finally {
    setTimeout(refresh, 1200);
  }
};

refresh();
setInterval(refresh, 2000);
