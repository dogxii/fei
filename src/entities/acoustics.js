// Early sound reflections from the nearest broad face on each side.
// Keep the delay of each transient fixed once emitted to avoid bending
// a wingbeat into a pitch sweep as a corner moves past the ear.
export function room(){
  const tap=()=>({gain:0,delay:0,pan:0})
  return {next:-1,left:tap(),right:tap(),ceiling:tap()}
}
export function reflections(s,city){
  const sound=s.ambience.room
  if(s.t<sound.next)return
  sound.next=s.t+1/27
  const {left,right,ceiling}=sound
  left.gain=right.gain=ceiling.gain=0
  if(!city.near||s.y>255)return
  const c=Math.cos(s.headingCam),r=Math.sin(s.headingCam)
  // The wall that shapes the wind stays fixed while the ear turns.
  const cx=Math.cos(s.headingCam+s.lookX),cz=Math.sin(s.headingCam+s.lookX)
  city.near(s.x,s.z,(box,x,z)=>{
    if(box.deck&&s.y<box.lo&&s.ambience.shelter>0){
      const d=box.lo-s.y
      ceiling.gain=.31*s.ambience.shelter
      ceiling.delay=Math.max(.007,2*d/343)
      ceiling.pan=0
      return
    }
    if(box.hi-box.lo<5||box.r-box.l<10||box.b-box.a<10)return
    if(s.y>box.hi+2||s.y<box.lo-2)return
    const dx=x<box.l?box.l-x:x>box.r?box.r-x:0
    const dz=z<box.a?box.a-z:z>box.b?box.b-z:0
    const d2=dx*dx+dz*dz
    if(d2>32*32||d2<.001)return
    const d=Math.sqrt(d2)
    const azimuth=(dx*c+dz*r)/d
    const tap=azimuth<0?left:right
    const edge=1-Math.min(1,Math.min(Math.abs(dx),Math.abs(dz))/5)
    const top=Math.min(1,(box.hi+2-s.y)/4,(s.y+2-box.lo)/3)
    const gain=.33*edge*top*(1-d/32)/(1+d*.036)
    if(tap.gain>=gain)return
    tap.gain=gain
    tap.delay=Math.max(.007,2*d/343)
    tap.pan=(dx*cx+dz*cz)/d*.83
  })
}
