import {craft} from './craft.js'

// +X points toward the bow. The chine rises toward the bow, with a
// narrower stem and a continuous rubbing strip just above the waterline.
export function ferry(){
  const {box,beam,quad,detail,build}=craft()
  const ivory=0xfbf1d7,teal=0x0a686c,navy=0x183e50,rust=0xc04422
  const steel=0xb7bdb7,rubber=0x222833,glass=0x1f4151,brass=0xffbb56
  const stations=[[-9.66,2.12,0],[-8.75,2.62,0],[-6.1,2.75,0],[4.8,2.75,0],[7.1,2.48,.03],[8.85,1.65,.095],[10,.082,.22]]
  for(let i=1;i<stations.length;i++)for(const side of [-1,1]){
    const [x,w,u]=stations[i-1],[X,W,U]=stations[i]
    function face(low,high,a,b,c){
      quad([x,low+u,w*a*side],[X,low+U,W*a*side],[X,high+U,W*b*side],[x,high+u,w*b*side],c)
    }
    face(-1.22,.17,.72,.945,rust)
    face(.17,1.29,.945,1,navy)
    face(1.29,1.43,1,1,rubber)
    face(1.43,1.56,1,1,ivory)
    face(1.56,1.56,1,0,0x907860)
  }
  box(-9.66,.12,0,.075,2.67,4.24,navy)
  box(-.34,1.98,0,12.72,.85,4.41,ivory)
  box(-.34,2.41,0,12.82,.21,4.51,teal)
  box(-.34,3,0,12.73,.99,4.4,glass,1)
  box(-.34,3.52,0,12.8,.175,4.46,ivory)
  box(-.34,3.72,0,13.14,.27,4.9,teal)
  box(-.34,3.88,0,13.19,.076,4.94,ivory)
  box(3.39,4.42,0,4.66,1.01,3.88,ivory)
  box(3.39,5.27,0,4.71,.87,3.91,glass,1)
  box(3.39,5.83,0,5.02,.27,4.16,ivory)
  box(3.4,6.01,0,5.05,.143,4.19,teal)
  for(const side of [-1,1]){
    const z=side*2.218
    for(let i=0;i<=10;i++)box(-6.63+1.258*i,3,z,.141,1.08,.116,ivory)
    for(let i=0;i<=4;i++)box(1.1+1.141*i,5.27,side*1.968,.097,.92,.076,ivory)
    if(side>0)for(const x of [-6.69,6.02])for(let i=-1;i<=1;i++)box(x,3,i*1.31,.119,1.09,.11,ivory)
    if(side>0)for(const x of [1.066,5.73])for(let i=-1;i<=1;i++)box(x,5.27,i*1.19,.107,.96,.086,ivory)
    box(-2.16,4.53,side*.71,2.03,1.23,.64,rust)
    box(-2.16,5.23,side*.71,2.13,.35,.72,navy)
    box(-2.16,4.98,side*.71,2.044,.14,.67,ivory)
  }
  beam(2.94,6,0,2.94,7.21,0,.087,steel)
  box(2.94,7.16,0,.196,.14,1.44,ivory)
  detail()
  for(const side of [-1,1]){
    for(const x of [-5.74,-4.11,-1,2.88,6.22]){
      beam(x,.57,2.73*side,x,1.29,side*2.793,.157,rubber)
      beam(x,1.29,side*2.793,x-.16,1.56,side*2.654,.025,steel)
    }
    for(let i=0;i<=16;i++){
      const x=-9.55+1.145*i,z=side*(x>7?2.06:x>6?2.43:x<-8?2.26:2.64)
      beam(x,1.56,z,x,2.47,z,.029,ivory)
    }
    for(let i=1;i<stations.length;i++){
      const [x,w,u]=stations[i-1],[X,W,U]=stations[i]
      for(const h of [1.99,2.47])beam(x,h+u,w*.96*side,X,h+U,W*.96*side,.027,ivory)
    }
    for(const x of [-9.52,-8.34,7.6]){
      box(x,1.79,1.39*side,.39,.49,.51,navy)
      box(x,2.05,1.39*side,.54,.08,.63,rubber)
    }
    for(const h of [4.29,4.75])box(-2.81,h,2.31*side,7.98,.043,.043,ivory)
    for(let i=0;i<8;i++)box(-6.65+i,4.28,2.31*side,.042,.88,.043,ivory)
    box(4.69,6.16,1.85*side,.29,.15,.245,side>0?0x56f286:0xf42e20,2)
    for(const x of [-5.95,.292,5.45]){
      box(x,2.1,side*2.28,.068,.74,.052,steel)
      for(let j=0;j<14;j++){
        const a=Math.PI*j/7,b=a+Math.PI/7
        beam(x+.276*Math.sin(a),2.093+.276*Math.cos(a),side*2.348,
             x+.276*Math.sin(b),2.093+.276*Math.cos(b),side*2.348,.063,j%4===1?ivory:0xe95922)
      }
    }
    for(let i=0;i<9;i++)box(-5.52+i*1.25,3.28,side*2.21,.79,.053,.08,brass,2)
    for(const x of [1.97,4.15])box(x,6.13,side*.88,1.27,.108,.685,steel)
  }
  for(let i=0;i<5;i++)box(-9.61,1.99,i*.7-1.4,.087,.92,.063,ivory)
  for(const h of [1.97,2.47])box(-9.61,h,0,.056,.056,4.28,ivory)
  box(5.82,4.37,0,.146,.37,1.83,teal)
  box(5.904,4.37,0,.038,.091,1.31,brass,2)
  box(2.94,7.27,0,.16,.11,.17,0xfff4d8,2)
  return build()
}
