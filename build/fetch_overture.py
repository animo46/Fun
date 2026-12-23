import os,json,time,concurrent.futures as cf, urllib.request,re
import pyarrow.parquet as pq, pyarrow as pa, pyarrow.compute as pc, requests, io, shapely
B='https://overturemaps-us-west-2.s3.amazonaws.com/'
R='release/2026-12-16.0'
W,S,E,N=-1.000,51.130,-0.915,51.180
s=requests.Session(); a=requests.adapters.HTTPAdapter(pool_maxsize=32,max_retries=4); s.mount('https://',a)
class F(io.RawIOBase):
    def __init__(f,k,n): f.k=k;f.n=n;f.p=0
    def seekable(f):return True
    def readable(f):return True
    def tell(f):return f.p
    def seek(f,o,w=0): f.p=o if w==0 else f.p+o if w==1 else f.n+o; return f.p
    def read(f,n=-1):
        if n<0:n=f.n-f.p
        if n==0:return b''
        r=s.get(B+f.k,headers={'Range':f'bytes={f.p}-{f.p+n-1}'},timeout=120); r.raise_for_status(); f.p+=len(r.content); return r.content
def ls(p):
    t=None;o=[]
    while 1:
        q={'list-type':2,'prefix':p}
        if t:q['continuation-token']=t
        x=s.get(B,params=q).text
        o+=[(k,int(n)) for k,n in re.findall(r'<Key>([^<]+)</Key>.*?<Size>(\d+)</Size>',x)]
        m=re.search(r'<NextContinuationToken>([^<]+)',x)
        if not m:return o
        t=m[1]
def one(k):
    k,n=k
    pf=pq.ParquetFile(F(k,n)); md=pf.metadata
    idx={md.row_group(0).column(i).path_in_schema:i for i in range(md.num_columns)}
    ix=[idx['bbox.'+q] for q in('xmin','xmax','ymin','ymax')]
    out=[]
    for g in range(md.num_row_groups):
        r=md.row_group(g); st=[r.column(i).statistics for i in ix]
        if st[0].min>E or st[1].max<W or st[2].min>N or st[3].max<S: continue
        t=pf.read_row_group(g); b=t['bbox'].combine_chunks()
        f=lambda q:pc.struct_field(b,q)
        m=pc.and_(pc.and_(pc.less(f('xmin'),E),pc.greater(f('xmax'),W)),pc.and_(pc.less(f('ymin'),N),pc.greater(f('ymax'),S)))
        t=t.filter(m)
        if t.num_rows: out+=t.to_pylist()
    return out
for th,ty in [('transportation','segment'),('buildings','building'),('base','land_use'),('base','land'),('base','water'),('base','infrastructure'),('places','place')]:
    if os.path.exists(ty+'.json'): continue
    t0=time.time(); fs=[f for f in ls(f'{R}/theme={th}/type={ty}/') if f[0].endswith('.parquet')]
    with cf.ThreadPoolExecutor(16) as ex: rows=sum(ex.map(one,fs),[])
    for r in rows: r['geometry']=json.loads(shapely.to_geojson(shapely.from_wkb(r['geometry'])))
    json.dump(rows,open(ty+'.json','w'),default=str); print(ty,len(fs),len(rows),round(time.time()-t0),flush=True)
