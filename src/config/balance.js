// Metres, seconds, radians. Tuned for manoeuvring among streets.
export const birds=[
  {name:'银鸥',span:1.48,stance:.263,speed:16,fast:24.5,dive:31,carry:.57,lift:9,turn:1.13,stroke:.64,sink:.28,drop:.86},
  {name:'游隼',span:1.11,stance:.232,speed:21,fast:34,dive:46,carry:.76,lift:12,turn:1.40,stroke:.51,sink:.409,drop:.98},
  {name:'黑鸢',span:1.68,stance:.24,speed:14,fast:21.5,dive:28,carry:.44,lift:10,turn:1.25,stroke:.76,sink:.196,drop:.81}
]
export const dt=1/90, block=100, count=36, extent=count*block
export const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
// Leave the first 18 px alone for lining up a narrow gap. A full
// turn fits within one thumb stroke, with less travel to reverse.
export const steerReach=46
export function steerAxis(dx){
  const reach=54-8*clamp((Math.abs(dx)-18)/(steerReach-18),0,1)
  return clamp(dx/reach,-1,1)
}
export const wrap=x=>x-Math.round(x/extent)*extent
export const rand=n=>{const f=Math.sin(n*32.7644+9.174)*42354.345;return f-Math.floor(f)}
