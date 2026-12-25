import * as T from '../lib/three.js'
import {treeView} from './treeView.js'
import {common,shadow,treeBasis} from './atmosphere.js'

// Additional depth beneath the high crowns. Preserve the canopy silhouette
// from above, but let the forks move past each other when flying between them.
function timber(bough=false){
  const points=[],normals=[],faces=[]
  const a=new T.Vector3(),b=new T.Vector3(),v=new T.Vector3()
  const y=new T.Vector3(0,1,0),q=new T.Quaternion()
  function limb(x0,y0,z0,r0,x1,y1,z1,r1,sides){
    a.set(x0,y0-.48,z0);b.set(x1,y1-.48,z1)
    q.setFromUnitVectors(y,v.subVectors(b,a).normalize())
    for(let i=0;i<=sides;i++){
      const angle=i/sides*Math.PI*2
      v.set(Math.sin(angle),0,Math.cos(angle)).applyQuaternion(q)
      const start=points.length/3
      points.push(a.x+r0*v.x,a.y+r0*v.y,a.z+r0*v.z,b.x+r1*v.x,b.y+r1*v.y,b.z+r1*v.z)
      normals.push(v.x,v.y,v.z,v.x,v.y,v.z)
      if(i)faces.push(start-2,start,start-1,start-1,start,start+1)
    }
  }
  if(bough){
    limb(0,.08,0,.192,1.02,.386,.025,.138,11)
    limb(.94,.36,.022,.142,1.83,.527,-.005,.104,11)
    limb(1.76,.52,0,.108,3.28,.646,0,.062,11)
    limb(3.24,.643,0,.061,3.54,.72,.041,.029,9)
    limb(3.51,.714,.039,.03,3.71,.75,.035,.002,7)
    limb(.04,-.37,0,.106,1.14,.417,.008,.078,9)
    limb(1.08,.395,0,.098,1.41,.61,-.33,.057,9)
    limb(1.37,.59,-.31,.057,1.43,.89,-.69,.005,7)
    limb(1.37,.59,-.31,.044,1.74,.59,-.61,.008,7)
    limb(3.14,.623,0,.04,3.57,.51,-.19,.014,8)
    limb(3.53,.522,-.19,.016,3.69,.44,-.31,.003,7)
  }else{
    limb(0,-.023,0,.038,0,.109,0,.029,10)
    limb(0,.109,0,.029,.003,.43,.001,.022,10)
    limb(.003,.43,.001,.022,.028,.63,-.028,.012,10)
    for(let i=0;i<6;i++){
      const a=2.4*i,s=Math.sin(a),c=Math.cos(a),h=.29+i*.044
      limb(0,h,0,.018,s*.118,h+.156,c*.118,.012,6)
      limb(s*.118,h+.156,c*.118,.012,s*.246,h+.257,c*.246,.003,6)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
  geo.setIndex(faces)
  return geo
}
function sprays(){
  const points=[],st=[],faces=[]
  for(let i=0;i<11;i++){
    const a=i*2.39996,h=Math.sin(i*11.38),r=.238+.056*h
    const x=r*Math.sin(a),y=.071+.128*Math.cos(i*1.79),z=r*Math.cos(a)
    const base=points.length/3
    for(const dy of [0,1])for(const dx of [0,1]){
      points.push(x,y,z);st.push(dx,dy)
    }
    faces.push(base,base+1,base+2,base+2,base+1,base+3)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(st,2))
  geo.setIndex(faces)
  return geo
}
export function avenue(u,canopy,plane,frustum){
  const trunk=timber(),limb=timber(true),cluster=sprays()
  const bark=new T.ShaderMaterial({uniforms:u,
    vertexShader:`varying vec3 pos,N;
      void main(){
        pos=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
        N=normalize(mat3(instanceMatrix)*normal);
        gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
      }`,
    fragmentShader:common+shadow+`varying vec3 pos,N;uniform float lensGap,supportY;
      void main(){
        if(1./gl_FragCoord.w<lensGap+.28&&pos.y>supportY)discard;
        vec2 p=abs(N.y)>.19?vec2(pos.x*.21,pos.z+pos.y):vec2(pos.x+.8*pos.z,pos.y*.17);
        vec3 tint=mix(vec3(.206,.157,.127),vec3(.469,.344,.218),noise(p*47.));
        float key=max(0.,dot(normalize(N),sun))*lit(pos+sun*.72);
        tint*=.82+.32*noise(p*153.);
        gl_FragColor=vec4(haze(tint*(vec3(.536,.63,.714)+key*vec3(.891,.72,.57)),pos),1.);
      }`})
  const leaves=new T.ShaderMaterial({uniforms:u,
    vertexShader:treeBasis+`uniform float clock;
      varying vec3 pos;varying vec2 st;varying float tint;varying vec3 hue;
      void main(){
        float h=instanceMatrix[0].x;
        hue=season(h);
        vec3 p=(modelMatrix*instanceMatrix[3]).xyz;
        vec3 origin=p+h*position;
        float amount=1.-smoothstep(28.,61.,length(cameraPosition-p));
        float sway=.008*sin(clock*2.9+p.z+position.y*13.);
        vec2 size=vec2(.478,.417)*amount;
        pos=origin+h*treeFrame(origin,h)*vec3((uv-.5)*size+vec2(sway,.0),0.);
        tint=.79+.31*position.y+.127*sin(31.*position.x+p.x);
        st=uv;
        gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
      }`,
    fragmentShader:common+shadow+`varying vec3 pos;varying vec2 st;varying float tint;varying vec3 hue;
      uniform sampler2D leaves;uniform float lensGap;
      void main(){
        vec4 a=texture2D(leaves,st);
        float rim=length(st-vec2(.5,.56))+.116*noise(st*21.);
        if(a.a<.47||st.y<.112||rim>.485)discard;
        if(1./gl_FragCoord.w<lensGap+.42+noise(st*59.))discard;
        float key=lit(pos+sun*1.25);
        vec3 c=a.rgb*hue*vec3(.927,.986,.838)*tint*(.59+.69*key);
        gl_FragColor=vec4(haze(c,pos),1.);
      }`})
  const shadowInk=new T.ShaderMaterial({uniforms:u,colorWrite:false,vertexShader:canopy.vertexShader,
    fragmentShader:`uniform sampler2D leaves;varying vec2 st;
      void main(){if(texture2D(leaves,st).a<.53)discard;gl_FragColor=vec4(0.);}`})
  return (group,crowns,boughs)=>{
    let perches
    if(boughs.length){
      perches=new T.InstancedMesh(limb,bark,boughs.length)
      const matrix=new T.Matrix4()
      boughs.forEach(([x,y,z,sign],i)=>perches.setMatrixAt(i,
        matrix.makeRotationY(sign<0?Math.PI:0).setPosition(x,y,z)))
      group.add(perches)
    }
    function place(g,material){
      const m=new T.InstancedMesh(g,material,crowns.count)
      m.instanceMatrix=crowns.instanceMatrix
      group.add(m)
      return m
    }
    const wood=place(trunk,bark),twigs=place(cluster,leaves)
    const ink=place(plane,shadowInk)
    ink.layers.set(5)
    const visible=treeView(frustum,group,wood,twigs)
    return r=>{
      ink.visible=r<492
      if(r<94)visible()
      if(perches)perches.visible=r<94
      wood.visible=r<94
      twigs.visible=r<63
    }
  }
}
