import * as T from '../lib/three.js'

// Parametric surfaces share the same skin, normal field and material. UVs are
// specified on a 1024-unit diagram, regardless of the texture's source resolution.
export function skin(lod=1) {
  const pos=[],folded=[],uv=[],detail=[],chest=[],tract=[],idx=[],bones=[],weights=[],joints=[]
  function bone(parent,x=0,y=0,z=0){
    const b=new T.Bone()
    b.position.set(x,y,z)
    if(parent)parent.add(b)
    b.index=joints.length
    joints.push(b)
    return b
  }
  const shafts=[]
  function vertex(x,y,z,u,v,a,b=a,w=0,light=1,U=u,V=v,mix=0,C=u,D=v,blend=0){
    if(lod===1)shafts.push(0,0,0,0)
    folded.push(x,y,z);pos.push(x,y,z);uv.push(u/1024,1-v/1024)
    detail.push(U/1024,1-V/1024,mix,light)
    chest.push(C/1024,1-D/1024,blend)
    bones.push(a.index,b.index,0,0)
    weights.push(1-w,w,0,0)
  }
  // Surface family, exposure in the bird's own frame and two local
  // coordinates. Keep these attached to the skin through folds and banks.
  function feather(family,top,across=0,relief=0){
    tract.push(family,top,across,relief)
  }
  // Local coordinates on a single moving vane, independent of atlas UVs.
  function quill(across,along,strength,seed){
    const i=shafts.length-4
    shafts[i]=across;shafts[i+1]=along;shafts[i+2]=strength;shafts[i+3]=seed
  }
  // Smooth the attachment of wing roots and fine contour feathers with
  // the surface below. Only wing roots move away in the folded pose.
  const joins=[]
  function blendNormal(x,y,z,strength,wing=false){
    if(strength>0)joins.push([pos.length/3-1,new T.Vector3(x,y,z).normalize(),strength,wing])
  }
  function soften(geo,fold=false){
    const normal=geo.attributes.normal,v=new T.Vector3()
    for(const [i,n,k,wing] of joins){
      if(fold&&wing)continue
      v.fromBufferAttribute(normal,i).lerp(n,k).normalize()
      normal.setXYZ(i,v.x,v.y,v.z)
    }
  }
  function surface(rows,cols,point,flip=false){
    if(lod>1){
      rows=Math.max(4,2*Math.round(rows/(2*lod)))
      cols=Math.max(4,2*Math.round(cols/(2*lod)))
    }
    const start=pos.length/3
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
      point(i/cols,j/rows)
      if(i&&j){
        const d=start+j*(cols+1)+i,c=d-1,b=d-cols-1,a=b-1
        if(flip)idx.push(a,c,b,c,d,b)
        else idx.push(a,b,c,c,b,d)
      }
    }
  }
  function fold(x,y,z){
    const i=folded.length-3
    folded[i]=x;folded[i+1]=y;folded[i+2]=z
  }
  const raised=[]
  function loft(x,y,z){
    raised.push({i:pos.length-3,x,y,z})
  }
  function geometry(){
    const geo=new T.BufferGeometry()
    for(const [k,data,n] of [['position',pos,3],['uv',uv,2],['detail',detail,4],['chest',chest,3],['skinWeight',weights,4]])
      geo.setAttribute(k,new T.Float32BufferAttribute(data,n))
    if(lod===1){
      geo.setAttribute('tract',new T.Float32BufferAttribute(tract,4))
      geo.setAttribute('shaft',new T.Float32BufferAttribute(shafts,4))
    }
    if(lod>1)geo.setAttribute('tucked',new T.Float32BufferAttribute(folded,3))
    geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(bones,4))
    geo.setIndex(idx);geo.computeVertexNormals()
    soften(geo)
    return geo
  }
  function build(map,eye,lid){
    const geo=geometry()
    // The folded wing wraps around the breast. Recompute its normals in
    // that pose instead of reusing lighting from the horizontal flight wing.
    const down=pos.slice()
    for(const {i,x,y,z} of raised){
      down[i]+=x;down[i+1]+=y;down[i+2]+=z
    }
    // The fold and the bird's ability to lift its contour feathers are
    // independent. Both also deform the close shadow and the CPU mesh.
    geo.morphAttributes.position=[]
    geo.morphAttributes.normal=[]
    for(const shape of [folded,down]){
      const form=new T.BufferGeometry()
      form.setIndex(geo.index)
      form.setAttribute('position',new T.Float32BufferAttribute(shape,3))
      form.computeVertexNormals()
      soften(form,shape===folded)
      geo.morphAttributes.position.push(form.attributes.position)
      geo.morphAttributes.normal.push(form.attributes.normal)
    }
    map.colorSpace=T.SRGBColorSpace
    map.anisotropy=4
    const material=new T.MeshPhongMaterial({
      map,side:T.DoubleSide,alphaTest:.42,shininess:19,specular:0x1b1b1c
    })
    material.onBeforeCompile=shader=>{
      shader.uniforms.iris={value:new T.Vector4(...eye)}
      shader.uniforms.blink=lid
      const varyings='varying vec4 plume, feather, vaneMap; varying vec3 breast, bindPoint;\n'
      shader.vertexShader=varyings+'attribute vec4 detail,tract,shaft; attribute vec3 chest;\n'+shader.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\n plume=detail; breast=chest; feather=tract; vaneMap=shaft; bindPoint=position;')
      shader.fragmentShader=varyings+'uniform vec4 iris; uniform float blink;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
        vec4 base=texture2D(map,vMapUv);
        // The translucent inner eyelid sweeps from the bill to the nape.
        vec2 eye=(vec2(vMapUv.x,1.-vMapUv.y)*1024.-iris.xy)/iris.zw;
        if(blink>0.&&dot(eye,eye)<1.15){
          float line=eye.x+eye.y*eye.y*.23-blink*2.44+1.23;
          float cover=1.-smoothstep(-.16,.11,line);
          vec3 film=mix(base.rgb,vec3(.287,.329,.355),.79);
          base.rgb=mix(base.rgb,film,cover*(1.-smoothstep(.61,1.15,dot(eye,eye))));
        }
        vec4 mantle=texture2D(map,plume.xy);
        vec3 body=mix(base.rgb,texture2D(map,breast.xy).rgb,breast.z);
        diffuseColor.rgb *= mix(body,mantle.rgb,plume.z) * plume.w;
        diffuseColor.a *= mix(base.a,1.,step(0.0005,plume.z));
      `)
    }
    const mesh=new T.SkinnedMesh(geo,material)
    mesh.add(joints[0])
    mesh.bind(new T.Skeleton(joints))
    mesh.frustumCulled=false
    return mesh
  }
  return {vertex,bone,surface,blendNormal,fold,loft,feather,quill,build,geometry,lod}
}
