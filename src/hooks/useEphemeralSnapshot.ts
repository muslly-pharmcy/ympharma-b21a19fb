import { useEffect, useRef, useState } from 'react'

/** In-memory, short-lived view; never a durable authorization decision.
 * A scope can change independently of the session. Invalidate on focus changes,
 * page lifecycle transitions and after 30 seconds; each reload checks the server.
 */
export const SNAPSHOT_TTL_MS = 30_000
export function useEphemeralSnapshot<T>(load:()=>Promise<T>) {
  const [data,setData]=useState<T|null>(null)
  const [loading,setLoading]=useState(false)
  const [error,setError]=useState(false)
  const generation=useRef(0)
  const timer=useRef<ReturnType<typeof setTimeout>|null>(null)
  const active=useRef(false)
  const inFlight=useRef(false)
  useEffect(()=>{
    active.current=true
    const cancel=()=>{
      generation.current++
      inFlight.current=false
      if(timer.current!==null)clearTimeout(timer.current)
      timer.current=null
    }
    const clear=()=>{
      cancel()
      setData(null);setLoading(false);setError(false)
    }
    window.addEventListener('focus',clear)
    window.addEventListener('blur',clear)
    window.addEventListener('pagehide',clear)
    document.addEventListener('visibilitychange',clear)
    return ()=>{
      active.current=false
      cancel()
      window.removeEventListener('focus',clear)
      window.removeEventListener('blur',clear)
      window.removeEventListener('pagehide',clear)
      document.removeEventListener('visibilitychange',clear)
    }
  },[])
  async function refresh(){
    if(inFlight.current||!active.current||document.visibilityState==='hidden')return
    inFlight.current=true
    const request=++generation.current
    if(timer.current!==null)clearTimeout(timer.current)
    setLoading(true);setError(false);setData(null)
    const deadline=Date.now()+SNAPSHOT_TTL_MS
    timer.current=setTimeout(()=>{
      generation.current++
      inFlight.current=false
      setData(null);setLoading(false);setError(false)
    },SNAPSHOT_TTL_MS)
    const current=()=>active.current&&request===generation.current&&Date.now()<deadline&&document.visibilityState!=='hidden'
    try{
      const response=await load()
      if(current())setData(response)
    }catch{if(current())setError(true)}
    finally{if(current()){inFlight.current=false;setLoading(false)}}
  }
  return {data,loading,error,refresh}
}
