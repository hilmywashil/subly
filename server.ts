import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import cookieParser from 'cookie-parser';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import {
  advanceBillingDate,
  calculateTotalsByCurrency,
  calculateCategoryBreakdown,
  getUpcomingSubscriptions,
  calculateMonthlyPaymentSeries,
  normalizeMonthlyAmount,
  normalizeYearlyAmount,
  buildCsv,
  isValidIsoDate,
} from './src/utils/calculations.js';
import { DEFAULT_CATEGORIES } from './src/utils/constants.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const SESSION_COOKIE = 'subly_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const DATA_DIR = path.resolve(__dirname, '.data');
const DB_FILE = path.join(DATA_DIR, 'subly-db.json');

const ALLOWED_CURRENCIES = new Set(['IDR', 'USD', 'EUR', 'GBP', 'MYR']);
const ALLOWED_CYCLES = new Set(['weekly', 'monthly', 'quarterly', 'semi_annually', 'annually', 'custom']);
const ALLOWED_SUB_STATUSES = new Set(['active', 'paused', 'cancelled', 'expired']);
const ALLOWED_PAYMENT_STATUSES = new Set(['paid', 'pending', 'failed', 'refunded']);
const ALLOWED_DATE_FORMATS = new Set(['DD MMM YYYY', 'MM/DD/YYYY', 'DD/MM/YYYY', 'YYYY-MM-DD']);
const ALLOWED_THEMES = new Set(['light', 'dark', 'system']);
const ALLOWED_PERIODS = new Set(['monthly', 'yearly']);

interface UserRecord {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  created_at: string;
  updated_at: string;
}

interface CategoryRecord {
  id: number;
  user_id: number;
  name: string;
  icon: string;
  color: string;
  created_at: string;
  updated_at: string;
}

interface SubscriptionRecord {
  id: number;
  user_id: number;
  category_id: number | null;
  name: string;
  description: string;
  logo: string;
  amount: number;
  currency: string;
  billing_cycle: string;
  custom_interval: number | null;
  start_date: string;
  next_payment_date: string;
  payment_method: string;
  status: string;
  notes: string;
  created_at: string;
  updated_at: string;
}

interface PaymentRecord {
  id: number;
  user_id: number;
  subscription_id: number;
  amount: number;
  currency: string;
  payment_date: string;
  payment_method: string;
  status: string;
  notes: string;
  created_at: string;
  updated_at: string;
}

interface SettingsRecord {
  id: number;
  user_id: number;
  default_currency: string;
  date_format: string;
  theme: string;
  dashboard_period: string;
  created_at: string;
  updated_at: string;
}

interface ActivityRecord {
  id: number;
  user_id: number;
  type: 'created' | 'updated' | 'paid' | 'cancelled' | 'deleted' | 'category';
  title: string;
  description: string;
  created_at: string;
}

interface SessionRecord {
  token: string;
  user_id: number;
  csrf_token: string;
  created_at: number;
  expires_at: number;
}

interface DatabaseSchema {
  counters: {
    users: number;
    categories: number;
    subscriptions: number;
    payments: number;
    settings: number;
    activities: number;
  };
  users: UserRecord[];
  categories: CategoryRecord[];
  subscriptions: SubscriptionRecord[];
  payments: PaymentRecord[];
  settings: SettingsRecord[];
  activities: ActivityRecord[];
  sessions: SessionRecord[];
}

function createEmptyDb(): DatabaseSchema {
  return {
    counters: { users: 0, categories: 0, subscriptions: 0, payments: 0, settings: 0, activities: 0 },
    users: [],
    categories: [],
    subscriptions: [],
    payments: [],
    settings: [],
    activities: [],
    sessions: [],
  };
}

function loadDb(): DatabaseSchema {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) {
    const initial = createEmptyDb();
    saveDb(initial);
    return initial;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
    return {
      counters: {
        users: parsed.counters?.users ?? 0,
        categories: parsed.counters?.categories ?? 0,
        subscriptions: parsed.counters?.subscriptions ?? 0,
        payments: parsed.counters?.payments ?? 0,
        settings: parsed.counters?.settings ?? 0,
        activities: parsed.counters?.activities ?? 0,
      },
      users: Array.isArray(parsed.users) ? parsed.users : [],
      categories: Array.isArray(parsed.categories) ? parsed.categories : [],
      subscriptions: Array.isArray(parsed.subscriptions) ? parsed.subscriptions : [],
      payments: Array.isArray(parsed.payments) ? parsed.payments : [],
      settings: Array.isArray(parsed.settings) ? parsed.settings : [],
      activities: Array.isArray(parsed.activities) ? parsed.activities : [],
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
    };
  } catch {
    return createEmptyDb();
  }
}

let db: DatabaseSchema = loadDb();

function saveDb(target: DatabaseSchema = db): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(target, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpFile, DB_FILE);
}

function nextId(table: keyof DatabaseSchema['counters']): number {
  db.counters[table] += 1;
  return db.counters[table];
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function signSessionToken(rawToken: string): string {
  const mac = crypto.createHmac('sha256', SESSION_SECRET).update(rawToken).digest('hex');
  return `${rawToken}.${mac}`;
}

function verifySignedToken(signed: string): string | null {
  const idx = signed.indexOf('.');
  if (idx <= 0) return null;
  const rawToken = signed.slice(0, idx);
  const providedMac = signed.slice(idx + 1);
  const expectedMac = crypto.createHmac('sha256', SESSION_SECRET).update(rawToken).digest('hex');
  const a = Buffer.from(providedMac, 'utf8');
  const b = Buffer.from(expectedMac, 'utf8');
  if (a.length !== b.length) return null;
  return crypto.timingSafeEqual(a, b) ? rawToken : null;
}

function setSessionCookie(res: Response, signedValue: string): void {
  res.cookie(SESSION_COOKIE, signedValue, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    maxAge: SESSION_TTL_MS,
    path: '/',
  });
}

function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    path: '/',
  });
}

function sanitizeUser(user: UserRecord) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    created_at: user.created_at,
    updated_at: user.updated_at,
  };
}

function sanitizeString(value: unknown, maxLen = 255): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function sanitizeLogo(value: unknown): string {
  const str = sanitizeString(value, 500);
  if (!str) return 'bi-grid';
  if (/^bi-[a-z0-9-]+$/.test(str)) return str;
  if (str.startsWith('https://') || str.startsWith('http://')) return str;
  return 'bi-grid';
}

function sanitizeColor(value: unknown): string {
  const str = sanitizeString(value, 20);
  return /^#[0-9a-fA-F]{6}$/.test(str) ? str : '#2563eb';
}

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function logActivity(userId: number, type: ActivityRecord['type'], title: string, description: string): void {
  db.activities.unshift({
    id: nextId('activities'),
    user_id: userId,
    type,
    title: title.slice(0, 120),
    description: description.slice(0, 240),
    created_at: new Date().toISOString(),
  });
  // Keep latest 100 entries per user
  let count = 0;
  db.activities = db.activities.filter((a) => {
    if (a.user_id !== userId) return true;
    count += 1;
    return count <= 100;
  });
}

function ensureUserDefaults(userId: number): SettingsRecord {
  const now = new Date().toISOString();
  const hasCategories = db.categories.some((c) => c.user_id === userId);
  if (!hasCategories) {
    for (const cat of DEFAULT_CATEGORIES) {
      db.categories.push({
        id: nextId('categories'),
        user_id: userId,
        name: cat.name,
        icon: cat.icon,
        color: cat.color,
        created_at: now,
        updated_at: now,
      });
    }
  }

  let settings = db.settings.find((s) => s.user_id === userId);
  if (!settings) {
    settings = {
      id: nextId('settings'),
      user_id: userId,
      default_currency: 'IDR',
      date_format: 'DD MMM YYYY',
      theme: 'light',
      dashboard_period: 'monthly',
      created_at: now,
      updated_at: now,
    };
    db.settings.push(settings);
  }
  return settings;
}

function sendJson(res: Response, status: number, success: boolean, message: string, data: unknown = null) {
  res.status(status).json({ success, message, data });
}

// Login rate limiter (in-memory per IP + email)
const authAttempts = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX = 15;

function checkRateLimit(key: string): boolean {
  const now = Date.now();
  const entry = authAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    authAttempts.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (entry.count >= RATE_LIMIT_MAX) return false;
  entry.count += 1;
  return true;
}

function resetRateLimit(key: string): void {
  authAttempts.delete(key);
}

function getActiveSession(req: Request): { session: SessionRecord; user: UserRecord } | null {
  const rawCookie = req.cookies?.[SESSION_COOKIE];
  if (typeof rawCookie !== 'string' || !rawCookie) return null;
  const rawToken = verifySignedToken(rawCookie);
  if (!rawToken) return null;

  const session = db.sessions.find((s) => s.token === rawToken);
  if (!session) return null;
  if (Date.now() > session.expires_at) {
    db.sessions = db.sessions.filter((s) => s.token !== rawToken);
    saveDb();
    return null;
  }

  const user = db.users.find((u) => u.id === session.user_id);
  if (!user) return null;
  return { session, user };
}

function createSession(res: Response, userId: number): SessionRecord {
  // Prune expired sessions opportunistically
  const now = Date.now();
  db.sessions = db.sessions.filter((s) => s.expires_at > now);

  const rawToken = crypto.randomBytes(32).toString('hex');
  const csrfToken = crypto.randomBytes(24).toString('hex');
  const session: SessionRecord = {
    token: rawToken,
    user_id: userId,
    csrf_token: csrfToken,
    created_at: now,
    expires_at: now + SESSION_TTL_MS,
  };
  db.sessions.push(session);
  saveDb();

  setSessionCookie(res, signSessionToken(rawToken));
  return session;
}

interface AuthedRequest extends Request {
  authUser?: UserRecord;
  authSession?: SessionRecord;
}

function verifySameOriginOrHeader(req: Request): boolean {
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string) || req.headers.host;
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost !== host.split(',')[0].trim()) {
        return false;
      }
    } catch {
      return false;
    }
  }
  return true;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const found = getActiveSession(req);
  if (!found) {
    sendJson(res, 401, false, 'Authentication required. Please sign in.');
    return;
  }
  req.authUser = found.user;
  req.authSession = found.session;

  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    if (!verifySameOriginOrHeader(req)) {
      sendJson(res, 403, false, 'Request origin not allowed.');
      return;
    }
    const csrfHeader = req.headers['x-csrf-token'];
    const validCsrf =
      typeof csrfHeader === 'string' &&
      csrfHeader.length === found.session.csrf_token.length &&
      crypto.timingSafeEqual(Buffer.from(csrfHeader), Buffer.from(found.session.csrf_token));

    if (!validCsrf) {
      sendJson(res, 403, false, 'Invalid CSRF token. Please refresh the page.');
      return;
    }
  }

  next();
}

function enrichSubscription(sub: SubscriptionRecord, userId: number) {
  const category = db.categories.find((c) => c.id === sub.category_id && c.user_id === userId) || null;
  return {
    ...sub,
    category_name: category ? category.name : 'Uncategorized',
    category_icon: category ? category.icon : 'bi-grid',
    category_color: category ? category.color : '#64748b',
    monthly_equivalent: Math.round(normalizeMonthlyAmount(sub.amount, sub.billing_cycle, sub.custom_interval) * 100) / 100,
    yearly_equivalent: Math.round(normalizeYearlyAmount(sub.amount, sub.billing_cycle, sub.custom_interval) * 100) / 100,
  };
}

function validateEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());

  // Basic security headers for API responses
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // -------------------------
  // AUTH ENDPOINTS
  // -------------------------
  app.post('/api/auth/register', (req, res) => {
    if (!verifySameOriginOrHeader(req)) {
      return sendJson(res, 403, false, 'Request origin not allowed.');
    }
    const clientIp = req.ip || 'local';
    if (!checkRateLimit(`reg:${clientIp}`)) {
      return sendJson(res, 429, false, 'Too many attempts. Please try again later.');
    }

    const name = sanitizeString(req.body?.name, 100);
    const email = sanitizeString(req.body?.email, 160).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (name.length < 2) return sendJson(res, 400, false, 'Please enter your name (at least 2 characters).');
    if (!validateEmail(email)) return sendJson(res, 400, false, 'Please enter a valid email address.');
    if (password.length < 8) return sendJson(res, 400, false, 'Password must be at least 8 characters long.');

    if (db.users.some((u) => u.email === email)) {
      return sendJson(res, 409, false, 'An account with this email already exists.');
    }

    const now = new Date().toISOString();
    const user: UserRecord = {
      id: nextId('users'),
      name,
      email,
      password_hash: hashPassword(password),
      created_at: now,
      updated_at: now,
    };
    db.users.push(user);
    const settings = ensureUserDefaults(user.id);
    logActivity(user.id, 'created', 'Account created', 'Welcome to Subly. Your default categories are ready.');
    const session = createSession(res, user.id);

    return sendJson(res, 201, true, 'Account created successfully', {
      user: sanitizeUser(user),
      settings,
      csrfToken: session.csrf_token,
    });
  });

  app.post('/api/auth/login', (req, res) => {
    if (!verifySameOriginOrHeader(req)) {
      return sendJson(res, 403, false, 'Request origin not allowed.');
    }
    const email = sanitizeString(req.body?.email, 160).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const clientIp = req.ip || 'local';
    const rateKey = `login:${clientIp}:${email}`;

    if (!checkRateLimit(rateKey)) {
      return sendJson(res, 429, false, 'Too many failed login attempts. Please wait a few minutes.');
    }

    if (!validateEmail(email) || !password) {
      return sendJson(res, 400, false, 'Please enter both email and password.');
    }

    const user = db.users.find((u) => u.email === email);
    if (!user || !verifyPassword(password, user.password_hash)) {
      return sendJson(res, 401, false, 'Invalid email or password.');
    }

    resetRateLimit(rateKey);
    // Invalidate any previous session token from cookie (session regeneration)
    const oldSigned = req.cookies?.[SESSION_COOKIE];
    if (typeof oldSigned === 'string') {
      const oldRaw = verifySignedToken(oldSigned);
      if (oldRaw) db.sessions = db.sessions.filter((s) => s.token !== oldRaw);
    }

    const settings = ensureUserDefaults(user.id);
    const session = createSession(res, user.id);

    return sendJson(res, 200, true, 'Signed in successfully', {
      user: sanitizeUser(user),
      settings,
      csrfToken: session.csrf_token,
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    if (!verifySameOriginOrHeader(req)) {
      return sendJson(res, 403, false, 'Request origin not allowed.');
    }
    const found = getActiveSession(req);
    if (found) {
      db.sessions = db.sessions.filter((s) => s.token !== found.session.token);
      saveDb();
    }
    clearSessionCookie(res);
    return sendJson(res, 200, true, 'Signed out successfully');
  });

  app.get('/api/auth/me', (req, res) => {
    const found = getActiveSession(req);
    if (!found) {
      return sendJson(res, 401, false, 'Not authenticated');
    }
    const settings = ensureUserDefaults(found.user.id);
    return sendJson(res, 200, true, 'Authenticated', {
      user: sanitizeUser(found.user),
      settings,
      csrfToken: found.session.csrf_token,
    });
  });

  // -------------------------
  // CATEGORIES ENDPOINTS
  // -------------------------
  app.get('/api/categories', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.authUser!.id;
    ensureUserDefaults(userId);
    const categories = db.categories
      .filter((c) => c.user_id === userId)
      .map((cat) => ({
        ...cat,
        subscription_count: db.subscriptions.filter((s) => s.user_id === userId && s.category_id === cat.id).length,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
    return sendJson(res, 200, true, 'Categories retrieved', categories);
  });

  app.post('/api/categories', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.authUser!.id;
    const name = sanitizeString(req.body?.name, 60);
    const icon = sanitizeLogo(req.body?.icon || 'bi-grid');
    const color = sanitizeColor(req.body?.color || '#2563eb');

    if (name.length < 2) return sendJson(res, 400, false, 'Category name must be at least 2 characters.');
    if (db.categories.some((c) => c.user_id === userId && c.name.toLowerCase() === name.toLowerCase())) {
      return sendJson(res, 409, false, 'A category with this name already exists.');
    }

    const now = new Date().toISOString();
    const category: CategoryRecord = {
      id: nextId('categories'),
      user_id: userId,
      name,
      icon,
      color,
      created_at: now,
      updated_at: now,
    };
    db.categories.push(category);
    logActivity(userId, 'category', 'Category added', `Created "${name}" category.`);
    saveDb();
    return sendJson(res, 201, true, 'Category created successfully', { ...category, subscription_count: 0 });
  });

  app.put('/api/categories/:id', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.authUser!.id;
    const id = Number(req.params.id);
    const category = db.categories.find((c) => c.id === id && c.user_id === userId);
    if (!category) return sendJson(res, 404, false, 'Category not found.');

    const name = sanitizeString(req.body?.name ?? category.name, 60);
    if (name.length < 2) return sendJson(res, 400, false, 'Category name must be at least 2 characters.');
    if (db.categories.some((c) => c.user_id === userId && c.id !== id && c.name.toLowerCase() === name.toLowerCase())) {
      return sendJson(res, 409, false, 'Another category with this name already exists.');
    }

    category.name = name;
    category.icon = sanitizeLogo(req.body?.icon ?? category.icon);
    category.color = sanitizeColor(req.body?.color ?? category.color);
    category.updated_at = new Date().toISOString();
    saveDb();
    return sendJson(res, 200, true, 'Category updated successfully', {
      ...category,
      subscription_count: db.subscriptions.filter((s) => s.user_id === userId && s.category_id === category.id).length,
    });
  });

  app.delete('/api/categories/:id', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.authUser!.id;
    const id = Number(req.params.id);
    const idx = db.categories.findIndex((c) => c.id === id && c.user_id === userId);
    if (idx === -1) return sendJson(res, 404, false, 'Category not found.');

    const removed = db.categories[idx];
    db.categories.splice(idx, 1);
    // Safely unlink subscriptions pointing to this category
    for (const sub of db.subscriptions) {
      if (sub.user_id === userId && sub.category_id === id) {
        sub.category_id = null;
      }
    }
    logActivity(userId, 'deleted', 'Category removed', `Deleted "${removed.name}" category.`);
    saveDb();
    return sendJson(res, 200, true, 'Category deleted successfully');
  });

  // -------------------------
  // SUBSCRIPTIONS ENDPOINTS
  // -------------------------
  app.get('/api/subscriptions', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.authUser!.id;
    const search = sanitizeString(req.query.search, 100).toLowerCase();
    const categoryId = req.query.category_id ? String(req.query.category_id) : '';
    const status = sanitizeString(req.query.status, 30);
    const currency = sanitizeString(req.query.currency, 10);
    const sort = sanitizeString(req.query.sort, 30) || 'next_payment_date';
    const order = sanitizeString(req.query.order, 10) === 'desc' ? -1 : 1;

    let items = db.subscriptions
      .filter((s) => s.user_id === userId)
      .map((s) => enrichSubscription(s, userId));

    if (search) {
      items = items.filter(
        (s) =>
          s.name.toLowerCase().includes(search) ||
          s.description.toLowerCase().includes(search) ||
          s.category_name.toLowerCase().includes(search)
      );
    }
    if (categoryId) {
      if (categoryId === 'uncategorized') {
        items = items.filter((s) => s.category_id === null);
      } else {
        items = items.filter((s) => String(s.category_id) === categoryId);
      }
    }
    if (status && ALLOWED_SUB_STATUSES.has(status)) {
      items = items.filter((s) => s.status === status);
    }
    if (currency && ALLOWED_CURRENCIES.has(currency)) {
      items = items.filter((s) => s.currency === currency);
    }

    items.sort((a, b) => {
      switch (sort) {
        case 'name':
          return a.name.localeCompare(b.name) * order;
        case 'amount':
          return (a.amount - b.amount) * order;
        case 'monthly':
          return (a.monthly_equivalent - b.monthly_equivalent) * order;
        case 'next_payment_date':
        default:
          return a.next_payment_date.localeCompare(b.next_payment_date) * order;
      }
    });

    return sendJson(res, 200, true, 'Subscriptions retrieved', items);
  });

  app.get('/api/subscriptions/:id', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.authUser!.id;
    const id = Number(req.params.id);
    const sub = db.subscriptions.find((s) => s.id === id && s.user_id === userId);
    if (!sub) return sendJson(res, 404, false, 'Subscription not found.');

    const payments = db.payments
      .filter((p) => p.user_id === userId && p.subscription_id === id)
      .sort((a, b) => b.payment_date.localeCompare(a.payment_date));

    return sendJson(res, 200, true, 'Subscription retrieved', {
      ...enrichSubscription(sub, userId),
      payments,
    });
  });

  app.post('/api/subscriptions', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.authUser!.id;
    const name = sanitizeString(req.body?.name, 100);
    const description = sanitizeString(req.body?.description, 255);
    const logo = sanitizeLogo(req.body?.logo);
    const amount = Number(req.body?.amount);
    const currency = sanitizeString(req.body?.currency || 'IDR', 10).toUpperCase();
    const billingCycle = sanitizeString(req.body?.billing_cycle || 'monthly', 30);
    const customInterval =
      billingCycle === 'custom' ? Math.max(1, Number.parseInt(req.body?.custom_interval, 10) || 30) : null;
    const startDate = sanitizeString(req.body?.start_date || getTodayIso(), 10);
    const nextPaymentDate = sanitizeString(
      req.body?.next_payment_date || advanceBillingDate(startDate, billingCycle, customInterval) || startDate,
      10
    );
    const paymentMethod = sanitizeString(req.body?.payment_method || 'Credit Card', 80);
    const status = sanitizeString(req.body?.status || 'active', 20);
    const notes = sanitizeString(req.body?.notes, 1000);
    const rawCatId = req.body?.category_id;
    let categoryId: number | null = null;

    if (rawCatId !== null && rawCatId !== undefined && rawCatId !== '') {
      const cat = db.categories.find((c) => c.id === Number(rawCatId) && c.user_id === userId);
      if (!cat) return sendJson(res, 400, false, 'Selected category is invalid.');
      categoryId = cat.id;
    }

    if (name.length < 1) return sendJson(res, 400, false, 'Service name is required.');
    if (!Number.isFinite(amount) || amount < 0) return sendJson(res, 400, false, 'Amount must be a valid non-negative number.');
    if (!ALLOWED_CURRENCIES.has(currency)) return sendJson(res, 400, false, 'Unsupported currency.');
    if (!ALLOWED_CYCLES.has(billingCycle)) return sendJson(res, 400, false, 'Invalid billing cycle.');
    if (!ALLOWED_SUB_STATUSES.has(status)) return sendJson(res, 400, false, 'Invalid subscription status.');
    if (!isValidIsoDate(startDate)) return sendJson(res, 400, false, 'Start date must be a valid YYYY-MM-DD date.');
    if (!isValidIsoDate(nextPaymentDate)) return sendJson(res, 400, false, 'Next payment date must be a valid YYYY-MM-DD date.');

    const now = new Date().toISOString();
    const sub: SubscriptionRecord = {
      id: nextId('subscriptions'),
      user_id: userId,
      category_id: categoryId,
      name,
      description,
      logo,
      amount: Math.round(amount * 100) / 100,
      currency,
      billing_cycle: billingCycle,
      custom_interval: customInterval,
      start_date: startDate,
      next_payment_date: nextPaymentDate,
      payment_method: paymentMethod,
      status,
      notes,
      created_at: now,
      updated_at: now,
    };
    db.subscriptions.push(sub);
    logActivity(userId, 'created', 'Subscription added', `Added ${name} (${currency} ${sub.amount.toLocaleString()}).`);
    saveDb();

    return sendJson(res, 201, true, 'Subscription created successfully', enrichSubscription(sub, userId));
  });

  app.put('/api/subscriptions/:id', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.authUser!.id;
    const id = Number(req.params.id);
    const sub = db.subscriptions.find((s) => s.id === id && s.user_id === userId);
    if (!sub) return sendJson(res, 404, false, 'Subscription not found.');

    const previousStatus = sub.status;
    const name = sanitizeString(req.body?.name ?? sub.name, 100);
    const amount = req.body?.amount !== undefined ? Number(req.body.amount) : sub.amount;
    const currency = sanitizeString(req.body?.currency ?? sub.currency, 10).toUpperCase();
    const billingCycle = sanitizeString(req.body?.billing_cycle ?? sub.billing_cycle, 30);
    const customInterval =
      billingCycle === 'custom'
        ? Math.max(1, Number.parseInt(req.body?.custom_interval ?? sub.custom_interval, 10) || 30)
        : null;
    const startDate = sanitizeString(req.body?.start_date ?? sub.start_date, 10);
    const nextPaymentDate = sanitizeString(req.body?.next_payment_date ?? sub.next_payment_date, 10);
    const status = sanitizeString(req.body?.status ?? sub.status, 20);

    let categoryId = sub.category_id;
    if (Object.prototype.hasOwnProperty.call(req.body || {}, 'category_id')) {
      const rawCatId = req.body.category_id;
      if (rawCatId === null || rawCatId === '') {
        categoryId = null;
      } else {
        const cat = db.categories.find((c) => c.id === Number(rawCatId) && c.user_id === userId);
        if (!cat) return sendJson(res, 400, false, 'Selected category is invalid.');
        categoryId = cat.id;
      }
    }

    if (name.length < 1) return sendJson(res, 400, false, 'Service name is required.');
    if (!Number.isFinite(amount) || amount < 0) return sendJson(res, 400, false, 'Amount must be a valid non-negative number.');
    if (!ALLOWED_CURRENCIES.has(currency)) return sendJson(res, 400, false, 'Unsupported currency.');
    if (!ALLOWED_CYCLES.has(billingCycle)) return sendJson(res, 400, false, 'Invalid billing cycle.');
    if (!ALLOWED_SUB_STATUSES.has(status)) return sendJson(res, 400, false, 'Invalid subscription status.');
    if (!isValidIsoDate(startDate) || !isValidIsoDate(nextPaymentDate)) {
      return sendJson(res, 400, false, 'Dates must be valid YYYY-MM-DD values.');
    }

    sub.name = name;
    sub.description = sanitizeString(req.body?.description ?? sub.description, 255);
    sub.logo = sanitizeLogo(req.body?.logo ?? sub.logo);
    sub.category_id = categoryId;
    sub.amount = Math.round(amount * 100) / 100;
    sub.currency = currency;
    sub.billing_cycle = billingCycle;
    sub.custom_interval = customInterval;
    sub.start_date = startDate;
    sub.next_payment_date = nextPaymentDate;
    sub.payment_method = sanitizeString(req.body?.payment_method ?? sub.payment_method, 80);
    sub.status = status;
    sub.notes = sanitizeString(req.body?.notes ?? sub.notes, 1000);
    sub.updated_at = new Date().toISOString();

    if (previousStatus !== 'cancelled' && status === 'cancelled') {
      logActivity(userId, 'cancelled', 'Subscription cancelled', `Cancelled ${sub.name}.`);
    } else {
      logActivity(userId, 'updated', 'Subscription updated', `Updated details for ${sub.name}.`);
    }
    saveDb();

    return sendJson(res, 200, true, 'Subscription updated successfully', enrichSubscription(sub, userId));
  });

  app.delete('/api/subscriptions/:id', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.authUser!.id;
    const id = Number(req.params.id);
    const idx = db.subscriptions.findIndex((s) => s.id === id && s.user_id === userId);
    if (idx === -1) return sendJson(res, 404, false, 'Subscription not found.');

    const removed = db.subscriptions[idx];
    db.subscriptions.splice(idx, 1);
    db.payments = db.payments.filter((p) => !(p.user_id === userId && p.subscription_id === id));
    logActivity(userId, 'deleted', 'Subscription deleted', `Removed ${removed.name} and its payment logs.`);
    saveDb();
    return sendJson(res, 200, true, 'Subscription deleted successfully');
  });

  // -------------------------
  // PAYMENTS ENDPOINTS
  // -------------------------
  app.get('/api/payments', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.authUser!.id;
    const search = sanitizeString(req.query.search, 100).toLowerCase();
    const subscriptionId = req.query.subscription_id ? String(req.query.subscription_id) : '';
    const dateFrom = sanitizeString(req.query.date_from, 10);
    const dateTo = sanitizeString(req.query.date_to, 10);
    const status = sanitizeString(req.query.status, 20);
    const sort = sanitizeString(req.query.sort, 20) || 'payment_date';
    const order = sanitizeString(req.query.order, 10) === 'asc' ? 1 : -1;

    let items = db.payments
      .filter((p) => p.user_id === userId)
      .map((p) => {
        const sub = db.subscriptions.find((s) => s.id === p.subscription_id && s.user_id === userId);
        return {
          ...p,
          subscription_name: sub ? sub.name : 'Deleted service',
          subscription_logo: sub ? sub.logo : 'bi-receipt',
        };
      });

    if (search) {
      items = items.filter(
        (p) =>
          p.subscription_name.toLowerCase().includes(search) ||
          p.payment_method.toLowerCase().includes(search) ||
          p.notes.toLowerCase().includes(search)
      );
    }
    if (subscriptionId) {
      items = items.filter((p) => String(p.subscription_id) === subscriptionId);
    }
    if (dateFrom && isValidIsoDate(dateFrom)) {
      items = items.filter((p) => p.payment_date >= dateFrom);
    }
    if (dateTo && isValidIsoDate(dateTo)) {
      items = items.filter((p) => p.payment_date <= dateTo);
    }
    if (status && ALLOWED_PAYMENT_STATUSES.has(status)) {
      items = items.filter((p) => p.status === status);
    }

    items.sort((a, b) => {
      if (sort === 'amount') return (a.amount - b.amount) * order;
      if (sort === 'subscription') return a.subscription_name.localeCompare(b.subscription_name) * order;
      return a.payment_date.localeCompare(b.payment_date) * order;
    });

    return sendJson(res, 200, true, 'Payments retrieved', items);
  });

  app.post('/api/payments', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.authUser!.id;
    const subscriptionId = Number(req.body?.subscription_id);
    const sub = db.subscriptions.find((s) => s.id === subscriptionId && s.user_id === userId);
    if (!sub) return sendJson(res, 404, false, 'Referenced subscription not found.');

    const amount = req.body?.amount !== undefined ? Number(req.body.amount) : sub.amount;
    const currency = sanitizeString(req.body?.currency || sub.currency, 10).toUpperCase();
    const paymentDate = sanitizeString(req.body?.payment_date || getTodayIso(), 10);
    const paymentMethod = sanitizeString(req.body?.payment_method || sub.payment_method, 80);
    const status = sanitizeString(req.body?.status || 'paid', 20);
    const notes = sanitizeString(req.body?.notes, 500);
    const advanceNextDate = req.body?.advance_next_date !== false;

    if (!Number.isFinite(amount) || amount < 0) return sendJson(res, 400, false, 'Amount must be a valid non-negative number.');
    if (!ALLOWED_CURRENCIES.has(currency)) return sendJson(res, 400, false, 'Unsupported currency.');
    if (!isValidIsoDate(paymentDate)) return sendJson(res, 400, false, 'Payment date must be a valid YYYY-MM-DD value.');
    if (!ALLOWED_PAYMENT_STATUSES.has(status)) return sendJson(res, 400, false, 'Invalid payment status.');

    const now = new Date().toISOString();
    const payment: PaymentRecord = {
      id: nextId('payments'),
      user_id: userId,
      subscription_id: sub.id,
      amount: Math.round(amount * 100) / 100,
      currency,
      payment_date: paymentDate,
      payment_method: paymentMethod,
      status,
      notes,
      created_at: now,
      updated_at: now,
    };
    db.payments.push(payment);

    if (advanceNextDate && status === 'paid') {
      const nextDate = advanceBillingDate(sub.next_payment_date || paymentDate, sub.billing_cycle, sub.custom_interval);
      if (nextDate) {
        sub.next_payment_date = nextDate;
        sub.updated_at = now;
      }
    }

    logActivity(
      userId,
      'paid',
      'Payment recorded',
      `Recorded ${currency} ${payment.amount.toLocaleString()} for ${sub.name}.`
    );
    saveDb();

    return sendJson(res, 201, true, 'Payment recorded successfully', {
      payment: { ...payment, subscription_name: sub.name, subscription_logo: sub.logo },
      subscription: enrichSubscription(sub, userId),
    });
  });

  app.put('/api/payments/:id', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.authUser!.id;
    const id = Number(req.params.id);
    const payment = db.payments.find((p) => p.id === id && p.user_id === userId);
    if (!payment) return sendJson(res, 404, false, 'Payment record not found.');

    const amount = req.body?.amount !== undefined ? Number(req.body.amount) : payment.amount;
    const currency = sanitizeString(req.body?.currency ?? payment.currency, 10).toUpperCase();
    const paymentDate = sanitizeString(req.body?.payment_date ?? payment.payment_date, 10);
    const status = sanitizeString(req.body?.status ?? payment.status, 20);

    if (!Number.isFinite(amount) || amount < 0) return sendJson(res, 400, false, 'Invalid amount.');
    if (!ALLOWED_CURRENCIES.has(currency)) return sendJson(res, 400, false, 'Unsupported currency.');
    if (!isValidIsoDate(paymentDate)) return sendJson(res, 400, false, 'Invalid payment date.');
    if (!ALLOWED_PAYMENT_STATUSES.has(status)) return sendJson(res, 400, false, 'Invalid payment status.');

    payment.amount = Math.round(amount * 100) / 100;
    payment.currency = currency;
    payment.payment_date = paymentDate;
    payment.payment_method = sanitizeString(req.body?.payment_method ?? payment.payment_method, 80);
    payment.status = status;
    payment.notes = sanitizeString(req.body?.notes ?? payment.notes, 500);
    payment.updated_at = new Date().toISOString();
    saveDb();

    const sub = db.subscriptions.find((s) => s.id === payment.subscription_id && s.user_id === userId);
    return sendJson(res, 200, true, 'Payment updated successfully', {
      ...payment,
      subscription_name: sub ? sub.name : 'Deleted service',
      subscription_logo: sub ? sub.logo : 'bi-receipt',
    });
  });

  app.delete('/api/payments/:id', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.authUser!.id;
    const id = Number(req.params.id);
    const idx = db.payments.findIndex((p) => p.id === id && p.user_id === userId);
    if (idx === -1) return sendJson(res, 404, false, 'Payment record not found.');
    db.payments.splice(idx, 1);
    saveDb();
    return sendJson(res, 200, true, 'Payment record deleted');
  });

  // -------------------------
  // ANALYTICS ENDPOINTS
  // -------------------------
  app.get('/api/analytics/overview', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.authUser!.id;
    const settings = ensureUserDefaults(userId);
    const subs = db.subscriptions.filter((s) => s.user_id === userId);
    const cats = db.categories.filter((c) => c.user_id === userId);
    const payments = db.payments.filter((p) => p.user_id === userId);

    const totalsByCurrency = calculateTotalsByCurrency(subs);
    const availableCurrencies = Array.from(
      new Set([...Object.keys(totalsByCurrency), ...payments.map((p) => p.currency), settings.default_currency])
    );
    const requestedCurrency = sanitizeString(req.query.currency, 10).toUpperCase();
    const selectedCurrency =
      requestedCurrency && ALLOWED_CURRENCIES.has(requestedCurrency)
        ? requestedCurrency
        : totalsByCurrency[settings.default_currency]
          ? settings.default_currency
          : Object.keys(totalsByCurrency)[0] || settings.default_currency;

    const activeTotals = totalsByCurrency[selectedCurrency] || {
      currency: selectedCurrency,
      activeCount: 0,
      monthly: 0,
      yearly: 0,
    };

    const todayIso = getTodayIso();
    const upcoming = getUpcomingSubscriptions(subs, todayIso, 30, true).map((sub) => ({
      ...enrichSubscription(sub, userId),
      days_until_due: sub.days_until_due,
    }));

    const categoryBreakdown = calculateCategoryBreakdown(subs, cats, selectedCurrency);
    const spendingSeries = calculateMonthlyPaymentSeries(payments, selectedCurrency, todayIso.slice(0, 7), 6);
    const totalActiveCount = subs.filter((s) => s.status === 'active').length;
    const activities = db.activities.filter((a) => a.user_id === userId).slice(0, 10);

    return sendJson(res, 200, true, 'Dashboard overview retrieved', {
      selectedCurrency,
      availableCurrencies,
      totalsByCurrency,
      totalActiveCount,
      totalSubscriptionCount: subs.length,
      summary: {
        activeCount: activeTotals.activeCount,
        monthly: activeTotals.monthly,
        yearly: activeTotals.yearly,
        upcomingCount: upcoming.length,
      },
      upcoming: upcoming.slice(0, 6),
      categoryBreakdown,
      spendingSeries,
      activities,
    });
  });

  app.get('/api/analytics/spending', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.authUser!.id;
    const settings = ensureUserDefaults(userId);
    const subs = db.subscriptions.filter((s) => s.user_id === userId);
    const payments = db.payments.filter((p) => p.user_id === userId);
    const totalsByCurrency = calculateTotalsByCurrency(subs);
    const requestedCurrency = sanitizeString(req.query.currency, 10).toUpperCase();
    const selectedCurrency =
      requestedCurrency && ALLOWED_CURRENCIES.has(requestedCurrency)
        ? requestedCurrency
        : totalsByCurrency[settings.default_currency]
          ? settings.default_currency
          : Object.keys(totalsByCurrency)[0] || settings.default_currency;

    const todayIso = getTodayIso();
    const months = Math.min(12, Math.max(3, Number.parseInt(String(req.query.months || '6'), 10) || 6));
    const series = calculateMonthlyPaymentSeries(payments, selectedCurrency, todayIso.slice(0, 7), months);

    const byService = subs
      .filter((s) => s.status === 'active' && s.currency === selectedCurrency)
      .map((s) => enrichSubscription(s, userId))
      .sort((a, b) => b.monthly_equivalent - a.monthly_equivalent);

    const availableCurrencies = Array.from(
      new Set([...Object.keys(totalsByCurrency), ...payments.map((p) => p.currency), settings.default_currency])
    );

    return sendJson(res, 200, true, 'Spending analytics retrieved', {
      selectedCurrency,
      availableCurrencies,
      totalsByCurrency,
      series,
      byService,
      highestService: byService[0] || null,
    });
  });

  app.get('/api/analytics/categories', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.authUser!.id;
    const settings = ensureUserDefaults(userId);
    const subs = db.subscriptions.filter((s) => s.user_id === userId);
    const cats = db.categories.filter((c) => c.user_id === userId);
    const requestedCurrency = sanitizeString(req.query.currency, 10).toUpperCase();
    const currency = requestedCurrency && ALLOWED_CURRENCIES.has(requestedCurrency) ? requestedCurrency : settings.default_currency;

    return sendJson(res, 200, true, 'Category analytics retrieved', {
      currency,
      breakdown: calculateCategoryBreakdown(subs, cats, currency),
    });
  });

  // -------------------------
  // SETTINGS & DATA MANAGEMENT
  // -------------------------
  app.get('/api/settings', requireAuth, (req: AuthedRequest, res) => {
    const settings = ensureUserDefaults(req.authUser!.id);
    return sendJson(res, 200, true, 'Settings retrieved', {
      user: sanitizeUser(req.authUser!),
      settings,
    });
  });

  app.put('/api/settings', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const settings = ensureUserDefaults(user.id);
    const now = new Date().toISOString();

    if (req.body?.name !== undefined) {
      const name = sanitizeString(req.body.name, 100);
      if (name.length < 2) return sendJson(res, 400, false, 'Name must be at least 2 characters.');
      user.name = name;
      user.updated_at = now;
    }

    if (req.body?.email !== undefined) {
      const email = sanitizeString(req.body.email, 160).toLowerCase();
      if (!validateEmail(email)) return sendJson(res, 400, false, 'Please enter a valid email address.');
      if (db.users.some((u) => u.id !== user.id && u.email === email)) {
        return sendJson(res, 409, false, 'Email is already in use by another account.');
      }
      user.email = email;
      user.updated_at = now;
    }

    if (req.body?.default_currency !== undefined) {
      const currency = sanitizeString(req.body.default_currency, 10).toUpperCase();
      if (!ALLOWED_CURRENCIES.has(currency)) return sendJson(res, 400, false, 'Unsupported currency.');
      settings.default_currency = currency;
    }

    if (req.body?.date_format !== undefined) {
      const fmt = sanitizeString(req.body.date_format, 20);
      if (!ALLOWED_DATE_FORMATS.has(fmt)) return sendJson(res, 400, false, 'Unsupported date format.');
      settings.date_format = fmt;
    }

    if (req.body?.theme !== undefined) {
      const theme = sanitizeString(req.body.theme, 15);
      if (!ALLOWED_THEMES.has(theme)) return sendJson(res, 400, false, 'Unsupported theme preference.');
      settings.theme = theme;
    }

    if (req.body?.dashboard_period !== undefined) {
      const period = sanitizeString(req.body.dashboard_period, 15);
      if (!ALLOWED_PERIODS.has(period)) return sendJson(res, 400, false, 'Unsupported dashboard period.');
      settings.dashboard_period = period;
    }

    settings.updated_at = now;
    saveDb();
    return sendJson(res, 200, true, 'Settings updated successfully', {
      user: sanitizeUser(user),
      settings,
    });
  });

  app.put('/api/settings/password', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const currentPassword = typeof req.body?.current_password === 'string' ? req.body.current_password : '';
    const newPassword = typeof req.body?.new_password === 'string' ? req.body.new_password : '';

    if (!verifyPassword(currentPassword, user.password_hash)) {
      return sendJson(res, 400, false, 'Current password is incorrect.');
    }
    if (newPassword.length < 8) {
      return sendJson(res, 400, false, 'New password must be at least 8 characters long.');
    }

    user.password_hash = hashPassword(newPassword);
    user.updated_at = new Date().toISOString();
    saveDb();
    return sendJson(res, 200, true, 'Password updated successfully');
  });

  app.get('/api/settings/export', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.authUser!.id;
    const format = sanitizeString(req.query.format || 'json', 10).toLowerCase();
    const type = sanitizeString(req.query.type || 'all', 20).toLowerCase();

    const subs = db.subscriptions.filter((s) => s.user_id === userId).map((s) => enrichSubscription(s, userId));
    const payments = db.payments
      .filter((p) => p.user_id === userId)
      .map((p) => {
        const sub = db.subscriptions.find((s) => s.id === p.subscription_id && s.user_id === userId);
        return { ...p, subscription_name: sub ? sub.name : 'Deleted service' };
      });
    const categories = db.categories.filter((c) => c.user_id === userId);
    const settings = ensureUserDefaults(userId);

    if (format === 'csv') {
      if (type === 'payments') {
        const csv = buildCsv(
          ['Service', 'Payment Date', 'Amount', 'Currency', 'Method', 'Status', 'Notes'],
          payments.map((p) => [p.subscription_name, p.payment_date, p.amount, p.currency, p.payment_method, p.status, p.notes])
        );
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="subly-payments.csv"');
        return res.send(csv);
      }

      const csv = buildCsv(
        ['Name', 'Category', 'Amount', 'Currency', 'Billing Cycle', 'Start Date', 'Next Payment', 'Method', 'Status', 'Description', 'Notes'],
        subs.map((s) => [
          s.name,
          s.category_name,
          s.amount,
          s.currency,
          s.billing_cycle,
          s.start_date,
          s.next_payment_date,
          s.payment_method,
          s.status,
          s.description,
          s.notes,
        ])
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="subly-subscriptions.csv"');
      return res.send(csv);
    }

    return sendJson(res, 200, true, 'Data export ready', {
      exported_at: new Date().toISOString(),
      version: '1.0',
      categories,
      subscriptions: subs,
      payments,
      settings,
    });
  });

  app.post('/api/settings/import', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.authUser!.id;
    const payload = req.body;
    if (!payload || !Array.isArray(payload.subscriptions)) {
      return sendJson(res, 400, false, 'Invalid import file format. Expected a Subly JSON export.');
    }

    const now = new Date().toISOString();
    const categoryNameMap = new Map<string, number>();
    for (const existing of db.categories.filter((c) => c.user_id === userId)) {
      categoryNameMap.set(existing.name.toLowerCase(), existing.id);
    }

    let importedCategories = 0;
    if (Array.isArray(payload.categories)) {
      for (const rawCat of payload.categories.slice(0, 50)) {
        const name = sanitizeString(rawCat?.name, 60);
        if (name.length < 2) continue;
        if (!categoryNameMap.has(name.toLowerCase())) {
          const cat: CategoryRecord = {
            id: nextId('categories'),
            user_id: userId,
            name,
            icon: sanitizeLogo(rawCat?.icon || 'bi-grid'),
            color: sanitizeColor(rawCat?.color || '#2563eb'),
            created_at: now,
            updated_at: now,
          };
          db.categories.push(cat);
          categoryNameMap.set(name.toLowerCase(), cat.id);
          importedCategories += 1;
        }
      }
    }

    let importedSubscriptions = 0;
    for (const rawSub of payload.subscriptions.slice(0, 200)) {
      const name = sanitizeString(rawSub?.name, 100);
      const amount = Number(rawSub?.amount);
      const currency = sanitizeString(rawSub?.currency || 'IDR', 10).toUpperCase();
      const billingCycle = sanitizeString(rawSub?.billing_cycle || 'monthly', 30);
      const status = sanitizeString(rawSub?.status || 'active', 20);
      const startDate = sanitizeString(rawSub?.start_date || getTodayIso(), 10);
      const nextPaymentDate = sanitizeString(rawSub?.next_payment_date || startDate, 10);

      if (!name || !Number.isFinite(amount) || amount < 0) continue;
      if (!ALLOWED_CURRENCIES.has(currency) || !ALLOWED_CYCLES.has(billingCycle) || !ALLOWED_SUB_STATUSES.has(status)) continue;
      if (!isValidIsoDate(startDate) || !isValidIsoDate(nextPaymentDate)) continue;

      const catKey = sanitizeString(rawSub?.category_name, 60).toLowerCase();
      const categoryId = catKey && categoryNameMap.has(catKey) ? categoryNameMap.get(catKey)! : null;

      db.subscriptions.push({
        id: nextId('subscriptions'),
        user_id: userId,
        category_id: categoryId,
        name,
        description: sanitizeString(rawSub?.description, 255),
        logo: sanitizeLogo(rawSub?.logo),
        amount: Math.round(amount * 100) / 100,
        currency,
        billing_cycle: billingCycle,
        custom_interval: billingCycle === 'custom' ? Math.max(1, Number.parseInt(rawSub?.custom_interval, 10) || 30) : null,
        start_date: startDate,
        next_payment_date: nextPaymentDate,
        payment_method: sanitizeString(rawSub?.payment_method || 'Credit Card', 80),
        status,
        notes: sanitizeString(rawSub?.notes, 1000),
        created_at: now,
        updated_at: now,
      });
      importedSubscriptions += 1;
    }

    logActivity(userId, 'created', 'Data imported', `Imported ${importedSubscriptions} subscriptions and ${importedCategories} categories.`);
    saveDb();

    return sendJson(res, 200, true, `Imported ${importedSubscriptions} subscriptions and ${importedCategories} categories.`, {
      importedSubscriptions,
      importedCategories,
    });
  });

  app.delete('/api/settings/account', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const confirmPassword = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!verifyPassword(confirmPassword, user.password_hash)) {
      return sendJson(res, 400, false, 'Incorrect password. Account deletion cancelled.');
    }

    const userId = user.id;
    db.users = db.users.filter((u) => u.id !== userId);
    db.categories = db.categories.filter((c) => c.user_id !== userId);
    db.subscriptions = db.subscriptions.filter((s) => s.user_id !== userId);
    db.payments = db.payments.filter((p) => p.user_id !== userId);
    db.settings = db.settings.filter((s) => s.user_id !== userId);
    db.activities = db.activities.filter((a) => a.user_id !== userId);
    db.sessions = db.sessions.filter((s) => s.user_id !== userId);
    saveDb();
    clearSessionCookie(res);

    return sendJson(res, 200, true, 'Your account and all associated data have been permanently deleted.');
  });

  app.get('/api/activities', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.authUser!.id;
    const limit = Math.min(100, Math.max(1, Number.parseInt(String(req.query.limit || '20'), 10) || 20));
    const items = db.activities.filter((a) => a.user_id === userId).slice(0, limit);
    return sendJson(res, 200, true, 'Activities retrieved', items);
  });

  // Unknown API route
  app.all('/api/*', (_req, res) => {
    sendJson(res, 404, false, 'API endpoint not found');
  });

  // Vite dev middleware or static production files
  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Subly server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Subly server:', err);
  process.exit(1);
});
