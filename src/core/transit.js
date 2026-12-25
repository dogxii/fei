import * as T from '../lib/three.js'
import {crossings,transitPosition} from '../entities/transit.js'
import {enamel,coarse} from './craft.js'
import {harbourView} from './harbour.js'
import {express} from './express.js'
import {viaduct} from './viaduct.js'
import {ferry} from './ferry.js'

export function transit(scene,u){
  const paint=enamel(u)
  const track=viaduct(scene,paint),harbour=harbourView(scene,u,paint)
  const vessel=ferry(),train=express(),coach=coarse(train),barge=coarse(vessel)
  const actors=crossings.map(route=>{
    const mesh=new T.Mesh(vessel,paint)
    mesh.rotation.order='YXZ'
    mesh.rotation.y=route.dir>0?0:Math.PI
    // Reflect the boat without baking its old shadow into the static city.
    mesh.layers.enable(4)
    scene.add(mesh)
    return {mesh,route}
  })
  return (s,t)=>{
    track(s);harbour(s)
    for(const {mesh,route} of actors){
      const {position}=mesh
      transitPosition(route,t,s,position)
      const d2=position.distanceToSquared(s)
      mesh.visible=d2<1010*1010
      if(!mesh.visible)continue
      if(route.rail){mesh.geometry=d2<171*171?train:coach;continue}
      mesh.geometry=d2<145*145?vessel:barge
      mesh.rotation.x=.015*Math.sin(t*1.16+route.start)
      mesh.rotation.z=.006*Math.cos(t*1.53+route.start)
    }
  }
}
