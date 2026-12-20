import {KiwiReceipts} from './KiwiReceipts';
import { useEffect, useState } from 'react';
import type { WebhookLog } from '../types';


export function CaktoPanel({token, logs, kiwi=false}: {token:string; logs:WebhookLog[]; kiwi?:boolean}) {
  const provider = kiwi ? 'kiwify' : 'cakto';
  const label = kiwi ? 'Kiwify' : 'Cakto';
  const url = 'https://colae-stories.vercel.app/api/'+provider+'/figurinhas';
  const [showLogs,setShowLogs]=useState(false);
  const [secret,setSecret]=useState('');
  const [product,setProduct]=useState('');
  const [active,setActive]=useState(true);
  const [busy,setBusy]=useState(false);
  const [saved,setSaved]=useState<{configured:boolean;active:boolean;product:string}>();
  const [error,setError]=useState(false);
  const [message,setMessage]=useState('');
  const endpoint='/api/admin/'+provider;
  const recent=logs.filter(log=>log.productId==='figurinhas-'+provider);
  useEffect(()=>{
    const controller=new AbortController();
    fetch(endpoint,{headers:{Authorization:'Bearer '+token},signal:controller.signal})
      .then(async r=>{
        if(!r.ok) throw Error();
        const data=await r.json();
        setSaved(data); setProduct(data.product); setActive(!data.configured||data.active);
      }).catch(()=>{if(!controller.signal.aborted)setError(true)});
    return ()=>controller.abort();
  },[endpoint,token]);
  async function run(test:boolean) {
    setBusy(true); setMessage('');
    try {
      const r=await fetch(endpoint+(test?'/simulate':''),{
        method:test?'POST':'PUT',
        headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
        body:test?undefined:JSON.stringify({token:secret.trim(),product:product.trim(),active})
      });
      if(!r.ok || !(await r.json()).ok) throw Error();
      if(test) setMessage('Simulação interna aprovada. Para validar o envio real, teste também na '+label+'. Nenhum cliente foi alterado.');
      else {
        setSaved({configured:true,active,product:product.trim()});
        setSecret('');setProduct(product.trim());setMessage('Configuração salva.');
      }
    } catch {setMessage('Não foi possível '+(test?'simular a venda':'salvar')+'. Confira os dados e sua sessão.');}
    finally {setBusy(false);}
  }
  const status=error?'Configuração indisponível':!saved?'Consultando…':saved.active?'Ativo':'Inativo';
  return <section className="rounded-2xl bg-white border border-[#4A0D2E]/10 p-5 sm:p-6 space-y-4 text-sm text-[#4A0D2E]">
    <h2 className="font-display font-bold text-lg">Webhook de Figurinhas — {label}</h2>
    <p className="font-semibold">{status}</p>
    <p>Na {label}, selecione apenas Figurinhas e marque compra aprovada, reembolso e chargeback.</p>
    <div className="flex flex-wrap gap-2">
      <input aria-label="URL de produção" readOnly value={url} onFocus={e=>e.target.select()}
        className="flex-1 min-w-0 w-full rounded-xl border p-3"/>
      <button type="button" className="rounded-xl border px-4 py-2 font-semibold"
        onClick={()=>navigator.clipboard.writeText(url).then(()=>setMessage('URL copiada.')).catch(()=>setMessage('Selecione a URL e copie manualmente.'))}>Copiar URL</button>
    </div>
    {saved && <form autoComplete="off" onSubmit={e=>{e.preventDefault();void run(false)}}>
      <fieldset disabled={busy} className="space-y-4 disabled:opacity-60">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="grid gap-2">{kiwi?'Token da Kiwify':'Chave secreta da Cakto'}
            <input className="min-w-0 rounded-xl border p-3" type="password" autoComplete="new-password"
              maxLength={1024} required={!saved.configured} value={secret} onChange={e=>setSecret(e.target.value)}
              placeholder={saved.configured?'Salvo · deixe vazio para manter':'Cole a chave do webhook'}/>
          </label>
          <label className="grid gap-2">ID do produto{!kiwi && ' (opcional)'}
            <input className="min-w-0 rounded-xl border p-3" required={kiwi} maxLength={200}
              value={product} onChange={e=>setProduct(e.target.value)} placeholder="Cole o ID do produto"/>
          </label>
        </div>
        <label className="flex items-center gap-2"><input type="checkbox" checked={active}
          onChange={e=>setActive(e.target.checked)}/>Receber eventos da {label}</label>
        <div className="flex flex-wrap gap-3">
          <button type="submit" className="rounded-xl bg-[#FF4234] text-white font-semibold px-4 py-3">Salvar configuração</button>
          <button type="button" disabled={!saved.configured || !!secret || saved.product!==product || saved.active!==active}
            className="rounded-xl border px-4 py-3 disabled:opacity-50" onClick={()=>run(true)}>Testar integração</button>
          <button type="button" aria-expanded={showLogs} aria-controls="kiwify-logs"
            className="rounded-xl border px-4 py-3 aria-expanded:bg-[#4A0D2E] aria-expanded:text-white"
            onClick={()=>setShowLogs(open=>!open)}>Logs</button>
        </div>
      </fieldset>
    </form>}
    <p role="status">{message}</p>
    <div id="kiwify-logs" hidden={!showLogs} className="space-y-3">
    {showLogs && kiwi && <KiwiReceipts token={token} />}
    <h3 className="font-bold">Eventos recentes de Figurinhas</h3>
    {!recent.length && <p>Nenhum evento de Figurinhas entre os últimos 30 recebidos.</p>}
    {showLogs && recent.map(log=><p className="break-words" key={log.id}>{new Date(log.createdAt).toLocaleString('pt-BR')} · {log.sourceEvent} · {log.email}</p>)}
    </div>
  </section>;
}
