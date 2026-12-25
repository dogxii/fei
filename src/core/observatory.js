import * as T from '../lib/three.js'
import {beacon,profile} from '../entities/observatory.js'
import {wrap} from '../config/balance.js'
import {common,shadow} from './atmosphere.js'

// Coupled helical ribs carry the glazed gallery. The lens, rails, service
// rings and mast share one indexed surface for both the bay and its mirror.
function tower(){
  const points=[],normals=[],st=[],kinds=[],faces=[]
  const slices=64
  for(let i=0;i<profile.length-1;i++){
    const [y,r,kind]=profile[i],[Y,R]=profile[i+1]
    const k=(r-R)/(Y-y),start=points.length/3
    for(let j=0;j<=slices;j++){
      const a=j/slices*2*Math.PI,x=Math.sin(a),z=Math.cos(a)
      points.push(x*r,y,z*r,x*R,Y,z*R)
      normals.push(x,k,z,x,k,z)
      st.push(j/slices,0,j/slices,1)
      kinds.push(kind,kind)
      if(j){
        const q=start+2*j
        faces.push(q-2,q,q-1,q-1,q,q+1)
      }
    }
  }
  function strut(curve,r,length,kind){
    const mesh=new T.TubeGeometry(curve,length,r,6,false)
    const start=points.length/3
    points.push(...mesh.attributes.position.array)
    normals.push(...mesh.attributes.normal.array)
    st.push(...mesh.attributes.uv.array)
    for(let i=0;i<mesh.attributes.position.count;i++)kinds.push(kind)
    for(const f of mesh.index.array)faces.push(start+f)
    mesh.dispose()
  }
  for(const sign of [-1,1])for(let i=0;i<10;i++){
    const path=[]
    for(const [y,r] of profile.slice(5,14)){
      const a=i*Math.PI/5+sign*y*.0146,R=r+(sign===1?.94:.42)
      path.push(new T.Vector3(Math.sin(a)*R,y,Math.cos(a)*R))
    }
    strut(new T.CatmullRomCurve3(path),.21,33,4)
  }
  for(let i=0;i<6;i++){
    const a=Math.PI*i/3
    strut(new T.LineCurve3(new T.Vector3(Math.sin(a)*3.4,210,Math.cos(a)*3.4),
      new T.Vector3(Math.sin(a),242,Math.cos(a))),.134,1,4)
  }
  const g=new T.BufferGeometry()
  g.setIndex(faces)
  for(const [name,data,size] of [['position',points,3],['normal',normals,3],['uv',st,2],['finish',kinds,1]]){
    g.setAttribute(name,new T.Float32BufferAttribute(data,size))
  }
  return g
}
export function observatory(scene,u){
  const material=new T.ShaderMaterial({
    uniforms:u,
    vertexShader:`attribute float finish;
      varying vec3 pos,N;varying vec2 st;varying float kind;
      void main(){
        pos=(modelMatrix*vec4(position,1.)).xyz;N=normal;st=uv;kind=finish;
        gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
      }`,
    fragmentShader:common+shadow+`
      uniform float lensGap;varying vec3 pos,N;varying vec2 st;varying float kind;
      void main(){
        if(gl_FragCoord.w*lensGap>1.)discard;
        vec3 n=normalize(N),v=normalize(pos-cameraPosition),r=reflect(v,n);
        float key=lit(pos+n*.24);
        float angle=max(dot(n,sun),0.);
        float gleam=pow(max(dot(r,sun),0.),56.);
        vec3 metal=kind>3.5?vec3(.896,.846,.743):vec3(.666,.692,.716);
        if(pos.y>15.&&pos.y<165.&&kind<.5)metal=vec3(.32,.423,.495);
        if(pos.y>219.&&floor(mod(pos.y/5.5,2.))>.5)metal=vec3(.89,.362,.237);
        if(kind>2.5&&kind<3.5){
          metal*=.47+.53*smoothstep(.1,.23,abs(fract(st.x*64.)-.5));
        }
        vec3 color=metal*(vec3(.544,.64,.737)+key*angle*vec3(.718,.534,.395));
        vec3 shine=vec3(0.);
        if(kind>.5&&kind<1.5){
          vec2 pane=st*vec2(54.,2.);
          vec2 frame=abs(fract(pane)-.5);
          float glass=1.-smoothstep(.453,.493,max(frame.x,frame.y));
          vec3 room=mix(vec3(.079,.145,.19),sky(r),.418+.19*max(0.,r.y));
          room+=smoothstep(.56,.94,hash(floor(pane)))*vec3(.448,.235,.121);
          color=mix(color,room,glass);
          shine=glass*vec3(1.,.712,.415)*(.37+.4*hash(floor(pane)));
        }
        if(kind>1.5&&kind<2.5){
          color=pos.y<210.?vec3(1.,.808,.479):vec3(1.,.173,.063)*(.49+.8*smoothstep(.47,.99,cos(clock*3.3)));
        }
        if(kind>1.5&&kind<2.5)shine=color;
        if(kind>3.5)shine=vec3(.37,.498,.645);
        gl_FragColor=vec4(airPath(surfaceLight(color+key*gleam*discTint,pos)+shine*cycleLight.z,pos),1.);
      }`
  })
  const landmark=new T.Mesh(tower(),material)
  landmark.layers.enable(1)
  scene.add(landmark)
  return s=>{
    const x=wrap(beacon.x-s.x),z=wrap(beacon.z-s.z)
    landmark.visible=x*x+z*z<1e6
    landmark.position.set(s.x+x,0,s.z+z)
  }
}
