"""python3 scripts/night-sky/places.py out/raw/ne_10m_populated_places.zip out/raw/zone.tab out/raw/backward
Natural Earth public domain populated places. Build time only, on macOS.
"""
from collections import defaultdict
from pathlib import Path
import json
import re
import struct
import subprocess
import sys
import zipfile
def read_rows(path):
  with zipfile.ZipFile(path) as archive:
    data=archive.read(next(p for p in archive.namelist() if p.endswith('.dbf')))
  count,start,width=struct.unpack_from('<IHH',data,4)
  fields={};pos=1
  for k in range(32,start-1,32):
    name=data[k:k+11].split(b'\0')[0].decode()
    size=data[k+16]
    if name in ['NE_ID','NAME_EN','NAME_ZH','ISO_A2','ADM0_A3','LATITUDE','LONGITUDE','ADM0CAP','TIMEZONE','POP_MAX','SCALERANK','FEATURECLA']:
      fields[name]=(pos,pos+size)
    pos+=size
  for record in range(count):
    i=start+record*width
    yield {name:data[i+a:i+b].decode().strip() for name,(a,b) in fields.items()}

# Include polar settlements, popular observing sites and provincial cities.
extra = {
  'Tromsø','Rovaniemi','Longyearbyen','Yellowknife','Fairbanks','Nuuk','Hilo','Reykjavík',
  'Cairns','Dunedin','Hobart','Queenstown','Ushuaia','La Serena','Calama','Lijiang','Kashgar',
  'Anchorage','Murmansk','Cambridge','Oxford','Kyoto','Chiang Mai','Kaohsiung','Christchurch',
  'Honolulu','Las Vegas','San Diego','Orlando','Ottawa','Victoria','Vancouver','Seattle',
  'Santa Cruz de Tenerife','Córdoba','Alice Springs','Sapporo','Nagoya','Auckland','Macao',
}
# Fill missing TZ identifiers. For places in mainland China use civil
# Beijing time. Do not treat the old Asia/Chongqing / Harbin aliases as
# separate current civil clocks.
zones={'Sydney':'Australia/Sydney','Melbourne':'Australia/Melbourne',
       'Moscow':'Europe/Moscow','Pittsburgh':'America/New_York','Denver':'America/Denver',
       'Houston':'America/Chicago','Tripoli':'Africa/Tripoli','Sanaa':'Asia/Aden',
       'Damascus':'Asia/Damascus','Vila Velha':'America/Sao_Paulo','Maracay':'America/Caracas',
       'Cilacap':'Asia/Jakarta','Ikare':'Africa/Lagos','Quezon City':'Asia/Manila',
       'Abbottabad':'Asia/Karachi','Saidu Sharif':'Asia/Karachi','Zhongli':'Asia/Taipei',
       'New Taipei':'Asia/Taipei','Irvine':'America/Los_Angeles'}
# The gazetteer has homonym errors (Prague/Chicago, Asunción/Manila).
# Use IANA's per-country table rather than choosing a zone by city name.
areas=defaultdict(list)
for line in Path(sys.argv[2]).read_text().splitlines():
  if line and not line.startswith('#'):
    country,_,zone,*_=line.split('\t')
    areas[country].append(zone)
aliases={}
for line in Path(sys.argv[3]).read_text().splitlines():
  parts=line.split()
  if parts and parts[0]=='Link':
    aliases[parts[2]]=parts[1]

# Multi-zone regions where the older identifiers in the DBF are wrong.
by_name={
  'CL':{'Santiago':'America/Santiago','Valparaíso':'America/Santiago','Punta Arenas':'America/Punta_Arenas'},
  'FM':{'Palikir':'Pacific/Pohnpei'},
  'US':{**dict.fromkeys(('Anchorage','Fairbanks','Bethel','Kodiak','Utqiagvik','Valdez'),'America/Anchorage'),
        'Nome':'America/Nome'},
  'RU':{'Barnaul':'Asia/Barnaul','Chita':'Asia/Chita','Tomsk':'Asia/Tomsk'},
  'KZ':{'Nur-Sultan':'Asia/Almaty'},
  'MX':{'Ciudad Juárez':'America/Ciudad_Juarez'},
  'CA':{'Charlottetown':'America/Halifax','Saskatoon':'America/Regina'},
}
def timezone(r):
  country=r['ISO_A2']
  name=r['NAME_EN']
  if r['ADM0_A3']=='CHN':
    return 'Asia/Shanghai'
  choices=areas[country]
  if len(choices)==1:
    return choices[0]
  zone=by_name.get(country,{}).get(name) or r['TIMEZONE'] or zones.get(name)
  if zone in choices or country=='-99' or zone=='Europe/Simferopol':
    return zone
  if aliases.get(zone) in choices:
    return aliases[zone]
  raise ValueError(('Check time zone',name,country,zone))

# Avoid ambiguous or inconsistent location/name matches in the source.
exclude={'1159149137','1159146993','1159148899','1159149783','1159130129','1159147133'}
def keep(r):
  return (r['NE_ID'] not in exclude and r['NAME_ZH'] and r['NAME_EN'] and (r['TIMEZONE'] or r['NAME_EN'] in zones or r['ADM0_A3']=='CHN') and
          (r['ADM0CAP']=='1' or float(r['POP_MAX'])>=1000000 or r['ADM0_A3']=='CHN'
           or int(r['SCALERANK'])<=3 or r['NAME_EN'] in extra))

rows = sorted(filter(keep, read_rows(sys.argv[1])),key=lambda r:-int(r['POP_MAX']))
fix_zh={'奥克兰都会区':'奥克兰','乌兰巴托市':'乌兰巴托','大伦敦':'伦敦','华盛顿哥伦比亚特区':'华盛顿','纽约市':'纽约',
        '悉尼市':'悉尼','布宜诺斯艾利斯自治市':'布宜诺斯艾利斯','苏黎世市':'苏黎世'}
names = [fix_zh.get(r['NAME_ZH'],r['NAME_ZH']) for r in rows]
command=['swift','-module-cache-path','out/swiftcache',str(Path(__file__).with_name('transliterate.swift'))]
raw=subprocess.run(command,input='\n'.join(names)+'\n',text=True,check=True,capture_output=True).stdout
correct = {
 '成都':'chengdu','佛山':'foshan','库尔勒':'kuerle','喀什':'kashi','圣地亚哥':'shengdiyage',
 '昌都':'changdu','长汀县':'changtingxian','单县':'shanxian','圣地牙哥':'shengdiyage',
 '长春':'changchun','长治':'changzhi','长沙':'changsha','长汀':'changting','长江':'changjiang',
 '厦门':'xiamen','六安':'luan','蚌埠':'bengbu','重庆':'chongqing','乐山':'leshan',
 '沈阳':'shenyang','南宁':'nanning','柏林':'bolin','巴黎':'bali','济南':'jinan','西安':'xian',
 '台北':'taibei','朝阳':'chaoyang','呼和浩特':'huhehaote','拉萨':'lasa','内江':'neijiang',
 '华盛顿':'huashengdun','伦敦':'lundun','首尔':'shouer','东京':'dongjing',
}
places=[]
for r, pair in zip(rows,raw.splitlines(),strict=True):
  name, pinyin = pair.split('\t')
  en=r['NAME_EN']
  zone=timezone(r)
  if en=='Nur-Sultan':
    name,en,pinyin='阿斯塔纳','Astana','asitana'
  pinyin=correct.get(name,re.sub('[^a-z]','',pinyin.lower()))
  places.append([name,en,pinyin,round(float(r['LATITUDE']),5),round(float(r['LONGITUDE']),5),zone])
target=Path(__file__).resolve().parents[2]/'src/components/experiences/worlds/night-sky/art/places.json'
target.write_text(json.dumps(places,ensure_ascii=False,separators=(',',':'))+'\n')
print(len(places),'cities',target.stat().st_size,'bytes')
