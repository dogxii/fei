import * as T from '../lib/three.js'
import {birds,dt} from '../config/balance.js'
import {smooth} from '../entities/ridge.js'
import {windX,windZ} from '../entities/weather.js'
import {capacity,lifetime} from '../entities/vortices.js'

// Three vertices across a strip keep its core continuous on tight curves.
const divisions=3,rows=(capacity-2)*divisions
const sides=[-1,1]
export function vortices(scene,u){
  const geometry=new T.BufferGeometry()
  const position=new T.BufferAttribute(new Float32Array(rows*12*3),3).setUsage(T.DynamicDrawUsage)
  const uv=new T.BufferAttribute(new Float32Array(rows*12*2),2).setUsage(T.DynamicDrawUsage)
  const drift=new T.BufferAttribute(new Float32Array(rows*12*2),2).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('drift',drift)
  geometry.setAttribute('position',position)
  geometry.setAttribute('uv',uv)
  const indices=[]
  // Interleave the four strips by age. All end at the same sample, so
  // the renderer only needs one draw call for the active part.
  for(let j=0;j<rows-1;j++)for(let i=0;i<4;i++){
    const p=3*(i*rows+j)
    indices.push(p,p+1,p+3,p+3,p+1,p+4, p+1,p+2,p+4,p+4,p+2,p+5)
  }
  geometry.setIndex(indices)
  const material=new T.ShaderMaterial({uniforms:u,transparent:true,depthWrite:false,side:T.DoubleSide,
    vertexShader:`
      attribute vec2 drift;
      varying vec4 ribbon;
      void main(){
        vec4 view=modelViewMatrix*vec4(position,1.);
        ribbon=vec4(uv.x,uv.y*smoothstep(.23,.56,-view.z),drift);
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader:`
      uniform vec3 surfaceTint,discTint;
      uniform vec4 cycleLight,front;
      varying vec4 ribbon;
      void main(){
        float t=ribbon.z,age=ribbon.w;
        float eddy=sin(70.*t+23.*age+1.24*sin(25.*t));
        float x=ribbon.x+.13*eddy;
        float thread=x-.24*sin(44.*t+24.*age)-.13;
        float fine=exp(-54.*x*x),veil=exp(-5.*x*x);
        float glint=exp(-86.*thread*thread)*(.75+.25*eddy);
        vec3 vapor=vec3(.888,.952,1.)*mix(vec3(1.),surfaceTint,.57);
        vapor=mix(vapor,discTint,.24*cycleLight.y*(1.-front.x));
        gl_FragColor=vec4(vapor,ribbon.y*(.238*fine+.198*veil+.147*glint));
      }`})
  material.forceSinglePass=true
  const mesh=new T.Mesh(geometry,material)
  mesh.frustumCulled=false
  mesh.visible=false
  mesh.renderOrder=2
  scene.add(mesh)
  const centers=Array.from({length:capacity},()=>new T.Vector3())
  const density=new Float32Array(capacity),coordinate=new Float32Array(capacity)
  const p=new T.Vector3(),eye=new T.Vector3(),edge=new T.Vector3()
  const start=new T.Vector3(),end=new T.Vector3()
  const previous=new T.Vector3()
  // Smooth the path between successive parcels. Across a tick boundary
  // the visible ones keep both their material coordinates and their age.
  function strip(base,count,cam,span,elapsed,secondary){
    // Blend adjacent parcels over a short distance. This rounds off an
    // abrupt pressure change without following the current wing pose.
    previous.copy(centers[0])
    for(let i=1;i<count-1;i++){
      p.copy(centers[i])
      centers[i].multiplyScalar(.5).addScaledVector(previous,.25).addScaledVector(centers[i+1],.25)
      previous.copy(p)
    }
    let row=0
    for(let i=1;i<count-1;i++){
      const c=centers[i]
      start.subVectors(c,centers[i-1])
      end.subVectors(centers[i+1],c)
      for(let j=0;j<divisions;j++){
        const k=j/divisions,left=.5*(1-k)**2,right=.5*k*k,middle=1-left-right
        const age=elapsed+dt*(i+k-.5)
        const fade=smooth((age-.023)/.047)*(1-smooth((age-.099)/(lifetime-.099)))
        const fog=left*density[i-1]+middle*density[i]+right*density[i+1]
        const d=left*coordinate[i-1]+middle*coordinate[i]+right*coordinate[i+1]
        p.copy(c).addScaledVector(start,-left).addScaledVector(end,right)
        eye.subVectors(cam.position,p)
        edge.lerpVectors(start,end,k).cross(eye)
        // A filament seen end-on should dissolve before folding over itself.
        const step=edge.length()/Math.max(.01,eye.length())
        edge.normalize()
        const shear=step/(span*dt)
        const alpha=fade*fog*smooth(shear/1.27)
        const width=span*(.008+.207*age)*(secondary?.68:1)
        // Keep both edges inside the projected radius of curvature so
        // the inside edge cannot turn back on itself at a tight bend.
        const bend=(end.dot(edge)-start.dot(edge))*width/Math.max(1e-9,step*step)
        const intensity=alpha/(1+.26*bend*bend)
        edge.multiplyScalar(width/Math.sqrt(1+1.5*bend*bend))
        for(let sign=-1;sign<=1;sign++){
          const v=3*(base+row)+sign+1
          eye.copy(p).addScaledVector(edge,sign)
          position.setXYZ(v,eye.x,eye.y,eye.z)
          uv.setXY(v,sign,intensity)
          drift.setXY(v,d,age)
        }
        row++
      }
    }
    return row
  }
  return (s,cam,view,idle)=>{
    const v=s.ambience.vortices
    mesh.visible=!idle&&view<.64&&s.mode!=='ground'&&v.count>3
    if(!mesh.visible)return
    const {span,fast}=birds[s.bird]
    const newest=v.next+capacity-1
    const elapsed=s.t-v.points[newest%capacity].t
    const opacity=1-smooth((view-.05)/.59)
    let base=0,n=0
    for(const sign of sides)for(let secondary=0;secondary<2;secondary++){
      for(let i=0;i<v.count;i++){
        const a=v.points[(newest-i)%capacity]
        // The entrained air carries some of its release velocity. Drag
        // opens the gap before the vortex spreads and fades.
        const age=Math.max(0,s.t-a.t)
        const slip=age*(1.48+8.45*age)*Math.sqrt(a.speed/fast)
        const advance=Math.max(0,age-slip*span/Math.max(.01,a.speed))
        const gust=9.4*a.travel+sign
        const growth=1-Math.exp(-13*age)
        const twist=age*21+1.15*Math.sin(gust)+secondary*1.71
        const radius=growth*(secondary?.067:.045)
        const out=.061*growth+slip*(.032+.24*a.tuck)+radius*Math.sin(twist)
        const push=sign<0?a.leftPush:a.rightPush
        const up=radius*Math.cos(twist)-.118*slip-.049*growth*push
        const c=centers[i].copy(sign<0?a.left:a.right)
        c.addScaledVector(a.velocity,advance)
        c.addScaledVector(a.span,span*sign*out).addScaledVector(a.normal,span*up)
        const wind=a.wind*age*growth*.058
        c.x+=wind*windX;c.z+=wind*windZ
        const load=sign<0?a.leftFog:a.rightFog
        coordinate[i]=a.travel+sign*.234+secondary*1.77
        density[i]=opacity*load*(secondary?.40+.27*Math.sin(17*a.travel+sign):1)
      }
      n=strip(base,v.count,cam,span,elapsed,secondary)
      base+=rows
    }
    geometry.setDrawRange(0,(n-1)*48)
    position.needsUpdate=uv.needsUpdate=drift.needsUpdate=true
  }
}
