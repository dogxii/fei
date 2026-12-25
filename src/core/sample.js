// Keep input and collisions at a fixed 90 Hz. The screen samples the
// short segment we have already flown, never a predicted future point.
const channels=['x','y','z','heading','headingCam','tilt','lookX','lookY','speed','pitch','bank',
  'camLean','camLoad','camBlend','chase','chaseRoom','hover',
  'phase','flap','gaze','trail','wingRoom','cushion','brush','roll','brace','assist','closeUp','pace','stride','legs','rest','watch','boost','rush',
  'rollDrive','rollLag','swoop','preen','shake','turning','impact','slope','crossSlope','groundY','leftTip','rightTip','t']
export function sampler(){
  let owner
  const previous={},frame={}
  return {
    save(s){
      owner=s
      for(const key of channels)previous[key]=s[key]
    },
    pose(s,f){
      if(owner!==s)return s
      Object.assign(frame,s)
      for(const key of channels)frame[key]=previous[key]+(s[key]-previous[key])*f
      // Keep the remaining degrees on the outgoing side of the turn.
      // A small negative angle just before +360 would start the other
      // wing's entry stroke a frame early.
      if(Math.abs(s.roll-previous.roll)>Math.PI){
        const full=Math.sign(previous.roll)*Math.PI*2
        frame.roll=(frame.roll+full*f)%full
      }
      return frame
    },
    reset(){owner=null}
  }
}
