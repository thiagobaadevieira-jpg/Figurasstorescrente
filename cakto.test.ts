import assert from 'node:assert/strict';
import { parseSale, decide } from './cakto.js';
const payload = {secret:'demo',event:'purchase_approved',data:{id:'1',status:'paid',customer:{email:'A@example.invalid'}}};
const sale = parseSale(payload,'demo').sale!;
assert.equal(sale.email,'a@example.invalid');
assert.equal(parseSale(payload,'wrong').status,401);
assert.equal(parseSale(payload,'').status,503);
assert.equal(parseSale(payload,'demo','other').status,403);
assert.equal(parseSale({...payload,event:'pix_gerado'},'demo').status,204);
assert.equal(parseSale({...payload,data:{...payload.data,status:'pending'}},'demo').status,422);
const client = decide(sale,[]).client;
assert.equal(client.authorized,true);
assert.ok(decide(sale,[sale],client).ignored);
for(const event of ['refund','chargeback']){
  const cancel = parseSale({...payload,event},'demo').sale!;
  assert.equal(decide(cancel,[sale],client).client.authorized,false);
  assert.ok(decide(sale,[cancel],client).ignored);
  assert.equal(decide(cancel,[sale,{...sale,orderId:'2'}],client).client,undefined);
  assert.equal(decide(cancel,[sale],{authorized:true}).client,undefined);
  assert.ok(decide(cancel,[sale,cancel],client).ignored);
}
console.log('Cakto OK');
