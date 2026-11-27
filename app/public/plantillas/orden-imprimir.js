
        function formatearMoneda(input) {
            let valor = input.value.replace(/\D/g, ""); 
            if (valor === "") { input.value = ""; return; }
            input.value = "$" + Number(valor).toLocaleString('es-CL');
        }

        function calcularTotal() {
            let neto = 0;
            const prices = document.querySelectorAll("tbody .table-price-input");
            for (let input of prices) {
                neto += Number(input.value.replace(/\D/g, "")) || 0;            
            }
            let iva = Math.round(neto * 0.19);
            let total = neto + iva;
            document.querySelector("#neto-display .total-price-display").value = "$" + neto.toLocaleString('es-CL');
            document.querySelector("#iva-display .total-price-display").value = "$" + iva.toLocaleString('es-CL');
            document.querySelector("#total-display .total-price-display").value = "$" + total.toLocaleString('es-CL');
        }

        document.getElementById('download-btn').addEventListener('click', function() {
            const downloadButton=this;
            void runTemplateDownload(downloadButton,async()=>{
            const otNum = document.getElementById('ot-number').value;
            let defaultName = 'OT_' + otNum + '_Torakku';
            const nombreArchivo=defaultName.replace(/[^a-zA-Z0-9_-]/g,'_');
            calcularTotal();

            const element = document.getElementById('orden-de-trabajo');
            element.classList.add('pdf-export');
            const inputs = element.querySelectorAll('input, textarea');
            
            inputs.forEach(el => {
                const div = document.createElement('div');
                div.className = 'temp-pdf-text';
                div.innerText = el.value || '\u00A0';
                const estilos = window.getComputedStyle(el);
                div.style.cssText = `
                    text-align: ${estilos.textAlign}; font-size: ${estilos.fontSize}; font-family: ${estilos.fontFamily};
                    font-weight: ${estilos.fontWeight}; color: ${estilos.color}; width: ${estilos.width};
                    height: ${estilos.height}; box-sizing: ${estilos.boxSizing}; padding: ${estilos.padding};
                    display: flex; align-items: center; justify-content: ${estilos.textAlign === 'right' ? 'flex-end' : (estilos.textAlign === 'center' ? 'center' : 'flex-start')};
                    font-variant-numeric: tabular-nums;
                `;
                if (el.tagName === 'TEXTAREA') { div.style.whiteSpace = 'pre-wrap'; div.style.alignItems = 'flex-start'; }
                else { div.style.whiteSpace = 'pre'; }
                el.parentNode.insertBefore(div, el);
                el.setAttribute('data-display', el.style.display);
                el.style.display = 'none';
            });

            const options = {
                margin: 0,
                filename: nombreArchivo + '.pdf',
                image: { type: 'jpeg', quality: 1 },
                html2canvas: { scale: 3, letterRendering: true, useCORS: true },
                jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
            };

            try { await finishTemplatePDF(html2pdf().from(element).set(options),options.filename); } finally {
                element.querySelectorAll('.temp-pdf-text').forEach(div => div.remove());
                inputs.forEach(el => { el.style.display = el.getAttribute('data-display') || ''; });
                element.classList.remove('pdf-export');
            }
            });
        });
    
const inputActions=[function(event){formatearMoneda(this); calcularTotal();}];
document.addEventListener("input",event=>{const target=event.target.closest("[data-template-input]");if(target)inputActions[Number(target.dataset.templateInput)].call(target,event);});
