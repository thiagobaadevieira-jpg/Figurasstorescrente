import {useState,useEffect,useCallback,useRef} from 'react';

type Receipt={slot:number;received_at:string;status:number;outcome:string};

export function KiwiReceipts({token,endpoint}:{token:string;endpoint:string}) {
  const [items,setItems]=useState<Receipt[]>([]);
  const [updated,setUpdated]=useState('');
  const [failed,setFailed]=useState(false);
  const pending=useRef<AbortController|null>(null);
  const refresh=useCallback(async()=>{
    if(pending.current) return;
    const controller=new AbortController();
    pending.current=controller;
    try {
      const response=await fetch(endpoint+'/receipts',{
        headers:{Authorization:'Bearer '+token},cache:'no-store',signal:controller.signal
      });
      if(!response.ok) throw Error();
      const rows=await response.json();
      if(!Array.isArray(rows)) throw Error();
      setItems(rows);
      setUpdated(new Date().toLocaleTimeString('pt-BR'));
      setFailed(false);
    } catch {if(!controller.signal.aborted)setFailed(true);}
    finally {if(pending.current===controller)pending.current=null;}
  },[token,endpoint]);
  useEffect(()=>{
    const check=()=>{if(!document.hidden)void refresh()};
    check();
    const timer=setInterval(check,5000);
    document.addEventListener('visibilitychange',check);
    return ()=>{
      clearInterval(timer);
      document.removeEventListener('visibilitychange',check);
      pending.current?.abort();pending.current=null;
    };
  },[refresh]);
  return <div className="space-y-2 border-t pt-4">
    <div className="flex items-center justify-between gap-2">
      <h3 className="font-bold">Recebimentos da Kiwify</h3>
      <button type="button" onClick={()=>void refresh()} className="rounded-xl border px-3 py-2">Atualizar</button>
    </div>
    <p>Envie o teste pelo painel da Kiwify. O teste pode usar um ID fictício. Boleto e Pix gerados não liberam acesso.</p>
    <p className="text-xs">{failed?'Falha ao consultar. Confira sua sessão.':updated?'Atualizado às '+updated+' · Atualização a cada 5 s':'Consultando…'}</p>
    {updated&&!failed&&!items.length&&<p>Aguardando a primeira chamada.</p>}
    <ol className="max-h-64 overflow-auto divide-y">
      {items.map(row=><li key={row.slot} className="py-2">
        <div className="flex flex-wrap gap-2 text-xs">
          <strong className={row.status<300?'text-green-700':'text-amber-800'}>HTTP {row.status}</strong>
          {new Date(row.received_at).toLocaleString('pt-BR')}
        </div>
        {row.outcome}
      </li>)}
    </ol>
  </div>;
}
