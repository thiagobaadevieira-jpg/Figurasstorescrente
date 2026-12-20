import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import express from 'express';
import {once} from 'node:events';
import {registerKiwi,simulateKiwi} from './kiwify.js';
import {decide} from './cakto.js';
process.env.KIWIFY_FIGURINHAS_TOKEN='test';
process.env.KIWIFY_FIGURINHAS_PRODUCT_ID='demo';
const app=express();
let client:any;
const receipts:{status:number;outcome:string}[]=[];
const history:ReturnType<typeof simulateKiwi>[]=[];
registerKiwi(app,async()=>({token:'test',product:'demo',active:true}),async sale=>{
  const result=decide(sale,history,client);
  if(!result.ignored) history.push(sale);
  if(result.client) client=result.client;
  if(result.ignored)return 'ignored';
},async(status,outcome)=>{receipts.push({status,outcome})});
const packs:string[]=[];
registerKiwi(app,async scope=>({token:'secret-'+scope,product:'sku-'+scope,active:true}),
  async sale=>{packs.push(sale.productId+':'+sale.action)},async()=>{},true);
app.use(express.json());
const server=app.listen(0,'127.0.0.1');
await once(server,'listening');
async function send(changes={},key='test',path='figurinhas'){
  const body=JSON.stringify({Product:{product_id:'demo'},Customer:{email:'A@example.invalid'},
    order_id:'one',order_status:'paid',webhook_event_type:'order_approved',...changes},null,2);
  const signature=createHmac('sha1',key).update(body).digest('hex');
  return (await fetch('http://127.0.0.1:'+(server.address() as any).port+'/api/kiwify/'+path+'?signature='+signature,
    {method:'POST',headers:{'content-type':'application/json'},body})).status;
}
try {
  assert.equal(await send({},'invalid'),401);
  assert.equal(await send({Product:{product_id:'other'}}),403);
  assert.equal(await send({webhook_event_type:'pix_created'}),204);
  assert.equal(await send({order_status:'waiting_payment'}),422);
  assert.equal(history.length,0);
  assert.equal(await send(),200);
  assert.equal(client.authorized,true);
  assert.equal(await send(),200);
  assert.equal(history.length,1);
  assert.equal(await send({order_id:'two'}),200);
  assert.equal(await send({webhook_event_type:'order_refunded',order_status:'refunded'}),200);
  assert.equal(client.authorized,true);
  assert.equal(await send({order_id:'two',webhook_event_type:'chargeback',order_status:'chargedback'}),200);
  assert.equal(client.authorized,false);
  await send();
  assert.equal(client.authorized,false);
  assert.equal(decide(simulateKiwi(),[]).client.authorized,true);
  assert.deepEqual(receipts.slice(0,6).map(r=>r.status),[401,403,204,422,200,200]);
  assert.match(receipts[5].outcome,/repetido/);
  assert.ok(!JSON.stringify(receipts).includes('@'));
  const before=history.length;
  const boleto={webhook_event_type:'billet_created',order_status:'waiting_payment'};
  assert.equal(await send({...boleto,Product:{product_id:'fake'}}),403);
  assert.match(receipts.at(-1)!.outcome,/Boleto gerado.*diferente/);
  assert.equal(await send({...boleto,Product:{}}),403);
  assert.match(receipts.at(-1)!.outcome,/Boleto gerado.*ausente/);
  assert.equal(await send(boleto),204);
  assert.match(receipts.at(-1)!.outcome,/Boleto gerado.*Recebido/);
  assert.equal(await send(boleto,'wrong'),401);
  assert.ok(!receipts.at(-1)!.outcome.includes('Boleto'));
  assert.equal(history.length,before);
  assert.equal(client.authorized,false);
  const id='prod-abcd1234';
  const sku={Product:{product_id:'sku-'+id}};
  const route='products/'+id;
  assert.equal(await send(sku,'secret-'+id,route),200);
  assert.equal(await send({...sku,order_id:'other',is_order_bump:true},'secret-'+id,route),200);
  assert.equal(await send(sku,'secret-prod-00000000','products/prod-00000000'),403);
  assert.equal(await send(sku,'invalid',route),401);
  assert.equal(await send({...sku,webhook_event_type:'order_refunded'},'secret-'+id,route),200);
  assert.deepEqual(packs,[id+':grant',id+':grant',id+':revoke']);
  console.log('Kiwify HTTP OK');
} finally {server.close()}
