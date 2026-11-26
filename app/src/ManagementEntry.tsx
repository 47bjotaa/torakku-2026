import {lazy,Suspense} from 'react'
import './App.css'
import ManagementGate from './ManagementGate'
const App=lazy(()=>import('./App'))
export default function ManagementEntry(){return <ManagementGate><Suspense fallback={<div className="app-loading" role="status">Cargando administración…</div>}><App/></Suspense></ManagementGate>}
