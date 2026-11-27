
        document.getElementById('download-btn').addEventListener('click', function() {
            const downloadButton=this;
            void runTemplateDownload(downloadButton,async()=>{
            const element = document.getElementById('peritaje-tecnico');
            const clienteInput = document.getElementById('inputCliente');
            let nombreCliente = (clienteInput && clienteInput.value.trim() !== "") ? clienteInput.value.trim().replace(/\s+/g, '_') : "Cliente";
            
            // --- INICIO DEL FIX PARA LOS SALTOS DE LÍNEA EN EL TEXTAREA ---
            const textarea = document.querySelector('.obs-box textarea');
            const divTemporal = document.createElement('div');
            
            // Replicamos los estilos del textarea para que el PDF se vea igual
            divTemporal.style.whiteSpace = 'pre-wrap';
            divTemporal.style.wordWrap = 'break-word';
            divTemporal.style.width = '100%';
            divTemporal.style.minHeight = '940px';
            divTemporal.style.height = 'auto';
            divTemporal.style.maxHeight = 'none';
            divTemporal.style.fontSize = '12pt';
            divTemporal.style.fontFamily = "'Comic Sans MS', cursive, sans-serif";
            divTemporal.style.color = '#000';
            divTemporal.style.lineHeight = '1.4';
            divTemporal.style.boxSizing = 'border-box';
            divTemporal.style.overflow = 'visible';
            
            // Asignamos el valor actual o el placeholder si está vacío
            if (textarea.value) {
                divTemporal.innerText = textarea.value;
            } else {
                divTemporal.innerText = textarea.placeholder;
                divTemporal.style.color = '#757575';
            }

            // Cambiamos el textarea por nuestro div temporal justo antes de tomar la captura
            const obsBox=textarea.parentNode,obsPage=obsBox.closest('.page-container'),boxStyle=obsBox.style.cssText,pageStyle=obsPage.style.cssText;
            obsBox.style.height='auto';obsBox.style.minHeight='940px';obsBox.style.maxHeight='none';obsBox.style.overflow='visible';
            obsPage.style.height='auto';obsPage.style.minHeight='1115px';obsPage.style.maxHeight='none';obsPage.style.overflow='visible';
            textarea.parentNode.replaceChild(divTemporal, textarea);
            // --- FIN DEL FIX ---

            const options = {
                margin: 0,
                filename: 'Peritaje_' + nombreCliente + '.pdf',
                image: { type: 'jpeg', quality: 1 },
                html2canvas: { 
                    scale: 3, // Máxima nitidez
                    letterRendering: true,
                    useCORS: true 
                },
                jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
            };
            
            // Guardamos el PDF y usamos una Promesa (.then) para restaurar el textarea original
            try { await finishTemplatePDF(html2pdf().from(element).set(options),options.filename); } finally {
                divTemporal.parentNode.replaceChild(textarea, divTemporal);
                obsBox.style.cssText=boxStyle;obsPage.style.cssText=pageStyle;
            }
            });
        });
    