import {useEffect,useLayoutEffect,useRef,useState,type ReactNode} from 'react'
import {Check,ArrowLeft} from 'lucide-react'

type Phrase={id:number;body:string;copied:boolean;parts?:number[]}
function splitPhrase(body:string){
  const inline=body.match(/^(?:\d+\.\s*)?\*?["“]?(.+?)["”]?\*?\s*[—–-]\s*Enquete\s*\((.+)\)\.?$/i)
  if(inline){
    const answers=inline[2].split(/\s+\/\s+/)
    if(answers.length>=2&&answers.length<=20)return [inline[1],...answers]
  }
  const lines=body.split(/\r?\n/).map(line=>line.trim()).filter(Boolean)
  const label=lines.findIndex(line=>/^enquete\s*:?$/i.test(line))
  const bullet=/^(?:[•*-]|\d+[.)])\s+/
  const start=label>0?label:lines.findIndex(line=>bullet.test(line))
  if(start>0){
    const answers=lines.slice(start+(label>0?1:0))
    if(answers.length>=2&&answers.length<=20&&(label>0||answers.every(line=>bullet.test(line)))){
      return [lines.slice(0,start).join('\n'),...answers.map(line=>line.replace(bullet,''))]
    }
  }
  if(lines.length===2&&/^(Régua deslizante|Caixinha de perguntas|Arte divertida)/i.test(lines[1]))return lines
  if(lines.length>=3&&lines.length<=21&&/[?:]$/.test(lines[0]))return lines
  return [body]
}

function Tile({children}:{children:ReactNode}){
  const ref=useRef<HTMLDivElement>(null)
  useLayoutEffect(()=>{
    const box=ref.current!
    const fit=()=>{box.style.gridRowEnd='span '+(Math.ceil(box.getBoundingClientRect().height)+6)}
    fit()
    const observer=new ResizeObserver(fit)
    observer.observe(box)
    return ()=>observer.disconnect()
  },[])
  return <div ref={ref} className="min-w-0 self-start">{children}</div>
}

export function PhraseGallery({admin=false,token,back}:{admin?:boolean;token?:string;back?:()=>void}){
  const [items,setItems]=useState<Phrase[]>([])
  const [cursor,setCursor]=useState(0)
  const [next,setNext]=useState<number|null>(null)
  const [revision,refresh]=useState(0)
  const [busy,setBusy]=useState(false)
  const [failed,setFailed]=useState(false)
  const [error,setError]=useState('')
  const [draft,setDraft]=useState('')
  const [edit,setEdit]=useState<Phrase|null>(null)
  const [notice,setNotice]=useState(0)
  useEffect(()=>{
    if(!notice)return
    const timer=window.setTimeout(()=>setNotice(0),1600)
    return ()=>window.clearTimeout(timer)
  },[notice])
  const end=useRef<HTMLDivElement>(null)
  const headers:Record<string,string>=token?{Authorization:'Bearer '+token}:{}
  useEffect(()=>{
    let alive=true
    setFailed(false)
    setNext(null)
    fetch('/api/phrases'+(cursor?'?before='+cursor:''),{headers})
      .then(async r=>{
        if(!r.ok)throw Error()
        const page=await r.json()
        if(!alive)return
        setItems(old=>cursor?[...old,...page.items]:page.items)
        setNext(page.next)
      }).catch(()=>{if(alive)setFailed(true)})
    return ()=>{alive=false}
  },[cursor,revision,token])
  useEffect(()=>{
    if(!next)return
    const observer=new IntersectionObserver(([entry])=>{
      if(entry.isIntersecting)setCursor(next)
    },{rootMargin:'500px'})
    observer.observe(end.current!)
    return ()=>observer.disconnect()
  },[next])

  async function copy(p:Phrase,part:number,text:string){
    setError('')
    try{await navigator.clipboard.writeText(text)}
    catch{setNotice(0);return setError('Não foi possível copiar. Permita a cópia no navegador e tente de novo.')}
    setNotice(n=>n+1)
    if(p.copied||p.parts?.includes(part))return
    if(!token){
      try{
        const r=await fetch('/api/phrases/'+p.id+'/copy',{method:'POST',keepalive:true,headers:{'Content-Type':'application/json'},body:JSON.stringify({part})})
        if(!r.ok)throw Error()
      }catch{return setError('Texto copiado. Toque novamente para salvar a marcação.')}
    }
    setItems(old=>old.map(x=>x.id===p.id?{...x,parts:[...(x.parts??[]),part]}:x))
  }

  async function save(method:'POST'|'PATCH'|'DELETE',p?:Phrase){
    if(busy)return
    if(method==='DELETE'&&!confirm('Excluir esta frase e suas marcações?'))return
    const lines=[...new Set(draft.split(/\n[ \t]*\n+/).map(s=>s.trim()).filter(Boolean))]
    if(method==='POST'&&(!lines.length||lines.length>100||lines.some(s=>s.length>4000)))
      return setError('Envie de 1 a 100 frases com até 4.000 caracteres cada.')
    setBusy(true)
    setError('')
    try{
      const r=await fetch('/api/admin/phrases'+(p?'/'+p.id:''),{
        method,headers:{...headers,'Content-Type':'application/json'},
        body:method==='DELETE'?undefined:JSON.stringify(p?{body:p.body.trim()}:{lines})
      })
      if(!r.ok)return setError(r.status===401||r.status===403?'Entre novamente no painel.':'Não foi possível salvar. Verifique o conteúdo e tente novamente.')
      if(!p){
        setDraft('')
        setCursor(0)
        refresh(n=>n+1)
      }else{
        setItems(old=>method==='DELETE'?old.filter(x=>x.id!==p.id):old.map(x=>x.id===p.id?p:x))
        setEdit(null)
      }
    }catch{setError('Confira sua conexão e tente novamente.')}
    finally{setBusy(false)}
  }

  return <section className="space-y-4">
    <h2 className="flex items-center gap-2 font-bold text-xl">
      {back&&<button aria-label="Voltar" onClick={back} className="p-2"><ArrowLeft/></button>}Frases
    </h2>
    {admin&&<div className="space-y-2">
      <label>Separe os cartões com uma linha em branco. Para enquetes, escreva a pergunta, depois “Enquete” e uma alternativa por linha.
        <textarea className="block w-full border rounded-xl p-3 mt-2" rows={6} disabled={busy} value={draft} onChange={e=>setDraft(e.target.value)}/>
      </label>
      <button className="rounded-xl bg-[#4A0D2E] text-white px-4 py-3" disabled={busy} onClick={()=>save('POST')}>Adicionar frases</button>
    </div>}
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex justify-center">
      {notice>0&&!error&&<span key={notice} className="rounded-full bg-emerald-800 px-5 py-2 font-semibold text-white shadow-lg">Copiado!</span>}
    </div>
    {error&&<p role="alert" className="fixed top-20 left-4 right-4 z-50 bg-white shadow p-3 text-red-700" onClick={()=>setError('')}>{error}</p>}
    <div className={admin ? "grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 auto-rows-[1px] gap-x-1.5 text-sm" : "flex flex-col gap-5 text-sm"}>
      {items.map(p=>admin?<Tile key={p.id}><div className="rounded-xl p-3 border bg-white">
          {edit?.id===p.id?<><textarea className="w-full border p-1" rows={9} value={edit.body} maxLength={4000} disabled={busy} onChange={e=>setEdit({...edit,body:e.target.value})}/>
            <button className="mr-3 py-2" disabled={busy||!edit.body.trim()} onClick={()=>save('PATCH',edit)}>Salvar</button>
            <button disabled={busy} onClick={()=>setEdit(null)}>Cancelar</button></>:
            <><p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{p.body}</p>
            <button className="mr-3 py-2" disabled={busy} onClick={()=>setEdit(p)}>Editar</button>
            <button className="text-red-700" disabled={busy} onClick={()=>save('DELETE',p)}>Excluir</button></>}
        </div></Tile>:<article key={p.id} className="w-full rounded-[26px] border border-black/10 bg-white p-4 sm:p-6 shadow-[0_4px_12px_rgba(0,0,0,0.10)] text-neutral-950">
          {splitPhrase(p.body).map((text,index)=>
            <button key={index} type="button" onClick={()=>copy(p,index,text)}
              className={'block w-full min-h-11 text-left whitespace-pre-wrap [overflow-wrap:anywhere] active:bg-neutral-100 '+
                (index===0?'px-1 py-2 text-xl font-bold leading-tight':'mt-3 rounded-2xl border border-neutral-300 px-3 py-2.5 text-base leading-snug')}>
              {(p.copied||p.parts?.includes(index))&&<Check aria-label="Já copiada" className="float-right ml-1 text-green-600" size={18} strokeWidth={3}/>}{text}
            </button>)}
        </article>)}
    </div>
    <div ref={end}>{failed?<button onClick={()=>refresh(n=>n+1)}>Falha ao carregar frases. Tentar novamente</button>:!items.length?'Nenhuma frase disponível.':null}</div>
  </section>
}
