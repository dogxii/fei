import * as T from '../lib/three.js'

// The city's near trees share their original transforms with the shadow pass.
// Pack the visible trunks and twigs in source order, keeping both the static
// shadow data and the original tile bounds used for sorting intact.
export function treeView(frustum,group,wood,twigs){
  const source=wood.instanceMatrix,matrices=source.array
  const slots=new Int32Array(source.count),bounds=new T.Sphere()
  const packed=new T.InstancedBufferAttribute(new Float32Array(matrices.length),16)
  packed.setUsage(T.DynamicDrawUsage)
  for(const mesh of [wood,twigs]){
    mesh.computeBoundingSphere()
    mesh.instanceMatrix=packed
    mesh.count=0
  }
  return ()=>{
    let count=0,changed=false
    const {x,z}=group.position
    for(let i=0;i<source.count;i++){
      const base=i*16
      bounds.center.set(x+matrices[base+12],matrices[base+13],z+matrices[base+14])
      // Include forks, the corners of camera-facing leaf sprays and wind travel.
      bounds.radius=matrices[base+5]*.8+.1
      if(!frustum.intersectsSphere(bounds))continue
      if(count>=wood.count||slots[count]!==i){
        slots[count]=i
        packed.copyAt(count,source,i)
        changed=true
      }
      count++
    }
    wood.count=twigs.count=count
    if(changed){
      packed.clearUpdateRanges()
      packed.addUpdateRange(0,count*16)
      packed.needsUpdate=true
    }
  }
}
