import {defaults,keyName} from './controls.js'

const chinese={
  code:'zh-CN',loading:'载入中…',retry:'重新载入',recover:'正在恢复画面…',
  unavailable:'需要支持 WebGL 2 的浏览器，请开启硬件加速。',failed:'场景资源加载失败',renderFailed:'画面中断，请重新载入。',
  labels:{world:'飞，拖动控制飞行方向',back:'上一种鸟',next:'下一种鸟',start:'开始飞行',
    origin:'出发地点',maker:'由 Dogxi 制作，在新标签页打开作者主页'},
  actions:{madeBy:'由',makerName:'Dogxi 制作',ridge:'雪岭',port:'城市',lake:'湖区',resume:'继续',setup:'设置',reset:'首页',windLabel:'风声',
    reverseLabel:'反转升降',metersLabel:'速度和高度',languageLabel:'语言',automatic:'自动',timeLabel:'时间',weatherLabel:'天气',cameraLabel:'镜头跟随'},
  camera:['动感','平稳'],
  daytime:['昼夜流转','清晨','正午','黄昏','夜晚'],
  weather:['自然变化','晴朗','多云','薄雾','雨雪'],
  keys:['转向','高空翻滚','起飞 / 爬升','俯冲','振翅','加速飞行','贴坡 / 掠海','落地','步行','环顾','视角 / 暂停','？'],
  muted:'开启声音',sound:'声音',mute:'静音',silent:'声音不可用',pause:'暂停',paused:'已暂停',options:'操作设置',
  first:'第一人称',chase:'背后视角',close:'关闭',back:'返回暂停菜单',
  touchLabel:'飞，单指拖动，长按悬停，双指按住加速，双指轻点暂停',
  touch:['下滑','上滑'],drag:'左右拖动',space:'空格',
  rollTouch:'同向横划两次，第二下按住倒飞',
  edit:'改键',keyboard:'按键',resetKeys:'恢复默认',applyKeys:'保存',cancel:'取消',
  legacy:'双击转向键翻滚',waiting:'按新键',reserved:'这个键不可用，请换一个',
  swapped:name=>'已与「'+name+'」交换按键',session:'仅本次生效，设备未能保存',
  bindings:{left:'左转',right:'右转',up:'俯冲',down:'起飞 / 爬升',rollLeft:'向左翻滚',
    rollRight:'向右翻滚',flap:'振翅',boost:'加速',view:'切换视角'}
}
const english={
  code:'en',loading:'Loading…',retry:'Reload',recover:'Restoring view…',
  unavailable:'WebGL 2 is required. Turn on hardware acceleration in your browser.',failed:'Couldn’t load the scenery',renderFailed:'The view stopped rendering. Reload to fly again.',
  labels:{world:'Fly. Drag to steer.',back:'Previous bird',next:'Next bird',start:'Start flying',
    origin:'Starting point',maker:'Made by Dogxi. Open the author’s website in a new tab.'},
  actions:{madeBy:'Made by',makerName:'Dogxi',ridge:'Ridge',port:'City',lake:'Lake',resume:'Resume',setup:'Settings',reset:'Home',windLabel:'Wind',
    reverseLabel:'Invert pitch',metersLabel:'Speed and altitude',languageLabel:'Language',automatic:'Auto',timeLabel:'Time',weatherLabel:'Weather',cameraLabel:'Camera motion'},
  camera:['Dynamic','Smooth'],
  daytime:['Day cycle','Dawn','Noon','Dusk','Night'],
  weather:['Dynamic','Clear','Cloudy','Mist','Rain / snow'],
  keys:['Steer','Roll at altitude','Take off / climb','Dive','Flap','Fly faster','Skim','Land','Walk','Look around','View / pause','?'],
  muted:'Unmute',sound:'Sound',mute:'Mute',silent:'Sound unavailable',pause:'Pause',paused:'Paused',options:'Controls and settings',
  first:'First person',chase:'Chase view',close:'Close',back:'Back to pause menu',
  touchLabel:'Fly. Drag to steer. Hold still to hover. Hold two fingers for speed. Two-finger tap to pause.',
  touch:['Drag down','Drag up'],drag:'Drag left or right',space:'Space',
  rollTouch:'Swipe twice. Hold the second to invert.',
  edit:'Edit keys',keyboard:'Key bindings',resetKeys:'Reset',applyKeys:'Save',cancel:'Cancel',
  legacy:'Double-tap steer to roll',waiting:'Press a key',reserved:'Unavailable. Try another key.',
  swapped:name=>'Swapped with '+name,session:'Changes apply to this session only.',
  bindings:{left:'Turn left',right:'Turn right',up:'Dive',down:'Take off / climb',rollLeft:'Roll left',
    rollRight:'Roll right',flap:'Flap',boost:'Fly faster',view:'Change view'},
  birds:['Gull','Falcon','Kite']
}
export const copyFor=(preference,language)=>{
  if(preference===1)return chinese
  if(preference===2)return english
  return !language||/^zh(?:-|$)/i.test(language)?chinese:english
}
export function bindingName(words,key,reverse){
  if(reverse&&(key==='up'||key==='down'))key=key==='up'?'down':'up'
  return words.bindings[key]
}
export function helpText(words,touch,reverse,layout=defaults,pad=false){
  const en=words===english
  const names={wingName:words.keys[4],keyNames:words.keys[10]}
  if(pad){
    const dive=reverse?'↓':'↑',climb=reverse?'↑':'↓'
    const left=en?'Left stick ':'左摇杆 '
    return {
      ...names,steer:left+'← →',rollHelp:en?'Hold LB / RB':'按住 LB / RB 连转',
      dive:left+dive,climb:left+climb+' / A',wings:en?'Tap or hold A':'轻点或按住 A',
      boostHelp:'RT',slopeHelp:left+dive+' + RT',keyHelp:'Y / Start',
      lookHelp:en?'Right stick':'右摇杆',secretHelp:en?'Hold B':'长按 B',
      landingHelp:en?'Hold '+dive+' until landing':'持续'+(reverse?'下拉':'上推')+'至触地',
      walkingHelp:en?'Release, then '+dive:'回中再'+(reverse?'下拉':'上推')
    }
  }
  const key=k=>keyName(layout,k,words.space)
  const pair=touch?words.touch:[key('up')+' / ↑',key('down')+' / ↓']
  const dive=pair[reverse?1:0],climb=pair[reverse?0:1]
  if(touch){
    const vertical=reverse?'up':'down'
    return {
      steer:words.drag,dive,climb,rollHelp:words.rollTouch,
      wingName:en?'Flap / hover':'振翅 / 悬停',wings:en?'Tap / hold still':'轻点 / 原地长按',
      boostHelp:en?'Hold two fingers':'双指按住',
      slopeHelp:en?'Two fingers '+vertical:'双指'+dive,
      lookHelp:en?'Hold still, then drag':'长按后拖动',
      keyNames:en?'Pause / view':'暂停 / 视角',keyHelp:en?'Two-finger tap':'双指轻点',
      landingHelp:en?'Hold '+vertical+' to land':dive+'并保持至触地',
      walkingHelp:en?'Lift, then drag '+vertical:'松开后再'+dive
    }
  }
  return {
    ...names,steer:key('left')+' / '+key('right')+'　← / →',dive,climb,
    wings:(en?'Tap or hold ':'轻点或按住')+key('flap'),
    boostHelp:(en?'Hold ':'按住 ')+key('boost'),
    rollHelp:key('rollLeft')+' / '+key('rollRight')+(en?' · Hold to spin':'　按住连转'),
    slopeHelp:dive+' + '+key('boost'),
    lookHelp:en?'Right-drag':'按住鼠标右键拖动',
    keyHelp:key('view')+' / Esc',
    secretHelp:en?'Hold B':'长按 B',
    landingHelp:en?'Hold '+dive+' to land':'按住 '+dive+' 至触地',
    walkingHelp:en?'Release, then press '+dive:'松开后再按 '+dive
  }
}
export function walkingText(words,touch,reverse,release,layout=defaults,pad=false){
  if(pad){
    const dir=reverse?'↓':'↑'
    if(words===english)return (release?'Center, then ':'')+dir+' to walk · A to fly'
    return (release?'回中再推 ':'左摇杆 ')+dir+' 步行　A 起飞'
  }
  const {dive,climb}=helpText(words,touch,reverse,layout)
  if(words===english){
    if(release)return 'Release, then '+(touch?dive.toLowerCase():'press '+dive)+' to walk'
    return dive+' to walk · '+climb+' to fly'
  }
  return (release?(touch?'松开再':'松开再按 '):'')+dive+' 步行　'+climb+' 起飞'
}
