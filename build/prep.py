"""Turns raw Overture/OSM extracts and terrain tiles into the compact files the game loads.
Usage: python3 prep.py RAW_DIR OUT_DIR"""
import json,math,sys,gzip,base64,random,heapq,collections
import numpy as np, shapely, shapely.affinity
from shapely.geometry import shape,Polygon,LineString,Point,box
from shapely.ops import unary_union
from PIL import Image,ImageDraw
RAW,OUT=sys.argv[1:3]
random.seed(7); rng=np.random.default_rng(7)
LON0,LAT0=-0.9575,51.155
KX=111320*math.cos(math.radians(LAT0)); KZ=111250
HX,HZ=2880,2560; CELL=5
L=lambda t:json.load(open(f'{RAW}/{t}.json'))
def proj(g): return shapely.transform(g,lambda a:np.c_[(a[:,0]-LON0)*KX,-(a[:,1]-LAT0)*KZ])
def geo(r): return proj(shape(r['geometry']))
name=lambda r:(r.get('names') or {}).get('primary')
WORLD=box(-HX,-HZ,HX,HZ)
R1=lambda v:round(float(v),1)
def flat(c): return [R1(v) for p in c for v in p[:2]]

# ---------- elevation ----------
def gauss(a,s):
    r=int(3*s+1);k=np.exp(-.5*(np.arange(-r,r+1)/s)**2);k/=k.sum()
    for ax in(0,1):
        p=np.pad(a,[(r,r) if i==ax else (0,0) for i in(0,1)],mode='edge')
        a=np.apply_along_axis(lambda v:np.convolve(v,k,'valid'),ax,p)
    return a
e=np.load(f'{RAW}/elev.npz');im=e['im'].astype(float);n=2**int(e['z'])
xs=np.arange(-HX,HX+1,CELL);zs=np.arange(-HZ,HZ+1,CELL)
lon=xs/KX+LON0;lat=-zs/KZ+LAT0
px=((lon+180)/360*n-int(e['x0']))*256-.5; py=((1-np.arcsinh(np.tan(np.radians(lat)))/math.pi)/2*n-int(e['y0']))*256-.5
X,Y=np.meshgrid(px,py); 
x0=np.clip(X.astype(int),0,im.shape[1]-2);y0=np.clip(Y.astype(int),0,im.shape[0]-2);fx=X-x0;fy=Y-y0
H=(im[y0,x0]*(1-fx)+im[y0,x0+1]*fx)*(1-fy)+(im[y0+1,x0]*(1-fx)+im[y0+1,x0+1]*fx)*fy
# The LiDAR stops along a line in the north-west and a coarser model takes over. Remove the step.
S=im.shape[1]/1100;T=im.shape[0]/1000
seam=[(-20,107),(210,380),(235,370),(520,197),(840,0)]
pic=Image.new('L',(H.shape[1],H.shape[0]));poly=[((a*S-px[0])/(px[1]-px[0]),(b*T-py[0])/(py[1]-py[0])) for a,b in seam]
ImageDraw.Draw(pic).polygon(poly+[(poly[0][0],-900)],fill=1);C=np.asarray(pic).astype(bool)
# a guard band around the seam is unreliable, so fit the jump from samples either side of it
gap=4
num=np.zeros_like(H);den=np.zeros_like(H)
sl=LineString(poly)
for d in np.arange(0,sl.length,1.0):
    p=sl.interpolate(d);q=sl.interpolate(min(d+1,sl.length));tx,ty=q.x-p.x,q.y-p.y;l=math.hypot(tx,ty)or 1;nx,ny=-ty/l,tx/l
    a=[(int(round(p.x+s*nx*gap)),int(round(p.y+s*ny*gap))) for s in(1,-1)]
    if any(not(0<=i<H.shape[1] and 0<=j<H.shape[0]) for i,j in a): continue
    (i,j),(k,m)=a
    if C[j,i]==C[m,k]: continue
    if C[j,i]: (i,j),(k,m)=(k,m),(i,j)
    jx,jy=int(p.x),int(p.y)
    if 0<=jx<H.shape[1] and 0<=jy<H.shape[0]: num[jy,jx]+=H[j,i]-H[m,k];den[jy,jx]+=1
corr=np.zeros_like(H);wt=np.zeros_like(H)
for s,w in((4,1),(14,.05),(40,.003)):
    corr+=gauss(num,s)*w;wt+=gauss(den,s)*w
corr=np.divide(corr,wt,out=np.zeros_like(corr),where=wt>1e-12)
from shapely import distance,points
gx,gy=np.meshgrid(np.arange(H.shape[1]),np.arange(H.shape[0]))
D=distance(points(gx.ravel(),gy.ravel()),sl).reshape(H.shape)
H=np.where(C,H+corr*np.exp(-(D/70)**2),H)
near=np.exp(-(D/4)**2); H=H*(1-near)+gauss(H,5)*near
H=gauss(H,.75)
def hgt(x,z):
    u=min(max((x+HX)/CELL,0),H.shape[1]-1.001);v=min(max((z+HZ)/CELL,0),H.shape[0]-1.001);i,j=int(u),int(v);a,b=u-i,v-j
    return (H[j,i]*(1-a)+H[j,i+1]*a)*(1-b)+(H[j+1,i]*(1-a)+H[j+1,i+1]*a)*b
base=math.floor(H.min());q=np.round((H-base)*100).astype(np.int32)
d=np.diff(q,axis=1,prepend=0); d[:,0]=np.diff(q[:,0],prepend=0)
b64=base64.b64encode(gzip.compress(d.astype('<i2').tobytes(),9)).decode()
json.dump({'w':H.shape[1],'h':H.shape[0],'cell':CELL,'x0':-HX,'z0':-HZ,'base':base,'gz':b64},open(f'{OUT}/terrain.json','w'))
print('elev',H.shape,H.min(),H.max(),len(b64),'jump',np.abs(corr[C&(D<5)]).mean())

# ---------- roads ----------
WID={'trunk':10,'primary':8,'secondary':7.4,'tertiary':6.8,'unclassified':4.6,'residential':5.4,'living_street':5,'service':3.6,'pedestrian':4,'track':3,'cycleway':2.4,'footway':1.7,'path':1.3,'bridleway':2,'steps':1.8,'unknown':3.2}
CL=list(WID)
nodes={};N=[];edges=[]
def node(cid,p):
    if cid not in nodes: nodes[cid]=len(N);N.append([R1(p.x),R1(p.y)])
    return nodes[cid]
rails=[]
def flags(r,key,f):
    return [tuple(x['between'] or (0,1)) for x in (r.get(key) or []) if f in (x.get('values') or [])]
for r in L('segment'):
    if r['subtype']=='water': continue
    g=geo(r)
    if g.length>40000 and r['subtype']!='rail': continue
    if r['subtype']=='rail':
        for part in getattr(g.intersection(WORLD.buffer(300)),'geoms',[g.intersection(WORLD.buffer(300))]):
            if part.length>5: rails.append((name(r),part,(r.get('class')or'')))
        continue
    br=flags(r,'road_flags','is_bridge');tu=flags(r,'road_flags','is_tunnel')
    cn=sorted((c['at'],c['connector_id']) for c in r['connectors'])
    for (a,ca),(b,cb) in zip(cn,cn[1:]):
        if (b-a)*g.length<.3: continue
        s=shapely.ops.substring(g,a,b,normalized=True)
        if not s.intersects(WORLD): continue
        cuts=[]
        m=(a+b)/2
        B=any(u<=m<=v for u,v in br)
        T_=any(u<=m<=v for u,v in tu)
        if br and not B:  # bridge that covers only a portion between connectors
            for u,v in br:
                if u<b and v>a: cuts=[max(u,a),min(v,b)]
        s=s.simplify(.12)
        na,nb=node(ca,Point(s.coords[0])),node(cb,Point(s.coords[-1]))
        E=dict(a=na,b=nb,c=CL.index(r['class']),p=flat(s.coords),n=name(r))
        if B: E['br']=[0,1]
        elif cuts: E['br']=[round((cuts[0]-a)/(b-a),3),round((cuts[1]-a)/(b-a),3)]
        if T_: E['tu']=1
        edges.append(E)
print('edges',len(edges),'nodes',len(N),'bridges',sum('br' in x for x in edges),'rails',len(rails))
# road names table
names=sorted({x['n'] for x in edges if x['n']});ni={n:i for i,n in enumerate(names)}

# ---------- mask of things trees and hedges must avoid ----------
MS=1
mask=Image.new('L',(2*HX,2*HZ));md=ImageDraw.Draw(mask)
tp=lambda c:[(x+HX,z+HZ) for x,z in np.asarray(c)[:,:2]]
def lines(img,pts,w):
    p=tp(pts);img.line(p,fill=255,width=max(1,int(round(w))),joint='curve')
road_ls=[]
for x in edges:
    c=np.array(x['p']).reshape(-1,2);w=WID[CL[x['c']]];ls=LineString(c);road_ls.append(ls)
    lines(md,c,w+(5 if w>4 else 2.4))
for _,g,_ in rails: lines(md,g.coords,10)
rtree=shapely.STRtree(road_ls)
blds=[]
for r in L('building'):
    if r.get('is_underground'): continue
    g=geo(r)
    if g.geom_type=='MultiPolygon': g=max(g.geoms,key=lambda q:q.area)
    if not WORLD.contains(g) or g.area<6: continue
    g=shapely.make_valid(g.simplify(.25));
    if g.geom_type!='Polygon': continue
    blds.append((r,g))
    md.polygon(tp(g.buffer(2.2).exterior.coords),fill=255)
# OpenStreetMap has few houses mapped in Holybourne itself, so fill the gaps with Microsoft's footprints.
have=[g for _,g in blds];tr=shapely.STRtree(have);added=0
for src,gj in L('vida'):
    g=proj(shape(gj))
    if src!='microsoft' or g.geom_type!='Polygon' or not WORLD.contains(g) or g.area<18: continue
    if any(have[j].buffer(1).intersects(g) for j in tr.query(g.buffer(2))): continue
    m=g.minimum_rotated_rectangle
    if g.area/m.area>.72: g=shapely.affinity.scale(m,(g.area/m.area)**.5,(g.area/m.area)**.5)
    else: g=g.simplify(1)
    if any(ls.distance(g)<1.5 for ls in [road_ls[j] for j in rtree.query(g.buffer(2))] ): continue
    blds.append(({'class':None,'height':None},g));md.polygon(tp(g.buffer(2.2).exterior.coords),fill=255);added+=1
print('extra buildings',added)
waters=[];streams=[]
for r in L('water'):
    if r['class'] in('sea','swimming_pool','spring'): continue
    g=geo(r).intersection(WORLD)
    for p in getattr(g,'geoms',[g]):
        if p.geom_type=='Polygon' and p.area>4: waters.append(p);md.polygon(tp(p.buffer(1.5).exterior.coords),fill=255)
        elif p.geom_type=='LineString' and p.length>4:
            w={'river':4.5,'stream':1.8}.get(r['class'],1.2);streams.append((w,p));lines(md,p.coords,w+3)
M=np.asarray(mask)
free=lambda x,z:abs(x)<HX-3 and abs(z)<HZ-3 and M[int(z+HZ),int(x+HX)]==0

# ---------- buildings, with roofs broken into rectangles ----------
def rects(g):
    m=g.minimum_rotated_rectangle;c=np.array(m.exterior.coords)[:4]
    e0,e1=c[1]-c[0],c[2]-c[1]
    ax=e0 if np.hypot(*e0)>=np.hypot(*e1) else e1
    # prefer the direction of the longest wall
    pc=np.array(g.exterior.coords);dd=np.diff(pc,axis=0);ll=np.hypot(*dd.T);
    ax=dd[ll.argmax()];th=math.atan2(ax[1],ax[0]);co,si=math.cos(th),math.sin(th)
    Q=np.c_[pc[:,0]*co+pc[:,1]*si,-pc[:,0]*si+pc[:,1]*co];pg=Polygon(Q)
    if not pg.is_valid: pg=pg.buffer(0)
    def uniq(v):
        o=[]
        for t in sorted(v):
            if not o or t-o[-1]>.7:o.append(t)
        return o
    ux,uy=uniq(Q[:,0]),uniq(Q[:,1])
    if len(ux)<2 or len(uy)<2 or len(ux)>26 or len(uy)>26: return th,[],0
    nx_,ny_=len(ux)-1,len(uy)-1
    G=np.zeros((ny_,nx_),bool)
    for j in range(ny_):
        for i in range(nx_):
            b=box(ux[i],uy[j],ux[i+1],uy[j+1]);G[j,i]=pg.intersection(b).area>.55*b.area
    left=G.copy();out=[]
    A=np.outer(np.diff(uy),np.diff(ux))
    for _ in range(5):
        best=None
        for j in range(ny_):
            for i in range(nx_):
                if not G[j,i]:continue
                mi=nx_
                for jj in range(j,ny_):
                    k=i
                    while k<mi and G[jj,k]:k+=1
                    mi=k
                    if mi<=i:break
                    s=(left[j:jj+1,i:mi]*A[j:jj+1,i:mi]).sum()
                    # reward newly covered area, slightly prefer whole-building rectangles
                    sc=s+.08*A[j:jj+1,i:mi].sum()
                    if s>0 and(best is None or sc>best[0]):best=(sc,i,j,mi,jj+1,s)
        if not best or best[5]<4:break
        _,i,j,k,l,_=best;left[j:l,i:k]=False
        out.append([ux[i],uy[j],ux[k],uy[l]])
        if (left*A).sum()<.04*(G*A).sum():break
    cov=1-(left*A).sum()/max(pg.area,1)
    fit=(G*A).sum()/pg.area
    o2=[]
    for a,b,c_,d_ in out:
        cx,cy=(a+c_)/2,(b+d_)/2;w,h=c_-a,d_-b;t=th
        if h>w:w,h=h,w;t+=math.pi/2
        o2.append([R1(cx*co-cy*si),R1(cx*si+cy*co),R1(w),R1(h),round(t,3)])
    return th,o2,cov*min(1,fit)
HOUSE={'house','terrace','residential','semidetached_house','bungalow','detached','farm',None}
KIND={'retail':2,'commercial':2,'supermarket':2,'industrial':3,'garage':4,'garages':4,'shed':4,'farm_auxiliary':5,'barn':5,'school':6,'college':6,'church':7,'apartments':8,'office':8,'public':6,'roof':9,'shelter':9}
BO=[]
for r,g in blds:
    k=KIND.get(r['class'],1);a=g.area;hr=(r.get('names') or {}).get('primary')=='Holy Rood'
    if r['class'] is None: k=1 if 28<a<420 else 4 if a<=28 else 3 if a>900 else 6
    if hr:k=7
    if k==1 and a<26:k=4
    if k==1 and a>700:k=8
    h=r['height'] or 0
    dflt={1:5.2,2:6.5,3:7.5,4:2.4,5:5,6:5,7:5.6,8:8.5,9:3}[k]
    if k==1: h=min(max((h or 7)*.78,2.7),6.2) if r['class']!='bungalow' else 2.7   # eaves height
    elif not h or k in(4,7): h=dflt
    h=min(max(h,2.2),16)
    th,rc,cov=rects(g)
    flat_roof=k in(2,3,6,8,9) and (a>380 or cov<.75 or k==9)
    if cov<.72 and not flat_roof and k!=5: flat_roof=cov<.5
    o=dict(k=k,h=R1(h),p=flat(shapely.geometry.polygon.orient(g,1).exterior.coords[:-1]),r=[] if flat_roof else rc)
    if name(r): o['n']=name(r)
    BO.append(o)
print('bld',len(BO),collections.Counter(b['k'] for b in BO),'flat',sum(not b['r'] for b in BO))

# ---------- land cover ----------
LU={'farmland':1,'meadow':2,'grass':3,'residential':4,'retail':5,'commercial':5,'industrial':5,'farmyard':6,'fairway':7,'green':8,'tee':8,'bunker':9,'pitch':10,'recreation_ground':3,'park':3,'garden':3,'school':3,'playground':11,'allotments':12,'cemetery':3,'grave_yard':3,'pedestrian':13,'golf_course':2,'track':14,'construction':6,'brownfield':6,'driving_range':7,'vineyard':12,'works':5}
land=[];woods=[]
def polys(g):
    g=shapely.make_valid(g).intersection(WORLD)
    return [p for p in getattr(g,'geoms',[g]) if p.geom_type=='Polygon' and p.area>8]
resid=[];fields=[]
for r in L('land_use'):
    k=LU.get(r['class'])
    if not k or r['geometry']['type'] in('Point','LineString'): continue
    for p in polys(geo(r)):
        if k==4:resid.append(p)
        if k in(1,2):fields.append((k,p))
        land.append((k,p,(dict(r['source_tags'] or []) if not isinstance(r['source_tags'],dict) else r['source_tags']).get('sport')))
for r in L('land'):
    if r['geometry']['type'] in('Point','LineString'):continue
    if r['class'] in('wood','scrub'):
        for p in polys(geo(r)): woods.append(p);land.append((15,p,None))
for r in L('infrastructure'):
    if r['class']=='parking' and 'Polygon' in r['geometry']['type']:
        for p in polys(geo(r)): land.append((13,p,'parking'));md.polygon(tp(p.exterior.coords),fill=255)
M=np.asarray(mask)
land.sort(key=lambda t:({4:0,1:1,2:1,3:2,5:2,6:2,15:3}.get(t[0],4),-t[1].area))
# ---------- trees ----------
trees=[]
def scatter(p,sp,prob,kind,smin,smax,inset=0):
    if inset:p=p.buffer(-inset)
    if p.is_empty:return
    a,b,c,d=p.bounds;shapely.prepare(p)
    gx,gz=np.meshgrid(np.arange(a,c+sp,sp),np.arange(b,d+sp,sp));gx=gx.ravel()+rng.uniform(-.42,.42,gx.size)*sp;gz=gz.ravel()+rng.uniform(-.42,.42,gz.size)*sp
    ok=shapely.contains_xy(p,gx,gz)&(rng.random(gx.size)<prob)
    for x,z in zip(gx[ok],gz[ok]):
        if free(x,z):trees.append((x,z,kind if kind>=0 else int(rng.choice([0,0,0,1,2])),rng.uniform(smin,smax)))
pitch=shapely.affinity.translate(shapely.affinity.rotate(box(-24,-58,24,58),153),951.2,-1231.5)
for p in woods: scatter(p,9.5,.93,-1,.8,1.35,1)
for p in resid: scatter(p,15,.42,3,.35,.75)
for r in L('land'):
    if r['class']=='tree':
        g=geo(r).centroid
        if WORLD.contains(g): trees.append((g.x,g.y,int(rng.choice([0,0,1])),rng.uniform(.75,1.15)))
    if r['class']=='tree_row':
        g=geo(r)
        if g.geom_type=='LineString':
            for d_ in np.arange(0,g.length,8):
                q=g.interpolate(d_)
                if WORLD.contains(q):trees.append((q.x,q.y,0,rng.uniform(.8,1.1)))
# ---------- hedges: mapped ones plus field boundaries ----------
hed=[]
hu=[]
for r in L('infrastructure'):
    if r['class'] in('hedge',) and r['geometry']['type']=='LineString':
        g=geo(r)
        if g.intersects(WORLD): hu.append(g)
hidx=shapely.STRtree(hu)
fence=[]
for k,p in fields:
    if p.area<1500: continue
    ex=p.exterior.simplify(1)
    hu.append(ex)
woodU=shapely.prepared.prep(unary_union(woods).buffer(1))
occ=set()
for g in hu:
    n_=max(2,int(g.length/2.5));run=[]
    def end():
        global run
        if len(run)>=4:
            c=LineString(run).simplify(.35);hed.append(c)
            for i in range(0,len(run),1):
                if rng.random()<.045: trees.append((run[i][0],run[i][1],int(rng.choice([0,0,1])),rng.uniform(.6,1.1)))
        run=[]
    for i in range(n_+1):
        q=g.interpolate(i/n_,normalized=True);key=(int(q.x//4),int(q.y//4))
        dup=any((key[0]+a,key[1]+b) in occ for a in(-1,0,1) for b in(-1,0,1)) and not any(math.hypot(q.x-u[0],q.y-u[1])<9 for u in run[-4:])
        if free(q.x,q.y) and not dup and not woodU.contains(q) and not pitch.contains(q):
            run.append((q.x,q.y));occ.add(key)
        else: end()
    end()
trees=[t for t in trees if not pitch.contains(Point(t[0],t[1]))]
print('trees',len(trees),'hedges',len(hed),sum(h.length for h in hed)/1000,'km')
# ---------- street furniture ----------
FU={'street_lamp':0,'post_box':1,'bus_stop':2,'bench':3,'power_pole':4,'communication_pole':4,'power_tower':5,'bollard':6,'waste_basket':7,'telephone':8,'gate':9,'kissing_gate':9,'stile':9}
furn=[];wires=[]
for r in L('infrastructure'):
    g=geo(r);k=FU.get(r['class'])
    if g.geom_type=='Point' and k is not None and WORLD.contains(g):
        e_=dict(k=k,x=R1(g.x),z=R1(g.y))
        if k==2 and name(r):e_['n']=name(r)
        # face the closest road
        j=min(range(len(road_ls)),key=lambda j:road_ls[j].distance(g) if WID[CL[edges[j]['c']]]>=3.6 else 1e9) if k in(0,1,2,3) else None
        if j is not None:
            q=road_ls[j].interpolate(road_ls[j].project(g));e_['a']=round(math.atan2(q.x-g.x,q.y-g.y),2)
        furn.append(e_)
    if r['class'] in('power_line','minor_line') and g.geom_type=='LineString':
        for p in getattr(g.intersection(WORLD),'geoms',[g.intersection(WORLD)]):
            if p.geom_type=='LineString':wires.append([1 if r['class']=='power_line' else 0,flat(p.coords)])
print('furn',collections.Counter(f['k'] for f in furn),len(wires))
# ---------- routes ----------
adj=collections.defaultdict(list)
for i,x in enumerate(edges):
    c=CL[x['c']];l=road_ls[i].length
    if c in('footway','path','steps','pedestrian'):l*=4
    if c in('trunk',):l*=6
    if c in('service','cycleway','unknown'):l*=1.8
    adj[x['a']].append((x['b'],l,i,0));adj[x['b']].append((x['a'],l,i,1))
NA=np.array(N)
def nn(x,z,cl=('tertiary','residential','unclassified','primary','secondary')):
    ok=[n for n in adj if any(CL[edges[i]['c']] in cl for _,_,i,_ in adj[n])]
    return min(ok,key=lambda n:(NA[n][0]-x)**2+(NA[n][1]-z)**2)
def dij(s,t):
    D_={s:0};pv={};h=[(0,s)]
    while h:
        d_,u=heapq.heappop(h)
        if u==t:break
        if d_>D_[u]:continue
        for v,l,i,rv in adj[u]:
            if d_+l<D_.get(v,1e18):D_[v]=d_+l;pv[v]=(u,i,rv);heapq.heappush(h,(d_+l,v))
    o=[]
    while t!=s:
        u,i,rv=pv[t];c=np.array(edges[i]['p']).reshape(-1,2);o.append((c[::-1] if rv else c,edges[i]['n']));t=u
    return o[::-1]
def route(w):
    ns=[nn(p[0],p[1],('tertiary',)) if len(p)>2 else nn(*p) for p in w];pts=[];nm=[]
    for a,b in zip(ns,ns[1:]):
        if a==b: continue
        for c,n_ in dij(a,b):
            for q in c.tolist():
                if not pts or math.hypot(q[0]-pts[-1][0],q[1]-pts[-1][1])>.4:pts.append(q)
            if n_ and(not nm or nm[-1]!=n_):nm.append(n_)
    return pts,nm
WH=(628,-890);CH=(262,-1190)
ROUTES=[('climb','Brockham Hill climb',[CH,(262,-1228),(-820,-2500)]),
 ('village','Village loop',[WH,(340,-760),(262,-1000),CH,(560,-1080),WH]),
 ('station','Station to the White Hart',[(-700,300,1),WH]),
 ('tour','Grand tour',[WH,(1300,-1080,1),(1900,900),(-300,1100,1),(-1250,700,1),WH])]
RT=[]
for id_,t,w in ROUTES:
    p,nm=route(w);p=[q for q in p if q[1]>-2440 and abs(q[0])<2800];ln=LineString(p).length;hs=[hgt(*LineString(p).interpolate(d_).coords[0]) for d_ in np.arange(0,ln,15)]
    up=sum(max(0,b-a) for a,b in zip(hs,hs[1:]))
    print(id_,round(ln),'m climb',round(up),'from',round(hs[0]),'to',round(hs[-1]),'max',round(max(hs)),nm)
    RT.append(dict(id=id_,name=t,p=flat(p),len=round(ln),up=round(up),via=nm))
# ---------- customers for the delivery round ----------
main=[(ls,x) for ls,x in zip(road_ls,edges) if CL[x['c']] in('tertiary','residential','unclassified','living_street')]
ti=shapely.STRtree([a for a,_ in main]);cust=[]
for i,b in enumerate(BO):
    if b['k']!=1:continue
    g=Polygon(np.array(b['p']).reshape(-1,2));c=g.centroid
    if not(-420<c.x<1250 and -1500<c.y<-380) or g.area<45:continue
    j=ti.nearest(c);ls,x=main[j]
    dd=ls.distance(g)
    if not 3.5<dd<32:continue
    a=shapely.ops.nearest_points(g,ls);dx,dz=a[1].x-a[0].x,a[1].y-a[0].y;l=math.hypot(dx,dz)
    t=min(2.6,l*.4);cust.append([R1(a[0].x+dx/l*t),R1(a[0].y+dz/l*t),i,ni.get(x['n'],-1)])
print('customers',len(cust),collections.Counter(names[c[3]] if c[3]>=0 else None for c in cust))
# ---------- rail paths for trains ----------
def chain(f):
    segs=[list(map(tuple,g.coords)) for n_,g,_ in rails if n_ and f(n_)]
    if not segs:return[]
    segs.sort(key=lambda s:-LineString(s).length);p=segs.pop(0);ch=True
    while ch and segs:
        ch=False
        for s in segs:
            for rev in(0,1):
                q=s[::-1] if rev else s
                if math.dist(p[-1],q[0])<3:p=p+q[1:];ch=True
                elif math.dist(p[0],q[-1])<3:p=q[:-1]+p;ch=True
                else:continue
                break
            if ch:segs.remove(s);break
    return flat(p)
print({(n_ ,c) for n_,_,c in rails})
steam=chain(lambda n_:'Watercress' in n_);elec=chain(lambda n_:'Alton Line' in n_)
for t,p in(('steam',steam),('elec',elec)):print(t,len(p)//2,p[:2],p[-2:],round(LineString(np.array(p).reshape(-1,2)).length) if p else 0)
PLACES=[]
json.dump(dict(cls=CL,wid=[WID[c] for c in CL],names=names,nodes=N,edges=[{**{k:v for k,v in x.items() if k!='n'},**({'n':ni[x['n']]} if x['n'] else {})} for x in edges],rails=[flat(g.coords) for _,g,_ in rails],steam=steam,elec=elec,routes=RT,cust=cust),open(f'{OUT}/roads.json','w'),separators=(',',':'))
json.dump(BO,open(f'{OUT}/buildings.json','w'),separators=(',',':'))
json.dump(dict(land=[[k,flat(p.simplify(.6 if k in(1,2,15,4) else .3).exterior.coords[:-1]),s,[flat(h.simplify(.6).coords[:-1]) for h in p.interiors if Polygon(h).area>40]] for k,p,s in land],water=[flat(p.simplify(.3).exterior.coords[:-1]) for p in waters],streams=[[w,flat(p.simplify(.3).coords)] for w,p in streams],hedges=[flat(h.coords) for h in hed],furn=furn,wires=wires),open(f'{OUT}/land.json','w'),separators=(',',':'))
trees.sort(key=lambda t:(int((t[1]+HZ)//320),int((t[0]+HX)//320)))
json.dump([v for t in trees for v in(round(t[0]*4),round(t[1]*4),t[2],round(t[3]*50))],open(f'{OUT}/trees.json','w'),separators=(',',':'))
sub=H[(zs>-1343)&(zs<-1137)][:,(xs>858)&(xs<1028)];print('pitch height',sub.min(),sub.max())
hs=np.gradient(H);Image.fromarray(np.uint8(np.clip(128+(hs[0]+hs[1])*60,0,255))).save('hillshade.png')
