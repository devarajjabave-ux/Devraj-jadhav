import crypto from 'crypto';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { createDefaultShopConfig, createSeedJobs, DEFAULT_SHOP_ID } from './src/utils/defaults.ts';
import { calculatePrintQuote } from './src/utils/pricing.ts';
import type { AuthUser, PrintJob, PublicShopConfig, ShopConfig } from './src/types/print.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, '.data');
const STORE_FILE = path.join(DATA_DIR, 'store.json');
const PORT = Number(process.env.PORT) || 3000;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

interface StoredUser extends AuthUser {
  passwordHash: string;
  passwordSalt: string;
}

interface StoredSession {
  tokenHash: string;
  userId: string;
  shopId: string;
  expiresAt: number;
}

interface StoreSchema {
  shops: Record<string, ShopConfig>;
  jobs: Record<string, PrintJob[]>;
  users: Record<string, StoredUser>;
  sessions: Record<string, StoredSession>;
  tokenCounter: number;
}

function hashPassword(password: string, salt?: string): { hash: string; salt: string } {
  const usedSalt = salt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, usedSalt, 64).toString('hex');
  return { hash, salt: usedSalt };
}

function verifyPassword(password: string, storedHash: string, salt: string): boolean {
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(storedHash, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function hashSessionToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function sanitizeUser(u: StoredUser): AuthUser {
  return {
    id: u.id,
    email: u.email,
    ownerName: u.ownerName,
    shopId: u.shopId,
    shopName: u.shopName,
    createdAt: u.createdAt,
  };
}

function sanitizePublicShop(shop: ShopConfig): PublicShopConfig {
  return {
    id: shop.id,
    shopName: shop.shopName,
    ownerName: shop.ownerName,
    tagline: shop.tagline,
    upiId: shop.upiId,
    printerStatus: shop.printerStatus,
    serviceModes: shop.serviceModes,
    pricing: shop.pricing,
    kioskOptions: shop.kioskOptions,
    routing: shop.routing,
    safeguards: {
      ...shop.safeguards,
    },
    deviceBinding: {
      demoTrialActive: shop.deviceBinding.demoTrialActive,
      trialEndsAt: shop.deviceBinding.trialEndsAt,
    },
    updatedAt: shop.updatedAt,
  };
}

function loadStore(): StoreSchema {
  try {
    if (fs.existsSync(STORE_FILE)) {
      const raw = fs.readFileSync(STORE_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<StoreSchema>;
      if (parsed && parsed.shops && parsed.jobs) {
        return {
          shops: parsed.shops,
          jobs: parsed.jobs,
          users: parsed.users || {},
          sessions: parsed.sessions || {},
          tokenCounter: typeof parsed.tokenCounter === 'number' ? parsed.tokenCounter : 1044,
        };
      }
    }
  } catch (err) {
    console.warn('Failed to load store.json, recreating default store.', err);
  }
  const initial: StoreSchema = {
    shops: { [DEFAULT_SHOP_ID]: createDefaultShopConfig(DEFAULT_SHOP_ID) },
    jobs: { [DEFAULT_SHOP_ID]: createSeedJobs(DEFAULT_SHOP_ID) },
    users: {},
    sessions: {},
    tokenCounter: 1044,
  };
  saveStore(initial);
  return initial;
}

function saveStore(data: StoreSchema): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(STORE_FILE, JSON.stringify(data, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to persist store.json:', err);
  }
}

const store = loadStore();

// Prune expired sessions on startup
const nowBoot = Date.now();
for (const [k, s] of Object.entries(store.sessions)) {
  if (s.expiresAt <= nowBoot) delete store.sessions[k];
}

// Lightweight in-memory rate limiter for auth routes
const authAttempts = new Map<string, { count: number; resetAt: number }>();
function checkAuthRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = authAttempts.get(ip);
  if (!entry || entry.resetAt <= now) {
    authAttempts.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= 15) return false;
  entry.count += 1;
  return true;
}

// Separate SSE subscriber maps for authenticated dashboard vs public kiosk
const adminSseClients = new Map<string, Set<Response>>();
const publicSseClients = new Map<string, Set<Response>>();

function broadcastAdminEvent(shopId: string, event: string, payload: unknown): void {
  const clients = adminSseClients.get(shopId);
  if (!clients || clients.size === 0) return;
  const message = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of clients) {
    try {
      res.write(message);
    } catch {
      clients.delete(res);
    }
  }
}

function broadcastPublicEvent(shopId: string, event: string, payload: unknown): void {
  const clients = publicSseClients.get(shopId);
  if (!clients || clients.size === 0) return;
  const message = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of clients) {
    try {
      res.write(message);
    } catch {
      clients.delete(res);
    }
  }
}

function sanitizeShopId(raw: string): string {
  return raw.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40) || DEFAULT_SHOP_ID;
}

function ensureShop(shopId: string): { shop: ShopConfig; jobs: PrintJob[] } {
  const safeId = sanitizeShopId(shopId);
  if (!store.shops[safeId]) {
    store.shops[safeId] = createDefaultShopConfig(safeId);
    store.jobs[safeId] = [];
    saveStore(store);
  }
  if (!store.jobs[safeId]) {
    store.jobs[safeId] = [];
  }
  return { shop: store.shops[safeId], jobs: store.jobs[safeId] };
}

function generateShopIdFromName(shopName: string): string {
  const prefix =
    shopName
      .replace(/[^A-Za-z0-9]/g, '')
      .toUpperCase()
      .slice(0, 8) || 'SHOP';
  const suffix = crypto.randomInt(1000, 9999);
  return `${prefix}_${suffix}`;
}

function createSessionForUser(user: StoredUser): string {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashSessionToken(rawToken);
  store.sessions[tokenHash] = {
    tokenHash,
    userId: user.id,
    shopId: user.shopId,
    expiresAt: Date.now() + SESSION_TTL_MS,
  };
  saveStore(store);
  return rawToken;
}

interface AuthedRequest extends Request {
  authUser?: StoredUser;
  authTokenHash?: string;
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length > 16 ? token : null;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const rawToken = extractBearerToken(req);
  if (!rawToken) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const tokenHash = hashSessionToken(rawToken);
  const session = store.sessions[tokenHash];
  if (!session || session.expiresAt <= Date.now()) {
    if (session) {
      delete store.sessions[tokenHash];
      saveStore(store);
    }
    res.status(401).json({ error: 'Session expired. Please sign in again.' });
    return;
  }
  const user = store.users[session.userId];
  if (!user) {
    delete store.sessions[tokenHash];
    saveStore(store);
    res.status(401).json({ error: 'Account not found' });
    return;
  }
  req.authUser = user;
  req.authTokenHash = tokenHash;
  next();
}

function requireShopOwner(req: AuthedRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    const requestedShopId = sanitizeShopId(req.params.shopId || '');
    if (!req.authUser || req.authUser.shopId !== requestedShopId) {
      res.status(403).json({ error: 'Access denied for this shop' });
      return;
    }
    next();
  });
}

// Machine-to-machine Print Agent authentication (Shop ID + Secret Key headers)
const AGENT_ACTIVE_WINDOW_MS = 45_000;

function isRealAgentActive(shop: ShopConfig): boolean {
  const ts = shop.deviceBinding.agentLastSeenAt;
  if (!ts) return false;
  const age = Date.now() - new Date(ts).getTime();
  return Number.isFinite(age) && age >= 0 && age <= AGENT_ACTIVE_WINDOW_MS;
}

function generateSecretAgentKey(): string {
  const hex = crypto.randomBytes(6).toString('hex').toUpperCase();
  return `SP-LIVE-${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}`;
}

function safeCompareSecret(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length === 0 || b.length === 0 || a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

interface AgentRequest extends Request {
  agentShop?: ShopConfig;
  agentJobs?: PrintJob[];
}

const agentAttempts = new Map<string, { count: number; resetAt: number }>();
function checkAgentRateLimit(key: string): boolean {
  const now = Date.now();
  if (agentAttempts.size > 500) {
    for (const [k, v] of agentAttempts.entries()) {
      if (v.resetAt <= now) agentAttempts.delete(k);
    }
  }
  const entry = agentAttempts.get(key);
  if (!entry || entry.resetAt <= now) {
    agentAttempts.set(key, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= 120) return false;
  entry.count += 1;
  return true;
}

function requireAgentAuth(req: AgentRequest, res: Response, next: NextFunction): void {
  const rawShopId = String(req.headers['x-shop-id'] || '').trim();
  const rawAgentKey = String(req.headers['x-agent-key'] || '').trim();
  const rateKey = `${req.ip || 'unknown'}:${rawShopId.slice(0, 20)}`;

  if (!checkAgentRateLimit(rateKey)) {
    res.status(429).json({ error: 'Too many agent requests. Please slow down.' });
    return;
  }

  if (!rawShopId || !rawAgentKey) {
    res.status(401).json({ error: 'Missing X-Shop-Id or X-Agent-Key header.' });
    return;
  }

  const safeId = sanitizeShopId(rawShopId);
  const shop = store.shops[safeId];
  if (!shop || !safeCompareSecret(rawAgentKey, shop.deviceBinding.secretKey)) {
    res.status(401).json({ error: 'Invalid Shop ID or Agent Secret Key.' });
    return;
  }

  if (!store.jobs[safeId]) store.jobs[safeId] = [];
  req.agentShop = shop;
  req.agentJobs = store.jobs[safeId];
  next();
}

function sanitizeDownloadFilename(name: string, jobId: string): string {
  const base = path.basename(name || `job-${jobId}.pdf`).replace(/[^A-Za-z0-9._-]/g, '_');
  return base.slice(0, 100) || `job-${jobId}.pdf`;
}

function decodeDataUrl(dataUrl: string): { mime: string; buffer: Buffer } | null {
  const match = dataUrl.match(/^data:([a-zA-Z0-9/+.-]+);base64,([A-Za-z0-9+/=\s]+)$/);
  if (!match) return null;
  const mime = match[1].toLowerCase();
  if (!mime.startsWith('image/') && mime !== 'application/pdf') return null;
  try {
    return { mime, buffer: Buffer.from(match[2], 'base64') };
  } catch {
    return null;
  }
}

async function generateTestSlipPdf(shop: ShopConfig, token: string): Promise<string> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([420, 320]);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontReg = await doc.embedFont(StandardFonts.Helvetica);

  page.drawRectangle({
    x: 18,
    y: 18,
    width: 384,
    height: 284,
    borderColor: rgb(0.88, 0.11, 0.35),
    borderWidth: 2,
  });

  page.drawText('Scan&Prints', {
    x: 38,
    y: 262,
    size: 24,
    font: fontBold,
    color: rgb(0.07, 0.09, 0.15),
  });

  page.drawText('CONNECTION TEST SLIP', {
    x: 38,
    y: 236,
    size: 11,
    font: fontBold,
    color: rgb(0.88, 0.11, 0.35),
  });

  page.drawLine({
    start: { x: 38, y: 222 },
    end: { x: 382, y: 222 },
    thickness: 1,
    color: rgb(0.88, 0.9, 0.93),
  });

  const rows = [
    `Token:     ${token}`,
    `Shop:      ${shop.shopName} (${shop.id})`,
    `Owner:     ${shop.ownerName}`,
    `Printer:   ${shop.routing.singleBwLaser || 'Default Printer'}`,
    `Time:      ${new Date().toLocaleString('en-IN')}`,
  ];

  let y = 190;
  for (const row of rows) {
    page.drawText(row, {
      x: 38,
      y,
      size: 11,
      font: fontReg,
      color: rgb(0.15, 0.19, 0.27),
    });
    y -= 24;
  }

  page.drawRectangle({
    x: 38,
    y: 38,
    width: 344,
    height: 36,
    color: rgb(0.93, 0.99, 0.95),
  });

  page.drawText('SUCCESS: Your printer is connected to the web app!', {
    x: 52,
    y: 52,
    size: 10.5,
    font: fontBold,
    color: rgb(0.04, 0.45, 0.25),
  });

  const pdfBytes = await doc.save();
  return `data:application/pdf;base64,${Buffer.from(pdfBytes).toString('base64')}`;
}

function sanitizeSafePreview(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  if (raw.length > 4_500_000) return undefined;
  if (raw.startsWith('data:image/') || raw.startsWith('data:application/pdf')) return raw;
  return undefined;
}

function safeNonNeg(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

function sanitizeJobPublic(job: PrintJob) {
  return {
    id: job.id,
    token: job.token,
    status: job.status,
    progressPages: job.progressPages,
    effectivePages: job.effectivePages,
    copies: job.copies,
    fileName: job.fileName,
    totalAmount: job.totalAmount,
    assignedPrinter: job.assignedPrinter,
    fileDeleted: Boolean(job.fileDeleted),
    completedAt: job.completedAt,
    updatedAt: job.updatedAt,
  };
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  // ==========================================================
  // AUTH ROUTES (scrypt hashed passwords + CSPRNG sessions)
  // ==========================================================
  app.get('/api/auth/status', (_req: Request, res: Response) => {
    const userCount = Object.keys(store.users).length;
    res.json({
      hasAccounts: userCount > 0,
      defaultShopId: DEFAULT_SHOP_ID,
    });
  });

  app.post('/api/auth/register', (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    if (!checkAuthRateLimit(clientIp)) {
      res.status(429).json({ error: 'Too many attempts. Please wait a minute and try again.' });
      return;
    }

    const { email, password, ownerName, shopName, upiId } = req.body as {
      email?: string;
      password?: string;
      ownerName?: string;
      shopName?: string;
      upiId?: string;
    };

    const normalizedEmail = String(email || '').trim().toLowerCase();
    const safePassword = String(password || '');
    const safeOwner = String(ownerName || '').trim().slice(0, 80);
    const safeShopName = String(shopName || '').trim().slice(0, 80);

    if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (safePassword.length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters long.' });
      return;
    }
    if (!safeOwner || !safeShopName) {
      res.status(400).json({ error: 'Owner name and shop name are required.' });
      return;
    }

    const existing = Object.values(store.users).find((u) => u.email === normalizedEmail);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    // First account created claims the pre-existing default shop (preserving live test orders & rates!)
    const isFirstAccount = Object.keys(store.users).length === 0;
    const shopId = isFirstAccount ? DEFAULT_SHOP_ID : generateShopIdFromName(safeShopName);
    const { shop } = ensureShop(shopId);

    shop.shopName = safeShopName;
    shop.ownerName = safeOwner;
    if (upiId && String(upiId).trim()) {
      shop.upiId = String(upiId).trim().slice(0, 80);
    }
    shop.updatedAt = new Date().toISOString();

    const { hash, salt } = hashPassword(safePassword);
    const userId = `user-${crypto.randomBytes(8).toString('hex')}`;
    const newUser: StoredUser = {
      id: userId,
      email: normalizedEmail,
      ownerName: safeOwner,
      shopId: shop.id,
      shopName: shop.shopName,
      passwordHash: hash,
      passwordSalt: salt,
      createdAt: new Date().toISOString(),
    };

    store.users[userId] = newUser;
    const token = createSessionForUser(newUser);
    saveStore(store);

    res.status(201).json({
      token,
      user: sanitizeUser(newUser),
      shop,
      jobs: store.jobs[shop.id] || [],
    });
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    if (!checkAuthRateLimit(clientIp)) {
      res.status(429).json({ error: 'Too many login attempts. Please wait a minute.' });
      return;
    }

    const { email, password } = req.body as { email?: string; password?: string };
    const normalizedEmail = String(email || '').trim().toLowerCase();
    const safePassword = String(password || '');

    const user = Object.values(store.users).find((u) => u.email === normalizedEmail);
    if (!user || !verifyPassword(safePassword, user.passwordHash, user.passwordSalt)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const token = createSessionForUser(user);
    const { shop, jobs } = ensureShop(user.shopId);

    res.json({
      token,
      user: sanitizeUser(user),
      shop,
      jobs,
    });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const { shop, jobs } = ensureShop(user.shopId);
    res.json({ user: sanitizeUser(user), shop, jobs });
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res: Response) => {
    if (req.authTokenHash) {
      delete store.sessions[req.authTokenHash];
      saveStore(store);
    }
    res.json({ ok: true });
  });

  // ==========================================================
  // PUBLIC CUSTOMER KIOSK ROUTES (No login required to scan QR)
  // ==========================================================
  app.get('/api/public/shop/:shopId', (req: Request, res: Response) => {
    const { shop } = ensureShop(req.params.shopId);
    res.json({ shop: sanitizePublicShop(shop) });
  });

  app.get('/api/public/shop/:shopId/events', (req: Request, res: Response) => {
    const { shop } = ensureShop(req.params.shopId);
    const shopId = shop.id;

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    if (!publicSseClients.has(shopId)) {
      publicSseClients.set(shopId, new Set());
    }
    const clients = publicSseClients.get(shopId)!;
    clients.add(res);

    res.write(`event: connected\ndata: ${JSON.stringify({ shopId, ts: Date.now() })}\n\n`);

    const keepAlive = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(keepAlive);
      }
    }, 20000);

    req.on('close', () => {
      clearInterval(keepAlive);
      clients.delete(res);
    });
  });

  app.get('/api/public/shop/:shopId/jobs/:jobId', (req: Request, res: Response) => {
    const { jobs } = ensureShop(req.params.shopId);
    const job = jobs.find((j) => j.id === req.params.jobId);
    if (!job) {
      res.status(404).json({ error: 'Job not found' });
      return;
    }
    res.json({ job: sanitizeJobPublic(job) });
  });

  // Public customer job submission with server-side quote recalculation
  app.post('/api/public/shop/:shopId/jobs', (req: Request, res: Response) => {
    const { shop, jobs } = ensureShop(req.params.shopId);
    if (shop.printerStatus !== 'online' && shop.safeguards.pausePaymentsOnError) {
      res.status(503).json({
        error: 'Shop printer is currently offline. Please wait until the shopkeeper sets it online.',
      });
      return;
    }

    const payload = req.body as Partial<PrintJob>;
    if (!payload.fileName) {
      res.status(400).json({ error: 'fileName is required' });
      return;
    }

    const category =
      payload.category === 'photo' || payload.category === 'passport'
        ? payload.category
        : 'document';
    const totalPagesInFile = Math.max(1, Math.floor(safeNonNeg(payload.totalPagesInFile, 1)));
    const pageRangeMode = (['all', 'odd', 'even', 'first', 'last', 'custom'].includes(
      String(payload.pageRangeMode || 'all')
    )
      ? payload.pageRangeMode
      : 'all') as PrintJob['pageRangeMode'];
    const customRange = payload.customRange ? String(payload.customRange).slice(0, 80) : undefined;
    const rawPaperSize = String(payload.paperSize || 'A4').slice(0, 30);
    const paperSizeForQuote = rawPaperSize.includes('4×6') || rawPaperSize === '4x6' ? '4x6' : rawPaperSize;
    const colorMode = category === 'passport' ? 'color' : payload.colorMode === 'color' ? 'color' : 'bw';
    const printSide =
      category === 'passport' || category === 'photo'
        ? 'simplex'
        : payload.printSide === 'duplex'
        ? 'duplex'
        : 'simplex';
    const copies = Math.max(1, Math.min(99, Math.floor(safeNonNeg(payload.copies, 1))));
    const passportCount = payload.passportCount
      ? Math.max(1, Math.floor(safeNonNeg(payload.passportCount, 8)))
      : undefined;

    // Recompute authoritative price on the server so clients cannot tamper with amounts
    const serverQuote = calculatePrintQuote({
      shop,
      category,
      totalPagesInFile,
      pageRangeMode,
      customRange,
      paperSize: paperSizeForQuote,
      colorMode,
      printSide,
      copies,
      passportCount,
    });

    store.tokenCounter += 1;
    const token = `SP-${store.tokenCounter}`;
    const nowIso = new Date().toISOString();

    const paymentMethod = String(payload.paymentMethod || 'UPI').slice(0, 40);
    const isCashOnPrint = paymentMethod === 'Cash on Print';
    if (isCashOnPrint && shop.safeguards.allowCashOnPrint === false) {
      res.status(403).json({ error: 'Cash on Print is currently disabled by this shop.' });
      return;
    }

    const initialStatus: PrintJob['status'] = isCashOnPrint
      ? 'pending_payment'
      : !isRealAgentActive(shop) &&
        !shop.deviceBinding.browserAutoPrint &&
        shop.safeguards.autoPrintPaidJobs &&
        shop.printerStatus === 'online'
      ? 'printing'
      : 'queued';

    const newJob: PrintJob = {
      id: `job-${store.tokenCounter}-${Date.now()}`,
      token,
      shopId: shop.id,
      customerName: String(payload.customerName || 'Walk-in Customer').slice(0, 80),
      customerPhone: payload.customerPhone ? String(payload.customerPhone).slice(0, 20) : undefined,
      fileName: String(payload.fileName).slice(0, 160),
      fileType: String(payload.fileType || 'application/pdf').slice(0, 80),
      fileSizeBytes: safeNonNeg(payload.fileSizeBytes),
      category,
      totalPagesInFile,
      effectivePages: serverQuote.effectivePages,
      pageRangeMode,
      customRange,
      paperSize: rawPaperSize,
      orientation: payload.orientation === 'landscape' ? 'landscape' : 'portrait',
      colorMode,
      printSide,
      bindingEdge: payload.bindingEdge === 'short' ? 'short' : 'long',
      copies,
      passportCount,
      unitRate: serverQuote.unitRate,
      bulkDiscountSaved: serverQuote.bulkDiscountSaved,
      totalAmount: serverQuote.totalAmount,
      assignedPrinter: serverQuote.assignedPrinter,
      status: initialStatus,
      progressPages: 0,
      paymentMethod,
      paymentRef: isCashOnPrint
        ? 'CASH-DUE'
        : String(payload.paymentRef || `UPI${Date.now()}`).slice(0, 40),
      previewDataUrl: sanitizeSafePreview(payload.previewDataUrl),
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    jobs.unshift(newJob);
    if (jobs.length > 60) jobs.length = 60;
    saveStore(store);

    broadcastAdminEvent(shop.id, 'job_created', newJob);
    broadcastPublicEvent(shop.id, 'job_updated', sanitizeJobPublic(newJob));
    res.status(201).json({ job: sanitizeJobPublic(newJob) });
  });

  // ==========================================================
  // PROTECTED SHOPKEEPER DASHBOARD ROUTES (Bearer Auth + Owner)
  // ==========================================================
  app.get('/api/shop/:shopId/events', requireShopOwner, (req: AuthedRequest, res: Response) => {
    const { shop } = ensureShop(req.params.shopId);
    const shopId = shop.id;

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    if (!adminSseClients.has(shopId)) {
      adminSseClients.set(shopId, new Set());
    }
    const clients = adminSseClients.get(shopId)!;
    clients.add(res);

    res.write(`event: connected\ndata: ${JSON.stringify({ shopId, ts: Date.now() })}\n\n`);

    const keepAlive = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(keepAlive);
      }
    }, 20000);

    req.on('close', () => {
      clearInterval(keepAlive);
      clients.delete(res);
    });
  });

  app.get('/api/shop/:shopId', requireShopOwner, (req: AuthedRequest, res: Response) => {
    const { shop, jobs } = ensureShop(req.params.shopId);
    res.json({ shop, jobs });
  });

  app.put('/api/shop/:shopId', requireShopOwner, (req: AuthedRequest, res: Response) => {
    const { shop } = ensureShop(req.params.shopId);
    const incoming = req.body as Partial<ShopConfig>;

    const allowedStatuses = ['online', 'offline', 'paper_jam', 'out_of_paper'];
    const nextStatus =
      incoming.printerStatus && allowedStatuses.includes(incoming.printerStatus)
        ? incoming.printerStatus
        : shop.printerStatus;

    const isPlainObj = (v: unknown): v is Record<string, unknown> =>
      typeof v === 'object' && v !== null && !Array.isArray(v);

    const nextDeviceBinding = {
      ...shop.deviceBinding,
      ...(isPlainObj(incoming.deviceBinding) ? incoming.deviceBinding : {}),
    };
    if (!nextDeviceBinding.secretKey) {
      nextDeviceBinding.secretKey = shop.deviceBinding.secretKey;
    }

    const updated: ShopConfig = {
      ...shop,
      shopName: typeof incoming.shopName === 'string' ? incoming.shopName.slice(0, 80) : shop.shopName,
      ownerName: typeof incoming.ownerName === 'string' ? incoming.ownerName.slice(0, 80) : shop.ownerName,
      tagline: typeof incoming.tagline === 'string' ? incoming.tagline.slice(0, 140) : shop.tagline,
      upiId: typeof incoming.upiId === 'string' ? incoming.upiId.slice(0, 80) : shop.upiId,
      phone: typeof incoming.phone === 'string' ? incoming.phone.slice(0, 24) : shop.phone,
      printerStatus: nextStatus,
      serviceModes: {
        ...shop.serviceModes,
        ...(isPlainObj(incoming.serviceModes) ? incoming.serviceModes : {}),
      },
      pricing: {
        ...shop.pricing,
        ...(isPlainObj(incoming.pricing) ? incoming.pricing : {}),
      },
      kioskOptions: {
        ...shop.kioskOptions,
        ...(isPlainObj(incoming.kioskOptions) ? incoming.kioskOptions : {}),
      },
      routing: {
        ...shop.routing,
        ...(isPlainObj(incoming.routing) ? incoming.routing : {}),
      },
      safeguards: {
        ...shop.safeguards,
        ...(isPlainObj(incoming.safeguards) ? incoming.safeguards : {}),
      },
      deviceBinding: nextDeviceBinding,
      updatedAt: new Date().toISOString(),
    };

    store.shops[shop.id] = updated;
    if (req.authUser) {
      req.authUser.shopName = updated.shopName;
      req.authUser.ownerName = updated.ownerName;
    }
    saveStore(store);

    broadcastAdminEvent(shop.id, 'shop_updated', updated);
    broadcastPublicEvent(shop.id, 'shop_updated', sanitizePublicShop(updated));
    res.json({ shop: updated });
  });

  app.post('/api/shop/:shopId/heartbeat', requireShopOwner, (req: AuthedRequest, res: Response) => {
    const { shop } = ensureShop(req.params.shopId);
    const { pcName, pcId, status } = req.body as {
      pcName?: string;
      pcId?: string;
      status?: ShopConfig['printerStatus'];
    };

    shop.deviceBinding.lastHeartbeatAt = new Date().toISOString();
    if (pcName) shop.deviceBinding.linkedPcName = String(pcName).slice(0, 80);
    if (pcId) shop.deviceBinding.linkedPcId = String(pcId).slice(0, 40);
    if (!shop.deviceBinding.linkedAt) {
      shop.deviceBinding.linkedAt = new Date().toISOString();
    }
    if (status && ['online', 'offline', 'paper_jam', 'out_of_paper'].includes(status)) {
      shop.printerStatus = status;
    } else if (shop.printerStatus === 'offline') {
      shop.printerStatus = 'online';
    }
    shop.updatedAt = new Date().toISOString();
    saveStore(store);

    broadcastAdminEvent(shop.id, 'shop_updated', shop);
    broadcastPublicEvent(shop.id, 'shop_updated', sanitizePublicShop(shop));
    res.json({ ok: true, shop });
  });

  app.patch(
    '/api/shop/:shopId/jobs/:jobId',
    requireShopOwner,
    (req: AuthedRequest, res: Response) => {
      const { shop, jobs } = ensureShop(req.params.shopId);
      const job = jobs.find((j) => j.id === req.params.jobId);
      if (!job) {
        res.status(404).json({ error: 'Job not found' });
        return;
      }
      const patch = req.body as Partial<PrintJob>;
      const allowedStatuses = [
        'pending_payment',
        'queued',
        'printing',
        'completed',
        'error',
        'cancelled',
      ];
      if (patch.status && allowedStatuses.includes(patch.status)) {
        job.status = patch.status;
      }
      if (typeof patch.paymentRef === 'string' && patch.paymentRef.trim()) {
        job.paymentRef = patch.paymentRef.trim().slice(0, 40);
      }
      if (typeof patch.progressPages === 'number' && Number.isFinite(patch.progressPages)) {
        job.progressPages = Math.max(
          0,
          Math.min(job.effectivePages * job.copies, Math.floor(patch.progressPages))
        );
      }
      if (job.status === 'completed') {
        job.completedAt = new Date().toISOString();
        job.progressPages = job.effectivePages * job.copies;
        if (shop.safeguards.autoDeleteAfterPrint) {
          job.previewDataUrl = undefined;
          job.fileDeleted = true;
        }
      }
      if (job.status === 'cancelled' && shop.safeguards.autoDeleteAfterPrint) {
        job.previewDataUrl = undefined;
        job.fileDeleted = true;
      }
      job.updatedAt = new Date().toISOString();
      saveStore(store);

      broadcastAdminEvent(shop.id, 'job_updated', job);
      broadcastPublicEvent(shop.id, 'job_updated', sanitizeJobPublic(job));
      res.json({ job });
    }
  );

  app.delete(
    '/api/shop/:shopId/jobs/:jobId',
    requireShopOwner,
    (req: AuthedRequest, res: Response) => {
      const { shop, jobs } = ensureShop(req.params.shopId);
      const idx = jobs.findIndex((j) => j.id === req.params.jobId);
      if (idx === -1) {
        res.status(404).json({ error: 'Job not found' });
        return;
      }
      const [removed] = jobs.splice(idx, 1);
      saveStore(store);
      broadcastAdminEvent(shop.id, 'job_deleted', { id: removed.id });
      res.json({ deleted: removed.id });
    }
  );

  // Rotate Agent Secret Key securely using CSPRNG
  app.post(
    '/api/shop/:shopId/rotate-agent-key',
    requireShopOwner,
    (req: AuthedRequest, res: Response) => {
      const { shop } = ensureShop(req.params.shopId);
      shop.deviceBinding.secretKey = generateSecretAgentKey();
      shop.updatedAt = new Date().toISOString();
      saveStore(store);
      broadcastAdminEvent(shop.id, 'shop_updated', shop);
      res.json({ shop });
    }
  );

  // Generate a real PDF Connection Test Slip & enqueue it for the connected printer
  app.post(
    '/api/shop/:shopId/test-print',
    requireShopOwner,
    async (req: AuthedRequest, res: Response) => {
      try {
        const { shop, jobs } = ensureShop(req.params.shopId);
        store.tokenCounter += 1;
        const token = `TEST-${store.tokenCounter}`;
        const nowIso = new Date().toISOString();
        const pdfDataUrl = await generateTestSlipPdf(shop, token);
        const testJob: PrintJob = {
          id: `job-test-${store.tokenCounter}-${Date.now()}`,
          token,
          shopId: shop.id,
          customerName: 'Connection Test',
          fileName: `ScanAndPrints-${token}.pdf`,
          fileType: 'application/pdf',
          fileSizeBytes: Math.round((pdfDataUrl.length * 3) / 4),
          category: 'document',
          totalPagesInFile: 1,
          effectivePages: 1,
          pageRangeMode: 'all',
          paperSize: 'A4',
          orientation: 'portrait',
          colorMode: 'color',
          printSide: 'simplex',
          bindingEdge: 'long',
          copies: 1,
          unitRate: 0,
          bulkDiscountSaved: 0,
          totalAmount: 0,
          assignedPrinter: shop.routing.singleBwLaser || 'Default Printer',
          status: 'queued',
          progressPages: 0,
          paymentMethod: 'System Test',
          paymentRef: token,
          previewDataUrl: pdfDataUrl,
          createdAt: nowIso,
          updatedAt: nowIso,
          isTestPrint: true,
        };

        jobs.unshift(testJob);
        if (jobs.length > 60) jobs.length = 60;
        saveStore(store);

        broadcastAdminEvent(shop.id, 'job_created', testJob);
        res.status(201).json({ job: testJob });
      } catch (err) {
        console.error('Failed to generate test print PDF:', err);
        res.status(500).json({ error: 'Could not generate test print PDF.' });
      }
    }
  );

  // ==========================================================
  // PRINT AGENT BRIDGE ROUTES (X-Shop-Id + X-Agent-Key)
  // Connects a real Windows / macOS / Linux printer PC to web
  // ==========================================================
  app.post('/api/agent/heartbeat', requireAgentAuth, (req: AgentRequest, res: Response) => {
    const shop = req.agentShop!;
    const body = req.body as {
      pcName?: string;
      pcId?: string;
      platform?: string;
      version?: string;
      printers?: unknown;
      status?: ShopConfig['printerStatus'];
    };

    const nowIso = new Date().toISOString();
    shop.deviceBinding.lastHeartbeatAt = nowIso;
    shop.deviceBinding.agentLastSeenAt = nowIso;
    if (!shop.deviceBinding.linkedAt) shop.deviceBinding.linkedAt = nowIso;
    if (typeof body.pcName === 'string' && body.pcName.trim()) {
      shop.deviceBinding.linkedPcName = body.pcName.trim().slice(0, 80);
    }
    if (typeof body.pcId === 'string' && body.pcId.trim()) {
      shop.deviceBinding.linkedPcId = body.pcId.trim().slice(0, 40);
    }
    if (typeof body.platform === 'string' && body.platform.trim()) {
      shop.deviceBinding.agentPlatform = body.platform.trim().slice(0, 40);
    }
    if (typeof body.version === 'string' && body.version.trim()) {
      shop.deviceBinding.agentVersion = body.version.trim().slice(0, 20);
    }
    if (Array.isArray(body.printers)) {
      shop.deviceBinding.agentPrinters = body.printers
        .filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
        .map((p) => p.trim().slice(0, 120))
        .slice(0, 30);
    }
    if (body.status && ['online', 'offline', 'paper_jam', 'out_of_paper'].includes(body.status)) {
      shop.printerStatus = body.status;
    } else if (shop.printerStatus === 'offline') {
      shop.printerStatus = 'online';
    }
    shop.updatedAt = nowIso;
    saveStore(store);

    broadcastAdminEvent(shop.id, 'shop_updated', shop);
    broadcastPublicEvent(shop.id, 'shop_updated', sanitizePublicShop(shop));
    res.json({
      ok: true,
      shopId: shop.id,
      shopName: shop.shopName,
      printerStatus: shop.printerStatus,
      routing: shop.routing,
      autoPrintPaidJobs: shop.safeguards.autoPrintPaidJobs,
    });
  });

  app.get('/api/agent/jobs', requireAgentAuth, (req: AgentRequest, res: Response) => {
    const shop = req.agentShop!;
    const jobs = req.agentJobs!;

    // Update last seen timestamp whenever the agent polls
    const nowIso = new Date().toISOString();
    shop.deviceBinding.agentLastSeenAt = nowIso;
    shop.deviceBinding.lastHeartbeatAt = nowIso;

    const pendingJobs = jobs
      .filter((j) => j.status === 'queued' && !j.fileDeleted)
      .slice(0, 10)
      .map((j) => ({
        id: j.id,
        token: j.token,
        customerName: j.customerName,
        fileName: j.fileName,
        fileType: j.fileType,
        paperSize: j.paperSize,
        orientation: j.orientation,
        colorMode: j.colorMode,
        printSide: j.printSide,
        bindingEdge: j.bindingEdge,
        copies: j.copies,
        effectivePages: j.effectivePages,
        assignedPrinter: j.assignedPrinter,
        hasFile: Boolean(j.previewDataUrl),
        downloadUrl: `/api/agent/jobs/${encodeURIComponent(j.id)}/file`,
        isTestPrint: Boolean(j.isTestPrint),
      }));

    res.json({
      shopId: shop.id,
      printerStatus: shop.printerStatus,
      autoPrintPaidJobs: shop.safeguards.autoPrintPaidJobs,
      routing: shop.routing,
      pendingJobs,
    });
  });

  app.get(
    '/api/agent/jobs/:jobId/file',
    requireAgentAuth,
    (req: AgentRequest, res: Response) => {
      const jobs = req.agentJobs!;
      const job = jobs.find((j) => j.id === req.params.jobId);
      if (!job) {
        res.status(404).json({ error: 'Job not found' });
        return;
      }
      if (!job.previewDataUrl) {
        res.status(404).json({ error: 'No printable file attached to this job.' });
        return;
      }
      const decoded = decodeDataUrl(job.previewDataUrl);
      if (!decoded) {
        res.status(422).json({ error: 'Unsupported file format for automatic printing.' });
        return;
      }

      const safeName = sanitizeDownloadFilename(job.fileName, job.id);
      res.setHeader('Content-Type', decoded.mime);
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');
      res.send(decoded.buffer);
    }
  );

  app.patch('/api/agent/jobs/:jobId', requireAgentAuth, (req: AgentRequest, res: Response) => {
    const shop = req.agentShop!;
    const jobs = req.agentJobs!;
    const job = jobs.find((j) => j.id === req.params.jobId);
    if (!job) {
      res.status(404).json({ error: 'Job not found' });
      return;
    }

    const body = req.body as {
      status?: PrintJob['status'];
      progressPages?: number;
      errorMessage?: string;
    };
    const allowed = ['printing', 'completed', 'error'];
    if (body.status && allowed.includes(body.status)) {
      job.status = body.status;
    }
    if (body.status === 'printing') {
      job.agentClaimedAt = new Date().toISOString();
      job.lastError = undefined;
    }
    if (typeof body.progressPages === 'number' && Number.isFinite(body.progressPages)) {
      job.progressPages = Math.max(
        0,
        Math.min(job.effectivePages * job.copies, Math.floor(body.progressPages))
      );
    }
    if (body.status === 'error' && typeof body.errorMessage === 'string') {
      job.lastError = body.errorMessage.trim().slice(0, 220);
    }
    if (job.status === 'completed') {
      job.completedAt = new Date().toISOString();
      job.progressPages = job.effectivePages * job.copies;
      job.lastError = undefined;
      if (shop.safeguards.autoDeleteAfterPrint) {
        job.previewDataUrl = undefined;
        job.fileDeleted = true;
      }
    }
    job.updatedAt = new Date().toISOString();
    saveStore(store);

    broadcastAdminEvent(shop.id, 'job_updated', job);
    broadcastPublicEvent(shop.id, 'job_updated', sanitizeJobPublic(job));
    res.json({ ok: true, id: job.id, status: job.status });
  });

  // Return JSON 404 for unknown /api routes
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API route not found' });
  });

  // Vite dev middleware vs production static serve
  const distPath = path.resolve(__dirname, 'dist');
  const isProd =
    process.env.NODE_ENV === 'production' ||
    (process.env.npm_lifecycle_event === 'start' &&
      fs.existsSync(path.join(distPath, 'index.html')));

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Scan&Prints server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
