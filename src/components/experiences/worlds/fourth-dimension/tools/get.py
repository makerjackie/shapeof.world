import json,os,sys,urllib.request as u
out=os.path.expanduser('~/sow/tmp/fd/ph'); os.makedirs(out,exist_ok=True)
H={'User-Agent':'asset-fetch/1.0'}
def j(url): return json.load(u.urlopen(u.Request(url,headers=H),timeout=60))
def save(url,path):
    if os.path.exists(path) and os.path.getsize(path): return
    os.makedirs(os.path.dirname(path),exist_ok=True)
    d=u.urlopen(u.Request(url,headers=H),timeout=120).read(); open(path+'.part','wb').write(d); os.rename(path+'.part',path)
for m in sys.argv[1].split(','):
    f=j(f'https://api.polyhaven.com/files/{m}')['gltf']['1k']['gltf']
    save(f['url'],f'{out}/{m}/{m}.gltf')
    for k,v in f['include'].items(): save(v['url'],f'{out}/{m}/{k}')
    info=j(f'https://api.polyhaven.com/info/{m}'); print(m,info.get('dimensions'),info.get('polycount'),list(info['authors']))
for t in sys.argv[2].split(','):
    f=j(f'https://api.polyhaven.com/files/{t}')
    for k in ('Diffuse','nor_gl','Rough'):
        if k in f: save(f[k]['1k']['jpg']['url'],f'{out}/tex/{t}_{k}.jpg')
    info=j(f'https://api.polyhaven.com/info/{t}'); print(t,info.get('dimensions'),list(info['authors']))
