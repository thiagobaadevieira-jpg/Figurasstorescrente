import {useEffect,useState,useRef} from 'react';

type Row={id:string;name:string};
type Props={product:string;title:string;token?:string;email?:string};

export async function uploadPngs(product:string,token:string,files:File[],progress:(s:string)=>void){
  const failed:string[]=[];
  for(const [index,file] of files.entries()){
    progress('Enviando '+(index+1)+' de '+files.length);
    try{
      if(file.size>4194304){failed.push(file.name+' — ultrapassa 4 MB');continue}
      if(!file.size||!file.name.toLowerCase().endsWith('.png')){failed.push(file.name+' — selecione um PNG válido');continue}
      const body=new FormData();
      body.append('file',file);
      const r=await fetch('/api/admin/pack/'+product,{method:'POST',headers:{Authorization:'Bearer '+token},body});
      if(!r.ok){
        const reason:Record<number,string>={400:'arquivo não recebido',401:'entre novamente no painel',403:'envio sem autorização',409:'já existe um arquivo com esse nome',413:'ultrapassa 4 MB',415:'formato diferente de PNG',422:'imagem inválida ou grande demais',502:'falha no armazenamento privado',503:'falha ao salvar no banco'};
        failed.push(file.name+' — '+(reason[r.status]||'falha no envio')+' ('+r.status+')');
      }
    }catch{failed.push(file.name+' — confira a conexão')}
  }
  return failed.length?'Falha no envio: '+failed.join(', '):'';
}

function Tile({row,read,remove}:{row:Row;read:(id:string,thumb:boolean)=>Promise<Blob>;remove?:(id:string)=>void}){
  const [src,setSrc]=useState('');
  const [error,setError]=useState(false);
  const box=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    let url='',disposed=false;
    const observer=new IntersectionObserver(entries=>{
      if(!entries.some(x=>x.isIntersecting))return;
      observer.disconnect();
      read(row.id,true).then(blob=>{
        if(!disposed){url=URL.createObjectURL(blob);setSrc(url)}
      }).catch(()=>setError(true));
    });
    observer.observe(box.current!);
    return ()=>{disposed=true;observer.disconnect();if(url)URL.revokeObjectURL(url)};
  },[row.id]);
  async function download(){
    try{
      const a=document.createElement('a');
      a.href=URL.createObjectURL(await read(row.id,false));
      a.download=row.name;
      document.body.appendChild(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    }catch{setError(true)}
  }
  return <div ref={box} className="rounded-xl border p-2 space-y-2 min-w-0">
    <div className="bg-stone-200 rounded-lg aspect-square">{src&&<img className="w-full h-full object-contain" src={src} alt={row.name}/>}</div>
    <p className="text-xs truncate" title={row.name}>{row.name}</p>
    <button type="button" onClick={download} className="rounded-lg bg-[#4A0D2E] text-white py-2 w-full">Baixar PNG</button>
    {remove&&<button type="button" className="text-red-700 w-full" onClick={()=>{if(confirm('Remover '+row.name+' deste pack?'))remove(row.id)}}>Remover</button>}
    {error&&<p role="alert">Não foi possível carregar a imagem.</p>}
  </div>
}

export function PackFiles({product,title,token,email}:Props){
  const [rows,setRows]=useState<Row[]>([]);
  const [notice,setNotice]=useState('Carregando…');
  const [busy,setBusy]=useState(false);
  const headers:Record<string,string>=token?{Authorization:'Bearer '+token}:{'x-client-email':email??''};
  const path='/api/pack/'+product;
  async function load(message=''){
    try{
      const r=await fetch(path,{headers,cache:'no-store'});
      if(!r.ok)throw Error();
      const list=await r.json();
      setRows(list);setNotice(message||(list.length?'':token?'Nenhum PNG cadastrado.':'Ainda não há arquivos disponíveis neste pack.'));
    }catch{setNotice('Não foi possível consultar os arquivos.')}
  }
  useEffect(()=>{void load()},[product,token,email]);
  async function read(id:string,thumb:boolean){
    const r=await fetch(path+'?file='+id+(thumb?'&thumb=1':''),{headers,cache:'no-store'});
    if(!r.ok)throw Error();
    return r.blob();
  }
  async function remove(id:string){
    try{
      const r=await fetch('/api/admin/pack/'+product+'/'+id,{method:'DELETE',headers});
      if(!r.ok)throw Error();
      await load();
    }catch{setNotice('Não foi possível remover.')}
  }
  return <div className="space-y-3 text-sm">
    {token&&<label className="block">
      <span className="block mb-2">Arquivos do pack · até 4 MB por imagem</span>
      <span className="relative inline-flex rounded-xl bg-[#F9412E] px-5 py-3 text-white font-semibold focus-within:ring-2 focus-within:ring-[#4A0D2E]">
      {busy?'Enviando…':'+ Adicionar PNGs'}
      <input aria-label="Adicionar PNGs" type="file" multiple accept="image/png" className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" disabled={busy}
        onChange={async e=>{
          const files=Array.from(e.target.files??[]); e.target.value='';
          setBusy(true);
          await load(await uploadPngs(product,token,files,setNotice));
          setBusy(false);
        }}/>
      </span>
      <span className="block text-xs mt-2">O envio começa ao selecionar os arquivos.</span>
    </label>}
    <p aria-live="polite" className="break-words">{notice||title+' · '+rows.length+' PNG(s)'}</p>
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
      {rows.map(row=><Tile key={row.id} row={row} read={read} remove={token?remove:undefined}/>)}
    </div>
  </div>
}

export function PackButton({children,styleClass,...props}:Props&{children:React.ReactNode;styleClass:string}){
  const ref=useRef<HTMLDialogElement>(null);
  const [open,setOpen]=useState(false);
  return <>
    <button type="button" className={styleClass} aria-haspopup="dialog" onClick={()=>{ref.current?.showModal();setOpen(true)}}>{children}</button>
    <dialog ref={ref} aria-label={props.title} onClose={()=>setOpen(false)} onClick={e=>{if(e.target===e.currentTarget)e.currentTarget.close()}}
      className="m-auto w-[92vw] max-w-2xl max-h-[85dvh] rounded-2xl bg-white text-[#4A0D2E] shadow-xl backdrop:bg-black/50 overflow-auto overscroll-contain">
      <div className="px-5 pb-5">
        <div className="sticky top-0 bg-white py-3 flex justify-between items-center">
          <h2 className="font-bold text-lg">{props.title}</h2>
          <button type="button" className="size-10 text-2xl" aria-label="Fechar pack" onClick={()=>ref.current?.close()}>×</button>
        </div>
        {open&&<PackFiles {...props}/>}
      </div>
    </dialog>
  </>
}
