// Noise helpers: seeded random, 3D value noise for the cave shape, tileable 2D noise for textures.
export function rng(seed){let s=seed>>>0;return()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}

const PERM=new Uint8Array(512),GR=new Float32Array(512);
{const r=rng(9001),p=[];for(let i=0;i<256;i++)p.push(i);for(let i=255;i>0;i--){const j=Math.floor(r()*(i+1));const t=p[i];p[i]=p[j];p[j]=t}
 for(let i=0;i<512;i++){PERM[i]=p[i&255];GR[i]=r()*2-1}}

export function n3(x,y,z){
 const X=Math.floor(x),Y=Math.floor(y),Z=Math.floor(z);const fx=x-X,fy=y-Y,fz=z-Z;
 const u=fx*fx*(3-2*fx),v=fy*fy*(3-2*fy),w=fz*fz*(3-2*fz);
 const x0=X&255,y0=Y&255,z0=Z&255,x1=(x0+1)&255,y1=(y0+1)&255,z1=(z0+1)&255;
 const a0=PERM[x0],a1=PERM[x1],b00=PERM[a0+y0],b01=PERM[a0+y1],b10=PERM[a1+y0],b11=PERM[a1+y1];
 const c000=GR[b00+z0],c001=GR[b00+z1],c010=GR[b01+z0],c011=GR[b01+z1],c100=GR[b10+z0],c101=GR[b10+z1],c110=GR[b11+z0],c111=GR[b11+z1];
 const l00=c000+(c100-c000)*u,l01=c001+(c101-c001)*u,l10=c010+(c110-c010)*u,l11=c011+(c111-c011)*u;
 const m0=l00+(l10-l00)*v,m1=l01+(l11-l01)*v;return m0+(m1-m0)*w}
export function fbm3(x,y,z,o=3){let s=0,a=.5,f=1,n=0;for(let i=0;i<o;i++){s+=a*n3(x*f+i*17.3,y*f+i*7.1,z*f);n+=a;f*=2.03;a*=.5}return s/n}

// tileable 2D fbm in [0,1]
export function tileFbm(S,base,oct,r,gain=.5){const out=new Float32Array(S*S);let amp=1,tot=0;
 for(let o=0;o<oct;o++){const Pn=base<<o,g=new Float32Array(Pn*Pn);for(let k=0;k<g.length;k++)g[k]=r();
  for(let y=0;y<S;y++){const fy=y/S*Pn,iy=fy|0,ty=fy-iy,sy=ty*ty*(3-2*ty),y1=(iy+1)%Pn;
   for(let x=0;x<S;x++){const fx=x/S*Pn,ix=fx|0,tx=fx-ix,sx=tx*tx*(3-2*tx),x1=(ix+1)%Pn;
    const a=g[iy*Pn+ix],b=g[iy*Pn+x1],c=g[y1*Pn+ix],d=g[y1*Pn+x1],top=a+(b-a)*sx,bot=c+(d-c)*sx;out[y*S+x]+=amp*(top+(bot-top)*sy)}}
  tot+=amp;amp*=gain}
 for(let k=0;k<out.length;k++)out[k]/=tot;return out}

// tileable cellular noise: f1 (nearest point) and f2 (second nearest), in cell units
export function tileWorley(S,cells,r){const pts=new Float32Array(cells*cells*2);for(let k=0;k<pts.length;k++)pts[k]=r();
 const f1=new Float32Array(S*S),f2=new Float32Array(S*S);
 for(let y=0;y<S;y++)for(let x=0;x<S;x++){const px=x/S*cells,py=y/S*cells,cx=px|0,cy=py|0;let d1=9,d2=9;
  for(let oy=-1;oy<=1;oy++)for(let ox=-1;ox<=1;ox++){const gx=cx+ox,gy=cy+oy,wx=(gx+cells)%cells,wy=(gy+cells)%cells,k=(wy*cells+wx)*2;
   const dx=px-(gx+pts[k]),dy=py-(gy+pts[k+1]),d=Math.sqrt(dx*dx+dy*dy);if(d<d1){d2=d1;d1=d}else if(d<d2)d2=d}
  f1[y*S+x]=d1;f2[y*S+x]=d2}
 return{f1,f2}}

export function norm01(a){let lo=1e9,hi=-1e9;for(const v of a){if(v<lo)lo=v;if(v>hi)hi=v}const k=1/((hi-lo)||1);for(let i=0;i<a.length;i++)a[i]=(a[i]-lo)*k;return a}

export function canvasFrom(S,fn,H=S){const c=document.createElement('canvas');c.width=S;c.height=H;const g=c.getContext('2d'),im=g.createImageData(S,H),d=im.data,o=[0,0,0,255];
 for(let i=0;i<S*H;i++){o[3]=255;fn(i,o);const k=i*4;d[k]=o[0];d[k+1]=o[1];d[k+2]=o[2];d[k+3]=o[3]}g.putImageData(im,0,0);return c}

// height field (0..1, tileable) -> tangent-space normal map canvas
export function normalCanvas(h,S,str,H=S){return canvasFrom(S,(i,o)=>{const x=i%S,y=(i/S)|0;
 const l=h[y*S+(x+S-1)%S],r=h[y*S+(x+1)%S],u=h[((y+H-1)%H)*S+x],d=h[((y+1)%H)*S+x];
 let nx=-(r-l)*str,ny=(d-u)*str,nz=1;const L=Math.hypot(nx,ny,nz);o[0]=(nx/L*.5+.5)*255;o[1]=(ny/L*.5+.5)*255;o[2]=(nz/L*.5+.5)*255},H)}

export const clamp01=x=>x<0?0:x>1?1:x;
export const sstep=(a,b,x)=>{const t=clamp01((x-a)/(b-a));return t*t*(3-2*t)};
export const lerp=(a,b,t)=>a+(b-a)*t;
