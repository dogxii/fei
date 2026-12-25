import {surface,line,ellipse,random,ramp} from './field.js'

// A stem is shared by close branch cards and distant spruce profiles.
// The upper face catches snow while the lower twigs stay in shade.
function spray(ctx,rng,x,y,length,dip,frost,scale=1){
  const radius=Math.abs(length)*.26
  ctx.save()
  ctx.translate(x,y)
  ctx.transform(length,dip,0,radius*scale,0,0)
  for(let pass=0;pass<3;pass++){
    const dark=pass===0
    const white=pass===2
    if(white&&!frost)break
    const shade=white?'#a3b5bf':dark?'#18252e':'#39484c'
    ctx.fillStyle=shade
    ctx.beginPath()
    const offset=white?-.17:dark?.04:0
    ctx.moveTo(0,offset-.13)
    for(let i=0;i<24;i++){
      const t=(i+1)/24
      ctx.lineTo(t,offset-.54*Math.sin(t*3.14)-rng()*.19)
      ctx.lineTo(t-.036,offset-.2)
    }
    ctx.lineTo(1.01,offset)
    for(let i=21;i>=0;i--){
      const t=i/23
      const sag=(1-t)*(.38+rng()*.56)+.08
      ctx.lineTo(t+.044,offset+(white?.21:.97)*sag)
      ctx.lineTo(t,offset+.09)
    }
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()
  if(frost){
    for(let i=0;i<13;i++){
      const t=.1+.062*i
      const a=radius*scale*(.06+.11*rng())*(1-.62*t)
      ellipse(ctx,rng()>.36?'#ccd7dee8':'#e1edf1c7',x+length*t,
        y+dip*t-radius*scale*(.19+.34*Math.sin(3.14*t)),a*1.91,a,.12)
    }
  }
}

export function spruces(){
  const ctx=surface(768,640),rng=random(502)
  for(let tree=0;tree<3;tree++){
    const x=128+256*tree
    line(ctx,'#463e32',6,x,638,x,16)
    for(let j=68;j>=0;j--){
      const t=j/69,y=9+t*529
      const width=(10+108*Math.pow(t,.81))*(1-.065*tree)
      for(const sign of [-1,1]){
        const span=width*(.48+.58*rng())*sign
        const sag=5+Math.abs(span)*(.14+.48*rng())
        const level=y+(rng()-.5)*13
        const frost=rng()<tree*.18+.31
        spray(ctx,rng,x,level,span,sag,frost,1.28)
        // The lower, drooping tips bridge the gaps between the tiers.
        // Vary their angle to avoid parallel comb lines in silhouette.
        for(let i=0;i<3;i++){
          const t=.12+i*.24+rng()*.14
          const l=span*(1-t)*(.53+.37*rng())
          const hang=Math.abs(l)*(.61+.52*rng())
          spray(ctx,rng,x+t*span,level+t*sag,l,hang,frost&&rng()<.71,1.45)
        }
      }
    }
  }
  return ctx.canvas
}

export function boughs(){
  const ctx=surface(768,512),rng=random(14)
  for(let i=0;i<4;i++){
    const x=i%2*384, y=i<2?131:337
    const side=i>1
    line(ctx,'#493727',5,x,y,x+372,y+12)
    for(let tier=0;tier<3;tier++){
      for(let j=0;j<41;j++){
        const t=j/41,u=345*t+3,dir=j%2===0?-1:1
        const a=(1-t*.78)*(.55+.45*rng())
        const span=(72+39*rng())*(1-.6*t)
        const sag=side?a*(dir>0?148:-30):a*dir*99
        spray(ctx,rng,x+u,y+12*t+(tier-1)*9,span,sag,tier>0&&rng()<.47,.82)
      }
    }
  }
  return ctx.canvas
}

export function canopy(){
  const ctx=surface(512),rng=random(101)
  const colors=['#243f2c','#385631','#4f793a','#658843','#859944','#98a954','#b7bb63']
  const clumps=[]
  ctx.lineCap='round'
  function fork(x,y,tilt,height,depth){
    const dx=Math.sin(tilt)*height,dy=Math.cos(tilt)*height
    const X=x+dx,Y=y-dy
    line(ctx,depth>2?'#493827':'#55452a',.79*Math.pow(1.75,depth),x,y,X,Y)
    if(depth<=2)clumps.push([X,Y,32+24*rng()])
    if(depth===0)return
    for(const sign of [-1,1])fork(X,Y,tilt*.64+sign*(.24+.64*rng()),height*(.63+.18*rng()),depth-1)
  }
  fork(256,512,-.03,124,5)
  fork(257,405,.61,91,4)
  fork(256,403,-.54,98,4)
  clumps.sort((a,b)=>b[1]-a[1])
  for(const [x,y,r] of clumps){
    for(let i=0;i<120;i++){
      const angle=rng()*Math.PI*2,d=rng()**.51
      const a=x+r*d*Math.cos(angle),b=y+r*d*Math.sin(angle)
      if(a<8||a>504||b<10||b>380)continue
      const level=Math.min(6,Math.max(0,Math.floor(2+3*rng()+(y-b)/r*2-b/191)))
      ellipse(ctx,colors[level],a,b,2+6*rng(),1.5+3*rng(),angle)
    }
  }
  return ctx.canvas
}

// Match the four window grids that roomLight uses after dusk.
export function blocks(){
  const size=512,ctx=surface(size*2),rng=random(61)
  const grid=[[7,6.93,.393,.6,.008,.093],[7.2,6.4,.394,.6,.021,-.016],
    [7.97,7.26,.666,.504,0,0],[9.97,7.4,.88,.86,0,0]]
  const walls=['#ded4bf','#af7f65','#cad2cf','#647889']
  for(let k=0;k<4;k++){
    ctx.save()
    ctx.translate(k%2*size,Math.floor(k/2)*size)
    ctx.beginPath()
    ctx.rect(0,0,size,size)
    ctx.clip()
    ctx.fillStyle=walls[k]
    ctx.fillRect(0,0,size,size)
    if(k===1){
      for(let y=0;y<size;y+=3)for(let x=y%2*4-4;x<size;x+=8){
        ctx.fillStyle=rng()>.5?'#ffeed129':'#6433202e'
        ctx.fillRect(x,y,7.7,2.7)
      }
    }
    const [cols,rows,fw,fh,dx,dy]=grid[k]
    const w=size/cols,h=size/rows,W=w*fw,H=h*fh
    for(let row=0;row<rows;row++){
      const y=(row+dy)*h
      ctx.fillStyle=k===1?'#704e40':'#716e6b63'
      ctx.fillRect(0,y,size,k===0?4:1)
      ctx.fillStyle='#ffffff6b'
      ctx.fillRect(0,y-2,size,1.7)
      for(let col=0;col<cols;col++){
        const X=(col+dx)*w+(w-W)*.5,Y=y+(h-H)*.5
        ctx.fillStyle='#38424d'
        ctx.fillRect(X-2,Y-2,W+4,H+4)
        const tone=rng()
        ctx.fillStyle=ramp(ctx,X,Y,X+W*.46,Y+H,tone>.45?'#334857':'#1d2c3b',
          tone<.32?'#2c4759':tone<.84?'#627a89':'#a6a39a')
        ctx.fillRect(X,Y,W,H)
        if(rng()<.41){
          ctx.fillStyle='#ece4cc53'
          ctx.fillRect(X,Y,W,H*(.1+.72*rng()))
        }
        ctx.fillStyle='#1f2837a6'
        ctx.fillRect(X+W*.5,Y,2,H)
        ctx.fillRect(X,Y+H*.31,W,1.2)
        ctx.fillStyle='#ece3d1b8'
        ctx.fillRect(X-3,Y+H+1,W+6,2)
        ctx.fillRect(X,Y,.87,H)
        if(k===2){
          ctx.fillStyle='#27333488'
          ctx.fillRect(X-4,Y+H-11,W+8,1.8)
          for(let j=0;j<=8;j++)ctx.fillRect(X-4+j*(W+8)/8,Y+H-10,1,11)
        }
      }
    }
    ctx.restore()
  }
  return ctx.canvas
}
