import {useState,useEffect} from 'react';

export function AdminMfa({token}:{token:string}){
  const [state,setState]=useState<{enabled?:boolean,qr?:string,id?:string}>({});
  const [code,setCode]=useState('');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  async function submit(action:string){
    setBusy(true);setError('');
    try{
      const response=await fetch('/api/admin/mfa'+action,{method:action?'POST':'GET',
        headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
        body:action?JSON.stringify({id:state.id,code}):undefined});
      if(!response.ok)throw Error();
      setState(await response.json());setCode('');
    }catch{setError('Não foi possível confirmar. Confira o código ou entre novamente.')}
    finally{setBusy(false)}
  }
  useEffect(()=>{void submit('')},[token]);
  return <section className="border-b pb-4 space-y-3 text-sm">
    <strong>Verificação em duas etapas do administrador</strong>
    {state.enabled?<p>Ativada</p>:state.qr?<div>
      <p>Escaneie com seu aplicativo autenticador. Guarde um backup seguro antes de confirmar.</p>
      <img className="w-56" alt="QR code para o autenticador" src={state.qr}/>
      <input onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();if(!busy&&code.length===6)void submit('/verify')}}} className="p-2 rounded-lg border w-32" placeholder="6 dígitos" inputMode="numeric" value={code} onChange={e=>setCode(e.target.value)} maxLength={6}/>
      <button className="border rounded-lg p-2 ml-2" type="button" disabled={busy||code.length!==6} onClick={()=>submit('/verify')}>Confirmar código</button>
    </div>:state.enabled===false&&<button className="block border rounded-lg p-2" type="button" disabled={busy} onClick={()=>submit('/enroll')}>Configurar autenticador</button>}
    {error&&<p role="alert">{error}</p>}
  </section>
}