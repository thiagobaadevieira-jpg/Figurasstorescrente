import type {Request,Response} from 'express'
const startServer=async()=> (await import('../server.js')).startServer()
let ready:ReturnType<typeof startServer>|undefined
export default async function handler(req:Request,res:Response){
  // Keep production closed until customer identity verification is approved.
  if(process.env.VERCEL_ENV!=='preview') return res.status(503).end()
  try{
    ready??=startServer()
    const app=await ready
    return app!(req,res)
  }catch{ready=undefined;res.status(503).end()}
}
