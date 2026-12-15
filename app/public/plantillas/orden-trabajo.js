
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

        // ==============================================================
        // MOTOR DE CÁLCULO DINÁMICO DE ESPACIO (Para evitar saltos feos)
        // ==============================================================
        async function generateOrderPDF(asBlob) {
            const element = document.getElementById('orden-de-trabajo');
            const btnAdd = document.getElementById('btn-add-row');
            const deletes = document.querySelectorAll('.btn-delete');
            const otNum = document.getElementById('ot-number').value;

            // 1. Congelar inputs y ocultar UI
            btnAdd.style.display = 'none';
            deletes.forEach(btn => btn.style.display = 'none'); 
            element.querySelectorAll('input').forEach(i => i.setAttribute('value', i.value));
            
            // 2. Ocultar los bloques originales para insertar fragmentos medidos
            const tituloTrabajos = document.getElementById('titulo-trabajos');
            const tablaTrabajos = document.getElementById('tabla-trabajos');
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
            }
        }
        document.getElementById('download-btn').addEventListener('click',function(){
            void runTemplateDownload(this,()=>{calcularTotal();return generateOrderPDF(false);});
        });
const inputActions=[function(event){this.value = this.value.replace(/[^0-9+]/g, '')},function(event){let v = this.value.replace(/[^0-9kK]/g, ''); if(v.length > 9) v = v.substring(0,9); if(v.length > 1) { let dv = v.slice(-1).toUpperCase(); let body = v.slice(0, -1); this.value = body.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + '-' + dv; } else { this.value = v.toUpperCase(); }},function(event){let v = this.value.replace(/\D/g,''); if(v.length > 8) v = v.slice(0,8); if(v.length > 4) { this.value = v.slice(0,2) + '/' + v.slice(2,4) + '/' + v.slice(4); } else if(v.length > 2) { this.value = v.slice(0,2) + '/' + v.slice(2); } else { this.value = v; }},function(event){this.value = this.value.replace(/[^0-9]/g, '')},function(event){formatearMoneda(this); calcularTotal();}];
document.addEventListener("input",event=>{const target=event.target.closest("[data-template-input]");if(target)inputActions[Number(target.dataset.templateInput)].call(target,event);});

const clickActions=[function(event){borrarFila(this)},function(event){addRow()}];
document.addEventListener("click",event=>{const target=event.target.closest("[data-template-click]");if(target)clickActions[Number(target.dataset.templateClick)].call(target,event);});
