
        // 1. Auto-expandir los textareas mientras se escribe
        document.querySelectorAll('textarea').forEach(textarea => {
            textarea.addEventListener('input', function() {
                this.style.height = 'auto'; 
                this.style.height = (this.scrollHeight) + 'px'; 
            });
        });

        // 2. Generar el PDF con html2pdf blindado
        document.getElementById('download-btn').addEventListener('click', function() {
            const downloadButton=this;
            void runTemplateDownload(downloadButton,async()=>{
            const element = document.getElementById('reporte-trabajo');
            const btn = downloadButton;
            const previousMinHeight=element.style.minHeight;element.style.minHeight="0";
            
            btn.style.display = 'none';

            // Fijar los valores de los inputs cortos
            const inputs = element.querySelectorAll('input[type="text"]');
            inputs.forEach(i => i.setAttribute('value', i.value));

            // Reemplazar los textareas por DIVs temporalmente para respetar los "Enter"
            const textareas = element.querySelectorAll('textarea');
            const reemplazos = [];

            textareas.forEach(t => {
                const div = document.createElement('div');
                div.textContent = t.value;
                
                div.style.minHeight = t.style.height || '23mm';
                div.style.width = '100%';
                div.style.fontSize = '10pt';
                div.style.fontFamily = 'inherit';
                div.style.whiteSpace = 'pre-wrap';
                div.style.wordBreak = 'break-all';
                div.style.overflowWrap = 'break-word';
                div.style.boxSizing = 'border-box';
                div.style.lineHeight = '1.5';

                t.parentNode.insertBefore(div, t);
                t.style.display = 'none';
                
                reemplazos.push({ original: t, falso: div });
            });

            // Eliminar temporalmente el placeholder de la zona de fotos
            const editableAreas = element.querySelectorAll('.editable-area');
            editableAreas.forEach(area => {
                if(area.innerText.trim() === "" && area.innerHTML.indexOf('<img') === -1) {
                    area.setAttribute('data-ph', area.getAttribute('placeholder'));
                    area.removeAttribute('placeholder');
                }
            });

            const otVal = document.getElementById('ot-number').value || "00";

            // CONFIGURACIÓN CLAVE AQUÍ:
            // Le ordenamos a la librería que NUNCA parta por la mitad a '.section-container', 'table' ni 'tr' (filas).
            // Si no caben completos, los empujará intactos a la siguiente página.
            const options = {
                margin: 0,
                filename: 'Informe_Tecnico_OT' + otVal + '_Torakku.pdf',
                image: { type: 'jpeg', quality: 0.98 },
                html2canvas: { 
                    scale: 2, 
                    letterRendering: true,
                    useCORS: true,
                    scrollY: 0 
                },
                jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
                pagebreak: { mode: ['css', 'legacy'], avoid: ['.section-container', 'table', 'tr'] } 
            };

            // Generar y descargar el PDF automáticamente
            try { await finishTemplatePDF(html2pdf().from(element).set(options),options.filename); } finally {
                // Restaurar la página web
                btn.style.display = 'block';
                element.style.minHeight=previousMinHeight;
                reemplazos.forEach(r => {
                    r.falso.remove(); 
                    r.original.style.display = 'block'; 
                });

                // Restaurar los placeholders
                editableAreas.forEach(area => {
                    if(area.hasAttribute('data-ph')) {
                        area.setAttribute('placeholder', area.getAttribute('data-ph'));
                        area.removeAttribute('data-ph');
                    }
                });
            }
            });
        });
    