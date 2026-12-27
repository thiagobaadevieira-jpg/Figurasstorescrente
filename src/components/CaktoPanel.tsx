import {KiwiReceipts} from './KiwiReceipts';
import { useEffect, useState, useRef } from 'react';
import type { WebhookLog } from '../types';


export function CaktoPanel({token, logs, kiwi=false, }: {token:string; logs:WebhookLog[]; kiwi?:boolean}) {
  const provider = kiwi ? 'kiwify' : 'cakto';
  const label = kiwi ? 'Kiwify' : 'Cakto';
  const dialog=useRef<HTMLDialogElement>(null);
  const name=kiwi?'Todos os produtos':'Figurinhas';
  const logId='logs-'+provider;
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
  const recent=logs.filter(log=>kiwi?(log.productId==='figurinhas-kiwify'||log.productId?.startsWith('prod-')):log.productId==='figurinhas-cakto');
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
        body:test?undefined:JSON.stringify({token:secret.trim(),product:kiwi?undefined:product.trim(),active})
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
    <h2 className="font-display font-bold text-lg">{kiwi?'Integração Kiwify':'Webhook de Figurinhas — Cakto'}</h2>
    <p className="font-semibold">{status}</p>
    <p>{kiwi?'Na Kiwify, selecione “Todos os produtos” e marque compra aprovada, reembolso e chargeback. Informe cada ID em Home & Produtos. Produtos sem cadastro serão ignorados.':'Na Cakto, selecione Figurinhas e marque compra aprovada, reembolso e chargeback.'}</p>
    <div className="flex flex-wrap gap-2">
      <input aria-label="URL de produção" readOnly value={url} onFocus={e=>e.target.select()}
        className="flex-1 min-w-0 w-full rounded-xl border p-3"/>
      <button type="button" className="rounded-xl border px-4 py-2 font-semibold"
        onClick={()=>navigator.clipboard.writeText(url).then(()=>setMessage('URL copiada.')).catch(()=>setMessage('Selecione a URL e copie manualmente.'))}>Copiar URL</button>
    </div>
    {saved && <form autoComplete="off" onSubmit={e=>{e.preventDefault();void run(false)}}>
      <fieldset disabled={busy} className="space-y-4 disabled:opacity-60">
        <div className="grid gap-4 ">
          <label className="grid gap-2">{kiwi?'Token da Kiwify':'Chave secreta da Cakto'}
            <input className="min-w-0 rounded-xl border p-3" type="password" autoComplete="new-password"
              maxLength={1024} required={!saved.configured} value={secret} onChange={e=>setSecret(e.target.value)}
              placeholder={saved.configured?'Salvo · deixe vazio para manter':'Cole a chave do webhook'}/>
          </label>
          {!kiwi && <label className="grid gap-2">ID do produto{!kiwi && ' (opcional)'}
            <input className="min-w-0 rounded-xl border p-3" required={kiwi} maxLength={200}
              value={product} onChange={e=>setProduct(e.target.value)} placeholder="Cole o ID do produto"/>
          </label>}
        </div>
        <label className="flex items-center gap-2"><input type="checkbox" checked={active}
          onChange={e=>setActive(e.target.checked)}/>Receber eventos da {label}</label>
        <div className="flex flex-wrap gap-3">
          <button type="submit" className="rounded-xl bg-[#FF4234] text-white font-semibold px-4 py-3">Salvar configuração</button>
          <button type="button" disabled={!saved.configured || !!secret || saved.product!==product || saved.active!==active}
            className="rounded-xl border px-4 py-3 disabled:opacity-50" onClick={()=>run(true)}>Testar integração</button>
          <button type="button" aria-expanded={showLogs} aria-controls={logId} aria-haspopup="dialog"
            className="rounded-xl border px-4 py-3 aria-expanded:bg-[#4A0D2E] aria-expanded:text-white"
            onClick={()=>{dialog.current?.showModal();setShowLogs(true)}}>Logs</button>
        </div>
      </fieldset>
    </form>}
    <p role="status">{message}</p>
    <dialog ref={dialog} id={logId} aria-label={'Logs de '+name} onClose={()=>setShowLogs(false)}
      onClick={e=>{if(e.target===e.currentTarget)e.currentTarget.close()}}
      className="fixed inset-0 m-auto w-[92vw] max-w-xl max-h-[85dvh] rounded-2xl bg-white text-[#4A0D2E] shadow-xl backdrop:bg-black/50 p-0 overflow-auto overscroll-contain">
      <div className="px-5 pb-5 space-y-3">
        <div className="sticky top-0 flex items-center justify-between gap-3 bg-white py-3">
          <h2 className="font-bold text-lg break-words min-w-0">Logs · {name}</h2>
          <button type="button" aria-label="Fechar logs" className="rounded-full text-2xl w-10 h-10 shrink-0 hover:bg-stone-100" onClick={()=>dialog.current?.close()}>×</button>
        </div>
    {showLogs && kiwi && <KiwiReceipts token={token} endpoint={endpoint} />}
    <h3 className="font-bold">Eventos recentes de {name}</h3>
    {!recent.length && <p>Nenhum evento de {name} entre os últimos 30 recebidos.</p>}
    {showLogs && recent.map(log=><p className="break-words" key={log.id}>{new Date(log.createdAt).toLocaleString('pt-BR')} · {log.productTitle} · {log.sourceEvent} · {log.email}</p>)}
    </div>
    </dialog>
  </section>;
}
