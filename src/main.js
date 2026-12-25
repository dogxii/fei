// 飞 (Fly) · 原作者 Dogxi · https://dogxi.me/
import {gamepadReader,controller} from './core/gamepad.js'
import {padMenu} from './core/padMenu.js'
import {advanceView} from './core/camera.js'
import {smooth} from './entities/ridge.js'
import {copyFor,helpText,walkingText} from './core/language.js'
import {sampler} from './core/sample.js'
import {seaY} from './entities/bridge.js'
import {clamp,birds,dt,steerReach} from './config/balance.js'
import {commandFor,controls} from './core/controls.js'
import {touchControls} from './core/touch.js'
import {keyEditor,savedKeys} from './core/keyEditor.js'
import {flight,tick} from './entities/flight.js'
import {sense} from './entities/ambience.js'
import {makeCity} from './entities/city.js'
import {createWeather,advanceWeather,setWeather} from './entities/weather.js'
import {world} from './core/world.js'
import {loop,resolutionControl} from './core/engine.js'
import * as audio from './systems/audio.js'
const el=id=>document.getElementById(id),canvas=el('world'),panel=el('panel'),recovery=el('recovery')
const prefs={mute:0,windVolume:audio.defaultWindVolume,bird:1,site:1,reverse:0,meters:0,language:0,daytime:0,weather:0,camera:0}
// Persisted site numbers keep the original City and Ridge values.
const sites=['port','ridge','lake']
const order=Array.from(el('origin').children,item=>sites.indexOf(item.id))
const choices={site:sites.length,bird:birds.length,language:3,daytime:5,weather:5,windVolume:101}
for(const key in prefs){
  try{
    const raw=localStorage.getItem('urban-birds:'+key)
    if(raw===null||raw==='')continue
    const n=Number(raw)
    if(Number.isInteger(n)&&n>=0&&n<(choices[key]??2))prefs[key]=n
  }catch{}
}
let words=copyFor(prefs.language,navigator.language)
const weather=createWeather(prefs)
const windVolume=el('windVolume')
windVolume.value=prefs.windVolume
function showWindVolume(){
  const value=windVolume.value+'%'
  windVolume.style.setProperty('--level',value)
  windVolume.setAttribute('aria-valuetext',value)
}
showWindVolume()
const skyFields=['daytime','weather']
function translate(){
  words=copyFor(prefs.language,navigator.language)
  document.documentElement.lang=words.code
  for(const [id,label] of Object.entries(words.labels))el(id).setAttribute('aria-label',label)
  for(const [id,text] of Object.entries(words.actions))el(id).textContent=text
  el('settings').querySelectorAll('dt').forEach((item,i)=>{item.textContent=words.keys[i]})
  el('retry').textContent=words.retry
  el('language').value=String(prefs.language)
  for(const key of [...skyFields,'camera']){
    const select=el(key)
    select.replaceChildren(...words[key].map((label,i)=>new Option(label,String(i))))
    select.value=String(prefs[key])
  }
  el('audioLabel').textContent=el('audioEnabled').disabled?words.silent:words.sound
}
translate()
el('loading').textContent=words.loading
function save(key,value){
  prefs[key]=value
  if(key==='language')translate()
  try{localStorage.setItem('urban-birds:'+key,value)}catch{}
  ui()
}
const keys=controls(),fingers=touchControls(),pad=controller(),readPads=gamepadReader(navigator)
let layout=savedKeys()
const editor=keyEditor(value=>{
  if(value)layout=value
  ui()
})
const display=sampler()
let city,game
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)')
let approach=0
const player=(bird=prefs.bird,site=prefs.site)=>flight(bird,site,prefs.camera)
let scene='loading',s=player(),view=0,touch=null,stick=null,clock=0,hud=-1
const input={x:0,y:0,flap:false,boost:false,hover:false,forward:0,roll:0,spin:0,drop:false}
let glance=null,focused=true
let mode='air',walkHint=0,displayed=-1
let fadeAt=Infinity
function showControls(){
  document.body.classList.remove('quiet')
  fadeAt=clock+1.85
}
function mobile(){return !pad.active&&(touch??(matchMedia('(pointer:coarse)').matches||innerWidth<680))}
function device(isTouch){
  if(editor.active||stick||glance||fingers.active)return
  const changed=pad.active||mobile()!==isTouch
  if(pad.active)pad.leave()
  touch=isTouch
  if(changed)ui()
}
function updateMode(live){
  const onFoot=s.mode==='ground'
  if(mode!==s.mode&&onFoot&&!s.perch&&!walkHint)walkHint=clock+3.2
  mode=s.mode
  const hint=el('walking')
  hint.hidden=!live||mobile()||!onFoot||!!s.perch||clock>=walkHint
  if(!hint.hidden){
    hint.classList.toggle('snow',s.landedOn==='snow')
    hint.textContent=walkingText(words,mobile(),prefs.reverse,s.release,layout,pad.active)
  }
}
function icon(id,ref,label){
  el(id).querySelector('use').setAttribute('href','#'+ref)
  el(id).setAttribute('aria-label',label)
  el(id).title=label
}
function ui(){
  const live=scene==='flight',paused=scene==='pause',title=scene==='title'
  document.body.dataset.scene=scene
  el('title').hidden=!title
  for(const [site,id] of sites.entries())el(id).setAttribute('aria-pressed',String(site===prefs.site))
  el('bar').hidden=scene==='loading'||paused||live&&mobile()
  el('loading').hidden=scene!=='loading'
  el('sound').hidden=!title||el('audioEnabled').disabled
  el('audioEnabled').checked=!prefs.mute&&!el('audioEnabled').disabled
  windVolume.disabled=!el('audioEnabled').checked
  updateMode(live)
  el('readout').hidden=!live||!prefs.meters
  icon('options',live?'stop':'adjust',live?words.pause:words.options)
  icon('sound',prefs.mute?'audioOff':'audioOn',prefs.mute?words.muted:words.mute)
  el('pov').textContent=view?words.chase:words.first
  el('reverse').checked=!!prefs.reverse
  el('meters').checked=!!prefs.meters
  const narrow=mobile()
  document.body.classList.toggle('touchUI',narrow)
  document.body.classList.toggle('pad',pad.active)
  showControls()
  const help=helpText(words,narrow,prefs.reverse,layout,pad.active)
  for(const [id,text] of Object.entries(help))el(id).textContent=text
  if(panel.open)menuLabels(!el('settings').hidden)
  el('editKeys').hidden=narrow||pad.active
  canvas.setAttribute('aria-label',narrow?words.touchLabel:words.labels.world)
  el('secretName').hidden=el('secretHelp').hidden=narrow
  editor.refresh(words,prefs.reverse)
  audio.mix(live&&!document.hidden,prefs.mute)
}
function resetInput(){
  pad.block()
  clearManual()
}
function clearManual(){
  keys.clear(input)
  input.lookX=input.lookY=0
  if(glance&&canvas.hasPointerCapture(glance.id))canvas.releasePointerCapture(glance.id)
  glance=null
  if(stick&&canvas.hasPointerCapture(stick.id))canvas.releasePointerCapture(stick.id)
  stick=null
  fingers.clear()
  el('stick').hidden=true
}
function start(){
  if(recovery.open||scene!=='title'||panel.open)return
  audio.unlock()
  pad.block()
  scene='flight';ui()
  canvas.focus({preventScroll:true})
}
function menuLabels(settings){
  el('caption').textContent=settings?words.actions.setup:words.paused
  el('closeBtn').setAttribute('aria-label',scene==='pause'?words.back:words.close)
}
function panelPage(settings){
  pad.block()
  menuLabels(settings)
  el('menu').hidden=settings
  el('settings').hidden=!settings
  panel.classList.toggle('details',settings)
  if(!panel.open)panel.showModal()
  el(settings?'closeBtn':'resume').focus({preventScroll:true})
  panel.scrollTop=0
  if(settings)el('settings').scrollTop=0
}
function pause(){
  if(panel.open||scene==='loading')return
  const live=scene==='flight'
  resetInput()
  display.reset()
  if(live)scene='pause'
  ui()
  panelPage(!live)
}
function close(){
  if(recovery.open)return
  pad.block()
  if(scene==='pause'){
    audio.unlock()
    scene='flight'
  }
  panel.close();ui()
  if(scene==='flight')canvas.focus({preventScroll:true})
}
function back(){
  if(editor.active)editor.back()
  else if(scene==='pause'&&!el('settings').hidden){panelPage(false);el('setup').focus()}
  else close()
}
function restart(){
  panel.close();resetInput();scene='title';view=approach=0;s=player();ui()
  el('start').focus({preventScroll:true})
}
function choose(dir){
  s=player((prefs.bird+dir+birds.length)%birds.length)
  save('bird',s.bird)
}
function button(id,fn){
  el(id).onclick=e=>{if(e.detail)e.currentTarget.blur();fn()}
}
button('sound',()=>save('mute',prefs.mute^1))
button('options',pause)
button('setup',()=>panelPage(true))
button('editKeys',()=>editor.open(layout))
button('closeBtn',back)
button('resume',close)
button('reset',restart)
function changeView(){
  view^=1
  if(scene==='pause')close()
  else ui()
}
button('pov',changeView)
el('audioEnabled').onchange=e=>save('mute',Number(!e.target.checked))
windVolume.oninput=showWindVolume
windVolume.onchange=()=>save('windVolume',windVolume.valueAsNumber)
button('back',()=>choose(-1))
button('next',()=>choose(1))
for(const [site,id] of sites.entries())button(id,()=>{
  if(scene!=='title'||prefs.site===site)return
  s=player(prefs.bird,site)
  game.resetLight()
  save('site',site)
})
button('start',start)
button('retry',()=>location.reload())
for(const id of ['meters','reverse'])el(id).onchange=e=>save(id,Number(e.target.checked))
el('language').onchange=e=>{save('language',Number(e.target.value));displayed=-1}
el('camera').onchange=e=>{
  s.cameraMode=Number(e.target.value)
  if(scene==='title')s.camBlend=s.cameraMode
  save('camera',s.cameraMode)
}
for(const key of skyFields)el(key).onchange=e=>{
  const value=Number(e.target.value)
  setWeather(weather,key,value)
  game.resetLight()
  dirty=true
  save(key,value)
}
addEventListener('languagechange',()=>{
  if(!prefs.language&&scene!=='loading'){translate();ui();displayed=-1}
})
panel.oncancel=e=>{e.preventDefault();back()}
function loseFocus(){
  editor.blur()
  resetInput()
  if(scene==='flight')pause()
}
addEventListener('blur',()=>{focused=false;loseFocus()})
addEventListener('focus',()=>{focused=true})
document.addEventListener('visibilitychange',()=>{if(document.hidden)loseFocus()})
addEventListener('keydown',e=>{
  if(recovery.open)return
  if(editor.active){editor.keydown(e);return}
  if(e.ctrlKey||e.altKey||e.metaKey||e.isComposing||scene==='loading')return
  if(pad.active)device(false)
  if(e.target.matches('select')||e.target===windVolume&&e.code.startsWith('Arrow'))return
  const k=e.code
  if(k==='Tab'||k==='KeyP')device(false)
  if(k==='KeyP'||k==='Escape'){
    e.preventDefault()
    if(!e.repeat)panel.open?(k==='KeyP'?close():back()):pause()
    return
  }
  if(panel.open)return
  if((k==='Enter'||k==='Space')&&e.target.matches('input,button,a'))return
  const action=k==='KeyB'?'drop':commandFor(layout,k)
  if(!action&&k!=='Enter')return
  const shift=k==='ShiftLeft'||k==='ShiftRight'
  if(!shift)e.preventDefault()
  if(e.repeat)return
  device(false)
  // Modifier keys must not launch a flight while navigating the title.
  if(scene==='title'){
    if(action==='boost'){keys.press(k,action,e.timeStamp);return}
    if(shift||action==='view'||action==='drop')return
  }
  audio.unlock()
  if(action==='view'){changeView();return}
  if(scene==='title')start()
  if(action&&scene==='flight')keys.press(k,action,e.timeStamp,layout.legacy)
})
addEventListener('keyup',e=>{
  if(editor.active)editor.keyup(e)
  keys.release(e.code,e.timeStamp)
})
addEventListener('focusin',showControls)
addEventListener('pointermove',e=>{
  if(e.pointerType==='mouse'&&scene==='flight'&&!glance)showControls()
})
addEventListener('pointerdown',e=>{
  if(scene==='loading'||recovery.open)return
  showControls()
  audio.unlock()
  if(e.pointerType==='touch'||e.pointerType==='pen')device(true)
  else if(pad.active||e.pointerType==='mouse')device(false)
},{capture:true})
// Protect the game surface without intercepting scrolling or native
// select/range interaction in the options dialog.
const prevent=e=>e.preventDefault()
for(const name of ['selectstart','dragstart','contextmenu']){
  document.addEventListener(name,e=>{if(!e.target.closest?.('select,input'))prevent(e)})
}
for(const name of ['touchmove','gesturestart','gesturechange']){
  canvas.addEventListener(name,prevent,{passive:false})
}
canvas.onpointerdown=e=>{
  if(e.pointerType==='touch'||e.pointerType==='pen'){
    if(stick||glance||e.button!==0)return
    const starting=scene==='title'
    start()
    if(scene!=='flight')return
    e.preventDefault()
    if(fingers.down(e.pointerId,e.clientX,e.clientY,e.timeStamp,starting))canvas.setPointerCapture(e.pointerId)
    return
  }
  if(fingers.active)return
  if(scene==='flight'&&!glance&&e.button===2){
    canvas.setPointerCapture(e.pointerId)
    glance={id:e.pointerId,x:e.clientX,y:e.clientY,dx:0,dy:0}
    return
  }
  if(stick||e.button!==0)return
  start()
  if(scene!=='flight')return
  canvas.setPointerCapture(e.pointerId)
  stick={id:e.pointerId,x:e.clientX,y:e.clientY,dx:0,dy:0,turn:0,since:e.timeStamp}
}
canvas.onpointermove=e=>{
  if(fingers.owns(e.pointerId)){
    fingers.drag(e.pointerId,e.clientX,e.clientY,e.timeStamp,innerWidth,innerHeight)
    return
  }
  if(glance?.id===e.pointerId){
    const reach=clamp(innerWidth*.32,126,356)
    glance.dx=clamp((e.clientX-glance.x)/reach,-1,1)
    glance.dy=clamp((glance.y-e.clientY)/clamp(innerHeight*.29,97,211),-1,1)
    return
  }
  if(stick?.id!==e.pointerId)return
  stick.x=e.clientX-clamp(e.clientX-stick.x,-steerReach,steerReach)
  stick.y=e.clientY-clamp(e.clientY-stick.y,-54,54)
  stick.dx=e.clientX-stick.x;stick.dy=e.clientY-stick.y
  if(!stick.turn&&e.timeStamp-stick.since<235&&Math.abs(stick.dx)>Math.max(28,Math.abs(stick.dy)*1.6)){
    stick.turn=Math.sign(stick.dx)
    keys.taps.press(stick.turn,e.timeStamp)
  }
  const marker=el('stick')
  marker.hidden=false;marker.style.left=stick.x+'px';marker.style.top=stick.y+'px'
  const dx=stick.dx/steerReach,dy=stick.dy/54,k=37/Math.max(1,Math.hypot(dx,dy))
  marker.firstElementChild.style.transform='translate('+dx*k+'px,'+dy*k+'px)'
}
canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{
  if(fingers.owns(e.pointerId)){
    if(e.type!=='pointerup'){fingers.clear();return}
    fingers.drag(e.pointerId,e.clientX,e.clientY,e.timeStamp,innerWidth,innerHeight)
    const action=fingers.up(e.pointerId,e.timeStamp)
    if(action==='pause')pause()
    else if(action==='beat')keys.beat()
    return
  }
  if(glance?.id===e.pointerId)glance=null
  if(stick?.id===e.pointerId){
    if(e.type!=='pointerup')keys.taps.reset()
    else if(stick.turn)keys.taps.release(stick.turn,e.timeStamp)
    stick=null;el('stick').hidden=true
  }
}
function pollPad(now){
  const was=pad.active
  const enabled=focused&&!document.hidden&&!recovery.open&&scene!=='loading'
  const command=pad.poll(readPads(),enabled?(panel.open?'panel':scene):null,now)
  if(command==='disconnect'){
    if(scene==='flight')pause()
    else ui()
    return
  }
  if(!enabled)return
  if(editor.active){
    if(command==='back'||command==='pause')back()
    if(pad.active)pad.leave()
    return
  }
  if(pad.active&&!was){
    clearManual()
    audio.unlock()
    ui()
  }
  if(!command)return
  if(command==='pause'){panel.open?close():pause();return}
  if(panel.open){command==='back'?back():padMenu(panel,command);return}
  if(scene==='title'){
    if(command==='accept')start()
    if(command==='prev'||command==='left')choose(-1)
    if(command==='next'||command==='right')choose(1)
    if(command==='site'||command==='up'||command==='down'){
      const delta=command==='up'?-1:1
      const index=(order.indexOf(prefs.site)+delta+order.length)%order.length
      el(sites[order[index]]).click()
    }
    if(command==='sound'&&!el('sound').hidden)el('sound').click()
  }else if(command==='view')changeView()
}
function step(){
  if(recovery.open||scene==='pause')return
  clock+=dt
  if(scene!=='flight')return
  advanceWeather(weather,dt)
  if(clock>=fadeAt){
    fadeAt=Infinity
    document.body.classList.add('quiet')
  }
  keys.sample(input,stick,prefs.reverse)
  input.lookX=glance?.dx||0
  input.lookY=glance?.dy||0
  if(touch)fingers.sample(input,prefs.reverse,performance.now(),innerWidth,innerHeight)
  pad.apply(input,prefs.reverse)
  const wasHeld=s.release
  display.save(s)
  tick(s,input,city,clock,weather)
  if(pad.active&&!reduceMotion.matches)pad.feedback(s)
  if(mode!==s.mode||wasHeld!==s.release)updateMode(true)
  if(clock>=walkHint&&!el('walking').hidden)el('walking').hidden=true
}
const quality=resolutionControl()
let frames=0,budget=1,dirty=true,failed=false,ready=false,warm=0
// Keep Retry above any existing dialog. Preserve the settings draft or
// paused flight underneath while the browser restores its WebGL context.
function interrupt(message,temporary=false){
  if(failed)return
  failed=!temporary
  loseFocus()
  el('problem').textContent=message
  el('retry').hidden=false
  if(!recovery.open)recovery.showModal()
}
function fail(error){
  console.error(error)
  interrupt(scene==='loading'?words.failed:words.renderFailed)
}
recovery.oncancel=e=>e.preventDefault()
canvas.addEventListener('webglcontextlost',e=>{
  e.preventDefault()
  interrupt(words.recover,true)
})
canvas.addEventListener('webglcontextrestored',()=>{
  if(failed||!recovery.open)return
  game?.resetLight()
  if(scene==='loading')warm=0
  dirty=true
  recovery.close()
  el('retry').hidden=true
  ui()
})
addEventListener('resize',()=>{fingers.clear();dirty=true;ui()})
// A missing portrait should not delay or shift the title controls.
addEventListener('load',()=>{
  const avatar=el('avatar')
  avatar.onload=()=>{el('portrait').hidden=false}
  avatar.src='assets/dogxi.jpg'
},{once:true})
async function boot(){
  if(!canvas.getContext('webgl2',{antialias:true,powerPreference:'high-performance'})){
    interrupt(words.unavailable)
    return
  }
  city=makeCity()
  game=world(canvas,city,prefs.bird,weather)
  await game.ready
  if(!audio.prepare()){
    el('audioEnabled').disabled=true
    el('audioLabel').textContent=words.silent
  }
  ready=true
}
boot().catch(fail)
loop(step,(t,d,report,f)=>{
  if(recovery.open||(scene==='pause'&&!dirty))return false
  if(scene==='loading'){
    if(!ready)return false
    // The title renders to a small, blurred frame. Compile the full-flight
    // passes on the hidden canvas first, before accepting input. A throwaway
    // state lets the flocks and wind appear without advancing the real flight.
    if(warm<2){
      const site=warm?s.site:s.site===0?1:0
      const preview=flight(s.bird,site)
      sense(preview,city,clock)
      game.draw(preview,0,'flight',clock,d)
      warm++
      return false
    }
    game.draw(s,view,'title',clock,d)
    scene='title'
    ui()
  }else if(scene==='flight'){
    // Resizing the drawing buffer clears it. Finish the resize before
    // rendering so a quality change always presents a complete frame.
    if(++frames%120===0){
      const next=quality(report())
      if(next!==budget){budget=next;game.resolution(budget)}
    }
    approach=advanceView(approach,view,d,reduceMotion.matches)
    game.draw(display.pose(s,f),smooth(approach),scene,clock-(1-f)*dt,d)
  }else game.draw(s,smooth(approach),scene,clock,d)
  // Present the species name and its rendered model in the same frame.
  if(scene==='title'&&displayed!==s.bird){
    displayed=s.bird
    el('species').textContent=words.birds?.[displayed]||birds[displayed].name
  }
  dirty=false
  if(scene!=='flight')return false
  audio.update(s,weather,prefs.windVolume)
  if(prefs.meters&&t-hud>.15){
    el('readout').textContent=Math.round(s.speed*3.6)+' km/h　'+Math.round(s.y-seaY)+' m'
    hud=t
  }
  return true
},pollPad,fail)
