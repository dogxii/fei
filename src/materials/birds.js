// The flight rig already defines a 1024-unit UV chart. Each species' bill,
// eye, fan and primary seams are drawn in that space, before skinning.
import {species} from '../entities/plumage.js'
import {random,surface,line,ellipse,ramp} from './field.js'

const colors=[
  {wing:'#b8cadd',edge:'#edf3f7',shade:'#8397ac',tips:'#303946',chest:'#f7f6ed',cap:'#eeeeea'},
  {wing:'#566677',edge:'#9fafa9',shade:'#334152',tips:'#263244',chest:'#f5e3be',cap:'#293847'},
  {wing:'#905739',edge:'#e2b877',shade:'#523027',tips:'#422d27',chest:'#bc8150',cap:'#cb975e'}
]

// Local y runs along the shaft. Slightly asymmetric edges overlap on
// the inside and taper into a round tip on the outside.
function vane(ctx,x,y,X,Y,width,ink,edge,bars=0,flare=.6){
  const d=Math.hypot(X-x,Y-y)
  ctx.save()
  ctx.translate(x,y)
  ctx.rotate(Math.atan2(y-Y,x-X)+Math.PI/2)
  const w=width*.53
  ctx.fillStyle=ink
  ctx.beginPath()
  ctx.moveTo(-flare*w,0)
  ctx.bezierCurveTo(-w,d*.42,-w*1.19,d*.95,-w*.18,d)
  ctx.bezierCurveTo(w*.77,d*.98,w,d*.94,w,d*.65)
  ctx.lineTo(flare*w,0)
  ctx.closePath()
  ctx.fill()
  ctx.lineWidth=Math.max(.65,w*.07)
  ctx.strokeStyle=edge
  ctx.stroke()
  ctx.clip()
  ctx.fillStyle=ramp(ctx,-w,0,w,0,'#0b101c91','#241f2011','#fff5dc30','#0b162849')
  ctx.fillRect(-w*1.2,0,w*2.3,d)
  for(let i=1;i<=bars;i++){
    const t=d*(1-i/(bars+1))
    ctx.fillStyle='#16122064'
    ctx.beginPath()
    ctx.moveTo(-w,t-5)
    ctx.lineTo(0,t)
    ctx.lineTo(w,t-4)
    ctx.lineTo(w,t+d*.048)
    ctx.lineTo(0,t+d*.062)
    ctx.lineTo(-w,t+d*.052)
    ctx.fill()
  }
  if(d>58){
    for(let row=2;row<d/5;row++){
      const p=row*5
      line(ctx,'#fff5d91b',1,-w,p+8,0,p)
      line(ctx,'#06192a1c',1,w,p+12,0,p)
    }
    line(ctx,'#fff3db62',1.4,-w*.08,6,0,d*.96)
  }
  ctx.restore()
}

function trace(values,t){
  const u=Math.min(1,Math.max(0,t))*(values.length-1)
  const i=Math.min(values.length-2,Math.floor(u))
  return values[i]+(values[i+1]-values[i])*(u-i)
}

function wing(ctx,d,id,p,rng){
  const [left,right]=d.wing
  const front=x=>trace(d.front,(x-left)/(right-left))
  const rear=x=>trace(d.rear,(x-left)/(right-left))
  const mid=x=>front(x)*.51+rear(x)*.49
  const x0=630
  ctx.fillStyle=ramp(ctx,0,42,0,455,p.edge,p.wing,p.shade)
  ctx.fillRect(0,0,x0+2,455)
  // Long outer primaries radiate from the wrist. Their ends separate
  // from one another as the hand extends, especially on the kite.
  for(let i=d.ends.length-1;i>=0;i--){
    const end=d.ends[i]
    const seam=(j,x)=>{
      if(j<0)return front(x)
      if(j===d.seams.length)return Math.max(rear(x),d.seams[j-1][1]+31)
      const [a,b,c]=d.seams[j]
      return x<810?a+(b-a)*(x-630)/180:b+(c-b)*(x-810)/190
    }
    const y=(seam(i-1,end)+seam(i,end))*.5
    const span=seam(i,x0)-seam(i-1,x0)
    const origin=seam(i-1,x0)+span*.42
    const start=486
    const dy=(y-origin)/(end-x0)
    const Y=origin-dy*(x0-start)
    vane(ctx,start,Y,end,y,Math.max(32,span*1.45),id===0&&i>3?p.shade:p.tips,p.shade,id===1?7:2,1.06)
    if(!id&&i<4)ellipse(ctx,'#fffdf1',end-23,y-8,14,8,Math.atan(dy))
  }
  for(let i=0;i<d.secondaries.length-1;i++){
    const a=d.secondaries[i],b=d.secondaries[i+1],x=(a+b)*.5
    vane(ctx,x*.83+32,mid(x)-68,x,rear(x)+7,(b-a)*1.47,id?p.shade:p.wing,
      id?'#b0a384':'#edf5ff',id===1?6:0,.85)
  }
  for(let row=6;row>=0;row--){
    const w=21+row*3.9
    for(let x=8+row%2*w*.46;x<729-row*18;x+=w*.86){
      const f=front(x),length=(rear(x)-f)*.68
      const offset=row/6*length
      const y=f+offset+15+rng()*9
      const power=1-row/7
      const X=x+17+Math.max(0,x-350)*.14
      const shade=rng()>.61?p.shade:p.wing
      vane(ctx,x-16,y-74-power*19,X,y,w*1.32,shade,p.edge,id===1&&row>3?2:0,.71)
    }
  }
}

function tail(ctx,d,id,p){
  const [x,y,to]=d.tail
  const fan=d.fan
  for(let i=1;i<fan.length;i++){
    const lane=.5*(fan[i]+fan[i-1]),a=lane/265
    const end=to+(id===2?46*Math.abs(a)-49:3-31*a*a)
    vane(ctx,x+lane*.16,y-9,x+lane,end,(fan[i]-fan[i-1])*1.26,
      id?p.shade:p.chest,p.edge,id===1?8:id===2?5:0,.21)
  }
}

function head(ctx,d,id,p,rng){
  const [x,y,rx,ry]=d.eye
  const [nx,ny,ax,ay]=d.nare
  ctx.save()
  ctx.beginPath()
  ctx.rect(498,468,526,556)
  ctx.clip()
  ctx.fillStyle=ramp(ctx,x,y-113,x,810,p.cap,p.cap,p.chest)
  ctx.fillRect(498,468,526,556)
  if(id===1){
    // A pale throat wraps around the dark malar stripe below the eye.
    ctx.fillStyle=ramp(ctx,650,644,870,812,p.chest,'#f2d8b0','#b69c77')
    ctx.beginPath()
    ctx.moveTo(606,642)
    ctx.quadraticCurveTo(644,636,667,662)
    ctx.quadraticCurveTo(696,713,740,736)
    ctx.quadraticCurveTo(727,669,714,655)
    ctx.bezierCurveTo(754,619,817,649,866,603)
    ctx.quadraticCurveTo(864,643,807,654)
    ctx.quadraticCurveTo(874,667,917,723)
    ctx.lineTo(943,876)
    ctx.lineTo(584,839)
    ctx.fill()
    for(let i=0;i<220;i++){
      const u=590+rng()*293,v=511+rng()*83
      line(ctx,rng()<.55?'#92b7ca40':'#03102341',1.4,u,v,u+12+rng()*20,v-2+(u-690)*.04)
    }
  }
  // Throat and breast grain, including the falcon's short dark bars.
  for(let i=0;i<1900;i++){
    const X=500+rng()*540,Y=480+rng()*550
    if(Y>773&&id){
      ellipse(ctx,id===1?'#4435348a':'#6841257d',X,Y,2+rng()*4,1.6+rng(),.63*(rng()-.5))
    }else line(ctx,rng()>.53?'#fffed420':'#20223721',.9,X,Y,X+6+rng()*15,Y+rng()*5)
  }
  if(id===2){
    ellipse(ctx,p.shade,x+44,y-9,94,16,-.15)
    for(let i=0;i<150;i++){
      const X=651+rng()*250,Y=520+rng()*235
      line(ctx,'#ffe0a152',1.6,X,Y,X+rng()*32+7,Y+6)
    }
  }
  const beak=ramp(ctx,nx-63,ny+16,nx+43,ny-32,
    id?'#171e2e':'#e78822',id?'#405564':'#ffcb36','#f8b72f')
  ctx.fillStyle=beak
  ctx.beginPath()
  ctx.moveTo(475,ny-35)
  ctx.quadraticCurveTo(nx,ny-55,nx+32,ny-21)
  ctx.quadraticCurveTo(nx+18,ny,nx+58,ny+34)
  ctx.lineTo(nx+21,ny+66)
  ctx.lineTo(475,ny+114)
  ctx.fill()
  const gape=d.gape
  for(let i=1;i<gape.length;i++){
    line(ctx,'#382622',2.3,...gape[i-1],...gape[i])
  }
  ellipse(ctx,'#ffde70',nx,ny,ax*1.36,ay*1.55,-.33)
  ellipse(ctx,'#35271d',nx,ny,ax,ay,-.33)
  if(!id)ellipse(ctx,'#c5522c',534,670,11,8)
  ellipse(ctx,'#1a181b',x,y,rx*1.31,ry*1.25)
  ellipse(ctx,id===1?'#f0b334':'#da8c21',x,y,rx*1.17,ry*1.11)
  ellipse(ctx,'#171a1e',x,y,rx,ry)
  ellipse(ctx,id===1?'#673e23':'#bb7d28',x,y+1,rx*.89,ry*.88)
  ellipse(ctx,'#080c12',x,y,rx*(id===1?.75:.59),ry*(id===1?.75:.59))
  ellipse(ctx,'#b3e2f69c',x-rx*.11,y-ry*.47,rx*.69,ry*.27,-.1)
  ellipse(ctx,'#fffef7',x-rx*.34,y-ry*.39,rx*.16,ry*.16)
  ctx.restore()
}

export function plumage(id){
  const d=species[id],p=colors[id]
  const rng=random(901+id)
  const ctx=surface(1024)
  ctx.lineCap='round'
  wing(ctx,d,id,p,rng)
  tail(ctx,d,id,p)
  head(ctx,d,id,p,rng)
  return ctx.canvas
}
