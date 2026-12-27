import {useEffect,useRef,useState,type FormEvent} from 'react'
import {api} from '../api'

const hour=3600000
export function AdminSession({exit}:{exit:()=>void}){
  const modal=useRef<HTMLDialogElement>(null)
  const [mode,setMode]=useState<'active'|'warning'|'locked'>('active')
  const [remaining,setRemaining]=useState(300)
  const [message,setMessage]=useState('')
  const [busy,setBusy]=useState(false)
  const [mfa,setMfa]=useState(false)
  const [email,setEmail]=useState('')
  const [password,setPassword]=useState('')
  const [code,setCode]=useState('')
  const keep=useRef(()=>{})
  const unlock=useRef(()=>{})
  useEffect(()=>{
    let deadline=Date.now()+hour,lastSent=0,dirty=false,closed=false,pending=false,locked=false,warning=false
    let generation=0
    const channel=typeof BroadcastChannel==='function'?new BroadcastChannel('colae-admin-idle'):null
    function lock(){
      if(locked||closed)return
      generation++
      locked=true
      dirty=false
      setMessage('')
      setMode('locked')
    }
    function apply(until:number){
      deadline=until
      warning=false
      setMode('active')
      setMessage('')
    }
    async function sync(active:boolean){
      if(pending||locked||closed)return
      pending=true
      const epoch=generation
      if(active){lastSent=Date.now();dirty=false}
      try{
        const r=await fetch(active?'/api/admin/activity':'/api/admin/me',{
          method:active?'POST':'GET',headers:{Authorization:'Bearer session'},cache:'no-store',
          signal:AbortSignal.timeout(15000)
        })
        if(epoch!==generation||closed)return
        if(r.status===401||r.status===403)return lock()
        if(!r.ok)throw Error()
        const data=await r.json()
        if(epoch!==generation||closed)return
        if(!Number.isFinite(data.until))throw Error()
        const until=Number.isFinite(data.now)?Date.now()+Math.min(hour,data.until-data.now):data.until
        if(active||!dirty)apply(until)
        if(active)channel?.postMessage({until})
        tick()
      }catch{
        if(epoch!==generation||closed)return
        if(active)dirty=true
        setMessage('Conexão instável. Não foi possível confirmar a renovação da sessão.')
      }finally{pending=false}
    }
    function tick(){
      if(locked||closed)return
      const now=Date.now()
      if(now>=deadline)return lock()
      if(dirty&&!pending&&now-lastSent>=30000)void sync(true)
      if(deadline-now<=300000){
        warning=true
        setMode('warning')
        setRemaining(Math.ceil((deadline-now)/1000))
      }
    }
    function interact(e:Event){
      if(!e.isTrusted||document.hidden||locked||warning||closed)return
      if(Date.now()>=deadline)return lock()
      dirty=true
      if(Date.now()-lastSent>=30000)void sync(true)
    }
    function resume(){
      if(document.hidden||locked)return
      tick()
      if(!locked&&!dirty)void sync(false)
    }
    if(channel)channel.onmessage=e=>{
      if(e.data?.logout)return lock()
      if(!locked&&Number.isFinite(e.data?.until)&&e.data.until>deadline)apply(e.data.until)
    }
    keep.current=()=>{if(Date.now()>=deadline)lock();else void sync(true)}
    unlock.current=()=>{
      generation++
      locked=false
      lastSent=Date.now()
      apply(lastSent+hour)
      channel?.postMessage({until:deadline})
      window.dispatchEvent(new Event('admin-resumed'))
    }
    const events=['pointerdown','keydown','wheel','touchmove','input','pointermove']
    events.forEach(name=>window.addEventListener(name,interact,{passive:true,capture:true}))
    window.addEventListener('admin-expired',lock)
    document.addEventListener('visibilitychange',resume)
    window.addEventListener('pageshow',resume)
    const timer=setInterval(tick,1000)
    void sync(false)
    return ()=>{
      closed=true
      channel?.close()
      clearInterval(timer)
      events.forEach(name=>window.removeEventListener(name,interact,true))
      window.removeEventListener('admin-expired',lock)
      document.removeEventListener('visibilitychange',resume)
      window.removeEventListener('pageshow',resume)
    }
  },[])
  useEffect(()=>{
    const el=modal.current!
    if(mode==='active'){el.close();return}
    if(!el.open)el.showModal()
    if(mode==='locked')el.querySelector('input')?.focus()
    return ()=>el.close()
  },[mode])
  async function login(e:FormEvent){
    e.preventDefault()
    setBusy(true);setMessage('')
    try{
      const result=await api.adminLogin(email,password,code)
      if(result.mfa){setMfa(true);return}
      if(!result.ok)throw Error('Não foi possível entrar.')
      setPassword('');setCode('');setEmail('');setMfa(false)
      unlock.current()
    }catch(err){setMessage(err instanceof Error?err.message:'Não foi possível entrar.')}
    finally{setBusy(false)}
  }
  return <>
    {mode==='active'&&message&&<p role="status" className="fixed bottom-4 inset-x-4 z-50 bg-white p-3 shadow rounded-xl text-sm">{message}</p>}
    <dialog ref={modal} aria-label="Sessão do administrador" onCancel={e=>e.preventDefault()}
      className="m-auto bg-white w-[92vw] max-w-sm rounded-2xl text-[#4A0D2E] p-5 backdrop:bg-[#270417] space-y-4 text-sm max-h-[92dvh]">
      {mode==='warning'&&<>
        <h2 className="text-lg font-bold">Sua sessão vai expirar</h2>
        <p>Por inatividade, o painel será bloqueado em {Math.floor(remaining/60)}:{String(remaining%60).padStart(2,'0')}.</p>
        <button type="button" className="w-full py-3 bg-[#F9412E] text-white rounded-xl font-bold" onClick={()=>keep.current()}>Continuar conectado</button>
      </>}
      {mode==='locked'&&<form className="grid gap-3" onSubmit={login}>
        <h2 className="text-lg font-bold">Sessão expirada</h2>
        <p>Entre novamente para continuar. Mantenha esta aba aberta para preservar sua edição.</p>
        <label className="grid gap-1">E-mail<input className="min-w-0 border p-3 rounded-xl text-base" type="email" required autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)}/></label>
        <label className="grid gap-1">Senha<input className="min-w-0 border p-3 rounded-xl text-base" type="password" required autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)}/></label>
        {mfa&&<label className="grid gap-1">Código do autenticador<input className="min-w-0 border p-3 rounded-xl text-base" inputMode="numeric" autoComplete="one-time-code" required pattern="[0-9]{6}" value={code} onChange={e=>setCode(e.target.value)}/></label>}
        <button disabled={busy} className="py-3 bg-[#F9412E] text-white rounded-xl font-bold">{busy?'Entrando…':'Entrar e continuar'}</button>
        <button type="button" disabled={busy} onClick={()=>{void api.adminLogout('session').catch(()=>{});exit()}}>Sair e descartar edição</button>
      </form>}
      {message&&<p role="alert" className="text-red-700">{message}</p>}
    </dialog>
  </>
}
