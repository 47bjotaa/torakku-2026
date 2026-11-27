import {useEffect,useState} from 'react'
import {Moon,Sun} from 'lucide-react'
import {applyTheme,THEME_EVENT,THEME_KEY,type Theme} from './theme'
export default function ThemeToggle(){
 const[theme,setTheme]=useState<Theme>(()=>document.documentElement.dataset.theme==='light'?'light':'dark')
 useEffect(()=>{
  const refresh=()=>setTheme(document.documentElement.dataset.theme==='light'?'light':'dark')
  const sync=(event:StorageEvent)=>{if(event.key===THEME_KEY||event.key===null){applyTheme(event.newValue==='light'?'light':'dark');refresh()}}
  window.addEventListener(THEME_EVENT,refresh);window.addEventListener('storage',sync)
  return()=>{window.removeEventListener(THEME_EVENT,refresh);window.removeEventListener('storage',sync)}
 },[])
 const light=theme==='light',label=light?'Activar modo oscuro':'Activar modo claro'
 return <button className="theme-toggle" type="button" title={label} aria-label={label} aria-pressed={light} onClick={()=>{
  const next:Theme=light?'dark':'light';applyTheme(next)
  try{localStorage.setItem(THEME_KEY,next)}catch{/* No impedir el cambio si el navegador bloquea preferencias. */}
  window.dispatchEvent(new Event(THEME_EVENT))
 }}>{light?<Moon size={18}/>:<Sun size={18}/>}<span className="theme-toggle-label">{light?'Modo oscuro':'Modo claro'}</span></button>
}
