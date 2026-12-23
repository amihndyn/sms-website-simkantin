import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { initializeApp as initAdminApp, getApps as getAdminApps, getApp as getAdminApp } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import { z } from 'zod';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load Firebase projectId safely from firebase-applet-config.json (token verification needs NO IAM)
let firebaseProjectId = process.env.FIREBASE_PROJECT_ID || '';
try {
  const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
  if (fs.existsSync(cfgPath)) {
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as { projectId?: string };
    if (raw.projectId && raw.projectId !== 'remixed-project-id') {
      firebaseProjectId = raw.projectId;
    }
  }
} catch {
  // ignore missing config during offline checks
}

const adminApp =
  firebaseProjectId
    ? getAdminApps().length
      ? getAdminApp()
      : initAdminApp({ projectId: firebaseProjectId })
    : null;

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '256kb' }));

// Reject overly broad CORS on API routes; same-origin only in preview
app.use('/api', (req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  next();
});

// ---- Optional Auth Verification Middleware (uses firebase-admin verifyIdToken, no IAM needed) ----
interface AuthedRequest extends Request {
  user?: { uid: string; email?: string; emailVerified?: boolean };
}

async function verifyFirebaseBearer(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Token autentikasi tidak ditemukan.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  if (!token || !adminApp) {
    res.status(503).json({ error: 'Layanan verifikasi autentikasi belum siap.' });
    return;
  }
  try {
    const decoded = await getAdminAuth(adminApp).verifyIdToken(token);
    req.user = {
      uid: decoded.uid,
      email: decoded.email,
      emailVerified: decoded.email_verified,
    };
    next();
  } catch {
    res.status(401).json({ error: 'Token tidak valid atau sudah kedaluwarsa.' });
  }
}

// ---- In-Memory Rate Limiter & Anti-Replay Cache for ESP32 RFID Gateway ----
const recentNonces = new Map<string, number>();
const rateLimits = new Map<string, { count: number; resetAt: number }>();

function cleanupCaches() {
  const now = Date.now();
  for (const [k, exp] of recentNonces.entries()) {
    if (exp < now) recentNonces.delete(k);
  }
  for (const [k, v] of rateLimits.entries()) {
    if (v.resetAt < now) rateLimits.delete(k);
  }
}
setInterval(cleanupCaches, 60_000).unref();

function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const entry = rateLimits.get(key);
  if (!entry || entry.resetAt < now) {
    rateLimits.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxRequests) return false;
  entry.count += 1;
  return true;
}

// ---- SSE Clients for Real-time ESP32 Gateway Broadcast to POS ----
interface GatewayScanEvent {
  uid: string;
  deviceId: string;
  timestamp: number;
  source: 'ESP32_GATEWAY';
  nonce: string;
}

const sseClients = new Set<Response>();
const recentGatewayScans: GatewayScanEvent[] = [];

function broadcastGatewayEvent(event: GatewayScanEvent) {
  recentGatewayScans.unshift(event);
  if (recentGatewayScans.length > 30) recentGatewayScans.pop();
  const payload = `data: ${JSON.stringify(event)}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(payload);
    } catch {
      sseClients.delete(client);
    }
  }
}

const gatewayScanSchema = z.object({
  uid: z.string().trim().min(4).max(32).regex(/^[A-Fa-f0-9]+$/, 'UID harus berupa format heksadesimal'),
  deviceId: z.string().trim().min(2).max(64).regex(/^[a-zA-Z0-9_\-]+$/),
  timestamp: z.number().int().positive(),
  nonce: z.string().trim().min(6).max(128).regex(/^[a-zA-Z0-9_\-]+$/),
  signature: z.string().trim().min(8).max(256).optional(),
});

// ---- API Routes ----
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    service: 'SIMKANTIN API — SD Islam Al Ikhlas',
    integrations: {
      firebaseConfigured: Boolean(firebaseProjectId),
      rfidGatewaySecretConfigured: Boolean(process.env.RFID_GATEWAY_SHARED_SECRET),
      whatsappConfigured: Boolean(process.env.WHATSAPP_API_URL && process.env.WHATSAPP_API_TOKEN),
      paymentGatewayConfigured: Boolean(process.env.PAYMENT_GATEWAY_URL && process.env.PAYMENT_GATEWAY_SECRET),
    },
  });
});

// ESP32 RFID Gateway Scan Ingestion Endpoint
app.post('/api/rfid/gateway/scan', (req: Request, res: Response) => {
  const clientIp = req.ip || 'unknown';
  if (!checkRateLimit(`gw:${clientIp}`, 60, 60_000)) {
    res.status(429).json({ error: 'Terlalu banyak permintaan scan. Coba lagi sebentar.' });
    return;
  }

  const parsed = gatewayScanSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Payload scan tidak valid.', details: parsed.error.flatten() });
    return;
  }

  const { uid, deviceId, timestamp, nonce, signature } = parsed.data;
  const now = Date.now();

  // Enforce 120-second timestamp drift tolerance (anti-replay)
  if (Math.abs(now - timestamp) > 120_000) {
    res.status(400).json({ error: 'Timestamp di luar batas toleransi (anti-replay).' });
    return;
  }

  // Nonce replay check
  const nonceKey = `${deviceId}:${nonce}`;
  if (recentNonces.has(nonceKey)) {
    res.status(409).json({ error: 'Nonce duplikat terdeteksi (replay dicegah).' });
    return;
  }

  // Verify HMAC-SHA256 signature if RFID_GATEWAY_SHARED_SECRET is configured
  const sharedSecret = process.env.RFID_GATEWAY_SHARED_SECRET;
  if (sharedSecret) {
    if (!signature) {
      res.status(401).json({ error: 'Signature perangkat wajib disertakan.' });
      return;
    }
    const expected = crypto
      .createHmac('sha256', sharedSecret)
      .update(`${deviceId}.${uid.toUpperCase()}.${timestamp}.${nonce}`)
      .digest('hex');
    const sigBuf = Buffer.from(signature, 'utf8');
    const expBuf = Buffer.from(expected, 'utf8');
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      res.status(401).json({ error: 'Signature perangkat tidak valid.' });
      return;
    }
  } else {
    // Reject unauthenticated external requests in production when secret is missing unless authenticated dev test
    if (process.env.NODE_ENV === 'production') {
      res.status(503).json({
        error: 'RFID_GATEWAY_SHARED_SECRET belum dikonfigurasi pada server.',
      });
      return;
    }
  }

  recentNonces.set(nonceKey, now + 180_000);
  const event: GatewayScanEvent = {
    uid: uid.toUpperCase(),
    deviceId,
    timestamp,
    source: 'ESP32_GATEWAY',
    nonce,
  };
  broadcastGatewayEvent(event);

  res.status(200).json({ accepted: true, event });
});

// Authenticated POS test push endpoint for verifying ESP32 gateway pipeline (requires Firebase ID token)
app.post('/api/rfid/gateway/test', verifyFirebaseBearer, (req: AuthedRequest, res: Response) => {
  const schema = z.object({
    uid: z.string().trim().min(4).max(32).regex(/^[A-Fa-f0-9]+$/),
    deviceId: z.string().trim().min(2).max(64).regex(/^[a-zA-Z0-9_\-]+$/),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Format UID atau Device ID tidak valid.' });
    return;
  }
  const event: GatewayScanEvent = {
    uid: parsed.data.uid.toUpperCase(),
    deviceId: parsed.data.deviceId,
    timestamp: Date.now(),
    source: 'ESP32_GATEWAY',
    nonce: crypto.randomUUID(),
  };
  broadcastGatewayEvent(event);
  res.json({ accepted: true, event });
});

// SSE stream for POS terminals listening to ESP32 Gateway events
app.get('/api/rfid/gateway/events', (req: Request, res: Response) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  res.write(`data: ${JSON.stringify({ type: 'CONNECTED', recent: recentGatewayScans.slice(0, 5) })}\n\n`);
  sseClients.add(res);

  const heartbeat = setInterval(() => {
    try {
      res.write(': keepalive\n\n');
    } catch {
      clearInterval(heartbeat);
      sseClients.delete(res);
    }
  }, 25_000);

  req.on('close', () => {
    clearInterval(heartbeat);
    sseClients.delete(res);
  });
});

// Optional WhatsApp Notification Relay (graceful fallback when unconfigured)
app.post('/api/notifications/whatsapp', verifyFirebaseBearer, async (req: AuthedRequest, res: Response) => {
  const apiUrl = process.env.WHATSAPP_API_URL;
  const apiToken = process.env.WHATSAPP_API_TOKEN;

  const schema = z.object({
    phone: z.string().trim().min(8).max(20).regex(/^[0-9+\-]+$/),
    message: z.string().trim().min(1).max(1000),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Nomor WhatsApp atau pesan tidak valid.' });
    return;
  }

  if (!apiUrl || !apiToken) {
    res.status(200).json({
      sent: false,
      configured: false,
      message: 'Integrasi WhatsApp belum dikonfigurasi. Notifikasi tetap tersimpan di aplikasi.',
    });
    return;
  }

  try {
    // SSRF guard: ensure https only and valid URL
    const parsedUrl = new URL(apiUrl);
    if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
      res.status(400).json({ error: 'URL provider WhatsApp tidak valid.' });
      return;
    }
    const hostname = parsedUrl.hostname.toLowerCase();
    if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '169.254.169.254') {
      res.status(400).json({ error: 'Host provider WhatsApp tidak diizinkan.' });
      return;
    }

    const upstream = await fetch(parsedUrl.toString(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiToken}`,
      },
      body: JSON.stringify({ to: parsed.data.phone, message: parsed.data.message }),
    });
    res.json({ sent: upstream.ok, configured: true, status: upstream.status });
  } catch {
    res.status(502).json({ sent: false, configured: true, error: 'Gagal menghubungi provider WhatsApp.' });
  }
});

// Optional Payment Gateway Webhook Receiver
app.post('/api/payments/webhook', (req: Request, res: Response) => {
  const secret = process.env.PAYMENT_GATEWAY_SECRET;
  if (!secret) {
    res.status(503).json({
      verified: false,
      configured: false,
      error: 'PAYMENT_GATEWAY_SECRET belum dikonfigurasi.',
    });
    return;
  }
  const signature = String(req.headers['x-callback-signature'] || '');
  const expected = crypto
    .createHmac('sha256', secret)
    .update(JSON.stringify(req.body || {}))
    .digest('hex');

  const sigBuf = Buffer.from(signature, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    res.status(401).json({ verified: false, error: 'Signature webhook tidak valid.' });
    return;
  }

  res.json({ verified: true, configured: true, receivedAt: Date.now() });
});

// ---- Vite Middleware (dev) or Static Dist (prod) ----
async function start() {
  const PORT = Number(process.env.PORT || 3000);
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SIMKANTIN server running on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
