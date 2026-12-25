import * as T from '../lib/three.js'
import {wrap,rand} from '../config/balance.js'
import {lighthouse,port,cranes,cargo} from '../entities/harbour.js'
import {craft} from './craft.js'

const iron=0x35434b,cream=0xefe3c6,red=0xc43221,brass=0xffcc7c,glass=0x1e4352
function light(){
  const {box,beam,detail,build}=craft()
  const stone=0x887e6e
  box(0,-6.3,0,18.3,12.6,18.3,stone,4)
  box(0,-6.3,30.48,7.28,12.59,42.97,stone,4)
  box(0,-.27,0,18.51,.535,18.51,0xb8ae9d,4)
  box(0,-.27,30.67,7.43,.531,42.56,0xb8ae9d,4)
  function ring(y,Y,r,R,c,k=0){beam(0,y,0,0,Y,0,r,c,k,40,R/r)}
  ring(-.06,.83,5.38,5.17,stone,4)
  ring(.82,4.32,4.87,4.4,0xafa392,4)
  ring(4.31,4.64,4.59,4.58,iron)
  const radius=y=>4.274-(y-4.6)*.047
  for(let i=0;i<5;i++){
    const a=4.63+6.7*i
    ring(a,a+6.72,radius(a),radius(a+6.72),i%2===0?cream:red,4)
  }
  ring(38.14,39.54,2.78,4.18,cream)
  ring(39.52,40.07,4.19,4.19,iron)
  ring(40.05,41.13,2.6,2.55,red)
  ring(41.12,44.88,2.49,2.49,brass,3)
  ring(44.87,45.15,2.84,2.84,iron)
  ring(45.14,46.67,2.92,1.51,red)
  ring(46.66,47.27,1.51,.48,red)
  ring(47.25,47.79,.57,.39,iron)
  beam(0,47.5,0,0,50.52,0,.098,iron)
  for(let i=0;i<16;i++){
    const a=i*Math.PI/8,x=Math.cos(a),z=Math.sin(a)
    beam(2.49*x,41.08,2.49*z,2.49*x,44.95,2.49*z,.085,iron)
    beam(3.98*x,39.96,3.98*z,3.98*x,41.17,3.98*z,.053,iron)
    for(const y of [40.62,41.17])beam(3.98*x,y,3.98*z,3.98*Math.cos(a+Math.PI/8),y,3.98*Math.sin(a+Math.PI/8),.044,iron)
  }
  box(0,1.64,4.62,1.97,3.29,.39,cream)
  box(0,1.47,4.848,1.56,2.93,.14,iron)
  for(const y of [8.2,14.6,21.5,28.1,35.1])for(const side of [-1,1]){
    box(0,y,side*radius(y),1.08,1.97,.183,iron)
    box(0,y,side*(radius(y)+.087),.729,1.59,.094,glass,1)
    box(0,y-1,side*(radius(y)+.085),1.28,.121,.54,cream)
  }
  for(const side of [-1,1]){
    for(let z=10;z<52;z+=3)box(side*3.37,.51,z,.097,1.05,.097,iron)
    for(const y of [.53,1.01])box(side*3.37,y,30.5,.078,.088,42.34,iron)
    for(let i=-3;i<=3;i++)box(9.15*side,-4.72,2.55*i,.52,9.12,.54,iron)
    for(let i=0;i<8;i++)box(3.71*side,-4.72,11+5.42*i,.45,9.12,.55,iron)
  }
  detail()
  for(let i=0;i<14;i++){
    const z=11+2.99*i
    for(const sign of [-1,1]){
      box(3.37*sign,1.09,z,.153,.182,.139,brass,2)
      box(3.37*sign,1.211,z,.21,.067,.21,iron)
    }
  }
  for(let i=0;i<=52;i++)box(0,.005,9.51+i*.79,6.52,.017,.043,stone)
  for(const s of [-1,1])for(let k=-3;k<=3;k++){
    if(k===0)continue
    const x=k*2.35,z=s*8.29
    beam(x,0,z,x,.49,z,.135,iron)
    beam(x,.47,z,x,.59,z,.207,0x996244)
  }
  for(let i=0;i<11;i++){
    const a=i*3.81,r=5.47+rand(i+17)*2.01
    const x=r*Math.cos(a),z=-2.42+r*.71*Math.sin(a)
    if(Math.abs(x)<5.22)continue
    box(x,.21,z,.81,.41,1.78,0x68645e,4)
  }
  return build()
}

function dock(){
  const {box,beam,detail,build}=craft()
  const orange=0xd35c26,steel=0x804539,yellow=0xf7b33d,cable=0x48515d
  box(0,.06,-50,76,.093,75,0x96938c,4)
  const hues=[0xa4452c,0xd2bf96,0x2a5468,0x677974,0x9c3f2b,0xbf8538,0xd0d5c6,0x295c74]
  cargo((x,y,z,n,key)=>{
    for(let j=0;j<n;j++)box(x,1.41+j*2.62,z,12.17,2.59,2.46,hues[Math.floor(rand(key+j+2)*hues.length)],5)
  })
  for(const dz of [-13,-31])box(0,.172,dz,75,.17,.22,cable)
  for(const x of cranes){
    const load=x<0?28:9
    for(const dz of [-13,-31]){
      box(x,24.88,dz,14.29,2.12,2.47,orange)
      for(const s of [-1,1]){
        box(x+s*6,12.8,dz,1.86,25.6,2.14,orange)
        box(x+s*6,1.59,dz,3.36,2.74,3.18,iron)
        beam(x+s*6,4,dz,x,24.5,dz,.435,steel)
      }
    }
    for(const s of [-1,1]){
      const u=x+s*1.77
      box(u,26.38,0,1.46,3.04,86,orange)
      box(u,27.98,0,1.51,.25,86,cream)
      box(u,36.84,-15,1.28,18.67,1.4,orange)
      beam(u,45.98,-15,u,27.47,-41,.152,cable)
      for(const dz of [13,40])beam(u,45.98,-15,u,27.47,dz,.155,cable)
      beam(x+s*2,24.9,load,x+s*2,17.54,load,.084,cable)
      box(u,46.47,-15,.25,.49,.25,0xff3228,2)
    }
    box(x,45.78,-15,4.85,.89,1.38,orange)
    box(x,25.94,load,6,2.53,4.3,iron)
    box(x,17.31,load,8.69,1.02,2.12,yellow)
    box(x,28.43,-31,7.5,6.36,10.14,cream,5)
    box(x,31.73,-31,7.73,.31,10.4,iron)
    box(x,26,43,4.89,1.97,.62,steel)
    box(x,25.78,43.36,2.32,.21,.12,brass,2)
  }
  detail()
  cargo((x,y,z,n)=>{
    for(const side of [-1,1]){
      for(const d of [-.78,-.22,.22,.78])box(x+side*6.121,y+.12,z+d,.076,n*2.62,.052,0xb9b6ad)
      for(let j=0;j<n;j++)box(x,2.64+j*2.62,z+1.23*side,12.09,.068,.047,iron)
    }
  })
  for(const x of cranes)for(const s of [-1,1]){
    const u=x+1.77*s
    for(let i=0;i<18;i++)box(u+s*.73,26.44,5*i-42,.1,3.08,.272,cream)
    box(u,29.21,0,.06,.07,86,iron)
    for(let z=-42;z<=42;z+=3.5)box(u,28.57,z,.057,1.28,.058,iron)
    for(let j=0;j<24;j++)box(x+6*s,1.91+.91*j,-11.889,.66,.051,.46,iron)
  }
  return build()
}

// A soft, depth-tested band turns with the Fresnel lens. Facing the
// light only widens the halo locally. No exposure change or screen flash.
function beacon(u){
  const geo=new T.PlaneGeometry(2,2,32,1)
  return new T.Mesh(geo,new T.ShaderMaterial({uniforms:u,transparent:true,depthWrite:false,
    blending:T.AdditiveBlending,side:T.DoubleSide,
    vertexShader:`
    uniform float clock;
    varying vec2 st;
    void main(){
      vec3 origin=modelMatrix[3].xyz;
      vec3 axis=vec3(cos(clock*1.16),0.,sin(clock*1.16));
      vec3 tangent=normalize(cross(axis,normalize(cameraPosition-origin))+vec3(.0,.0001,.0));
      float distance=position.x*134.;
      vec3 p=origin+axis*distance+tangent*position.y*(2.4+.077*abs(distance));
      st=position.xy;
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`,fragmentShader:`
    uniform vec4 cycleLight,front;
    varying vec2 st;
    void main(){
      float d=abs(st.x);
      float band=(1.-smoothstep(.0,1.,abs(st.y)))*(1.-smoothstep(.03,.98,d));
      float fade=1.-smoothstep(253.,638.,1./gl_FragCoord.w);
      float fog=.103+.125*front.y+.05*front.z;
      gl_FragColor=vec4(1.,.829,.564,band*fog*fade*cycleLight.z);
    }`}))
}
export function harbourView(scene,u,paint){
  const tower=new T.Mesh(light(),paint),loading=new T.Mesh(dock(),paint),beam=beacon(u)
  tower.layers.enable(1);loading.layers.enable(1);beam.frustumCulled=false
  scene.add(tower,loading,beam)
  function place(mesh,p,s){
    const x=wrap(p.x-s.x),z=wrap(p.z-s.z)
    mesh.visible=x*x+z*z<1050**2
    if(mesh.visible)mesh.position.set(s.x+x,p.y||0,s.z+z)
  }
  return s=>{
    place(tower,lighthouse,s);place(loading,port,s)
    beam.visible=tower.visible&&u.cycleLight.value.z>.01
    if(beam.visible){
      beam.position.copy(tower.position)
      beam.position.y+=42.98
    }
  }
}
