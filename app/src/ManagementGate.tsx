import BrandEmblem from './BrandEmblem'
import {useEffect,useRef,useState,type ReactNode} from 'react'
import {LockKeyhole,LogOut,ShieldCheck} from 'lucide-react'
import {supabase} from './lib/supabase'
import AccountSecurity from './AccountSecurity'
import ThemeToggle from './ThemeToggle'
export default function ManagementGate({children}:{children:ReactNode}){
 const[loading,setLoading]=useState(true),[allowed,setAllowed]=useState(false),[signedIn,setSignedIn]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),[mode,setMode]=useState<'login'|'forgot'|'recovery'>('login'),[account,setAccount]=useState(false)
 const generation=useRef(0),recovery=useRef(false)
 useEffect(()=>{let active=true
  async function check(){
   const current=++generation.current
   if(!supabase){setLoading(false);setError('Falta configurar la conexión a Supabase.');return}
   setLoading(true)
   try{
    const result=await supabase.auth.getSession();if(!active||current!==generation.current)return
    setSignedIn(Boolean(result.data.session));if(result.error||!result.data.session){setAllowed(false);return}
    if(recovery.current){setAllowed(false);return}
    const staff=await supabase.from('staff_members').select('user_id').eq('user_id',result.data.session.user.id).maybeSingle()
    if(staff.error)throw staff.error
    if(staff.data){const security=await supabase.rpc('torakku_security_version');if(security.error||![4,5].includes(security.data)){if(active&&current===generation.current){setAllowed(false);setError('Administración en mantenimiento: falta aplicar la actualización de seguridad.')}return}}
    if(active&&current===generation.current){setAllowed(Boolean(staff.data));setError(staff.data?'':'Tu cuenta no está autorizada para Torakku.')}
   }catch{if(active&&current===generation.current){setAllowed(false);setError('No se pudo verificar el acceso. Intenta nuevamente.')}}finally{if(active&&current===generation.current)setLoading(false)}
  }
  void check()
  const {data}=supabase?.auth.onAuthStateChange((event)=>{if(event==='PASSWORD_RECOVERY'){recovery.current=true;setMode('recovery');setAllowed(false)}if(event==='SIGNED_OUT'){recovery.current=false;setMode('login');setAllowed(false);setAccount(false)}setTimeout(()=>{if(active)void check()},0)})??{data:null}
  return()=>{active=false;generation.current++;data?.subscription.unsubscribe()}
 },[])
 if(allowed&&mode!=='recovery')return <>{children}<div className="management-account"><ThemeToggle/><button aria-label="Mi cuenta" onClick={()=>setAccount(true)}><ShieldCheck size={15}/><span className="management-account-label">Mi cuenta</span></button><button aria-label="Salir" onClick={()=>void supabase?.auth.signOut()}><LogOut size={15}/><span className="management-account-label">Salir</span></button></div>{account&&<AccountSecurity onClose={()=>setAccount(false)}/>}</>
 return <main className="auth-screen"><div className="auth-theme-switch"><ThemeToggle/></div><section className="auth-card"><a className="auth-logo" href="/">TOR<BrandEmblem/><span>KK</span>U</a><div className="auth-icon"><LockKeyhole size={25}/></div><h1>{mode==='recovery'?'Nueva contraseña':mode==='forgot'?'Recuperar acceso':'Administración'}</h1>
 {error&&<p className="parts-error" role="alert">{error}</p>}{message&&<p className="parts-message" role="status">{message}</p>}
 {loading?<p role="status">Verificando acceso…</p>:mode==='recovery'?<form onSubmit={async e=>{e.preventDefault();if(!supabase||busy)return;const f=new FormData(e.currentTarget),password=String(f.get('password'));if(password.length<12||password!==f.get('confirm')){setError('Usa al menos 12 caracteres y repite la misma contraseña.');return}setBusy(true);setError('');const result=await supabase.auth.updateUser({password});if(result.error)setError('No se pudo cambiar la contraseña. Solicita un enlace nuevo.');else{recovery.current=false;setMessage('Contraseña actualizada. Ingresa nuevamente.');await supabase.auth.signOut()}setBusy(false)}}><label>Nueva contraseña<input name="password" type="password" autoComplete="new-password" minLength={12} maxLength={128} required/></label><label>Repite la contraseña<input name="confirm" type="password" autoComplete="new-password" minLength={12} maxLength={128} required/></label><button className="button primary" disabled={busy}>{busy?'Guardando…':'Guardar contraseña'}</button></form>:signedIn?<><button className="button secondary" onClick={()=>window.location.reload()}>Reintentar</button><button className="button secondary" onClick={()=>void supabase?.auth.signOut()}>Usar otra cuenta</button></>:<form onSubmit={async e=>{e.preventDefault();if(!supabase||busy)return;const values=new FormData(e.currentTarget),email=String(values.get('email')).trim();setBusy(true);setError('');setMessage('');try{if(mode==='forgot'){const result=await supabase.auth.resetPasswordForEmail(email,{redirectTo:window.location.origin+'/gestion'});if(result.error)throw result.error;setMessage('Si el correo tiene una cuenta, recibirás un enlace para recuperar el acceso.')}else{const result=await supabase.auth.signInWithPassword({email,password:String(values.get('password'))});if(result.error)throw result.error}}catch{setError(mode==='forgot'?'No se pudo solicitar el enlace. Intenta más tarde.':'No se pudo ingresar. Revisa el correo y la contraseña.')}finally{setBusy(false)}}}><label>Correo<input name="email" type="email" autoComplete="username" maxLength={254} required/></label>{mode==='login'&&<label>Contraseña<input name="password" type="password" autoComplete="current-password" required/></label>}<button className="button primary" disabled={busy||!supabase}>{busy?'Procesando…':mode==='forgot'?'Enviar enlace':'Ingresar'}</button><button type="button" className="text-button" disabled={busy} onClick={()=>{setMode(mode==='forgot'?'login':'forgot');setError('');setMessage('')}}>{mode==='forgot'?'Volver al ingreso':'Olvidé mi contraseña'}</button></form>}
 </section></main>
}
