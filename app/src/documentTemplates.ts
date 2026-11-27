export const documentTemplates=[
 {key:'orden',file:'Ot.html',title:'Orden de trabajo',text:'Datos del cliente y vehículo, trabajos, valores y observaciones.'},
 {key:'imprimir',file:'OT para Imprimir.html',title:'OT para imprimir',text:'Tu formato alternativo de orden de trabajo, listo para completar.'},
 {key:'informe',file:'informe tecnico.html',title:'Informe técnico',text:'Documenta el trabajo realizado e incorpora fotografías.'},
 {key:'peritaje',file:'peritaje_tecnico.html',title:'Peritaje técnico',text:'Control de niveles, luces, estanqueidad e inspección general.'},
 {key:'cotizacion',file:'cotizacion_torakku.html',title:'Cotización',text:'Repuestos, cantidades, precios, descuento e IVA para tus clientes.'}
] as const
export type TemplateKey=typeof documentTemplates[number]['key']
