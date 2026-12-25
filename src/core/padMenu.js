// Drive the same controls and change events as touch and keyboard. The
// browser's focused element is the only selection, including after Resume.
export function padMenu(panel,command){
  const details=panel.classList.contains('details')
  const group=panel.querySelector(details?'#settings':'#menu')
  const controls=Array.from(group.querySelectorAll('button,input,select'))
    .filter(item=>!item.disabled&&!item.hidden)
  const index=Math.max(0,controls.indexOf(document.activeElement))
  const current=controls[index]
  const move=n=>{
    const item=controls[(n+controls.length)%controls.length]
    item.focus({preventScroll:true})
    if(n===0)panel.scrollTop=0
    else item.scrollIntoView({block:'nearest'})
  }
  const horizontal=command==='left'||command==='right'
  const delta=command==='left'||command==='up'?-1:1
  if(!details){
    if(command==='accept')current.click()
    else if(horizontal)move(index?(index-1+delta+3)%3+1:delta<0?1:3)
    else move(index?0:2)
    return
  }
  if(!horizontal&&command!=='accept'){move(index+delta);return}
  if(current.tagName==='SELECT'){
    const n=current.options.length
    current.selectedIndex=(current.selectedIndex+delta+n)%n
    current.dispatchEvent(new Event('change',{bubbles:true}))
  }else if(current.type==='range'){
    if(command==='accept')return
    current.valueAsNumber+=delta*5
    current.dispatchEvent(new Event('input',{bubbles:true}))
    current.dispatchEvent(new Event('change',{bubbles:true}))
  }else if(command==='accept'||current.type==='checkbox'&&current.checked!==(delta>0)){
    current.click()
  }
}
