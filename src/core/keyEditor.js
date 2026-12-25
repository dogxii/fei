import {commands,bind,decodeKeys,keyName} from './controls.js'
import {bindingName} from './language.js'

const el=id=>document.getElementById(id)
const storage='urban-birds:controls-v1'
export function savedKeys(){
  try{return decodeKeys(localStorage.getItem(storage))}
  catch{return decodeKeys(null)}
}

// The menu edits a copy. Changing focus never commits it or consumes
// a navigation key as a binding. Only Save updates the live controls.
export function keyEditor(onExit){
  const page=el('keyPage'),list=el('bindings'),legacy=el('legacy')
  const message=el('keyMessage'),rows={}
  let words,reverse,draft,waiting,shift,swap,invalid,returnTop
  function paint(){
    el('editKeys').textContent=words.edit
    el('keysNotice').textContent=words.session
    if(!draft)return
    el('caption').textContent=words.keyboard
    el('resetKeys').textContent=words.resetKeys
    el('applyKeys').textContent=words.applyKeys
    el('cancelKeys').setAttribute('aria-label',words.cancel)
    el('legacyLabel').textContent=words.legacy
    for(const cmd of commands){
      const row=rows[cmd],capture=cmd===waiting
      row.setAttribute('aria-pressed',String(capture))
      row.firstElementChild.textContent=bindingName(words,cmd,reverse)
      row.lastElementChild.textContent=capture?words.waiting:keyName(draft,cmd,words.space)
    }
    message.textContent=invalid?words.reserved:swap?words.swapped(bindingName(words,swap,reverse)):''
  }
  function select(cmd){
    waiting=cmd;shift=swap=null;invalid=false
    paint()
  }
  for(const cmd of commands){
    const row=document.createElement('button')
    row.id='bind-'+cmd
    row.append(document.createElement('span'),document.createElement('kbd'))
    row.onclick=()=>{
      row.focus({preventScroll:true})
      select(waiting===cmd?null:cmd)
    }
    row.onblur=()=>{if(waiting===cmd)select(null)}
    list.append(row)
    rows[cmd]=row
  }
  function choose(code){
    swap=bind(draft,waiting,code)
    invalid=swap===null
    if(!invalid)waiting=null
    shift=null
    paint()
  }
  function exit(save){
    const value=save?{...draft,legacy:legacy.checked}:null
    if(save){
      let local=true
      try{localStorage.setItem(storage,JSON.stringify(value))}catch{local=false}
      el('keysNotice').hidden=local
    }
    draft=waiting=shift=null
    page.hidden=true
    el('settings').hidden=false
    onExit(value)
    el('panel').scrollTop=returnTop
    el('editKeys').focus({preventScroll:true})
  }
  el('cancelKeys').onclick=()=>exit(false)
  el('applyKeys').onclick=()=>exit(true)
  el('resetKeys').onclick=()=>{
    Object.assign(draft,decodeKeys(null))
    legacy.checked=false
    select(null)
  }
  return {
    get active(){return !!draft},
    open(layout){
      draft={...layout}
      returnTop=el('panel').scrollTop
      el('settings').hidden=true
      page.hidden=false
      legacy.checked=draft.legacy
      select(null)
      el('panel').scrollTop=0
      rows.left.focus({preventScroll:true})
    },
    refresh(text,invert){words=text;reverse=invert;paint()},
    back(){if(waiting)select(null);else exit(false)},
    keydown(e){
      if(!waiting){
        if(e.code==='Escape'){e.preventDefault();if(!e.repeat)exit(false)}
        return
      }
      if(e.code==='Tab'){select(null);return}
      e.preventDefault()
      if(e.repeat||e.isComposing)return
      if(e.code==='Escape'){select(null);return}
      // Shift alone is bindable. Wait for key-up to distinguish Shift+Tab.
      if(e.code==='ShiftLeft'||e.code==='ShiftRight'){shift=e.code;return}
      choose(e.ctrlKey||e.altKey||e.metaKey||e.shiftKey?'':e.code)
    },
    keyup(e){if(waiting&&shift===e.code)choose(shift)},
    blur(){if(waiting)select(null)}
  }
}
