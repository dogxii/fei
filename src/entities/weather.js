import {smooth} from './ridge.js'

// Horizontal drift of the weather front in metres per unit of wind travel.
export const windX=5.8,windZ=2.3

// The world owns a single simulation clock. Time of day and the weather front
// can each be held independently. Particles and wind keep moving in both modes.
const hours=[6.76,6.76,12,18.16,22.35]
const fronts=[
  // elapsed seconds, layer coverage, valley mist, precipitation
  [0,.09,.01,0],[12,.14,.015,0],[34,.61,.085,0],[45,.46,.105,0],
  [63,.97,.36,.04],[75,1,.54,1],[89,.94,.41,.79],
  [104,.74,.67,0],[113,.48,1,0],[137,.12,.17,0],[154,.09,.01,0],
  [165,.62,.14,.32],[173,.48,.104,.04],[179,.33,.04,0],[195,.74,.16,0],[217,.37,.11,0],[231,.81,.28,.04],
  [247,.95,.38,.67],[259,.56,.37,.06],[276,.18,.16,0],[301,.09,.01,0]
]
const cycle=fronts[fronts.length-1][0]
const preset=[0,0,2,8,5]
const mix=(x,y,t)=>x+(y-x)*t
const {sin,cos,PI}=Math
function skyAt(w){
  const arc=(w.hour-6)*PI/12
  const height=sin(arc)
  // Keep a continuous direction through twilight. The disc fades behind
  // the mountain before the nocturnal light becomes visible.
  const elevation=.046+Math.max(0,height)*(.695+.396*height)+Math.max(0,-height)*.188
  const bearing=-.306+.736*cos(arc)-.48*height
  w.x=sin(bearing)*cos(elevation)
  w.y=sin(elevation)
  w.z=-cos(bearing)*cos(elevation)
  w.day=smooth((height+.27)/.418)
  w.gold=smooth((height+.238)/.23)*(1-smooth((height-.025)/.46))
  w.lamps=1-smooth((height+.201)/.33)
  w.disc=smooth((Math.abs(height)-.041)/.164)
}
function frontAt(w){
  let i=0
  while(w.front>=fronts[i+1][0])i++
  const a=fronts[i],b=fronts[i+1],f=smooth((w.front-a[0])/(b[0]-a[0]))
  w.cover=mix(a[1],b[1],f)
  w.mist=mix(a[2],b[2],f)
  w.fall=mix(a[3],b[3],f)
}
// A distant storm cell has a bearing and an acoustic travel time.
// A single diffuse pulse is confined to the cloud bank. Delayed thunder
// is an event on the world clock, so it can never fire during a pause.
function phenomena(w){
  const band=smooth((w.wet-.083)/.18)*(1-smooth((w.cover-.51)/.26))
  w.rainbow=band*w.day*(1-smooth((w.y-.31)/.37))*(1-smooth((w.fall-.05)/.31))
  const id=Math.floor((w.elapsed+22.6)/33)
  const age=w.elapsed+22.6-id*33
  w.bearing=.43+.87*sin(7.75*id)
  const storm=smooth((w.fall-.48)/.38)
  w.glow=storm*smooth(age/.156)*(1-smooth((age-.156)/.86))
  w.rumble=storm>0&&age>2.71&&age<3.12?id:0
}
function windAt(w){
  const gust=.13*sin(w.elapsed*.59)+.089*sin(w.elapsed*1.14)
  w.wind=.936+.68*w.cover+.49*w.fall+gust
}
export function createWeather({daytime=0,weather=0}={}){
  const w={daytime,weather,hour:hours[daytime],front:fronts[preset[weather]][0],
    wind:1,travel:0,elapsed:0,wet:0}
  skyAt(w)
  frontAt(w)
  windAt(w)
  w.wet=w.fall
  phenomena(w)
  return w
}
export function setWeather(w,key,value){
  w[key]=value
  // Returning to automatic resumes from the selected hour/front.
  if(!value)return
  if(key==='daytime'){
    w.hour=hours[value]
    skyAt(w)
  }else{
    w.front=fronts[preset[value]][0]
    frontAt(w)
    windAt(w)
    w.wet=w.fall
  }
  phenomena(w)
}
export function advanceWeather(w,dt){
  if(!w.daytime){
    w.hour=(w.hour+dt*(.057+.044*(1-w.day)))%24
    skyAt(w)
  }
  if(!w.weather){
    w.front=(w.front+dt)%cycle
    frontAt(w)
  }
  w.elapsed+=dt
  windAt(w)
  // Integrated displacement prevents a gust from teleporting the cloud deck.
  w.travel+=dt*w.wind
  w.wet+=(w.fall-w.wet)*(1-Math.exp(-dt*(w.wet<w.fall?.405:.042)))
  phenomena(w)
}
// One gradual snow line for the scene and soundscape. The high pass is
// colder than the same altitude over open water.
export function snowFraction(s){
  return smooth((s.y+37*s.ambience.mountain-88)/69)
}
