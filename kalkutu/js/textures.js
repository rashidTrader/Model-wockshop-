// Procedural PBR textures: colour (albedo), normal and roughness maps, all made in code.
import * as THREE from 'three';
import {rng,tileFbm,tileWorley,norm01,canvasFrom,normalCanvas,clamp01,sstep,lerp} from './noise.js';

export function T(c,srgb,rep=1){const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(rep,rep);t.anisotropy=8;if(srgb)t.colorSpace=THREE.SRGBColorSpace;return t}
const mixc=(a,b,t,o)=>{o[0]=lerp(a[0],b[0],t);o[1]=lerp(a[1],b[1],t);o[2]=lerp(a[2],b[2],t)};
function set(col,h,S,str,rough){return{map:T(col,true),normalMap:T(normalCanvas(h,S,str)),roughnessMap:rough?T(rough):null}}

export function rockTex(S){const r=rng(11);const f=tileFbm(S,4,6,r),g=tileFbm(S,8,4,r),st=tileFbm(S,2,3,r),stain=tileFbm(S,3,4,r),wet=tileFbm(S,2,4,r),mk=tileFbm(S,3,5,r),mk2=tileFbm(S,6,4,r);
 const w1=tileWorley(S,5,r),w2=tileWorley(S,13,r);const h=new Float32Array(S*S),cr=new Float32Array(S*S);
 for(let i=0;i<S*S;i++){const y=((i/S)|0)/S;const m1=sstep(.5,.72,mk[i]),m2=sstep(.45,.7,mk2[i]);const c1=1-(1-sstep(0,.035,w1.f2[i]-w1.f1[i]))*m1,c2=1-(1-sstep(0,.03,w2.f2[i]-w2.f1[i]))*m2*.7;
  const strata=Math.sin((y*5+st[i]*2.5)*Math.PI*2)*.5+.5;cr[i]=(1-c1)*.8+(1-c2)*.35;
  h[i]=f[i]*.55+(1-Math.abs(g[i]*2-1))*.3+strata*.07-(1-c1)*.22-(1-c2)*.06+w2.f1[i]*.04*m2}
 norm01(h);const o2=[0,0,0];
 const col=canvasFrom(S,(i,o)=>{mixc([58,53,47],[128,118,104],h[i],o);const s=sstep(.55,.8,stain[i]);mixc(o,[112,68,42],s*.55,o2);o[0]=o2[0];o[1]=o2[1];o[2]=o2[2];
  const w=sstep(.6,.8,wet[i]);const k=(1-cr[i]*.55)*(1-w*.35);o[0]*=k;o[1]*=k;o[2]*=k});
 const ro=canvasFrom(S,(i,o)=>{const w=sstep(.6,.8,wet[i]);const v=(.92-w*.5+cr[i]*.05)*255;o[0]=o[1]=o[2]=v});
 return set(col,h,S,7,ro)}

export function dirtTex(S){const r=rng(21);const f=tileFbm(S,6,5,r),dmp=tileFbm(S,3,4,r),w=tileWorley(S,22,r),w2=tileWorley(S,48,r),tint=tileFbm(S,16,2,r);
 const h=new Float32Array(S*S);for(let i=0;i<S*S;i++){const peb=clamp01(1-w.f1[i]*1.6),peb2=clamp01(1-w2.f1[i]*1.8);h[i]=f[i]*.35+peb*peb*.45+peb2*.2}norm01(h);
 const col=canvasFrom(S,(i,o)=>{const peb=clamp01(1-w.f1[i]*1.6);mixc([46,40,34],[92,86,78],h[i],o);if(peb>.45){const t=tint[i];o[0]=lerp(o[0],100+t*40,.5);o[1]=lerp(o[1],96+t*36,.5);o[2]=lerp(o[2],90+t*30,.5)}
  const d=sstep(.5,.75,dmp[i]);o[0]*=1-d*.4;o[1]*=1-d*.4;o[2]*=1-d*.38});
 const ro=canvasFrom(S,(i,o)=>{const d=sstep(.5,.75,dmp[i]);o[0]=o[1]=o[2]=(.95-d*.5)*255});
 return set(col,h,S,5,ro)}

export function skinTex(S){const r=rng(31);const w=tileWorley(S,18,r),w2=tileWorley(S,40,r),f=tileFbm(S,4,5,r),m=tileFbm(S,2,4,r),v=tileFbm(S,8,3,r);
 const h=new Float32Array(S*S),cr=new Float32Array(S*S);
 for(let i=0;i<S*S;i++){const c=sstep(0,.12,w.f2[i]-w.f1[i]),c2=sstep(0,.1,w2.f2[i]-w2.f1[i]);cr[i]=(1-c)*sstep(.45,.7,m[i]);const rid=1-Math.abs(v[i]*2-1);h[i]=c*.22+c2*.18+f[i]*.35+rid*rid*.35}norm01(h);
 const col=canvasFrom(S,(i,o)=>{mixc([30,24,22],[74,58,50],h[i]*.8+m[i]*.3,o);const red=sstep(.55,.8,m[i]);o[0]+=red*22;
  const vein=sstep(.47,.5,v[i])*(1-sstep(.5,.53,v[i]));o[0]=lerp(o[0],70,vein*.4);o[1]=lerp(o[1],22,vein*.4);o[2]=lerp(o[2],24,vein*.4);o[0]*=1-cr[i]*.3;o[1]*=1-cr[i]*.35;o[2]*=1-cr[i]*.35});
 const em=canvasFrom(S,(i,o)=>{const e=sstep(.75,1,cr[i])*sstep(.5,.8,m[i]);o[0]=e*255;o[1]=e*70;o[2]=e*12});
 const ro=canvasFrom(S,(i,o)=>{o[0]=o[1]=o[2]=(.55+h[i]*.3)*255});
 const s=set(col,h,S,5,ro);s.emissiveMap=T(em,true);return s}

export function hornTex(S){const r=rng(41);const f=tileFbm(S,4,4,r),g=tileFbm(S,16,3,r);const h=new Float32Array(S*S);
 for(let i=0;i<S*S;i++){const x=(i%S)/S;h[i]=(Math.sin(x*Math.PI*2*38+f[i]*4)*.5+.5)*.28+g[i]*.42+f[i]*.3}norm01(h);
 const col=canvasFrom(S,(i,o)=>{const x=(i%S)/S;mixc([150,128,96],[22,18,15],sstep(.25,1,x),o);const k=.82+h[i]*.22;o[0]*=k;o[1]*=k;o[2]*=k});
 const ro=canvasFrom(S,(i,o)=>{o[0]=o[1]=o[2]=(.45+h[i]*.35)*255});return set(col,h,S,3,ro)}

export function wingTex(S){const r=rng(51);const f=tileFbm(S,4,5,r),w=tileWorley(S,9,r);const h=new Float32Array(S*S);
 for(let i=0;i<S*S;i++){const vein=1-sstep(0,.05,w.f2[i]-w.f1[i]);h[i]=vein*.6+f[i]*.4}
 const col=canvasFrom(S,(i,o)=>{const vein=1-sstep(0,.05,w.f2[i]-w.f1[i]);mixc([46,20,18],[86,40,34],f[i],o);o[0]=lerp(o[0],24,vein*.6);o[1]=lerp(o[1],8,vein*.6);o[2]=lerp(o[2],8,vein*.6)});
 return set(col,h,S,4,null)}

export function boneTex(S){const r=rng(61);const f=tileFbm(S,4,5,r),g=tileFbm(S,24,2,r);const h=new Float32Array(S*S);for(let i=0;i<S*S;i++)h[i]=f[i]*.7+g[i]*.3;
 const col=canvasFrom(S,(i,o)=>{mixc([110,96,74],[196,184,158],f[i],o);const d=sstep(.6,.85,g[i]);o[0]*=1-d*.3;o[1]*=1-d*.35;o[2]*=1-d*.4});return set(col,h,S,3,null)}

export function woodTex(S){const r=rng(71);const f=tileFbm(S,2,4,r),g=tileFbm(S,32,2,r);const h=new Float32Array(S*S);
 for(let i=0;i<S*S;i++){const y=((i/S)|0)/S,x=(i%S)/S;const grain=Math.sin((y*40+f[i]*6+x*.5)*Math.PI)*.5+.5;const plank=(y*4)%1;h[i]=grain*.4+g[i]*.3+(plank<.03?-.6:0)}norm01(h);
 const col=canvasFrom(S,(i,o)=>{mixc([42,28,18],[104,74,48],h[i],o);const k=.75+f[i]*.4;o[0]*=k;o[1]*=k;o[2]*=k});
 const ro=canvasFrom(S,(i,o)=>{o[0]=o[1]=o[2]=(.8+g[i]*.15)*255});return set(col,h,S,4,ro)}

export function rustTex(S,base=[70,72,72]){const r=rng(81);const f=tileFbm(S,4,5,r),g=tileFbm(S,16,3,r);const h=new Float32Array(S*S);for(let i=0;i<S*S;i++)h[i]=f[i]*.6+g[i]*.4;
 const col=canvasFrom(S,(i,o)=>{const rust=sstep(.45,.7,f[i]);mixc(base,[96,48,24],rust,o);const k=.75+g[i]*.4;o[0]*=k;o[1]*=k;o[2]*=k});
 const ro=canvasFrom(S,(i,o)=>{const rust=sstep(.45,.7,f[i]);o[0]=o[1]=o[2]=(.4+rust*.5)*255});
 const mt=canvasFrom(S,(i,o)=>{const rust=sstep(.45,.7,f[i]);o[0]=o[1]=o[2]=0;o[2]=(1-rust)*230});
 const s=set(col,h,S,3,ro);s.metalnessMap=T(mt);return s}

export function fabricTex(S,c){const r=rng(91);const f=tileFbm(S,8,3,r);const h=new Float32Array(S*S);for(let i=0;i<S*S;i++){const x=i%S,y=(i/S)|0;h[i]=((x>>1)+(y>>1))%2*.3+f[i]*.7}
 const col=canvasFrom(S,(i,o)=>{const k=.7+f[i]*.45;o[0]=c[0]*k;o[1]=c[1]*k;o[2]=c[2]*k});return set(col,h,S,2,null)}

export function barkTex(S){const r=rng(101);const f=tileFbm(S,4,4,r),w=tileWorley(S,10,r);const h=new Float32Array(S*S);for(let i=0;i<S*S;i++){const x=(i%S)/S;h[i]=Math.abs(Math.sin((x*9+f[i]*2)*Math.PI))*.6+w.f1[i]*.4}norm01(h);
 const col=canvasFrom(S,(i,o)=>{mixc([28,20,14],[86,66,50],h[i],o)});return set(col,h,S,5,null)}

export function grassTex(S){const r=rng(111);const f=tileFbm(S,8,5,r),g=tileFbm(S,64,1,r);const h=new Float32Array(S*S);for(let i=0;i<S*S;i++)h[i]=f[i]*.5+g[i]*.5;
 const col=canvasFrom(S,(i,o)=>{mixc([22,30,14],[60,74,34],h[i],o);const d=sstep(.6,.8,f[i]);o[0]=lerp(o[0],70,d*.5);o[1]=lerp(o[1],56,d*.5);o[2]=lerp(o[2],38,d*.5)});return set(col,h,S,3,null)}

// labels and printed things
function c2d(w,h,draw){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);return c}
export const labels={
 battery:()=>T(c2d(256,128,(g,w,h)=>{g.fillStyle='#141414';g.fillRect(0,0,w,h);g.fillStyle='#c27a1c';g.fillRect(0,0,w*.3,h);g.fillStyle='#e9a73a';g.fillRect(w*.3,0,6,h);
  g.fillStyle='#f2efe6';g.font='bold 34px Arial';g.save();g.translate(w*.62,h/2);g.fillText('VOLTA',-52,-6);g.font='bold 20px Arial';g.fillText('AA  1.5V',-44,24);g.restore();
  g.fillStyle='#e9a73a';g.font='bold 26px Arial';g.fillText('+',16,h/2+8)}),true),
 can:()=>T(c2d(512,256,(g,w,h)=>{const gr=g.createLinearGradient(0,0,0,h);gr.addColorStop(0,'#7a1712');gr.addColorStop(1,'#4a0c09');g.fillStyle=gr;g.fillRect(0,0,w,h);
  g.fillStyle='#e8c34a';g.fillRect(0,h*.18,w,8);g.fillRect(0,h*.78,w,8);g.fillStyle='#f3ead2';g.font='bold 56px Georgia';g.fillText('RAJMA',60,h*.58);g.font='22px Arial';g.fillText('Ready to eat · 400 g',64,h*.72);
  g.fillStyle='#8a4a1c';for(let i=0;i<14;i++){g.beginPath();g.ellipse(360+(i%5)*24,90+(i/5|0)*30,12,8,i,0,7);g.fill()}}),true),
 biscuit:()=>T(c2d(512,256,(g,w,h)=>{g.fillStyle='#e8c23a';g.fillRect(0,0,w,h);g.fillStyle='#b32a1e';g.fillRect(0,0,w,h*.25);g.fillStyle='#fff';g.font='bold 52px Arial';g.fillText('CHAI',30,h*.2);
  g.fillStyle='#5a3212';g.font='bold 40px Georgia';g.fillText('Biscuits',40,h*.62);for(let i=0;i<4;i++){g.fillStyle='#c98b3c';g.beginPath();g.arc(330+i*38,h*.6,30,0,7);g.fill();g.fillStyle='#a8692a';for(let k=0;k<5;k++){g.beginPath();g.arc(320+i*38+(k%3)*8,h*.55+(k>>1)*10,2,0,7);g.fill()}}}),true),
 water:()=>T(c2d(512,128,(g,w,h)=>{g.fillStyle='#e7f1f6';g.fillRect(0,0,w,h);g.fillStyle='#1d6fb4';g.fillRect(0,0,w,h*.3);g.fillRect(0,h*.82,w,h*.18);
  g.fillStyle='#fff';g.font='bold 30px Arial';g.fillText('HIMJAL',150,h*.24);g.fillStyle='#1d6fb4';g.font='bold 24px Arial';g.fillText('Packaged drinking water · 1 L',100,h*.64)}),true),
 medkit:()=>T(c2d(256,256,(g,w,h)=>{g.fillStyle='#b81b16';g.fillRect(0,0,w,h);g.fillStyle='#f4f1ea';g.fillRect(w*.38,h*.18,w*.24,h*.64);g.fillRect(w*.18,h*.38,w*.64,h*.24)}),true),
 paper:(lines)=>T(c2d(512,640,(g,w,h)=>{g.fillStyle='#d9ccad';g.fillRect(0,0,w,h);for(let i=0;i<60;i++){g.fillStyle=`rgba(90,60,30,${Math.random()*.08})`;g.beginPath();g.arc(Math.random()*w,Math.random()*h,10+Math.random()*80,0,7);g.fill()}
  g.strokeStyle='rgba(60,70,120,.25)';for(let y=80;y<h;y+=34){g.beginPath();g.moveTo(20,y);g.lineTo(w-20,y);g.stroke()}
  g.fillStyle='#2a2318';g.font='italic 24px Georgia';let y=74;for(let i=0;i<14;i++){let x=30;for(let k=0;k<6+Math.random()*5;k++){const ww=20+Math.random()*50;g.fillRect(x,y-6+Math.random()*3,ww,2.2);x+=ww+10;if(x>w-60)break}y+=34}
  g.fillStyle='rgba(110,10,8,.75)';g.beginPath();g.ellipse(w*.7,h*.8,50,30,.4,0,7);g.fill()}),true),
 phone:()=>T(c2d(256,512,(g,w,h)=>{g.fillStyle='#05070a';g.fillRect(0,0,w,h);const gr=g.createLinearGradient(0,0,0,h);gr.addColorStop(0,'#1c2a44');gr.addColorStop(1,'#0a0f18');g.fillStyle=gr;g.fillRect(10,10,w-20,h-20);
  g.fillStyle='#e8eef8';g.font='bold 54px Arial';g.fillText('3:07',60,120);g.font='18px Arial';g.fillText('Battery 4%',80,150);g.fillStyle='rgba(255,255,255,.12)';g.fillRect(24,300,w-48,70);g.fillStyle='#fff';g.font='16px Arial';g.fillText('1 video · 0:41',40,342)}),true),
 exit:()=>T(c2d(256,128,(g,w,h)=>{g.fillStyle='#2a1c10';g.fillRect(0,0,w,h);g.fillStyle='#d8c290';g.font='bold 40px Georgia';g.fillText('EXIT ↑',50,80)}),true),
};
