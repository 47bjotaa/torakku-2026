import {lazy,Suspense} from 'react'
import './App.css'
import ManagementGate from './ManagementGate'
import {localClientPreview} from './clientWorkspace'
const App=lazy(()=>import('./App'))
const ClientPreview=lazy(()=>import('./ClientWorkspacePreview'))
export default function ManagementEntry(){return <ManagementGate><Suspense fallback={<div className="app-loading" role="status">Cargando administración…</div>}>{localClientPreview()?<ClientPreview/>:<App/>}</Suspense></ManagementGate>}
