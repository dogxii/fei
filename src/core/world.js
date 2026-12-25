import {precipitation} from './precipitation.js'
import {vortices} from './vortices.js'
import {featherUniforms} from '../entities/featherWeather.js'
import {pastures} from './pastures.js'
import {highlands} from './highlands.js'
import {grass} from './grass.js'
import {droppingsView} from './droppings.js'
import * as T from '../lib/three.js'
import {portrait} from './portrait.js'
import {atmosphere,shadow as cityShadow} from './atmosphere.js'
import {lightFeathers} from './flightLight.js'
import {seabirdView} from './seabirds.js'
import {streets} from './streets.js'
import {contact} from '../entities/legs.js'
import {bird} from '../entities/bird.js'
import {birds} from '../config/balance.js'
import {cameraRig} from './camera.js'
import {species} from '../entities/plumage.js'
export function world(canvas,city,selected,weather){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(60,1,.042,1900)
  // Every pass sees the same pose. The untransformed scene root stays at
  // identity. Refresh the visible branches once, before the first pass.
  scene.matrixWorldAutoUpdate=false
  const frustum=new T.Frustum(),projection=new T.Matrix4()
  // The first picture needs both the selected bird and the city. Keep a
  // per-world barrier so a slow sky or facade cannot leave a blank backdrop.
  const loading=new T.LoadingManager(),loader=new T.TextureLoader(loading)
  const textured=new Promise((resolve,reject)=>{
    loading.onLoad=resolve
    loading.onError=url=>reject(Error('Texture unavailable: '+url))
  })
  function texture(name){
    const map=loader.load('assets/'+name+'.webp')
    map.anisotropy=4
    return map
  }
  const sky=atmosphere(scene,renderer,texture('cirrus'),texture('horizon'))
  const coat=new T.Vector4(),tips=new T.Vector3()
  sky.u.coat={value:coat}
  sky.u.tipWet={value:tips}
  const turf=texture('turf')
  turf.wrapS=turf.wrapT=T.RepeatWrapping
  sky.u.turf={value:turf}
  const streetMaps={tiles:{value:texture('blocks')},leaves:{value:texture('canopy')}}
  const cityView=streets(scene,city,{...sky.u,...streetMaps},frustum)
  const hills=highlands(scene,city,sky.u,texture,frustum)
  const fields=pastures(scene,city,sky.u)
  const blades=grass(scene,city,sky.u)
  const traces=droppingsView(scene,sky.u,city)
  const rain=precipitation(scene,sky.u)
  const trails=vortices(scene,sky.u)
  const key=new T.DirectionalLight(0xffe3be,2.68)
  key.position.copy(sky.sun)
  const fill=new T.HemisphereLight(0xf6faff,0xbcc7d1,2.17)
  const reflected=new T.Color()
  const rim=new T.DirectionalLight(0xffdbac,1.04)
  scene.add(key,fill,rim)
  const flock=[]
  let gulls
  const order=birds.map((_,i)=>(selected+i)%birds.length)
  const maps=order.map(i=>texture(species[i].atlas))
  async function prepareBirds(){
    await textured
    for(const [k,i] of order.entries()){
      await new Promise(requestAnimationFrame)
      flock[i]=bird(scene,i,maps[k],coat)
      flock[i].root.layers.set(2)
      flock[i].root.layers.enable(3)
      lightFeathers(flock[i].root,sky.u,cityShadow,i)
    }
    gulls=seabirdView(scene,sky.u,flock[0].root.material.map)
  }
  // Compile one representative per shared material while textures decode.
  // Yield between expensive submissions so the loading page stays responsive.
  async function prepareScenery(){
    const unique=new Map()
    scene.traverse(obj=>{
      if(obj.material?.isShaderMaterial)unique.set(obj.material,obj)
    })
    const pending=[]
    let start=performance.now()
    for(const obj of unique.values()){
      pending.push(renderer.compileAsync(obj,cam,scene))
      if(performance.now()-start>14){
        await new Promise(requestAnimationFrame)
        start=performance.now()
      }
    }
    await Promise.all(pending)
  }
  const render=portrait(scene,renderer)
  for(const light of [key,fill,rim]){
    light.layers.set(2);light.layers.enable(3)
  }
  const frame=cameraRig(cam,city),shadow=contact(scene)
  let width,height,budget=1,relight=false
  function resize(){
    width=innerWidth;height=innerHeight
    cam.aspect=width/height
    const ratio=Math.min(1.7,devicePixelRatio,Math.sqrt(1650000/(width*height)))*budget
    renderer.setSize(Math.round(width*ratio),Math.round(height*ratio),false)
  }
  return {
    ready:Promise.all([prepareScenery(),prepareBirds()]),
    resetLight(){relight=true},
    resolution(k){budget=k;resize()},
    draw(s,view,sceneName,t,dt){
      if(width!==innerWidth||height!==innerHeight)resize()
      const idle=sceneName==='title'
      sky.illuminate(weather)
      const {day,cover,gold}=weather
      featherUniforms(s,weather,idle,coat,tips)
      key.position.copy(sky.sun)
      key.color.setRGB(.449+.551*day,.61+.327*day-.19*gold,1-.195*day-.216*gold)
      key.intensity=(1.15+day*1.53)*(1-.75*cover*cover)
      fill.intensity=.93+1.24*day
      fill.color.setRGB(.39+.532*day,.589+.367*day,1)
      rim.color.setRGB(.361+.639*day,.56+.293*day,1-.34*day)
      // A cool return from the sky opposite the sun. This direction is in
      // the world frame so a turn can pass through the band of light.
      rim.position.set(-sky.sun.x-.54*sky.sun.z,.49+.21*day,.54*sky.sun.x-sky.sun.z)
      rim.intensity=(s.bird===1?1.29:.86)*(.65+.35*day)*(1-.32*cover)
      const a=s.ambience
      const pass=a.passage
      const light=sky.u.passLight.value
      if(idle)light.set(0,0,0)
      else light.set(pass.shade,pass.light,pass.cloud)
      const shade=Math.max(light.x*.79,light.z)
      key.intensity*=1-.67*shade
      fill.intensity*=1-.19*shade
      rim.intensity*=1-.58*shade+.21*light.y*day*(1-cover)
      fill.groundColor.setRGB(.41,.403,.392)
        .lerp(reflected.setRGB(.10,.357,.43),a.tide)
        .lerp(reflected.setRGB(.287,.48,.184),a.grass)
        .lerp(reflected.setRGB(.766,.837,.933),a.mountain)
        .multiplyScalar((.17+.83*day)*(1-.48*a.shelter))
      // A warm, low sun reveals individual feather edges. Keep the face
      // legible on the selection screen without replacing the chosen sky.
      const dusk=gold*(1-cover*cover)
      key.color.lerp(reflected.setRGB(1.25,.654,.292),dusk*.81)
      fill.intensity*=1-.19*cover*cover
      rim.color.g*=1-.137*dusk
      rim.color.b*=1-.282*dusk
      if(idle){
        fill.intensity*=1.19
        rim.position.set(-1,.58,.82)
        rim.intensity=(s.bird===0?1.32:2.36)*(.68+.32*day)*(1-.49*cover)
        rim.color.g+=.067*day
        key.intensity*=.86
      }
      for(const b of flock)b.root.visible=false
      const here=frame(flock[s.bird],s,view,idle,t,dt)
      cam.updateMatrixWorld()
      frustum.setFromProjectionMatrix(projection.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse))
      shadow(s)
      cityView(here,t,cam)
      hills(here,t,cam)
      fields(here)
      blades(here,cam)
      traces(s,cam,idle,t)
      gulls(here.ambience?.flock,frustum)
      rain(s,weather,idle,canvas.height,t)
      trails(s,cam,view,idle)
      // First-person flight still casts a moving shadow.
      const active=flock[s.bird].root
      for(const node of scene.children)if(node.visible||node===active)node.updateMatrixWorld()
      sky.cast(active,idle,city,s.rest)
      sky.update(cam,t,relight,idle,s);relight=false
      render(cam,idle)
    }
  }
}
