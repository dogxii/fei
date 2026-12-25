import {towerGap} from '../entities/observatory.js'
import {wild,groundHeight} from '../entities/countryside.js'
import {featherFinish} from './featherFinish.js'
import * as T from '../lib/three.js'

// Integrated window light in four directions. Use the actual wrapped
// setbacks and heights, without projecting sharp window shapes on a bird.
export function windowLight(city,p,lamps,sides){
  sides.set(0,0,0,0)
  if(lamps<.001)return
  city.near(p.x,p.z,(box,x,z)=>{
    if(!box.windows)return
    const dx=Math.max(box.l-x,0,x-box.r),dz=Math.max(box.a-z,0,z-box.b)
    const dy=Math.max(box.lo-p.y,0,p.y-box.hi)
    const fall=1-(dx*dx+dz*dz+dy*dy)/1024
    if(fall<=0)return
    const power=lamps*fall*fall/Math.sqrt(1+dx*dx+dz*dz)
    if(x<box.l)sides.x=Math.max(sides.x,power*dx)
    if(x>box.r)sides.y=Math.max(sides.y,power*dx)
    if(z<box.a)sides.z=Math.max(sides.z,power*dz)
    if(z>box.b)sides.w=Math.max(sides.w,power*dz)
  })
}

// A small, tightly framed projection follows the real skinned pose. A city
// shadow texel covers 34–46 cm; that atlas cannot resolve individual feathers.
export const silhouette=`
  uniform mat4 wingMatrix;
  uniform sampler2D wingMask;
  uniform float wingTexel;
  uniform vec4 caster;
  float wingShade(vec3 point,float sunLight){
    vec3 d=point-caster.xyz;
    if(caster.w<=0.||dot(d,d)>576.)return 1.;
    float reach=-dot(d,sun);
    if(reach<.015)return 1.;
    vec2 q=(wingMatrix*vec4(point,1.)).xy;
    if(max(abs(q.x),abs(q.y))>=.997)return 1.;
    float feather=textureLod(wingMask,.5+.5*q,clamp(log2((.01875+reach*.01)/wingTexel),0.,6.)).a;
    return 1.-feather*caster.w*(.28+.72*directShare())*(.18+.34*sunLight)*(1.-smoothstep(7.,24.,reach));
  }
`

export function flightLight(scene,renderer,u){
  // The alpha mip chain softens the distant shadow. A depth attachment on
  // that same draw resolves the nearer wing passing in front of the other.
  const size=innerWidth<700?384:512
  const depth=new T.DepthTexture(size,size)
  const target=new T.WebGLRenderTarget(size,size,{depthTexture:depth,generateMipmaps:true,minFilter:T.LinearMipMapLinearFilter})
  const camera=new T.OrthographicCamera(-1,1,1,-1,.1,7)
  camera.layers.set(3)
  const ink=new T.MeshBasicMaterial({color:0xffffff,side:T.DoubleSide,alphaTest:.42})
  const matrix=new T.Matrix4(),caster=new T.Vector4(),clear=new T.Color()
  u.wingMatrix={value:matrix};u.wingMask={value:target.texture};u.caster={value:caster}
  u.wingDepth={value:depth};u.wingTexel={value:2/size}
  const sides=new T.Vector4()
  u.windows={value:sides}
  const sun=u.sun.value
  const reach=sun.clone().multiplyScalar(24)
  function hasReceiver(p,city){
    reach.copy(sun).multiplyScalar(24)
    if(p.y<reach.y+4)return true
    if(wild(p.z)&&p.y<groundHeight(p.x,p.z)+27)return true
    if(towerGap(p.x,p.y,p.z)<22)return true
    let hit=false
    // Either side of the bird can receive its shadow during a day.
    city.near(p.x,p.z,(box,x,z)=>{
      if(box.hi>=p.y-reach.y-1&&box.lo<=p.y+1&&
        Math.max(x,x-reach.x)+1>=box.l&&Math.min(x,x-reach.x)-1<=box.r&&
        Math.max(z,z-reach.z)+1>=box.a&&Math.min(z,z-reach.z)-1<=box.b)hit=true
    })
    return hit
  }
  return (bird,idle,city,rest)=>{
    const p=bird.position
    windowLight(city,p,idle?0:u.cycleLight.value.z,sides)
    caster.set(p.x,p.y,p.z,idle?0:hasReceiver(p,city)?1:-1)
    if(caster.w<=0&&!bird.visible)return
    const span=bird.scale.x*(1.12-.45*rest*rest)
    camera.left=camera.bottom=-span
    camera.right=camera.top=span
    camera.updateProjectionMatrix()
    u.wingTexel.value=2*span/size
    const visible=bird.visible
    bird.visible=true
    ink.map=bird.material.map
    camera.position.copy(p).addScaledVector(sun,3)
    camera.lookAt(p);camera.updateMatrixWorld()
    matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    const alpha=renderer.getClearAlpha()
    renderer.getClearColor(clear)
    renderer.setRenderTarget(target);renderer.setClearColor(0,0)
    scene.overrideMaterial=ink
    renderer.render(scene,camera)
    scene.overrideMaterial=null
    renderer.setRenderTarget(null);renderer.setClearColor(clear,alpha)
    bird.visible=visible
  }
}

// The same material serves the portrait, chase and folded wing. Keep
// the portrait's fill while the sky, wetness and eyes follow the chosen hour.
export function lightFeathers(mesh,u,shadow,bird){
  const material=mesh.material,base=material.onBeforeCompile
  material.onBeforeCompile=shader=>{
    base(shader)
    shader.uniforms.speciesId={value:bird}
    for(const key of ['sun','shade','sunMatrix','caster','front','cycleLight','vapor','airflow',
      'discTint','surfaceTint','zenithTint','horizonTint','clock','coat','tipWet','windows',
      'passLight','wingDepth','wingMatrix','wingTexel'])shader.uniforms[key]=u[key]
    shader.vertexShader='varying vec3 featherWorld;\n'+shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\nfeatherWorld=(modelMatrix*vec4(transformed,1.)).xyz;')
    const under=`
      if(abs(feather.x-1.)<.5&&feather.y<.001){
        diffuseColor.rgb=mix(diffuseColor.rgb,underwing(diffuseColor.rgb,bindPoint,vMapUv),smoothstep(.01,.22,feather.z));
      }
      #include <alphatest_fragment>
    `
    const pigment=shader.fragmentShader.replace('#include <alphatest_fragment>',under)
      .replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        // Small ridges in the existing feather pattern follow the skin.
        // Bound the slope at dark bars and skip the eye and the bare bill.
        float tone=log(.048+dot(diffuseColor.rgb,vec3(.24,.63,.13)));
        vec3 ds=dFdx(-vViewPosition),dt=dFdy(-vViewPosition);
        vec3 u=cross(dt,normal),v=cross(normal,ds);
        float det=dot(ds,u);
        vec3 slope=sign(det)*(dFdx(tone)*u+dFdy(tone)*v);
        float scale=speciesId<.5?.00083:.00059;
        float soft=feather.x>2.5?0.:feather.x<.5?1.-feather.z:1.;
        slope*=soft*scale/max(.000000001,abs(det));
        normal=normalize(normal-slope/(1.+5.5*length(slope)));
      `)
    shader.fragmentShader=shadow+'\nvarying vec3 featherWorld;uniform vec4 caster;uniform vec3 sun,passLight;\n'+featherFinish+pigment.replace('#include <opaque_fragment>',`
      {
        bool portrait=caster.w==0.;
        float key=lit(featherWorld);
        float warm=portrait?.87:.48*key+.52*lit(caster.xyz);
        vec3 eye=normalize(featherWorld-cameraPosition);
        float through=pow(max(0.,dot(eye,sun)),5.);
        vec3 normalWorld=inverseTransformDirection(normal,viewMatrix);
        float openSky=featherShadow(featherWorld,normalWorld);
        float direct=directShare();
        float cover=(1.-openSky)*direct*warm*.79;
        float gold=cycleLight.y*(1.-front.x);
        outgoingLight-=min(outgoingLight,reflectedLight.directDiffuse+reflectedLight.directSpecular)
          *cover*vec3(.98,.91,.81);
        outgoingLight*=1.-cover*vec3(.185,.13,.087);
        float rimLight=warm*direct*through*(.31+.69*openSky);
        warm*=.41+.59*openSky;
        float fringe=pow(max(0.,1.-abs(dot(normalWorld,eye))),2.36);
        float back=warm*(.15+.85*through)*fringe;
        outgoingLight*=mix(vec3(.52,.642,.819),vec3(1.052,1.024,1.),warm);

        // When the sun is behind a building, dark coverts still catch
        // a soft sheen from the strip of open sky between the roofs.
        vec3 reflected=reflect(eye,normalWorld);
        float sky=smoothstep(.0,.87,reflected.y);
        float dark=1.-smoothstep(.055,.32,diffuseColor.g);
        float gleam=(.22+.78*sky)*(.23+.77*fringe);
        outgoingLight+=dark*(1.-.77*warm)*(
          (.228+.108*sky)*diffuseColor.rgb+vec3(.027,.038,.054)*gleam);
        // A cool reflection follows the falcon's slate coverts in
        // street shade. Keep dark wing tips and pale bars distinct.
        float lowShade=(1.-smoothstep(10.,32.,caster.y))*(1.-warm);
        float vanes=(1.-step(.5,abs(speciesId-1.)))*dark*smoothstep(.008,.076,diffuseColor.g);
        outgoingLight+=vec3(.071,.088,.099)*vanes*lowShade*(.36+.64*gleam)*(.57+.43*sky);
        outgoingLight+=discTint*vec3(.332,.278,.233)*back*(.512+.488*directShare());
        outgoingLight+=vec3(.084,.073,.041)*through*diffuseColor.rgb*warm*directShare();
        if(!portrait)outgoingLight*=sunBreak(caster.xyz);
        // Transmitted light in the thin primaries, a wider cloudy sky
        // reflection and a narrow cool rim against dark streets.
        float night=1.-cycleLight.x;
        float quill=feather.x<.5?.13:feather.y*(.36+.64*smoothstep(.2,.78,abs(bindPoint.x)));
        float transmitted=max(0.,-dot(normalWorld,sun))*warm*directShare();
        outgoingLight+=discTint*(.05+.13*gold)*quill*transmitted*(.29+.71*through);
        outgoingLight+=fringe*(mix(vec3(.078,.061,.046),vec3(.038,.068,.125),night)+discTint*gold*.124);
        // Broad nocturnal fill from above, with a narrow reflected band at
        // grazing angles. The raised side catches more light during a bank.
        float upper=smoothstep(-.47,.91,normalWorld.y);
        float vane=(.21+.79*fringe)*(.37+.63*sky);
        float shoulder=feather.x<.5?feather.y*feather.w:
          (feather.x<1.5?smoothstep(.0,.1,feather.y)*(1.-smoothstep(.14,.96,feather.y)):0.);
        float bar=smoothstep(.012,.175,diffuseColor.g);
        vec3 silver=vec3(.032,.056,.097)*(.54+.46*bar);
        outgoingLight+=night*silver*(vane+.09*upper+(.24+.35*upper)*shoulder);
        outgoingLight+=night*diffuseColor.rgb*(.057+.32*dark)*(.24+.76*upper);
        outgoingLight+=.083*discTint*gold*gleam*warm;
        float edgeLight=smoothstep(-.072,.68,dot(normalWorld,sun));
        float amber=gold*warm*(.27+.73*through)*(.17+.47*edgeLight+fringe);
        vec3 honey=mix(vec3(1.,.49,.147),vec3(1.,.286,.081),smoothstep(.2,.52,1.-discTint.g));
        outgoingLight*=mix(vec3(1.),vec3(1.146,.991,.91),gold*warm);
        outgoingLight+=honey*amber*(.094+.21*fringe+.13*quill);
        // Preserve the difference in reflectance between white and slate
        // feathers under moonlight. The moon lights the upper edge, never
        // the whole silhouette. Window and street bounce are added later.
        float moon=night*direct*warm*(1.-front.x);
        float tinted=night*(portrait?.43:.74)*(.62+.38*dark);
        outgoingLight*=mix(vec3(1.),vec3(.23,.348,.446)*(.71+.29*bar),tinted);
        float wetTip=mix(tipWet.x,tipWet.y,step(0.,bindPoint.x))*smoothstep(.62,.91,abs(bindPoint.x));
        outgoingLight+=moon*vec3(.074,.134,.217)*edgeLight*(.086+.96*fringe+.26*wetTip*sky);
        outgoingLight=vaneLight(outgoingLight,featherWorld,normalWorld,eye,vaneMap,warm,rimLight);
        // Filter backlight in the trees. At the mouth only the thin
        // outer vanes actually facing the light receive a warm return.
        outgoingLight*=1.-vec3(.23,.13,.028)*passLight.x*cycleLight.x;
        float edgeSun=passLight.y*cycleLight.x*direct*sqrt(through)*warm;
        outgoingLight+=discTint*edgeSun*(.037+.32*fringe+.32*quill)*(.35+.65*edgeLight);
        outgoingLight=mix(outgoingLight,vec3(.43,.536,.67)*surfaceTint,.092*passLight.z);
        if(feather.x>2.5){
          outgoingLight=cornea(outgoingLight,feather.zw,reflected,warm,blink);
        }else{
          outgoingLight=plumageWeather(outgoingLight,bindPoint,feather,reflected,fringe,warm);
        }
        if(!portrait&&cycleLight.z>.0){
          vec2 edge=(featherWorld-caster.xyz).xz;
          vec2 facing=.43*normalWorld.xz+.56*edge+.29*reflected.xz;
          vec4 sides=max(vec4(facing.x,-facing.x,facing.y,-facing.y),0.);
          float bounce=dot(windows,sides);
          float sheen=1.-smoothstep(.0,.77,abs(reflected.y));
          outgoingLight+=vec3(.226,.089,.024)*bounce*(.26+.43*fringe+(.19+.88*coat.x)*sheen);
        }
        if(!portrait&&cycleLight.z>.0&&caster.y<22.&&caster.y>-.6){
          vec2 street=vec2(abs(mod(featherWorld.x+50.,100.)-50.)-7.91,mod(featherWorld.z,100.));
          street.y-=street.y<33.?13.:street.y<70.?53.:87.;
          float warm=exp(-.019*(dot(street,street)+pow(abs(caster.y-6.59),2.)));
          outgoingLight+=vec3(.123,.055,.012)*warm*cycleLight.z*(.26+.74*fringe);
        }
        // The white head and tail share the daylight exposure with dark
        // primaries. Roll off highlights before the sRGB output transform.
        vec3 bright=max(outgoingLight-.51,vec3(0.));
        outgoingLight+=bright/(1.+1.91*bright)-bright;
      }
      #include <opaque_fragment>
    `)
  }
}
