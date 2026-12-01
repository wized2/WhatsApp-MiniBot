const $ = (id) => document.getElementById(id);

function prettyCode(code) {
  const d = String(code || '').replace(/\D/g, '');
  if (d.length === 8) return d.slice(0, 4) + '-' + d.slice(4);
  return String(code || '');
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

    const dot = $('dot');
    const st = $('statusText');
    if (d.connected) {
      dot.className = 'dot ok';
      st.textContent = d.message || ('Connected' + (d.user?.id ? ' · ' + d.user.id : ''));
    } else if (d.socketReady) {
      dot.className = 'dot wait';
      st.textContent = d.message || 'Ready — enter number and Get code';
    } else if (d.lastError) {
      dot.className = 'dot bad';
      st.textContent = d.message || d.lastError;
    } else {
      dot.className = 'dot wait';
      st.textContent = d.message || 'Starting…';
    }

    const qr = $('qr');
    if (d.lastQrDataUrl && !d.connected) {
      qr.src = d.lastQrDataUrl;
      qr.hidden = false;
    } else {
      qr.hidden = true;
    }

    if (d.pairingCode && !d.connected) {
      $('codeBox').hidden = false;
      $('codeText').textContent = prettyCode(d.pairingCode);
    }

    // Enable Get code when not connected and socket is ready
    $('btnCode').disabled = !!(d.connected || !d.socketReady);
  } catch (e) {
    $('statusText').textContent = 'API offline — is the bot process running?';
    $('dot').className = 'dot bad';
    $('btnCode').disabled = true;
  }
}

$('number').addEventListener('input', () => {
  $('number').dataset.touched = '1';
});

$('btnCode').onclick = async () => {
  const number = $('number').value.replace(/\D/g, '');
  if (number.length < 10 || number.length > 15) {
    alert('Use country code + number, digits only. Example: 923001234567');
    return;
  }
  $('btnCode').disabled = true;
  $('statusText').textContent = 'Requesting real pairing code from WhatsApp…';
  try {
    const r = await fetch('/api/request-code', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ number }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.ok) throw new Error(d.error || ('Request failed (' + r.status + ')'));
    $('codeBox').hidden = false;
    $('codeText').textContent = prettyCode(d.code);
    $('statusText').textContent = d.hint || 'Enter the code in WhatsApp now';
    $('dot').className = 'dot wait';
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

if ($('btnClear')) {
  $('btnClear').onclick = async () => {
    if (!confirm('Clear session and re-pair?')) return;
    $('statusText').textContent = 'Clearing session…';
    try {
      const r = await fetch('/api/clear-session', { method: 'POST' });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.ok) throw new Error(d.error || 'Failed');
      $('codeBox').hidden = true;
      $('codeText').textContent = '----';
      alert(d.message || 'Cleared. Wait for Ready, then Get code.');
    } catch (e) {
      alert(e.message || String(e));
    } finally {
      setTimeout(refresh, 1500);
    }
  };
}

refresh();
setInterval(refresh, 2000);
