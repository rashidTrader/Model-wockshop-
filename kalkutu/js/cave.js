// The mountain cave: layout (nodes + tunnels), a signed distance field, marching-cubes mesh, triplanar rock material, collision.
import * as THREE from 'three';
import {edgeTable,triTable} from 'three/addons/objects/MarchingCubes.js';
import {fbm3,n3} from './noise.js';

// node: [x, floorY, z] ; ch = chamber radii
export const NODES={
 E0:{p:[-8,0,10]},E1:{p:[2,0,10]},C1:{p:[10,0,10],ch:[9,5.5,8]},K1:{p:[17,0,7]},K2:{p:[27,0,5]},
 P1:{p:[38,-.5,3]},P2:{p:[48,-1.5,9]},P3:{p:[54,-2,15]},C2:{p:[60,-2,20],ch:[9,8,8]},P4:{p:[64,-2,27]},P5:{p:[67,-3.5,35]},
 C3:{p:[70,-4,46],ch:[13,9,11]},R0:{p:[62,-4,53]},
 U0:{p:[62,9,57]},U1:{p:[49,9.5,62]},U2:{p:[38,10,56]},U3:{p:[30,10,63]},U4:{p:[32,10.5,72]},U5:{p:[45,10.5,75]},
 C5E2:{p:[27,10,77]},C5E:{p:[23,10,80]},C5:{p:[16,10,80],ch:[14,12,9.5]},C5W:{p:[9,10,80]},C5W2:{p:[4,10,81]},
 T6:{p:[-4,11,88]},C6:{p:[-8,11,98],ch:[10,8,8]},MA:{p:[-15,11,93]},MB:{p:[-22,7,84]},
 M0:{p:[-24,3,76]},MG:{p:[-24,3,68]},M1:{p:[-24,3,60]},MS:{p:[-36,3,60]},ST:{p:[-42,3,60],ch:[6,4.5,6]},M2:{p:[-25,3,48]},C8:{p:[-27,3,38],ch:[7,6,7]},
};
// [a,b,radius,flags]
export const EDGES=[
 ['E0','E1',2.2],['E1','C1',3],['C1','K1',3],['K1','K2',.95,'crawl'],['K2','P1',1.8],['P1','P2',1.7],['P2','P3',2],['P3','C2',2.4],['C2','P4',2.4],['P4','P5',2.2],['P5','C3',2.6],
 ['C3','R0',3],['R0','U0',1.7,'climb'],['U0','U1',1.8],['U1','U2',2],['U2','U3',1.7],['U3','U4',1.8],['U4','U5',2],['U5','U1',1.6],['U4','C5E2',2],['C5E2','C5E',2.2],
 ['C5E','C5W',2,'chasm'],['C5W','C5W2',2.2],['C5W2','T6',2],['T6','C6',2.2],['C6','MA',2.5],['MA','MB',2.2],['MB','M0',2.3],['M0','MG',2.3],['MG','M1',2.3],
 ['M1','MS',2],['MS','ST',2.2],['M1','M2',2.3],['M2','C8',2.5],
];
// niches you can hide in: [x,floorY,z, facing x,z]
export const NICHES=[[50.5,9.5,65.6,-.4,-1],[36.4,10,52.8,.4,1],[28.4,10.5,75,.6,-.8],[46,10.5,78.6,-.2,-1],[-6,0,18.4,0,-1],[-39,3,64.6,0,-1],[-17.5,3,56,-1,.3]];
// light gaps in the mountain: [x,yBottom,z,r]
export const SHAFTS=[[7,4,5,.8],[63,5,17,1.3],[78,4,41,.9],[16,20,78,2.2],[9,18,85,1.2],[-11.2,17,100.5,1],[-27,8,38,3.3]];
export const CHASM={min:[12.6,-4,69],max:[19.4,10.3,91]};
export const LADDER={x:-29.4,z:38,y0:3,y1:30.5};
export const ROPE={x:62,z:54.2,y0:-4,y1:9.3};
export const BOUNDS={min:[-50,-8,-4],max:[90,31,112]};

const shapes=[];const nodeP=k=>NODES[k].p;
function capShape(A,B,r,floor,amp){const ay=A[1]+(floor?r*.55:0),by=B[1]+(floor?r*.55:0);const dx=B[0]-A[0],dy=by-ay,dz=B[2]-A[2];
 shapes.push({t:0,ax:A[0],ay,az:A[2],dx,dy,dz,l2:dx*dx+dy*dy+dz*dz||1,r,fa:A[1],fb:B[1],floor,amp,
  mn:[Math.min(A[0],B[0])-r-2,Math.min(A[1],B[1])-2,Math.min(A[2],B[2])-r-2],mx:[Math.max(A[0],B[0])+r+2,Math.max(ay,by)+r+2,Math.max(A[2],B[2])+r+2]})}
for(const k in NODES){const n=NODES[k];if(!n.ch)continue;const[rx,ry,rz]=n.ch,[x,y,z]=n.p;
 shapes.push({t:1,cx:x,cy:y+ry*.25,cz:z,rx,ry,rz,rm:Math.min(rx,ry,rz),fy:y,amp:1.3,mn:[x-rx-2,y-2,z-rz-2],mx:[x+rx+2,y+ry*1.25+2,z+rz+2]})}
for(const[a,b,r]of EDGES)capShape(nodeP(a),nodeP(b),r,true,Math.max(.18,Math.min(1.2,r*.33)));
for(const[x,y,z,fx,fz]of NICHES){const cy=y+.95;shapes.push({t:1,cx:x,cy,cz:z,rx:1.25,ry:1.35,rz:1.25,rm:1.25,fy:y,amp:.25,mn:[x-3,y-2,z-3],mx:[x+3,y+3,z+3]})}
for(const[x,y,z,r]of SHAFTS)capShape([x,y,z],[x+.6,60,z-.4],r,false,Math.min(.6,r*.3));
shapes.push({t:2,c:[(CHASM.min[0]+CHASM.max[0])/2,(CHASM.min[1]+CHASM.max[1])/2,(CHASM.min[2]+CHASM.max[2])/2],h:[(CHASM.max[0]-CHASM.min[0])/2,(CHASM.max[1]-CHASM.min[1])/2,(CHASM.max[2]-CHASM.min[2])/2],amp:.8,
 mn:[CHASM.min[0]-2,CHASM.min[1]-2,CHASM.min[2]-2],mx:[CHASM.max[0]+2,CHASM.max[1]+2,CHASM.max[2]+2]});

// coarse lookup grid
const LC=6,LO=BOUNDS.min,LX=Math.ceil((BOUNDS.max[0]-LO[0])/LC)+1,LY=Math.ceil((80-LO[1])/LC)+1,LZ=Math.ceil((BOUNDS.max[2]-LO[2])/LC)+1;
const lut=new Array(LX*LY*LZ).fill(null);
for(const s of shapes){const i0=Math.max(0,Math.floor((s.mn[0]-LO[0])/LC)),i1=Math.min(LX-1,Math.floor((s.mx[0]-LO[0])/LC)),j0=Math.max(0,Math.floor((s.mn[1]-LO[1])/LC)),j1=Math.min(LY-1,Math.floor((s.mx[1]-LO[1])/LC)),k0=Math.max(0,Math.floor((s.mn[2]-LO[2])/LC)),k1=Math.min(LZ-1,Math.floor((s.mx[2]-LO[2])/LC));
 for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++)for(let k=k0;k<=k1;k++){const q=(k*LY+j)*LX+i;(lut[q]||(lut[q]=[])).push(s)}}

// signed distance to air (negative inside air, positive in rock)
export function air(x,y,z){const i=Math.floor((x-LO[0])/LC),j=Math.floor((y-LO[1])/LC),k=Math.floor((z-LO[2])/LC);
 if(i<0||j<0||k<0||i>=LX||j>=LY||k>=LZ)return 3;const list=lut[(k*LY+j)*LX+i];if(!list)return 3;
 const nw=fbm3(x*.16,y*.16,z*.16,3)*1.3+n3(x*.7,y*.7,z*.7)*.22,nf=n3(x*.45,y*.2,z*.45)*.16;let m=3;
 for(let q=0;q<list.length;q++){const s=list[q];let d;
  if(s.t===0){const px=x-s.ax,py=y-s.ay,pz=z-s.az;let t=(px*s.dx+py*s.dy+pz*s.dz)/s.l2;t=t<0?0:t>1?1:t;const qx=px-s.dx*t,qy=py-s.dy*t,qz=pz-s.dz*t;
   d=Math.sqrt(qx*qx+qy*qy+qz*qz)-s.r+nw*s.amp;if(s.floor){const f=s.fa+(s.fb-s.fa)*t-y+nf;if(f>d)d=f}}
  else if(s.t===1){const ex=(x-s.cx)/s.rx,ey=(y-s.cy)/s.ry,ez=(z-s.cz)/s.rz;d=(Math.sqrt(ex*ex+ey*ey+ez*ez)-1)*s.rm+nw*s.amp;const f=s.fy-y+nf;if(f>d)d=f}
  else{const qx=Math.abs(x-s.c[0])-s.h[0],qy=Math.abs(y-s.c[1])-s.h[1],qz=Math.abs(z-s.c[2])-s.h[2];
   d=Math.hypot(Math.max(qx,0),Math.max(qy,0),Math.max(qz,0))+Math.min(Math.max(qx,Math.max(qy,qz)),0)+nw*s.amp*.6}
  if(d<m)m=d}
 return m}
// distance to rock (positive in air) and its gradient (points into open air)
export function rockDist(x,y,z){return -air(x,y,z)}
export function rockGrad(x,y,z,out){const e=.07;out.set(air(x-e,y,z)-air(x+e,y,z),air(x,y-e,z)-air(x,y+e,z),air(x,y,z-e)-air(x,y,z+e));const L=out.length()||1;return out.divideScalar(L)}
export function floorBelow(x,y,z,maxDrop=30){let yy=y;for(let i=0;i<60;i++){const d=-air(x,yy,z);if(d<.04)return yy;yy-=Math.max(d*.9,.04);if(yy<y-maxDrop)return null}return yy}

// ---------- marching cubes ----------
const V=.7;
export async function buildCave(progress){
 const O=BOUNDS.min,NX=Math.ceil((BOUNDS.max[0]-O[0])/V)+1,NY=Math.ceil((BOUNDS.max[1]-O[1])/V)+1,NZ=Math.ceil((BOUNDS.max[2]-O[2])/V)+1;
 const F=new Float32Array(NX*NY*NZ),idx=(i,j,k)=>(k*NY+j)*NX+i;
 for(let k=0;k<NZ;k++){const z=O[2]+k*V;for(let j=0;j<NY;j++){const y=O[1]+j*V;let q=(k*NY+j)*NX;for(let i=0;i<NX;i++)F[q++]=air(O[0]+i*V,y,z)}
  if(k%6===0){progress(.05+.5*k/NZ);await new Promise(r=>setTimeout(r,0))}}
 // open the light gaps at the top of the grid
 const CH=20,geos=[];const vl=new Float32Array(12*3),nl=new Float32Array(12*3);
 const gx=(i,j,k)=>F[idx(Math.min(NX-1,i+1),j,k)]-F[idx(Math.max(0,i-1),j,k)],gy=(i,j,k)=>F[idx(i,Math.min(NY-1,j+1),k)]-F[idx(i,Math.max(0,j-1),k)],gz=(i,j,k)=>F[idx(i,j,Math.min(NZ-1,k+1))]-F[idx(i,j,Math.max(0,k-1))];
 const CO=[[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,0,1],[1,0,1],[1,1,1],[0,1,1]],ED=[[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]];
 const chunks=[];for(let ck=0;ck<NZ-1;ck+=CH)for(let cj=0;cj<NY-1;cj+=CH)for(let ci=0;ci<NX-1;ci+=CH)chunks.push([ci,cj,ck]);
 let done=0;const val=new Float32Array(8);
 for(const[ci,cj,ck]of chunks){const P=[],N=[];
  const ie=Math.min(NX-1,ci+CH),je=Math.min(NY-1,cj+CH),ke=Math.min(NZ-1,ck+CH);
  let mn=1e9,mx=-1e9;for(let k=ck;k<=ke;k++)for(let j=cj;j<=je;j++)for(let i=ci;i<=ie;i++){const v=F[idx(i,j,k)];if(v<mn)mn=v;if(v>mx)mx=v}
  if(mn<0&&mx>0){
   for(let k=ck;k<ke;k++)for(let j=cj;j<je;j++)for(let i=ci;i<ie;i++){let ci2=0;
    for(let c=0;c<8;c++){const o=CO[c];val[c]=F[idx(i+o[0],j+o[1],k+o[2])];if(val[c]<0)ci2|=1<<c}
    const em=edgeTable[ci2];if(!em)continue;
    for(let e=0;e<12;e++){if(!(em&(1<<e)))continue;const[a,b]=ED[e],A=CO[a],B=CO[b],va=val[a],vb=val[b],mu=va/(va-vb);
     const ax=i+A[0],ay=j+A[1],az=k+A[2],bx=i+B[0],by=j+B[1],bz=k+B[2];
     vl[e*3]=O[0]+(ax+(bx-ax)*mu)*V;vl[e*3+1]=O[1]+(ay+(by-ay)*mu)*V;vl[e*3+2]=O[2]+(az+(bz-az)*mu)*V;
     const nx=-(gx(ax,ay,az)*(1-mu)+gx(bx,by,bz)*mu),ny=-(gy(ax,ay,az)*(1-mu)+gy(bx,by,bz)*mu),nz=-(gz(ax,ay,az)*(1-mu)+gz(bx,by,bz)*mu),L0=Math.hypot(nx,ny,nz),L=L0>1e-9?L0:1;
     nl[e*3]=nx/L;nl[e*3+1]=L0>1e-9?ny/L:1;nl[e*3+2]=nz/L}
    const tb=ci2*16;for(let t=0;triTable[tb+t]!==-1;t+=3){const e0=triTable[tb+t],e1=triTable[tb+t+1],e2=triTable[tb+t+2];
     // fix winding so the face points into the air
     const ux=vl[e1*3]-vl[e0*3],uy=vl[e1*3+1]-vl[e0*3+1],uz=vl[e1*3+2]-vl[e0*3+2],wx=vl[e2*3]-vl[e0*3],wy=vl[e2*3+1]-vl[e0*3+1],wz=vl[e2*3+2]-vl[e0*3+2];
     const cx=uy*wz-uz*wy,cy=uz*wx-ux*wz,cz=ux*wy-uy*wx,s=cx*(nl[e0*3]+nl[e1*3]+nl[e2*3])+cy*(nl[e0*3+1]+nl[e1*3+1]+nl[e2*3+1])+cz*(nl[e0*3+2]+nl[e1*3+2]+nl[e2*3+2]);
     for(const e of(s>=0?[e0,e1,e2]:[e0,e2,e1])){P.push(vl[e*3],vl[e*3+1],vl[e*3+2]);N.push(nl[e*3],nl[e*3+1],nl[e*3+2])}}}}
  if(P.length){const n=P.length/3,C=new Float32Array(n*3);
   for(let v=0;v<n;v++){const x=P[v*3],y=P[v*3+1],z=P[v*3+2],nx=N[v*3],ny=N[v*3+1],nz=N[v*3+2];
    let occ=0;for(const d of[.45,1.1,2.4]){const o=-air(x+nx*d,y+ny*d,z+nz*d);occ+=Math.max(0,(d-o)/d)}
    let ao=Math.max(.18,1-occ*.42);
    let r=1,g=1,b=1;// shafts: moss and lighter stone where light falls
    for(const s of SHAFTS){const dx=x-s[0],dz=z-s[2],dd=dx*dx+dz*dz,R=(s[3]+5)*(s[3]+5);if(dd<R&&y<s[1]+4){const t=(1-dd/R)*Math.max(0,ny*.6+.4);r-=t*.35;g+=t*.05;b-=t*.45;ao=Math.min(1,ao+t*.25)}}
    if(ny>.6&&y<-3.2&&z>34&&z<58&&x>56)r=g=b=.55;// lake floor: wet, dark
    const mineral=n3(x*.08,y*.25,z*.08);if(mineral>.35){r+=(mineral-.35)*.6;b-=(mineral-.35)*.5}
    C[v*3]=r*ao;C[v*3+1]=g*ao;C[v*3+2]=b*ao}
   const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));g.setAttribute('color',new THREE.BufferAttribute(C,3));
   g.computeBoundingSphere();g.computeBoundingBox();geos.push(g)}
  done++;if(done%6===0){progress(.55+.45*done/chunks.length);await new Promise(r=>setTimeout(r,0))}}
 return geos}

// triplanar rock (walls) + gravel (floors) on a standard PBR material
export function caveMaterial(rock,dirt){
 const m=new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,metalness:0,map:rock.map,normalMap:rock.normalMap,roughnessMap:rock.roughnessMap});
 m.onBeforeCompile=sh=>{Object.assign(sh.uniforms,{tRC:{value:rock.map},tRN:{value:rock.normalMap},tRR:{value:rock.roughnessMap},tDC:{value:dirt.map},tDN:{value:dirt.normalMap},tDR:{value:dirt.roughnessMap}});
  sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vWP;varying vec3 vWN;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\nvWP=(modelMatrix*vec4(transformed,1.)).xyz;vWN=normalize(mat3(modelMatrix)*objectNormal);');
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>',`#include <common>
uniform sampler2D tRC,tRN,tRR,tDC,tDN,tDR;varying vec3 vWP;varying vec3 vWN;
vec3 tri(sampler2D t,vec3 p,vec3 w){return texture2D(t,p.zy).rgb*w.x+texture2D(t,p.xz).rgb*w.y+texture2D(t,p.xy).rgb*w.z;}`)
   .replace('#include <map_fragment>',`vec3 wn=normalize(vWN+vec3(0.,1e-4,0.));vec3 bw=pow(abs(wn),vec3(5.))+1e-4;bw/=(bw.x+bw.y+bw.z);vec3 P=vWP*.24;
float top=smoothstep(.5,.85,wn.y);vec3 rc=tri(tRC,P,bw);vec3 dc=texture2D(tDC,vWP.xz*.42).rgb;diffuseColor.rgb*=mix(rc,dc,top);`)
   .replace('#include <roughnessmap_fragment>',`float roughnessFactor=roughness*mix(tri(tRR,P,bw).g,texture2D(tDR,vWP.xz*.42).g,top);`)
   .replace('#include <normal_fragment_maps>',`{vec3 tX=texture2D(tRN,P.zy).xyz*2.-1.,tY=mix(texture2D(tRN,P.xz).xyz,texture2D(tDN,vWP.xz*.42).xyz,top)*2.-1.,tZ=texture2D(tRN,P.xy).xyz*2.-1.;
tX.xy*=1.3;tY.xy*=1.3;tZ.xy*=1.3;
tX=vec3(tX.xy+wn.zy,abs(tX.z)*wn.x);tY=vec3(tY.xy+wn.xz,abs(tY.z)*wn.y);tZ=vec3(tZ.xy+wn.xy,abs(tZ.z)*wn.z);
vec3 wN=normalize(tX.zyx*bw.x+tY.xzy*bw.y+tZ.xyz*bw.z+vec3(0.,1e-4,0.));normal=normalize((viewMatrix*vec4(wN,0.)).xyz);}`)};
 m.customProgramCacheKey=()=>'cave-tri';return m}

// nav graph for the demon
export function buildGraph(){const adj={};for(const k in NODES)adj[k]=[];for(const[a,b,,f]of EDGES){if(f==='crawl')continue;adj[a].push([b,f]);adj[b].push([a,f])}return adj}
export function nearestNode(x,y,z){let best=null,bd=1e9;for(const k in NODES){const p=NODES[k].p,d=(p[0]-x)**2+((p[1]-y)*2)**2+(p[2]-z)**2;if(d<bd){bd=d;best=k}}return best}
