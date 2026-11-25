import { StrictMode,lazy,Suspense } from 'react'
import {createRoot} from 'react-dom/client'
import './index.css'
import './App.css'
import ManagementGate from './ManagementGate'
const App=lazy(()=>import('./App'))
createRoot(document.getElementById('root')!).render(<StrictMode><ManagementGate><Suspense fallback={<div className="auth-screen">Cargando Torakku…</div>}><App/></Suspense></ManagementGate></StrictMode>)
