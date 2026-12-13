import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import http from 'http';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, 'data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const DB_PATH = path.join(DATA_DIR, 'db.json');

fs.mkdirSync(UPLOADS_DIR, { recursive: true });

interface CategoryRecord {
  id: string;
  name: string;
  slug: string;
  description: string;
  order: number;
  createdAt: string;
  updatedAt: string;
}

interface StickerRecord {
  id: string;
  categoryId: string;
  title: string;
  kind: 'upload' | 'preset';
  imageUrl?: string;
  filename?: string;
  presetKey?: string;
  fileSize?: number;
  copyCount: number;
  recommendedBackdrop?: 'dark' | 'light';
  createdAt: string;
}

interface ClientRecord {
  id: string;
  email: string;
  authorized: boolean;
  accessCount: number;
  lastAccessAt: string | null;
  createdAt: string;
}

interface HomeBannerRecord {
  imageUrl: string | null;
  filename?: string | null;
  title: string;
  subtitle: string;
  ctaLabel: string;
}

interface ProductRecord {
  id: string;
  title: string;
  description: string;
  priceLabel: string;
  coverUrl: string | null;
  coverFilename?: string | null;
  salesUrl: string;
  accessType: 'link' | 'category';
  accessUrl: string;
  linkedCategoryId: string | null;
  webhookSecret: string;
  unlockedEmails: string[];
  active: boolean;
  order: number;
  createdAt: string;
  updatedAt: string;
}

interface WebhookLogRecord {
  id: string;
  productId: string;
  productTitle: string;
  email: string;
  action: 'grant' | 'revoke';
  sourceEvent: string;
  createdAt: string;
}

interface DatabaseSchema {
  adminPasswordHash: string;
  settings: {
    accessMode: 'open' | 'restricted';
    welcomeMessage: string;
  };
  homeBanner: HomeBannerRecord;
  categories: CategoryRecord[];
  stickers: StickerRecord[];
  clients: ClientRecord[];
  products: ProductRecord[];
  webhookLogs: WebhookLogRecord[];
}

const DEFAULT_ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'colae2026';

function slugify(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64) || 'categoria';
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

function createInitialDb(): DatabaseSchema {
  const now = new Date().toISOString();
  const categories: CategoryRecord[] = [
    {
      id: 'cat-bom-dia',
      name: 'Bom Dia & Rotina',
      slug: 'bom-dia-rotina',
      description: 'Saudações leves, café, checklist e clima de começo do dia.',
      order: 1,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'cat-engajamento',
      name: 'Engajamento & CTA',
      slug: 'engajamento-cta',
      description: 'Chamadas para ação, setas, respostas e interação nos Stories.',
      order: 2,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'cat-vendas',
      name: 'Vendas & Agenda',
      slug: 'vendas-agenda',
      description: 'Avisos de novidade, agenda aberta, promoções e vagas.',
      order: 3,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'cat-estetica',
      name: 'Estética & Mood',
      slug: 'estetica-mood',
      description: 'Tipografia minimalista, selos editoriais e detalhes limpos.',
      order: 4,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'cat-fds',
      name: 'Fim de Semana',
      slug: 'fim-de-semana',
      description: 'Clima de sexta, descanso, passeios e celebrações.',
      order: 5,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const stickers: StickerRecord[] = [
    // Bom Dia & Rotina
    { id: 'stk-01', categoryId: 'cat-bom-dia', title: 'Bom dia!', kind: 'preset', presetKey: 'bom-dia-script', copyCount: 42, recommendedBackdrop: 'dark', createdAt: now },
    { id: 'stk-02', categoryId: 'cat-bom-dia', title: 'Café primeiro', kind: 'preset', presetKey: 'cafe-primeiro', copyCount: 31, recommendedBackdrop: 'dark', createdAt: now },
    { id: 'stk-03', categoryId: 'cat-bom-dia', title: 'Rotina de hoje', kind: 'preset', presetKey: 'rotina-hoje', copyCount: 19, recommendedBackdrop: 'light', createdAt: now },
    { id: 'stk-04', categoryId: 'cat-bom-dia', title: 'Check-in feito', kind: 'preset', presetKey: 'checkin-feito', copyCount: 24, recommendedBackdrop: 'dark', createdAt: now },

    // Engajamento & CTA
    { id: 'stk-05', categoryId: 'cat-engajamento', title: 'Link aqui ↓', kind: 'preset', presetKey: 'link-aqui', copyCount: 68, recommendedBackdrop: 'dark', createdAt: now },
    { id: 'stk-06', categoryId: 'cat-engajamento', title: 'Me conta!', kind: 'preset', presetKey: 'me-conta', copyCount: 29, recommendedBackdrop: 'light', createdAt: now },
    { id: 'stk-07', categoryId: 'cat-engajamento', title: 'Vem ver', kind: 'preset', presetKey: 'vem-ver', copyCount: 35, recommendedBackdrop: 'dark', createdAt: now },
    { id: 'stk-08', categoryId: 'cat-engajamento', title: 'Salva esse post', kind: 'preset', presetKey: 'salva-esse', copyCount: 27, recommendedBackdrop: 'dark', createdAt: now },

    // Vendas & Agenda
    { id: 'stk-09', categoryId: 'cat-vendas', title: 'Novidade!', kind: 'preset', presetKey: 'novidade-badge', copyCount: 53, recommendedBackdrop: 'light', createdAt: now },
    { id: 'stk-10', categoryId: 'cat-vendas', title: 'Agenda aberta', kind: 'preset', presetKey: 'agenda-aberta', copyCount: 44, recommendedBackdrop: 'dark', createdAt: now },
    { id: 'stk-11', categoryId: 'cat-vendas', title: 'Últimas vagas', kind: 'preset', presetKey: 'ultimas-vagas', copyCount: 38, recommendedBackdrop: 'light', createdAt: now },
    { id: 'stk-12', categoryId: 'cat-vendas', title: 'Oferta do dia', kind: 'preset', presetKey: 'oferta-dia', copyCount: 22, recommendedBackdrop: 'dark', createdAt: now },

    // Estética & Mood
    { id: 'stk-13', categoryId: 'cat-estetica', title: 'Mood de hoje', kind: 'preset', presetKey: 'mood-hoje', copyCount: 33, recommendedBackdrop: 'dark', createdAt: now },
    { id: 'stk-14', categoryId: 'cat-estetica', title: 'Bastidores', kind: 'preset', presetKey: 'bastidores-fita', copyCount: 47, recommendedBackdrop: 'light', createdAt: now },
    { id: 'stk-15', categoryId: 'cat-estetica', title: 'Nota 10/10', kind: 'preset', presetKey: 'nota-dez', copyCount: 26, recommendedBackdrop: 'dark', createdAt: now },
    { id: 'stk-16', categoryId: 'cat-estetica', title: 'Gratidão', kind: 'preset', presetKey: 'gratidao-serif', copyCount: 41, recommendedBackdrop: 'dark', createdAt: now },

    // Fim de Semana
    { id: 'stk-17', categoryId: 'cat-fds', title: 'Sextou!', kind: 'preset', presetKey: 'sextou-coral', copyCount: 59, recommendedBackdrop: 'light', createdAt: now },
    { id: 'stk-18', categoryId: 'cat-fds', title: 'Modo off-line', kind: 'preset', presetKey: 'modo-offline', copyCount: 21, recommendedBackdrop: 'dark', createdAt: now },
    { id: 'stk-19', categoryId: 'cat-fds', title: 'Look do dia', kind: 'preset', presetKey: 'look-dia', copyCount: 34, recommendedBackdrop: 'dark', createdAt: now },
    { id: 'stk-20', categoryId: 'cat-fds', title: 'Amei demais', kind: 'preset', presetKey: 'amei-demais', copyCount: 28, recommendedBackdrop: 'light', createdAt: now },
  ];

  const clients: ClientRecord[] = [
    {
      id: 'cli-demo-1',
      email: 'cliente@colae.com.br',
      authorized: true,
      accessCount: 3,
      lastAccessAt: now,
      createdAt: now,
    },
  ];

function createDefaultHomeBanner(): HomeBannerRecord {
  return {
    imageUrl: null,
    filename: null,
    title: 'Figurinhas para Stories',
    subtitle: 'Copie figurinhas em PNG transparente em um clique e cole direto nos seus Stories.',
    ctaLabel: 'Abrir figurinhas',
  };
}

  return {
    adminPasswordHash: bcrypt.hashSync(DEFAULT_ADMIN_PASSWORD, 10),
    settings: {
      accessMode: 'open',
      welcomeMessage: 'Toque em qualquer figurinha para copiar em PNG transparente e colar direto nos seus Stories.',
    },
    homeBanner: createDefaultHomeBanner(),
    categories,
    stickers,
    clients,
    products: [],
    webhookLogs: [],
  };
}

function loadDb(): DatabaseSchema {
  if (!fs.existsSync(DB_PATH)) {
    const initial = createInitialDb();
    saveDb(initial);
    return initial;
  }
  try {
    const raw = fs.readFileSync(DB_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
    const hydrated: DatabaseSchema = {
      adminPasswordHash:
        typeof parsed.adminPasswordHash === 'string' && parsed.adminPasswordHash
          ? parsed.adminPasswordHash
          : bcrypt.hashSync(DEFAULT_ADMIN_PASSWORD, 10),
      settings: parsed.settings ?? {
        accessMode: 'open',
        welcomeMessage: 'Toque em qualquer figurinha para copiar em PNG transparente e colar direto nos seus Stories.',
      },
      homeBanner: parsed.homeBanner
        ? {
            imageUrl: parsed.homeBanner.imageUrl ?? null,
            filename: parsed.homeBanner.filename ?? null,
            title: parsed.homeBanner.title || 'Figurinhas para Stories',
            subtitle:
              parsed.homeBanner.subtitle ||
              'Copie figurinhas em PNG transparente em um clique e cole direto nos seus Stories.',
            ctaLabel: parsed.homeBanner.ctaLabel || 'Abrir figurinhas',
          }
        : {
            imageUrl: null,
            filename: null,
            title: 'Figurinhas para Stories',
            subtitle: 'Copie figurinhas em PNG transparente em um clique e cole direto nos seus Stories.',
            ctaLabel: 'Abrir figurinhas',
          },
      categories: Array.isArray(parsed.categories) ? parsed.categories : [],
      stickers: Array.isArray(parsed.stickers) ? parsed.stickers : [],
      clients: Array.isArray(parsed.clients) ? parsed.clients : [],
      products: Array.isArray(parsed.products) ? parsed.products : [],
      webhookLogs: Array.isArray(parsed.webhookLogs) ? parsed.webhookLogs : [],
    };
    return hydrated;
  } catch {
    const fallback = createInitialDb();
    saveDb(fallback);
    return fallback;
  }
}

function saveDb(data: DatabaseSchema): void {
  const tempPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tempPath, DB_PATH);
}

let db = loadDb();

// In-memory admin session tokens (token -> expiresAt)
const adminSessions = new Map<string, number>();
const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

function createAdminToken(): string {
  const token = crypto.randomBytes(32).toString('hex');
  adminSessions.set(token, Date.now() + SESSION_TTL_MS);
  return token;
}

function isValidAdminToken(token: string | undefined): boolean {
  if (!token) return false;
  const expiresAt = adminSessions.get(token);
  if (!expiresAt) return false;
  if (Date.now() > expiresAt) {
    adminSessions.delete(token);
    return false;
  }
  return true;
}

function getBearerToken(req: Request): string | undefined {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return undefined;
  return header.slice('Bearer '.length).trim();
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const token = getBearerToken(req);
  if (!isValidAdminToken(token)) {
    res.status(401).json({ error: 'Sessão administrativa expirada ou inválida.' });
    return;
  }
  next();
}

// Validate PNG magic header (89 50 4E 47 0D 0A 1A 0A)
function isPngBuffer(buf: Buffer): boolean {
  if (buf.length < 8) return false;
  return (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  );
}

// Validate image magic bytes for PNG, JPEG, or WebP (used for banners and product covers)
function detectImageFormat(buf: Buffer): { ext: string; mime: string } | null {
  if (isPngBuffer(buf)) return { ext: '.png', mime: 'image/png' };
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: '.jpg', mime: 'image/jpeg' };
  }
  if (
    buf.length >= 12 &&
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return { ext: '.webp', mime: 'image/webp' };
  }
  return null;
}

// Safely remove an uploaded file confined strictly inside UPLOADS_DIR
function removeUploadFile(filename?: string | null): void {
  if (!filename) return;
  const safeBase = path.basename(filename);
  const resolved = path.resolve(UPLOADS_DIR, safeBase);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep)) return;
  if (fs.existsSync(resolved)) {
    fs.unlinkSync(resolved);
  }
}

// Strict external URL validator (allows only http: and https:)
function sanitizeExternalUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 600) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function safeTokenCompare(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || a.length === 0) return false;
  return crypto.timingSafeEqual(a, b);
}

// Extract buyer email from common Brazilian checkout webhook payloads (Kiwify, Hotmart, Cakto, Kirvano, Eduzz, generic)
function extractWebhookEmail(body: Record<string, unknown>): string | null {
  const getNested = (obj: unknown, pathKeys: string[]): unknown => {
    let curr = obj;
    for (const key of pathKeys) {
      if (!curr || typeof curr !== 'object') return undefined;
      curr = (curr as Record<string, unknown>)[key];
    }
    return curr;
  };

  const candidatePaths: string[][] = [
    ['email'],
    ['customer_email'],
    ['buyer_email'],
    ['customer', 'email'],
    ['Customer', 'email'],
    ['buyer', 'email'],
    ['client', 'email'],
    ['data', 'buyer', 'email'],
    ['data', 'customer', 'email'],
    ['data', 'Customer', 'email'],
    ['data', 'email'],
    ['order', 'customer', 'email'],
    ['order', 'Customer', 'email'],
    ['sale', 'customer', 'email'],
    ['payload', 'email'],
  ];

  for (const keys of candidatePaths) {
    const val = getNested(body, keys);
    if (typeof val === 'string' && isValidEmail(val)) {
      return val.trim().toLowerCase();
    }
  }
  return null;
}

function resolveWebhookAction(body: Record<string, unknown>): {
  action: 'grant' | 'revoke' | 'ignore';
  sourceEvent: string;
} {
  const dataObj = body.data && typeof body.data === 'object' ? (body.data as Record<string, unknown>) : undefined;
  const rawParts = [
    body.action,
    body.event,
    body.webhook_event_type,
    body.order_status,
    body.status,
    dataObj?.status,
    dataObj?.purchase && typeof dataObj.purchase === 'object'
      ? (dataObj.purchase as Record<string, unknown>).status
      : undefined,
  ]
    .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    .map((v) => v.trim());

  const combined = rawParts.join(' ').toLowerCase();
  const sourceEvent = rawParts[0] || 'purchase_approved';

  if (!combined) {
    // Minimal payload like { "email": "cliente@exemplo.com" } defaults to granting access
    return { action: 'grant', sourceEvent: 'purchase_approved' };
  }

  const revokeKeywords = [
    'revoke',
    'refund',
    'refunded',
    'chargeback',
    'chargedback',
    'canceled',
    'cancelled',
    'cancelado',
    'reembolso',
    'reembolsado',
    'expired',
    'dispute',
    'subscription_canceled',
  ];
  if (revokeKeywords.some((kw) => combined.includes(kw))) {
    return { action: 'revoke', sourceEvent };
  }

  const grantKeywords = [
    'grant',
    'paid',
    'approved',
    'aprovado',
    'aprovada',
    'complete',
    'completed',
    'order_approved',
    'purchase_approved',
    'purchase_complete',
    'active',
    'authorized',
    'succeeded',
    'pix_paid',
  ];
  if (grantKeywords.some((kw) => combined.includes(kw))) {
    return { action: 'grant', sourceEvent };
  }

  return { action: 'ignore', sourceEvent };
}

function applyProductAccessChange(
  product: ProductRecord,
  email: string,
  action: 'grant' | 'revoke',
  sourceEvent: string,
): void {
  const normalized = email.trim().toLowerCase();
  const now = new Date().toISOString();

  if (action === 'grant') {
    if (!product.unlockedEmails.includes(normalized)) {
      product.unlockedEmails.unshift(normalized);
    }
    // Also ensure buyer email is registered & authorized to sign in
    const existingClient = db.clients.find((c) => c.email.toLowerCase() === normalized);
    if (existingClient) {
      existingClient.authorized = true;
    } else {
      db.clients.unshift({
        id: `cli-${crypto.randomUUID().slice(0, 8)}`,
        email: normalized,
        authorized: true,
        accessCount: 0,
        lastAccessAt: null,
        createdAt: now,
      });
    }
  } else {
    product.unlockedEmails = product.unlockedEmails.filter((e) => e !== normalized);
  }

  product.updatedAt = now;
  db.webhookLogs.unshift({
    id: `whl-${crypto.randomUUID().slice(0, 8)}`,
    productId: product.id,
    productTitle: product.title,
    email: normalized,
    action,
    sourceEvent: sourceEvent.slice(0, 80),
    createdAt: now,
  });
  if (db.webhookLogs.length > 30) {
    db.webhookLogs = db.webhookLogs.slice(0, 30);
  }
  saveDb(db);
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 8 * 1024 * 1024, // 8MB max per PNG
    files: 30,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (file.mimetype === 'image/png' || ext === '.png') {
      cb(null, true);
    } else {
      cb(new Error('Apenas arquivos PNG (.png) são permitidos.'));
    }
  },
});

const mediaUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 6 * 1024 * 1024, // 6MB max for banner / cover
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const allowedMimes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
    const allowedExts = ['.png', '.jpg', '.jpeg', '.webp'];
    if (allowedMimes.includes(file.mimetype) || allowedExts.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Envie uma imagem PNG, JPG ou WebP.'));
    }
  },
});

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // Serve uploaded PNG stickers, banners, and covers cleanly with proper MIME & nosniff
  app.use(
    '/uploads',
    express.static(UPLOADS_DIR, {
      setHeaders: (res, filePath) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        const lower = filePath.toLowerCase();
        if (lower.endsWith('.png')) {
          res.setHeader('Content-Type', 'image/png');
        } else if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) {
          res.setHeader('Content-Type', 'image/jpeg');
        } else if (lower.endsWith('.webp')) {
          res.setHeader('Content-Type', 'image/webp');
        }
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      },
    }),
  );

  // Public info for client login screen
  app.get('/api/public/settings', (_req, res) => {
    res.json({
      accessMode: db.settings.accessMode,
      welcomeMessage: db.settings.welcomeMessage,
      categoryCount: db.categories.length,
      stickerCount: db.stickers.length,
    });
  });

  // Client access by email only
  app.post('/api/client/access', (req, res) => {
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!isValidEmail(rawEmail)) {
      res.status(400).json({ error: 'Digite um endereço de e-mail válido.' });
      return;
    }

    const now = new Date().toISOString();
    let client = db.clients.find((c) => c.email.toLowerCase() === rawEmail);

    if (db.settings.accessMode === 'restricted') {
      if (!client || !client.authorized) {
        res.status(403).json({
          error: 'Este e-mail ainda não está liberado. Fale com o administrador para autorizar seu acesso.',
        });
        return;
      }
      client.accessCount += 1;
      client.lastAccessAt = now;
      saveDb(db);
    } else {
      if (client) {
        if (!client.authorized) {
          res.status(403).json({
            error: 'O acesso para este e-mail foi pausado pelo administrador.',
          });
          return;
        }
        client.accessCount += 1;
        client.lastAccessAt = now;
      } else {
        client = {
          id: `cli-${crypto.randomUUID().slice(0, 8)}`,
          email: rawEmail,
          authorized: true,
          accessCount: 1,
          lastAccessAt: now,
          createdAt: now,
        };
        db.clients.unshift(client);
      }
      saveDb(db);
    }

    res.json({
      ok: true,
      email: client.email,
      accessCount: client.accessCount,
    });
  });

  // Client catalog (validates client email header OR admin token)
  app.get('/api/catalog', (req, res) => {
    const adminToken = getBearerToken(req);
    const isAdmin = isValidAdminToken(adminToken);
    const clientEmail = String(req.headers['x-client-email'] || '').trim().toLowerCase();

    if (!isAdmin) {
      if (!isValidEmail(clientEmail)) {
        res.status(401).json({ error: 'Informe seu e-mail para acessar as figurinhas.' });
        return;
      }
      const existing = db.clients.find((c) => c.email.toLowerCase() === clientEmail);
      if (db.settings.accessMode === 'restricted' && (!existing || !existing.authorized)) {
        res.status(403).json({ error: 'E-mail sem autorização ativa.' });
        return;
      }
      if (existing && !existing.authorized) {
        res.status(403).json({ error: 'E-mail com acesso bloqueado.' });
        return;
      }
    }

    const sortedCategories = [...db.categories].sort((a, b) => a.order - b.order);
    const clientProducts = [...db.products]
      .filter((p) => p.active)
      .sort((a, b) => a.order - b.order)
      .map((p) => {
        const unlocked =
          Boolean(clientEmail && p.unlockedEmails.includes(clientEmail)) ||
          (isAdmin && !isValidEmail(clientEmail));
        return {
          id: p.id,
          title: p.title,
          description: p.description,
          priceLabel: p.priceLabel,
          coverUrl: p.coverUrl,
          salesUrl: p.salesUrl,
          accessType: p.accessType,
          accessUrl: unlocked ? p.accessUrl : undefined,
          linkedCategoryId: p.linkedCategoryId,
          unlocked,
          order: p.order,
        };
      });

    res.json({
      categories: sortedCategories,
      stickers: db.stickers,
      settings: db.settings,
      homeBanner: {
        imageUrl: db.homeBanner.imageUrl,
        title: db.homeBanner.title,
        subtitle: db.homeBanner.subtitle,
        ctaLabel: db.homeBanner.ctaLabel,
      },
      products: clientProducts,
    });
  });

  // Increment sticker copy counter
  app.post('/api/stickers/:id/copy', (req, res) => {
    const sticker = db.stickers.find((s) => s.id === req.params.id);
    if (!sticker) {
      res.status(404).json({ error: 'Figurinha não encontrada.' });
      return;
    }
    sticker.copyCount = (sticker.copyCount || 0) + 1;
    saveDb(db);
    res.json({ ok: true, copyCount: sticker.copyCount });
  });

  // Admin authentication
  app.post('/api/admin/login', (req, res) => {
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!password) {
      res.status(400).json({ error: 'Informe a senha de administrador.' });
      return;
    }
    const valid = bcrypt.compareSync(password, db.adminPasswordHash);
    if (!valid) {
      res.status(401).json({ error: 'Senha incorreta. Tente novamente.' });
      return;
    }
    const token = createAdminToken();
    res.json({ ok: true, token });
  });

  app.post('/api/admin/logout', (req, res) => {
    const token = getBearerToken(req);
    if (token) adminSessions.delete(token);
    res.json({ ok: true });
  });

  app.get('/api/admin/me', requireAdmin, (_req, res) => {
    res.json({ ok: true });
  });

  // Admin overview
  app.get('/api/admin/overview', requireAdmin, (_req, res) => {
    const sortedCategories = [...db.categories].sort((a, b) => a.order - b.order);
    const sortedProducts = [...db.products].sort((a, b) => a.order - b.order);
    const totalCopies = db.stickers.reduce((acc, s) => acc + (s.copyCount || 0), 0);
    res.json({
      categories: sortedCategories,
      stickers: db.stickers,
      clients: db.clients,
      settings: db.settings,
      homeBanner: {
        imageUrl: db.homeBanner.imageUrl,
        title: db.homeBanner.title,
        subtitle: db.homeBanner.subtitle,
        ctaLabel: db.homeBanner.ctaLabel,
      },
      products: sortedProducts.map(({ coverFilename: _unused, ...rest }) => rest),
      webhookLogs: db.webhookLogs,
      stats: {
        totalStickers: db.stickers.length,
        totalCategories: db.categories.length,
        totalCopies,
        totalClients: db.clients.length,
        authorizedClients: db.clients.filter((c) => c.authorized).length,
        totalProducts: db.products.length,
      },
    });
  });

  // Admin: Categories CRUD
  app.post('/api/admin/categories', requireAdmin, (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    if (name.length < 2 || name.length > 60) {
      res.status(400).json({ error: 'O nome da categoria deve ter entre 2 e 60 caracteres.' });
      return;
    }
    const now = new Date().toISOString();
    const maxOrder = db.categories.reduce((max, c) => Math.max(max, c.order), 0);
    const category: CategoryRecord = {
      id: `cat-${crypto.randomUUID().slice(0, 8)}`,
      name,
      slug: slugify(name),
      description: description.slice(0, 140) || 'Figurinhas prontas para copiar e colar nos Stories.',
      order: maxOrder + 1,
      createdAt: now,
      updatedAt: now,
    };
    db.categories.push(category);
    saveDb(db);
    res.status(201).json(category);
  });

  app.patch('/api/admin/categories/:id', requireAdmin, (req, res) => {
    const category = db.categories.find((c) => c.id === req.params.id);
    if (!category) {
      res.status(404).json({ error: 'Categoria não encontrada.' });
      return;
    }
    if (typeof req.body?.name === 'string') {
      const name = req.body.name.trim();
      if (name.length < 2 || name.length > 60) {
        res.status(400).json({ error: 'O nome da categoria deve ter entre 2 e 60 caracteres.' });
        return;
      }
      category.name = name;
      category.slug = slugify(name);
    }
    if (typeof req.body?.description === 'string') {
      category.description = req.body.description.trim().slice(0, 140);
    }
    if (typeof req.body?.order === 'number' && Number.isFinite(req.body.order)) {
      category.order = req.body.order;
    }
    category.updatedAt = new Date().toISOString();
    saveDb(db);
    res.json(category);
  });

  app.delete('/api/admin/categories/:id', requireAdmin, (req, res) => {
    const idx = db.categories.findIndex((c) => c.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Categoria não encontrada.' });
      return;
    }
    const [removed] = db.categories.splice(idx, 1);
    // Clean up stickers belonging to this category and their uploaded PNG files
    const toRemove = db.stickers.filter((s) => s.categoryId === removed.id);
    for (const s of toRemove) {
      if (s.filename) {
        const filePath = path.join(UPLOADS_DIR, path.basename(s.filename));
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      }
    }
    db.stickers = db.stickers.filter((s) => s.categoryId !== removed.id);
    saveDb(db);
    res.json({ ok: true, removedStickers: toRemove.length });
  });

  // Admin: Upload one or multiple PNG stickers
  app.post('/api/admin/stickers', requireAdmin, (req, res) => {
    upload.array('files', 30)(req, res, (err: unknown) => {
      if (err) {
        const message = err instanceof Error ? err.message : 'Erro ao processar envio dos arquivos PNG.';
        res.status(400).json({ error: message });
        return;
      }

      const files = (req.files as Express.Multer.File[]) || [];
      const categoryId = typeof req.body?.categoryId === 'string' ? req.body.categoryId.trim() : '';
      const recommendedBackdrop = req.body?.recommendedBackdrop === 'light' ? 'light' : 'dark';

      if (!categoryId || !db.categories.some((c) => c.id === categoryId)) {
        res.status(400).json({ error: 'Selecione uma categoria válida antes de enviar.' });
        return;
      }
      if (files.length === 0) {
        res.status(400).json({ error: 'Selecione pelo menos um arquivo PNG.' });
        return;
      }

      let customTitles: string[] = [];
      if (typeof req.body?.titles === 'string') {
        try {
          const parsed = JSON.parse(req.body.titles);
          if (Array.isArray(parsed)) customTitles = parsed.map((t) => String(t || '').trim());
        } catch {
          // ignore invalid titles payload
        }
      }

      const created: StickerRecord[] = [];
      const rejected: string[] = [];
      const now = new Date().toISOString();

      files.forEach((file, index) => {
        if (!isPngBuffer(file.buffer)) {
          rejected.push(file.originalname);
          return;
        }
        const id = `stk-${crypto.randomUUID().slice(0, 10)}`;
        const filename = `${id}.png`;
        const destPath = path.join(UPLOADS_DIR, filename);
        fs.writeFileSync(destPath, file.buffer);

        const baseName = path
          .basename(file.originalname, path.extname(file.originalname))
          .replace(/[-_]+/g, ' ')
          .trim();
        const title = (customTitles[index] || baseName || 'Figurinha PNG').slice(0, 60);

        const record: StickerRecord = {
          id,
          categoryId,
          title,
          kind: 'upload',
          imageUrl: `/uploads/${filename}`,
          filename,
          fileSize: file.size,
          copyCount: 0,
          recommendedBackdrop,
          createdAt: now,
        };
        db.stickers.unshift(record);
        created.push(record);
      });

      if (created.length === 0) {
        res.status(400).json({
          error: 'Nenhum arquivo PNG válido foi encontrado. Envie arquivos com formato PNG real.',
        });
        return;
      }

      const category = db.categories.find((c) => c.id === categoryId);
      if (category) category.updatedAt = now;

      saveDb(db);
      res.status(201).json({ created, rejected });
    });
  });

  app.patch('/api/admin/stickers/:id', requireAdmin, (req, res) => {
    const sticker = db.stickers.find((s) => s.id === req.params.id);
    if (!sticker) {
      res.status(404).json({ error: 'Figurinha não encontrada.' });
      return;
    }
    if (typeof req.body?.title === 'string') {
      const title = req.body.title.trim();
      if (title.length >= 1 && title.length <= 60) {
        sticker.title = title;
      }
    }
    if (typeof req.body?.categoryId === 'string' && db.categories.some((c) => c.id === req.body.categoryId)) {
      sticker.categoryId = req.body.categoryId;
    }
    if (req.body?.recommendedBackdrop === 'dark' || req.body?.recommendedBackdrop === 'light') {
      sticker.recommendedBackdrop = req.body.recommendedBackdrop;
    }
    saveDb(db);
    res.json(sticker);
  });

  app.delete('/api/admin/stickers/:id', requireAdmin, (req, res) => {
    const idx = db.stickers.findIndex((s) => s.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Figurinha não encontrada.' });
      return;
    }
    const [removed] = db.stickers.splice(idx, 1);
    if (removed.filename) {
      const filePath = path.join(UPLOADS_DIR, path.basename(removed.filename));
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    }
    saveDb(db);
    res.json({ ok: true });
  });

  // Admin: Clients email management
  app.post('/api/admin/clients', requireAdmin, (req, res) => {
    const rawList: string[] = [];
    if (typeof req.body?.email === 'string') {
      rawList.push(...req.body.email.split(/[\n,;]+/));
    } else if (Array.isArray(req.body?.emails)) {
      rawList.push(...req.body.emails.map(String));
    }

    const now = new Date().toISOString();
    const added: ClientRecord[] = [];
    const invalid: string[] = [];

    for (const item of rawList) {
      const email = item.trim().toLowerCase();
      if (!email) continue;
      if (!isValidEmail(email)) {
        invalid.push(email);
        continue;
      }
      const existing = db.clients.find((c) => c.email.toLowerCase() === email);
      if (existing) {
        existing.authorized = true;
      } else {
        const record: ClientRecord = {
          id: `cli-${crypto.randomUUID().slice(0, 8)}`,
          email,
          authorized: true,
          accessCount: 0,
          lastAccessAt: null,
          createdAt: now,
        };
        db.clients.unshift(record);
        added.push(record);
      }
    }

    if (added.length === 0 && invalid.length > 0) {
      res.status(400).json({ error: 'Nenhum e-mail válido informado.' });
      return;
    }

    saveDb(db);
    res.status(201).json({ added, invalid, clients: db.clients });
  });

  app.patch('/api/admin/clients/:id', requireAdmin, (req, res) => {
    const client = db.clients.find((c) => c.id === req.params.id);
    if (!client) {
      res.status(404).json({ error: 'Cliente não encontrado.' });
      return;
    }
    if (typeof req.body?.authorized === 'boolean') {
      client.authorized = req.body.authorized;
    }
    saveDb(db);
    res.json(client);
  });

  app.delete('/api/admin/clients/:id', requireAdmin, (req, res) => {
    const idx = db.clients.findIndex((c) => c.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Cliente não encontrado.' });
      return;
    }
    db.clients.splice(idx, 1);
    saveDb(db);
    res.json({ ok: true });
  });

  // Admin: Settings & password update
  app.patch('/api/admin/settings', requireAdmin, (req, res) => {
    if (req.body?.accessMode === 'open' || req.body?.accessMode === 'restricted') {
      db.settings.accessMode = req.body.accessMode;
    }
    if (typeof req.body?.welcomeMessage === 'string') {
      db.settings.welcomeMessage = req.body.welcomeMessage.trim().slice(0, 200);
    }
    if (typeof req.body?.newPassword === 'string' && req.body.newPassword.trim().length > 0) {
      const nextPass = req.body.newPassword.trim();
      if (nextPass.length < 6) {
        res.status(400).json({ error: 'A nova senha deve ter pelo menos 6 caracteres.' });
        return;
      }
      db.adminPasswordHash = bcrypt.hashSync(nextPass, 10);
    }
    saveDb(db);
    res.json({ ok: true, settings: db.settings });
  });

  // Admin: Home Banner (fixed first banner for Figurinhas)
  app.patch('/api/admin/home-banner', requireAdmin, (req, res) => {
    mediaUpload.single('image')(req, res, (err: unknown) => {
      if (err) {
        const message = err instanceof Error ? err.message : 'Erro ao processar imagem do banner.';
        res.status(400).json({ error: message });
        return;
      }

      if (typeof req.body?.title === 'string') {
        const title = req.body.title.trim().slice(0, 80);
        if (title) db.homeBanner.title = title;
      }
      if (typeof req.body?.subtitle === 'string') {
        db.homeBanner.subtitle = req.body.subtitle.trim().slice(0, 180);
      }
      if (typeof req.body?.ctaLabel === 'string') {
        const cta = req.body.ctaLabel.trim().slice(0, 40);
        if (cta) db.homeBanner.ctaLabel = cta;
      }

      if (req.body?.removeImage === 'true' || req.body?.removeImage === true) {
        removeUploadFile(db.homeBanner.filename);
        db.homeBanner.filename = null;
        db.homeBanner.imageUrl = null;
      }

      if (req.file) {
        const fmt = detectImageFormat(req.file.buffer);
        if (!fmt) {
          res.status(400).json({ error: 'Arquivo inválido. Envie uma imagem PNG, JPG ou WebP real.' });
          return;
        }
        removeUploadFile(db.homeBanner.filename);
        const filename = `banner-${crypto.randomUUID().slice(0, 10)}${fmt.ext}`;
        fs.writeFileSync(path.join(UPLOADS_DIR, filename), req.file.buffer);
        db.homeBanner.filename = filename;
        db.homeBanner.imageUrl = `/uploads/${filename}`;
      }

      saveDb(db);
      res.json({
        ok: true,
        homeBanner: {
          imageUrl: db.homeBanner.imageUrl,
          title: db.homeBanner.title,
          subtitle: db.homeBanner.subtitle,
          ctaLabel: db.homeBanner.ctaLabel,
        },
      });
    });
  });

  // Admin: Products CRUD + Webhook Management
  app.post('/api/admin/products', requireAdmin, (req, res) => {
    mediaUpload.single('cover')(req, res, (err: unknown) => {
      if (err) {
        const message = err instanceof Error ? err.message : 'Erro ao processar capa do produto.';
        res.status(400).json({ error: message });
        return;
      }

      const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
      const priceLabel = typeof req.body?.priceLabel === 'string' ? req.body.priceLabel.trim().slice(0, 30) : '';
      const salesUrl = sanitizeExternalUrl(req.body?.salesUrl);
      const accessType: 'link' | 'category' = req.body?.accessType === 'category' ? 'category' : 'link';
      const rawAccessUrl = typeof req.body?.accessUrl === 'string' ? req.body.accessUrl.trim() : '';
      const linkedCategoryId =
        typeof req.body?.linkedCategoryId === 'string' && req.body.linkedCategoryId.trim()
          ? req.body.linkedCategoryId.trim()
          : null;

      if (title.length < 2 || title.length > 80) {
        res.status(400).json({ error: 'O nome do produto deve ter entre 2 e 80 caracteres.' });
        return;
      }
      if (!salesUrl) {
        res.status(400).json({ error: 'Informe um link válido (https://...) para a página de vendas.' });
        return;
      }

      let accessUrl = '';
      if (accessType === 'link') {
        if (rawAccessUrl) {
          const validAccess = sanitizeExternalUrl(rawAccessUrl);
          if (!validAccess) {
            res.status(400).json({ error: 'O link de acesso liberado deve começar com http:// ou https://.' });
            return;
          }
          accessUrl = validAccess;
        }
      } else if (!linkedCategoryId || !db.categories.some((c) => c.id === linkedCategoryId)) {
        res.status(400).json({ error: 'Selecione uma categoria válida para liberar após a compra.' });
        return;
      }

      let coverUrl: string | null = null;
      let coverFilename: string | null = null;
      if (req.file) {
        const fmt = detectImageFormat(req.file.buffer);
        if (!fmt) {
          res.status(400).json({ error: 'Capa inválida. Envie uma imagem PNG, JPG ou WebP real.' });
          return;
        }
        coverFilename = `prod-${crypto.randomUUID().slice(0, 10)}${fmt.ext}`;
        fs.writeFileSync(path.join(UPLOADS_DIR, coverFilename), req.file.buffer);
        coverUrl = `/uploads/${coverFilename}`;
      }

      const now = new Date().toISOString();
      const maxOrder = db.products.reduce((max, p) => Math.max(max, p.order), 0);
      const record: ProductRecord = {
        id: `prod-${crypto.randomUUID().slice(0, 8)}`,
        title,
        description: description.slice(0, 180),
        priceLabel,
        coverUrl,
        coverFilename,
        salesUrl,
        accessType,
        accessUrl,
        linkedCategoryId: accessType === 'category' ? linkedCategoryId : null,
        webhookSecret: crypto.randomBytes(20).toString('hex'),
        unlockedEmails: [],
        active: true,
        order: maxOrder + 1,
        createdAt: now,
        updatedAt: now,
      };

      db.products.push(record);
      saveDb(db);
      const { coverFilename: _unused, ...publicRecord } = record;
      res.status(201).json(publicRecord);
    });
  });

  app.patch('/api/admin/products/:id', requireAdmin, (req, res) => {
    mediaUpload.single('cover')(req, res, (err: unknown) => {
      if (err) {
        const message = err instanceof Error ? err.message : 'Erro ao processar capa do produto.';
        res.status(400).json({ error: message });
        return;
      }

      const product = db.products.find((p) => p.id === req.params.id);
      if (!product) {
        res.status(404).json({ error: 'Produto não encontrado.' });
        return;
      }

      if (typeof req.body?.title === 'string') {
        const title = req.body.title.trim();
        if (title.length < 2 || title.length > 80) {
          res.status(400).json({ error: 'O nome do produto deve ter entre 2 e 80 caracteres.' });
          return;
        }
        product.title = title;
      }
      if (typeof req.body?.description === 'string') {
        product.description = req.body.description.trim().slice(0, 180);
      }
      if (typeof req.body?.priceLabel === 'string') {
        product.priceLabel = req.body.priceLabel.trim().slice(0, 30);
      }
      if (typeof req.body?.salesUrl === 'string') {
        const validSales = sanitizeExternalUrl(req.body.salesUrl);
        if (!validSales) {
          res.status(400).json({ error: 'Informe um link válido (https://...) para a página de vendas.' });
          return;
        }
        product.salesUrl = validSales;
      }
      if (req.body?.accessType === 'link' || req.body?.accessType === 'category') {
        product.accessType = req.body.accessType;
      }
      if (typeof req.body?.accessUrl === 'string') {
        const trimmed = req.body.accessUrl.trim();
        if (!trimmed) {
          product.accessUrl = '';
        } else {
          const validAccess = sanitizeExternalUrl(trimmed);
          if (!validAccess) {
            res.status(400).json({ error: 'O link de acesso liberado deve começar com http:// ou https://.' });
            return;
          }
          product.accessUrl = validAccess;
        }
      }
      if (typeof req.body?.linkedCategoryId === 'string') {
        const catId = req.body.linkedCategoryId.trim();
        product.linkedCategoryId = catId && db.categories.some((c) => c.id === catId) ? catId : null;
      }
      if (req.body?.active === 'true' || req.body?.active === true) {
        product.active = true;
      } else if (req.body?.active === 'false' || req.body?.active === false) {
        product.active = false;
      }
      if (req.body?.removeCover === 'true' || req.body?.removeCover === true) {
        removeUploadFile(product.coverFilename);
        product.coverFilename = null;
        product.coverUrl = null;
      }
      if (req.file) {
        const fmt = detectImageFormat(req.file.buffer);
        if (!fmt) {
          res.status(400).json({ error: 'Capa inválida. Envie uma imagem PNG, JPG ou WebP real.' });
          return;
        }
        removeUploadFile(product.coverFilename);
        const coverFilename = `prod-${crypto.randomUUID().slice(0, 10)}${fmt.ext}`;
        fs.writeFileSync(path.join(UPLOADS_DIR, coverFilename), req.file.buffer);
        product.coverFilename = coverFilename;
        product.coverUrl = `/uploads/${coverFilename}`;
      }

      product.updatedAt = new Date().toISOString();
      saveDb(db);
      const { coverFilename: _unused, ...publicRecord } = product;
      res.json(publicRecord);
    });
  });

  app.delete('/api/admin/products/:id', requireAdmin, (req, res) => {
    const idx = db.products.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Produto não encontrado.' });
      return;
    }
    const [removed] = db.products.splice(idx, 1);
    removeUploadFile(removed.coverFilename);
    saveDb(db);
    res.json({ ok: true });
  });

  app.post('/api/admin/products/:id/regenerate-secret', requireAdmin, (req, res) => {
    const product = db.products.find((p) => p.id === req.params.id);
    if (!product) {
      res.status(404).json({ error: 'Produto não encontrado.' });
      return;
    }
    product.webhookSecret = crypto.randomBytes(20).toString('hex');
    product.updatedAt = new Date().toISOString();
    saveDb(db);
    res.json({ ok: true, webhookSecret: product.webhookSecret });
  });

  app.post('/api/admin/products/:id/unlock', requireAdmin, (req, res) => {
    const product = db.products.find((p) => p.id === req.params.id);
    if (!product) {
      res.status(404).json({ error: 'Produto não encontrado.' });
      return;
    }
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const action: 'grant' | 'revoke' = req.body?.action === 'revoke' ? 'revoke' : 'grant';
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Digite um endereço de e-mail válido.' });
      return;
    }
    applyProductAccessChange(product, email, action, action === 'grant' ? 'manual_admin' : 'manual_revoke');
    res.json({ ok: true, unlockedEmails: product.unlockedEmails });
  });

  app.post('/api/admin/products/:id/test-webhook', requireAdmin, (req, res) => {
    const product = db.products.find((p) => p.id === req.params.id);
    if (!product) {
      res.status(404).json({ error: 'Produto não encontrado.' });
      return;
    }
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const action: 'grant' | 'revoke' = req.body?.action === 'revoke' ? 'revoke' : 'grant';
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Informe um e-mail válido para simular o webhook.' });
      return;
    }
    applyProductAccessChange(
      product,
      email,
      action,
      action === 'grant' ? 'teste_compra_aprovada' : 'teste_reembolso',
    );
    res.json({ ok: true, unlockedEmails: product.unlockedEmails });
  });

  // Public Webhook Receiver (authenticated per-product via webhookSecret)
  app.post('/api/webhooks/products/:productId', (req, res) => {
    const product = db.products.find((p) => p.id === req.params.productId);
    if (!product) {
      res.status(404).json({ error: 'Produto não encontrado.' });
      return;
    }

    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const queryToken = typeof req.query.token === 'string' ? req.query.token.trim() : '';
    const headerToken = String(
      req.headers['x-webhook-token'] ||
        req.headers['x-hotmart-hottok'] ||
        getBearerToken(req) ||
        '',
    ).trim();
    const bodyToken =
      typeof body.token === 'string'
        ? body.token.trim()
        : typeof body.hottok === 'string'
          ? body.hottok.trim()
          : '';
    const providedToken = queryToken || headerToken || bodyToken;

    if (!safeTokenCompare(providedToken, product.webhookSecret)) {
      res.status(401).json({ error: 'Token do webhook inválido ou ausente.' });
      return;
    }

    const email = extractWebhookEmail(body);
    if (!email) {
      res.status(400).json({ error: 'Não foi possível identificar um e-mail válido no payload do webhook.' });
      return;
    }

    const { action, sourceEvent } = resolveWebhookAction(body);
    if (action === 'ignore') {
      res.json({ ok: true, ignored: true, event: sourceEvent });
      return;
    }

    applyProductAccessChange(product, email, action, sourceEvent);
    res.json({
      ok: true,
      productId: product.id,
      email,
      action,
      event: sourceEvent,
    });
  });

  const httpServer = http.createServer(app);

  // Mount Vite dev middleware in development or static dist in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    process.env.DISABLE_HMR = 'true';
    const vite = await createViteServer({
      plugins: [
        {
          name: 'disable-hmr-client-ws',
          enforce: 'post',
          transform(code, id) {
            if (id.includes('vite/dist/client/client.mjs') || id.includes('@vite/client')) {
              return {
                code: code.replace(
                  'transport.connect(createHMRHandler(handleMessage));',
                  '/* HMR WebSocket disabled */',
                ),
                map: null,
              };
            }
            return null;
          },
        },
      ],
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Colaê server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
