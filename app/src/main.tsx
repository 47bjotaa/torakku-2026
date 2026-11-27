import {StrictMode,lazy,Suspense} from 'react'
import {createRoot} from 'react-dom/client'
import './index.css'
import './theme.css'
import {initializeTheme} from './theme'
import {siteSurface} from './siteRoutes'
const PublicSite=lazy(()=>import('./public-site/Entry'))
const Management=lazy(()=>import('./ManagementEntry'))
initializeTheme()
const surface=siteSurface(window.location.pathname)
document.title=surface==='management'?'Torakku · Administración':'Torakku · Repuestos Mercedes-Benz'
createRoot(document.getElementById('root')!).render(<StrictMode><Suspense fallback={<div className="app-loading" role="status">Cargando Torakku…</div>}>{surface==='management'?<Management/>:surface==='public'?<PublicSite/>:<div className="app-loading"><h1>Página no encontrada</h1><a href="/">Volver al catálogo</a></div>}</Suspense></StrictMode>)
