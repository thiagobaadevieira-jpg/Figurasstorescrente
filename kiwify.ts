import {createHmac, randomUUID, timingSafeEqual} from 'node:crypto';
import express from 'express';

export const kiwiId = 'figurinhas-kiwify';

export function parseKiwi(raw: Buffer, signature: unknown, token: string, product: string) {
  if (!token || !product) return {status:503};
  if (!Buffer.isBuffer(raw) || typeof signature !== 'string' || !/^[a-f0-9]{40}$/i.test(signature))
    return {status:401};
  const expected = createHmac('sha1', token).update(raw).digest();
  if (!timingSafeEqual(expected, Buffer.from(signature,'hex'))) return {status:401};
  let body;
  try { body = JSON.parse(raw.toString('utf8')); } catch { return {status:400}; }
  if (body?.Product?.product_id !== product) return {status:403};
  const event = body.webhook_event_type;
  const grant = event === 'order_approved';
  if (!grant && !['order_refunded','chargeback','order_chargeback'].includes(event)) return {status:204};
  if (grant && body.order_status !== 'paid') return {status:422};
  const email = typeof body.Customer?.email === 'string' ? body.Customer.email.trim().toLowerCase() : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 ||
      typeof body.order_id !== 'string' || !body.order_id.trim() || body.order_id.length > 150)
    return {status:422};
  return {status:200, sale:{
    id:'whl-'+randomUUID(), productId:kiwiId, productTitle:'Figurinhas para Stories · Kiwify',
    orderId:'kiwify:'+body.order_id.trim(), email, action:grant?'grant':'revoke',
    sourceEvent:String(event), createdAt:new Date().toISOString()
  }};
}

export function simulateKiwi(token='demo',product='demo') {
  const raw = Buffer.from(JSON.stringify({Product:{product_id:product},Customer:{email:'teste@example.invalid'},
    order_id:'demo',order_status:'paid',webhook_event_type:'order_approved'}));
  return parseKiwi(raw,createHmac('sha1',token).update(raw).digest('hex'),token,product).sale!;
}

export function registerKiwi(app:express.Express, config:()=>Promise<{token:string,product:string,active:boolean}|null>,
  save:(sale:ReturnType<typeof simulateKiwi>)=>Promise<void>) {
  app.post('/api/kiwify/figurinhas',express.raw({type:'application/json',limit:'256kb',inflate:false}),async(req,res)=>{
    res.setHeader('Cache-Control','no-store');
    const settings=await config().catch(()=>null);
    if (!settings?.active) return res.sendStatus(503);
    const result=parseKiwi(req.body,req.query.signature,settings.token,settings.product);
    if (!result.sale) return res.sendStatus(result.status);
    try { await save(result.sale); res.json({ok:true}); }
    catch { res.sendStatus(503); }
  });
}
