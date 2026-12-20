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
export async function authenticate(email:string,password:string){
  const response=await fetch(authUrl+'/token?grant_type=password',{
    method:'POST',headers:{apikey:'sb_publishable_VrrAq99zIneXjqqmJS1grw_oNJl_CZB','Content-Type':'application/json'},
    body:JSON.stringify({email,password}),signal:AbortSignal.timeout(10000)})
  if(!response.ok) return false
  const {user,access_token,expires_in}=await response.json()
  const roles=await sql`select user_id from colae.admin_roles where user_id=${user.id}`
  return roles.length===1 ? {jwt:access_token as string,expires:Date.now()+expires_in*1000} : false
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
  const [row]=await sql`select revision,data as settings,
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
    (select jsonb_agg(p.data || jsonb_build_object('accessUrl',d.url,'webhookSecret',w.secret,
       'unlockedEmails',coalesce((select jsonb_agg(c.email) from colae.product_access a join colae.clients c on a.client_id=c.id where a.product_id=p.id),'[]'::jsonb)) order by (p.data->>'order')::int)
     from colae.products p join colae.product_deliveries d using(id) join colae.webhook_secrets w using(id)) as products,
    (select jsonb_agg(data order by received_at desc) from (select * from colae.webhook_events order by received_at desc limit 30) recent) as logs
    from colae.app_settings where id='main'`
  if(!row) throw Error('Configuração do Colaê ausente no Supabase')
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
        await tx`insert into ${table}(id,data) values (${id},${tx.json(data)}) on conflict(id) do update set data=excluded.data`
        if(name==='stickers') await tx`insert into colae.sticker_stats values(${id},${copyCount}) on conflict(id) do update set copies=excluded.copies`
        if(name==='products'){
          if(data.active && !accessUrl && !((await tx`select id from colae.pack_png where product_id=${id} limit 1`).length))
            throw Error('Pack vazio');
          await tx`insert into colae.product_deliveries values(${id},${accessUrl}) on conflict(id) do update set url=excluded.url`
          await tx`insert into colae.webhook_secrets values(${id},${webhookSecret}) on conflict(id) do update set secret=excluded.secret`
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
    if(process.env.VERCEL) await cacheMedia(file,fs.readFileSync(path))
  }
}
const publicKey='sb_publishable_VrrAq99zIneXjqqmJS1grw_oNJl_CZB'
export async function verifyAdmin(jwt:string){
  if(jwt.length>8192 || jwt.split('.').length!==3) return false
  const resp=await fetch(authUrl+'/user',{headers:{apikey:publicKey,Authorization:'Bearer '+jwt},signal:AbortSignal.timeout(5000)})
  if(!resp.ok) return false
  const user=await resp.json()
  const sid=JSON.parse(Buffer.from(jwt.split('.')[1],'base64url').toString()).session_id
  return !!sid && (await sql`select 1 where colae.is_live_admin(${user.id}::uuid,${sid}::uuid)`).length===1
}
export async function signOut(jwt:string){
  return (await fetch(authUrl+'/logout?scope=local',{method:'POST',headers:{apikey:publicKey,Authorization:'Bearer '+jwt},signal:AbortSignal.timeout(5000)})).ok
}
export async function downloadMedia(file:string){
  const [row]=await sql`select content from colae.preview_media_cache where filename=${file}`
  if(row) return Buffer.from(row.content)
  const key=process.env.SUPABASE_SECRET_KEY
  if(!key) throw Error('Missing storage configuration')
  const response=await fetch(storage+'/object/authenticated/colae-media/'+encodeURIComponent(file),{headers:{apikey:key},signal:AbortSignal.timeout(12000)})
  if(response.status===404) return null
  if(!response.ok) throw Error('Storage unavailable')
  return Buffer.from(await response.arrayBuffer())
}

export async function cacheMedia(file:string,bytes:Buffer){
  await sql.begin(async tx=>{
    await tx`delete from colae.preview_media_cache where filename=${file}`
    await tx`insert into colae.preview_media_cache(filename,content) values (${file},${bytes})`
  })
}

// nextval is never rolled back or reused, even if an upload fails.
export async function reserveStickerIds(count:number):Promise<string[]>{
  if(!Number.isSafeInteger(count) || count<1 || count>30) throw Error('Invalid batch size')
  const rows=await sql`select nextval('colae.sticker_number_seq')::text as id from generate_series(1,${count}::int)`
  return rows.map(row=>String(row.id))
}

import {decide, mainId, parseSale} from './cakto.js';

export async function recordSale(sale: NonNullable<ReturnType<typeof parseSale>['sale']>) {
  return await sql.begin(async tx => {
    // Serialize with the editor and invalidate snapshots taken before this sale.
    const [lock] = await tx`select revision from colae.app_settings where id='main' for update`;
    if (!lock) throw Error('Configuração ausente');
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
      }else if(client && history.some(h=>h.orderId===sale.orderId)){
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
  const [row] = await sql`select * from colae.read_integration(${p})`;
  if(p.startsWith('prod-')){
    const [item]=await sql`select data from colae.products where id=${p}`;
    if(!item)return {token:'',product:'',active:false,stored:false};
    return {token:String(row?.token??''),product:String(row?.product??item.data.kiwiId??''),stored:!!row,active:!!row?.active};
  }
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
export async function receipts(scope='kiwify') {
  return sql`select slot,received_at,status,outcome from colae.kiwify_receipts where scope=${scope} order by received_at desc limit 30`;
}

export async function ownedProducts(email:string) {
  const rows=await sql`select a.product_id from colae.product_access a
    join colae.clients c on c.id=a.client_id join colae.products p on p.id=a.product_id
    where c.email=${email} and c.data->>'authorized'='true' and p.data->>'active'='true'`;
  return rows.map(r=>r.product_id);
}

export async function addPng(product:string,name:string,content:Buffer,thumb:Buffer) {
  await sql`insert into colae.pack_png(product_id,name,content,thumb) values(${product},${name},${content},${thumb})`;
}
export async function removePng(product:string,id:string) {
  return sql.begin(async tx=>{
    await tx`select revision from colae.app_settings where id='main' for update`;
    const [p]=await tx`select data from colae.products where id=${product}`;
    if(p?.data.active && (await tx`select id from colae.pack_png where product_id=${product} limit 2`).length<2)return false;
    await tx`delete from colae.pack_png where product_id=${product} and id=${id}::uuid`;
    return true;
  });
}
export async function packFiles(product:string,id:string,admin:boolean,email:string,thumb:boolean) {
  const allowed=admin?sql`true`:sql`exists(select 1 from colae.product_access a
    join colae.clients c on c.id=a.client_id join colae.products p on p.id=a.product_id
    where a.product_id=${product} and c.email=${email} and c.data->>'authorized'='true' and p.data->>'active'='true')`;
  if(!id)return sql`select id,name from colae.pack_png where product_id=${product} and ${allowed} order by created_at,id`;
  return sql`select name,${sql(thumb?'thumb':'content')} as bytes from colae.pack_png
    where product_id=${product} and id=${id}::uuid and ${allowed}`;
}
