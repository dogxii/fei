import {transitMix} from './transitMix.js'
import {birds,rand,wrap} from '../config/balance.js'
import {plantedSide} from '../entities/landing.js'
import {snowFraction} from '../entities/weather.js'

export const defaultWindVolume=60

let context,main,wind,flap,trees,leaves,traffic,tide,active=false,muted=false
let quill,steps,stalks,meadow,lastTurn=0
let splash,spray,lastSkim=0
let lastRelease=0,lastLanding=0
let train,ferry,rumble,lastGathering=0,lastHull=0,lastThunder=0,lastCare=0
let rainfall,crickets,resync=false
let mountain,drift,snow,gulls,contact,lastCall=0,owner,lastBeat=0,lastBrush=0,lastStep=0,onFoot=false
const voices=new Set()
// Decode in parallel with the shaders. The first press releases the
// prepared buffers, so no source starts before a user gesture.
let release,resuming
const gesture=new Promise(resolve=>{release=resolve})
function fadeEvents(){
  const t=context.currentTime
  for(const {gain,source,start} of voices){
    gain.cancelScheduledValues(t)
    if(start>=t){
      // Pending reflections must never fire after a pause or restart.
      gain.setValueAtTime(0,t)
      source.stop(t)
      continue
    }
    gain.setTargetAtTime(0,t,.009)
    source.stop(t+.046)
  }
  voices.clear()
}
function volume(){
  if(!context)return
  const audible=active&&!muted
  main.gain.setTargetAtTime(audible?.82:0,context.currentTime,audible?.055:.024)
  if(!audible)fadeEvents()
}
async function decode(name){
  const r=await fetch('assets/'+name+'.mp3')
  if(!r.ok)throw Error('Audio unavailable: '+r.status)
  return context.decodeAudioData(await r.arrayBuffer())
}
// Continuous layers share a master fader. Crossfade the loop point once,
// then track distance and direction without restarting at each passing tree.
function loop(bed,fade,spatial){
  const len=Math.round(bed.sampleRate*fade)
  for(let i=0;i<bed.numberOfChannels;i++){
    const buf=bed.getChannelData(i)
    for(let j=0;j<len;j++){
      const t=.5*Math.PI*j/len
      buf[buf.length-len+j]=buf[buf.length-len+j]*Math.cos(t)+buf[j]*Math.sin(t)
    }
  }
  const b=context.createBufferSource(),v=context.createGain()
  const p=spatial?context.createStereoPanner():null
  b.buffer=bed;b.loop=true
  // Specify both endpoints. A zero loop end can wrap to the silent
  // head of the recording instead of the head of the crossfade.
  b.loopStart=len/bed.sampleRate;b.loopEnd=bed.duration
  v.gain.value=0
  b.connect(v)
  if(p)v.connect(p).connect(main)
  else v.connect(main)
  gesture.then(()=>b.start(0,b.loopStart))
  return (t,gain,rate,pan,reset)=>{
    if(reset){
      v.gain.setValueAtTime(gain,t)
      b.playbackRate.setValueAtTime(rate,t)
      if(p)p.pan.setValueAtTime(pan,t)
      return
    }
    v.gain.setTargetAtTime(gain,t,spatial?.064:.3)
    b.playbackRate.setTargetAtTime(rate,t,spatial?.06:.28)
    if(p)p.pan.setTargetAtTime(pan,t,.055)
  }
}
// Tame the swells baked into the recording before crossfading the loop.
// Use one slow gain for both channels so the stereo image stays intact.
function settleWind(bed){
  const channels=Array.from({length:bed.numberOfChannels},(_,i)=>bed.getChannelData(i))
  const size=2*Math.round(bed.sampleRate*.11),length=channels[0].length
  const power=new Float64Array(Math.ceil(length/size))
  let total=0
  for(let j=0;j<power.length;j++){
    const start=j*size,end=Math.min(length,start+size)
    let energy=0
    for(const data of channels)for(let i=start;i<end;i++)energy+=data[i]*data[i]
    total+=energy
    power[j]=energy/(end-start)
  }
  if(!total)return
  const target=total/length
  const gains=power.map(value=>Math.min(1.085,Math.max(.63,(target/Math.max(value,1e-12))**.405)))
  for(const data of channels)for(let j=0;j<=gains.length;j++){
    const start=j*size-size*.5,end=Math.min(length,start+size)
    const a=gains[Math.max(0,j-1)],b=gains[Math.min(gains.length-1,j)]
    for(let i=Math.max(0,start);i<end;i++)data[i]*=a+(b-a)*(i-start)/size
  }
}

export function prepare(){
  if(context!==undefined)return !!context
  try{context=new AudioContext()}
  catch(error){
    // Audio may be disabled by the host even when WebGL is available.
    context=null
    console.warn('声音设备不可用',error)
    return false
  }
  main=context.createGain();main.gain.value=0;main.connect(context.destination)
  // Load independently. A delayed street recording must not hold up the wings.
  const load=(name,install)=>decode(name)
    .then(install)
    .catch(e=>console.error(name+' 音效加载失败',e))
  load('air',bed=>{settleWind(bed);wind=loop(bed,.63,true)})
  load('flap',bed=>{flap=bed})
  load('leaves',bed=>{leaves=bed;trees=loop(bed,.38,true)})
  load('rolling',bed=>{
    rumble=bed
    train=loop(transitMix(context,bed,true),.214,true)
    ferry=loop(transitMix(context,bed,false),.214,true)
    traffic=loop(bed,.42,true)
  })
  load('tide',bed=>{tide=loop(bed,.75,true)})
  load('alpine',bed=>{mountain=loop(bed,1.04,true)})
  load('powder',bed=>{snow=bed;drift=loop(bed,.79,true)})
  load('meadow',bed=>{stalks=bed;meadow=loop(bed,.89,true)})
  load('rain',bed=>{rainfall=loop(bed,.84,false)})
  load('night',bed=>{crickets=loop(bed,1.03,true)})
  load('furl',bed=>{quill=bed})
  load('prints',bed=>{steps=bed})
  load('skim',bed=>{
    splash=bed
    // The second stroke is a steady fine spray. Compensate for the
    // recorded swell before blending its ends, leaving the first tap dry.
    const sr=bed.sampleRate,start=Math.round(3.95*sr)
    const hiss=context.createBuffer(bed.numberOfChannels,Math.round(.889*sr),sr)
    for(let i=0;i<hiss.numberOfChannels;i++){
      const source=bed.getChannelData(i),target=hiss.getChannelData(i)
      for(let j=0;j<target.length;j++)target[j]=source[start+j]*Math.exp(1.46*(1-j/target.length))
    }
    spray=loop(hiss,.28,true)
  })
  load('gulls',bed=>{gulls=bed})
  load('brush',bed=>{contact=bed})
  volume()
  return true
}
export function unlock(){
  if(!prepare())return
  if(release){release();release=null}
  if(!resuming&&(context.state==='suspended'||context.state==='interrupted')){
    // A blocked resume can be retried on the next user activation.
    resuming=context.resume().catch(error=>console.warn('声音恢复失败',error))
      .finally(()=>{resuming=null})
  }
}
export function mix(on,off){
  if(on&&!active)resync=true
  active=on;muted=off;volume()
}

function play(buffer,start,rate,level,attack,decay,pan,hold=0,lag=0){
  if(!buffer||muted||level<.0001)return
  const room=owner.ambience.room
  strike(0,level,pan)
  for(const tap of [room.left,room.right,room.ceiling]){
    if(tap.gain>.025)strike(tap.delay,level*tap.gain,tap.pan)
  }
  function strike(delay,gain,side){
    const t=context.currentTime+delay+lag,b=context.createBufferSource(),v=context.createGain()
    b.buffer=buffer;b.playbackRate.value=rate
    v.gain.setValueAtTime(0,t)
    v.gain.linearRampToValueAtTime(gain,t+attack)
    if(hold)v.gain.setValueAtTime(gain,t+attack+hold)
    v.gain.exponentialRampToValueAtTime(.0001,t+attack+hold+decay)
    b.connect(v)
    let out=v
    if(delay){
      const filter=context.createBiquadFilter()
      filter.type='lowpass'
      filter.frequency.value=6300/(1+delay*7)
      filter.Q.value=.25
      out=out.connect(filter)
    }
    if(side){
      const p=context.createStereoPanner()
      p.pan.value=side;out=out.connect(p)
    }
    out.connect(main)
    const voice={source:b,gain:v.gain,start:t}
    voices.add(voice)
    b.onended=()=>voices.delete(voice)
    b.start(t,start)
    b.stop(t+attack+hold+decay+.01)
  }
}
export function update(s,weather,windVolume=defaultWindVolume){
  if(!context||!active)return
  const t=context.currentTime,a=s.ambience
  const reset=s!==owner||resync
  resync=false
  if(s!==owner){
    fadeEvents()
    lastTurn=0
    lastSkim=lastRelease=lastLanding=lastGathering=lastHull=0
    lastCare=0
    lastThunder=weather?.rumble||0
    owner=s;lastBeat=lastBrush=lastStep=lastCall=0;onFoot=false
  }
  const speed=Math.min(1,s.speed/25)
  const pass=a.passage
  // Let the natural thump of the wings come forward as the last trees
  // go by, even in the ambience-only build. Keep gusts out of the bus
  // for contacts, passing vehicles and nearby calls.
  const veil=(1-.52*pass.lull)*(1-.21*pass.light)*(1-.34*pass.cloud)
  // One perceptual control for open air and ridge wind.
  // Keep the ambience, wingbeats and nearby contacts on their own paths.
  const level=(windVolume/100)**1.5
  const air=level*(1-.9*s.closeUp)*(1-.26*a.treeLevel)*(1-.48*a.shelter)*veil
  const tuck=Math.min(1,Math.max(0,-s.pitch)*1.3)*speed
  const fall=weather?.fall??0,night=1-(weather?.day??1)
  const snowfall=fall*snowFraction(s),rain=fall-snowfall
  const near=Math.max(0,1-Math.max(0,s.y-4)/59)
  const flow=2.55+.198*Math.min(s.speed,30)+.079*Math.max(0,s.speed-30)+.83*((weather?.wind??1)-1)
  rainfall?.(t,rain*(2.87+near*1.07+.87*a.treeLevel)*(1-.82*a.shelter),
    .94+.127*speed-.22*a.shelter,0,reset)
  crickets?.(t,night*(1-.98*fall)*(1-a.mountain)*(1-.77*a.tide)*(1-.79*a.shelter)*
    (near*(.88+.57*a.grass)+.74*a.treeLevel)*(1-.36*speed),.94+.036*Math.sin(s.t*.24),a.treePan*.51,reset)
  // Vary the original take with the passing air. Leave a small opening
  // around a downstroke so its low thump stays distinct from the wind.
  const breeze=speed*(.038*a.headwind+.139*a.eddy)
  const beat=s.flap*Math.max(0,-Math.cos(s.phase-.22))
  const bed=flow*air*(.765-.17*a.mountain+.097*s.boost-.041*s.rush+.306*tuck)*(1+breeze-.14*beat)
  const rate=.68+s.speed*.015+.12*tuck+.33*breeze
  wind?.(t,bed,rate,.083*a.crosswind*speed,reset)
  mountain?.(t,level*veil*a.mountain*(.672+speed*.641+.77*tuck)*(.92-.4*a.treeLevel),
    .72+speed*.29+.062*Math.abs(s.bank)+.21*breeze,.3*Math.cos(s.headingCam+.62),reset)
  drift?.(t,veil*a.skim*(2.76+1.42*Math.abs(s.bank))+snowfall*.91,.71+.39*speed,.32*s.bank,reset)
  meadow?.(t,a.grass*(.16+speed*1.47),.76+speed*.48,.39*s.bank,reset)
  tide?.(t,1.91*a.tide,.9+.14*speed,a.tidePan,reset)
  const branches=(4.1-1.33*a.mountain)*a.treeLevel*(1-.34*pass.lull-.16*pass.light)
  trees?.(t,branches,.88-.17*a.mountain+.28*speed,a.treePan,reset)
  traffic?.(t,(.29+.079*rain)*a.carLevel,343/(343-a.closing),a.carPan,reset)
  const {rail,ship,contacts,impact,pan}=a.transit
  train?.(t,.76*rail.level,rail.rate,rail.pan,reset)
  ferry?.(t,.87*ship.level,ship.rate,ship.pan,reset)
  if(weather?.rumble&&lastThunder!==weather.rumble){
    lastThunder=weather.rumble
    const direction=.71*Math.sin(weather.bearing-s.headingCam)
    const strength=weather.fall*(1-.57*a.shelter)
    play(rumble,.17,.293,.112*strength,.293,2.36,direction,.313)
    play(rumble,2.49,.388,.076*strength,.336,2.53,direction*.64,.237,.617)
  }
  if(contacts!==lastHull){
    lastHull=contacts
    play(contact,.253,.78,.79*impact,.004,.18,pan,.018)
    play(quill,.42,.94,1.43*impact,.026,.23,pan,.13)
  }
  // The first tap comes from the feather, the softer hiss follows the
  // glancing stroke. Crossing individual wave crests can't repeat the tap.
  const w=a.wake
  if(w.scrapes!==lastSkim){
    lastSkim=w.scrapes
    play(splash,.148,1.14+speed*.14,3.75*w.volume,.003,.42,w.side*.77,.169)
  }
  const hiss=Math.max(0,1-(s.t-w.touch)*9)
  spray?.(t,hiss*w.volume*6.14,.65+s.speed*.012+.026*Math.sin(s.t*6.37),w.side*.74,reset)
  const d=a.droppings
  if(d.released!==lastRelease){
    lastRelease=d.released
    play(quill,.55,1.73,.28,.009,.085,0,.048)
  }
  if(d.hits!==lastLanding){
    lastLanding=d.hits
    const m=d.last,dx=wrap(m.x-s.x),dz=wrap(m.z-s.z)
    const distance=Math.hypot(dx,m.y-s.y,dz)
    if(distance<12){
      const volume=(1-distance/12)**2/(1+.31*distance**2)
      const side=(dx*Math.cos(s.headingCam)+dz*Math.sin(s.headingCam))/Math.max(.56,distance)
      const water=m.kind==='water'
      play(splash,.17,water?1.79:2.18,(water?1.36:m.soft?.34:.76)*volume,.004,water?.14:.054,side,.023)
      if(m.soft)play(stalks,.98,1.72,.45*volume,.006,.094,side)
      else if(!water)play(contact,.254,1.85,.063*volume,.003,.044,side)
    }
  }
  if(s.rolls!==lastTurn){
    lastTurn=s.rolls
    // The short rustle of the folding hand leads the broader stroke
    // across the body. Subsequent turns require a smaller push.
    const linked=s.rollTime>.5,side=s.rollDir
    const rate=.66+.243/birds[s.bird].stroke+.048*rand(s.rolls*3.7)
    play(quill,.497,1.12*rate,linked?.53:.82,.021,.247,.58*side,.215)
    play(flap,.231,rate,linked?.038:.066,.056,.243,-.46*side,.224)
  }
  const flock=a.flock
  const roost=flock.roost
  if(roost.bursts!==lastGathering){
    lastGathering=roost.bursts
    // The initial lift scatters to the sides. Never queue a voice for
    // every individual, even inside the strongest street reflection.
    play(flap,.16,1.43,.091*roost.level,.029,.261,.66*roost.pan-.31,.062)
    play(flap,.185,1.17,.074*roost.level,.038,.305,.64*roost.pan+.34,.137,.083)
    play(quill,.41,1.31,2.23*roost.level,.041,.429,.72*roost.pan,.234,.164)
  }
  if(flock.calls!==lastCall){
    lastCall=flock.calls
    play(gulls,lastCall%2?.058:3.71,.81+.135*rand(lastCall*3.7),
      3.25*flock.level*(1-.65*a.shelter)*(1-.77*night)*(1-.42*fall),.055,.44,flock.pan,.46)
  }
  if(s.care.sounds!==lastCare){
    lastCare=s.care.sounds
    const side=s.care.side
    play(quill,.42,side?.76:1.24,side?.29:.68,.028,side?.245:.18,-side*.23,.147)
    if(!side)play(quill,.52,.96,.46,.014,.153,.15,.22,.205)
  }
  if(s.beats!==lastBeat){
    lastBeat=s.beats
    // Let the air build through the downstroke. A long outer wing passes
    // the listener a little later and lower in pitch than a short one.
    const duration=s.period||birds[s.bird].stroke
    const rate=.66+.277/duration+.064*rand(lastBeat*9+s.bird)
    play(flap,.157,rate,.073*s.flap,.041,.242,-.21*s.bank,.081)
  }
  if(a.rustles!==lastBrush){
    lastBrush=a.rustles
    const offset=[.22,1.66,4.37,5.18][lastBrush%4]
    play(leaves,offset,(a.pine?.87:1.1)+.36*speed,3.7+speed,.025,.51,a.brushPan)
    if(a.pine)play(snow,.61,1.19,4.74,.034,.58,a.brushPan,.09)
  }
  const grounded=s.mode==='ground'
  const powder=s.landedOn==='snow'
  const grass=a.grass>.12&&stalks
  if(grounded&&!onFoot){
    if(powder){
      play(snow,.84,.79,2.23,.018,.293,0,.04)
      play(steps,.185,.79,.297,.009,.24,0,.21)
    }
    else if(grass)play(stalks,1.13,.83,1.2,.014,.29,0,.079)
    else play(leaves,4.47,.74,1.55,.008,.186,0)
  }
  onFoot=grounded
  if(s.stepCount!==lastStep){
    lastStep=s.stepCount
    if(grounded&&s.speed>.07){
      if(powder){
        const side=plantedSide(s)*.16
        play(steps,lastStep%2?.241:1.62,1.24+rand(lastStep)*.42,
          lastStep%2?.187:.431,.005,.144,side,.089)
        play(snow,.73+rand(lastStep)*.28,1.63+rand(lastStep+2)*.28,1.33,.009,.114,side)
        return
      }
      if(grass)play(stalks,.97+.53*rand(lastStep),1.19+.36*rand(lastStep+2),.85,.005,.135,plantedSide(s)*.14)
      else play(leaves,4.56+rand(lastStep)*.64,1.85,.68,.003,.074,plantedSide(s)*.11)
    }
  }
}
