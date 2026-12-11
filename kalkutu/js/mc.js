// Small marching-cubes mesher: turns a distance field into a mesh.
// f(x,y,z) < 0 means open air, > 0 means solid rock; faces point into the air.
import * as THREE from 'three';
import {edgeTable,triTable} from 'three/addons/objects/MarchingCubes.js';
const CO=[[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,0,1],[1,0,1],[1,1,1],[0,1,1]],ED=[[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]];
export function polygonize(f,min,max,V){
 const NX=Math.ceil((max[0]-min[0])/V)+1,NY=Math.ceil((max[1]-min[1])/V)+1,NZ=Math.ceil((max[2]-min[2])/V)+1;
 const F=new Float32Array(NX*NY*NZ),idx=(i,j,k)=>(k*NY+j)*NX+i;
 for(let k=0;k<NZ;k++)for(let j=0;j<NY;j++)for(let i=0;i<NX;i++)F[idx(i,j,k)]=f(min[0]+i*V,min[1]+j*V,min[2]+k*V);
 const g=(i,j,k,a)=>{const c=[i,j,k],lo=c.slice(),hi=c.slice();lo[a]=Math.max(0,c[a]-1);hi[a]=Math.min([NX,NY,NZ][a]-1,c[a]+1);return F[idx(...hi)]-F[idx(...lo)]};
 const P=[],N=[],vl=new Float32Array(36),nl=new Float32Array(36),val=new Float32Array(8);
 for(let k=0;k<NZ-1;k++)for(let j=0;j<NY-1;j++)for(let i=0;i<NX-1;i++){let ci=0;
  for(let c=0;c<8;c++){const o=CO[c];val[c]=F[idx(i+o[0],j+o[1],k+o[2])];if(val[c]<0)ci|=1<<c}
  const em=edgeTable[ci];if(!em)continue;
  for(let e=0;e<12;e++){if(!(em&(1<<e)))continue;const[a,b]=ED[e],A=CO[a],B=CO[b],mu=val[a]/(val[a]-val[b]);
   const ax=i+A[0],ay=j+A[1],az=k+A[2],bx=i+B[0],by=j+B[1],bz=k+B[2];
   vl[e*3]=min[0]+(ax+(bx-ax)*mu)*V;vl[e*3+1]=min[1]+(ay+(by-ay)*mu)*V;vl[e*3+2]=min[2]+(az+(bz-az)*mu)*V;
   let nx=0,ny=0,nz=0;for(const[w,x,y,z]of[[1-mu,ax,ay,az],[mu,bx,by,bz]]){nx-=w*g(x,y,z,0);ny-=w*g(x,y,z,1);nz-=w*g(x,y,z,2)}
   const L0=Math.hypot(nx,ny,nz),L=L0>1e-9?L0:1;nl[e*3]=nx/L;nl[e*3+1]=L0>1e-9?ny/L:1;nl[e*3+2]=nz/L}
  const tb=ci*16;for(let t=0;triTable[tb+t]!==-1;t+=3){const e0=triTable[tb+t],e1=triTable[tb+t+1],e2=triTable[tb+t+2];
   const ux=vl[e1*3]-vl[e0*3],uy=vl[e1*3+1]-vl[e0*3+1],uz=vl[e1*3+2]-vl[e0*3+2],wx=vl[e2*3]-vl[e0*3],wy=vl[e2*3+1]-vl[e0*3+1],wz=vl[e2*3+2]-vl[e0*3+2];
   const cx=uy*wz-uz*wy,cy=uz*wx-ux*wz,cz=ux*wy-uy*wx,s=cx*(nl[e0*3]+nl[e1*3]+nl[e2*3])+cy*(nl[e0*3+1]+nl[e1*3+1]+nl[e2*3+1])+cz*(nl[e0*3+2]+nl[e1*3+2]+nl[e2*3+2]);
   for(const e of(s>=0?[e0,e1,e2]:[e0,e2,e1])){P.push(vl[e*3],vl[e*3+1],vl[e*3+2]);N.push(nl[e*3],nl[e*3+1],nl[e*3+2])}}}
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(P,3));geo.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));return geo}
