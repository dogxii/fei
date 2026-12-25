// Revoice the same rolling recording for wheelsets and the harbour diesel.
// Filter and mix once at decode time. One mono loop for each moving source,
// spatialised by the position of the actual vehicle on the current frame.
export function transitMix(context,source,rail){
  const hz=24000,period=rail?.752:1.06
  const bed=context.createBuffer(1,Math.round(hz*(4*period+.214)),hz)
  const pcm=bed.getChannelData(0),take=source.getChannelData(0)
  const {sin,exp,PI}=Math
  let bass=0,grit=0,hiss=0,ring=0,phase=0
  for(let i=0;i<pcm.length;i++){
    const t=i/hz
    const sound=take[Math.floor((.19+t*.956)*source.sampleRate)]
    grit+=(sound-grit)*.37
    bass+=(grit-bass)*.044
    hiss+=(grit-hiss)*.166
    const a=2*PI*t
    if(rail){
      // Two paired impacts as the wheelsets pass a joint. A continuous
      // low thrum underneath keeps the join in the sample inaudible.
      const f=(t+.19)%period
      const gap=(f+.574)%period
      const attack=x=>exp(-x*61)-exp(-x*281)
      ring=attack(f)+.78*attack((f+.677)%period)+.59*attack(gap)+.49*attack((gap+.677)%period)
      phase+=2*PI/hz*(186+.78*sin(a*.81))
      const whirr=.0085*sin(phase)+.0037*sin(phase*2.019)+.0027*sin(phase*3.92)
      pcm[i]=.227*bass+.268*(grit-bass)+whirr+
        ring*(.067*sin(phase*.68)+.051*sin(phase*1.67)+.57*(grit-hiss))
    }else{
      phase+=2*PI/hz*(42.43+.38*sin(a*1.16)+.17*sin(a*3.77))
      const pulse=.83+.12*sin(phase/4)+.06*sin(phase/3.01)
      const motor=.024*sin(phase)+.019*sin(2*phase+.36)+.012*sin(3*phase)+.004*sin(5*phase)
      pcm[i]=(motor+.19*bass)*pulse+.062*(grit-bass)
    }
  }
  return bed
}
