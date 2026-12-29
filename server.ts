import {optimizeCover} from './cover.js';
import {publicArtList,publicArt,loginAllowed,signInClient,endClientSession,sessionEmail,publicSummary,customerCatalog,categoryIndex,stickerSubset,copyOne,mediaBytes,homeCover,smallPreview} from './store.js';
import {registerKiwi,simulateKiwi} from './kiwify.js';
import {parseSale,decide} from './cakto.js';
import {phraseClient,phrasePage,markPhrase,addPhrases,changePhrase,gifPage,gifBytes,addGif,deleteGif,clientAccess,promoUpload,addPng,packFiles,removePng,ownedProducts,logReceipt,receipts,integration,saveIntegration,recordSale} from './store.js';
import {renewAdmin,setupFactor,confirmFactor,reserveStickerIds,previewOnly,verifyAdmin,signOut,syncMedia,authenticate, persist, readStore, orderState} from './store.js';
import sharp from 'sharp';
import crypto from 'crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import http from 'http';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import {tmpdir} from 'node:os'

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = process.env.VERCEL ? path.join(tmpdir(),'colae') : path.resolve(__dirname, 'data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');

fs.mkdirSync(UPLOADS_DIR, { recursive: true });

interface CategoryRecord {
  id: string;
  coverInfo?: string | null;
  coverUrl?: string | null;
  coverFilename?: string | null;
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
  manualGrants?:Record<string,string>;
  id: string;
  email: string;
  authorized: boolean;
  accessCount: number;
  lastAccessAt: string | null;
  createdAt: string;
}

interface HomeBannerRecord {
  kiwiId?:string;
  coverInfo?:string;
  imageUrl: string | null;
  filename?: string | null;
  title: string;
  subtitle: string;
  ctaLabel: string;
}

interface ProductRecord {
  coverInfo?:string;
  id: string;
  title: string;
  description: string;
  priceLabel: string;
  coverUrl: string | null;
  coverFilename?: string | null;
  postCta?: string;
  videoFile?: string;
  salesUrl: string;
  accessType: 'link' | 'category';
  accessUrl: string;
  linkedCategoryId: string | null;
  kiwiId?: string;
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

export interface DatabaseSchema {

  settings: {
    accessMode: 'open' | 'restricted';
    guideVideo?: string;
    gridDarkness?: number;
    welcomeMessage: string;
  };
  homeBanner: HomeBannerRecord;
  categories: CategoryRecord[];
  stickers: StickerRecord[];
  clients: ClientRecord[];
  products: ProductRecord[];
  webhookLogs: WebhookLogRecord[];
}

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

let db: DatabaseSchema
let committed: DatabaseSchema
let queue = Promise.resolve()
let pendingOrder: Parameters<typeof persist>[2]
let dirty = false
let obsoleteFiles: string[] = []
function saveDb(_data:DatabaseSchema) { dirty=true }

// One writer per local server. A revision check protects against a second server.
function writes(req:Request,res:Response,next:NextFunction){
  res.setHeader('Cache-Control','private, no-store')
  if(req.path==='/admin/stickers/estimate' || req.path==='/admin/login' || req.path==='/admin/logout') return next()
  queue=queue.then(async ()=>{
    if(res.destroyed) return
    try {
      committed=db=await readStore()
    } catch {
      res.status(503).json({error:'Não foi possível consultar o Supabase. Tente de novo.'})
      return
    }
    if(req.method==='GET' || req.method==='HEAD') return next()
    return new Promise<void>(resolve=>{
    if(res.destroyed) return resolve()
    dirty=false
    pendingOrder=undefined
    obsoleteFiles=[]
    const send=res.json.bind(res)
    let responding=false
    res.once('close',()=>{
      if(!responding) {
        db=structuredClone(committed)
        resolve()
      }
    })
    res.json=(body)=>{
      responding=true
      const snapshot=db
      db=committed
      async function finish(){
        try{
          if(!previewOnly && (!process.env.VERCEL || res.locals.admin || (process.env.VERCEL_ENV==='production' && (req.originalUrl==='/api/client/access' || req.originalUrl.startsWith('/api/stickers/')))) && dirty && res.statusCode<400){
            if(req.file || req.files){
              const session=res.locals.admin
              if(!session) throw Error('Sessão expirada')
              await syncMedia(session.jwt,committed,snapshot,UPLOADS_DIR)
            }
            await persist(committed,snapshot,pendingOrder)
            committed=snapshot
            for(const file of obsoleteFiles) fs.rm(file,{force:true},()=>{})
          }
          send(body)
        }catch(error){
          console.error('Falha ao salvar', (error as any).code)
          try{ committed=await readStore() }catch{}
          const code=(error as any)?.code
          const reason=error instanceof Error?error.message:''
          const conflict=reason==='Concurrent update'||code==='40001'
          res.status(conflict||code==='23505'?409:503)
          const message=conflict?'Outro salvamento ou compra alterou os dados. Reabra o cadastro e tente novamente.':
            code==='23505'?'Um valor exclusivo já está em uso. Verifique o ID do produto e o cadastro existente.':
            code==='23503'?'Um registro relacionado não existe mais. Atualize a página.':
            code==='23514'?'O banco recusou um valor fora das regras do cadastro. Revise os campos.':
            code==='42501'?'O banco negou permissão para gravar os dados.':
            reason.startsWith('Storage')?'Falha ao armazenar ou verificar a imagem. Tente novamente com uma capa menor.':
            reason==='Sessão expirada'?'Sessão expirada. Entre novamente no painel.':
            'Falha ao confirmar a gravação no banco. Confira os dados antes de tentar novamente.'
          send({error:message})
        }finally{
          db=committed
          resolve()
        }
      }
      void finish()
      return res
    }
    db=structuredClone(committed)
    next()
    })
  })
}
const cookieOptions={secure:true,httpOnly:true,sameSite:'strict' as const,path:'/'};
function cookie(req:Request,name:string){
  return req.headers.cookie?.split(/;\s*/).find(x=>x.startsWith(name+'='))?.slice(name.length+1)??'';
}
function clientToken(req:Request){
  return cookie(req,'__Host-colae-client');
}
function getBearerToken(req: Request): string | undefined {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return undefined;
  const value=header.slice('Bearer '.length).trim();
  if(process.env.VERCEL)return value==='session'?cookie(req,'__Host-colae-admin'):undefined;
  return value;
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const token = getBearerToken(req);
  if (!res.locals.admin) {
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
    obsoleteFiles.push(resolved);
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
    return { action:'ignore',sourceEvent:'unknown' };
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
  if (rawParts.some(value=>grantKeywords.includes(value.toLowerCase())) && !/pending|unpaid|incomplete|not_paid|waiting|failed/.test(combined)) {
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
    if (!existingClient) {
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

  const account=db.clients.find(c=>c.email===normalized);
  if(account){
    if(sourceEvent==='manual_admin' && action==='grant')(account.manualGrants??={})[product.id]=now;
    if(action==='revoke' && account.manualGrants)delete account.manualGrants[product.id];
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
    fileSize: 8 * 1024 * 1024, // 8MB max per sticker
    files: 30,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (['image/png','image/webp','image/avif'].includes(file.mimetype) || ['.png','.webp','.avif'].includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Envie figurinhas em PNG, WebP ou AVIF.'));
    }
  },
});

function receiveHomeCover(field:'cover'|'image'){
  const upload=mediaUpload.single(field);
  return (req:Request,res:Response,done:(err?:unknown)=>void)=>{
    upload(req,res,async err=>{
      if(err?.code==='LIMIT_FILE_SIZE')return done(new Error('A capa excede 6 MB. Reduza a imagem antes de enviar.'));
      if(err||!req.file)return done(err);
      const file=req.file;
      if(!detectImageFormat(file.buffer))return done(new Error('Use PNG, JPG ou WebP.'));
      try{
        const {data,info}=await optimizeCover(file.buffer);
        res.locals.coverInfo=info.width+' × '+info.height+' px · WebP · '+(data.length/1000).toLocaleString('pt-BR',{maximumFractionDigits:1})+' KB · qualidade 80%';
        file.buffer=data;
        file.size=file.buffer.length;
        file.mimetype='image/webp';
      }catch{
        return done(new Error('Não foi possível converter a capa. Confira a imagem ou reduza suas dimensões.'));
      }
      done();
    });
  };
}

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

function conversionOptions(fields: Record<string, string>) {
  const quality = Number(fields.quality ?? 80);
  const height = Number(fields.height ?? 1080);
  const width = fields.width == null ? undefined : Number(fields.width);
  const validSide = (n: number) => Number.isInteger(n) && n >= 1 && n <= 8192;
  if (!Number.isInteger(quality) || quality < 1 || quality > 100 ||
      !validSide(height) || (width !== undefined && !validSide(width))) return null;
  return { quality, height, width };
}

async function convertSticker(buffer: Buffer, options: NonNullable<ReturnType<typeof conversionOptions>>) {
  const image = sharp(buffer);
  const meta = await image.metadata();
  const avif = meta.format === 'heif' && meta.compression === 'av1';
  if (!avif && meta.format !== 'webp' && meta.format !== 'png') throw Error('Formato inválido');
  const rotated = (meta.orientation ?? 1) >= 5;
  const ratio = rotated ? meta.height / meta.width : meta.width / meta.height;
  const outputWidth = options.width ?? Math.round(options.height * ratio);
  if (outputWidth > 16383 || outputWidth * options.height > 33554432) {
    throw Error('Reduza as dimensões da imagem.');
  }
  return image.rotate()
    .resize({height: options.height, width: Math.max(1, outputWidth), fit: 'fill'})
    .webp({quality: options.quality, alphaQuality: 100, smartSubsample: true})
    .toBuffer({resolveWithObject: true});
}

const idleWindow=60*60*1000
const renewName='__Host-colae-renew'
function adminSignature(jwt:string,payload:string){
  return crypto.createHmac('sha256',process.env.COLAE_PASSWORD!).update('colae-idle-v1:'+jwt+':'+payload).digest('hex')
}
function writeSession(res:Response,valid:{jwt:string;refresh:string},until=Date.now()+idleWindow){
  const payload=until+'.'+Buffer.from(valid.refresh).toString('base64url')
  const options={...cookieOptions,maxAge:Math.max(1,until-Date.now())}
  res.cookie('__Host-colae-admin',valid.jwt,options)
  res.cookie(renewName,payload+'.'+adminSignature(valid.jwt,payload),options)
}
function readSession(req:Request,jwt:string){
  const parts=cookie(req,renewName).split('.')
  if(!jwt||parts.length!==3||!/^\d{13}$/.test(parts[0])||Number(parts[0])<=Date.now())return null
  if(!safeTokenCompare(parts[2],adminSignature(jwt,parts[0]+'.'+parts[1])))return null
  return {jwt,refresh:Buffer.from(parts[1],'base64url').toString(),until:Number(parts[0])}
}
async function checkSession(req:Request,res:Response,token:string){
  if(!process.env.VERCEL)return await verifyAdmin(token)?{jwt:token}:null
  const session=readSession(req,token)
  if(!session)return null
  const activity=req.method==='POST'&&req.path==='/admin/activity'
  const exp=Number(JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString()).exp)*1000
  const rotate=exp<=Date.now()+(activity?300000:15000)
  const current=rotate&&session.refresh?await renewAdmin(session.refresh,token):
    await verifyAdmin(token)?session:null
  if(!current||Date.now()>=session.until)return null
  const until=activity?Date.now()+idleWindow:session.until
  if(rotate||activity)writeSession(res,current,until)
  return {jwt:current.jwt,until}
}

function mediaSignature(until:string,jwt:string){
  return crypto.createHmac('sha256',process.env.COLAE_PASSWORD!).update('colae-admin-media-v2:'+until+':'+jwt).digest('hex')
}
function allowMedia(res:Response){
  if(!process.env.VERCEL || previewOnly) return
  const until=String(Date.now()+900000)
  res.cookie('__Host-colae-media',until+'.'+mediaSignature(until,res.locals.admin.jwt),{maxAge:900000,httpOnly:true,secure:true,sameSite:'strict',path:'/'})
}
function mediaAllowed(req:Request){
  const match=req.headers.cookie?.match(/(?:^|; *)__Host-colae-media=([0-9]{13})[.]([a-f0-9]{64})(?:;|$)/)
  return !!match && !!readSession(req,cookie(req,'__Host-colae-admin')) && Number(match[1])>Date.now() && safeTokenCompare(match[2],mediaSignature(match[1],cookie(req,'__Host-colae-admin')))
}
async function gifPreview(input:Buffer){
  const options={animated:true,limitInputPixels:45000000}
  const meta=await sharp(input,options).metadata()
  if(meta.format!=='gif'||(meta.pages??1)>350)throw Error('invalid')
  for(const width of [240,144,88]){
    const bytes=await sharp(input,options).resize({width,height:width,fit:'inside',withoutEnlargement:true})
      .webp({quality:60,effort:2,loop:0,delay:meta.delay}).toBuffer()
    if(bytes.length<=524288)return bytes
  }
  throw Error('heavy')
}
export async function startServer() {
  if(!process.env.VERCEL||previewOnly)committed=db=await readStore();
  const app = express();
  const live = () => !previewOnly && process.env.VERCEL_ENV === 'production';
  registerKiwi(app,async()=>live()?integration('kiwify'):null,recordSale,async(status,outcome)=>{if(live())await logReceipt(status,outcome)});


  app.disable('x-powered-by');
  app.use(express.json({limit:'2mb'}));

  app.get('/preview/art-v2/list',async(_req,res)=>{
    if(!live())return res.sendStatus(404)
    try{
      const list=await publicArtList()
      res.set({'Cache-Control':'public, max-age=30','Vercel-CDN-Cache-Control':'public, s-maxage=60'}).json(list)
    }catch{res.set('Cache-Control','no-store').sendStatus(503)}
  })
  app.get('/preview/art-v2/:size/:file',async(req,res)=>{
    if(!live()||!['400','800'].includes(req.params.size))return res.sendStatus(404)
    try{
      const bytes=await publicArt(req.params.file,Number(req.params.size))
      if(!bytes)return res.set('Cache-Control','no-store').sendStatus(404)
      res.set({'Cache-Control':'public, max-age=31536000, immutable',
        'Vercel-CDN-Cache-Control':'public, s-maxage=31536000',
        'X-Content-Type-Options':'nosniff'}).type('webp').send(bytes)
    }catch{res.set('Cache-Control','no-store').sendStatus(503)}
  })

  app.use('/api',async(req,res,next)=>{
    res.setHeader('Cache-Control','private, no-store')
    if(process.env.VERCEL && (/^\/webhooks/i.test(req.path) || /\/(test-webhook|regenerate-secret)/i.test(req.path))) return res.sendStatus(403)
    if(previewOnly && /^\/admin\/login\/?$/i.test(req.path)) return res.sendStatus(403)
    if(process.env.VERCEL&&!previewOnly&&req.method==='POST'&&['/admin/login','/client/access'].includes(req.path.toLowerCase().replace(/\/$/,''))){
      const ip=String(req.headers['x-vercel-forwarded-for']||req.headers['x-forwarded-for']||req.ip).split(',')[0];
      try{
        if(!await loginAllowed(req.path.toLowerCase().replace(/\/$/,'')+':'+ip,req.path.toLowerCase().includes('admin')?12:60))
          return res.status(429).json({error:'Muitas tentativas. Aguarde dez minutos.'});
      }catch{return res.sendStatus(503)}
    }
    const token=getBearerToken(req)
    if(token && !previewOnly){
      try {res.locals.admin=await checkSession(req,res,token)}
      catch {return res.sendStatus(503)}
    }
    next()
  })
  if(process.env.VERCEL&&!previewOnly){
    app.get('/api/public/settings',async (_req,res)=>{
      try {const start=performance.now();const data=await publicSummary();res.set('Server-Timing','settings;dur='+(performance.now()-start).toFixed(1));res.json(data)}catch{res.sendStatus(503)}
    });
    app.post('/api/client/access',async(req,res)=>{
      const email=typeof req.body?.email==='string'?req.body.email.trim().toLowerCase():'';
      if(email.length>254||!isValidEmail(email))return res.status(400).json({error:'Digite um e-mail válido.'});
      try{
        const token=await signInClient(email,clientToken(req));
        if(!token)return res.status(403).json({error:'Confira o e-mail da compra ou fale com o suporte.'});
        res.cookie('__Host-colae-client',token,{...cookieOptions,maxAge:30*86400000});
        res.json({ok:true,email});
      }catch{res.sendStatus(503)}
    });
    app.post('/api/client/logout',async(req,res)=>{
      res.clearCookie('__Host-colae-client',cookieOptions);
      try{if(clientToken(req))await endClientSession(clientToken(req));res.sendStatus(204)}catch{res.sendStatus(503)}
    });
    app.use(['/api/catalog','/api/gifs','/api/phrases','/api/pack','/api/client/owned','/api/stickers'],async(req,res,next)=>{
      if(res.locals.admin)return next();
      try{
        const email=await sessionEmail(clientToken(req));
        const given=String(req.headers['x-client-email']??'').trim().toLowerCase();
        if(!email||(given&&given!==email))return res.status(401).json({error:'Entre novamente com o e-mail da compra.'});
        req.headers['x-client-email']=email;
        next();
      }catch{res.sendStatus(503)}
    });
    app.get('/api/catalog',async(req,res,next)=>{
      if(res.locals.admin)return next();
      try{
        const {view,value,ids}=req.query
        if(view==='categories')return res.json(await categoryIndex(req.query.samples==='1'))
        if(view==='category'||view==='search'){
          if(typeof value!=='string'||!value.trim()||value.length>500)return res.sendStatus(400)
          return res.json(await stickerSubset(view,value,[]))
        }
        if(view==='favorites'){
          const list=Array.isArray(ids)?ids:[ids]
          if(list.length>50||list.some(id=>typeof id!=='string'||id.length>100))return res.sendStatus(400)
          return res.json(await stickerSubset(view,'',list as string[]))
        }
        const start=performance.now()
        const data=await customerCatalog(String(req.headers['x-client-email']),view==='home');res.set('Server-Timing','catalog;dur='+(performance.now()-start).toFixed(1));res.json(data)}catch{res.sendStatus(503)}
    });
    app.post('/api/stickers/:id/copy',async(req,res)=>{
      try{
        const count=await copyOne(String(req.params.id));
        if(count==null)return res.sendStatus(404);
        res.json({ok:true,copyCount:count});
      }catch{res.sendStatus(503)}
    });
  }
  app.route('/api/admin/clients/:id/access')
    .get(requireAdmin,async(req,res)=>{
      res.set('Cache-Control','private, no-store')
      if(!live())return res.sendStatus(403)
      try{
        const data=await clientAccess(String(req.params.id))
        res.status(data.status).json(data)
      }catch{res.sendStatus(503)}
    })
    .put(requireAdmin,async(req,res)=>{
      if(!live())return res.sendStatus(403)
      try{
        const data=await clientAccess(String(req.params.id),{version:req.body?.version,changes:req.body?.changes})
        res.status(data.status).json({ok:data.status===200})
      }catch{res.sendStatus(503)}
    })
  app.get('/api/admin/kiwify/receipts',requireAdmin,async(_req,res)=>{

    if(!live())return res.sendStatus(403);
    try {res.json(await receipts());} catch {res.sendStatus(503);}
  });
  for (const route of ['kiwify','cakto']) {
    const path = '/api/admin/'+route;
    app.get(path,requireAdmin,async (_req,res)=>{
      const provider=route;
      if (!live()) return res.sendStatus(403);
      try {
        const {token,product,active}=await integration(provider);
        res.json({configured:!!token,product,active});
      } catch { res.sendStatus(503); }
    });
    app.put(path,requireAdmin,async (req,res)=>{
      const provider=route;
      if (!live()) return res.sendStatus(403);
      const {token,product='',active}=req.body??{};
      if (typeof token!=='string'||typeof product!=='string'||typeof active!=='boolean'||
          token.length>1024||product.length>200)
        return res.sendStatus(400);
      try {
        const current=await integration(provider);
        if (!current.token&&!token.trim()) return res.sendStatus(400);
        await saveIntegration(provider,token.trim()||(current.stored?'':current.token),provider==='kiwify'?current.product:product.trim(),active);
        res.json({ok:true});
      } catch { res.sendStatus(503); }
    });
    app.post(path+'/simulate',requireAdmin,async (_req,res)=>{
      const provider=route;
      if (!live()) return res.sendStatus(403);
      try {
        const config=await integration(provider);
        if (!config.token) return res.sendStatus(409);
        const sale=provider!=='cakto' ? simulateKiwi(config.token,config.product) :
          parseSale({secret:config.token,event:'purchase_approved',data:{status:'paid',
            id:'demo',product:{id:config.product},customer:{email:'teste@example.invalid'}
          }},config.token,config.product).sale;
        res.json({ok:!!sale && decide(sale,[]).client?.authorized===true});
      } catch {res.sendStatus(503);}
    });
  }
  app.post('/api/cakto/figurinhas',async(req,res)=>{
    if (!live()) return res.sendStatus(503);
    try {
      const config=await integration('cakto');
      if (!config.active) return res.sendStatus(503);
      const result=parseSale(req.body,config.token,config.product);
      if (!result.sale) return res.sendStatus(result.status);
      await recordSale(result.sale);
      res.json({ok:true});
    } catch {res.sendStatus(503);}
  });
  const promoName=(v:unknown)=>typeof v==='string'&&/^[a-f0-9-]{36}\.mp4$/.test(v)?v:'';
  app.post('/api/admin/promo-upload',requireAdmin,async(req,res)=>{
    try{res.set('Cache-Control','no-store').json(await promoUpload(res.locals.admin.jwt,crypto.randomUUID()+'.mp4'))}
    catch{res.sendStatus(503)}
  });
  const validPhraseId=(id:number)=>Number.isInteger(id)&&id>0&&id<=2147483647
  app.get('/api/phrases',async(req,res)=>{
    if(!live())return res.sendStatus(403)
    const before=Number(req.query.before??2147483647)
    if(!validPhraseId(before))return res.sendStatus(400)
    try{
      const client=res.locals.admin?null:await phraseClient(String(req.headers['x-client-email']||''))
      if(client===undefined)return res.sendStatus(403)
      res.set('Cache-Control','private, no-store').json(await phrasePage(client,before))
    }catch{res.sendStatus(503)}
  })
  app.post('/api/phrases/:id/copy',async(req,res)=>{
    if(!live()||res.locals.admin)return res.sendStatus(403)
    const id=Number(req.params.id)
    if(!validPhraseId(id))return res.sendStatus(400)
    try{
      const client=await phraseClient(String(req.headers['x-client-email']||''))
      if(!client)return res.sendStatus(403)
      const part=req.body?.part
      if(part!==undefined&&(!Number.isInteger(part)||part<0||part>20))return res.sendStatus(400)
      await markPhrase(client,id,part)
      res.sendStatus(204)
    }catch{res.sendStatus(503)}
  })
  app.post('/api/admin/phrases',requireAdmin,async(req,res)=>{
    if(!live())return res.sendStatus(403)
    const lines=req.body?.lines
    if(!Array.isArray(lines)||!lines.length||lines.length>100||lines.some(s=>typeof s!=='string'||!s.trim()||s.length>4000))return res.sendStatus(400)
    try{await addPhrases(lines);res.sendStatus(204)}catch{res.sendStatus(503)}
  })
  app.route('/api/admin/phrases/:id').all(requireAdmin,async(req,res)=>{
    if(!live())return res.sendStatus(403)
    if(!['PATCH','DELETE'].includes(req.method))return res.sendStatus(405)
    const id=Number(req.params.id),body=req.method==='DELETE'?null:req.body?.body
    if(!validPhraseId(id)||(req.method==='PATCH'&&(typeof body!=='string'||!body.trim()||body.length>4000)))return res.sendStatus(400)
    try{res.sendStatus(await changePhrase(id,body)?204:404)}catch{res.sendStatus(503)}
  })
  app.get('/api/gifs',async(req,res)=>{
    if(!live())return res.sendStatus(403)
    const before=Number(req.query.before??2147483647)
    if(!Number.isInteger(before)||before<1||before>2147483647)return res.sendStatus(400)
    try{
      const page=await gifPage(!!res.locals.admin,String(req.headers['x-client-email']||''),before)
      if(!page)return res.sendStatus(403)
      res.json(page)
    }catch{res.sendStatus(503)}
  })
  app.get('/api/gifs/:id/:kind',async(req,res)=>{
    if(!live())return res.sendStatus(403)
    const id=Number(req.params.id),preview=req.params.kind==='preview'
    if(!Number.isInteger(id)||id<1||id>2147483647||(!preview&&req.params.kind!=='original'))return res.sendStatus(400)
    try{
      const bytes=await gifBytes(!!res.locals.admin,String(req.headers['x-client-email']||''),id,preview)
      if(!bytes)return res.sendStatus(404)
      res.set('X-Content-Type-Options','nosniff').type(preview?'image/webp':'image/gif').send(bytes)
    }catch{res.sendStatus(503)}
  })
  const uploadGif=multer({storage:multer.memoryStorage(),limits:{fileSize:4194304,files:1}}).single('file')
  app.post('/api/admin/gifs',requireAdmin,(req,res)=>{
    if(!live())return res.sendStatus(403)
    uploadGif(req,res,async err=>{
      if(err||!req.file)return res.status(400).json({error:'Envie um GIF de até 4 MB.'})
      const input=req.file.buffer
      let preview:Buffer
      try{preview=await gifPreview(input)}
      catch{return res.status(422).json({error:'GIF inválido ou complexo demais. Reduza a resolução ou a duração.'})}
      try{
        const name=req.file.originalname.replace(/\.gif$/i,'').replace(/[^a-zA-Z0-9 _-]/g,'').trim().slice(0,145)||'GIF'
        await addGif(name+'.gif',input,preview,res.locals.admin.jwt)
        res.json({ok:true})
      }catch(e){
        if((e as any).code==='23505')return res.status(409).json({error:'GIF já cadastrado.'})
        res.status(503).json({error:'Falha ao armazenar ou conferir o GIF.'})
      }
    })
  })
  app.delete('/api/admin/gifs/:id',requireAdmin,async(req,res)=>{
    const id=Number(req.params.id)
    if(!live()||!Number.isInteger(id)||id<1||id>2147483647)return res.sendStatus(400)
    try{
      if(!await deleteGif(id,res.locals.admin.jwt))return res.sendStatus(404)
      res.json({ok:true})
    }catch{res.sendStatus(503)}
  })
  const pngUpload=multer({storage:multer.memoryStorage(),limits:{fileSize:4194304,files:1}});
  app.post('/api/admin/pack/:product',requireAdmin,(req,res)=>{
    if(!live())return res.sendStatus(403);
    const product=String(req.params.product);
    pngUpload.single('file')(req,res,async error=>{
      if(error||!req.file)return res.sendStatus(error?.code==='LIMIT_FILE_SIZE'?413:400);
      const bytes=req.file.buffer;
      try {
        const image=sharp(bytes,{limitInputPixels:25000000});
        if((await image.metadata()).format!=='png')return res.sendStatus(415);
        const thumb=await image.resize(240,240,{fit:'inside',withoutEnlargement:true}).webp().toBuffer();
        const name=Buffer.from(req.file.originalname,'latin1').toString('utf8').replace(/[^\p{L}\p{N}_. -]/gu,'_').slice(0,150);
        try{
          await addPng(product,name.replace(/\.png$/i,'')+'.png',bytes,thumb,res.locals.admin.jwt);
        }catch(e:any){
          const status=e.code==='23505'?409:/^[0-9A-Z]{5}$/.test(e.code??'')?503:502;
          console.warn('pack upload failed',status);
          return res.sendStatus(status);
        }
        res.json({ok:true});
      } catch(err:any){res.sendStatus(err.code==='23505'?409:422);}
    });
  });
  app.delete('/api/admin/pack/:product/:id',requireAdmin,async(req,res)=>{
    if(!live())return res.sendStatus(403);
    try {res.sendStatus(await removePng(String(req.params.product),String(req.params.id))?204:409);}
    catch{res.sendStatus(503);}
  });
  app.get('/api/pack/:product',async(req,res)=>{
    if(!live())return res.sendStatus(403);
    const email=String(req.headers['x-client-email']||'').trim().toLowerCase();
    const admin=!!res.locals.admin;
    if(!admin&&!isValidEmail(email))return res.sendStatus(401);
    const id=String(req.query.file??'');
    const thumb=req.query.thumb==='1';
    try {
      const rows=await packFiles(String(req.params.product),id,admin,email,thumb);
      if(!id)return res.json(rows);
      if(!rows.length)return res.sendStatus(404);
      res.setHeader('X-Content-Type-Options','nosniff');
      res.type(thumb?'image/webp':'image/png').send(rows[0].bytes);
    }catch{res.sendStatus(503);}
  });
  app.get('/api/client/owned',async(req,res)=>{
    const email=String(req.headers['x-client-email']||'').trim().toLowerCase();
    if(!isValidEmail(email)||!live())return res.sendStatus(403);
    try {res.json(await ownedProducts(email));}catch{res.sendStatus(503);}
  });
  app.get('/api/admin/mfa',requireAdmin,async(_,res)=>{
    try{res.json(await setupFactor(res.locals.admin.jwt,false))}catch{res.sendStatus(503)}
  });
  app.post('/api/admin/mfa/enroll',requireAdmin,async(_,res)=>{
    try{res.json(await setupFactor(res.locals.admin.jwt,true))}catch{res.sendStatus(400)}
  });
  app.post('/api/admin/mfa/verify',requireAdmin,async(req,res)=>{
    try{
      const valid=await confirmFactor(res.locals.admin.jwt,String(req.body.id),String(req.body.code));
      writeSession(res,valid);
      res.json({enabled:true});
    }catch{res.sendStatus(400)}
  });
  app.get('/api/admin/me',requireAdmin,(_req,res)=>res.json({ok:true,until:res.locals.admin.until,now:Date.now()}));
  app.post('/api/admin/activity',requireAdmin,(_req,res)=>res.json({ok:true,until:res.locals.admin.until,now:Date.now()}));
  app.use('/api',(req,res,next)=>{
    if(process.env.VERCEL&&!previewOnly&&!res.locals.admin&&!['/admin/login','/admin/logout'].includes(req.path))
      return res.status(401).json({error:'Sessão administrativa expirada. Entre novamente no painel.'});
    return writes(req,res,next);
  });
  if(process.env.VERCEL) app.get(['/uploads/:file','/preview/:file','/preview/home/:file','/preview/mosaic/:file','/preview/mini/:file'],async(req,res)=>{
    const file=req.params.file
    if(previewOnly || !/^[a-zA-Z0-9_-]+[.](png|jpg|jpeg|avif|webp)$/i.test(file)) return res.sendStatus(404)
    try {
      const thumb=req.path.startsWith('/preview/');
      let admin=mediaAllowed(req);
      const jwt=cookie(req,'__Host-colae-admin');
      if(!admin&&!clientToken(req)&&jwt&&readSession(req,jwt)&&await verifyAdmin(jwt)){
        res.locals.admin={jwt};allowMedia(res);admin=true;
      }
      const cover=req.path.startsWith('/preview/home/');
      const montage=req.path.startsWith('/preview/mosaic/');
      const mini=req.path.startsWith('/preview/mini/');
      const bytes=montage||mini?await smallPreview(montage?file.slice(0,-5):file,montage,clientToken(req),admin):cover?await homeCover(file,clientToken(req),admin):await mediaBytes(file,thumb,clientToken(req),admin);
      if(!bytes)return res.sendStatus(404);
      res.set({'Cache-Control':(montage||cover||/^category-[a-f0-9]{8}-[a-f0-9]\./i.test(file))?'private, max-age=604800, immutable':mini?'private, max-age=300':thumb?'private, no-cache, must-revalidate':'private, no-store','Vary':'Cookie','X-Content-Type-Options':'nosniff'});
      if(!thumb && req.query.fit==='natural' && /^category-[\w-]+\.webp$/.test(file)){
        const image=sharp(bytes);
        const {width,height,hasAlpha}=await image.metadata();
        if(hasAlpha && width===1000 && height===625){
          // Remove only fully transparent padding from older category covers.
          const alpha=await image.clone().extractChannel('alpha').raw().toBuffer();
          let left=width,right=-1,top=height,bottom=-1;
          for(let y=0;y<height;y++)for(let x=0;x<width;x++){
            if(!alpha[y*width+x])continue;
            left=Math.min(left,x);right=Math.max(right,x);
            top=Math.min(top,y);bottom=y;
          }
          if(right>=0 && (left || top || right<width-1 || bottom<height-1)){
            const full=await image.extract({left,top,width:right-left+1,height:bottom-top+1}).webp({quality:80}).toBuffer();
            return res.type('webp').send(full);
          }
        }
      }
      res.type(thumb?'webp':file.split('.').pop()!).send(bytes);
    } catch {res.sendStatus(503)}
  })



  app.get('/preview/:file',async(req,res)=>{
    const file=req.params.file
    if(!/^(?:stk-[a-z0-9-]+|[1-9][0-9]{2,})\.(png|webp|avif)$/i.test(file)) return res.sendStatus(404)
    const original=path.join(UPLOADS_DIR,file)
    const thumb=original+'.webp'
    if(!fs.existsSync(original)) return res.sendStatus(404)
    try {
      if(!fs.existsSync(thumb)){
        const bytes=await sharp(original).rotate().resize(320,320,{fit:'inside',withoutEnlargement:true}).webp({quality:80}).toBuffer()
        fs.writeFileSync(thumb,bytes)
      }
      res.sendFile(thumb,{maxAge:'30d',immutable:true})
    } catch {res.sendFile(original)}
  })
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
        } else if (lower.endsWith('.avif')) {
          res.setHeader('Content-Type', 'image/avif');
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

    if (process.env.VERCEL || db.settings.accessMode === 'restricted') {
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
      accessCount: process.env.VERCEL ? undefined : client.accessCount,
    });
  });

  // Client catalog (validates client email header OR admin token)
  app.get('/api/catalog', (req, res) => {
    const adminToken = getBearerToken(req);
    const isAdmin = !!res.locals.admin;
    const clientEmail = String(req.headers['x-client-email'] || '').trim().toLowerCase();

    if (!isAdmin) {
      if (!isValidEmail(clientEmail)) {
        res.status(401).json({ error: 'Informe seu e-mail para acessar as figurinhas.' });
        return;
      }
      const existing = db.clients.find((c) => c.email.toLowerCase() === clientEmail);
      if ((process.env.VERCEL || db.settings.accessMode === 'restricted') && (!existing || !existing.authorized)) {
        res.status(403).json({ error: 'E-mail sem autorização ativa.' });
        return;
      }
      if (existing && !existing.authorized) {
        res.status(403).json({ error: 'E-mail com acesso bloqueado.' });
        return;
      }
    }

    allowMedia(res)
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
          salesUrl: p.salesUrl, videoFile:p.videoFile, postCta:p.postCta,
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
        coverInfo: db.homeBanner.coverInfo,
        title: db.homeBanner.title,
        subtitle: db.homeBanner.subtitle,
        ctaLabel: db.homeBanner.ctaLabel,
      },
      products: clientProducts,
    });
  });

  // Increment sticker copy counter
  app.post('/api/stickers/:id/copy', (req, res) => {
    if(process.env.VERCEL && !previewOnly && !mediaAllowed(req)) return res.sendStatus(401)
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
  app.post('/api/admin/login', async (req, res) => {
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!password) {
      res.status(400).json({ error: 'Informe a senha de administrador.' });
      return;
    }
    const valid = await authenticate(String(req.body.email||'').trim(),password,String(req.body.code||'')).catch(()=>false as const);
    if(valid==='mfa')return res.json({mfa:true});
    if (!valid) {
      res.status(401).json({ error: 'Confira a senha e o código, se ativado.' });
      return;
    }
    if(process.env.VERCEL)writeSession(res,valid);
    res.json({ok:true,token:process.env.VERCEL?'session':valid.jwt});
  });

  app.post('/api/admin/logout', async (req, res) => {
    const token = getBearerToken(req);
    res.clearCookie(renewName,cookieOptions);
    res.clearCookie('__Host-colae-admin',cookieOptions);
    res.clearCookie('__Host-colae-media',cookieOptions);
    if (token && res.locals.admin && !(await signOut(res.locals.admin.jwt).catch(()=>false))) return res.sendStatus(503);
    res.json({ ok: true });
  });



  // Admin overview
  app.get('/api/admin/overview', requireAdmin, (_req, res) => {
    const sortedCategories = [...db.categories].sort((a, b) => a.order - b.order);
    allowMedia(res)
    const sortedProducts = [...db.products].sort((a, b) => a.order - b.order);
    const totalCopies = db.stickers.reduce((acc, s) => acc + (s.copyCount || 0), 0);
    res.json({
      categories: sortedCategories,
      stickers: db.stickers,
      clients: db.clients,
      settings: db.settings,
      homeBanner: {
        kiwiId: db.homeBanner.kiwiId,
        imageUrl: db.homeBanner.imageUrl,
        coverInfo: db.homeBanner.coverInfo,
        title: db.homeBanner.title,
        subtitle: db.homeBanner.subtitle,
        ctaLabel: db.homeBanner.ctaLabel,
      },
      products: sortedProducts.map(({ coverFilename: _unused, webhookSecret:_private, ...rest }) => rest),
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

  app.patch('/api/admin/categories/:id/cover', requireAdmin, (req, res) => {
    mediaUpload.single('cover')(req,res,async(err:unknown)=>{
      if(err) return res.status(400).json({error:'Arquivo acima do limite de 6 MB.'});
      const category=db.categories.find(c=>c.id===req.params.id);
      if(!category) return res.sendStatus(404);
      if(!req.file && req.body?.removeCover==='true'){
        category.coverInfo=null;
        removeUploadFile(category.coverFilename);
        category.coverFilename=null;category.coverUrl=null;
      }
      if(req.file){
        const fmt=detectImageFormat(req.file.buffer);
        if(!fmt) return res.status(400).json({error:'Envie uma imagem PNG, JPG ou WebP válida.'});
        try {
          const {data,info}=await sharp(req.file.buffer,{limitInputPixels:40000000})
            .rotate()
            .resize({width:1000,withoutEnlargement:true})
            .webp({quality:80}).toBuffer({resolveWithObject:true});
          const coverInfo=info.width+' × '+info.height+' px · WebP · '+(data.length/1000).toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:2})+' KB · qualidade 80%';
          const filename='category-'+crypto.randomUUID().slice(0,10)+'.webp';
          fs.writeFileSync(path.join(UPLOADS_DIR,filename),data);
          removeUploadFile(category.coverFilename);
          category.coverFilename=filename;
          category.coverUrl='/uploads/'+filename+'?fit=original';
          category.coverInfo=coverInfo;
        } catch {
          return res.status(400).json({error:'Não foi possível converter a capa. Confira o arquivo e tente novamente.'});
        }
      }
      category.updatedAt=new Date().toISOString();saveDb(db);res.json(category);
    });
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
        if (fs.existsSync(filePath)) obsoleteFiles.push(filePath);
      }
    }
    db.stickers = db.stickers.filter((s) => s.categoryId !== removed.id);
    saveDb(db);
    res.json({ ok: true, removedStickers: toRemove.length });
  });

  // Admin: Upload one or multiple stickers
  app.post('/api/admin/stickers/estimate', requireAdmin, (req, res) => {
    upload.array('files', 30)(req, res, async (error: unknown) => {
      const options = conversionOptions(req.body ?? {});
      const files = req.files as Express.Multer.File[];
      if (error || !options || !files?.length) {
        res.status(400).json({error:'Confira as dimensões e o limite de 4 MB por lote.'});
        return;
      }
      const sizes = [];
      for (const file of files) {
        if (res.destroyed) return;
        try {
          const {info} = await convertSticker(file.buffer, options);
          sizes.push({bytes: info.size, width: info.width, height: info.height});
        } catch {
          res.status(400).json({error:'Confira o arquivo e as dimensões de ' + file.originalname});
          return;
        }
      }
      res.json({sizes});
    });
  });

  app.post('/api/admin/stickers', requireAdmin, (req, res) => {
    upload.array('files', 30)(req, res, async (err: unknown) => {
      if (err) {
        const message = err instanceof Error ? err.message : 'Erro ao processar envio das figurinhas.';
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
        res.status(400).json({ error: 'Selecione pelo menos uma figurinha.' });
        return;
      }

      const options = conversionOptions(req.body);
      if (!options) {
        res.status(400).json({error:'Qualidade ou dimensões inválidas.'});
        return;
      }
      const created: StickerRecord[] = [];
      const rejected: string[] = [];
      const now = new Date().toISOString();

      // Convert sequentially to bound memory usage on large batches.
      let ids:string[];
      try { ids=await reserveStickerIds(files.length) } catch {res.status(503).json({error:'Falha ao reservar IDs. Tente novamente.'});return}
      for (const [index, file] of files.entries()) {
        try {
          file.buffer = (await convertSticker(file.buffer, options)).data;
        } catch {
          rejected.push(file.originalname);
          continue;
        }
        if (res.destroyed) return;
        const id = ids[index];
        const filename = id + '.webp';
        const destPath = path.join(UPLOADS_DIR, filename);
        try {
          fs.writeFileSync(destPath, file.buffer,{flag:'wx'});
        } catch {
          res.status(500).json({error:'Falha ao gravar a figurinha.'});
          return;
        }

        const title = id;

        const record: StickerRecord = {
          id,
          categoryId,
          title,
          kind: 'upload',
          imageUrl: `/uploads/${filename}`,
          filename,
          fileSize: file.buffer.length,
          copyCount: 0,
          recommendedBackdrop,
          createdAt: now,
        };
        db.stickers.unshift(record);
        created.push(record);
      }

      if (created.length === 0) {
        res.status(400).json({
          error: 'Envie arquivos PNG, WebP ou AVIF válidos.',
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
        if(!/^[0-9]+$/.test(sticker.id)) sticker.title = title;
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
      if (fs.existsSync(filePath)) obsoleteFiles.push(filePath);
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
        if(!existing.authorized)(existing.manualGrants??={}).main=now;
        Object.assign(existing, {authorized:true,caktoManaged:false});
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
        record.manualGrants={main:now};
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
      if(req.body.authorized)(client.manualGrants??={}).main=new Date().toISOString();
      else if(client.manualGrants)delete client.manualGrants.main;
      Object.assign(client, {authorized:req.body.authorized,caktoManaged:false});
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
    const [removed]=db.clients.splice(idx, 1);
    for(const p of db.products) p.unlockedEmails=p.unlockedEmails.filter(e=>e!==removed.email)
    saveDb(db);
    res.json({ ok: true });
  });

  // Admin: Settings & password update
  app.patch('/api/admin/settings', requireAdmin, (req, res) => {
    if (req.body?.accessMode === 'open' || req.body?.accessMode === 'restricted') {
      db.settings.accessMode = req.body.accessMode;
    }
    if (req.body?.guideVideo !== undefined) {
      const file=promoName(req.body.guideVideo);
      if(!file && req.body.guideVideo!=='')return res.status(400).json({error:'Arquivo de vídeo inválido.'});
      db.settings.guideVideo=file;
    }
    if (Number.isInteger(req.body?.gridDarkness)) {
      db.settings.gridDarkness = Math.max(0, Math.min(100, req.body.gridDarkness));
    }
    if (typeof req.body?.welcomeMessage === 'string') {
      db.settings.welcomeMessage = req.body.welcomeMessage.trim().slice(0, 200);
    }
    saveDb(db);
    res.json({ ok: true, settings: db.settings });
  });

  // Admin: Home Banner (fixed first banner for Figurinhas)
  function validKiwiId(id:string,exclude?:string){
    return !!id && id.length<=200 && (exclude==='banner'||id!==db.homeBanner.kiwiId)
      && !db.products.some(p=>p.id!==exclude&&p.kiwiId===id);
  }
  app.patch('/api/admin/home-banner', requireAdmin, (req, res) => {
    receiveHomeCover('image')(req, res, (err: unknown) => {
      if (err) {
        const message = err instanceof Error ? err.message : 'Erro ao processar imagem do banner.';
        res.status(400).json({ error: message });
        return;
      }

      if(typeof req.body?.kiwiId==='string'){
        const id=req.body.kiwiId.trim();
        if(!validKiwiId(id,'banner'))return res.status(400).json({error:'Informe um ID da Kiwify exclusivo para Figurinhas.'});
        db.homeBanner.kiwiId=id;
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
        delete db.homeBanner.coverInfo;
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
        db.homeBanner.coverInfo=res.locals.coverInfo;
        db.homeBanner.imageUrl = `/uploads/${filename}`;
      }

      saveDb(db);
      res.json({
        ok: true,
        homeBanner: {
          imageUrl: db.homeBanner.imageUrl,
        coverInfo: db.homeBanner.coverInfo,
          title: db.homeBanner.title,
          subtitle: db.homeBanner.subtitle,
          ctaLabel: db.homeBanner.ctaLabel,
        },
      });
    });
  });

  // Admin: Products CRUD + Webhook Management
  app.post('/api/admin/products', requireAdmin, (req, res) => {
    receiveHomeCover('cover')(req, res, (err: unknown) => {
      if (err) {
        const message = err instanceof Error ? err.message : 'Erro ao processar capa do produto.';
        res.status(400).json({ error: message });
        return;
      }

      const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
      const priceLabel = typeof req.body?.priceLabel === 'string' ? req.body.priceLabel.trim().slice(0, 30) : '';
      const salesUrl = sanitizeExternalUrl(req.body?.salesUrl);
      const accessType = 'link';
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

      const kiwiId=String(req.body?.kiwiId??'').trim();
      if(!validKiwiId(kiwiId))return res.status(400).json({error:'Informe um ID da Kiwify exclusivo para este produto.'});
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
        coverInfo:res.locals.coverInfo,
        coverFilename,
        salesUrl,
        accessType,
        accessUrl,
        linkedCategoryId: null,
        webhookSecret: crypto.randomBytes(20).toString('hex'),
        unlockedEmails: [],
        kiwiId,
        postCta:String(req.body.postCta||'').trim().slice(0,32),
        videoFile:promoName(req.body.videoFile),
        active: true,
        order: maxOrder + 1,
        createdAt: now,
        updatedAt: now,
      };

      db.products.push(record);
      saveDb(db);
      const { coverFilename: _unused, webhookSecret:_private, ...publicRecord } = record;
      res.status(201).json(publicRecord);
    });
  });

  app.patch('/api/admin/products/:id', requireAdmin, (req, res) => {
    receiveHomeCover('cover')(req, res, async (err: unknown) => {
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
      if(typeof req.body?.kiwiId==='string'){
        const id=req.body.kiwiId.trim();
        if(!id||id.length>200)return res.status(400).json({error:'O ID da Kiwify precisa ter entre 1 e 200 caracteres.'});
        if(!validKiwiId(id,product.id))return res.status(409).json({error:'Este ID da Kiwify já está cadastrado em outro produto.'});
        product.kiwiId=id;
      }
      if(typeof req.body?.postCta==='string')product.postCta=req.body.postCta.trim().slice(0,32);
      if(typeof req.body?.videoFile==='string')product.videoFile=promoName(req.body.videoFile);
      if (typeof req.body?.salesUrl === 'string') {
        const validSales = sanitizeExternalUrl(req.body.salesUrl);
        if (!validSales) {
          res.status(400).json({ error: 'Informe um link válido (https://...) para a página de vendas.' });
          return;
        }
        product.salesUrl = validSales;
      }
      if (req.body?.accessType === 'link' || req.body?.accessType === 'category') {
        product.accessType = 'link';
      }
      if (typeof req.body?.accessUrl === 'string') {
        const trimmed = req.body.accessUrl.trim();
        if (!trimmed) {
          product.accessUrl='';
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
        delete product.coverInfo;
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
        product.coverInfo=res.locals.coverInfo;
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
  app.post('/api/webhooks/products/:productId', async (req, res) => {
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

    const transaction=req.body.data?.purchase?.transaction ?? body.order_id ?? body.transaction_id ?? body.transaction ?? body.sale_id ?? body.purchase_id
    if(!['string','number'].includes(typeof transaction) || !String(transaction).trim()){
      res.status(422).json({error:'Informe o ID da transação (transaction_id).'})
      return
    }
    try {
      const change=await orderState(product.id,String(transaction),email,action==='grant')
      if(!change){res.json({ok:true,ignored:true});return}
      pendingOrder=change.order
      applyProductAccessChange(product,email,action,sourceEvent)
      if(action==='revoke' && change.keep && !product.unlockedEmails.includes(email)) product.unlockedEmails.push(email)
    }catch{
      res.status(503).json({error:'Falha ao consultar compra.'})
      return
    }
    res.json({
      ok: true,
      productId: product.id,
      email,
      action,
      event: sourceEvent,
    });
  });

  if(process.env.VERCEL) return app;
  const httpServer = http.createServer(app);

  // Mount Vite dev middleware in development or static dist in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    process.env.DISABLE_HMR = 'true';
    const vite = await (await import('vite')).createServer({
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
        fs:{deny:['**/.env*','**/data/**','**/.git/**','**/*.pem','**/*.crt','**/store.ts','**/server.ts']},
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
  httpServer.listen(port, '127.0.0.1', () => {
    console.log(`Colaê server listening on http://localhost:${port}`);
  });
}

if(!process.env.VERCEL) void startServer();
