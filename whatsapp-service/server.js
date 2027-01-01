const express = require('express');
const fs = require('fs');
const path = require('path');
const pino = require('pino');
const QRCode = require('qrcode');
const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
  Browsers
} = require('@whiskeysockets/baileys');

const PORT = Number(process.env.PORT || 3100);
const INTERNAL_KEY = process.env.WA_INTERNAL_KEY || 'smiledrive-wa-internal-2026';
const AUTH_DIR = process.env.WA_AUTH_DIR || '/app/auth_info';

const app = express();
app.use(express.json({ limit: '1mb' }));

const logger = pino({ level: 'warn' });

let sock = null;
let status = 'initializing'; // initializing | qr | connecting | connected | logged_out
let qrDataUrl = null;
let connectedPhone = '';
let connectedName = '';
let lastError = '';
let sentToday = 0;
let sentDate = new Date().toISOString().slice(0, 10);
let reconnectTimer = null;
let sendQueue = Promise.resolve();

function bumpSentCounter() {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== sentDate) {
    sentDate = today;
    sentToday = 0;
  }
  sentToday += 1;
}

function normalizeIndianPhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 10) return '91' + digits;
  if (digits.length === 12 && digits.startsWith('91')) return digits;
  if (digits.length === 11 && digits.startsWith('0')) return '91' + digits.slice(1);
  return digits;
}

function clearAuthDir() {
  try {
    if (fs.existsSync(AUTH_DIR)) {
      for (const entry of fs.readdirSync(AUTH_DIR)) {
        fs.rmSync(path.join(AUTH_DIR, entry), { recursive: true, force: true });
      }
    }
    fs.mkdirSync(AUTH_DIR, { recursive: true });
  } catch (e) {
    console.error('Failed to clear auth dir:', e.message);
  }
}

async function startWhatsApp() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  try {
    fs.mkdirSync(AUTH_DIR, { recursive: true });
    status = 'connecting';
    lastError = '';

    const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
    let version;
    try {
      const latest = await fetchLatestBaileysVersion();
      version = latest.version;
    } catch (_) {
      version = undefined;
    }

    sock = makeWASocket({
      version,
      auth: state,
      logger,
      printQRInTerminal: false,
      browser: Browsers.ubuntu('SMILEDRIVE Store'),
      markOnlineOnConnect: false,
      syncFullHistory: false,
      connectTimeoutMs: 45000,
      defaultQueryTimeoutMs: 30000
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', async (update) => {
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        status = 'qr';
        connectedPhone = '';
        connectedName = '';
        try {
          qrDataUrl = await QRCode.toDataURL(qr, {
            width: 280,
            margin: 2,
            color: { dark: '#0f172a', light: '#ffffff' }
          });
        } catch (err) {
          lastError = 'QR render error: ' + err.message;
        }
      }

      if (connection === 'open') {
        status = 'connected';
        qrDataUrl = null;
        lastError = '';
        const me = sock?.user || {};
        connectedPhone = (me.id || '').split(':')[0].split('@')[0];
        connectedName = me.name || 'SMILEDRIVE WhatsApp';
        console.log('[WA] Connected as:', connectedPhone, connectedName);
      }

      if (connection === 'close') {
        const code = lastDisconnect?.error?.output?.statusCode;
        const msg = lastDisconnect?.error?.message || '';
        const isLoggedOut = code === DisconnectReason.loggedOut || code === 401;

        connectedPhone = '';
        connectedName = '';

        if (isLoggedOut) {
          console.log('[WA] Logged out — clearing session & generating fresh QR...');
          status = 'logged_out';
          qrDataUrl = null;
          clearAuthDir();
          reconnectTimer = setTimeout(() => startWhatsApp(), 2000);
        } else {
          console.log('[WA] Connection closed (code=' + code + ', ' + msg + '), reconnecting in 3s...');
          status = 'connecting';
          lastError = msg;
          reconnectTimer = setTimeout(() => startWhatsApp(), 3000);
        }
      }
    });
  } catch (err) {
    console.error('[WA] startWhatsApp error:', err.message);
    status = 'connecting';
    lastError = err.message;
    reconnectTimer = setTimeout(() => startWhatsApp(), 5000);
  }
}

// Internal auth middleware
app.use((req, res, next) => {
  if (req.path === '/health') return next();
  const key = req.headers['x-internal-key'];
  if (key !== INTERNAL_KEY) {
    return res.status(401).json({ error: 'Unauthorized internal call' });
  }
  next();
});

app.get('/health', (_req, res) => {
  res.json({ ok: true, status });
});

app.get('/status', (_req, res) => {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== sentDate) {
    sentDate = today;
    sentToday = 0;
  }
  res.json({
    status,
    connected_phone: connectedPhone,
    connected_name: connectedName,
    qr_data_url: qrDataUrl,
    sent_today: sentToday,
    last_error: lastError
  });
});

app.post('/reconnect', async (_req, res) => {
  try {
    if (sock) {
      try { sock.end(); } catch (_) {}
      sock = null;
    }
    qrDataUrl = null;
    startWhatsApp();
    res.json({ ok: true, status: 'connecting' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/logout', async (_req, res) => {
  try {
    if (sock) {
      try { await sock.logout(); } catch (_) {}
      try { sock.end(); } catch (_) {}
      sock = null;
    }
    clearAuthDir();
    status = 'logged_out';
    qrDataUrl = null;
    connectedPhone = '';
    connectedName = '';
    setTimeout(() => startWhatsApp(), 1500);
    res.json({ ok: true, message: 'WhatsApp disconnected. Generating fresh QR...' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/send', async (req, res) => {
  const { phone, message } = req.body || {};
  if (status !== 'connected' || !sock) {
    return res.status(503).json({
      error: 'WhatsApp is not connected yet. Please scan QR code in Super Admin -> WhatsApp OTP.'
    });
  }
  const normalized = normalizeIndianPhone(phone);
  if (!normalized || normalized.length < 10) {
    return res.status(400).json({ error: 'Please enter a valid 10-digit WhatsApp number' });
  }
  const text = String(message || '').trim();
  if (!text) {
    return res.status(400).json({ error: 'Message text is required' });
  }

  // Anti-ban queue with 1.2s natural human spacing + resilient onWhatsApp check
  const job = sendQueue.then(async () => {
    let targetJid = `${normalized}@s.whatsapp.net`;
    try {
      const check = await Promise.race([
        sock.onWhatsApp(targetJid),
        new Promise((resolve) => setTimeout(() => resolve(null), 4000))
      ]);
      if (Array.isArray(check) && check.length > 0) {
        if (check[0].exists === false) {
          const err = new Error('This phone number is not registered on WhatsApp. Please check the number.');
          err.statusCode = 400;
          throw err;
        }
        if (check[0].jid) targetJid = check[0].jid;
      }
    } catch (checkErr) {
      if (checkErr.statusCode === 400) throw checkErr;
      console.warn('[WA] onWhatsApp check skipped:', checkErr.message);
    }

    await sock.sendMessage(targetJid, { text });
    bumpSentCounter();
    await new Promise((r) => setTimeout(r, 1200));
    return targetJid;
  });

  sendQueue = job.catch(() => {});

  try {
    const targetJid = await job;
    res.json({ ok: true, sent_to: targetJid, sent_today: sentToday });
  } catch (err) {
    const code = err.statusCode || 500;
    res.status(code).json({ error: err.message || 'Failed to send WhatsApp message' });
  }
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`[WA] SMILEDRIVE Baileys WhatsApp Service listening on :${PORT}`);
  startWhatsApp();
});
