import math,requests,io,numpy as np
from PIL import Image
z=15;n=2**z
def t(lon,lat): return (lon+180)/360*n,(1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*n
x0,y0=t(-1.0,51.18);x1,y1=t(-.915,51.13)
xs=range(int(x0),int(x1)+1);ys=range(int(y0),int(y1)+1)
im=np.zeros((len(ys)*256,len(xs)*256),np.float32)
for j,y in enumerate(ys):
  for i,x in enumerate(xs):
    r=requests.get(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png');r.raise_for_status()
    a=np.asarray(Image.open(io.BytesIO(r.content)).convert('RGB')).astype(np.float32); im[j*256:j*256+256,i*256:i*256+256]=a[...,0]*256+a[...,1]+a[...,2]/256-32768
np.savez('elev.npz',im=im,x0=xs[0],y0=ys[0],z=z); print(im.shape,im.min(),im.max())
g=np.hypot(*np.gradient(im)); Image.fromarray(np.uint8(np.clip(128+(np.gradient(im)[0]+np.gradient(im)[1])*60,0,255))).resize((1100,1000)).save('hs.png')
