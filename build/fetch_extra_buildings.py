import re,json,shapely,concurrent.futures as cf
src=open('fetch_overture.py').read().split("for th,ty in [")[0]
exec(src.replace("https://overturemaps-us-west-2.s3.amazonaws.com/","https://s3.us-west-2.amazonaws.com/us-west-2.opendata.source.coop/"))
k='vida/google-microsoft-osm-open-buildings/geoparquet/by_country/country_iso=GBR/GBR.parquet'
f=F(k,3086331930);pf=pq.ParquetFile(f);md=pf.metadata
print(md.num_row_groups,pf.schema_arrow.names)
idx={md.row_group(0).column(i).path_in_schema:i for i in range(md.num_columns)};print(idx)
ix=[idx.get('bbox.'+q) for q in('xmin','xmax','ymin','ymax')]
g=[]
for i in range(md.num_row_groups):
    s_=[md.row_group(i).column(j).statistics for j in ix]
    if s_[0].min>E or s_[1].max<W or s_[2].min>N or s_[3].max<S:continue
    g.append(i)
print('groups',len(g))
out=[]
for i in g[:40]:
    for r in pf.read_row_group(i).to_pylist():
        b=r['bbox']
        if b['xmin']<E and b['xmax']>W and b['ymin']<N and b['ymax']>S: out.append((r.get('bf_source'),json.loads(shapely.to_geojson(shapely.from_wkb(r['geometry'])))))
import collections
print(collections.Counter(o[0] for o in out),collections.Counter(o[0] for o in out if -.963<o[1]['coordinates'][0][0][0]<-.940 and 51.158<o[1]['coordinates'][0][0][1]<51.168))
json.dump(out,open('vida.json','w'))
