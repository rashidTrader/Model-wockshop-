// 3D models. Every part is first a plain blockout shape (clay), then gets its textured material.
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as TX from './textures.js';
import {rng,n3,fbm3} from './noise.js';

export const TEX={};
export function initTextures(S){Object.assign(TEX,{rock:TX.rockTex(S),dirt:TX.dirtTex(S),skin:TX.skinTex(S),horn:TX.hornTex(S/2),wing:TX.wingTex(S/2),bone:TX.boneTex(S/2),
 wood:TX.woodTex(S/2),rust:TX.rustTex(S/2),iron:TX.rustTex(S/2,[44,44,46]),bark:TX.barkTex(S/2),grass:TX.grassTex(S/2),
 tentO:TX.fabricTex(128,[176,82,26]),tentB:TX.fabricTex(128,[34,70,120]),jacketR:TX.fabricTex(128,[120,30,28]),jacketG:TX.fabricTex(128,[54,74,44]),jacketB:TX.fabricTex(128,[40,46,66]),bag:TX.fabricTex(128,[42,58,48]),
 lBattery:TX.labels.battery(),lCan:TX.labels.can(),lBiscuit:TX.labels.biscuit(),lWater:TX.labels.water(),lMed:TX.labels.medkit(),lPhone:TX.labels.phone(),lPaper:TX.labels.paper(),lExit:TX.labels.exit()})}

const V3=THREE.Vector3,V2=THREE.Vector2;
// material with its blockout twin
function M(mat,clay=0x8c8a86){mat.userData.clay=new THREE.MeshStandardMaterial({color:clay,roughness:.85,side:mat.side,flatShading:false});return mat}
export function setLook(root,mode){root.traverse(o=>{if(!o.isMesh||!o.material)return;if(!o.userData.texMat)o.userData.texMat=o.material;const c=o.userData.texMat.userData&&o.userData.texMat.userData.clay;if(c)o.material=mode==='clay'?c:o.userData.texMat})}
const grp=(p,x=0,y=0,z=0)=>{const g=new THREE.Group();g.position.set(x,y,z);p&&p.add(g);return g};
function mesh(geo,mat,parent,x=0,y=0,z=0,rx=0,ry=0,rz=0,shadow=true){const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.rotation.set(rx,ry,rz);m.castShadow=shadow;m.receiveShadow=true;parent&&parent.add(m);return m}

export function fixN(g){const n=g.attributes.normal;if(!n)return g;for(let i=0;i<n.count;i++){const x=n.getX(i),y=n.getY(i),z=n.getZ(i),L=Math.hypot(x,y,z);if(!(L>1e-6))n.setXYZ(i,0,1,0);else if(Math.abs(L-1)>1e-3)n.setXYZ(i,x/L,y/L,z/L)}n.needsUpdate=true;return g}
export function smoothN(g){g.computeVertexNormals();const p=g.attributes.position,n=g.attributes.normal,map=new Map();
 for(let i=0;i<p.count;i++){const k=Math.round(p.getX(i)*1e4)+','+Math.round(p.getY(i)*1e4)+','+Math.round(p.getZ(i)*1e4);const e=map.get(k);if(e)e.push(i);else map.set(k,[i])}
 for(const ids of map.values()){if(ids.length<2)continue;let x=0,y=0,z=0;for(const i of ids){x+=n.getX(i);y+=n.getY(i);z+=n.getZ(i)}const L=Math.hypot(x,y,z)||1;for(const i of ids)n.setXYZ(i,x/L,y/L,z/L)}return fixN(g)}
// deformed sphere
export function blob(sx,sy,sz,fn,ws=28,hs=20){const g=new THREE.SphereGeometry(1,ws,hs),p=g.attributes.position,v=new V3();
 for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i);const u=v.clone();if(fn)fn(v,u);p.setXYZ(i,v.x*sx,v.y*sy,v.z*sz)}return smoothN(g)}
// tapered, bumpy limb hanging down from its joint (0,0,0) to (0,-len,0)
export function limb(len,r0,r1,o={}){const g=new THREE.CylinderGeometry(1,1,1,o.rs||14,o.hs||16,false),p=g.attributes.position,v=new V3(),sd=o.seed||len*7;
 for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i);const t=.5-v.y;let r=r0+(r1-r0)*t;r+=(o.bulge||0)*Math.sin(Math.PI*Math.min(1,t*1.15))**2;
  r+=(o.knob||0)*Math.exp(-((t-1)**2)/.012)+(o.knobTop||0)*Math.exp(-(t*t)/.012);const a=Math.atan2(v.z,v.x);r*=1+n3(Math.cos(a)*1.5+sd,t*len*8,Math.sin(a)*1.5)*(o.bump??.14);
  if(t<.001||t>.999)r*=Math.hypot(v.x,v.z)>.99?1:.8;p.setXYZ(i,v.x*r,-t*len,v.z*r*(o.flat||1))}return smoothN(g)}
// tapered tube along a curve
function taperTube(pts,r0,r1,seg=40,rad=12){const c=new THREE.CatmullRomCurve3(pts);const g=new THREE.TubeGeometry(c,seg,1,rad,false),p=g.attributes.position,v=new V3();
 for(let i=0;i<=seg;i++){const t=i/seg,ctr=c.getPointAt(t),r=r0+(r1-r0)*Math.pow(t,.8);for(let j=0;j<=rad;j++){const k=i*(rad+1)+j;v.fromBufferAttribute(p,k).sub(ctr).multiplyScalar(r);p.setXYZ(k,ctr.x+v.x,ctr.y+v.y,ctr.z+v.z)}}
 g.computeVertexNormals();return g}
const cone=(r,h,s=8)=>{const g=new THREE.ConeGeometry(r,h,s);g.translate(0,h/2,0);return g};

/* ================= KALKUTU ================= */
export function buildKalkutu(){
 const S=TEX.skin;
 const mSkin=M(new THREE.MeshStandardMaterial({map:S.map,normalMap:S.normalMap,normalScale:new V2(1.5,1.5),roughnessMap:S.roughnessMap,roughness:1,emissiveMap:S.emissiveMap,emissive:0xff5512,emissiveIntensity:.5}),0x85827c);
 const mHorn=M(new THREE.MeshStandardMaterial({map:TEX.horn.map,normalMap:TEX.horn.normalMap,roughnessMap:TEX.horn.roughnessMap,roughness:1}),0xa29d93);
 const mTooth=M(new THREE.MeshStandardMaterial({color:0xcbbd98,roughness:.32}),0xb8b5ae);
 const mClaw=M(new THREE.MeshStandardMaterial({color:0x17120e,roughness:.22}),0x66645f);
 const mEye=M(new THREE.MeshStandardMaterial({color:0x050200,emissive:0xff9a1a,emissiveIntensity:7}),0xe0e0e0);
 const mDark=M(new THREE.MeshStandardMaterial({color:0x140202,roughness:.4}),0x55534f);
 const mWing=M(new THREE.MeshStandardMaterial({map:TEX.wing.map,normalMap:TEX.wing.normalMap,roughness:.62,side:THREE.DoubleSide,emissive:0x2a0402,emissiveIntensity:.35}),0x96928b);
 const R={},root=new THREE.Group();R.root=root;
 const hips=grp(root,0,1.3,0);R.hips=hips;
 mesh(blob(.19,.15,.15,v=>{v.y*=v.y<0?.8:1}),mSkin,hips,0,.02,0);
 // torso: ribs, sunken belly, spine with spikes
 const torso=grp(hips,0,.05,0);R.torso=torso;
 {const g=new THREE.CylinderGeometry(1,1,1,28,36,false),p=g.attributes.position,v=new V3();
  for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i);const t=v.y+.5,a=Math.atan2(v.z,v.x),front=Math.max(0,Math.sin(a)),back=Math.max(0,-Math.sin(a));
   let w=.17-.05*Math.sin(Math.min(1,t/.45)*Math.PI)*.8+.07*Math.max(0,(t-.45)/.55);w+=.05*Math.max(0,(t-.8)/.2);
   let d=.12-.035*Math.sin(Math.min(1,t/.45)*Math.PI)+.03*Math.max(0,(t-.45)/.55);
   let r=1;if(t>.42&&t<.86)r+=.07*Math.pow(Math.max(0,Math.sin((t-.42)*Math.PI*13)),3)*(1-back*.8);
   r+=.09*back*Math.exp(-(Math.cos(a)**2)/.01)*Math.pow(Math.max(0,Math.sin(t*Math.PI*18)),2);
   r*=1+n3(Math.cos(a)*2,t*6,Math.sin(a)*2)*.06;if(t>.97)r*=.6+(1-t)*10;
   p.setXYZ(i,v.x*w*r,t*.74,v.z*d*r*(v.z<0?.9:1))}
  smoothN(g);mesh(g,mSkin,torso)}
 for(let k=0;k<7;k++){const s=mesh(cone(.018-k*.0015,.08-k*.006),mClaw,torso,0,.18+k*.08,-.13+k*.004,-1.2)}
 // neck + head
 const neck=grp(torso,0,.72,.04);R.neck=neck;mesh(limb(.24,.05,.065,{knob:.01}),mSkin,neck,0,0,0,Math.PI);
 const head=grp(neck,0,.24,.02);R.head=head;
 mesh(blob(.12,.14,.16,(v,u)=>{const z=u.z,y=u.y,x=u.x;if(z>.2){const s=Math.exp(-((x-.42)**2+(y-.3)**2)/.03)+Math.exp(-((x+.42)**2+(y-.3)**2)/.03);v.multiplyScalar(1-.18*s*z)}
  if(y>.3&&z>.3)v.z*=1+.12*Math.exp(-((y-.45)**2)/.02);v.multiplyScalar(1+n3(x*4,y*4,z*4)*.05)}),mSkin,head,0,.04,0);
 mesh(blob(.08,.07,.12,(v,u)=>{v.multiplyScalar(1+n3(u.x*5+3,u.y*5,u.z*5)*.05)}),mSkin,head,0,-.04,.15);
 mesh(blob(.13,.03,.05),mSkin,head,0,.095,.12,-.25);
 for(const s of[-1,1]){mesh(blob(.04,.028,.06),mSkin,head,s*.085,-.01,.09);mesh(new THREE.SphereGeometry(.03,14,10),mDark,head,s*.055,.05,.135);
  const e=mesh(new THREE.SphereGeometry(.014,12,8),mEye,head,s*.055,.05,.157,0,0,0,false);(R.eyes||(R.eyes=[])).push(e);
  mesh(cone(.012,.03),mDark,head,s*.018,-.02,.27,Math.PI/2);// nostrils
  mesh(cone(.035,.16,10),mSkin,head,s*.12,.08,-.04,-.5,0,s*-1.1);// pointed ears
  const sx=s;const pts=[[.08,.12,.02],[.17,.22,-.03],[.3,.27,-.15],[.38,.17,-.3],[.36,.0,-.28],[.3,-.06,-.14],[.33,.02,.0],[.42,.1,.06]].map(q=>new V3(q[0]*sx,q[1],q[2]));
  mesh(taperTube(pts,.06,.008),mHorn,head)}
 for(let k=0;k<6;k++){const z=.07+k*.035,x=.055-k*.004;for(const s of[-1,1])mesh(cone(k===1?.012:.007,k===1?.075:.04,6),mTooth,head,s*x,-.085,z,Math.PI)}
 mesh(blob(.07,.04,.13),mDark,head,0,-.1,.12);
 const jaw=grp(head,0,-.08,.02);R.jaw=jaw;mesh(blob(.07,.028,.15,v=>{if(v.z>0)v.x*=1-v.z*.35}),mSkin,jaw,0,-.03,.12);
 for(let k=0;k<6;k++){const z=.08+k*.035,x=.05-k*.004;for(const s of[-1,1])mesh(cone(k===0?.011:.007,k===0?.07:.04,6),mTooth,jaw,s*x,-.01,z)}
 // arms
 const arm=s=>{const sh=grp(torso,s*.26,.62,0);mesh(new THREE.SphereGeometry(.07,16,12),mSkin,sh);mesh(limb(.48,.07,.05,{bulge:.018,knob:.02}),mSkin,sh);
  const el=grp(sh,0,-.48,0);mesh(limb(.52,.055,.035,{bulge:.012,knob:.018}),mSkin,el);const ha=grp(el,0,-.52,0);mesh(blob(.04,.06,.022),mSkin,ha,0,-.05,0);
  for(let f=0;f<4;f++){const fx=(f-1.5)*.025,th=f===3;const fg=grp(ha,th?s*.04:fx,th?-.03:-.1,th?.02:0);fg.rotation.set(th?-.6:-.25,0,th?s*.6:(f-1.5)*.08);
   mesh(limb(th?.08:.13,.011,.008,{knob:.004}),mSkin,fg);const f2=grp(fg,0,th?-.08:-.13,0);f2.rotation.x=-.5;mesh(limb(.1,.009,.006),mSkin,f2);mesh(cone(.008,.07,6),mClaw,f2,0,-.1,0,Math.PI)}
  return{sh,el,ha}};
 R.armL=arm(-1);R.armR=arm(1);
 // digitigrade legs
 const leg=s=>{const th=grp(hips,s*.13,-.02,0);mesh(limb(.56,.095,.06,{bulge:.035,knob:.025}),mSkin,th);const kn=grp(th,0,-.56,0);mesh(limb(.55,.06,.04,{knob:.018,bulge:.01}),mSkin,kn);
  const an=grp(kn,0,-.55,0);mesh(limb(.38,.042,.03,{knob:.015}),mSkin,an);const ft=grp(an,0,-.38,0);mesh(blob(.05,.03,.09),mSkin,ft,0,-.01,.05);
  for(let k=-1;k<=1;k++)mesh(cone(.014,.09,6),mClaw,ft,k*.03,-.02,.13,Math.PI/2+.25,0,0);mesh(cone(.012,.06,6),mClaw,ft,0,0,-.04,-Math.PI/2-.3);return{th,kn,an,ft}};
 R.legL=leg(-1);R.legR=leg(1);
 // tail
 R.tail=[];{let p=hips;for(let k=0;k<10;k++){const g=grp(p,0,k?-.13:-.05,k?0:-.12);if(!k)g.rotation.x=-2.2;mesh(limb(.14,.045-k*.0038,.04-k*.0038,{bump:.06}),mSkin,g);R.tail.push(g);p=g}
  mesh(blob(.06,.09,.012),mClaw,p,0,-.18,0)}
 // wings: bones + a membrane rebuilt every frame between the finger bones
 const wing=s=>{const rt=grp(torso,s*.1,.56,-.11);const hu=grp(rt);mesh(limb(.46,.04,.03,{knob:.02}),mSkin,hu);const fo=grp(hu,0,-.46,0);mesh(limb(.72,.03,.02,{knob:.016}),mSkin,fo);
  const wr=grp(fo,0,-.72,0);mesh(cone(.012,.07,6),mClaw,wr,0,0,0,-.6);const fing=[];const L=[1.1,1.0,.86,.7];
  for(let k=0;k<4;k++){const f=grp(wr);mesh(limb(L[k],.016,.005,{bump:.05}),mSkin,f);const tip=grp(f,0,-L[k],0);fing.push({f,tip})}
  const n=63,pos=new Float32Array(n*3),uv=new Float32Array(n*2),ind=[];let vi=0;
  for(let pnl=0;pnl<4;pnl++){for(let r=0;r<5;r++)for(let c=0;c<3;c++){uv[vi*2]=(pnl+c/2)/4;uv[vi*2+1]=r/4;vi++}const b=pnl*15;
   for(let r=0;r<4;r++)for(let c=0;c<2;c++){const a=b+r*3+c;ind.push(a,a+3,a+1,a+1,a+3,a+4)}}
  ind.push(60,61,62);const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('uv',new THREE.BufferAttribute(uv,2));g.setIndex(ind);
  const mem=mesh(g,mWing,rt);mem.frustumCulled=false;return{rt,hu,fo,wr,fing,mem,side:s}};
 R.wingL=wing(-1);R.wingR=wing(1);
 root.traverse(o=>{if(o.isMesh)o.castShadow=true});
 R.mats={mSkin,mEye};R.eyeBase=7;
 attachKMesh(R);
 return R}

const _a=new V3(),_b=new V3(),_c=new V3(),_w=new V3(),_e=new V3(),_s=new V3(),_hp=new V3();

/* ===== the player-supplied Kalkutu mesh: coloured from its turntable video, skinned onto the procedural rig ===== */
export const KM={bin:null};
const KT=(x,y,z)=>new V3(x*1.28,(y+1)*1.28,(z-.08)*1.28);
function kmMat(det,wing){const m=new THREE.MeshStandardMaterial({vertexColors:true,roughness:wing?.5:.66,side:wing?THREE.DoubleSide:THREE.FrontSide,emissive:wing?0x1a0202:0x080201,emissiveIntensity:1});
 m.onBeforeCompile=s=>{s.uniforms.uDet={value:det};s.uniforms.uVein={value:TEX.wing.map};
  s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute float kmask;varying vec3 vRest,vRN;varying float vMask;').replace('#include <begin_vertex>','#include <begin_vertex>\nvRest=position;vRN=normal;vMask=kmask;');
  s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
uniform sampler2D uDet,uVein;varying vec3 vRest,vRN;varying float vMask;float kmH=.5;
vec3 tri(sampler2D t,vec3 p,vec3 bw,float k){return texture2D(t,p.zy*k).rgb*bw.x+texture2D(t,p.xz*k).rgb*bw.y+texture2D(t,p.xy*k).rgb*bw.z;}`)
   .replace('#include <color_fragment>',`#include <color_fragment>
   {vec3 bw=pow(abs(normalize(vRN+vec3(0.,1e-4,0.)))+1e-3,vec3(4.));bw/=bw.x+bw.y+bw.z;
    ${wing?`vec3 v=tri(uVein,vRest,bw,1.4);float l=dot(v,vec3(.4,.4,.2));kmH=l;
     diffuseColor.rgb*=mix(vec3(.35,.12,.12),vec3(1.25,.95,.9),smoothstep(.05,.55,l));`
    :`vec3 a=tri(uDet,vRest,bw,1.25),b=tri(uDet,vRest*1.07+3.1,bw,2.9),c=tri(uDet,vRest+7.3,bw,.45);
     float l=dot(a,vec3(.3,.5,.2)),f=dot(b,vec3(.3,.5,.2)),big=dot(c,vec3(.3,.5,.2));
     // horns and claws: smooth keratin with growth rings
     float ring=.5+.5*sin(length(vRest.xz*vec2(1.,.6))*26.+vRest.y*14.);
     kmH=mix(l*.75+f*.25,.45+ring*.12,vMask);
     float cav=smoothstep(.1,.45,l*.75+f*.25);
     vec3 col=diffuseColor.rgb*mix(vec3(.55,.42,.38),vec3(1.06,1.,.97),cav);  // soft creases between scales
     col*=mix(.86,1.08,smoothstep(.25,.6,big));                              // larger blotches
     col=mix(col,col*vec3(1.12,.86,.78),.3*smoothstep(.55,.2,big));          // reddish patches
     vec3 hornc=diffuseColor.rgb*mix(.78,1.08,ring)*mix(.9,1.05,big);
     diffuseColor.rgb=mix(col*vec3(.8,.64,.57),hornc,vMask);`}}`)
   .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor*=mix(mix(1.12,.7,smoothstep(.2,.7,kmH)),.55,vMask);')
   .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
   {vec2 dH=vec2(dFdx(kmH),dFdy(kmH));vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);vec3 r1=cross(sy,normal),r2=cross(normal,sx);float fd=dot(sx,r1)*faceDirection;
    vec3 gr=sign(fd)*(dH.x*r1+dH.y*r2);vec3 nn=normalize(abs(fd)*normal-gr*${wing?'.6':'.45*(1.-vMask)'});if(all(equal(nn,nn)))normal=nn;}`)
   .replace('#include <opaque_fragment>',`{vec3 vv=normalize(vViewPosition);float rim=pow(1.-abs(dot(normal,vv)),3.);outgoingLight+=diffuseColor.rgb*vec3(.9,.25,.15)*rim*${wing?'.9':'.45*(1.-vMask)'};}
   #include <opaque_fragment>`)};
 m.customProgramCacheKey=()=>wing?'kmW3':'kmB3';
 return M(m,wing?0x8a6a68:0x9a948c)}
export function attachKMesh(R){const buf=KM.bin;if(!buf)return false;
 const h=new Uint32Array(buf,0,4),nV=h[0],nB=h[1],nW=h[2];let o=16;const pos=new Float32Array(buf,o,nV*3);o+=nV*12;const c8=new Uint8Array(buf,o,nV*4);o+=nV*4;
 const ib=new Uint16Array(buf,o,nB);o+=nB*2;const iw=new Uint16Array(buf,o,nW);
 const col=new Float32Array(nV*3),kmk=new Float32Array(nV);for(let i=0;i<nV;i++){kmk[i]=c8[i*4+3]/255;col[i*3]=(c8[i*4]/255)**2.2;col[i*3+1]=(c8[i*4+1]/255)**2.2;col[i*3+2]=(c8[i*4+2]/255)**2.2}
 // 1) rig in its idle stance, then move every joint onto the mesh's own joints
 poseKalkutu(R,'idle',0,{});R.root.position.set(0,0,0);R.root.rotation.set(0,0,0);R.root.updateMatrixWorld(true);
 const put=(g,p)=>{g.parent.updateMatrixWorld(true);g.position.copy(g.parent.worldToLocal(p.clone()));g.updateMatrixWorld(true)};
 put(R.torso,KT(0,.05,.09));put(R.neck,KT(0,.5,.2));put(R.head,KT(0,.62,.33));
 for(const[s,A,Lg]of[[-1,R.armL,R.legL],[1,R.armR,R.legR]]){put(A.sh,KT(s*.21,.47,.17));put(A.el,KT(s*.25,.02,.15));put(A.ha,KT(s*.28,-.22,.23));
  put(Lg.th,KT(s*.08,.02,.1));put(Lg.kn,KT(s*.07,-.33,.14));put(Lg.an,KT(s*.13,-.8,.08));put(Lg.ft,KT(s*.14,-.92,.12))}
 put(R.wingL.rt,KT(-.1,.42,-.02));put(R.wingR.rt,KT(.1,.42,-.02));
 // 2) skin weights: distance to each bone segment, two nearest bones
 const bones=[R.hips,R.torso,R.neck,R.head,R.armL.sh,R.armL.el,R.armL.ha,R.armR.sh,R.armR.el,R.armR.ha,R.legL.th,R.legL.kn,R.legL.an,R.legL.ft,R.legR.th,R.legR.kn,R.legR.an,R.legR.ft];
 const seg=[[0,[0,-.05,.09],[0,.12,.1]],[1,[0,.12,.1],[0,.45,.18]],[2,[0,.45,.18],[0,.58,.28]],[3,[0,.6,.33],[0,.82,.36]]];
 for(const s of[-1,1]){const b=s<0?4:7,l=s<0?10:14;seg.push([b,[s*.21,.47,.17],[s*.25,.02,.15]],[b+1,[s*.25,.02,.15],[s*.28,-.22,.23]],[b+2,[s*.28,-.22,.23],[s*.28,-.52,.27]],
  [l,[s*.08,.02,.1],[s*.07,-.33,.14]],[l+1,[s*.07,-.33,.14],[s*.13,-.8,.08]],[l+2,[s*.13,-.8,.08],[s*.14,-.92,.12]],[l+3,[s*.14,-.92,.12],[s*.14,-1,.26]])}
 const S=seg.map(([b,a,c])=>[b,KT(...a),KT(...c)]),si=new Uint16Array(nV*4),sw=new Float32Array(nV*4),p=new V3(),ab=new V3(),ap=new V3();
 for(let i=0;i<nV;i++){p.fromArray(pos,i*3);const my=p.y/1.28-1;let b1=-1,d1=1e9,b2=-1,d2=1e9;
  if(my>.6){si[i*4]=3;sw[i*4]=1;continue}
  for(const[b,A,C]of S){ab.subVectors(C,A);ap.subVectors(p,A);const t=Math.max(0,Math.min(1,ap.dot(ab)/ab.lengthSq()));const d=ap.addScaledVector(ab,-t).length();
   if(d<d1){if(b!==b1){b2=b1;d2=d1}b1=b;d1=d}else if(d<d2&&b!==b1){b2=b;d2=d}}
  let w1=1/Math.pow(d1+.01,4),w2=b2>=0?1/Math.pow(d2+.01,4):0;if(d2>d1*2.2)w2=0;const n=w1+w2;si[i*4]=b1;si[i*4+1]=Math.max(0,b2);sw[i*4]=w1/n;sw[i*4+1]=w2/n}
 const mk=(idx,wing)=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(pos),3));g.setAttribute('color',new THREE.BufferAttribute(col,3));g.setAttribute('kmask',new THREE.BufferAttribute(kmk,1));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(idx),1));g.computeVertexNormals();fixN(g);
  const wi=new Uint16Array(nV*4),ww=new Float32Array(nV*4);if(wing){for(let i=0;i<nV;i++){wi[i*4]=1;ww[i*4]=1}}else{wi.set(si);ww.set(sw)}
  g.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(wi,4));g.setAttribute('skinWeight',new THREE.Float32BufferAttribute(ww,4));
  const m=new THREE.SkinnedMesh(g,kmMat(TEX.skin.map,wing));m.castShadow=true;m.frustumCulled=false;R.root.add(m);return m};
 const body=mk(ib,false),wing=mk(iw,true);R.root.updateMatrixWorld(true);const sk=new THREE.Skeleton(bones);body.bind(sk,body.matrixWorld);wing.bind(sk,wing.matrixWorld);
 // 3) hide the old procedural body; keep its wings (for flying), tail and eyes
 const keep=new Set();for(const W of[R.wingL,R.wingR])W.rt.traverse(q=>keep.add(q));R.tail.forEach(t=>t.traverse(q=>keep.add(q)));(R.eyes||[]).forEach(e=>keep.add(e));
 R.root.traverse(q=>{if(q.isMesh&&!q.isSkinnedMesh&&!keep.has(q))q.visible=false});
 const ep=[[-.042,.715,.44],[.042,.715,.44]];(R.eyes||[]).forEach((e,k)=>{e.position.copy(R.head.worldToLocal(KT(...ep[k])));e.scale.set(1.3,.7,1)});
 R.tail[0].position.copy(R.hips.worldToLocal(KT(0,-.02,-.05)));R.tail[0].rotation.x=.55;const tm=body.material;R.tail.forEach((t,k)=>t.children.forEach(q=>{if(!q.isMesh)return;const g=q.geometry,n=g.attributes.position.count,c=new Float32Array(n*3),sh=1-k*.035;for(let i=0;i<n;i++){c[i*3]=.3*sh;c[i*3+1]=.13*sh;c[i*3+2]=.09*sh}g.setAttribute('color',new THREE.BufferAttribute(c,3));g.setAttribute('kmask',new THREE.BufferAttribute(new Float32Array(n),1));q.material=tm}));
 for(const W of[R.wingL,R.wingR]){W.mem.material.color.setRGB(.75,.07,.06);W.mem.material.emissive.setRGB(.06,.004,.003)}R.mats.mSkin.color.setRGB(.32,.17,.13);R.mats.mSkin.emissiveIntensity=.15;
 R.km={body,wing};return true}

export function wingSkin(R){membrane(R.wingL,R.hips);membrane(R.wingR,R.hips)}
function membrane(W,hips){const rt=W.rt,pos=W.mem.geometry.attributes.position;rt.updateMatrixWorld(true);const inv=new THREE.Matrix4().copy(rt.matrixWorld).invert();
 const L=o=>o.getWorldPosition(new V3()).applyMatrix4(inv);const wr=L(W.wr),el=L(W.fo),sh=new V3(0,0,0),hp=L(hips).add(new V3(W.side*.08,0,0));hp.set(W.side*.1,-.62,.02);
 const tips=W.fing.map(f=>L(f.tip));let vi=0;const put=p=>{pos.setXYZ(vi++,p.x,p.y,p.z)};
 for(let pnl=0;pnl<4;pnl++){for(let r=0;r<5;r++){const t=r/4;let A,B;
   if(pnl<3){A=_a.copy(wr).lerp(tips[pnl],t);B=_b.copy(wr).lerp(tips[pnl+1],t)}else{A=_a.copy(wr).lerp(tips[3],t);B=_b.copy(el).lerp(hp,t)}
   for(let c=0;c<3;c++){const p=_c.copy(A).lerp(B,c/2);if(r===4&&c===1)p.lerp(pnl<3?wr:el,.28);put(p)}}}
 put(sh);put(el);put(hp);pos.needsUpdate=true;W.mem.geometry.computeVertexNormals();fixN(W.mem.geometry);W.mem.geometry.computeBoundingSphere()}

// pose: blend of base pose + jerky twitches. mode: sit | walk | run | fly | scare | stun | idle
export function poseKalkutu(R,mode,t,o={}){
 const ph=t*(mode==='run'?7.5:mode==='walk'?3.4:1),s=Math.sin(ph),c=Math.cos(ph),tw=o.tw||{};let spread=0,flap=0;
 const L=R.legL,Rr=R.legR,aL=R.armL,aR=R.armR;
 const setLeg=(lg,a,b,cc,d=0)=>{lg.th.rotation.set(a,0,d);lg.kn.rotation.x=b;lg.an.rotation.x=cc;lg.ft.rotation.x=-(a+b+cc)*.9};
 if(mode==='sit'){R.hips.position.y=.78;R.hips.rotation.x=0;setLeg(L,-1.45,1.5,-.95,-.12);setLeg(Rr,-1.45,1.5,-.95,.12);R.torso.rotation.set(.62,0,0);
  R.neck.rotation.set(.15,0,0);R.head.rotation.set(.45,0,0);aL.sh.rotation.set(-1.05,0,-.15);aR.sh.rotation.set(-1.05,0,.15);aL.el.rotation.x=aR.el.rotation.x=-1.05;spread=R.km?.5:.05}
 else if(mode==='fly'){R.hips.position.y=1.2;R.hips.rotation.x=1.15;setLeg(L,.35,.7,-.3,-.1);setLeg(Rr,.42,.75,-.3,.1);R.torso.rotation.set(.1,0,0);R.neck.rotation.set(-.6,0,0);R.head.rotation.set(-.5,0,0);
  aL.sh.rotation.set(-.6,0,-.2);aR.sh.rotation.set(-.6,0,.2);aL.el.rotation.x=aR.el.rotation.x=-.9;spread=1;flap=Math.sin(t*6.5)}
 else if(mode==='scare'){R.hips.position.y=1.25;R.hips.rotation.x=.1;setLeg(L,-.6,1.1,-.6,-.1);setLeg(Rr,-.6,1.1,-.6,.1);R.torso.rotation.set(.15,0,Math.sin(t*37)*.05);
  R.neck.rotation.set(-.25,0,0);R.head.rotation.set(-.1,Math.sin(t*29)*.15,Math.sin(t*41)*.3);aL.sh.rotation.set(-1.7,0,-.55);aR.sh.rotation.set(-1.7,0,.55);aL.el.rotation.x=aR.el.rotation.x=-.35;spread=1}
 else if(mode==='stun'){R.hips.position.y=1.2;R.hips.rotation.x=-.05;setLeg(L,-.4,.9,-.6);setLeg(Rr,-.6,1.1,-.6);R.torso.rotation.set(-.15,.4,0);R.neck.rotation.set(.3,0,0);R.head.rotation.set(.2,-.6,.3);
  aL.sh.rotation.set(-2.4,0,-.4);aR.sh.rotation.set(-2.2,0,.5);aL.el.rotation.x=aR.el.rotation.x=-1.9;spread=.45;flap=Math.sin(t*30)*.2}
 else if(mode==='attack'){// claw swipes: wind up high and wide, then rake down across the body, alternating hands
  const sw=k=>{const q=((t*1.15+k)%1+1)%1;if(q<.42){const e=q/.42;return{x:-1.2-1.4*e*e,z:.35+.55*e,el:-.4-1.2*e,tw:-.25*e}}if(q<.58){const e=(q-.42)/.16;return{x:-2.6+2.3*e,z:.9-1.6*e,el:-1.6+1.4*e,tw:-.25+.7*e}}const e=(q-.58)/.42;return{x:-.3-.9*e,z:-.7+1.05*e,el:-.2-.2*e,tw:.45-.45*e}};
  const a=sw(0),b=sw(.5);R.hips.position.y=1.12;R.hips.rotation.x=.25;setLeg(L,-.95,1.35,-.75,-.22);setLeg(Rr,-.35,1.2,-.85,.22);
  R.torso.rotation.set(.55,a.tw-b.tw,Math.sin(t*7.2)*.06);R.neck.rotation.set(-.55,-(a.tw-b.tw)*.6,0);R.head.rotation.set(-.25,0,Math.sin(t*19)*.08);
  aR.sh.rotation.set(a.x,0,a.z);aR.el.rotation.x=a.el;aL.sh.rotation.set(b.x,0,-b.z);aL.el.rotation.x=b.el;spread=.75;flap=Math.sin(t*4)*.25;o.jaw=o.jaw??.55+Math.sin(t*9)*.2}
 else{const run=mode==='run',walk=mode==='walk'||run,A=run?.7:walk?.45:.04;
  R.hips.position.y=(run?1.2:1.28)+Math.abs(c)*(walk?.05:0);R.hips.rotation.x=run?.3:.12;
  setLeg(L,-.5+s*A,1.1+Math.max(0,c)*A*1.1,-.75-Math.max(0,-c)*A*.4,-.06);setLeg(Rr,-.5-s*A,1.1+Math.max(0,-c)*A*1.1,-.75-Math.max(0,c)*A*.4,.06);
  R.torso.rotation.set(run?.75:.45,0,walk?s*.05:Math.sin(t*.8)*.02);R.neck.rotation.set(run?-.75:-.5,0,0);R.head.rotation.set(-.15,0,0);
  aL.sh.rotation.set((run?-1.1:-.25)-s*(run?.6:.35),0,-.18);aR.sh.rotation.set((run?-1.1:-.25)+s*(run?.6:.35),0,.18);aL.el.rotation.x=aR.el.rotation.x=run?-.7:-.45;spread=run?.15:0}
 // twitch offsets (snapped on/off for a jerky look)
 if(tw.on){R.head.rotation.z+=tw.roll||0;R.head.rotation.x+=tw.pitch||0;R.neck.rotation.y+=tw.yaw||0;R.torso.rotation.z+=tw.lean||0;aL.sh.rotation.x+=tw.armL||0;aR.sh.rotation.x+=tw.armR||0;spread=Math.max(spread,tw.wing||0)}
 if(o.shake)R.head.rotation.z+=Math.sin(t*46)*.35*o.shake;
 R.jaw.rotation.x=o.jaw??(mode==='scare'?.85:tw.on?tw.jaw||0:.06);
 for(let k=0;k<R.tail.length;k++){R.tail[k].rotation.z=Math.sin(t*1.6-k*.5)*.18*(mode==='fly'?.3:1);if(k)R.tail[k].rotation.x=R.km?(mode==='fly'?.04:mode==='sit'?.05:.1+Math.sin(t*1.1-k*.4)*.03):(mode==='fly'?.02:mode==='sit'?.22:.12);if(!k&&R.km)R.tail[0].rotation.x=mode==='fly'?1.25:mode==='sit'?1.35:.55}
 for(const W of[R.wingL,R.wingR]){const sd=W.side,sp=Math.min(1,spread),f=flap*.9;
  W.hu.rotation.set(-.35*(1-sp)+.1,0,sd*((Math.PI-.45)*(1-sp)+(1.75+f*.6)*sp));
  W.fo.rotation.set(.2*(1-sp),0,-sd*((Math.PI-.35)*(1-sp)+(.35-f*.3)*sp));
  W.fing.forEach((F,k)=>{F.f.rotation.set(-.08*k*(1-sp),0,sd*((-.06+k*.06)*(1-sp)+(-.55+k*.42)*sp))})}
 if(R.km){const open=spread>.22;R.km.wing.visible=!open;R.wingL.rt.visible=R.wingR.rt.visible=open}
 membrane(R.wingL,R.hips);membrane(R.wingR,R.hips)}

/* ================= THRONE (its seat) + bones ================= */
function rockBlob(sx,sy,sz,seed){return blob(sx,sy,sz,(v,u)=>{v.multiplyScalar(1+fbm3(u.x*2+seed,u.y*2,u.z*2,3)*.35)},24,18)}
export function buildSkull(mBone,mDark){const g=new THREE.Group();mesh(blob(.085,.09,.11,(v,u)=>{if(u.y<-.3&&u.z>0)v.multiplyScalar(.9)}),mBone,g);
 for(const s of[-1,1])mesh(new THREE.SphereGeometry(.026,10,8),mDark,g,s*.035,.01,.085);mesh(blob(.06,.03,.07),mBone,g,0,-.08,.04);return g}
export function buildThrone(){const g=new THREE.Group();const R=TEX.rock;
 const mRock=M(new THREE.MeshStandardMaterial({map:R.map,normalMap:R.normalMap,roughnessMap:R.roughnessMap,roughness:1,color:0x8a8078}),0x7c7a76);
 const mBone=M(new THREE.MeshStandardMaterial({map:TEX.bone.map,normalMap:TEX.bone.normalMap,roughness:.7}),0xbdb9b0);
 const mDark=M(new THREE.MeshStandardMaterial({color:0x0b0806,roughness:.9}),0x4a4846);
 const mBlood=M(new THREE.MeshStandardMaterial({color:0x2a0303,roughness:.15,transparent:true,opacity:.85}),0x6a6a6a);
 mesh(rockBlob(1.4,.35,1.3,1),mRock,g,0,.12,0);// mound
 mesh(rockBlob(.62,.38,.5,2),mRock,g,0,.4,.05);// seat
 mesh(rockBlob(.62,1.15,.22,3),mRock,g,0,1.25,-.45,-.08);// back
 for(const s of[-1,1]){mesh(rockBlob(.15,.32,.42,4+s),mRock,g,s*.62,.72,.05);mesh(taperTube([new V3(s*.5,1.9,-.5),new V3(s*.85,2.4,-.55),new V3(s*1.05,2.9,-.4),new V3(s*.95,3.2,-.2)],.14,.01),mBone,g);
  const sk=buildSkull(mBone,mDark);sk.position.set(s*.62,1.12,.18);sk.rotation.y=-s*.3;g.add(sk)}
 const r=rng(7);for(let k=0;k<26;k++){const a=r()*6.28,d=.9+r()*1.3;const b=mesh(limb(.25+r()*.25,.022,.018,{knob:.02,knobTop:.02,bump:.05}),mBone,g,Math.cos(a)*d,.05,Math.sin(a)*d+.4,Math.PI/2+(r()-.5)*.5,r()*6,0);b.position.y=.04+r()*.05}
 for(let k=0;k<5;k++){const sk=buildSkull(mBone,mDark);const a=.4+k*.55;sk.position.set(Math.cos(a)*1.4,.08,Math.sin(a)*1.1+.5);sk.rotation.set(r()*.5,r()*6,r()*.4);g.add(sk)}
 const pool=new THREE.Mesh(new THREE.CircleGeometry(.9,24),mBlood);pool.rotation.x=-Math.PI/2;pool.position.set(.3,.28,.9);pool.scale.set(1,.6,1);g.add(pool);
 g.userData.seat=new V3(0,.6,.1);return g}

/* ================= ITEMS ================= */
const stdM=(o,clay)=>M(new THREE.MeshStandardMaterial(o),clay);
export function buildItem(kind){const g=new THREE.Group();g.userData.kind=kind;
 if(kind==='battery'){const lab=stdM({map:TEX.lBattery,roughness:.35,metalness:.3});const top=stdM({color:0xb9a27a,metalness:1,roughness:.3});
  for(let k=0;k<2;k++){const b=grp(g,k*.035-.017,0,0);b.rotation.z=Math.PI/2;b.rotation.y=k*.4;mesh(new THREE.CylinderGeometry(.013,.013,.05,20),lab,b);mesh(new THREE.CylinderGeometry(.005,.005,.006,12),top,b,0,.028,0);mesh(new THREE.CylinderGeometry(.0125,.0125,.002,20),top,b,0,-.026,0)}g.position.y=.013}
 else if(kind==='food'){const lab=stdM({map:TEX.lCan,roughness:.4,metalness:.2});const tin=stdM({color:0xb8bcc0,metalness:1,roughness:.25});
  mesh(new THREE.CylinderGeometry(.042,.042,.11,28,1,true),lab,g,0,.055,0);mesh(new THREE.CylinderGeometry(.043,.043,.006,28),tin,g,0,.11,0);mesh(new THREE.CylinderGeometry(.043,.043,.006,28),tin,g,0,.002,0);
  const bp=stdM({map:TEX.lBiscuit,roughness:.5});mesh(new THREE.BoxGeometry(.16,.035,.07),bp,g,.09,.018,.05,0,.6,0)}
 else if(kind==='water'){const pl=stdM({color:0xbfd8e6,roughness:.05,transparent:true,opacity:.45,metalness:0},0x9fb4c0);const lab=stdM({map:TEX.lWater,roughness:.5});const cap=stdM({color:0x1d5fa8,roughness:.4});
  const prof=[[0,0],[.035,0],[.04,.01],[.04,.17],[.03,.21],[.014,.235],[.014,.255],[0,.255]].map(p=>new V2(p[0],p[1]));const b=mesh(new THREE.LatheGeometry(prof,24),pl,g);b.rotation.z=Math.PI/2;b.position.set(.12,.04,0);
  const l=mesh(new THREE.CylinderGeometry(.0405,.0405,.07,24,1,true),lab,g,.03,.04,0,0,0,Math.PI/2);const c=mesh(new THREE.CylinderGeometry(.016,.016,.02,16),cap,g,-.135,.04,0,0,0,Math.PI/2);
  const water=stdM({color:0x8fb8cc,roughness:.1,transparent:true,opacity:.35});mesh(new THREE.CylinderGeometry(.036,.036,.15,16),water,g,.04,.035,0,0,0,Math.PI/2)}
 else if(kind==='medkit'){const m=stdM({map:TEX.lMed,roughness:.5});const w=stdM({color:0xd8d2c6,roughness:.6});mesh(new THREE.BoxGeometry(.22,.08,.16),m,g,0,.04,0);mesh(new THREE.BoxGeometry(.08,.02,.02),w,g,0,.09,0)}
 else if(kind==='glowstick'){const m=stdM({color:0x55ff6a,emissive:0x33ff55,emissiveIntensity:3,roughness:.3,transparent:true,opacity:.9},0xd0d0d0);const cap=stdM({color:0x222222,roughness:.5});
  for(let k=0;k<3;k++){const b=grp(g,0,.008,k*.03-.03);b.rotation.set(0,k*.3,Math.PI/2);mesh(new THREE.CylinderGeometry(.006,.006,.15,10),m,b);mesh(new THREE.CylinderGeometry(.007,.007,.012,10),cap,b,0,.078,0)}}
 else if(kind==='rope'){const m=stdM({color:0x9a7a4a,roughness:.95,normalMap:TEX.bark.normalMap});const pts=[];for(let k=0;k<=120;k++){const a=k/120*Math.PI*2*6,r=.16+Math.sin(k*.9)*.01;pts.push(new V3(Math.cos(a)*r,.015+k*.0006,Math.sin(a)*r))}
  mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),300,.014,6),m,g)}
 else if(kind==='key'){const m=stdM({map:TEX.iron.map,roughness:.5,metalness:.9,color:0x9a8f80},0x9a9a9a);mesh(new THREE.TorusGeometry(.04,.01,8,24),m,g,0,.01,-.06,Math.PI/2);
  mesh(new THREE.CylinderGeometry(.009,.009,.18,10),m,g,0,.01,.05,Math.PI/2);mesh(new THREE.BoxGeometry(.012,.04,.03),m,g,0,-.005,.12);mesh(new THREE.BoxGeometry(.012,.025,.015),m,g,0,-.0,.09)}
 else if(kind==='phone'){const b=stdM({color:0x111316,roughness:.3,metalness:.6});const scr=stdM({map:TEX.lPhone,emissive:0xffffff,emissiveMap:TEX.lPhone,emissiveIntensity:.6,roughness:.1},0x333333);
  mesh(new THREE.BoxGeometry(.075,.009,.155),b,g,0,.005,0);const s=mesh(new THREE.PlaneGeometry(.068,.145),scr,g,0,.0101,0,-Math.PI/2);const cr=stdM({color:0xffffff,transparent:true,opacity:.25,roughness:.05});mesh(new THREE.PlaneGeometry(.03,.09),cr,g,.01,.0105,.02,-Math.PI/2,0,.6)}
 else if(kind==='note'){const p=stdM({map:TEX.lPaper,roughness:.9,side:THREE.DoubleSide},0xcfcfcf);const geo=new THREE.PlaneGeometry(.21,.27,6,6),pp=geo.attributes.position;for(let i=0;i<pp.count;i++)pp.setZ(i,n3(pp.getX(i)*20,pp.getY(i)*20,1)*.008);geo.computeVertexNormals();mesh(geo,p,g,0,.006,0,-Math.PI/2,0,.3)}
 else if(kind==='scarf'){const m=stdM({map:TEX.jacketR.map,normalMap:TEX.jacketR.normalMap,roughness:.95,side:THREE.DoubleSide});const geo=new THREE.PlaneGeometry(.22,1.1,4,24),pp=geo.attributes.position;
  for(let i=0;i<pp.count;i++){const y=pp.getY(i);pp.setZ(i,Math.sin(y*9)*.05+n3(pp.getX(i)*9,y*9,0)*.02)}geo.computeVertexNormals();mesh(geo,m,g,0,.03,0,-Math.PI/2+.05,0,.8)}
 else if(kind==='backpack'){const m=stdM({map:TEX.bag.map,normalMap:TEX.bag.normalMap,roughness:.88},0x8c8a86);const dk=stdM({color:0x1a1c1a,roughness:.75},0x6a6866);
  const bk=stdM({color:0x0e0e0e,roughness:.4,metalness:.2},0x555555);const mat=stdM({color:0x8a3a20,roughness:.7,normalMap:TEX.bag.normalMap},0x9a9894);
  const body=new RoundedBoxGeometry(.3,.44,.19,4,.07);const pb=body.attributes.position;for(let i=0;i<pb.count;i++){const y=pb.getY(i),z=pb.getZ(i);pb.setZ(i,z*(1+.12*Math.max(0,-y)*2)+(z>0?-.02*(y/.22)**2:0));pb.setX(i,pb.getX(i)*(1-.08*Math.max(0,y)*3))}body.computeVertexNormals();
  mesh(body,m,g,0,.28,0);mesh(new RoundedBoxGeometry(.27,.09,.2,3,.04),m,g,0,.52,-.005,-.06);// lid
  mesh(new RoundedBoxGeometry(.21,.22,.06,3,.025),m,g,0,.22,.11);// front pocket
  for(const s of[-1,1]){mesh(new RoundedBoxGeometry(.05,.15,.11,2,.02),m,g,s*.165,.15,.01);// side pockets
   mesh(new THREE.CylinderGeometry(.03,.03,.16,12),stdM({color:0x5a8fb0,roughness:.2,metalness:.1,transparent:true,opacity:.85},0xbbbbbb),g,s*.17,.2,.01);// bottle
   mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new V3(s*.075,.47,-.1),new V3(s*.085,.42,-.15),new V3(s*.095,.25,-.16),new V3(s*.1,.1,-.13),new V3(s*.11,.07,-.1)]),20,.022,8),dk,g);// shoulder strap
   mesh(new RoundedBoxGeometry(.03,.012,.02,1,.004),bk,g,s*.06,.47,.12);mesh(new THREE.BoxGeometry(.012,.32,.004),dk,g,s*.06,.32,.106)}
  mesh(new THREE.TorusGeometry(.035,.008,6,14,Math.PI),dk,g,0,.565,-.05);// haul loop
  mesh(new THREE.CylinderGeometry(.065,.065,.32,18),mat,g,0,.035,.02,0,0,Math.PI/2);// sleeping mat rolled under
  for(const s of[-1,1])mesh(new THREE.TorusGeometry(.068,.007,6,18),dk,g,s*.09,.035,.02,0,Math.PI/2,0);
  mesh(new THREE.CylinderGeometry(.004,.004,.2,6),bk,g,0,.3,.142,0,0,Math.PI/2);mesh(new THREE.BoxGeometry(.012,.02,.006),bk,g,.07,.3,.145)}
 else if(kind==='torch'){const body=stdM({color:0x1b1d20,roughness:.35,metalness:.7});const grip=stdM({color:0x0d0d0d,roughness:.9,normalMap:TEX.tentO.normalMap});const lens=stdM({color:0xffffff,emissive:0xfff2d0,emissiveIntensity:2},0xeeeeee);
  mesh(new THREE.CylinderGeometry(.018,.018,.16,20),grip,g,0,0,0,Math.PI/2);mesh(new THREE.CylinderGeometry(.028,.019,.06,20),body,g,0,0,-.105,Math.PI/2);mesh(new THREE.CircleGeometry(.025,20),lens,g,0,0,-.136,0,Math.PI);
  mesh(new THREE.BoxGeometry(.008,.006,.02),stdM({color:0x7a1010,roughness:.5}),g,0,.019,-.02)}
 g.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true}});return g}

// first-person hand holding the torch
export function buildFPTorch(){const g=new THREE.Group();const t=buildItem('torch');g.add(t);
 const skin=M(new THREE.MeshStandardMaterial({color:0xa9785e,roughness:.6,normalMap:TEX.skin.normalMap,normalScale:new V2(.3,.3)}),0x999999);
 const sl=M(new THREE.MeshStandardMaterial({color:0x2a3346,roughness:.95,normalMap:TEX.jacketB.normalMap}),0x777777);
 mesh(blob(.04,.05,.035),skin,g,.0,-.02,.02);for(let k=0;k<4;k++)mesh(new THREE.CapsuleGeometry(.0105,.035,4,8),skin,g,-.026+k*.002,.0,-.02+k*.022,0,0,Math.PI/2);
 mesh(new THREE.CapsuleGeometry(.011,.03,4,8),skin,g,.025,.012,-.02,.5,0,-.4);mesh(new THREE.CylinderGeometry(.045,.05,.3,14),sl,g,.0,-.05,.2,Math.PI/2-.15);
 g.traverse(o=>{if(o.isMesh){o.castShadow=false}});return g}

/* ================= CAVE PROPS ================= */
export function buildCrate(){const m=stdM({map:TEX.wood.map,normalMap:TEX.wood.normalMap,roughnessMap:TEX.wood.roughnessMap,roughness:1});const g=new THREE.Group();mesh(new THREE.BoxGeometry(.6,.6,.6),m,g);return g}
export function buildLever(){const g=new THREE.Group();const ir=stdM({map:TEX.iron.map,metalnessMap:TEX.iron.metalnessMap,roughnessMap:TEX.iron.roughnessMap,metalness:1,roughness:1});const wd=stdM({map:TEX.wood.map,roughness:.9});
 mesh(new THREE.BoxGeometry(.5,.9,.3),ir,g,0,.45,0);mesh(new THREE.CylinderGeometry(.18,.18,.12,20),ir,g,0,.75,.18,Math.PI/2);const arm=grp(g,0,.75,.24);mesh(new THREE.CylinderGeometry(.03,.03,.7),wd,arm,0,.35,0);mesh(new THREE.SphereGeometry(.05,10,8),wd,arm,0,.7,0);
 for(let k=0;k<6;k++)mesh(new THREE.TorusGeometry(.04,.012,6,10),ir,g,-.3-k*.05,.85-k*.12,0,Math.PI/2,k*.6,0);g.userData.arm=arm;arm.rotation.x=-.7;return g}
export function buildBridge(len){const g=new THREE.Group();const wd=stdM({map:TEX.wood.map,normalMap:TEX.wood.normalMap,roughness:.9});const rp=stdM({color:0x7a6040,roughness:1});
 const n=Math.round(len/.28);for(let k=0;k<n;k++){const p=mesh(new THREE.BoxGeometry(.24,.06,1.8),wd,g,-.14-k*.28,0,0,0,0,(k%3-1)*.02);p.rotation.y=(k%2?.03:-.02)}
 for(const z of[-.92,.92]){mesh(new THREE.BoxGeometry(len,.1,.1),wd,g,-len/2,-.05,z);mesh(new THREE.CylinderGeometry(.015,.015,len),rp,g,-len/2,.85,z,0,0,Math.PI/2);for(let k=0;k<=4;k++)mesh(new THREE.BoxGeometry(.08,.95,.08),wd,g,-k*len/4,.45,z)}return g}
export function buildGate(){const g=new THREE.Group();const ir=stdM({map:TEX.rust.map,metalnessMap:TEX.rust.metalnessMap,roughnessMap:TEX.rust.roughnessMap,metalness:1,roughness:1});
 for(let k=0;k<9;k++)mesh(new THREE.CylinderGeometry(.03,.03,3.2,8),ir,g,-2+k*.5,1.6,0);for(const y of[.3,1.6,2.9])mesh(new THREE.BoxGeometry(4.3,.1,.08),ir,g,0,y,0);
 const lk=stdM({color:0x3a3028,metalness:.9,roughness:.5});mesh(new THREE.BoxGeometry(.18,.24,.12),lk,g,.2,1.3,.08);return g}
export function buildTimber(w){const g=new THREE.Group();const wd=stdM({map:TEX.wood.map,normalMap:TEX.wood.normalMap,roughness:.95,color:0x9a8a78});
 for(const s of[-1,1])mesh(new THREE.BoxGeometry(.22,3.3,.22),wd,g,s*w/2,1.65,0,0,0,s*.04);mesh(new THREE.BoxGeometry(w+.5,.24,.26),wd,g,0,3.25,0);return g}
export function buildCart(){const g=new THREE.Group();const ir=stdM({map:TEX.rust.map,metalnessMap:TEX.rust.metalnessMap,roughnessMap:TEX.rust.roughnessMap,metalness:1,roughness:1});
 const body=new THREE.BoxGeometry(1,.6,1.5,1,1,1);mesh(body,ir,g,0,.62,0);for(const x of[-.45,.45])for(const z of[-.5,.5])mesh(new THREE.CylinderGeometry(.18,.18,.07,16),ir,g,x,.2,z,0,0,Math.PI/2);
 const rk=stdM({map:TEX.rock.map,roughness:1});for(let k=0;k<6;k++)mesh(rockBlob(.18,.12,.16,k),rk,g,(k%3-1)*.25,.95,(k>2?.3:-.3));return g}
export function buildBulb(){const g=new THREE.Group();const m=stdM({color:0xffd9a0,emissive:0xffb050,emissiveIntensity:4,roughness:.2},0xdddddd);const w=stdM({color:0x111111,roughness:.6});
 mesh(new THREE.SphereGeometry(.05,12,10),m,g,0,-.32,0,0,0,0,false);mesh(new THREE.CylinderGeometry(.025,.025,.05),w,g,0,-.27,0);mesh(new THREE.CylinderGeometry(.004,.004,.25),w,g,0,-.13,0);g.userData.mat=m;return g}
export function buildLadder(h){const g=new THREE.Group();const ir=stdM({map:TEX.iron.map,metalnessMap:TEX.iron.metalnessMap,roughnessMap:TEX.iron.roughnessMap,metalness:1,roughness:1});
 for(const s of[-1,1])mesh(new THREE.CylinderGeometry(.03,.03,h,8),ir,g,s*.24,h/2,0);for(let y=.3;y<h;y+=.32)mesh(new THREE.CylinderGeometry(.018,.018,.5,6),ir,g,0,y,0,0,0,Math.PI/2);return g}
export function buildDoorSlab(){const R=TEX.rock;const m=stdM({map:R.map,normalMap:R.normalMap,roughnessMap:R.roughnessMap,roughness:1,color:0x77706a});const g=new THREE.Group();mesh(rockBlob(.6,2.4,2.4,5),m,g,0,1.9,0);return g}
export function buildHangingRope(len){const m=stdM({color:0x9a7a4a,roughness:.95});const pts=[];for(let k=0;k<=12;k++)pts.push(new V3(Math.sin(k*.7)*.03,-k/12*len,Math.cos(k*.5)*.03));const g=new THREE.Group();mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),60,.016,6),m,g);return g}
export function buildCrystal(){const g=new THREE.Group();const m=stdM({color:0x6fd4ff,emissive:0x2a8cff,emissiveIntensity:1.6,roughness:.15,metalness:.1,transparent:true,opacity:.85},0xdddddd);
 const r=rng(3);for(let k=0;k<6;k++){const c=mesh(new THREE.ConeGeometry(.05+r()*.05,.3+r()*.4,6),m,g,(r()-.5)*.3,.15,(r()-.5)*.3,(r()-.5)*.8,0,(r()-.5)*.8);}g.userData.mat=m;return g}
export function buildMushrooms(){const g=new THREE.Group();const m=stdM({color:0x9cff9a,emissive:0x40ff80,emissiveIntensity:1.4,roughness:.5},0xdddddd);const st=stdM({color:0xbfd7b8,roughness:.6});const r=rng(5);
 for(let k=0;k<9;k++){const x=(r()-.5)*.8,z=(r()-.5)*.8,h=.05+r()*.12;mesh(new THREE.CylinderGeometry(.008,.012,h),st,g,x,h/2,z);mesh(new THREE.SphereGeometry(.03+r()*.03,10,6,0,6.3,0,1.6),m,g,x,h,z)}return g}

/* ================= OUTSIDE: mountain, trees, camp, friends ================= */
export function mountainH(x,z){const r=Math.hypot(x,(z+260)*.9);let h=230*Math.exp(-((r/170)**2));const rid=1-Math.abs(fbm3(x*.012,0,z*.012,4));h+=rid*rid*60*Math.exp(-((r/240)**2));h+=fbm3(x*.05,1,z*.05,3)*4;
 const dc=Math.hypot(x,z-10),k=Math.min(1,Math.max(0,(dc-22)/40)),m=k*k*(3-2*k);return Math.max(h*m,fbm3(x*.03,2,z*.03,2)*.8*Math.min(1,dc/30))}
export function buildMountain(){const g=new THREE.PlaneGeometry(1100,1100,220,220);g.rotateX(-Math.PI/2);const p=g.attributes.position,col=new Float32Array(p.count*3);
 for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i),h=mountainH(x,z);p.setY(i,h)}g.computeVertexNormals();const n=g.attributes.normal;
 for(let i=0;i<p.count;i++){const steep=1-n.getY(i),h=p.getY(i);const rock=Math.min(1,Math.max(0,(steep-.25)*3+(h-60)/80));const c=[.34*(1-rock)+.5*rock,.42*(1-rock)+.48*rock,.22*(1-rock)+.44*rock];col[i*3]=c[0];col[i*3+1]=c[1];col[i*3+2]=c[2]}
 g.setAttribute('color',new THREE.BufferAttribute(col,3));const uv=g.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*120,uv.getY(i)*120);
 const m=M(new THREE.MeshStandardMaterial({vertexColors:true,map:TEX.grass.map,normalMap:TEX.rock.normalMap,roughness:.95}),0x8a8a86);const me=new THREE.Mesh(g,m);me.receiveShadow=true;return me}
export function buildTreeGeos(){const trunk=limb(5,.22,.12,{bump:.2,rs:8,hs:6});trunk.rotateX(Math.PI);const fol=[];
 for(let k=0;k<4;k++){const c=new THREE.ConeGeometry(2.2-k*.45,2.6,9,3),p=c.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),d=1+n3(x*2+k,y*2,z*2)*.25;p.setXYZ(i,x*d,y,z*d)}c.translate(0,2.2+k*1.3,0);fol.push(c)}
 const f=mergeGeometries(fol.map(x=>x.toNonIndexed()));f.computeVertexNormals();return{trunk,fol:f}}
export function buildTent(tex){const g=new THREE.Group();const m=M(new THREE.MeshStandardMaterial({map:tex.map,normalMap:tex.normalMap,roughness:.85,side:THREE.DoubleSide}));
 const geo=new THREE.BufferGeometry();const W=1.1,H=1.3,L=2.2;const v=[-W,0,-L/2,0,H,-L/2,0,H,L/2,-W,0,-L/2,0,H,L/2,-W,0,L/2, W,0,-L/2,0,H,L/2,0,H,-L/2,W,0,-L/2,W,0,L/2,0,H,L/2, -W,0,-L/2,W,0,-L/2,0,H,-L/2];
 geo.setAttribute('position',new THREE.Float32BufferAttribute(v,3));const uv=[0,0,1,0,1,1,0,0,1,1,0,1,0,0,1,1,1,0,0,0,0,1,1,1,0,0,1,0,.5,1];geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.computeVertexNormals();mesh(geo,m,g);return g}
export function buildFriend(tex,hair=0x120c08,skin=0x8a5a40,o={}){const g=new THREE.Group();
 const cl=M(new THREE.MeshStandardMaterial({map:tex.map,normalMap:tex.normalMap,roughness:.88}),0x9a9894);
 const sk=M(new THREE.MeshPhysicalMaterial({color:skin,roughness:.52,sheen:.4,sheenColor:new THREE.Color(0xff9a80),sheenRoughness:.6,normalMap:TEX.skin.normalMap,normalScale:new V2(.06,.06)}),0xb0a49a);
 const hm=M(new THREE.MeshStandardMaterial({color:hair,roughness:.62,normalMap:TEX.bark.normalMap,normalScale:new V2(.5,.5)}),0x6a6460);
 const jn=M(new THREE.MeshStandardMaterial({color:o.pants??0x27324a,roughness:.92,normalMap:TEX.tentB.normalMap,normalScale:new V2(.7,.7)}),0x8f8d8a);
 const sh=M(new THREE.MeshStandardMaterial({color:0x26221f,roughness:.7}),0x7a7876),so=M(new THREE.MeshStandardMaterial({color:0xd8d4cc,roughness:.8}),0xb8b6b2);
 const eyeW=M(new THREE.MeshStandardMaterial({color:0xe8e2d8,roughness:.25}),0xd0d0d0),eyeI=M(new THREE.MeshStandardMaterial({color:0x1a0f08,roughness:.1}),0x404040);
 const lip=M(new THREE.MeshStandardMaterial({color:new THREE.Color(skin).multiplyScalar(.75).add(new THREE.Color(.08,0,0)),roughness:.5}),0xa89c94);
 const hip=grp(g,0,.47,0);mesh(blob(.165,.1,.12),jn,hip,0,.03,-.01);
 // legs: thighs forward along the log edge, shins down, trainers
 for(const s of[-1,1]){const th=grp(hip,s*.095,0,.02);th.rotation.set(-1.48,0,s*.06);mesh(limb(.43,.085,.062,{bulge:.012,bump:.05,seed:s*3}),jn,th);
  const kn=grp(th,0,-.43,0);kn.rotation.x=1.42;mesh(limb(.42,.062,.048,{bulge:.008,bump:.05,seed:s*5}),jn,kn);mesh(new THREE.CylinderGeometry(.05,.052,.035,14),jn,kn,0,-.405,0);
  const ft=grp(kn,0,-.43,.0);ft.rotation.x=.08;const shoe=new RoundedBoxGeometry(.095,.075,.25,3,.032);shoe.translate(0,0,.06);mesh(shoe,sh,ft);const sole=new RoundedBoxGeometry(.1,.025,.26,2,.01);sole.translate(0,-.04,.06);mesh(sole,so,ft);
  mesh(new THREE.BoxGeometry(.06,.006,.1),so,ft,0,.039,.07,-.15)}
 // torso in a jacket, leaning toward the fire
 const ch=grp(hip,0,.07,0);ch.rotation.x=o.lean??.2;
 mesh(blob(.19,.27,.125,(v,u)=>{v.x*=1+.14*Math.max(0,u.y);if(u.y>.6)v.y=.6+(v.y-.6)*.6;if(u.z>0)v.z*=.92+.1*u.y;v.x*=1+n3(u.x*3,u.y*3,u.z*3)*.03}),cl,ch,0,.27,0);
 mesh(new THREE.TorusGeometry(.095,.035,10,24),cl,ch,0,.53,-.015,Math.PI/2+.25,0,0);// collar
 mesh(blob(.14,.09,.07,(v,u)=>{if(u.z>0)v.z*=.3}),cl,ch,0,.47,-.12);// hood folded on the back
 mesh(new THREE.CylinderGeometry(.006,.006,.44,6),sh,ch,0,.28,.122,-.06);// zip
 // neck + head
 const nk=grp(ch,0,.52,.0);nk.rotation.x=-(o.lean??.2)*.7;mesh(new THREE.CylinderGeometry(.048,.055,.12,14),sk,nk,0,.05,0);
 const hd=grp(nk,0,.1,.015);hd.rotation.x=-.12;g.userData.head=hd;
 mesh(blob(.083,.108,.1,(v,u)=>{if(u.y<0){v.x*=1+u.y*.28;v.z*=1+u.y*.05}if(u.y<-.4&&u.z>0)v.z+=.05;if(u.z>.6&&u.y>-.1&&u.y<.35)v.z-=.04*(1-Math.abs(u.x)*2)}),sk,hd,0,.1,0);
 mesh(blob(.016,.03,.028,(v,u)=>{if(u.z<0)v.z*=.4}),sk,hd,0,.085,.097,-.2);// nose
 for(const s of[-1,1]){mesh(new THREE.SphereGeometry(.0125,12,10),eyeW,hd,s*.031,.118,.083);mesh(new THREE.SphereGeometry(.0066,10,8),eyeI,hd,s*.031,.118,.0945);
  mesh(new THREE.BoxGeometry(.035,.007,.012),hm,hd,s*.032,.139,.09,0,0,-s*.12);mesh(blob(.01,.026,.018),sk,hd,s*.083,.1,-.005)}
 mesh(new THREE.CapsuleGeometry(.007,.03,4,8),lip,hd,0,.05,.09,0,0,Math.PI/2);
 mesh(blob(.088,.07,.104,(v,u)=>{if(u.y<-.1)v.y*=.25;if(u.z>.55&&u.y<.4)v.z-=.06;v.multiplyScalar(1+n3(u.x*6,u.y*6,u.z*6)*.05)}),hm,hd,0,.16,-.012);
 if(o.longHair){mesh(blob(.085,.14,.06,v=>{v.multiplyScalar(1+n3(v.x*5,v.y*5,v.z*5)*.08)}),hm,hd,0,.04,-.075);mesh(blob(.03,.08,.03),hm,hd,0,-.06,-.1,.3)}
 // arms reaching toward the fire
 const arm=o.arms??[-.95,-.85];
 for(const s of[-1,1]){const sp=grp(ch,s*.205,.46,0);sp.rotation.set(arm[0],0,s*.12);mesh(blob(.07,.07,.07),cl,sp,0,-.01,0);mesh(limb(.29,.062,.052,{bulge:.01,bump:.06,seed:s}),cl,sp);
  const el=grp(sp,0,-.29,0);el.rotation.x=arm[1];mesh(limb(.26,.052,.042,{bump:.06,seed:s+4}),cl,el);mesh(new THREE.CylinderGeometry(.04,.043,.03,12),cl,el,0,-.255,0);
  const hn=grp(el,0,-.27,0);hn.rotation.set(-.2,s*.5,0);const palm=new RoundedBoxGeometry(.075,.085,.026,2,.012);palm.translate(0,-.045,0);mesh(palm,sk,hn);
  for(let f=0;f<4;f++){const fg=grp(hn,(-.027+f*.018),-.088,.002);fg.rotation.set(.35+f*.05,0,(f-1.5)*.04);mesh(limb(.034,.0085,.0075,{bump:0,rs:8,hs:3}),sk,fg);const f2=grp(fg,0,-.034,0);f2.rotation.x=.5;mesh(limb([.03,.034,.032,.026][f],.0075,.006,{bump:0,rs:8,hs:3}),sk,f2)}
  const th=grp(hn,s*-.034,-.03,.01);th.rotation.set(.4,0,s*-.75);mesh(limb(.05,.011,.008,{bump:0,rs:8,hs:3}),sk,th)}
 g.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true}});return g}
