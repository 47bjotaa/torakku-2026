import { useEffect, useRef, useState } from 'react'
import { Package, X, MapPin, Check, Search } from 'lucide-react'

type CatalogProduct = { id: number|string; name: string; code: string; model: string; location: string; stock?: number; image?: string; price: number }
const formatPrice = (price: number) => new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', maximumFractionDigits: 0 }).format(price)
const photos: Record<string, string> = {
  '17959': '/repuestos/producto-1.png', '9978': '/repuestos/producto-2.png',
  '7937': '/repuestos/producto-3.png', 'F-900': '/repuestos/producto-4.png',
  '2861': '/repuestos/producto-5.png', 'FC-515': '/repuestos/producto-6.jpg',
}
function ProductPhoto({ product }: { product: CatalogProduct }) {
  const [failed, setFailed] = useState(false)
  const src = product.image || photos[product.code]
  return src && !failed ? <img src={src} alt={product.name} loading="lazy" onError={() => setFailed(true)} /> : <div className="catalog-no-photo"><Package size={58} strokeWidth={1} /><span>Foto pendiente</span></div>
}
export default function Catalog({ products }: { products: CatalogProduct[] }) {
  const [detail, setDetail] = useState<CatalogProduct | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => { if (detail) dialog.current?.showModal(); else dialog.current?.close() }, [detail])
  return <>
    <div className="catalog-heading"><span>{products.length} {products.length === 1 ? 'repuesto' : 'repuestos'}</span><span>Especialistas en Mercedes-Benz</span></div>
    <section className="catalog-grid" aria-label="Catálogo de repuestos">
      {products.map(product => <article className="catalog-card" key={product.id}>
        <button className="catalog-photo" aria-label={`Ver detalle de ${product.name}`} onClick={() => setDetail(product)}>
          <ProductPhoto product={product} />
          <span className="catalog-model">{product.model}</span>
          <span className={`catalog-availability ${product.stock===undefined?'':product.stock ? '' : 'unavailable'}`}>{product.stock===undefined?'Consultar disponibilidad':product.stock ? <><Check size={13} /> Disponible</> : 'Sin stock'}</span>
        </button>
        <div className="catalog-body"><p className="catalog-code">CÓD. {product.code}</p><h2>{product.name}</h2>
          <div className="catalog-price"><strong>{formatPrice(product.price)}</strong><span>CLP · IVA incluido</span></div>
          <button className="button catalog-detail-button" onClick={() => setDetail(product)}>Ver detalle</button>
        </div>
      </article>)}
    </section>
    {!products.length && <div className="panel empty"><Search size={35} /><h2>No encontramos repuestos</h2><p>Prueba con otro nombre, código o filtro.</p></div>}
    <dialog ref={dialog} className="catalog-dialog" onCancel={() => setDetail(null)} onClick={e => { if (e.target === e.currentTarget) setDetail(null) }}>
      {detail && <div className="catalog-detail"><button className="icon-button catalog-close" aria-label="Cerrar detalle" onClick={() => setDetail(null)} autoFocus><X size={22} /></button>
        <div className="catalog-detail-photo"><ProductPhoto product={detail} /></div>
        <div className="catalog-detail-info"><p className="catalog-code">REPUESTOS TORAKKU · CÓD. {detail.code}</p><h2>{detail.name}</h2><span className="catalog-detail-model">{detail.model}</span>
          <div className="catalog-price"><strong>{formatPrice(detail.price)}</strong><span>CLP · IVA incluido</span></div>
          <dl><div><dt>Disponibilidad</dt><dd className={detail.stock===undefined?'':detail.stock ? 'text-green' : 'text-red'}>{detail.stock===undefined?'Consultar disponibilidad':detail.stock ? `${detail.stock} unidades` : 'Sin stock'}</dd></div><div><dt><MapPin size={15} /> Ubicación en bodega</dt><dd>{detail.location}</dd></div></dl>
          <button className="button catalog-detail-button" onClick={() => setDetail(null)}>Volver al catálogo</button>
        </div>
      </div>}
    </dialog>
  </>
}
