// @ts-nocheck
// Runs in Supabase Edge Runtime. The caller must provide a single-use capability.
Deno.serve(async req=>{
  const deny=(status=403)=>new Response(null,{status,headers:{'Cache-Control':'no-store'}})
  if(req.method!=='POST')return deny(405)
  const ticket=req.headers.get('x-colae-ticket')??''
  if(!/^[0-9a-f]{64}$/.test(ticket))return deny()
  try{
    const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(ticket))
    const ticket_hash=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')
    const base=Deno.env.get('SUPABASE_URL')
    const key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    if(!base||!key)return deny(503)
    const headers={apikey:key,Authorization:'Bearer '+key}
    const result=await fetch(base+'/rest/v1/rpc/colae_consume_media_ticket',{
      method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({ticket_hash})})
    if(!result.ok)return deny(503)
    const file=await result.json()
    if(typeof file!=='string'||!(/^[\w-]+\.(png|jpeg|jpg|avif|webp)$/.test(file)||/^gif-[a-f0-9]{40}\.gif$/.test(file)))return deny()
    const object=await fetch(base+'/storage/v1/object/authenticated/colae-media/'+encodeURIComponent(file),{headers,redirect:'error'})
    if(!object.ok)return deny(502)
    return new Response(object.body,{headers:{'Content-Type':'application/octet-stream','Cache-Control':'private, no-store'}})
  }catch{return deny(503)}
})
