import * as T from '../lib/three.js'
import {extent,wrap} from '../config/balance.js'
import {across,rows,fieldStep,fields,start,length,countryZ} from '../entities/countryside.js'
import {seaY} from '../entities/bridge.js'
import {common,shadow} from './atmosphere.js'
import {silhouette} from './flightLight.js'
import {turfShader} from './turf.js'

// Interleave the ground height and canopy contact. A mipmapped copy isn't
// needed here. Grass reads the red channel at the exact triangle vertices.
function pastureMap(city){
  const h=fields(),pixels=new Float32Array(h.length*2)
  for(let i=0;i<h.length;i++)pixels[i*2]=h[i]
  for(let x=0;x<extent;x+=100)for(let z=start;z<start+length;z+=100){
    for(const tree of city.terrain(x,z).trees){
      const u=tree.x/fieldStep,v=countryZ(tree.z)/fieldStep
      const r2=(tree.h*.47/fieldStep)**2
      for(let j=Math.max(0,Math.floor(v)-2);j<=Math.min(rows,v+3);j++){
        for(let i=Math.floor(u)-2;i<=u+3;i++){
          const k=2*(j*across+(i+across)%across)+1
          pixels[k]=Math.max(pixels[k],1-((u-i)**2+(v-j)**2)/r2)
        }
      }
    }
  }
  const map=new T.DataTexture(pixels,across,rows+1,T.RGFormat,T.FloatType)
  map.needsUpdate=true
  return map
}
const span=300,n=span/fieldStep
function ground(x,z){
  const points=[],normal=[],faces=[],h=fields()
  for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
    const u=(x/fieldStep+i)%across,v=(z-start)/fieldStep+j,k=v*across+u
    const a=h[v*across+(u+across-1)%across],b=h[v*across+(u+1)%across]
    points.push(i*fieldStep-span/2,h[k],j*fieldStep-span/2)
    normal.push(a-b,2*fieldStep,h[v?k-across:k]-h[v<rows?k+across:k])
    if(i&&j){
      const d=j*(n+1)+i,c=d-1,b=d-n-1
      faces.push(b-1,b,c,c,b,d)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  g.setAttribute('normal',new T.Float32BufferAttribute(normal,3))
  g.setIndex(faces)
  return g
}
export function pastures(scene,city,u){
  u.fields={value:pastureMap(city)}
  const material=new T.ShaderMaterial({side:T.BackSide,uniforms:u,
    vertexShader:`varying vec3 pos,grade;
      void main(){
        pos=position+modelMatrix[3].xyz;
        grade=normal;
        gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
      }`,
    fragmentShader:common+shadow+silhouette+turfShader+`
    varying vec3 pos,grade;
    uniform sampler2D fields;
    float canopy(ivec2 i){
      i.x=i.x%${across};
      i.y=min(i.y,${rows});
      return texelFetch(fields,i,0).g;
    }
    void main(){
      vec2 p=pos.xz;
      float d=distance(cameraPosition,pos);
      vec3 N=normalize(grade);
      float sunlit=lit(pos+.29*N);
      float key=max(0.,dot(N,sun));
      vec2 local=mod(p-vec2(0.,${start}.),${extent}.);
      vec2 uv=local/${fieldStep}.;
      ivec2 cell=ivec2(uv);
      vec2 f=fract(uv);
      float shadeTree=mix(mix(canopy(cell),canopy(cell+ivec2(1,0)),f.x),
        mix(canopy(cell+ivec2(0,1)),canopy(cell+ivec2(1)),f.x),f.y);
      vec3 soil=sward(p,1.,d);
      float variation=noise(p*.091)+.3*noise(p*1.4);
      float bank=pos.y-(${seaY}.)+.62*(variation-.6);
      // Keep the colour of each field underfoot as well as from the air.
      // Only the fine rows fall away with their projected pixel size.
      float fold=textureLod(vapor,p*.0025,.5).r-.5;
      vec2 parcel=vec2(local.x+4.9*sin(local.y*.018)+1.6*fold,
                       local.y+19.*cos(local.x*.010472)+4.3*fold)/vec2(180.,133.);
      vec2 dist=abs(fract(parcel)-.5);
      float edge=1.-smoothstep(.443,.499,max(dist.x,dist.y)+.022*(variation-.6));
      float crop=hash(vec2(mod(floor(parcel.x),20.),floor(parcel.y)));
      float pasture=smoothstep(.27,.87,crop)*smoothstep(4.,10.,bank)*edge;
      float rows=parcel.x*351.858+fold*1.9+variation*.46;
      float furrow=(1.-smoothstep(.8,3.2,fwidth(rows)))*cos(rows);
      float ripe=clamp(.78+.39*fold+.33*(variation-.58)+.093*furrow,.15,1.);
      soil*=1.+pasture*(vec3(.84,.155,.094)*ripe+.034*furrow);
      soil*=1.-.166*(1.-edge);
      // Broad waves of silvered tips drift in the wind that bends nearby
      // grass. The planted rows and patches of dry straw stay in place.
      vec2 flow=(p-airflow.xy*.46)*vec2(.013,.006);
      float tips=smoothstep(.47,.88,textureLod(vapor,flow,.55).r+.13*fold);
      soil+=vec3(.051,.053,.027)*tips*min(airflow.z,1.42)*smoothstep(1.2,4.,bank);
      vec3 shingle=mix(vec3(.219,.198,.17),vec3(.646,.565,.441),smoothstep(.08,1.,bank))*(.85+.23*variation);
      soil=mix(shingle,soil,smoothstep(.69,1.94,bank));
      vec3 light=vec3(.522,.62,.77)+vec3(1.,.802,.496)*key*sunlit;
      vec3 color=soil*light*wingShade(pos,sunlit)*(1.-.39*shadeTree);
      gl_FragColor=vec4(haze(color,pos),1.);
    }`})
  const tiles=[]
  for(let x=0;x<extent;x+=span)for(let z=start;z<start+length;z+=span){
    const mesh=new T.Mesh(ground(x,z),material)
    mesh.layers.enable(1)
    scene.add(mesh)
    tiles.push({mesh,x:x+span/2,z:z+span/2})
  }
  return s=>{
    for(const tile of tiles){
      const dx=wrap(tile.x-s.x),dz=wrap(tile.z-s.z)
      tile.mesh.visible=dx*dx+dz*dz<1190**2
      if(tile.mesh.visible)tile.mesh.position.set(s.x+dx,0,s.z+dz)
    }
  }
}
