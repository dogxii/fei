import {Box3,DynamicDrawUsage} from '../lib/three.js'

// Signs, rooftop equipment and lamp arms are drawn only in the main
// camera. Group adjacent boxes in emission order and keep that order
// in the packed streams. The shadow casters have their own static batch.
function ranges(m){
  const data=m.array,groups=[]
  const {abs,min,max}=Math
  for(let i=0;i<m.count;i+=12){
    const box=new Box3(),end=min(m.count,i+12)
    for(let j=i;j<end;j++){
      const k=j*16
      // Half extents of the rotated unit cube in district coordinates.
      for(let a=0;a<3;a++){
        const c=data[k+12+a]
        const r=(abs(data[k+a])+abs(data[k+4+a])+abs(data[k+8+a]))*.5+.08
        box.min.setComponent(a,min(box.min.getComponent(a),c-r))
        box.max.setComponent(a,max(box.max.getComponent(a),c+r))
      }
    }
    groups.push({box,start:i,end,at:i})
  }
  return groups
}
export function streetView(mesh,frustum){
  const streams=[mesh.instanceMatrix,mesh.instanceColor,mesh.geometry.getAttribute('typeId')]
  const box=new Box3()
  let source,groups
  for(const stream of streams)stream.setUsage(DynamicDrawUsage)
  return (near,origin)=>{
    mesh.visible=near
    if(!near)return
    if(!groups){
      groups=ranges(streams[0])
      source=streams.map(attr=>attr.clone())
    }
    let n=0,dirty=false
    for(const group of groups){
      if(!frustum.intersectsBox(box.copy(group.box).translate(origin))){
        group.at=-1
        continue
      }
      if(group.at!==n){
        group.at=n
        for(let k=0;k<streams.length;k++){
          const attr=streams[k],size=attr.itemSize
          attr.array.set(source[k].array.subarray(group.start*size,group.end*size),n*size)
        }
        dirty=true
      }
      n+=group.end-group.start
    }
    mesh.count=n
    mesh.visible=n>0
    if(dirty)for(const attr of streams){
      attr.clearUpdateRanges()
      attr.addUpdateRange(0,n*attr.itemSize)
      attr.needsUpdate=true
    }
  }
}
