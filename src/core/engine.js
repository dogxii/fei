import {dt} from '../config/balance.js'
// Drop one resolution step under sustained load. Return to a sharper
// picture only after several healthy samples, so an isolated open vista
// never causes repeated buffer reallocations between two stands of trees.
export function resolutionControl(){
  let level=0,healthy=0
  return ({fps,p95ms})=>{
    const strong=fps>=55&&p95ms<=27
    healthy=strong&&level>0?healthy+1:0
    if(fps<43&&level<3)level++
    else if(healthy>=4){level--;healthy=0}
    return 1-.12*level
  }
}
// Statistics omit loading and paused frames. Use the latest 300 frames to adjust resolution.
export function loop(step,draw,beforeSteps,onError){
  let last=0,acc=0,t=0,n=0,frame=0
  const times=new Float32Array(300)
  const report=()=>{
    const sorted=Array.from(times.slice(0,Math.min(times.length,n))).sort((a,b)=>a-b)
    const sum=sorted.reduce((a,b)=>a+b,0)
    return {fps:sum?+(1000*sorted.length/sum).toFixed(1):0,
      p95ms:Math.round(sorted[Math.floor(sorted.length*.95)]||0)}
  }
  function frameAt(now){
    const ms=last?now-last:0
    last=now
    const sec=Math.min(.0667,ms/1000)
    acc+=sec
    if(acc>=dt)beforeSteps?.(now)
    while(acc>=dt){step();acc-=dt}
    t+=sec
    const live=draw(t,sec,report,acc/dt)
    if(live&&frame++>6){
      times[n++%times.length]=ms
    }else if(!live)frame=0
  }
  function raf(now){
    try{frameAt(now)}
    catch(error){
      if(!onError)throw error
      // Stop scheduling a broken renderer. The recovery UI lives in the DOM.
      onError(error)
      return
    }
    requestAnimationFrame(raf)
  }
  requestAnimationFrame(raf)
}
