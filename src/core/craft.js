import * as T from '../lib/three.js'
import {common,shadow} from './atmosphere.js'
import {silhouette} from './flightLight.js'

// Build each vehicle or landmark as one indexed mesh. Its second index
// range holds rivets, railings and other fittings needed at close range.
const cube=new T.BoxGeometry()
const cylinders=new Map()
const up=new T.Vector3(0,1,0)
export function craft(){
  const points=[],normals=[],finish=[],indices=[]
  const tint=new T.Color(),p=new T.Vector3(),q=new T.Quaternion(),v=new T.Vector3(),e=new T.Euler()
  let far=0
  function paint(color,kind=0){
    tint.setHex(color,T.LinearSRGBColorSpace)
    finish.push(tint.r,tint.g,tint.b,kind)
  }
  function part(g,x,y,z,w,h,d,c,k){
    const start=points.length/3,{position,normal}=g.attributes
    for(let i=0;i<position.count;i++){
      p.fromBufferAttribute(position,i)
      p.set(p.x*w,p.y*h,p.z*d).applyQuaternion(q)
      points.push(p.x+x,p.y+y,p.z+z)
      p.fromBufferAttribute(normal,i)
      p.set(p.x/w,p.y/h,p.z/d).normalize().applyQuaternion(q)
      normals.push(p.x,p.y,p.z)
      paint(c,k)
    }
    for(const i of g.index.array)indices.push(i+start)
  }
  function box(x,y,z,w,h,d,c,k=0,rx=0,ry=0,rz=0){
    q.setFromEuler(e.set(rx,ry,rz))
    part(cube,x,y,z,w,h,d,c,k)
  }
  function beam(x,y,z,X,Y,Z,r,c,k=0,n=6,tip=1){
    const key=n*1000+tip
    if(!cylinders.has(key))cylinders.set(key,new T.CylinderGeometry(tip,1,1,n))
    v.set(X-x,Y-y,Z-z)
    const length=v.length()
    q.setFromUnitVectors(up,v.normalize())
    part(cylinders.get(key),(x+X)*.5,(y+Y)*.5,(z+Z)*.5,r,length,r,c,k)
  }
  function quad(a,b,c,d,color,k=0){
    const start=points.length/3
    p.fromArray(a)
    const ax=b[0]-p.x,ay=b[1]-p.y,az=b[2]-p.z
    const bx=c[0]-a[0],by=c[1]-a[1],bz=c[2]-a[2]
    v.set(ay*bz-az*by,az*bx-ax*bz,ax*by-ay*bx).normalize()
    for(const point of [a,b,c,d]){
      points.push(...point)
      normals.push(v.x,v.y,v.z)
      paint(color,k)
    }
    indices.push(start,start+1,start+2,start,start+2,start+3)
  }
  function detail(){far=indices.length}
  function build(){
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
    geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
    geo.setAttribute('finish',new T.Float32BufferAttribute(finish,4))
    geo.setIndex(indices)
    geo.userData.far=far||indices.length
    geo.computeBoundingSphere()
    return geo
  }
  return {box,beam,quad,detail,build}
}
export function coarse(geo){
  const g=new T.BufferGeometry()
  for(const [name,attr] of Object.entries(geo.attributes))g.setAttribute(name,attr)
  g.setIndex(geo.index)
  g.setDrawRange(0,geo.userData.far)
  g.boundingSphere=geo.boundingSphere
  return g
}
export function enamel(u){
  return new T.ShaderMaterial({side:T.DoubleSide,uniforms:u,vertexShader:`
    attribute vec4 finish;
    varying vec4 paint;
    varying vec3 pos,axis,local;
    void main(){
      pos=(modelMatrix*vec4(position,1.)).xyz;
      axis=mat3(modelMatrix)*normal;
      paint=finish;local=position;
      gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
    }`,fragmentShader:common+shadow+silhouette+`
    varying vec4 paint;
    varying vec3 pos,axis,local;
    void main(){
      vec3 ray=pos-cameraPosition;
      float d=length(ray);
      ray/=max(.01,d);
      vec3 n=normalize(axis)*(gl_FrontFacing?1.:-1.);
      float light=lit(pos+.16*n),diff=max(0.,dot(n,sun));
      vec3 r=reflect(ray,n);
      float spec=pow(max(0.,dot(r,sun)),63.);
      float k=paint.w;
      vec3 tone=paint.rgb,glow=vec3(0.);
      vec3 col=tone*(vec3(.529,.612,.724)*(.85+.15*n.y)+light*diff*vec3(.762,.617,.44));
      col+=light*spec*discTint*(.29+.09*front.w);
      if((k>.5&&k<1.5)||k>5.5){
        vec3 glass=mix(tone,sky(r),.22+.36*pow(1.-abs(dot(n,ray)),3.));
        col=mix(col,glass,.87);
        float warm=hash(floor(local.xz*.62));
        glow=vec3(.92,.611,.32)*(.34+.54*warm)*cycleLight.z*(k>5.5?.13:1.);
      }else if(k>1.5&&k<2.5){
        glow=tone*(.31+1.24*cycleLight.z);
      }else if(k>2.5&&k<3.5){
        vec2 beam=vec2(cos(clock*1.16),sin(clock*1.16));
        float focus=pow(abs(dot(beam,normalize(ray.xz+vec2(.0001)))),46.);
        glow=tone*(.41+focus*2.7)*(.49+cycleLight.z);
      }else if(k>3.5&&k<4.5){
        // Irregular lime mortar in staggered courses on stone and piers.
        vec2 uv=vec2(local.x+local.z,local.y)*vec2(.88,2.35);
        uv.x+=floor(uv.y)*.5;
        float rim=max(abs(fract(uv.x)-.5),abs(fract(uv.y)-.5));
        float grain=noise(local.xz*4.62+local.y*3.)-.5;
        float stone=.935+.14*hash(floor(uv))-.14*smoothstep(.44,.493,rim)+.13*grain;
        col*=mix(stone,1.,smoothstep(24.,90.,d));
      }else if(k>4.5){
        float rib=cos(23.5*(local.x+local.z));
        col*=1.+(.096*rib-.052)*(1.-smoothstep(21.,98.,d));
      }
      col=surfaceLight(col*wingShade(pos,light),pos)+glow;
      gl_FragColor=vec4(airPath(col,pos),1.);
    }`})
}
