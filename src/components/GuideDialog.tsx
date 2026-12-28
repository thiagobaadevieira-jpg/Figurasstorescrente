import {useRef,useState,useLayoutEffect} from 'react'

export const guideUrl=(file:string)=>'https://gahyugxpiquwjldfyail.supabase.co/storage/v1/object/public/colae-promo/'+encodeURIComponent(file)

export function GuideDialog({file,close}:{file:string;close:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null)
  const video=useRef<HTMLVideoElement>(null)
  const [paused,setPaused]=useState(false)
  const [failed,setFailed]=useState(false)
  useLayoutEffect(()=>{
    const box=dialog.current!,player=video.current!
    box.showModal()
    player.play().catch(()=>setPaused(true))
    const previous=document.body.style.overflow
    document.body.style.overflow='hidden'
    return ()=>{player.pause();document.body.style.overflow=previous}
  },[])
  function toggle(){
    const player=video.current
    if(!player)return
    if(player.paused)player.play().catch(()=>setPaused(true))
    else player.pause()
  }
  return <dialog ref={dialog} aria-label="Como colar" onClose={close}
    onClick={e=>{if(e.target===e.currentTarget)e.currentTarget.close()}}
    className="m-auto w-[min(92vw,440px,51dvh)] max-h-none rounded-2xl p-0 bg-black text-white backdrop:bg-black/70">
    <button type="button" aria-label="Fechar" onClick={()=>dialog.current?.close()}
      className="absolute z-10 right-0 top-0 size-11 text-3xl bg-transparent [-webkit-tap-highlight-color:transparent] focus:outline-none focus-visible:ring-inset focus-visible:ring-white focus-visible:ring-2 drop-shadow-[0_1px_3px_black]">×</button>
    {failed?<p role="alert" className="px-5 py-16 text-center">Não foi possível abrir o vídeo. Feche e tente novamente.</p>:
      <button type="button" aria-label={paused?'Reproduzir vídeo':'Pausar vídeo'} onClick={toggle} className="relative block w-full">
        <video ref={video} playsInline src={guideUrl(file)} className="block w-full aspect-[9/16] object-contain"
          onPlaying={()=>setPaused(false)} onPause={()=>setPaused(true)} onError={()=>setFailed(true)}/>
        {paused&&<span className="absolute inset-0 grid place-items-center bg-black/30 font-semibold">Toque para reproduzir</span>}
      </button>}
  </dialog>
}
