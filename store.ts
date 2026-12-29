import {phraseProduct} from './src/phraseProduct.js'
import postgres from 'postgres'
import dotenv from 'dotenv'
import fs from 'node:fs'
import type { DatabaseSchema } from './server'

dotenv.config({path:'.env.colae',quiet:true})
const host='aws-0-sa-east-1.pooler.supabase.com'
const password=process.env.COLAE_PASSWORD
export const previewOnly=process.env.VERCEL_ENV==='preview' && !password
if(!previewOnly && !password) throw Error('COLAE_PASSWORD ausente')
const sql=postgres({host, port:6543, user:'colae_app.gahyugxpiquwjldfyail',password,
  database:'postgres', ssl:{ca:fs.readFileSync('supabase-ca.crt','utf8'),servername:host},
  prepare:false,max:4,connect_timeout:8,idle_timeout:20})
const authUrl='https://gahyugxpiquwjldfyail.supabase.co/auth/v1'
function verified(user:any){
  return user.factors?.find((f:any)=>f.status==='verified'&&f.factor_type==='totp')
}
async function factorRequest(jwt:string,path:string,body?:object){
  const r=await fetch(authUrl+path,{method:body?'POST':'GET',headers:{apikey:publicKey,Authorization:'Bearer '+jwt,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(10000)})
  if(!r.ok)throw Error('Falha na verificação')
  return r.json()
}
export async function setupFactor(jwt:string,enroll:boolean){
  if(verified(await factorRequest(jwt,'/user')))return {enabled:true}
  if(!enroll)return {enabled:false}
  const f=await factorRequest(jwt,'/factors',{factor_type:'totp',friendly_name:'Colae '+Date.now()})
  const svg=String(f.totp.qr_code);
  return {id:f.id,qr:svg.startsWith('data:image/svg+xml')?svg:'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)}
}
export async function confirmFactor(jwt:string,id:string,code:string){
  if(!/^[a-f0-9-]{36}$/i.test(id)||!/^\d{6}$/.test(code))throw Error('Código inválido')
  const path='/factors/'+id
  const challenge=await factorRequest(jwt,path+'/challenge',{})
  const session=await factorRequest(jwt,path+'/verify',{challenge_id:challenge.id,code})
  if(!session.access_token||!await verifyAdmin(session.access_token))throw Error('Sessão inválida')
  return {refresh:String(session.refresh_token||''),jwt:String(session.access_token),expires:Date.now()+session.expires_in*1000}
}
export async function authenticate(email:string,password:string,code:string){
  const response=await fetch(authUrl+'/token?grant_type=password',{
    method:'POST',headers:{apikey:'sb_publishable_VrrAq99zIneXjqqmJS1grw_oNJl_CZB','Content-Type':'application/json'},
    body:JSON.stringify({email,password}),signal:AbortSignal.timeout(10000)})
  if(!response.ok) return false
  const {user,access_token,expires_in,refresh_token}=await response.json()
  const roles=await sql`select user_id from colae.admin_roles where user_id=${user.id}`
  if(roles.length!==1)return false
  const factor=verified(user)
  if(factor)return code?confirmFactor(access_token,factor.id,code):'mfa' as const
  return {refresh:String(refresh_token||''),jwt:access_token as string,expires:Date.now()+expires_in*1000}
}

type Order={id:string,product:string,email:string,active:boolean}
let revision='0'
export async function readStore():Promise<DatabaseSchema>{
  if(previewOnly) return {
    settings:{accessMode:'restricted',welcomeMessage:'Colae - ambiente de testes'},
    homeBanner:{title:'Figurinhas',subtitle:'Teste',ctaLabel:'Abrir',imageUrl:''},
    categories:[{id:'demo',slug:'teste',name:'Teste',description:'',order:1,createdAt:'2026-01-01',updatedAt:'2026-01-01'}],stickers:[{id:'stk-demo',title:'Teste',categoryId:'demo',kind:'upload',imageUrl:'/pwa-192x192.png',copyCount:0,createdAt:'2026-01-01'}],products:[],webhookLogs:[],
    clients:[{id:'demo',email:'preview@example.invalid',authorized:true,lastAccessAt:null,accessCount:0,createdAt:new Date().toISOString()}]
  } as DatabaseSchema
  const [row]=await sql`select revision,data as settings,coalesce((select data->>'kiwiId' from colae.banners where id='home'),(select product from colae.read_integration('kiwify'))) as initial_id,
    (select data from colae.banners where id='home') as banner,
    (select jsonb_agg(data order by (data->>'order')::int) from colae.categories c
      where (c.id,c.data->>'name') not in (
        ('cat-bom-dia','Bom Dia & Rotina'),('cat-engajamento','Engajamento & CTA'),
        ('cat-vendas','Vendas & Agenda'),('cat-estetica','Estética & Mood'),('cat-fds','Fim de Semana'))
      or exists(select 1 from colae.stickers s where s.category_id=c.id and s.data->>'kind'='upload')) as categories,
    (select jsonb_agg(data order by data->>'createdAt' desc) from colae.clients where id <> 'cli-demo-1' or email <> 'cliente@colae.com.br') as clients,
    (select jsonb_agg(s.data || jsonb_build_object('copyCount',coalesce(t.copies,0)) order by s.data->>'createdAt' desc,s.id)
     from colae.stickers s left join colae.sticker_stats t using(id)
     where not (s.data->>'kind'='preset' and s.id ~ '^stk-(0[1-9]|1[0-9]|20)$')) as stickers,
    (select jsonb_agg(p.data || jsonb_build_object('accessUrl',d.url,'webhookSecret',${process.env.VERCEL ? sql`null::text` : sql`w.secret`},
       'unlockedEmails',coalesce((select jsonb_agg(c.email) from colae.product_access a join colae.clients c on a.client_id=c.id where a.product_id=p.id),'[]'::jsonb)) order by (p.data->>'order')::int)
     from colae.products p join colae.product_deliveries d using(id) join colae.webhook_secrets w using(id)) as products,
    (select jsonb_agg(data order by received_at desc) from (select * from colae.webhook_events order by received_at desc limit 30) recent) as logs
    from colae.app_settings where id='main'`
  if(!row) throw Error('Configuração do Colaê ausente no Supabase')
  if(row.banner&&!row.banner.kiwiId)row.banner.kiwiId=row.initial_id||process.env.KIWIFY_FIGURINHAS_PRODUCT_ID||'';
  revision=String(row.revision)
  return {settings:row.settings,homeBanner:row.banner,categories:row.categories??[],clients:row.clients??[],
    stickers:row.stickers??[],products:row.products??[],webhookLogs:row.logs??[]}
}

export async function orderState(product:string,id:string,email:string,active:boolean){
  const rows=await sql`select transaction_id,email,active from colae.purchases where product_id=${product}
    and (transaction_id=${id} or (email=${email} and active))`
  const previous=rows.find(r=>r.transaction_id===id)
  if(previous && (previous.email!==email || previous.active===active || !previous.active)) return null
  return {order:{product,id,email,active},keep:rows.some(r=>r.transaction_id!==id)}
}

export async function persist(before:DatabaseSchema,after:DatabaseSchema,order?:Order){
  const next=await sql.begin(async tx=>{
    const [updated]=await tx`update colae.app_settings set data=${tx.json(after.settings)},revision=revision+1
      where id='main' and revision=${revision} returning revision`
    if(!updated) throw Error('Concurrent update')
    if(JSON.stringify(before?.homeBanner)!==JSON.stringify(after.homeBanner))
      await tx`insert into colae.banners values ('home',${tx.json({...after.homeBanner})}) on conflict(id) do update set data=excluded.data`
    for(const name of ['categories','clients','stickers','products','webhookLogs'] as const){
      const original=new Map<string,string>()
      for(const item of before?.[name]??[]) original.set(item.id,JSON.stringify(item))
      const table=tx('colae.'+(name==='webhookLogs'?'webhook_events':name))
      for(const item of after[name]){
        if(original.get(item.id)===JSON.stringify(item)) continue
        const data={...item} as Record<string,any>
        const {id,copyCount,accessUrl,webhookSecret,unlockedEmails}=data
        for(const key of ['copyCount','accessUrl','webhookSecret','unlockedEmails']) delete data[key]
        if(name==='clients'&&original.has(id)&&process.env.VERCEL){
          await tx`update colae.clients set data=colae.clients.data || (${tx.json(data)}::jsonb - 'accessCount' - 'lastAccessAt') where id=${id}`;
        }else await tx`insert into ${table}(id,data) values (${id},${tx.json(data)}) on conflict(id) do update set data=excluded.data`
        if(name==='stickers') await tx`insert into colae.sticker_stats values(${id},${copyCount}) on conflict(id) do nothing`
        if(name==='products'){
          await tx`insert into colae.product_deliveries values(${id},${accessUrl}) on conflict(id) do update set url=excluded.url`
          if(webhookSecret)await tx`insert into colae.webhook_secrets values(${id},${webhookSecret}) on conflict(id) do update set secret=excluded.secret`
          await tx`delete from colae.product_access where product_id=${id} and client_id not in
            (select id from colae.clients where email=any(select jsonb_array_elements_text(${tx.json(unlockedEmails)}::jsonb)))`
          await tx`insert into colae.product_access select ${id},id from colae.clients where email=any(select jsonb_array_elements_text(${tx.json(unlockedEmails)}::jsonb)) on conflict do nothing`
        }
      }
    }
    for(const name of ['stickers','products','clients','categories'] as const){
      const ids=new Set(after[name].map(x=>x.id))
      const removed=(before?.[name]??[]).map(x=>x.id).filter(id=>!ids.has(id))
      if(removed.length) await tx`delete from ${tx('colae.'+name)} where id in ${tx(removed)}`
    }
    if(order) await tx`insert into colae.purchases(product_id,transaction_id,email,active)
      values(${order.product},${order.id},${order.email},${order.active})
      on conflict(product_id,transaction_id) do update set active=excluded.active,updated_at=now()`
    return String(updated.revision)
  })
  revision=String(next)
}

const storage='https://gahyugxpiquwjldfyail.supabase.co/storage/v1'
export async function syncMedia(jwt:string,before:DatabaseSchema|undefined,after:DatabaseSchema,dir:string){
  const headers={apikey:'sb_publishable_VrrAq99zIneXjqqmJS1grw_oNJl_CZB',Authorization:'Bearer '+jwt}
  const files=(db?:DatabaseSchema)=>new Set(db?[db.homeBanner.filename,...db.products.map(p=>p.coverFilename),...db.categories.map(c=>c.coverFilename),...db.stickers.map(s=>s.filename)].filter((v):v is string=>!!v && /^[\w-]+\.(png|jpg|jpeg|webp|avif)$/i.test(v)):[])
  const old=files(before)
  const added=[...files(after)].filter(file=>!old.has(file))
  if(!added.length && before) return
  const info=await fetch(storage+'/bucket/colae-media',{headers,signal:AbortSignal.timeout(8000)})
  if(!info.ok){
    const create=await fetch(storage+'/bucket',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({id:'colae-media',name:'colae-media',public:false}),signal:AbortSignal.timeout(8000)})
    if(!create.ok && create.status!==409) throw Error('Storage bucket')
  }
  for(const file of added){
    const path=dir+'/'+file
    const object=storage+'/object/colae-media/'+file
    if(!before && fs.existsSync(path)) continue
    if(!before){
      const download=await fetch(storage+'/object/authenticated/colae-media/'+file,{headers,signal:AbortSignal.timeout(15000)})
      if(download.ok) fs.writeFileSync(path,Buffer.from(await download.arrayBuffer()))
      continue
    }
    const type=file.endsWith('.avif')?'image/avif':file.endsWith('.png')?'image/png':file.endsWith('.webp')?'image/webp':'image/jpeg'
    const upload=await fetch(object,{method:'POST',headers:{...headers,'Content-Type':type,'x-upsert':'true'},body:fs.readFileSync(path),signal:AbortSignal.timeout(30000)})
    if(!upload.ok) throw Error('Storage upload')
    if(process.env.VERCEL){
      const bytes=fs.readFileSync(path)
      if(coverPattern.test(file))await prepareCover(file,bytes).catch(()=>console.warn('Home cover deferred'));
      else await makeThumb(bytes).then(b=>saveThumb(file,b)).catch(()=>{})
      if(!upload.headers.get('etag')&&!(await privateObject(file)).equals(bytes))throw Error('Storage verification failed')
    }
  }
}
const publicKey='sb_publishable_VrrAq99zIneXjqqmJS1grw_oNJl_CZB'
export async function verifyAdmin(jwt:string){
  if(jwt.length>8192 || jwt.split('.').length!==3) return false
  const resp=await fetch(authUrl+'/user',{headers:{apikey:publicKey,Authorization:'Bearer '+jwt},signal:AbortSignal.timeout(5000)})
  if(!resp.ok) return false
  const user=await resp.json()
  const claims=JSON.parse(Buffer.from(jwt.split('.')[1],'base64url').toString())
  if(verified(user)&&claims.aal!=='aal2')return false
  const sid=claims.session_id
  return !!sid && (await sql`select 1 where colae.is_live_admin(${user.id}::uuid,${sid}::uuid)`).length===1
}
export async function signOut(jwt:string){
  return (await fetch(authUrl+'/logout?scope=local',{method:'POST',headers:{apikey:publicKey,Authorization:'Bearer '+jwt},signal:AbortSignal.timeout(5000)})).ok
}
async function privateObject(file:string){
  const ticket=randomBytes(32).toString('hex')
  await sql`with expired as (delete from colae.media_tickets where expires_at<=now())
    insert into colae.media_tickets(digest,filename) values(${digest(ticket)},${file})`
  const response=await fetch('https://gahyugxpiquwjldfyail.supabase.co/functions/v1/colae-private-media',{
    method:'POST',headers:{'x-colae-ticket':ticket},redirect:'error',signal:AbortSignal.timeout(12000)})
  if(!response.ok)throw Error('Private Storage unavailable')
  const bytes=Buffer.from(await response.arrayBuffer())
  if(!bytes.length)throw Error('Empty object')
  return bytes
}

async function originalOrBackup(file:string){
  try{return await privateObject(file)}
  catch(error){
    const [backup]=await sql`select content from colae.preview_media_cache where filename=${file}`
    if(!backup)throw error
    console.warn('Colae media fallback')
    return Buffer.from(backup.content)
  }
}

// nextval is never rolled back or reused, even if an upload fails.
export async function reserveStickerIds(count:number):Promise<string[]>{
  if(!Number.isSafeInteger(count) || count<1 || count>30) throw Error('Invalid batch size')
  const rows=await sql`select nextval('colae.sticker_number_seq')::text as id from generate_series(1,${count}::int)`
  return rows.map(row=>String(row.id))
}

import {decide, mainId, parseSale} from './cakto.js';

export async function recordSale(sale: NonNullable<ReturnType<typeof parseSale>['sale']>,externalId?:string) {
  return await sql.begin(async tx => {
    // Serialize with the editor and invalidate snapshots taken before this sale.
    const [lock] = await tx`select revision from colae.app_settings where id='main' for update`;
    if (!lock) throw Error('Configuração ausente');
    if(externalId!==undefined){
      const matches=await tx`
        select id from colae.products where data->>'kiwiId'=${externalId}
        union all select 'figurinhas-kiwify' where ${externalId}=coalesce(
          (select nullif(data->>'kiwiId','') from colae.banners where id='home'),
          (select product from colae.read_integration('kiwify')),
          ${process.env.KIWIFY_FIGURINHAS_PRODUCT_ID||''})`;
      if(!matches.length)return 'unmapped';
      if(matches.length!==1)throw Error('ID duplicado');
      sale.productId=matches[0].id;
    }
    const extra=sale.productId.startsWith('prod-');
    if(extra){
      const [item]=await tx`select data from colae.products where id=${sale.productId}`;
      if(!item)throw Error('Produto indisponível');
      sale.productTitle=item.data.title;
    }
    const rows = await tx`select data from colae.webhook_events where data->>'productId' in (${extra?sale.productId:mainId},${extra?sale.productId:'figurinhas-kiwify'})
      and (data->>'email'=${sale.email} or data->>'orderId'=${sale.orderId})`;
    const [client] = await tx`select data from colae.clients where email=${sale.email}`;
    const history=rows.map(row=>row.data);
    const result = decide(sale,history,extra?undefined:client?.data);
    if (result.ignored) return 'ignored';
    if(extra){
      if(sale.action==='grant'){
        const account=client?.data??{...result.client,authorized:false,caktoManaged:false};
        if(!client)await tx`insert into colae.clients(id,data) values(${account.id},${tx.json(account)})`;
        await tx`insert into colae.product_access(product_id,client_id) values(${sale.productId},${account.id}) on conflict do nothing`;
      }else if(client && !client.data.manualGrants?.[sale.productId] && history.some(h=>h.orderId===sale.orderId)){
        const revoked=new Set([sale.orderId,...history.filter(h=>h.action==='revoke').map(h=>h.orderId)]);
        if(!history.some(h=>h.email===sale.email&&h.action==='grant'&&h.orderId&&!revoked.has(h.orderId)))
          await tx`delete from colae.product_access where product_id=${sale.productId} and client_id=${client.data.id}`;
      }
    }else if (result.client) {
      await tx`insert into colae.clients(id,data) values (${result.client.id},${tx.json(result.client)})
        on conflict(id) do update set data=excluded.data`;
    }
    await tx`insert into colae.webhook_events(id,data) values (${sale.id},${tx.json(sale)})`;
    await tx`update colae.app_settings set revision=revision+1 where id='main'`;
  });
}

export type Provider = string;
export async function integration(p:Provider) {
  const [row]=await sql`select i.*, (select data->>'kiwiId' from colae.banners where id='home') as banner_id from colae.read_integration(${p}) i`;
  if(p==='kiwify'&&row?.banner_id)row.product=row.banner_id;
  const kiwi = p==='kiwify';
  const token:string = row?.token ?? (kiwi ? process.env.KIWIFY_FIGURINHAS_TOKEN : process.env.CAKTO_FIGURINHAS_SECRET) ?? '';
  const product:string = row?.product ?? (kiwi ? process.env.KIWIFY_FIGURINHAS_PRODUCT_ID : process.env.CAKTO_FIGURINHAS_PRODUCT_ID) ?? '';
  return {token, product, stored:!!row, active:Boolean(token && (!kiwi || product) && (row?.active ?? true))};
}

export async function saveIntegration(p:Provider, token:string, product:string, active:boolean) {
  await sql`select colae.write_integration(${p},${token},${product},${active})`;
}

export async function logReceipt(status:number,outcome:string,scope='kiwify') {
  if(scope!=='kiwify'){
    await sql`select colae.log_product_receipt(${scope},${status}::integer,${outcome})`;
    return;
  }
  await sql`select colae.record_kiwify_receipt(${status}::integer,${outcome})`;
}
export async function receipts() {
  return sql`select slot,received_at,status,outcome from colae.kiwify_receipts order by received_at desc limit 30`;
}

export async function ownedProducts(email:string) {
  const rows=await sql`select a.product_id from colae.product_access a
    join colae.clients c on c.id=a.client_id join colae.products p on p.id=a.product_id
    where c.email=${email} and c.data->>'authorized'='true' and p.data->>'active'='true'`;
  return rows.map(r=>r.product_id);
}

export async function addPng(product:string,name:string,content:Buffer,thumb:Buffer,jwt:string) {
  const [existing]=await sql`select 1 from colae.pack_png where product_id=${product} and name=${name}`
  if(existing)throw Object.assign(Error('Duplicate file'),{code:'23505'})
  const file='pack-'+randomBytes(20).toString('hex')+'.png'
  const headers={apikey:publicKey,Authorization:'Bearer '+jwt}
  const url=storage+'/object/colae-media/'+file
  const response=await fetch(url,{method:'POST',headers:{...headers,'Content-Type':'image/png'},
    body:new Uint8Array(content),signal:AbortSignal.timeout(20000)})
  if(!response.ok)throw Error('Pack upload failed')
  try{
    if(!(await privateObject(file)).equals(content))throw Error('Pack integrity check failed')
    await sql`insert into colae.pack_png(product_id,name,storage_file,thumb) values(${product},${name},${file},${thumb})`;
  }catch(error){
    if((error as any).code==='23505'||(error as any).code==='23503')await sql`insert into colae.pending_media_deletions(filename) values(${file}) on conflict do nothing`.catch(()=>{});
    throw error;
  }
}
export async function removePng(product:string,id:string) {
  return sql.begin(async tx=>{
    await tx`select revision from colae.app_settings where id='main' for update`;
    await tx`delete from colae.pack_png where product_id=${product} and id=${id}::uuid`;
    return true;
  });
}
export async function packFiles(product:string,id:string,admin:boolean,email:string,thumb:boolean) {
  const allowed=admin?sql`true`:sql`exists(select 1 from colae.product_access a
    join colae.clients c on c.id=a.client_id join colae.products p on p.id=a.product_id
    where a.product_id=${product} and c.email=${email} and c.data->>'authorized'='true' and p.data->>'active'='true')`;
  if(!id)return sql`select id,name from colae.pack_png where product_id=${product} and ${allowed} order by created_at,id`;
  const rows=await sql`select name,storage_file,${sql(thumb?'thumb':'content')} as bytes from colae.pack_png
    where product_id=${product} and id=${id}::uuid and ${allowed}`;
  if(rows.length&&!thumb&&rows[0].storage_file)rows[0].bytes=await privateObject(rows[0].storage_file);
  return rows;
}

const visibleCategories=()=>sql`(c.id,c.data->>'name') not in (
        ('cat-bom-dia','Bom Dia & Rotina'),('cat-engajamento','Engajamento & CTA'),
        ('cat-vendas','Vendas & Agenda'),('cat-estetica','Estética & Mood'),('cat-fds','Fim de Semana'))
      or exists(select 1 from colae.stickers s where s.category_id=c.id and s.data->>'kind'='upload')`;
const visibleStickers=()=>sql`not (s.data->>'kind'='preset' and s.id ~ '^stk-(0[1-9]|1[0-9]|20)$')`;

import {createHash,randomBytes} from 'node:crypto';
import sharp from 'sharp';
const digest=(v:string)=>createHash('sha256').update(v).digest('hex');

export async function loginAllowed(key:string,limit:number){
  const [row]=await sql`insert into colae.login_windows as w values(${digest(key)},1,now())
    on conflict(fingerprint) do update set
    hits=case when w.started<now()-interval '10 minutes' then 1 else w.hits+1 end,
    started=case when w.started<now()-interval '10 minutes' then now() else w.started end
    returning hits`;
  return row.hits<=limit;
}

export async function signInClient(email:string,old:string){
  const token=randomBytes(32).toString('hex');
  return sql.begin(async tx=>{
    const [client]=await tx`update colae.clients set data=data || jsonb_build_object(
      'lastAccessAt',now(),'accessCount',coalesce((data->>'accessCount')::int,0)+1)
      where email=${email} and data->>'authorized'='true'
        and (id<>'cli-demo-1' or email<>'cliente@colae.com.br') returning id`;
    if(!client)return null;
    await tx`delete from colae.client_sessions where expires_at<=now() or digest=${digest(old)}`;
    await tx`delete from colae.login_windows where started<now()-interval '1 day'`;
    await tx`insert into colae.client_sessions values (${digest(token)},${client.id},now()+interval '30 days')`;
    return token;
  });
}
export async function endClientSession(token:string){
  await sql`delete from colae.client_sessions where digest=${digest(token)}`;
}
export async function sessionEmail(token:string){
  if(!token)return '';
  const [row]=await sql`select c.email from colae.client_sessions s join colae.clients c on c.id=s.client_id
    where s.digest=${digest(token)} and s.expires_at>now() and c.data->>'authorized'='true'`;
  return String(row?.email??'');
}
export async function publicSummary(){
  const [row]=await sql`select data->>'welcomeMessage' as message,
    (select count(*)::int from colae.categories c where ${visibleCategories()}) as categories,
    (select count(*)::int from colae.stickers s where ${visibleStickers()}) as stickers
    from colae.app_settings where id='main'`;
  return {accessMode:'restricted',welcomeMessage:row.message,categoryCount:row.categories,stickerCount:row.stickers};
}

export async function customerCatalog(email:string,homeOnly=false){
  const [row]=await sql`select jsonb_build_object('accessMode','restricted','welcomeMessage',data->>'welcomeMessage','guideVideo',data->>'guideVideo','gridDarkness',data->'gridDarkness') as settings,
    (select data from colae.banners where id='home') as banner,
    (select encode(t.content,'base64') from colae.banners b join colae.thumbnails t on t.filename='tiny-v1:'||(b.data->>'filename') where b.id='home') as tiny,
    ${homeOnly?sql``:sql`    (select json_agg(c.data::jsonb || jsonb_build_object('coverPreview',
      (select encode(t.content,'base64') from colae.thumbnails t
       where t.filename=c.data->>'coverFilename' and octet_length(t.content)<=16384))
      order by (c.data->>'order')::int) from colae.categories c where ${visibleCategories()}) as categories,
    (select json_agg(s.data order by s.data->>'createdAt' desc,s.id) from colae.stickers s where ${visibleStickers()}) as stickers,
    (select json_object_agg(id,copies) from colae.sticker_stats) as counts,
`}
    (select json_agg(json_build_object('id',p.id,'title',p.data->>'title','description',p.data->>'description',
      'tiny',(select encode(t.content,'base64') from colae.thumbnails t where t.filename='tiny-v1:'||(p.data->>'coverFilename')),'coverUrl',p.data->>'coverUrl','salesUrl',p.data->>'salesUrl','postCta',p.data->>'postCta','videoFile',p.data->>'videoFile','priceLabel',p.data->>'priceLabel',
      'accessType',p.data->>'accessType','linkedCategoryId',p.data->>'linkedCategoryId','order',p.data->'order',
      'unlocked',a.client_id is not null,'accessUrl',d.url) order by (p.data->>'order')::int)
      from colae.products p left join colae.product_access a on a.product_id=p.id
      and a.client_id=(select id from colae.clients where email=${email} and data->>'authorized'='true')
      left join colae.product_deliveries d on d.id=a.product_id where (p.data->>'active')::boolean) as products
    from colae.app_settings where id='main'`;
  const {title,subtitle,ctaLabel,imageUrl}=row.banner??{};
  return {lazy:homeOnly,settings:row.settings,homeBanner:{title,subtitle,ctaLabel,imageUrl,tiny:row.tiny},categories:row.categories??[],
    stickers:(row.stickers??[]).map((s:any)=>({...s,copyCount:row.counts?.[s.id]??0})),products:row.products??[]};
}
export async function categoryIndex(samples:boolean){
  const [row]=await sql`select ${categoryPreview(samples)} as categories`
  return {categories:row.categories??[]}
}
function categoryPreview(samples:boolean){
  return sql`(select json_agg(c.data::jsonb || jsonb_build_object('samples',
      case when nullif(c.data->>'coverUrl','') is null or (${samples}::boolean and lower(trim(c.data->>'name'))='frases') then
        (select json_agg(sample.data) from (select s.data from colae.stickers s
          where s.category_id=c.id and ${visibleStickers()}
          order by s.data->>'createdAt' desc,s.id limit 6) sample) end,
      'coverPreview',
      (select encode(t.content,'base64') from colae.thumbnails t
       where t.filename=c.data->>'coverFilename' and octet_length(t.content)<=16384))
      order by (c.data->>'order')::int) from colae.categories c where ${visibleCategories()})`
}
export async function stickerSubset(view:'category'|'search'|'favorites',value:string,ids:string[]){
  if(view==='favorites'&&!ids.length)return {stickers:[]}
  const filter=view==='category'?sql`s.category_id=${value}`:
    view==='search'?sql`strpos(lower(s.data->>'title'),lower(${value}::text))>0`:sql`s.id in ${sql(ids)}`
  const rows=await sql`select s.data,coalesce(t.copies,0) as copies from colae.stickers s
    left join colae.sticker_stats t on t.id=s.id where ${visibleStickers()} and ${filter}
    order by s.data->>'createdAt' desc,s.id`
  return {stickers:rows.map(r=>({...r.data,copyCount:r.copies}))}
}
export async function copyOne(id:string){
  const [row]=await sql`insert into colae.sticker_stats as t(id,copies)
    select id,1 from colae.stickers s where id=${id} and ${visibleStickers()}
    on conflict(id) do update set copies=t.copies+1 returning copies`;
  return row?.copies;
}
export async function mediaBytes(file:string,thumb:boolean,token:string,admin:boolean){
  if(!admin&&!token)return null;
  const auth=admin?sql`true`:sql`exists(select 1 from colae.client_sessions x join colae.clients c on c.id=x.client_id
    where x.digest=${digest(token)} and x.expires_at>now() and c.data->>'authorized'='true')`;
  const [row]=await sql`select ${thumb?sql`coalesce(t.content,m.content)`:sql`null::bytea`} as bytes,t.content is not null as ready
    from (select ${file}::text as filename) f left join colae.preview_media_cache m using(filename)
    left join colae.thumbnails t using(filename)
    where ${auth} and (exists(select 1 from colae.stickers s where data->>'filename'=f.filename and ${visibleStickers()})
      or exists(select 1 from colae.categories where data->>'coverFilename'=f.filename)
      or exists(select 1 from colae.banners where data->>'filename'=f.filename)
      or exists(select 1 from colae.products where data->>'coverFilename'=f.filename and (${admin} or (data->>'active')::boolean)))`;
  if(!row)return null;
  const bytes=row.bytes??await originalOrBackup(file);
  if(!bytes||!thumb||row.ready)return bytes;
  const small=await makeThumb(bytes);
  await saveThumb(file,small).catch(()=>{});
  return small;
}
const makeThumb=(bytes:Buffer)=>sharp(bytes).rotate().resize(320,320,{fit:'inside',withoutEnlargement:true}).webp({quality:80}).toBuffer();
async function saveThumb(file:string,bytes:Buffer){
  await sql`insert into colae.thumbnails values(${file},${bytes}) on conflict do nothing`;
}

// Only marketing art, never stickers or downloadable packs.
const coverPattern=/^(prod|banner)-[a-f0-9]{8}-[a-f0-9]\.(png|jpg|jpeg|webp|avif)$/i;
// Only active promotional artwork is eligible for shared caching.
export async function publicArtList(){
  const rows=await sql`select file from (
    select data->>'filename' as file,0 as kind,0 as rank from colae.banners where id='home'
    union all
    select data->>'coverFilename',1,(data->>'order')::int from colae.products where data->>'active'='true'
  ) art where file is not null order by kind,rank limit 4`
  return rows.map(r=>r.file).filter(f=>coverPattern.test(f))
}
async function variant(bytes:Buffer,width:number){
  const resized=await sharp(bytes,{limitInputPixels:40000000}).rotate()
    .resize({width,withoutEnlargement:true}).webp({quality:80}).toBuffer()
  return resized
}
export async function publicArt(file:string,width:number){
  if(!coverPattern.test(file)||![400,800].includes(width))return null
  const key='art-v2-'+width+':'+file
  const [row]=await sql`select (select content from colae.thumbnails where filename=${key}) as bytes
    where exists(select 1 from colae.products where data->>'active'='true' and data->>'coverFilename'=${file})
    or exists(select 1 from colae.banners where id='home' and data->>'filename'=${file})`
  if(!row)return null
  if(row.bytes)return row.bytes
  const [base]=await sql`select content from colae.thumbnails where filename=${'home-v1:'+file}`
  const result=await variant(base?.content??await prepareCover(file),width)
  await saveThumb(key,result).catch(()=>console.warn('Cover variant cache unavailable'))
  return result
}
const makingCovers=new Map<string,Promise<Buffer>>();
function prepareCover(file:string,source?:Buffer){
  const pending=makingCovers.get(file);
  if(pending)return pending;
  const task=(async()=>{
    const bytes=source??await originalOrBackup(file);
    const art=sharp(bytes,{limitInputPixels:40000000}).rotate();
    const [scaled,tiny]=await Promise.all([
      source && /\.webp$/i.test(file) ? bytes : art.clone().resize({height:1000,withoutEnlargement:true}).webp({quality:80}).toBuffer(),
      art.clone().resize(24,29,{fit:'inside',withoutEnlargement:true}).webp({quality:45}).toBuffer()
    ]);
    const optimized=scaled;
    await Promise.all([saveThumb('home-v1:'+file,optimized),saveThumb('tiny-v1:'+file,tiny),
      ...[400,800].map(async width=>saveThumb('art-v2-'+width+':'+file,await variant(optimized,width)))]).catch(()=>console.warn('Home cover cache unavailable'));
    return optimized;
  })().finally(()=>makingCovers.delete(file));
  makingCovers.set(file,task);
  return task;
}
export async function homeCover(file:string,token:string,admin:boolean){
  if(!coverPattern.test(file)||(!admin&&!token))return null;
  const auth=admin?sql`true`:sql`exists(select 1 from colae.client_sessions x join colae.clients c on c.id=x.client_id
    where x.digest=${digest(token)} and x.expires_at>now() and c.data->>'authorized'='true')`;
  const [row]=await sql`select (select content from colae.thumbnails where filename=${'home-v1:'+file}) as bytes
    where ${auth} and (exists(select 1 from colae.banners where id='home' and data->>'filename'=${file})
      or exists(select 1 from colae.products where data->>'coverFilename'=${file} and (${admin} or data->>'active'='true')))`;
  if(!row)return null;
  return row.bytes??prepareCover(file);
}

import {miniPng,mosaic} from './miniatures.js';

export async function smallPreview(id:string,category:boolean,token:string,admin:boolean){
  if(!admin&&!token)return null;
  const auth=admin?sql`true`:sql`exists(select 1 from colae.client_sessions x join colae.clients c on c.id=x.client_id
    where x.digest=${digest(token)} and x.expires_at>now() and c.data->>'authorized'='true')`;
  const filter=category?sql`s.category_id=${id}`:sql`s.data->>'filename'=${id}`;
  // Derive the cache key from the same ordered filenames as the catalog.
  const [row]=await sql`with chosen as (
    select s.data->>'filename' as file,s.data->>'createdAt' as created,s.id
    from colae.stickers s where ${auth} and ${filter} and ${visibleStickers()}
    order by created desc,s.id limit 6
  ), selection as (
    select array_agg(file order by created desc,id) as files from chosen
  )
  select files, t.content, k.filename as key from selection
  cross join lateral (select ${category?'grid-v1:':'mini-v1:'}::text || array_to_string(files,',') as filename) k
  left join colae.thumbnails t on t.filename=k.filename where files is not null`;
  if(!row||row.files.some((file:string)=>!file))return null;
  if(row.content)return row.content;
  const tiles=await sql`select filename,content from colae.thumbnails where filename in ${sql(row.files)}`;
  const sources:Buffer[]=row.files.map((file:string)=>tiles.find(t=>t.filename===file)?.content);
  if(sources.some(input=>!input))return null;
  const result=category?await mosaic(sources):await sharp(await miniPng(sources[0])).webp({quality:82}).toBuffer();
  await saveThumb(row.key,result).catch(()=>{});
  return result;
}

export async function promoUpload(jwt:string,file:string){
  const headers={apikey:publicKey,Authorization:'Bearer '+jwt,'Content-Type':'application/json'}
  const bucket='colae-promo'
  const check=await fetch(storage+'/bucket/'+bucket,{headers})
  if(!check.ok){
    const created=await fetch(storage+'/bucket',{method:'POST',headers,body:JSON.stringify({
      id:bucket,name:bucket,public:true,file_size_limit:50000000,allowed_mime_types:['video/mp4']
    })})
    if(!created.ok && !(await fetch(storage+'/bucket/'+bucket,{headers})).ok) throw Error('bucket')
  }
  const sign=await fetch(storage+'/object/upload/sign/'+bucket+'/'+file,{method:'POST',headers,body:'{}'})
  if(!sign.ok)throw Error('upload')
  const {url}=await sign.json()
  if(!url.startsWith('/object/upload/sign/'+bucket+'/'+file+'?'))throw Error('signature')
  return {file,url:storage+url,apikey:publicKey}
}

type AccessChange = {id:string;enabled:boolean}
export async function clientAccess(id:string,edit?:{version:string;changes:AccessChange[]}){
  return sql.begin(async tx=>{
    if(edit) await tx`select revision from colae.app_settings where id='main' for update`
    const [client]=await tx`select data from colae.clients where id=${id} for update`
    if(!client)return {status:404}
    const products=await tx`select p.id,p.data->>'title' title,p.data->>'active'='true' visible,
      a.client_id is not null enabled from colae.products p
      left join colae.product_access a on a.product_id=p.id and a.client_id=${id}
      order by (p.data->>'order')::int,p.id`
    const events=await tx`select data from colae.webhook_events where data->>'email'=${client.data.email} order by received_at desc`
    const manual:Record<string,string>={...client.data.manualGrants}
    const rows=[{id:'main',title:'Figurinhas',visible:true,enabled:!!client.data.authorized},...products].map(p=>{
      const history=events.map(e=>e.data).filter(e=>p.id==='main'?[mainId,'figurinhas-kiwify'].includes(e.productId):e.productId===p.id)
      const revoked=new Set(history.filter(e=>e.action==='revoke').map(e=>e.orderId))
      const order=history.find(e=>e.action==='grant'&&e.orderId&&!revoked.has(e.orderId))
      const stamp=manual[p.id]
      const origin=!p.enabled?'':stamp?'Manual':order?(order.orderId.startsWith('kiwify:')?'Kiwify':'Compra'):'Sem registro'
      return {id:p.id,title:p.title,enabled:p.enabled,visible:p.visible,origin,date:p.enabled?(stamp||order?.createdAt||null):null}
    })
    const version=digest(JSON.stringify([id,rows]))
    if(!edit)return {status:200,rows,version}
    if(version!==edit.version)return {status:409}
    const changes=edit.changes
    if(!Array.isArray(changes)||!changes.length||changes.length>rows.length||
       changes.some(c=>typeof c?.enabled!=='boolean'||!rows.some(p=>p.id===c.id))||
       new Set(changes.map(c=>c.id)).size!==changes.length)return {status:400}
    const now=new Date().toISOString()
    for(const change of changes){
      const key=change.id
      if(change.enabled)manual[key]=now
      else delete manual[key]
      if(key==='main'){
        client.data.authorized=change.enabled
        client.data.caktoManaged=false
        if(!change.enabled)await tx`delete from colae.client_sessions where client_id=${id}`
      }else if(change.enabled){
        await tx`insert into colae.product_access(product_id,client_id) values(${key},${id}) on conflict do nothing`
      }else{
        await tx`delete from colae.product_access where product_id=${key} and client_id=${id}`
      }
    }
    client.data.manualGrants=manual
    await tx`update colae.clients set data=${tx.json(client.data)} where id=${id}`
    await tx`update colae.app_settings set revision=revision+1 where id='main'`
    return {status:200}
  })
}

export async function renewAdmin(refresh:string,oldJwt:string){
  const response=await fetch(authUrl+'/token?grant_type=refresh_token',{
    method:'POST',headers:{apikey:publicKey,'Content-Type':'application/json'},
    body:JSON.stringify({refresh_token:refresh}),signal:AbortSignal.timeout(10000)
  })
  if(response.status===429||response.status>=500)throw Error('Auth temporarily unavailable')
  if(!response.ok)return null
  const {access_token,refresh_token}=await response.json()
  if(!access_token||!refresh_token||!await verifyAdmin(access_token))return null
  const claims=(jwt:string)=>JSON.parse(Buffer.from(jwt.split('.')[1],'base64url').toString())
  const prev=claims(oldJwt),next=claims(access_token)
  if(!prev.session_id||prev.session_id!==next.session_id||prev.sub!==next.sub)return null
  return {jwt:access_token as string,refresh:refresh_token as string}
}

import {gifProduct} from './src/gifProduct.js'
const gifAllowed=(admin:boolean,email:string)=>admin?sql`true`:sql`exists(
  select 1 from colae.product_access a join colae.clients c on c.id=a.client_id
  join colae.products p on p.id=a.product_id
  where a.product_id=${gifProduct} and c.email=${email} and c.data->>'authorized'='true' and p.data->>'active'='true')`
// Dimensions from the first WebP chunk, without reading the animation frames.
function gifDimensions(hex:string){
  const header=Buffer.from(hex,'hex')
  const kind=header.toString('ascii',12,16)
  if(header.length>=30){
    if(kind==='VP8X')return {width:1+header.readUIntLE(24,3),height:1+header.readUIntLE(27,3)}
    if(kind==='VP8 ')return {width:header.readUInt16LE(26)&16383,height:header.readUInt16LE(28)&16383}
    if(kind==='VP8L'){
      const bits=header.readUInt32LE(21)
      return {width:1+(bits&16383),height:1+((bits>>>14)&16383)}
    }
  }
  return {width:1,height:1}
}
export async function gifPage(admin:boolean,email:string,before:number){
  const [result]=await sql`select coalesce(json_agg(g order by g.id desc),'[]'::json) as items
    from (select id,name,encode(substring(preview from 1 for 30),'hex') as header from colae.gif_library where product_id=${gifProduct} and id<${before}
    order by id desc limit 21) g having ${gifAllowed(admin,email)}`
  if(!result)return null
  const items=result.items.slice(0,20).map(({header,id,name}:{header:string;id:number;name:string})=>({id,name,...gifDimensions(header)}))
  return {items,next:result.items.length>20?items[19].id:null}
}
export async function gifBytes(admin:boolean,email:string,id:number,preview:boolean){
  const [row]=await sql`select filename,${preview?sql`preview`:sql`null::bytea`} as bytes
    from colae.gif_library where product_id=${gifProduct} and id=${id} and ${gifAllowed(admin,email)}`
  if(!row)return null
  return preview?row.bytes:privateObject(row.filename)
}
async function eraseGif(filename:string,jwt:string){
  const res=await fetch(storage+'/object/colae-media',{method:'DELETE',
    headers:{apikey:publicKey,Authorization:'Bearer '+jwt,'Content-Type':'application/json'},
    body:JSON.stringify({prefixes:[filename]}),signal:AbortSignal.timeout(15000)})
  if(!res.ok)throw Error('Storage delete')
}
export async function addGif(name:string,bytes:Buffer,preview:Buffer,jwt:string){
  const checksum=createHash('sha256').update(bytes).digest('hex')
  const filename='gif-'+randomBytes(20).toString('hex')+'.gif'
  const upload=await fetch(storage+'/object/colae-media/'+filename,{method:'POST',
    headers:{apikey:publicKey,Authorization:'Bearer '+jwt,'Content-Type':'image/gif'},
    body:new Uint8Array(bytes),signal:AbortSignal.timeout(20000)})
  if(!upload.ok)throw Error('Storage upload')
  try{
    if(!(await privateObject(filename)).equals(bytes))throw Error('GIF integrity')
    await sql`insert into colae.gif_library(product_id,name,filename,checksum,preview)
      values(${gifProduct},${name},${filename},${checksum},${preview})`
  }catch(error){
    if((error as any).code==='23505'||(error as any).code==='23503'||(error as Error).message==='GIF integrity')
      await eraseGif(filename,jwt).catch(()=>{})
    throw error
  }
}
export async function deleteGif(id:number,jwt:string){
  const [row]=await sql`select filename from colae.gif_library where product_id=${gifProduct} and id=${id}`
  if(!row)return false
  await eraseGif(row.filename,jwt)
  await sql`delete from colae.gif_library where product_id=${gifProduct} and id=${id}`
  return true
}

export async function phraseClient(email:string){
  const [row]=await sql`select c.id from colae.product_access a join colae.clients c on c.id=a.client_id
    join colae.products p on p.id=a.product_id where a.product_id=${phraseProduct} and c.email=${email}
    and c.data->>'authorized'='true' and p.data->>'active'='true'`
  return row?.id as string|undefined
}
export async function phrasePage(client:string|null,before:number){
  const rows=await sql`select p.id,p.body,exists(select 1 from colae.phrase_copies x
    where x.phrase_id=p.id and x.client_id=${client}) copied,
    array(select pc.part::int from colae.phrase_part_copies pc
      where pc.phrase_id=p.id and pc.client_id=${client}) as parts
    from colae.phrases p
    where p.product_id=${phraseProduct} and p.id<${before} order by p.id desc limit 21`
  return {items:rows.slice(0,20),next:rows.length>20?rows[19].id:null}
}
export async function markPhrase(client:string,id:number,part?:number){
  if(part!==undefined){
    await sql`insert into colae.phrase_part_copies(client_id,phrase_id,part)
      select ${client},id,${part} from colae.phrases where product_id=${phraseProduct} and id=${id}
      on conflict do nothing`
    return
  }
  // Older tabs still copy the entire card.
  await sql`insert into colae.phrase_copies(client_id,phrase_id)
    select ${client},id from colae.phrases where product_id=${phraseProduct} and id=${id}
    on conflict do nothing`
}
export async function addPhrases(lines:string[]){
  await sql`insert into colae.phrases(product_id,body)
    select ${phraseProduct},entry from jsonb_array_elements_text(${JSON.stringify(lines)}::jsonb)
    with ordinality as input(entry,ord) order by ord desc`
}
export async function changePhrase(id:number,body:string|null){
  const rows=body===null
    ?await sql`delete from colae.phrases where product_id=${phraseProduct} and id=${id} returning id`
    :await sql`update colae.phrases set body=${body} where product_id=${phraseProduct} and id=${id} returning id`
  return rows.length>0
}
