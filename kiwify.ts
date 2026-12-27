import {createHmac, randomUUID, timingSafeEqual} from 'node:crypto';
import express from 'express';

export const kiwiId = 'figurinhas-kiwify';

const names = new Map([
  ['billet_created','Boleto gerado'],['boleto_gerado','Boleto gerado'],['boleto_created','Boleto gerado'],
  ['pix_created','Pix gerado'],['pix_gerado','Pix gerado'],['order_approved','Compra aprovada'],
  ['order_refunded','Reembolso'],['order_rejected','Compra recusada'],['order_refused','Compra recusada'],
  ['chargeback','Chargeback'],['order_chargeback','Chargeback'],['cart_abandoned','Carrinho abandonado'],
  ['subscription_canceled','Assinatura cancelada']
]);

export function parseKiwi(raw: Buffer, signature: unknown, token: string, product: string | null) {
  if (!token || product==='') return {status:503};
  if (!Buffer.isBuffer(raw) || typeof signature !== 'string' || !/^[a-f0-9]{40}$/i.test(signature))
    return {status:401};
  const expected = createHmac('sha1', token).update(raw).digest();
  if (!timingSafeEqual(expected, Buffer.from(signature,'hex'))) return {status:401};
  let body;
  try { body = JSON.parse(raw.toString('utf8')); } catch { return {status:400}; }
  const event = body?.webhook_event_type;
  const label = names.get(event) ?? 'Evento não identificado';
  const received = body?.Product?.product_id;
  if (typeof received!=='string'||!received.trim()||received.length>200||(product!==null && received !== product)) return {status:403,label,missing:!received};
  const grant = event === 'order_approved';
  if (!grant && !['order_refunded','chargeback','order_chargeback'].includes(event)) return {status:204,label};
  if (grant && body.order_status !== 'paid') return {status:422,label};
  const email = typeof body.Customer?.email === 'string' ? body.Customer.email.trim().toLowerCase() : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 ||
      typeof body.order_id !== 'string' || !body.order_id.trim() || body.order_id.length > 150)
    return {status:422,label};
  return {status:200, received, sale:{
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

export function registerKiwi(app:express.Express, config:(scope:string)=>Promise<{token:string,product:string,active:boolean}|null>,
  save:(sale:ReturnType<typeof simulateKiwi>,externalId:string)=>Promise<void|string>,
  log:(status:number,outcome:string,scope:string)=>Promise<void>) {
  const raw=express.raw({type:'application/json',limit:'256kb',inflate:false});
  app.post('/api/kiwify/figurinhas',(req,res)=>{
    const scope='kiwify';
    res.setHeader('Cache-Control','no-store');
    async function finish(status:number, outcome:string) {
      try { await log(status,outcome,scope); }
      catch { console.warn('Falha ao registrar recebimento Kiwify',status); }
      if(status===200) return res.json({ok:true});
      return res.sendStatus(status);
    }
    raw(req,res,async error=>{
      if(error) return finish(error.status===413?413:400,'Corpo inválido ou acima do limite');
      if(!Buffer.isBuffer(req.body)) return finish(415,'Esperado conteúdo JSON');
      const settings=await config(scope).catch(()=>null);
      if(!settings?.active) return finish(503,'Integração inativa ou configuração indisponível');
      const result=parseKiwi(req.body,req.query.signature,settings.token,null);
      if(!result.sale) {
        const reasons:Record<number,string>={
          204:'Recebido sem alterar o acesso',
          400:'JSON inválido',
          401:req.query.signature?'Assinatura inválida. Confira o token':'Assinatura ausente',
          403:result.missing?'ID do produto ausente. Acesso inalterado':'ID do produto diferente. Acesso inalterado',
          422:'Pedido, e-mail ou status de pagamento inválido',
          503:'Configuração incompleta'
        };
        return finish(result.status,(result.label ? result.label+' · ' : '')+(reasons[result.status]??'Evento recusado'));
      }
      try {
        const outcome=await save(result.sale,result.received);
        if(outcome==='unmapped')return finish(200,'Produto não cadastrado · ignorado');
        return finish(200,result.sale.productTitle.slice(0,50)+' · '+(names.get(result.sale.sourceEvent)??'Evento')+' · '+(outcome==='ignored'?'Evento repetido ou fora de ordem':'Evento processado'));
      } catch { return finish(503,'Falha ao registrar a compra'); }
    });
  });
}
