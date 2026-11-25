import {Check,Package} from 'lucide-react'
import actros from './vehicles/actros.png'
import axor from './vehicles/axor.png'
import atego from './vehicles/atego.png'
import sprinter313 from './vehicles/313.png'
import sprinter515 from './vehicles/515.png'
import sprinter516 from './vehicles/516.png'
import vito from './vehicles/vito.png'
const vehicles=[
 {key:'Todos',name:'Todos los modelos',image:null},
 {key:'Actros',name:'Actros',image:actros},
 {key:'Axor',name:'Axor',image:axor},
 {key:'Atego',name:'Atego',image:atego},
 {key:'313',name:'Sprinter 313',image:sprinter313},
 {key:'515',name:'Sprinter 515',image:sprinter515},
 {key:'516',name:'Sprinter 516',image:sprinter516},
 {key:'Vito',name:'Vito',image:vito},

]
export default function ModelFilters({selected,onSelect}:{selected:string;onSelect:(model:string)=>void}){
 return <section className="vehicle-filter" aria-label="Filtrar repuestos por vehículo"><div className="vehicle-filter-heading"><h3>Elige tu vehículo</h3><p>Toca una imagen para ver sus repuestos.</p></div><div className="vehicle-filter-grid">{vehicles.map(vehicle=><button type="button" key={vehicle.key} className={`vehicle-filter-card ${selected===vehicle.key?'is-selected':''}`} aria-pressed={selected===vehicle.key} onClick={()=>onSelect(vehicle.key)}><span className="vehicle-selection" aria-hidden="true">{selected===vehicle.key&&<Check size={13}/>}</span><span className={`vehicle-filter-picture ${vehicle.key==='Todos'?'vehicle-family':''}`}>{vehicle.image?<img src={vehicle.image} alt="" loading="lazy"/>:vehicle.key==='Todos'?<><img src={axor} alt=""/><img src={actros} alt=""/><img src={vito} alt=""/></>:<Package size={49} strokeWidth={1.2}/>}</span><strong>{vehicle.name}</strong></button>)}</div></section>
}
