import {StrictMode} from 'react'
import {createRoot} from 'react-dom/client'
import PublicCatalog from './PublicCatalog'
import '../index.css'
import './public.css'
createRoot(document.getElementById('root')!).render(<StrictMode><PublicCatalog/></StrictMode>)
