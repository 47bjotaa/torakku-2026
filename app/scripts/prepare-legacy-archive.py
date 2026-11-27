"""Prepara un plan privado de importación; no escribe en Supabase ni cambia originales."""
import json,re,unicodedata,collections,datetime,hashlib
from pathlib import Path
import pymupdf
APP=Path(__file__).resolve().parents[1]
ROOT=APP.parent/'ArchivosTorakkus'
WORK=APP/'reference/legacy-import'
def normalized(value):
 return re.sub(r'\s+',' ',''.join(c for c in unicodedata.normalize('NFD',value.upper()) if not unicodedata.combining(c))).strip()
def compact(value):return re.sub('[^A-Z0-9]','',normalized(value))
ALIASES={'name':['NOMBRE CLIENTE','NOMBRE O EMPRESA'],'business':['RAZON SOCIAL'],'date':['FECHA'],'phone':['TELEFONO','FONO'],'rut':['RUT'],'entry':['FECHA INGRESO','FECHA DE INGRESO'],'exit':['FECHA SALIDA','FECHA DE SALIDA'],'plate':['PATENTE'],'email':['E MAIL','EMAIL'],'model':['MODELO'],'brand':['MARCA'],'chassis':['CHASSIS','CHASIS'],'km':['KILOMETRAJE'],'number':['N INTERNO','NO INTERNO']}
def header_fields(record):
 if record.get('ocr_image'):
  ocr=json.loads(Path(record['ocr_image']).with_suffix('.ocr.json').read_text(encoding='utf-8-sig'))
  words=[w for line in ocr['lines'] for w in line['words']]
 else:
  with pymupdf.open(ROOT/record['sources'][0]) as doc:
   words=[{'text':t[4],'x':t[0]*2,'y':t[1]*2,'width':(t[2]-t[0])*2,'height':(t[3]-t[1])*2} for t in doc[0].get_text('words') if t[1]<doc[0].rect.height*.62]
 lines=[]
 for word in sorted(words,key=lambda w:w['y']+w['height']/2):
  center=word['y']+word['height']/2
  if lines and abs(center-lines[-1]['y'])<7:lines[-1]['words'].append(word)
  else:lines.append({'y':center,'words':[word]})
 anchors=[]
 for line in lines:
  line['words'].sort(key=lambda w:w['x'])
  sequence=line['words']
  for i,w in enumerate(sequence):
   for length in [3,2,1]:
    chunk=sequence[i:i+length]
    if len(chunk)!=length:continue
    text=normalized(' '.join(t['text'] for t in chunk)).replace(':','').replace('-',' ')
    field=next((key for key,terms in ALIASES.items() if text in terms),None)
    if field:
     anchors.append({'field':field,'x':w['x'],'right':chunk[-1]['x']+chunk[-1]['width'],'y':line['y'],'line':line});break
 quote_y=min([line['y'] for line in lines if any(normalized(w['text'])=='COTIZACION' for w in line['words'])]+[100000])
 client_y=quote_y if quote_y<100000 else min([a['y'] for a in anchors if a['field']=='name']+[100000])
 anchors=[a for a in anchors if a['field'] not in ['rut','phone','email','business'] or a['y']>=client_y-5]
 fields={}
 for anchor in anchors:
  if anchor['field'] in fields:continue
  right=min([a['x']-6 for a in anchors if abs(a['y']-anchor['y'])<8 and a['x']>anchor['right']+8]+[100000])
  values=[w['text'] for w in anchor['line']['words'] if w['x']>anchor['right']+4 and w['x']<right]
  if not values:
   next_y=min([a['y']-8 for a in anchors if a['y']>anchor['y']+10 and abs(a['x']-anchor['x'])<130]+[anchor['y']+60])
   for line in lines:
    if anchor['y']+8<line['y']<min(next_y,anchor['y']+60):values.extend(w['text'] for w in line['words'] if anchor['x']-15<=w['x']<right)
  fields[anchor['field']]=' '.join(values).strip()
 return fields

def date_value(value):
 iso=re.search(r'\b(20\d{2})-(\d{2})-(\d{2})\b',value)
 if iso:
  try:
   date=datetime.date(*map(int,iso.groups()))
   if datetime.date(2010,1,1)<=date<=datetime.date(2026,11,27):return date.isoformat()
  except ValueError:pass
 for m in re.finditer(r'(?<!\d)(\d{1,2})\s*[/.-]\s*(\d{1,2})\s*[/.-]\s*(\d{2}|20\d{2})(?!\d)',value):
  d,mo,y=map(int,m.groups());y=y+2000 if y<100 else y
  try:
   date=datetime.date(y,mo,d)
   if datetime.date(2010,1,1)<=date<=datetime.date(2026,11,27):return date.isoformat()
  except ValueError:pass
 return None

def valid_rut(value):
 matches=re.findall(r'(?<!\d)(\d{1,2}[. ]?\d{3}[. ]?\d{3})\s*[- ]\s*([0-9kK])(?!\d)',value)
 for number,dv in matches:
  body=re.sub(r'\D','',number);s=sum(int(n)*(2+i%6) for i,n in enumerate(reversed(body)));check=11-s%11;expected='0' if check==11 else 'K' if check==10 else str(check)
  if dv.upper()==expected:return body+'-'+expected
 return ''

def emission_date(text):
 months=['ENERO','FEBRERO','MARZO','ABRIL','MAYO','JUNIO','JULIO','AGOSTO','SEPTIEMBRE','OCTUBRE','NOVIEMBRE','DICIEMBRE']
 match=re.search(r'FECHA\s+(?:DE\s+)?EMISION\s*:?\s*(\d{1,2})\s+DE\s+([A-Z]+)\s+(?:DEL?\s+)?(20\d{2})',normalized(text))
 if match and match[2] in months:return date_value(match[1]+'/'+str(months.index(match[2])+1)+'/'+match[3])
 return None

def invoice_party(text):
 match=re.search(r'SEÑOR\(ES\)\s*:\s*(.*?)\s*R\.?U\.?T\.?\s*:\s*([0-9.\s]+-\s*[0-9Kk])',text,re.I|re.S)
 return (normalized(match[1]),valid_rut(match[2])) if match else ('','')

def phone_value(value):
 digits=re.sub(r'\D','',value)
 if len(digits)==11 and digits.startswith('56'):return '+'+digits
 if len(digits)==9 and digits.startswith('9'):return '+56'+digits
 if len(digits)==8:return digits
 return ''

def inventory():
 WORK.mkdir(parents=True,exist_ok=True)
 groups={}
 for path in sorted(ROOT.rglob('*')):
  if path.is_file() and path.suffix.lower()=='.pdf':
   digest=hashlib.sha256(path.read_bytes()).hexdigest();groups.setdefault(digest,[]).append(str(path.relative_to(ROOT)))
 records=[]
 for digest,sources in groups.items():
  path=ROOT/sources[0]
  with pymupdf.open(path) as doc:
   text=doc[0].get_text();record={'sha256':digest,'sources':sources,'text':text,'pages':len(doc),'bytes':path.stat().st_size}
   if len(text.strip())<80:
    target=WORK/(digest+'.png')
    if not target.exists():doc[0].get_pixmap(matrix=pymupdf.Matrix(2,2),clip=pymupdf.Rect(0,0,doc[0].rect.width,doc[0].rect.height*.62)).save(target)
    record['ocr_image']=str(target.resolve())
  records.append(record)
 (WORK/'inventory.json').write_text(json.dumps(records,ensure_ascii=False,indent=2),encoding='utf-8')
 missing=[r for r in records if r.get('ocr_image') and not Path(r['ocr_image']).with_suffix('.ocr.json').exists()]
 if missing:raise SystemExit('Falta leer '+str(len(missing))+' cabeceras. Ejecuta read-legacy-ocr.ps1 con el inventory.json privado y vuelve a preparar el plan.')
 return records

def prepare():
 inventory_records=inventory()
 monthly=json.loads((APP/'src/data/client-archive.json').read_text(encoding='utf-8-sig'))
 monthly_by_source={'ot de taller por mes/'+r['id']:r for r in monthly}
 names=collections.Counter(re.sub(r'\s+(?:PRESS|PRESUPUESTO|PRES)(?:\s*\d*)?\s*$','',normalized(r['client'])) for r in monthly)
 def folder_name(folder):
  plain=normalized(folder)
  candidates=[(n,count) for n,count in names.items() if compact(n)==compact(plain)]
  return max(candidates,key=lambda item:item[1])[0] if candidates else plain
 records=[]
 for record in inventory_records:
  fields=header_fields(record)
  text=record['text'] if not record.get('ocr_image') else json.loads(Path(record['ocr_image']).with_suffix('.ocr.json').read_text(encoding='utf-8-sig'))['text']
  party,invoice_rut=invoice_party(text)
  sources=[s.replace('\\','/') for s in record['sources']]
  periods=[monthly_by_source[s] for s in sources if s in monthly_by_source]
  date=date_value(fields.get('entry','')) or date_value(fields.get('exit','')) or date_value(fields.get('date','')) or emission_date(text)
  folders=sorted({s.split('/')[1] for s in sources if s.startswith('OT TALLER CLIENTES/') and len(s.split('/'))>2})
  candidates=[folder_name(folder) for folder in folders]
  if len(candidates)>1:
   matching=[name for name in candidates if fields.get('name') and (compact(fields['name'])==compact(name) or compact(name).startswith(compact(fields['name'])))]
   client=matching[0] if len(matching)==1 else 'POR IDENTIFICAR'
  elif candidates:client=candidates[0]
  elif periods:
   client=re.sub(r'\s+(?:PRESS|PRESUPUESTO|PRES)(?:\s*\d*)?\s*$','',normalized(periods[0]['client']))
   if client.startswith('PRESS '):client=re.sub(r'^PRESS\s+\d+\s*','',client)
  else:client=normalized(fields.get('name','')) or 'POR IDENTIFICAR'
  if periods:
   matching=[r for r in periods if date and str(r['year'])==date[:4] and r['month']==int(date[5:7])]
   period=matching[0] if matching else sorted(periods,key=lambda r:(str(r['year']),r['month']))[0]
   year,month=str(period['year']),period['month'];chosen='ot de taller por mes/'+period['id'];reference=period['id'];date_source='carpeta'
  else:
   chosen=sources[0];year,month=(date[:4],int(date[5:7])) if date else ('2026',11);date_source='documento' if date else 'por_confirmar';reference=('sin-fecha/' if not date else 'clientes/')+record['sha256']
  if Path(chosen).name.lower()=='muestra.pdf' and fields.get('name') and len(fields['name'])<100:client=normalized(fields['name'])
  plate=re.sub(r'[^A-Z0-9]','',normalized(fields.get('plate','')))
  if not re.fullmatch(r'(?:[A-Z]{4}\d{2}|[A-Z]{2}\d{4})',plate):plate=''
  records.append({'id':reference,'source':chosen,'aliases':sources,'filename':Path(chosen).name,'client':client,'year':year,'month':month,'date_source':date_source,'original_date':date,'header_name':fields.get('name') or fields.get('business',''),'invoice_party':party,'rut':invoice_rut or valid_rut(fields.get('rut','')),'phone':phone_value(fields.get('phone','')),'plate':plate,'sha256':record['sha256'],'bytes':record['bytes']})
 # Distinct validated RUTs in one folder represent separate references, never a guessed merge.
 for base in sorted({r['client'] for r in records}):
  group=[r for r in records if r['client']==base];ruts={r['rut'] for r in group if r['rut']}
  if len(ruts)>1:
   for record in group:record['client']=base+' · '+(record['rut'] or 'RUT POR CONFIRMAR')
 contacts=[]
 for name in sorted({r['client'] for r in records}):
  docs=[r for r in records if r['client']==name];contact={'name':name,'documents':len(docs),'rut':'','phone':'','plate':''}
  for key in ['rut','phone','plate']:
   values=sorted({r[key] for r in docs if r[key]})
   if len(values)==1:contact[key]=values[0]
   elif len(values)>1:contact[key+'_review']=values
  contacts.append(contact)
 plan={'version':1,'source_files':sum(len(r['aliases']) for r in records),'documents':records,'contacts':contacts}
 (WORK/'plan.json').write_text(json.dumps(plan,ensure_ascii=False,indent=2),encoding='utf-8')
 print(json.dumps({'documentos':len(records),'contactos':len(contacts),'fecha_por_confirmar':sum(r['date_source']=='por_confirmar' for r in records),'con_rut':sum(bool(c['rut']) for c in contacts),'con_telefono':sum(bool(c['phone']) for c in contacts),'por_identificar':sum(r['client']=='POR IDENTIFICAR' for r in records)},ensure_ascii=False))
 return plan
if __name__=='__main__':prepare()
