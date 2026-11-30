import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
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

interface DatabaseSchema {
  adminPasswordHash: string;
  settings: {
    accessMode: 'open' | 'restricted';
    welcomeMessage: string;
  };
  categories: CategoryRecord[];
  stickers: StickerRecord[];
  clients: ClientRecord[];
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

  return {
    adminPasswordHash: bcrypt.hashSync(DEFAULT_ADMIN_PASSWORD, 10),
    settings: {
      accessMode: 'open',
      welcomeMessage: 'Toque em qualquer figurinha para copiar em PNG transparente e colar direto nos seus Stories.',
    },
    categories,
    stickers,
    clients,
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
    return JSON.parse(raw) as DatabaseSchema;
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

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // Serve uploaded PNG stickers cleanly with PNG content-type & caching
  app.use(
    '/uploads',
    express.static(UPLOADS_DIR, {
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('.png')) {
          res.setHeader('Content-Type', 'image/png');
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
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

    if (!isAdmin) {
      const clientEmail = String(req.headers['x-client-email'] || '').trim().toLowerCase();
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
    res.json({
      categories: sortedCategories,
      stickers: db.stickers,
      settings: db.settings,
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
    const totalCopies = db.stickers.reduce((acc, s) => acc + (s.copyCount || 0), 0);
    res.json({
      categories: sortedCategories,
      stickers: db.stickers,
      clients: db.clients,
      settings: db.settings,
      stats: {
        totalStickers: db.stickers.length,
        totalCategories: db.categories.length,
        totalCopies,
        totalClients: db.clients.length,
        authorizedClients: db.clients.filter((c) => c.authorized).length,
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

  // Mount Vite dev middleware in development or static dist in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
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
  app.listen(port, '0.0.0.0', () => {
    console.log(`Colaê server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
