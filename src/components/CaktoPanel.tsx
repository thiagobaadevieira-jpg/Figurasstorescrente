import { useEffect, useState } from 'react';
import type { WebhookLog } from '../types';


export function CaktoPanel({token, logs, kiwi=false}: {token:string; logs:WebhookLog[]; kiwi?:boolean}) {
  const provider = kiwi ? 'kiwify' : 'cakto';
  const label = kiwi ? 'Kiwify' : 'Cakto';
  const url = 'https://colae-stories.vercel.app/api/'+provider+'/figurinhas';
  const [status,setStatus] = useState('Consultando configuração…');
  const [message,setMessage] = useState('');
  const recent = logs.filter(log => log.productId === 'figurinhas-'+provider);
  useEffect(() => {
    fetch('/api/admin/'+provider,{headers:{Authorization:'Bearer '+token}})
      .then(async r => {
        if (!r.ok) throw Error();
        setStatus((await r.json()).enabled ? 'Recebimento habilitado' : 'Recebimento inativo');
      }).catch(() => setStatus('Não foi possível consultar a configuração.'));
  },[token,provider]);
  async function simulate() {
    try {
      const r = await fetch('/api/admin/'+provider+'/simulate',{method:'POST',headers:{Authorization:'Bearer '+token}});
      if (!r.ok || !(await r.json()).ok) throw Error();
      setMessage('Venda simulada com sucesso. O acesso seria liberado. Nenhum cliente foi alterado.');
    } catch { setMessage('Falha na simulação. Confira a sessão administrativa.'); }
  }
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
    <p className="break-words">{kiwi ? <>Em Apps → Webhooks, copie o token. Na Vercel, configure <code>KIWIFY_FIGURINHAS_TOKEN</code> e o ID do produto em <code>KIWIFY_FIGURINHAS_PRODUCT_ID</code> em produção e publique a nova versão.</> : <>Use uma chave exclusiva para este webhook. Guarde a chave da Cakto na variável de produção <code>CAKTO_FIGURINHAS_SECRET</code> da Vercel e publique a nova versão.</>}</p>
    <button type="button" onClick={simulate} className="rounded-xl bg-[#FF4234] text-white font-semibold px-4 py-3">Simular venda sem alterar clientes</button>
    <p role="status">{message}</p>
    <h3 className="font-bold">Eventos recentes de Figurinhas</h3>
    {!recent.length && <p>Nenhum evento de Figurinhas entre os últimos 30 recebidos.</p>}
    {recent.map(log=><p className="break-words" key={log.id}>{new Date(log.createdAt).toLocaleString('pt-BR')} · {log.sourceEvent} · {log.email}</p>)}
  </section>;
}
