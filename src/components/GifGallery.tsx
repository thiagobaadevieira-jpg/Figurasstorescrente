import {useEffect,useRef,useState,useLayoutEffect,useMemo} from 'react'
import {ArrowLeft,Copy,Download,Share2,Trash2,Upload,X} from 'lucide-react'

type Item={id:number;name:string;width:number;height:number}
function layout(items:Item[],space:number,admin:boolean){
  const gap=6
  const count=space<540?2:space<850?3:space<1120?4:5
  const width=(space-gap*(count-1))/count
  const heights=Array(count).fill(0)
  const positions=items.map(item=>{
    const top=Math.min(...heights)
    const col=heights.indexOf(top)
    heights[col]=top+width*(item.height||1)/(item.width||1)+(admin?40:0)+gap
    return {top,left:col*(width+gap),width}
  })
  return {positions,height:Math.max(0,Math.max(...heights)-gap)}
}
type Props={admin?:boolean;token?:string;back?:()=>void}
async function request(url:string,token?:string,options:RequestInit={}){
  const r=await fetch(url,{...options,headers:token?{Authorization:'Bearer '+token}:{}})
  if(!r.ok){
    if(r.status===401&&token)window.dispatchEvent(new Event('admin-expired'))
    const data=await r.json().catch(()=>null)
    throw Error(data?.error||(r.status===403?'Acesso aos GIFs não liberado.':r.status===401?'Entre novamente.':r.status===404?'GIF indisponível.':'Não foi possível concluir a operação. Tente novamente.'))
  }
  return r
}
const reason=(e:unknown)=>e instanceof Error?e.message:'Falha de conexão.'
function useBlob(url:string,token?:string){
  const [file,setFile]=useState<{blob:Blob;src:string}>()
  const [error,setError]=useState('')
  useEffect(()=>{
    const ctrl=new AbortController()
    let src=''
    setFile(undefined);setError('')
    if(url)request(url,token,{signal:ctrl.signal}).then(r=>r.blob()).then(blob=>{
      if(!ctrl.signal.aborted){src=URL.createObjectURL(blob);setFile({blob,src})}
    }).catch(e=>{if(!ctrl.signal.aborted)setError(reason(e))})
    return ()=>{ctrl.abort();if(src)URL.revokeObjectURL(src)}
  },[url,token])
  return {file,error}
}

type Original={blob:Blob;src:string}
let warming=0
const waiting=new Set<()=>void>()
function drain(){
  while(warming<2 && waiting.size){
    const run=waiting.values().next().value!
    waiting.delete(run)
    run()
  }
}

function Tile({item,token,admin,active,choose}:{item:Item;token?:string;admin?:boolean;active:boolean;choose:(id:number)=>void}){
  const ref=useRef<HTMLButtonElement>(null)
  const [visible,setVisible]=useState(false)
  const [retry,setRetry]=useState(0)
  const [viewer,setViewer]=useState(false)
  const [loading,setLoading]=useState(false)
  const [original,setOriginal]=useState<Original>()
  const [failure,setFailure]=useState('')
  const source=useRef<Original|undefined>(undefined)
  const task=useRef<Promise<Original>|undefined>(undefined)
  const controller=useRef<AbortController|undefined>(undefined)
  const intent=useRef(0)
  const {file,error}=useBlob(visible||viewer?'/api/gifs/'+item.id+'/preview?try='+retry:'',token)

  function clear(){
    controller.current?.abort()
    task.current=undefined
    if(source.current)URL.revokeObjectURL(source.current.src)
    source.current=undefined
    setOriginal(undefined)
  }
  function load(){
    if(task.current)return task.current
    const ctrl=new AbortController()
    controller.current=ctrl
    task.current=request('/api/gifs/'+item.id+'/original',token,{signal:ctrl.signal})
      .then(r=>r.blob()).then(blob=>{
        if(ctrl.signal.aborted)throw new DOMException('Cancelado','AbortError')
        const data={blob,src:URL.createObjectURL(blob)}
        source.current=data
        setOriginal(data)
        return data
      }).catch(e=>{
        if(controller.current===ctrl)task.current=undefined
        throw e
      })
    return task.current
  }
  useEffect(()=>{
    const el=ref.current!
    const watch=new IntersectionObserver(([entry])=>setVisible(entry.isIntersecting),{rootMargin:'180px'})
    watch.observe(el)
    return ()=>{watch.disconnect();intent.current++;clear()}
  },[token,item.id])
  useEffect(()=>{
    if(!visible&&!viewer&&!loading)clear()
  },[visible,viewer,loading])
  useEffect(()=>{
    const connection=(navigator as Navigator & {connection?:{saveData?:boolean}}).connection
    if(!file||admin||!navigator.share||!navigator.canShare||connection?.saveData)return
    let timer=0
    const start=()=>{
      if(document.hidden||task.current)return
      warming++
      load().catch(()=>{}).finally(()=>{warming--;drain()})
    }
    const stop=()=>{clearTimeout(timer);waiting.delete(start)}
    const observer=new IntersectionObserver(([entry])=>{
      stop()
      if(entry.isIntersecting)timer=window.setTimeout(()=>{waiting.add(start);drain()},450)
    })
    observer.observe(ref.current!)
    return ()=>{stop();observer.disconnect()}
  },[file,admin,token])
  useEffect(()=>{
    if(!active){
      intent.current++
      setLoading(false)
      setViewer(false)
    }
  },[active])
  async function open(direct:boolean){
    choose(item.id)
    const seq=++intent.current
    setFailure('')
    const sharing=direct&&!admin&&!!navigator.share&&!!navigator.canShare
    if(!sharing)setViewer(true)
    const pending=!source.current
    if(pending)setLoading(true)
    try{
      const data=source.current||await load()
      if(seq!==intent.current||!sharing)return
      const payload={files:[new File([data.blob],item.name,{type:'image/gif'})]}
      if(!navigator.canShare(payload)||document.hidden||
        (pending&&navigator.userActivation&&!navigator.userActivation.isActive)){
        setViewer(true)
        return
      }
      await navigator.share(payload)
    }catch(e){
      if(seq!==intent.current||(e as Error).name==='AbortError')return
      if(!source.current)setFailure(reason(e))
      setViewer(true)
    }finally{if(seq===intent.current)setLoading(false)}
  }
  const press=useRef({timer:0,x:0,y:0,held:false})
  function cancelHold(){window.clearTimeout(press.current.timer)}
  useEffect(()=>cancelHold,[])
  function options(){
    cancelHold()
    if(press.current.held||viewer)return
    press.current.held=true
    void open(false)
  }
  return <div className="relative">
    <button ref={ref} type="button"
      onPointerDown={e=>{
        cancelHold()
        press.current.held=false
        if(admin||error||!e.isPrimary||e.button!==0||e.pointerType==='mouse')return
        press.current.x=e.clientX
        press.current.y=e.clientY
        press.current.timer=window.setTimeout(options,550)
      }}
      onPointerMove={e=>{if(Math.hypot(e.clientX-press.current.x,e.clientY-press.current.y)>10)cancelHold()}}
      onPointerUp={cancelHold} onPointerLeave={cancelHold} onPointerCancel={cancelHold}
      onContextMenu={e=>{if(!admin){e.preventDefault();options()}}}
      onKeyDown={e=>{if(!admin&&e.key==='F10'&&e.shiftKey){e.preventDefault();press.current.held=false;options()}}}
      onClick={e=>{
        if(press.current.held&&e.detail!==0)return
        if(error)setRetry(n=>n+1)
        else void open(true)
      }}
      aria-description={admin?undefined:'Segure para copiar ou baixar. No teclado, use Shift + F10.'}
      aria-label={(admin?'Abrir ':'Compartilhar ')+item.name}
      style={{aspectRatio:(item.width||1)+' / '+(item.height||1)}}
      className="relative grid place-items-center w-full overflow-hidden rounded-md select-none [-webkit-touch-callout:none] cursor-pointer focus-visible:ring-2 focus-visible:ring-[#F9412E]">
      {file?<img draggable={false} alt="" src={file.src} className="pointer-events-none absolute inset-0 size-full object-contain"/>:
        error?<span className="text-xs p-2">Tentar novamente</span>:<span className="text-xs text-stone-500 animate-pulse">GIF</span>}
      {loading&&!viewer&&<span role="status" className="absolute bottom-1 rounded-lg bg-black/75 text-white text-xs px-2 py-1">Preparando…</span>}
    </button>
    {viewer&&<Viewer item={item} file={original} preview={file?.src} error={failure}
      close={()=>{intent.current++;setViewer(false);setLoading(false);choose(0)}}/>}
  </div>
}

function Viewer({item,file,preview,error,close}:{item:Item;file?:Original;preview?:string;error:string;close:()=>void}){
  const ref=useRef<HTMLDialogElement>(null)
  const [message,setMessage]=useState('')
  useEffect(()=>{
    const el=ref.current!
    el.showModal()
    const old=document.body.style.overflow
    document.body.style.overflow='hidden'
    return ()=>{el.close();document.body.style.overflow=old}
  },[])
  async function copy(){
    if(!file)return
    try{
      if(!navigator.clipboard?.write||!window.ClipboardItem||ClipboardItem.supports?.('image/gif')===false)throw Error()
      await navigator.clipboard.write([new ClipboardItem({'image/gif':file.blob})])
      setMessage('GIF copiado.')
    }catch{setMessage('Este navegador não permitiu copiar o GIF animado. Use Baixar ou Compartilhar.')}
  }
  async function share(){
    if(!file)return
    try{
      const data={files:[new File([file.blob],item.name,{type:'image/gif'})]}
      if(!navigator.share||!navigator.canShare?.(data))throw Error()
      await navigator.share(data)
    }catch(e){if((e as Error).name!=='AbortError')setMessage('Baixe o GIF e envie o arquivo pelo WhatsApp. O compartilhamento direto não está disponível.')}
  }
  return <dialog ref={ref} onCancel={close} onClick={e=>{if(e.target===e.currentTarget)close()}}
    aria-label="Visualizar GIF" className="rounded-2xl m-auto w-[94vw] max-w-md max-h-[92dvh] p-0 text-[#4A0D2E] backdrop:bg-black/65">
    <div className="p-4 space-y-3">
      <header className="flex gap-2 justify-between items-center"><strong className="truncate">{item.name}</strong>
        <button aria-label="Fechar" onClick={close} className="size-10 shrink-0 grid place-items-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F9412E]"><X size={20}/></button>
      </header>
      <div className="grid place-items-center rounded-xl bg-[#F2EDEB] min-h-36">
        {(file||preview)&&<img alt={item.name} src={file?.src||preview} className="w-full object-contain max-h-[48dvh]"/>}
        {!file&&<p role="status" className="p-2 text-sm">{error||'Preparando GIF…'}</p>}
      </div>
      {file&&<div className="grid grid-cols-2 gap-2 text-sm font-semibold">
        <button onClick={copy} className="flex justify-center gap-2 py-3 border rounded-xl"><Copy size={17}/>Copiar GIF</button>
        <a href={file.src} download={item.name} className="flex justify-center gap-2 py-3 border rounded-xl"><Download size={17}/>Baixar GIF</a>
        <button onClick={share} className="col-span-2 flex justify-center gap-2 bg-emerald-700 text-white rounded-xl py-3"><Share2 size={18}/>Compartilhar no WhatsApp</button>
        <p className="col-span-2 text-center text-xs font-normal">Escolha o WhatsApp no menu de compartilhamento.</p>
      </div>}
      {message&&<p role="status" className="text-sm">{message}</p>}
    </div>
  </dialog>
}

export function GifGallery({admin,token,back}:Props){
  const [version,reset]=useState(0)
  const [progress,setProgress]=useState('')
  const [notice,setNotice]=useState('')
  async function upload(files:File[]){
    if(!files.length||progress)return
    let count=0
    const failures:string[]=[]
    for(const [idx,file] of files.entries()){
      setProgress('Enviando '+(idx+1)+' de '+files.length+'…')
      try{
        if(!/\.gif$/i.test(file.name)||file.size>4194304)throw Error('Use GIF de até 4 MB.')
        const body=new FormData()
        body.append('file',file)
        await request('/api/admin/gifs',token,{method:'POST',body})
        count++
      }catch(e){failures.push(file.name+' — '+reason(e))}
    }
    setProgress('')
    setNotice(count+' de '+files.length+' enviados. '+failures.join(' '))
    if(count)reset(n=>n+1)
  }
  return <section className="space-y-5 text-[#4A0D2E]">
    <header className="flex items-center gap-3 flex-wrap">
      {back&&<button type="button" onClick={back} aria-label="Voltar à Home" className="size-10 grid place-items-center border rounded-full"><ArrowLeft size={20}/></button>}
      <h1 className="font-display font-bold text-2xl mr-auto">GIFs</h1>
      {admin&&<label className="inline-flex gap-2 cursor-pointer items-center bg-[#F9412E] rounded-xl text-white px-4 py-3 text-sm font-semibold focus-within:ring-2">
        <Upload size={18}/>{progress||'Adicionar GIFs'}
        <input type="file" multiple accept="image/gif,.gif" className="sr-only" disabled={!!progress}
          onChange={e=>{const files=Array.from(e.target.files||[]);e.target.value='';void upload(files)}}/>
      </label>}
    </header>
    {admin&&<p className="text-sm">Selecione um ou mais GIFs de até 4 MB cada. Os mais recentes aparecem primeiro. Aguarde o envio antes de sair.</p>}
    {notice&&<p role="status" className="break-words text-sm">{notice}</p>}
    <Grid key={version} admin={admin} token={token}/>
  </section>
}

function Grid({admin,token}:Props){
  const [items,setItems]=useState<Item[]>([])
  const [selected,select]=useState(0)
  const [before,setBefore]=useState(0)
  const [next,setNext]=useState<number|null>(null)
  const [busy,setBusy]=useState(true)
  const [error,setError]=useState('')
  const [retry,setRetry]=useState(0)
  const [deleting,setDeleting]=useState(0)
  const [deleteError,setDeleteError]=useState('')
  const bottom=useRef<HTMLDivElement>(null)
  const gallery=useRef<HTMLDivElement>(null)
  const [space,setSpace]=useState(0)
  useLayoutEffect(()=>{
    const el=gallery.current!
    const measure=()=>setSpace(el.clientWidth)
    measure()
    const observer=new ResizeObserver(measure)
    observer.observe(el)
    return ()=>observer.disconnect()
  },[])
  const grid=useMemo(()=>layout(items,space,!!admin),[items,space,admin])
  useEffect(()=>{
    const ctrl=new AbortController()
    setBusy(true);setError('')
    request('/api/gifs'+(before?'?before='+before:''),token,{signal:ctrl.signal}).then(r=>r.json()).then(page=>{
      if(ctrl.signal.aborted)return
      setItems(old=>before?[...old,...page.items]:page.items)
      setNext(page.next)
    }).catch(e=>{if(!ctrl.signal.aborted)setError(reason(e))}).finally(()=>{if(!ctrl.signal.aborted)setBusy(false)})
    return ()=>ctrl.abort()
  },[before,token,retry])
  useEffect(()=>{
    if(!next||busy||error||!bottom.current)return
    const observer=new IntersectionObserver(([entry])=>{if(entry.isIntersecting)setBefore(next)},{rootMargin:'320px'})
    observer.observe(bottom.current)
    return ()=>observer.disconnect()
  },[next,busy,error])
  async function remove(item:Item){
    if(deleting||!window.confirm('Excluir '+item.name+' da galeria para todos os clientes?'))return
    setDeleting(item.id);setDeleteError('')
    try{
      await request('/api/admin/gifs/'+item.id,token,{method:'DELETE'})
      setItems(old=>old.filter(x=>x.id!==item.id))
    }catch(e){setDeleteError(reason(e))}finally{setDeleting(0)}
  }
  return <>
    {deleteError&&<p role="alert">{deleteError}</p>}
    <div ref={gallery} className="relative w-full" style={{height:grid.height}}>
      {space>0&&items.map((item,index)=><div key={item.id} className="absolute" style={grid.positions[index]}>
        <Tile item={item} token={token} admin={admin} active={selected===item.id} choose={select}/>
        {admin&&<div className="flex items-center justify-between gap-1 h-[40px]"><span className="truncate text-xs">{item.name}</span>
          <button type="button" aria-label={'Excluir '+item.name} disabled={!!deleting} onClick={()=>remove(item)} className="size-10 grid shrink-0 place-items-center text-red-700"><Trash2 size={16}/></button></div>}
      </div>)}
    </div>
    <div ref={bottom} className="text-sm text-center py-4" role="status">
      {busy?'Carregando GIFs…':error?<p>{error} <button className="underline" onClick={()=>setRetry(n=>n+1)}>Tentar novamente</button></p>:
        next?<button onClick={()=>setBefore(next)}>Carregar mais</button>:!items.length?'Ainda não há GIFs nesta galeria.':null}
    </div>

  </>
}
