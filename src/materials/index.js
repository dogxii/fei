import * as T from '../lib/three.js'
import {species} from '../entities/plumage.js'
import {plumage} from './birds.js'
import {spruces,boughs,canopy,blocks} from './groves.js'
import {ground,cirrus,mountains} from './land.js'

const painters={
  stone:()=>ground('stone'),snow:()=>ground('snow'),turf:()=>ground('turf'),
  cirrus,horizon:mountains,firs:spruces,boughs,canopy,blocks
}
species.forEach(({atlas},i)=>{painters[atlas]=()=>plumage(i)})

export function surfaceMaps(){
  const pending=[]
  function texture(name){
    if(!Object.hasOwn(painters,name))throw Error('Unknown map '+name)
    const map=new T.Texture()
    map.anisotropy=4
    pending.push(()=>{
      map.image=painters[name]()
      map.needsUpdate=true
    })
    return map
  }
  async function ready(){
    // Yield between surfaces so the loading screen can paint. No random
    // choices are made on the flight clock, and no canvas changes mid-flight.
    let slice=performance.now()
    for(const paint of pending){
      if(performance.now()-slice>10){
        await new Promise(requestAnimationFrame)
        slice=performance.now()
      }
      paint()
    }
  }
  return {texture,ready}
}
