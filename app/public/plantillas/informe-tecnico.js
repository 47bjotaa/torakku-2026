
        // 1. Auto-expandir los textareas mientras se escribe
        document.querySelectorAll('textarea').forEach(textarea => {
            textarea.addEventListener('input', function() {
                this.style.height = 'auto';
                this.style.height = (this.scrollHeight) + 'px';
            });
        });

        // Las evidencias se insertan dentro del informe para que queden impresas
        // en el PDF y formen parte de la versión editable guardada.
        const photoArea=document.querySelector('#reporte-trabajo .photo-section .editable-area');
        const photoInput=document.getElementById('photo-files');
        const photoStatus=document.getElementById('photo-status');
        const photoLimit=8;
        const sayPhotoStatus=message=>{if(photoStatus)photoStatus.textContent=message;};
        function normalizePhotoRows(){
            if(!photoArea)return;
            photoArea.querySelectorAll(':scope > img').forEach(image=>{const row=document.createElement('div');row.className='photo-card';image.replaceWith(row);row.append(image);});
            for(const row of [...photoArea.querySelectorAll(':scope > p, :scope > div:not(.photo-tools):not(.html2pdf__page-break)')]){
                if(!row.classList.contains('photo-card'))row.classList.add('photo-card');
                const images=[...row.querySelectorAll(':scope > img')];let previous=row;
                for(const image of images.slice(1)){const next=document.createElement('div');next.className='photo-card';previous.after(next);next.append(image);previous=next;}
            }
        }
        if(photoArea)new MutationObserver(normalizePhotoRows).observe(photoArea,{childList:true,subtree:true});
        function fileAsDataUrl(file){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(new Error('No se pudo preparar una fotografía.'));reader.readAsDataURL(file);});}
        async function compressPhoto(file){
            if(!file.type.startsWith('image/'))throw new Error(file.name+' no es una imagen.');
            if(file.size>15*1024*1024)throw new Error(file.name+' supera el máximo de 15 MB.');
            const bitmap=await createImageBitmap(file),scale=Math.min(1,1100/Math.max(bitmap.width,bitmap.height));
            const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
            const context=canvas.getContext('2d');if(!context){bitmap.close();throw new Error('No se pudo preparar la fotografía.');}
            context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
            let blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.76));
            if(!blob)throw new Error('No se pudo comprimir '+file.name+'.');
            if(blob.size>380*1024)blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.58));
            if(!blob||blob.size>380*1024)throw new Error(file.name+' sigue siendo muy pesada. Elige otra foto o reduce su tamaño.');
            return await fileAsDataUrl(new File([blob],file.name.replace(/\.[^.]+$/,'')+'.jpg',{type:'image/jpeg'}));
        }
        async function addPhotos(files){
            if(!photoArea)return;
            normalizePhotoRows();
            const incoming=[...files].filter(file=>file.type.startsWith('image/'));
            if(!incoming.length){sayPhotoStatus('Elige una imagen JPG, PNG o WebP.');return;}
            const available=photoLimit-photoArea.querySelectorAll('img').length;
            if(available<=0){sayPhotoStatus('El informe admite hasta '+photoLimit+' fotografías.');return;}
            const selected=incoming.slice(0,available),added=[];sayPhotoStatus('Preparando fotografías…');
            try{
                for(const file of selected){
                    const image=document.createElement('img');image.src=await compressPhoto(file);image.alt='Respaldo fotográfico: '+file.name.slice(0,100);await image.decode();added.push(image);
                }
                for(const image of added){const row=document.createElement('div');row.className='photo-card';row.append(image);photoArea.append(row);}
                const total=photoArea.querySelectorAll('img').length;
                sayPhotoStatus(total+' de '+photoLimit+' fotografías listas para el informe. Puedes pulsar una y borrarla con Suprimir.');
            }catch(error){sayPhotoStatus(error instanceof Error?error.message:'No se pudieron agregar las fotografías.');}
        }
        document.getElementById('add-photos')?.addEventListener('click',()=>photoInput?.click());
        photoInput?.addEventListener('change',()=>{void addPhotos(photoInput.files||[]);photoInput.value='';});
        photoArea?.addEventListener('paste',event=>{
            const images=[...(event.clipboardData?.items||[])].filter(item=>item.type.startsWith('image/')).map(item=>item.getAsFile()).filter(Boolean);
            if(images.length){event.preventDefault();void addPhotos(images);}
        });
        photoArea?.addEventListener('input',()=>{
            photoArea.querySelectorAll(':scope > .photo-card').forEach(row=>{if(!row.textContent.trim()&&!row.querySelector('img'))row.remove();});
            const total=photoArea.querySelectorAll('img').length;
            if(total) sayPhotoStatus(total+' de '+photoLimit+' fotografías en el informe.');
        });

        // 2. Generar el PDF con html2pdf blindado
        document.getElementById('download-btn').addEventListener('click', function() {
            const downloadButton=this;
            void runTemplateDownload(downloadButton,async()=>{
            const element = document.getElementById('reporte-trabajo');
            const btn = downloadButton;
            const previousMinHeight=element.style.minHeight;element.style.minHeight="0";
            const photoTools=[...element.querySelectorAll('.photo-tools')].map(tool=>({tool,display:tool.style.display}));
            photoTools.forEach(({tool})=>tool.style.display='none');
            const printablePhotoRows=[...element.querySelectorAll('.photo-section .editable-area > .photo-card')];
            const photoBreaks=[];
            printablePhotoRows.forEach((row,index)=>{if(index>0&&index%4===0){const marker=document.createElement('div');marker.className='html2pdf__page-break';row.before(marker);photoBreaks.push(marker);}});


            btn.style.display = 'none';

            // Reemplazar inputs por texto imprimible para evitar que html2canvas
            // corte el baseline en celdas de tabla.
            const inputs = element.querySelectorAll('input[type="text"]');
            const reemplazosInputs=[];
            inputs.forEach(input=>{
                const style=getComputedStyle(input),div=document.createElement('div');
                div.textContent=input.value;div.style.width=style.width;div.style.minHeight='5mm';div.style.boxSizing='border-box';
                div.style.display='flex';div.style.alignItems='center';div.style.fontSize=style.fontSize;div.style.fontFamily=style.fontFamily;
                div.style.fontWeight=style.fontWeight;div.style.textAlign=style.textAlign;div.style.justifyContent=style.textAlign==='center'?'center':style.textAlign==='right'?'flex-end':'flex-start';div.style.lineHeight='1.25';
                div.style.whiteSpace='pre-wrap';div.style.overflowWrap='anywhere';div.style.wordBreak='normal';
                input.parentNode.insertBefore(div,input);reemplazosInputs.push({original:input,display:input.style.display,falso:div});input.style.display='none';
            });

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
                div.style.wordBreak = 'normal';
                div.style.overflowWrap = 'anywhere';
                div.style.boxSizing = 'border-box';
                div.style.lineHeight = '1.5';
                div.style.padding = '0';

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
                margin: [8, 0, 8, 0],
                filename: 'Informe_Tecnico_OT' + otVal + '_Torakku.pdf',
                image: { type: 'jpeg', quality: 0.98 },
                html2canvas: {
                    scale: 2,
                    letterRendering: false,
                    useCORS: true,
                    scrollY: 0
                },
                jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
                pagebreak: { mode: ['css'], before: ['.photo-section'], avoid: ['.section-container', 'table', 'tr', '.photo-card'] }
            };

            // Generar y descargar el PDF automáticamente
            try { await finishTemplatePDF(html2pdf().from(element).set(options),options.filename); } finally {
                // Restaurar la página web
                btn.style.display = 'block';
                element.style.minHeight=previousMinHeight;
                photoTools.forEach(({tool,display})=>tool.style.display=display);
                photoBreaks.forEach(marker=>marker.remove());
                reemplazosInputs.forEach(r=>{r.falso.remove();r.original.style.display=r.display;});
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

