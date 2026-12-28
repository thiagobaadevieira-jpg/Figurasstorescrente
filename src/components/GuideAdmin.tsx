import {useState} from 'react'
import {api} from '../api'
import {preparePromo} from './AdminHomeProducts'
import {guideUrl} from './GuideDialog'

export function GuideAdmin({file,token,saved}:{file:string;token:string;saved:(file:string)=>void}){
  const [busy,setBusy]=useState(false)
  const [message,setMessage]=useState('')
  async function change(video?:File){
    if(!video&&!confirm('Remover o vídeo e voltar a mostrar as instruções em texto?'))return
    setBusy(true)
    setMessage(video?'Enviando vídeo…':'Removendo vídeo…')
    try{
      const guideVideo=video?(await preparePromo({file:video,cta:'',existing:''},token)).videoFile:''
      const result=await api.updateSettings(token,{guideVideo})
      if((result.settings.guideVideo||'')!==guideVideo)throw Error('Não foi possível confirmar a alteração.')
      saved(guideVideo)
      setMessage(video?'Vídeo salvo.':'Vídeo removido do menu.')
    }catch(e){setMessage(e instanceof Error?e.message:'Não foi possível salvar. Tente novamente.')}
    finally{setBusy(false)}
  }
  return <section className="space-y-4 rounded-2xl border bg-white p-5">
    <h2 className="text-xl font-bold">Como colar</h2>
    <p className="text-sm">Use um vídeo vertical de Stories (9:16), em MP4 de até 50 MB. O vídeo é público e abre ao tocar em “Como colar”. Sem vídeo, aparecem as instruções em texto.</p>
    <div className="flex flex-wrap items-center gap-3">
      <label className="relative cursor-pointer rounded-xl bg-[#4A0D2E] text-white px-4 py-3 focus-within:ring-2">
        {file?'Trocar vídeo':'Enviar vídeo'}
        <input className="absolute inset-0 opacity-0 w-full cursor-pointer" type="file" accept="video/mp4,.mp4" disabled={busy} onChange={e=>{
          const selected=e.target.files?.[0]
          e.target.value=''
          if(selected)void change(selected)
        }}/>
      </label>
      {file&&<button type="button" disabled={busy} onClick={()=>change()}>Remover vídeo</button>}
    </div>
    <p role="status">{message}</p>
    {file&&<video controls playsInline preload="metadata" aria-label="Prévia de Como colar" src={guideUrl(file)} className="aspect-[9/16] w-full max-w-xs rounded-2xl bg-black object-contain"/>}
  </section>
}
