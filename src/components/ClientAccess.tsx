import {useState,useRef,useEffect} from 'react'

type Row={id:string;title:string;enabled:boolean;visible:boolean;origin:string;date:string|null}
type Props={client:{id:string;email:string};token:string;close:()=>void;saved:()=>void}
export function ClientAccess({client,token,close,saved}:Props){
  const dialog=useRef<HTMLDialogElement>(null)
  const [rows,setRows]=useState<Row[]>([])
  const [version,setVersion]=useState('')
  const [changes,setChanges]=useState<Record<string,boolean>>({})
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const [reload,setReload]=useState(0)
  const url='/api/admin/clients/'+encodeURIComponent(client.id)+'/access'
  useEffect(()=>{
    const el=dialog.current!
    const before=document.body.style.overflow
    document.body.style.overflow='hidden'
    el.showModal()
    return ()=>{el.close();document.body.style.overflow=before}
  },[])
  useEffect(()=>{
    const controller=new AbortController()
    setError('');setVersion('');setRows([]);setChanges({})
    fetch(url,{headers:{Authorization:'Bearer '+token},signal:controller.signal})
      .then(r=>{if(!r.ok)throw Error();return r.json()})
      .then(data=>{if(!controller.signal.aborted){setRows(data.rows.filter((r:Row)=>r.id!=='main'));setVersion(data.version)}})
      .catch(()=>{if(!controller.signal.aborted)setError('Não foi possível carregar os acessos.')})
    return ()=>controller.abort()
  },[url,token,reload])
  const enabled=(r:Row)=>changes[r.id]??r.enabled
  function toggle(row:Row){
    const next={...changes}
    if(row.id in next)delete next[row.id]
    else next[row.id]=!row.enabled
    setChanges(next)
  }
  function all(value:boolean){
    setChanges(Object.fromEntries(rows.filter(r=>r.enabled!==value).map(r=>[r.id,value])))
  }
  async function save(){
    const updates=Object.entries(changes).map(([id,enabled])=>({id,enabled}))
    if(!updates.length||busy)return
    setBusy(true);setError('')
    try{
      const res=await fetch(url,{method:'PUT',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
        body:JSON.stringify({version,changes:updates})})
      if(res.status===409){setError('Os acessos mudaram. Recarregue antes de editar.');return}
      if(!res.ok)throw Error()
      saved()
    }catch{setError('Não foi possível confirmar as alterações. Recarregue para conferir.')}
    finally{setBusy(false)}
  }
  return <dialog ref={dialog} aria-labelledby="access-heading" onCancel={e=>{e.preventDefault();if(!busy)close()}}
    className="m-auto w-[94vw] max-w-xl max-h-[92dvh] rounded-2xl bg-white text-[#4A0D2E] shadow-xl backdrop:bg-black/55 p-0">
    <div className="flex flex-col max-h-[91dvh] text-sm">
      <header className="flex justify-between gap-2 p-4 border-b border-stone-200">
        <div className="min-w-0"><h2 id="access-heading" className="font-display font-bold text-lg">Gerenciar acessos</h2>
          <p className="break-all text-xs text-stone-600">{client.email}</p></div>
        <button type="button" disabled={busy} onClick={close} aria-label="Fechar" className="text-2xl size-10 shrink-0 rounded-full hover:bg-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F9412E]">×</button>
      </header>
      <fieldset disabled={busy} className="min-w-0 min-h-0 overflow-y-auto overscroll-contain px-4">
        {!rows.length&&!error&&<p className="py-5">{version?'Nenhum produto extra cadastrado.':'Carregando acessos…'}</p>}
        {!!rows.length&&<>
          <div className="flex gap-2 flex-wrap py-4 text-xs font-semibold">
            <button type="button" className="rounded-xl border p-3 text-emerald-800" onClick={()=>all(true)}>Liberar todos</button>
            <button type="button" className="rounded-xl border p-3 text-red-700" onClick={()=>all(false)}>Bloquear todos</button>
          </div>
          <p className="text-xs text-stone-600 pb-3">As alterações valem apenas para os produtos extras.</p>
          {rows.map(r=><div key={r.id} className="border-t border-stone-200 py-3">
            <div className="flex gap-2 items-center justify-between">
              <div className="min-w-0"><p className="font-semibold break-words">{r.title}{!r.visible?' · Oculto na Home':''}</p>
                <p className="text-xs text-stone-600 mt-1">{r.id in changes?(changes[r.id]?'Liberação manual pendente':'Bloqueio pendente'):r.origin}
                  {!(r.id in changes)&&r.date?' · '+new Date(r.date).toLocaleDateString('pt-BR'):''}</p>
              </div>
              <button type="button" role="switch" aria-checked={enabled(r)} aria-label={r.title} onClick={()=>toggle(r)}
                className={enabled(r)?'shrink-0 text-xs font-semibold bg-emerald-100 text-emerald-900 rounded-full px-3 py-3':'shrink-0 text-xs font-semibold bg-stone-100 text-stone-700 rounded-full px-3 py-3'}>
                {enabled(r)?'✓ Liberado':'Bloqueado'}
              </button>
            </div>
          </div>)}
        </>}
      </fieldset>
      <footer className="p-4 border-t border-stone-200 space-y-2">
        {error&&<p role="alert" className="text-red-700 text-xs">{error} <button className="underline" onClick={()=>setReload(n=>n+1)}>Recarregar</button></p>}
        <div className="flex justify-end gap-2">
          <button type="button" disabled={busy} className="p-2" onClick={close}>Cancelar</button>
          <button type="button" className="rounded-xl bg-[#F9412E] disabled:opacity-50 text-white px-4 py-3 font-semibold" onClick={save} disabled={busy||!!error||!Object.keys(changes).length}>{busy?'Salvando…':'Salvar alterações'}</button>
        </div>
      </footer>
    </div>
  </dialog>
}
