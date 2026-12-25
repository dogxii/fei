import {spindrift} from './spindrift.js'
import * as T from '../lib/three.js'
import {wrap,extent} from '../config/balance.js'
import {field,ridgeZ,columns,rows,edge,depth,grid} from '../entities/ridge.js'
import {common,shadow} from './atmosphere.js'
import {silhouette} from './flightLight.js'
import {forest} from './forest.js'
import {turfShader} from './turf.js'

const span=200,n=span/grid,stride=n+1
const mid=178,far=408
// Every patch, including coarse ones, keeps all four boundary polylines.
// The centre fan connects these to the lower resolution interior. Reverse
// winding lets the surface cast into the city's back-face depth pass.
function indices(step){
  const faces=[]
  for(let j=0;j<n;j+=step)for(let i=0;i<n;i+=step){
    const a=j*stride+i,b=a+step,c=a+step*stride,d=c+step
    if(step===1||(i>0&&j>0&&i+step<n&&j+step<n)){
      faces.push(a,b,c,c,b,d)
    }else{
      const middle=(a+d)/2
      function side(from,to,s){
        for(let p=from;p!==to;p+=s)faces.push(p,p+s,middle)
      }
      side(a,b,j===0?1:step)
      side(b,d,i+step===n?stride:step*stride)
      side(d,c,j+step===n?-1:-step)
      side(c,a,i===0?-stride:-step*stride)
    }
  }
  return new T.Uint16BufferAttribute(faces,1)
}
// Fine vertices move onto their parent triangle before we switch
// indices. At either resolution a disappearing vertex is the midpoint
// of a horizontal edge, a vertical edge or the b-c diagonal. Tile edges
// keep the original heights so adjacent tiles can refine independently.
function parents(position,normal){
  const data=new Int16Array((n+1)*(n+1)*4)
  for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
    const k=j*stride+i
    const step=((i|j)&1)?1:2
    const edge=!i||!j||i===n||j===n
    const delta=edge?0:(i&step)-(j&step)*stride
    const a=(k-delta)*3,b=(k+delta)*3
    // Store the midpoint normal and the signed height change together.
    // Normals start as signed bytes and one unit of height is 1/256 m.
    for(let c=0;c<3;c++)data[k*4+c]=Math.round((normal[a+c]+normal[b+c])*32767/(2*127))
    const drop=(position[a+1]+position[b+1])*.5-position[k*3+1]
    data[k*4+3]=Math.round(drop*256)
  }
  return new T.BufferAttribute(data,4,true)
}
function terrain(x,z){
  const h=field(),position=new Float32Array(3*stride*stride),normal=new Int8Array(position.length)
  let k=0
  for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
    const u=(x/grid+i)%columns,v=(z-edge)/grid+j,index=v*columns+u
    const dx=h[index+(u===0?columns-1:-1)]-h[index+(u+1===columns?1-columns:1)]
    const dz=h[index-(v>0?columns:0)]-h[index+(v<rows?columns:0)]
    const scale=127/Math.sqrt(dx*dx+dz*dz+4*grid*grid)
    position[k]=i*grid-span/2;position[k+1]=h[index];position[k+2]=j*grid-span/2
    normal[k++]=Math.round(dx*scale);normal[k++]=Math.round(2*grid*scale);normal[k++]=Math.round(dz*scale)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(position,3))
  g.setAttribute('normal',new T.BufferAttribute(normal,3,true))
  g.setAttribute('parent',parents(position,normal))
  g.computeBoundingSphere()
  return g
}
// Cache ambient occlusion where the snow meets trunks. This soft contact
// stays put under overcast light and in the shade of an adjacent ridge.
function occlusion(city){
  const pixels=new Uint8Array(extent*depth)
  for(let x=0;x<extent;x+=100)for(let z=edge;z<edge+depth;z+=100){
    for(const tree of city.terrain(x,z).trees){
      const radius=tree.h*.35
      for(let j=Math.floor(-radius);j<=radius;j++){
        const v=Math.floor(ridgeZ(tree.z))+j
        if(v<0||v>=depth)continue
        for(let i=Math.floor(-radius);i<=radius;i++){
          const u=Math.floor(tree.x)+i
          const dist=(u+.5-tree.x)**2+(v+.5-ridgeZ(tree.z))**2
          if(dist>radius*radius)continue
          const k=(u+extent)%extent+v*extent
          const shade=(1-dist/(radius*radius))**3
          pixels[k]=Math.min(255,pixels[k]+shade*158+Math.max(0,1-dist*.57)*112)
        }
      }
    }
  }
  const map=new T.DataTexture(pixels,extent,depth,T.RedFormat)
  map.wrapS=T.RepeatWrapping
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipMapLinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}

function glacier(u,texture,city){
  const stone=texture('stone'),snow=texture('snow')
  stone.wrapS=stone.wrapT=snow.wrapS=snow.wrapT=T.MirroredRepeatWrapping
  return new T.ShaderMaterial({
    uniforms:{...u,trunks:{value:occlusion(city)},stone:{value:stone},snow:{value:snow}},side:T.BackSide,
    vertexShader:`attribute vec4 parent;varying vec3 pos,grade;
    void main(){
      vec2 block=max(abs(modelMatrix[3].xz-cameraPosition.xz)-${span/2}.,0.);
      float d=length(block);
      ivec2 grid=ivec2((position.xz+${span/2}.)/${grid}.);
      bool fine=((grid.x|grid.y)&1)!=0;
      float morph=fine?smoothstep(104.,${mid-1}.,d):smoothstep(293.,${far-1}.,d);
      pos=(modelMatrix*vec4(position,1.)).xyz;
      pos.y+=parent.w*(32767./256.)*morph;
      grade=mix(normal,parent.xyz,morph);
      gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
    }`,
    fragmentShader:common+shadow+silhouette+turfShader+`
    varying vec3 pos,grade;
    uniform sampler2D stone,snow,trunks;
    vec3 rock(vec3 p,vec3 w){
      return texture2D(stone,p.zy).rgb*w.x+texture2D(stone,p.xz).rgb*w.y+texture2D(stone,p.xy).rgb*w.z;
    }
    void main(){
      vec3 ray=pos-cameraPosition;
      float d=length(ray);
      ray/=d;
      vec3 face=normalize(cross(dFdx(pos),dFdy(pos)));
      vec3 N=normalize(grade);
      vec3 w=N*N;w*=w;w/=dot(w,vec3(1.));
      vec3 p=vec3(pos.x, pos.y, pos.z);
      vec3 albedo=rock(p*.075,w);
      vec3 chips=rock(p*.357,w);
      float grain=chips.g-.36;
      vec2 landscape=pos.xz+vec2(.34,-.23)*pos.y;
      float drift=noise(landscape*.063)+noise(landscape*.29)*.33-.65;
      float altitude=pos.y+.6*drift+8.*noise(pos.xz*.039);
      float sunlit=lit(pos+N*.48);
      float exposure=.906*N.y+.094*face.y+.33*(albedo.g-.4)+.148*drift+.33*grain;
      exposure+=.039*(noise(landscape*1.63)-.5);
      float cap=smoothstep(.468,.729,exposure)*smoothstep(22.,57.,altitude+drift*17.);
      vec3 norm=normalize(mix(face,N,.42+.5*cap));
      float diffuse=max(0.,dot(norm,sun));
      vec3 ambient=vec3(.519,.619,.765)*(.81+.265*norm.y);
      vec3 sunbeam=vec3(1.,.728,.477)*sunlit;
      vec3 stoneAlbedo=(albedo+grain*.34)*(.87+.19*drift);
      vec3 rockLight=ambient+sunbeam*(.23+1.08*diffuse);
      vec3 crag=stoneAlbedo*rockLight;
      float grass=smoothstep(.59,.845,exposure)*(1.-smoothstep(24.,44.,altitude));
      if(grass>.001){
        vec3 pasture=sward(pos.xz,1.,d);
        vec3 scattered=ambient+vec3(.061,.073,.033)+sunbeam*(.247+.47*diffuse);
        crag=mix(crag,pasture*scattered,grass);
      }

      vec2 uv=landscape*.078;
      vec3 snowA=texture2D(snow,uv).rgb;
      vec3 snowB=texture2D(snow,mat2(.342,.94,-.94,.342)*uv*4.3).rgb;
      float crust=(snowA.g*.77+snowB.g*.39-.977);
      // Wind packs a network of shallow, asymmetric lips into the snow.
      // Derive the light and shade from one fixed world-space height field.
      if(d<45.&&cap>.01){
        vec2 wind=mat2(.864,-.504,.504,.864)*landscape;
        wind.y+=.52*noise(wind*vec2(.53,.42))+.24*drift;
        vec2 bed=wind*vec2(.92,3.63);
        float rolls=noise(bed)+.32*noise(2.7*bed);
        float rim=smoothstep(.43,.76,rolls)-smoothstep(.76,.946,rolls);
        float trough=smoothstep(.39,.661,rolls)-smoothstep(.62,.84,rolls);
        float shape=.083*rim-.112*trough+.034*(rolls-.62);
        crust+=.69*shape*(.39+.61*sunlit)*(1.-smoothstep(10.,45.,d));
      }

      float sparkle=0.;
      if(d<23.){
        vec2 fleck=landscape*183.;
        float pixel=length(fwidth(fleck));
        float point=hash(floor(fleck));
        float intensity=.42+.58*cos(dot(ray,vec3(102.,21.,68.))+point*400.);
        sparkle=step(.983,point)*intensity*(1.-smoothstep(.68,2.3,pixel));
        // At walking distance a whole noise cell can cover several
        // pixels. Keep the glint on one facet of the crystal.
        if(d<1.1){
          float nearEye=1.-smoothstep(.58,1.1,d);
          vec2 facet=fract(fleck)-.5;
          sparkle*=1.-nearEye*smoothstep(.009,.142,dot(facet,facet));
          point=mix(point,noise(fleck*2.32),nearEye);
        }
        crust+=(point-.5)*.09*(1.-smoothstep(.96,3.,pixel));
      }
      float bounced=.054+.26*diffuse+.17*smoothstep(-.15,.46,dot(norm,sun));
      vec3 ice=mix(vec3(.487,.562,.693),vec3(.61,.698,.811),norm.y);
      ice+=sunbeam*bounced;
      ice*=.979+.72*crust+drift*.069;
      ice+=sunlit*(pow(max(dot(norm,normalize(sun-ray)),0.),32.)*.081+.58*sparkle);
      ice-=max(vec3(0.),ice-.912)*.64;
      vec3 color=mix(crag,ice,cap)*wingShade(pos,sunlit);
      vec2 ground=vec2(pos.x/${extent}.,mod(pos.z-400.,${extent}.)/1000.);
      float contact=texture2D(trunks,ground).r;
      color*=1.-contact*vec3(.48,.428,.383);
      gl_FragColor=vec4(haze(color,pos),1.);
    }`})
}
export function highlands(scene,city,u,texture,frustum){
  const material=glacier(u,texture,city)
  const detail=[1,2,4].map(indices)
  const tiles=[]
  for(let x=0;x<extent;x+=span)for(let z=edge;z<edge+depth;z+=span){
    const geometry=terrain(x,z)
    const mesh=new T.Mesh(geometry,material)
    mesh.layers.enable(1)
    scene.add(mesh)
    tiles.push({cx:x+span/2,cz:z+span/2,mesh})
  }
  const frost=spindrift(scene,u)
  const trees=forest(scene,city,u,texture('firs'),texture('boughs'),frustum)
  return (s,t,cam)=>{
    for(const {mesh,cx,cz} of tiles){
      const x=wrap(cx-s.x),z=wrap(cz-s.z)
      const dx=s.x+x-cam.position.x,dz=s.z+z-cam.position.z
      const d=Math.hypot(Math.max(0,Math.abs(dx)-span/2),Math.max(0,Math.abs(dz)-span/2))
      mesh.visible=d<974
      if(!mesh.visible)continue
      mesh.position.set(s.x+x,0,s.z+z)
      const index=detail[d<mid?0:d<far?1:2]
      if(mesh.geometry.index!==index)mesh.geometry.setIndex(index)
    }
    trees(s,cam)
    frost(s,cam)
  }
}
