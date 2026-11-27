import {readFile,writeFile,readdir} from 'node:fs/promises'
import {createHash} from 'node:crypto'
const root=new URL('../public/plantillas/',import.meta.url)
for(const filename of (await readdir(root)).filter(name=>name.endsWith('.html'))){
 let html=await readFile(new URL(filename,root),'utf8')
 for(const match of html.matchAll(/src="\/plantillas\/([^"?]+\.js)\?v=[a-f0-9]+"/g)){
  const script=(await readFile(new URL(match[1],root),'utf8')).replace(/\r\n/g,'\n'),version=createHash('sha256').update(script).digest('hex').slice(0,12)
  html=html.replace(match[0],`src="/plantillas/${match[1]}?v=${version}"`)
 }
 await writeFile(new URL(filename,root),html)
}
