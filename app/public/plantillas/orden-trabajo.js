
        function formatearMoneda(input) {
            let valor = input.value.replace(/\D/g, ""); 
            input.value = valor ? "$" + Number(valor).toLocaleString('es-CL') : "";
        }

        function addRow() {
            const tbody = document.querySelector("#tabla-trabajos tbody");
            const newRow = tbody.insertRow();
            newRow.innerHTML = `
                <td style="position: relative;"><input type="text"><button class="btn-delete" data-template-click="0" tabindex="-1">X</button></td>
                <td style="text-align: right;"><input type="text" class="table-price-input" data-template-input="4"></td>
            `;
        }

        function borrarFila(boton) { 
            boton.closest("tr").remove(); 
            calcularTotal(); 
        }

        function calcularTotal() {
            let neto = 0;
            document.querySelectorAll("#tabla-trabajos tbody .table-price-input").forEach(i => {
                neto += Number(i.value.replace(/\D/g, "")) || 0;
            });
            
            let descuentoInput = document.getElementById("descuento-input");
            let descuento = Number(descuentoInput.value.replace(/\D/g, "")) || 0;
            
            let subtotal = neto - descuento;
            if (subtotal < 0) subtotal = 0;
            
            let iva = Math.round(subtotal * 0.19);
            
            document.getElementById("neto-display").innerText = "$" + neto.toLocaleString('es-CL');
            const netoDescuento = document.getElementById("neto-descuento-display");
            if (netoDescuento) netoDescuento.innerText = "$" + subtotal.toLocaleString('es-CL');
            document.getElementById("iva-display").innerText = "$" + iva.toLocaleString('es-CL');
            document.getElementById("total-display").innerText = "$" + (subtotal + iva).toLocaleString('es-CL');
        }

        // Respaldo fotográfico: las imágenes comprimidas quedan dentro de la plantilla,
        // por lo que también viajan con el guardado y la edición del documento.
        const otPhotoArea = document.getElementById('ot-photo-area');
        const otPhotoInput = document.getElementById('ot-photo-files');
        const otPhotoStatus = document.getElementById('ot-photo-status');
        const OT_PHOTO_LIMIT = 8;
        const setOtPhotoStatus = message => { if (otPhotoStatus) otPhotoStatus.textContent = message; };
        function normalizeOtPhotoRows() {
            if (!otPhotoArea) return;
            otPhotoArea.querySelectorAll(':scope > img').forEach(image => {
                const card = document.createElement('div'); card.className = 'photo-card';
                image.replaceWith(card); card.append(image);
            });
            [...otPhotoArea.querySelectorAll(':scope > p, :scope > div:not(.photo-card)')].forEach(card => {
                card.classList.add('photo-card');
                const images = [...card.querySelectorAll(':scope > img')];
                let previous = card;
                for (const image of images.slice(1)) {
                    const next = document.createElement('div'); next.className = 'photo-card';
                    previous.after(next); next.append(image); previous = next;
                }
            });
        }
        if (otPhotoArea) new MutationObserver(normalizeOtPhotoRows).observe(otPhotoArea, { childList: true, subtree: true });
        function otFileAsDataUrl(file) {
            return new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(reader.result);
                reader.onerror = () => reject(new Error('No se pudo preparar una fotografía.'));
                reader.readAsDataURL(file);
            });
        }
        async function compressOtPhoto(file) {
            if (!file.type.startsWith('image/')) throw new Error(file.name + ' no es una imagen.');
            if (file.size > 15 * 1024 * 1024) throw new Error(file.name + ' supera el máximo de 15 MB.');
            const bitmap = await createImageBitmap(file);
            const scale = Math.min(1, 1100 / Math.max(bitmap.width, bitmap.height));
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(bitmap.width * scale));
            canvas.height = Math.max(1, Math.round(bitmap.height * scale));
            const context = canvas.getContext('2d');
            if (!context) { bitmap.close(); throw new Error('No se pudo preparar la fotografía.'); }
            context.fillStyle = '#fff'; context.fillRect(0, 0, canvas.width, canvas.height);
            context.drawImage(bitmap, 0, 0, canvas.width, canvas.height); bitmap.close();
            let blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', .76));
            if (blob && blob.size > 380 * 1024) blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', .58));
            if (!blob || blob.size > 380 * 1024) throw new Error(file.name + ' sigue siendo muy pesada. Reduce su tamaño e inténtalo de nuevo.');
            return await otFileAsDataUrl(new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' }));
        }
        async function addOtPhotos(files) {
            if (!otPhotoArea) return;
            normalizeOtPhotoRows();
            const incoming = [...files].filter(file => file.type.startsWith('image/'));
            if (!incoming.length) { setOtPhotoStatus('Elige una imagen JPG, PNG o WebP.'); return; }
            const available = OT_PHOTO_LIMIT - otPhotoArea.querySelectorAll('img').length;
            if (available <= 0) { setOtPhotoStatus('La orden admite hasta ' + OT_PHOTO_LIMIT + ' fotografías.'); return; }
            const selected = incoming.slice(0, available), added = [];
            setOtPhotoStatus('Preparando fotografías…');
            try {
                for (const file of selected) {
                    const image = document.createElement('img');
                    image.src = await compressOtPhoto(file);
                    image.alt = 'Respaldo fotográfico: ' + file.name.slice(0, 100);
                    await image.decode(); added.push(image);
                }
                for (const image of added) {
                    const card = document.createElement('div'); card.className = 'photo-card';
                    card.append(image); otPhotoArea.append(card);
                }
                setOtPhotoStatus(otPhotoArea.querySelectorAll('img').length + ' de ' + OT_PHOTO_LIMIT + ' fotografías listas. Pulsa una y usa Suprimir para quitarla.');
            } catch (error) {
                setOtPhotoStatus(error instanceof Error ? error.message : 'No se pudieron agregar las fotografías.');
            }
        }
        document.getElementById('add-ot-photos')?.addEventListener('click', () => otPhotoInput?.click());
        otPhotoInput?.addEventListener('change', () => { void addOtPhotos(otPhotoInput.files || []); otPhotoInput.value = ''; });
        otPhotoArea?.addEventListener('paste', event => {
            const images = [...(event.clipboardData?.items || [])].filter(item => item.type.startsWith('image/')).map(item => item.getAsFile()).filter(Boolean);
            if (images.length) { event.preventDefault(); void addOtPhotos(images); }
        });
        otPhotoArea?.addEventListener('input', () => {
            otPhotoArea.querySelectorAll(':scope > .photo-card').forEach(card => { if (!card.textContent.trim() && !card.querySelector('img')) card.remove(); });
            const total = otPhotoArea.querySelectorAll('img').length;
            if (total) setOtPhotoStatus(total + ' de ' + OT_PHOTO_LIMIT + ' fotografías en la orden.');
        });

        // ==============================================================
        // MOTOR DE CÁLCULO DINÁMICO DE ESPACIO (Para evitar saltos feos)
        // ==============================================================
        async function generateOrderPDF(asBlob) {
            const element = document.getElementById('orden-de-trabajo');
            const btnAdd = document.getElementById('btn-add-row');
            const deletes = document.querySelectorAll('.btn-delete');
            const tablaTrabajos = document.getElementById('tabla-trabajos');
            const otNum = document.getElementById('ot-number').value;
            normalizeOtPhotoRows();
            const photoImages = [...(otPhotoArea?.querySelectorAll('img') || [])];
            // Asegurar que las evidencias estén listas antes de ocultar cualquier
            // parte del formulario; si una imagen falla, la ficha queda intacta.
            for (const image of photoImages) {
                if (!image.complete || !image.naturalWidth) await image.decode();
            }

            // 1. Congelar inputs y ocultar UI
            btnAdd.style.display = 'none';
            deletes.forEach(btn => btn.style.display = 'none'); 
            element.querySelectorAll('input').forEach(i => i.setAttribute('value', i.value));

            // Los campos de la ficha usan controles de formulario al editar; para el
            // PDF se dibujan como texto centrado verticalmente. Así no se recortan
            // fechas ni valores y los placeholders vacíos no aparecen impresos.
            const printableInputs = [];
            element.querySelectorAll('input[type="text"]').forEach(input => {
                if (tablaTrabajos.contains(input)) return;
                const style = getComputedStyle(input), printable = document.createElement('div');
                printable.textContent = input.value;
                printable.style.width = style.width;
                printable.style.minHeight = '6mm';
                printable.style.boxSizing = 'border-box';
                printable.style.display = 'flex';
                printable.style.alignItems = 'center';
                printable.style.padding = style.padding;
                printable.style.font = style.font;
                printable.style.color = style.color;
                printable.style.textAlign = style.textAlign;
                printable.style.whiteSpace = 'pre-wrap';
                printable.style.overflowWrap = 'anywhere';
                input.parentNode.insertBefore(printable, input);
                printableInputs.push({ input, printable, display: input.style.display });
                input.style.display = 'none';
            });
            element.classList.add('pdf-exporting');
            
            // 2. Ocultar los bloques originales para insertar fragmentos medidos
            const tituloTrabajos = document.getElementById('titulo-trabajos');
            const bloqueObs = document.getElementById('bloque-obs');
            const obsTextarea = document.getElementById('obs-textarea');

            tituloTrabajos.style.display = 'none';
            tablaTrabajos.style.display = 'none';
            bloqueObs.style.display = 'none';

            const wrapper = document.createElement('div');
            wrapper.id = 'temp-pdf-wrapper';
            tablaTrabajos.parentNode.insertBefore(wrapper, tituloTrabajos);

            // 3. Herramienta para medir milímetros a píxeles sin desarmar el diseño
            const measureDiv = document.createElement('div');
            measureDiv.style.width = '100%'; 
            measureDiv.style.position = 'absolute';
            measureDiv.style.visibility = 'hidden';
            measureDiv.style.zIndex = '-1';
            element.appendChild(measureDiv);

            function getElementHeight(el) {
                measureDiv.innerHTML = '';
                measureDiv.appendChild(el);
                let h = measureDiv.getBoundingClientRect().height;
                measureDiv.innerHTML = '';
                return h;
            }

            const PAGE_HEIGHT_LIMIT = 980; // Limite seguro de la hoja A4 antes del margen inferior

            // Calcular el espacio que ya ocupó el encabezado, cliente y motivo
            const containerRect = element.getBoundingClientRect();
            const wrapperRect = wrapper.getBoundingClientRect();
            let currentHeight = wrapperRect.top - containerRect.top;

            const tempElements = [];
            const agregarAlDOM = (el) => {
                wrapper.appendChild(el);
                tempElements.push(el);
            };

            // ------------------------------------------------------------------
            // FASE A: DIBUJO DINÁMICO DE LA TABLA
            // ------------------------------------------------------------------
            const tbodyTrs = Array.from(tablaTrabajos.querySelectorAll('tbody tr'));
            
            if (tbodyTrs.length === 0) {
                let t = tituloTrabajos.cloneNode(true);
                t.style.display = 'block';
                agregarAlDOM(t);
                let tbl = tablaTrabajos.cloneNode(true);
                tbl.style.display = 'table';
                agregarAlDOM(tbl);
                currentHeight += getElementHeight(t) + getElementHeight(tbl);
            } else {
                let currentTable = null;
                let currentTbody = null;
                
                function startNewTable() {
                    let titulo = document.createElement('div');
                    titulo.className = 'section-title';
                    titulo.innerText = 'DETALLE DE TRABAJOS:';
                    agregarAlDOM(titulo);
                    
                    currentTable = document.createElement('table');
                    currentTable.className = 'trabajo-table';
                    currentTable.appendChild(tablaTrabajos.querySelector('thead').cloneNode(true));
                    
                    currentTbody = document.createElement('tbody');
                    currentTable.appendChild(currentTbody);
                    agregarAlDOM(currentTable);
                    
                    currentHeight += getElementHeight(titulo.cloneNode(true)) + getElementHeight(currentTable.cloneNode(true));
                }

                startNewTable();

                for (let i = 0; i < tbodyTrs.length; i++) {
                    let tr = tbodyTrs[i].cloneNode(true);
                    tr.querySelectorAll('input').forEach(inp => {
                        let span = document.createElement('span');
                        span.innerText = inp.value;
                        span.style.display = 'block';
                        span.style.textAlign = inp.style.textAlign || 'left';
                        inp.parentNode.replaceChild(span, inp);
                    });
                    tr.querySelectorAll('.btn-delete').forEach(btn => btn.remove());
                    
                    let trHeight = getElementHeight(tr.cloneNode(true));
                    let isLastRow = (i === tbodyTrs.length - 1);
                    let tfootHeight = 0;
                    
                    if (isLastRow) {
                        let tempTfoot = tablaTrabajos.querySelector('tfoot').cloneNode(true);
                        tfootHeight = getElementHeight(tempTfoot);
                    }

                    // Si esta fila (y sus totales) sobrepasan la hoja, forzamos un corte
                    if (currentHeight + trHeight + tfootHeight > PAGE_HEIGHT_LIMIT) {
                        // No dejar un encabezado vacío si la primera fila pasa a otra hoja.
                        if (currentTbody.children.length === 0) {
                            currentTable.previousElementSibling.remove();
                            currentTable.remove();
                        }
                        let pb = document.createElement('div');
                        pb.className = 'html2pdf__page-break';
                        agregarAlDOM(pb);
                        
                        currentHeight = 0;
                        startNewTable();
                    }
                    
                    currentTbody.appendChild(tr);
                    currentHeight += trHeight;
                    
                    if (isLastRow) {
                        let clonTfoot = tablaTrabajos.querySelector('tfoot').cloneNode(true);
                        clonTfoot.querySelectorAll('input').forEach(inp => {
                            let span = document.createElement('span');
                            span.innerText = inp.value;
                            span.style.display = 'block';
                            span.style.textAlign = 'right';
                            span.style.fontWeight = 'bold';
                            span.style.color = inp.style.color || 'black';
                            inp.parentNode.replaceChild(span, inp);
                        });
                        currentTable.appendChild(clonTfoot);
                        currentHeight += tfootHeight;
                    }
                }
            }

            // ------------------------------------------------------------------
            // FASE B: DIBUJO DINÁMICO DE OBSERVACIONES (Para rellenar y cortar)
            // ------------------------------------------------------------------
            const textoObs = obsTextarea.value;
            const lineasObs = textoObs.split('\n');
            
            function createObsBox(textLines) {
                let obsWrapper = document.createElement('div');
                obsWrapper.className = 'avoid-break-container';
                
                let tituloObs = document.createElement('div');
                tituloObs.className = 'section-title';
                tituloObs.innerText = 'OBSERVACIONES ADICIONALES:'; // Siempre igual, sin "Continuación"
                obsWrapper.appendChild(tituloObs);

                let caja = document.createElement('div');
                caja.className = 'area-box';
                caja.style.whiteSpace = 'pre-wrap';
                caja.style.wordWrap = 'break-word';
                caja.style.fontSize = '11pt';
                caja.style.minHeight = '60px';
                caja.innerText = textLines.join('\n');
                obsWrapper.appendChild(caja);
                
                return obsWrapper;
            }

            if (lineasObs.length === 0 || textoObs.trim() === "") {
                let emptyBox = createObsBox([""]);
                let h = getElementHeight(emptyBox.cloneNode(true));
                if (currentHeight + h > PAGE_HEIGHT_LIMIT) {
                    let pb = document.createElement('div');
                    pb.className = 'html2pdf__page-break';
                    agregarAlDOM(pb);
                    currentHeight = 0;
                }
                agregarAlDOM(emptyBox);
            } else {
                let linesAccumulator = [];
                for (let i = 0; i < lineasObs.length; i++) {
                    linesAccumulator.push(lineasObs[i]);
                    let testBox = createObsBox(linesAccumulator);
                    let h = getElementHeight(testBox);
                    
                    // Si el texto medido supera el límite de la página...
                    if (currentHeight + h > PAGE_HEIGHT_LIMIT) {
                        if (currentHeight === 0) {
                            if (linesAccumulator.length === 1) {
                                let finalizedBox = createObsBox(linesAccumulator);
                                agregarAlDOM(finalizedBox);
                                let pb = document.createElement('div');
                                pb.className = 'html2pdf__page-break';
                                agregarAlDOM(pb);
                                currentHeight = 0;
                                linesAccumulator = [];
                            } else {
                                linesAccumulator.pop();
                                let finalizedBox = createObsBox(linesAccumulator);
                                agregarAlDOM(finalizedBox);
                                let pb = document.createElement('div');
                                pb.className = 'html2pdf__page-break';
                                agregarAlDOM(pb);
                                currentHeight = 0;
                                linesAccumulator = [lineasObs[i]];
                            }
                        } else {
                            if (linesAccumulator.length === 1) {
                                let pb = document.createElement('div');
                                pb.className = 'html2pdf__page-break';
                                agregarAlDOM(pb);
                                currentHeight = 0;
                                i--; 
                                linesAccumulator = [];
                            } else {
                                linesAccumulator.pop(); 
                                let finalizedBox = createObsBox(linesAccumulator);
                                agregarAlDOM(finalizedBox);
                                
                                let pb = document.createElement('div');
                                pb.className = 'html2pdf__page-break';
                                agregarAlDOM(pb);
                                currentHeight = 0;
                                
                                linesAccumulator = [lineasObs[i]];
                            }
                        }
                    }
                }
                if (linesAccumulator.length > 0) {
                    let finalizedBox = createObsBox(linesAccumulator);
                    agregarAlDOM(finalizedBox);
                }
            }

            // Cada evidencia ocupa un recuadro completo. Se fuerza el inicio en hoja
            // nueva y se cambia de página cada cuatro fotos para respetar márgenes.
            if (photoImages.length) {
                const photoSection = document.getElementById('ot-photo-section').cloneNode(true);
                photoSection.querySelector('.photo-tools')?.remove();
                photoSection.querySelectorAll('.photo-card').forEach((card, index) => {
                    if (index > 0 && index % 4 === 0) {
                        const pageBreak = document.createElement('div');
                        pageBreak.className = 'html2pdf__page-break';
                        card.before(pageBreak);
                    }
                });
                const photoPageBreak = document.createElement('div');
                photoPageBreak.className = 'html2pdf__page-break';
                agregarAlDOM(photoPageBreak);
                agregarAlDOM(photoSection);
            }

            // ------------------------------------------------------------------
            // FASE C: GENERAR PDF LIMPIO
            // ------------------------------------------------------------------
            measureDiv.remove();

            const options = {
                margin: [15, 0, 15, 0], 
                filename: 'OT_' + otNum + '.pdf',
                pagebreak: { mode: 'legacy' }, // Obliga a respetar nuestros saltos de página matemáticos
                image: { type: 'jpeg', quality: 0.98 },
                html2canvas: { scale: 2, letterRendering: true, useCORS: true },
                jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
            };

            try {
                const worker = html2pdf().from(element).set(options);
                if (asBlob) return await worker.outputPdf('blob');
                await finishTemplatePDF(worker,options.filename);
            } finally {
                // Restauración de la vista web
                wrapper.remove();
                tituloTrabajos.style.display = 'block';
                tablaTrabajos.style.display = 'table';
                bloqueObs.style.display = 'block';
                btnAdd.style.display = 'block';
                deletes.forEach(btn => btn.style.display = ''); 
                printableInputs.forEach(({ input, printable, display }) => { printable.remove(); input.style.display = display; });
                element.classList.remove('pdf-exporting');
            }
        }
        document.getElementById('download-btn').addEventListener('click',function(){
            void runTemplateDownload(this,()=>{calcularTotal();return generateOrderPDF(false);});
        });
const inputActions=[function(event){this.value = this.value.replace(/[^0-9+]/g, '')},function(event){let v = this.value.replace(/[^0-9kK]/g, ''); if(v.length > 9) v = v.substring(0,9); if(v.length > 1) { let dv = v.slice(-1).toUpperCase(); let body = v.slice(0, -1); this.value = body.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + '-' + dv; } else { this.value = v.toUpperCase(); }},function(event){let v = this.value.replace(/\D/g,''); if(v.length > 8) v = v.slice(0,8); if(v.length > 4) { this.value = v.slice(0,2) + '/' + v.slice(2,4) + '/' + v.slice(4); } else if(v.length > 2) { this.value = v.slice(0,2) + '/' + v.slice(2); } else { this.value = v; }},function(event){this.value = this.value.replace(/[^0-9]/g, '')},function(event){formatearMoneda(this); calcularTotal();}];
document.addEventListener("input",event=>{const target=event.target.closest("[data-template-input]");if(target)inputActions[Number(target.dataset.templateInput)].call(target,event);});

const clickActions=[function(event){borrarFila(this)},function(event){addRow()}];
document.addEventListener("click",event=>{const target=event.target.closest("[data-template-click]");if(target)clickActions[Number(target.dataset.templateClick)].call(target,event);});
