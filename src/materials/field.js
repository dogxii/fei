// Separate seeds make every map independent of texture load order.
export function random(seed){
  let s=seed>>>0
  return ()=>{
    s=(Math.imul(s,1664525)+1013904223)>>>0
    return s/4294967296
  }
}

export function surface(width,height=width){
  const canvas=document.createElement('canvas')
  canvas.width=width
  canvas.height=height
  const ctx=canvas.getContext('2d')
  if(!ctx)throw Error('Canvas 2D is unavailable')
  return ctx
}

// Tileable noise field. Interpolate between the last and first lattice
// points too, since ground textures repeat beyond the nearest patch.
export function field(width,height,seed,octaves){
  const rng=random(seed)
  const values=new Float32Array(width*height)
  const fade=x=>x*x*(3-2*x)
  for(const [cols,rows,gain] of octaves){
    const grid=Float32Array.from({length:cols*rows},()=>gain*(rng()*2-1))
    const left=new Uint16Array(width),right=new Uint16Array(width)
    const blend=new Float32Array(width)
    for(let x=0;x<width;x++){
      const t=x*cols/width
      left[x]=Math.floor(t)
      right[x]=(left[x]+1)%cols
      blend[x]=fade(t-left[x])
    }
    for(let y=0;y<height;y++){
      const v=y*rows/height, iy=Math.floor(v), fy=fade(v-iy)
      const a=iy*cols,b=((iy+1)%rows)*cols
      for(let x=0;x<width;x++){
        const l=left[x],r=right[x],t=blend[x]
        const top=grid[a+l]*(1-t)+grid[a+r]*t
        const low=grid[b+l]*(1-t)+grid[b+r]*t
        values[y*width+x]+=top+(low-top)*fy
      }
    }
  }
  return values
}

export function raster(w,h,paint){
  const ctx=surface(w,h)
  const layer=ctx.createImageData(w,h)
  paint(layer.data)
  ctx.putImageData(layer,0,0)
  return ctx.canvas
}

export function line(ctx,ink,size,x,y,X,Y){
  ctx.strokeStyle=ink
  ctx.lineWidth=size
  ctx.beginPath()
  ctx.moveTo(x,y)
  ctx.lineTo(X,Y)
  ctx.stroke()
}

export function ellipse(ctx,ink,x,y,a,b,angle=0){
  ctx.fillStyle=ink
  ctx.beginPath()
  ctx.ellipse(x,y,a,b,angle,0,Math.PI*2)
  ctx.fill()
}

export function ramp(ctx,x,y,X,Y,...colors){
  const paint=ctx.createLinearGradient(x,y,X,Y)
  colors.forEach((color,i)=>paint.addColorStop(i/(colors.length-1),color))
  return paint
}
