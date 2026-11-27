const $=id=>document.getElementById(id);
const MAX=1000000000000;
const dinero=n=>'$'+n.toLocaleString('es-CL');
function agregarItem(datos = {}, guardar = true) {
    if($('items').rows.length>=150)throw new Error('La cotización admite hasta 150 ítems.');
    const fila = document.createElement('tr');
    fila.innerHTML = `<td><input class="input-cell desc" placeholder="Producto/Servicio" aria-label="Descripción"></td>
        <td><input type="number" class="input-cell qty" min="1" max="1000000" step="1" aria-label="Cantidad"></td>
        <td><input type="number" class="input-cell price" min="0" max="${MAX}" step="1" aria-label="Precio unitario"></td>
        <td class="line-total">$0</td>
        <td class="no-pdf-action"><button type="button" style="background:red; color:white; border:none; cursor:pointer; padding:2px 6px;" aria-label="Eliminar ítem">X</button></td>`;
    fila.querySelector('.desc').value = datos.desc ?? '';
    fila.querySelector('.qty').value = datos.qty ?? '1';
    fila.querySelector('.price').value = datos.price ?? '0';
    fila.querySelector('button').addEventListener('click', () => {
        if ($('items').rows.length === 1) { fila.querySelector('.desc').value = ''; fila.querySelector('.qty').value = '1'; fila.querySelector('.price').value = '0'; }
        else fila.remove();
        actualizar();
    });
    $('items').appendChild(fila);
    if (guardar) actualizar();
}
function leerEntero(input, min, max) {
    const n = input.valueAsNumber;
    return Number.isSafeInteger(n) && n >= min && n <= max ? n : null;
}
function recalcular() {
    let neto = 0, valido = true;
    for (const fila of $('items').rows) {
        const q = leerEntero(fila.querySelector('.qty'), 1, 1000000);
        const p = leerEntero(fila.querySelector('.price'), 0, MAX);
        const sub = q === null || p === null ? NaN : q * p;
        if (!Number.isSafeInteger(sub) || sub > MAX || neto + sub > MAX) { valido = false; fila.querySelector('.line-total').textContent = '—'; }
        else { neto += sub; fila.querySelector('.line-total').textContent = dinero(sub); }
    }
    $('descuento').max = neto;
    const dcto = leerEntero($('descuento'), 0, neto);
    const base = neto - (dcto ?? 0);
    const iva = Math.round(base * 19 / 100);
    $('neto').textContent = valido ? dinero(neto) : '—';
    $('iva').textContent = valido && dcto !== null ? dinero(iva) : '—';
    $('total').textContent = valido && dcto !== null ? dinero(base + iva) : '—';
    return valido && dcto !== null;
}
function actualizar(){recalcular();}
function validar() {
    for (const id of ['numero','fecha','empresa']) {
        const campo = $(id);
        if (!campo.value.trim() || !campo.checkValidity()) { campo.focus(); throw new Error('Completa el folio, la fecha y la razón social antes de descargar.'); }
    }
    if (!$('correo_cliente').checkValidity()) { $('correo_cliente').focus(); throw new Error('Ingresa un correo electrónico válido.'); }
    for (const fila of $('items').rows) {
        const desc = fila.querySelector('.desc'), q = fila.querySelector('.qty'), p = fila.querySelector('.price');
        if (!desc.value.trim()) { desc.focus(); throw new Error('Completa la descripción de cada ítem.'); }
        if (leerEntero(q, 1, 1000000) === null || leerEntero(p, 0, MAX) === null) { (leerEntero(q,1,1000000) === null ? q : p).focus(); throw new Error('Las cantidades deben ser enteros positivos y los precios, pesos enteros no negativos.'); }
    }
    if (!recalcular()) { $('descuento').focus(); throw new Error('Revisa los montos: el descuento no puede superar el neto y el neto máximo admitido es $1.000.000.000.000.'); }
    return true;
}
function nombreSeguro(texto) { return texto.trim().replace(/\.pdf$/i,'').replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').replace(/[. ]+$/g,'').slice(0,140) || 'Cotizacion'; }
function prepararPDF() {
    const original = $('cotizacion-completa');
    const copia = original.cloneNode(true);
    copia.classList.add('pdf-printing');
    const valores = [...original.querySelectorAll('input')];
    copia.querySelectorAll('input').forEach((input,i) => {
        const fuente = valores[i], span = document.createElement('span');
        span.className = input.className + ' pdf-value';
        let valor = fuente.value;
        if (fuente.type === 'date') valor = valor.split('-').reverse().join('-');
        if (fuente.classList.contains('price') || fuente.id === 'descuento') valor = Number(valor).toLocaleString('es-CL');
        span.textContent = valor;
        if (fuente.id === 'numero') span.style.fontWeight = 'bold';
        if (fuente.id === 'fecha') span.style.fontWeight = 'bold';
        if (fuente.id === 'correo_cliente') span.style.textTransform = 'none';
        if (fuente.id === 'descuento') { span.style.border = 'none'; span.style.width = 'auto'; }
        span.style.display = 'inline-block';
        span.style.maxWidth = '100%';
        input.replaceWith(span);
    });
    copia.querySelectorAll('.no-pdf-action').forEach(el => el.remove());
    return copia;
}

$('cotizacion-completa').addEventListener('input',actualizar);
$('cotizacion-completa').addEventListener('change',actualizar);
$('fecha').value=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Santiago'}).format(new Date());
$('fecha').readOnly=true;
agregarItem({},false);recalcular();
$('add-item-btn').addEventListener('click',()=>{try{agregarItem()}catch(error){templateStatus(error.message,true)}});
$('download-btn').addEventListener('click',()=>runTemplateDownload($('download-btn'),async()=>{
 validar();
 const filename=nombreSeguro(`Cotizacion_${$('numero').value}_${$('empresa').value}`)+'.pdf';
 const copia=prepararPDF();
 await finishTemplatePDF(html2pdf().set({margin:5,filename,image:{type:'jpeg',quality:0.98},html2canvas:{scale:2,windowWidth:850,useCORS:true},jsPDF:{unit:'mm',format:'a4',orientation:'portrait'},pagebreak:{mode:['css','legacy'],avoid:['tr','.header','.totals-wrapper']}}).from(copia),filename);
}));
