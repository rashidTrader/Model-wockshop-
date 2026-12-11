import * as THREE from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import * as CV from './cave.js';
import * as MD from './models.js';
import * as AU from './audio.js';
import {STR} from './i18n.js';
import {rng} from './noise.js';
window.__kalkutu=true;

const V3=THREE.Vector3,$=id=>document.getElementById(id),R=(a,b)=>a+Math.random()*(b-a),clamp=(x,a,b)=>x<a?a:x>b?b:x;
const TOUCH=matchMedia('(pointer:coarse)').matches||('ontouchstart' in window);if(TOUCH)document.body.classList.add('touch');
const store={get:k=>{try{return localStorage.getItem(k)}catch(e){return null}},set:(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}}};
let LANG=store.get('kalkutu.lang')||((navigator.language||'').toLowerCase().startsWith('hi')?'hi':'en');
let QUAL=store.get('kalkutu.q')||(TOUCH?'low':'high');
const T=()=>STR[LANG],fmt=(s,v={})=>s.replace(/\{(\w+)\}/g,(_,k)=>v[k]??'');

/* ---------- renderer + post effects ---------- */
const renderer=new THREE.WebGLRenderer({canvas:$('g'),antialias:false,powerPreference:'high-performance'});
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.toneMapping=THREE.AgXToneMapping;renderer.toneMappingExposure=1.55;
const camera=new THREE.PerspectiveCamera(72,1,.03,900);camera.rotation.order='YXZ';
const caveScene=new THREE.Scene(),outScene=new THREE.Scene(),viewScene=new THREE.Scene();
caveScene.background=new THREE.Color(0);caveScene.fog=new THREE.FogExp2(0x010102,.045);
const composer=new EffectComposer(renderer,new THREE.WebGLRenderTarget(4,4,{type:THREE.HalfFloatType,samples:QUAL==='high'?4:0}));
const rpass=new RenderPass(caveScene,camera);composer.addPass(rpass);
const bloom=new UnrealBloomPass(new THREE.Vector2(256,256),.6,.55,.8);composer.addPass(bloom);
const FX=new ShaderPass({uniforms:{tDiffuse:{value:null},uTime:{value:0},uGrain:{value:.07},uDist:{value:0},uRed:{value:0},uVig:{value:1},uRes:{value:new THREE.Vector2(1,1)}},
 vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:`uniform sampler2D tDiffuse;uniform float uTime,uGrain,uDist,uRed,uVig;uniform vec2 uRes;varying vec2 vUv;
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){vec2 d=vUv-.5;float r2=dot(d,d);vec2 uv=vUv+d*r2*(.05+uDist*.7);uv.x+=uDist*.012*sin(uTime*70.+uv.y*60.);
vec2 o=d*(.004+uDist*.06);vec3 c=vec3(texture2D(tDiffuse,uv+o).r,texture2D(tDiffuse,uv).g,texture2D(tDiffuse,uv-o).b);
float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,.84);c*=mix(vec3(.82,.95,1.12),vec3(1.08,1.,.9),smoothstep(0.,.5,l));
c=mix(c,vec3(l*1.8,l*.12,l*.1),uRed);c*=1.-uVig*smoothstep(.1,.6,r2*1.5);
c+=(h(vUv*uRes+fract(uTime*7.3)*100.)-.5)*uGrain*(.06+l);gl_FragColor=vec4(max(c,0.),1.);}`});
composer.addPass(FX);composer.addPass(new OutputPass());
function resize(){const w=innerWidth,h=innerHeight;renderer.setPixelRatio(Math.min(devicePixelRatio,QUAL==='high'?1.6:1));renderer.setSize(w,h,false);composer.setPixelRatio(renderer.getPixelRatio());composer.setSize(w,h);
 camera.aspect=w/h;camera.updateProjectionMatrix();vcam.aspect=w/h;vcam.updateProjectionMatrix();FX.uniforms.uRes.value.set(w,h);
 $('rotate').classList.toggle('hide',!(TOUCH&&h>w&&(G.mode==='play'||G.mode==='story')))}
const vcam=new THREE.PerspectiveCamera(40,1,.01,200);
addEventListener('resize',resize);

/* ---------- game state ---------- */
const G={mode:'loading',time:0,cp:1,inv:{},taken:new Set(),flags:{},notes:new Set(),events:new Set(),save:null,noises:[],shake:0,deathKind:'',scareT0:0,toastT:0};
const P={pos:new V3(),vel:new V3(),yaw:0,pitch:0,ground:false,crouch:false,wantCrouch:false,eye:1.62,stam:1,hp:100,food:55,water:50,bat:50,state:'walk',spot:null,climb:null,stepD:0,minVy:0,bob:0,wet:false,warn:{}};
const inp={f:0,b:0,l:0,r:0,run:false,jx:0,jy:0,jrun:false};
const BOXES=[],LS=[],POOL=[],SPOTS=[],SHAFTS=[],ITEMS=[],INTER=[],GLOWS=[];
let K,KR,throne,bridge,lever,gate,ropeMesh,doorSlab,doorSky,doorMoon,ladder,keyItem,candleLight,eyeLight;
const SAVE_KEY='kalkutu.save.v1';

/* ---------- small helpers ---------- */
const _g=new V3(),_c=new V3(),_f=new V3(),_t=new V3();
function camFwd(o=_f){return o.set(0,0,-1).applyQuaternion(camera.quaternion)}
function floorAt(x,y,z){const f=CV.floorBelow(x,y+1.5,z,12);return f==null?y:f}
function addLight(p,color,i,d,o={}){const s={p:p.clone(),c:new THREE.Color(color),i,d,on:o.on??true,fl:o.fl||0,ph:Math.random()*9,prio:o.prio||1,mul:1};LS.push(s);return s}
function box(min,max,on=true){const b={min:new V3(...min),max:new V3(...max),on};BOXES.push(b);return b}
function collideSphere(c,r,vel){let fl=0;
 for(let it=0;it<3;it++){const d=CV.rockDist(c.x,c.y,c.z);if(d>=r)break;CV.rockGrad(c.x,c.y,c.z,_g);c.addScaledVector(_g,r-d+.001);if(_g.y>.55)fl|=1;if(_g.y<-.5)fl|=2;if(vel){const vn=vel.dot(_g);if(vn<0)vel.addScaledVector(_g,-vn)}}
 for(const b of BOXES){if(!b.on)continue;const nx=clamp(c.x,b.min.x,b.max.x),ny=clamp(c.y,b.min.y,b.max.y),nz=clamp(c.z,b.min.z,b.max.z);let dx=c.x-nx,dy=c.y-ny,dz=c.z-nz;const d2=dx*dx+dy*dy+dz*dz;
  if(d2<r*r){let d=Math.sqrt(d2);if(d<1e-5){dx=0;dy=1;dz=0;d=1;c.y=b.max.y}else{const k=(r-d)/d;c.x+=dx*k;c.y+=dy*k;c.z+=dz*k}_g.set(dx/d,dy/d,dz/d);if(_g.y>.55)fl|=1;if(vel){const vn=vel.dot(_g);if(vn<0)vel.addScaledVector(_g,-vn)}}}
 return fl}
function los(a,b){_t.copy(b).sub(a);const L=_t.length(),n=Math.ceil(L/.45);for(let k=1;k<n;k++){const s=k/n;if(CV.air(a.x+_t.x*s,a.y+_t.y*s,a.z+_t.z*s)>-.05)return false}return true}
function relPan(p){_t.copy(p).sub(camera.position).applyQuaternion(camera.quaternion.clone().invert());return clamp(_t.x/(Math.hypot(_t.x,_t.z)||1),-1,1)}
function addNoise(p,r){G.noises.push({p:p.clone(),r,t:G.time})}
function toast(s,ms=2600){const t=$('toast');t.textContent=s;t.style.opacity=1;clearTimeout(G.toastT);G.toastT=setTimeout(()=>t.style.opacity=0,ms)}
function fade(on){$('fade').style.opacity=on?1:0}
function flash(a=.8){const f=$('flash');f.style.opacity=a;setTimeout(()=>f.style.opacity=0,60)}
const glowTex=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),gr=g.createRadialGradient(32,32,0,32,32,32);gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(.3,'rgba(255,255,255,.4)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.fillRect(0,0,64,64);return new THREE.CanvasTexture(c)})();
function glint(color=0xffe2a0,s=.35){const m=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,color,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,opacity:.5}));m.scale.set(s,s,1);return m}

/* ---------- torch (flashlight) ---------- */
const torch={on:true,grp:new THREE.Group(),flick:0};
function buildTorch(){caveScene.add(torch.grp);const hi=QUAL==='high';
 torch.spot=new THREE.SpotLight(0xfff0d8,120,40,.5,.55,1.7);torch.spot.position.set(.2,-.2,-.3);torch.spot.castShadow=true;torch.spot.shadow.mapSize.set(hi?1024:512,hi?1024:512);torch.spot.shadow.bias=-.0006;torch.spot.shadow.normalBias=.04;torch.spot.shadow.camera.near=.15;torch.spot.shadow.camera.far=40;
 const tg=new THREE.Object3D();tg.position.set(.05,-.12,-8);torch.grp.add(torch.spot,tg);torch.spot.target=tg;
 torch.fill=new THREE.PointLight(0xfff0d8,1.2,6,2);torch.fill.position.set(0,0,-.3);torch.grp.add(torch.fill);
 const h=10,r=Math.tan(.5)*h,bg=new THREE.ConeGeometry(r,h,32,1,true);bg.translate(0,-h/2,0);bg.rotateX(Math.PI/2);
 torch.beamMat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,uniforms:{uI:{value:.1}},
  vertexShader:`varying float vL;varying vec3 vN;varying vec3 vV;void main(){vL=clamp(-position.z/10.,0.,1.);vec4 mv=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);vV=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}`,
  fragmentShader:`uniform float uI;varying float vL;varying vec3 vN;varying vec3 vV;void main(){float f=pow(abs(dot(vN,vV)),2.5);float a=uI*f*pow(1.-vL,1.8)*smoothstep(0.,.06,vL);gl_FragColor=vec4(vec3(1.,.93,.8)*a,a);}`});
 torch.beam=new THREE.Mesh(bg,torch.beamMat);torch.beam.position.set(.2,-.2,-.35);torch.beam.frustumCulled=false;torch.grp.add(torch.beam);
 torch.fp=MD.buildFPTorch();torch.fp.position.set(.2,-.21,-.22);torch.fp.rotation.set(.04,-.04,0);torch.grp.add(torch.fp)}
function torchUpdate(dt){torch.grp.position.copy(camera.position);torch.grp.quaternion.slerp(camera.quaternion,1-Math.exp(-18*dt));
 let k=torch.on?(P.bat>0?.25+.75*clamp(P.bat/40,0,1):.04):0;if(torch.flick>0){torch.flick-=dt;k*=Math.random()<.5?.05:.6}
 if(torch.on&&P.bat<15&&P.bat>0&&Math.random()<.05)k*=.2;if(G.mode==='play'&&K.vis&&K.pos.distanceTo(P.pos)<9&&Math.random()<.12)k*=.3;if(G.mode==='dead')k=Math.random()<.25?.01:.07;
 torch.spot.intensity=130*k;torch.fill.intensity=1.2*k;torch.beamMat.uniforms.uI.value=.09*k;torch.fp.visible=G.mode==='play'&&P.state!=='hide'}

/* ---------- light pools ---------- */
function buildPools(){const n=QUAL==='high'?6:4;for(let i=0;i<n;i++){const l=new THREE.PointLight(0xffffff,0,8,2);caveScene.add(l);POOL.push(l)}
 for(let i=0;i<(QUAL==='high'?3:2);i++){const s=new THREE.SpotLight(0x9db6ff,0,46,.42,.7,1.25);const t=new THREE.Object3D();caveScene.add(s,t);s.target=t;SPOTS.push(s)}}
function updatePools(){const cp=camera.position;
 const act=LS.filter(s=>s.on&&s.i>0).map(s=>[cp.distanceToSquared(s.p)/(s.prio*s.prio),s]).filter(a=>a[0]<2200).sort((a,b)=>a[0]-b[0]);
 for(let i=0;i<POOL.length;i++){const l=POOL[i],e=act[i];if(!e){l.intensity=0;continue}const s=e[1];l.position.copy(s.p);l.color.copy(s.c);let f=1;
  if(s.fl){const t=G.time*s.fl+s.ph;f=.8+.2*Math.sin(t*3.1)*Math.sin(t*7.7);if(s.fl>4&&Math.sin(t*.9+s.ph)>.93)f=.08}l.intensity=s.i*f*s.mul;l.distance=s.d}
 const sh=SHAFTS.map(s=>[Math.hypot(cp.x-s.x,cp.z-s.z)+Math.max(0,s.floor-cp.y-3)*3,s]).sort((a,b)=>a[0]-b[0]);
 for(let i=0;i<SPOTS.length;i++){const s=SPOTS[i],e=sh[i];if(!e||e[0]>60){s.intensity=0;continue}const S=e[1];s.position.set(S.x,S.top,S.z);s.target.position.set(S.x+.3,S.floor,S.z);s.color.set(S.color);s.intensity=S.int;s.angle=S.ang}}

/* ---------- cave world ---------- */
function bloodTex(){const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d');g.fillStyle='rgba(70,4,3,.95)';
 for(let i=0;i<9;i++){g.beginPath();g.ellipse(128+R(-40,40),128+R(-40,40),R(10,50),R(8,40),R(0,3),0,7);g.fill()}for(let i=0;i<30;i++){g.beginPath();g.arc(128+R(-110,110),128+R(-110,110),R(1,6),0,7);g.fill()}
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t}
function decals(list,mat){const pos=[],uv=[],idx=[];let n=0;for(const[x,y,z,s,a]of list){const ca=Math.cos(a)*s,sa=Math.sin(a)*s;
  for(const[u,v]of[[-1,-1],[1,-1],[1,1],[-1,1]]){pos.push(x+u*ca-v*sa,y,z+u*sa+v*ca);uv.push((u+1)/2,(v+1)/2)}idx.push(n,n+2,n+1,n,n+3,n+2);n+=4}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();
 const m=new THREE.Mesh(g,mat);m.receiveShadow=true;return m}
const NV=k=>{const p=CV.NODES[k].p;return new V3(p[0],p[1],p[2])};
async function buildWorld(progress){
 const geos=await CV.buildCave(p=>progress(.15+p*.6));
 const cm=CV.caveMaterial(MD.TEX.rock,MD.TEX.dirt);for(const g of geos){const m=new THREE.Mesh(g,cm);m.castShadow=m.receiveShadow=true;caveScene.add(m)}
 caveScene.add(new THREE.HemisphereLight(0x1a2030,0x050403,.25));
 buildPools();buildTorch();
 // light gaps (moon through cracks) with volumetric beams + dust
 const beamM=c=>new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,fog:false,uniforms:{uC:{value:new THREE.Color(c)},uI:{value:.16}},
  vertexShader:`varying float vY;varying vec3 vN;varying vec3 vV;void main(){vY=uv.y;vec4 mv=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);vV=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}`,
  fragmentShader:`uniform vec3 uC;uniform float uI;varying float vY;varying vec3 vN;varying vec3 vV;void main(){float f=pow(abs(dot(vN,vV)),2.);float a=uI*f*smoothstep(0.,.35,vY)*(.35+.65*vY);gl_FragColor=vec4(uC*a,a);}`});
 CV.SHAFTS.forEach(([x,y,z,r],i)=>{const last=i===CV.SHAFTS.length-1,col=last?0xffd8b0:0x9db6ff;const floor=CV.floorBelow(x,y,z,30)??y-6;const h=y+6-floor;
  const b=new THREE.Mesh(new THREE.CylinderGeometry(r*.8,r*1.5,h,24,1,true),beamM(col));b.position.set(x,floor+h/2,z);caveScene.add(b);
  const sky=new THREE.Mesh(new THREE.CircleGeometry(r*2,24),new THREE.MeshBasicMaterial({color:new THREE.Color(col).multiplyScalar(last?2.2:1.4),fog:false}));sky.rotation.x=Math.PI/2;sky.position.set(x+.6,31.6,z-.4);caveScene.add(sky);
  const dp=new Float32Array(90*3);for(let k=0;k<90;k++){const a=Math.random()*6.28,rr=Math.random()*r*1.2;dp[k*3]=x+Math.cos(a)*rr;dp[k*3+1]=floor+Math.random()*h;dp[k*3+2]=z+Math.sin(a)*rr}
  const dg=new THREE.BufferGeometry();dg.setAttribute('position',new THREE.BufferAttribute(dp,3));const dust=new THREE.Points(dg,new THREE.PointsMaterial({map:glowTex,color:col,size:.07,transparent:true,opacity:.55,depthWrite:false,blending:THREE.AdditiveBlending}));caveScene.add(dust);
  SHAFTS.push({x,z,floor,top:Math.min(30,y+10),color:col,int:last?90:55*Math.min(1.6,r),ang:Math.min(.6,Math.atan((r*1.6)/(y+10-floor))*1.6),dust,y0:floor,h})});
 // lake
 const water=new THREE.Mesh(new THREE.CircleGeometry(15,48),new THREE.MeshStandardMaterial({color:0x061014,roughness:.04,metalness:.3,normalMap:MD.TEX.dirt.normalMap,normalScale:new THREE.Vector2(.25,.25),transparent:true,opacity:.86}));
 water.rotation.x=-Math.PI/2;water.position.set(70,-3.55,46);water.material.normalMap=MD.TEX.dirt.normalMap.clone();water.material.normalMap.repeat.set(5,5);water.material.normalMap.wrapS=water.material.normalMap.wrapT=THREE.RepeatWrapping;caveScene.add(water);G.water=water;
 // blood trail from the door to the lake
 const trail=[];const path=['E1','C1','K1','K2','P1','P2','P3','C2','P4','P5','C3'];const r0=rng(5);
 for(let i=0;i<path.length-1;i++){const a=NV(path[i]),b=NV(path[i+1]),L=a.distanceTo(b);for(let s=0;s<L;s+=1.3){const p=a.clone().lerp(b,s/L);p.x+=(r0()-.5)*.8;p.z+=(r0()-.5)*.8;const f=CV.floorBelow(p.x,p.y+1.2,p.z,4);if(f!=null)trail.push([p.x,f+.012,p.z,.1+r0()*.22,r0()*6])}}
 for(const[x,z,y]of[[12,12,0],[58,22,-2],[-5,95,11],[-11,100,11],[-12.5,102.5,11]]){const f=CV.floorBelow(x,y+1.5,z,4);if(f!=null)trail.push([x,f+.012,z,.7,r0()*6])}
 caveScene.add(decals(trail,new THREE.MeshStandardMaterial({map:bloodTex(),transparent:true,depthWrite:false,roughness:.18,polygonOffset:true,polygonOffsetFactor:-3})));
 // rock door at the entrance + a moonlit outside for the story
 doorSlab=MD.buildDoorSlab();doorSlab.position.set(-3.3,0,10);caveScene.add(doorSlab);G.doorBox=box([-4.2,-1,7],[-2.4,6,13]);
 doorSky=new THREE.Mesh(new THREE.PlaneGeometry(6,6),new THREE.MeshBasicMaterial({color:0x6d84b8,fog:false}));doorSky.rotation.y=Math.PI/2;doorSky.position.set(-9.5,2,10);caveScene.add(doorSky);doorMoon=addLight(new V3(-6,2.2,10),0x8aa4ff,18,16,{prio:2,on:false});
 // throne + Kalkutu
 throne=MD.buildThrone();const tp=new V3(-12,11,103);tp.y=floorAt(tp.x,tp.y,tp.z)-.05;throne.position.copy(tp);throne.rotation.y=Math.atan2(8,-15);caveScene.add(throne);
 const cr=rng(9);for(let k=0;k<7;k++){const a=-1.2+k*.4,d=2.1+cr()*.3;const cx=tp.x+Math.sin(throne.rotation.y+a)*d,cz=tp.z+Math.cos(throne.rotation.y+a)*d;const cy=floorAt(cx,tp.y,cz);
  const c=new THREE.Mesh(new THREE.CylinderGeometry(.025,.03,.12+cr()*.18,8),new THREE.MeshStandardMaterial({color:0xd8cfb2,roughness:.6}));c.position.set(cx,cy+.1,cz);caveScene.add(c);const fl=glint(0xffa040,.22);fl.position.set(cx,cy+.27,cz);caveScene.add(fl)}
 candleLight=addLight(new V3(tp.x+Math.sin(throne.rotation.y)*1.8,tp.y+.8,tp.z+Math.cos(throne.rotation.y)*1.8),0xff8a3a,5,8,{fl:2,prio:2});
 KR=MD.buildKalkutu();caveScene.add(KR.root);eyeLight=addLight(new V3(),0xff5a10,2.5,5,{prio:3,on:false});
 // bridge over the chasm, lever, gate, rope, ladder, mine
 bridge=new THREE.Group();const bm=MD.buildBridge(6.9);bridge.add(bm);bridge.position.set(19.5,10.02,80);caveScene.add(bridge);G.bridgeBox=box([12.4,9.6,79.1],[19.6,10.03,80.9],false);G.railBoxes=[box([12.4,9.6,78.8],[19.6,11.1,79.05],false),box([12.4,9.6,80.95],[19.6,11.1,81.2],false)];
 lever=MD.buildLever();lever.position.set(25,floorAt(25,10,84),84.2);lever.rotation.y=Math.PI;caveScene.add(lever);addLight(new V3(13,11,73),0x5ab0ff,3,9,{prio:1});
 for(const[x,y,z]of[[12,10,73],[21,10,87],[56,-2,14],[66,-2,25],[-14,11,91]]){const c=MD.buildCrystal();c.position.set(x,floorAt(x,y,z),z);caveScene.add(c);addLight(new V3(x,c.position.y+.5,z),0x3a8cff,2.2,7)}
 for(const[x,y,z]of[[74,-4,38],[60,-4,48],[83,-4,50],[44,10.5,73],[31,10,60]]){const m=MD.buildMushrooms();m.position.set(x,floorAt(x,y,z),z);caveScene.add(m);addLight(new V3(x,m.position.y+.4,z),0x40ff80,1.4,6)}
 const gy=floorAt(-24,3,68);gate=MD.buildGate();gate.position.set(-24,gy,68);gate.userData.y0=gy;caveScene.add(gate);G.gateBox=box([-27.6,gy-1,67.7],[-20.4,gy+3.6,68.3]);
 ropeMesh=MD.buildHangingRope(13.3);ropeMesh.position.set(CV.ROPE.x,CV.ROPE.y1,CV.ROPE.z);caveScene.add(ropeMesh);
 ladder=MD.buildLadder(28);ladder.position.set(CV.LADDER.x-.25,floorAt(CV.LADDER.x,3,CV.LADDER.z),CV.LADDER.z);ladder.rotation.y=Math.PI/2;caveScene.add(ladder);
 const segs=[['MB','M0'],['M0','MG'],['MG','M1'],['M1','M2'],['M1','MS']];let tk=0;
 for(const[a,b]of segs){const A=NV(a),B=NV(b),L=A.distanceTo(B),yaw=Math.atan2(B.x-A.x,B.z-A.z);
  for(let s=2;s<L-1;s+=4.2){const p=A.clone().lerp(B,s/L);const f=floorAt(p.x,p.y,p.z);const t=MD.buildTimber(3.5);t.position.set(p.x,f,p.z);t.rotation.y=yaw;caveScene.add(t);
   if(tk++%2===0){const bl=MD.buildBulb();bl.position.set(p.x,f+3.1,p.z);caveScene.add(bl);const ls=addLight(new V3(p.x,f+2.7,p.z),0xffa850,5,9,{fl:tk%3?1.5:6,prio:1.2});ls.bulb=bl}}
  const rails=[],mm=new THREE.MeshStandardMaterial({color:0x2b2622,metalness:.9,roughness:.45}),wm=new THREE.MeshStandardMaterial({map:MD.TEX.wood.map,roughness:.95});
  for(let s=0;s<L;s+=.7){const p=A.clone().lerp(B,s/L),f=floorAt(p.x,p.y,p.z);const sl=new THREE.Mesh(new THREE.BoxGeometry(1.3,.07,.18),wm);sl.position.set(p.x,f+.03,p.z);sl.rotation.y=yaw;sl.receiveShadow=true;caveScene.add(sl);
   for(const o of[-.45,.45]){const rl=new THREE.Mesh(new THREE.BoxGeometry(.06,.07,.72),mm);rl.position.set(p.x+Math.cos(yaw)*o,f+.09,p.z-Math.sin(yaw)*o);rl.rotation.y=yaw;caveScene.add(rl)}}}
 for(const[x,z,ry]of[[-23,72.5,.1],[-34,58.6,1.5]]){const c=MD.buildCart();c.position.set(x,floorAt(x,3,z),z);c.rotation.y=ry;caveScene.add(c);box([x-.8,c.position.y,z-.8],[x+.8,c.position.y+1.2,z+.8])}
 const exitSign=new THREE.Mesh(new THREE.PlaneGeometry(.9,.45),new THREE.MeshStandardMaterial({map:MD.TEX.lExit,roughness:.9}));exitSign.position.set(-25.4,floorAt(-25,3,47)+2.4,47.2);exitSign.rotation.y=Math.PI*.95;caveScene.add(exitSign);
 for(const[x,z]of[[3,6],[12,15.5],[60,26],[-40,63]]){const c=MD.buildCrate();c.position.set(x,floorAt(x,0,z)+.3,z);const y=CV.floorBelow(x,30,z);c.rotation.y=Math.random();caveScene.add(c)}
 // items
 const it=(id,kind,x,y,z,note)=>{const m=MD.buildItem(kind==='note'?(note==='phone'?'phone':note==='scarf'?'scarf':'note'):kind);m.position.set(x,floorAt(x,y,z)+.01,z);m.rotation.y=Math.random()*6;
  const gl=glint(kind==='note'?0xfff2d0:0xffd890,kind==='note'?.5:.4);gl.position.y=.12;m.add(gl);caveScene.add(m);ITEMS.push({id,kind,note,mesh:m,p:m.position.clone(),gl})};
 it('bag','backpack',14,0,13.5);it('b1','battery',64,-2,24);it('phone','note',58,-2,22,'phone');it('f1','food',65,-2.5,30);it('j1','note',64,-4,40,'j1');it('rope','rope',80,-4,52);it('w1','water',76,-4,40);
 it('g1','glowstick',48,9.5,61);it('diary','note',38,10,57.5,'diary');it('b2','battery',45,10.5,76.5);it('f2','food',30,10,64);it('j2','note',26.5,10,79,'j2');it('m1','medkit',6,10,82.5);it('w2','water',27,10,76);
 it('scarf','note',-4,11,95,'scarf');{const k=throne.position.clone().add(new V3(Math.sin(throne.rotation.y)*1.35,0,Math.cos(throne.rotation.y)*1.35));it('key','key',k.x,k.y+.5,k.z);keyItem=ITEMS[ITEMS.length-1]}
 it('b3','battery',-41,3,58);it('w3','water',-43,3,62);it('j3','note',-40,3,63,'j3');it('g2','glowstick',-23,3,58);it('m2','medkit',-25,3,41);it('b4','battery',-21,7,84);it('f3','food',-38,3,57);
 // interactions
 const R0=NV('R0');R0.y=floorAt(R0.x,R0.y,R0.z);
 INTER.push({k:'rope',p:R0,r:2.2,cond:()=>!G.flags.rope,fn:()=>{if(!G.inv.rope){toast(T().needRope);return}G.inv.rope=0;G.flags.rope=true;ropeMesh.visible=true;AU.S.pick();updateInv()}});
 INTER.push({k:'climb',p:new V3(CV.ROPE.x,R0.y,CV.ROPE.z+.6),r:1.8,cond:()=>G.flags.rope&&P.pos.y<2,fn:()=>startClimb({x:CV.ROPE.x,z:CV.ROPE.z+.55,y0:R0.y,y1:CV.ROPE.y1-.4,yaw:0,top:ropeTop})});
 INTER.push({k:'lever',p:lever.position.clone(),r:2,cond:()=>!G.flags.bridge,fn:lowerBridge});
 INTER.push({k:'gate',p:new V3(-24,gy,69.6),r:2.4,cond:()=>!G.flags.gate,fn:()=>{if(!G.inv.key){toast(T().needKey);AU.S.chain();return}openGate()}});
 INTER.push({k:'climb',p:new V3(CV.LADDER.x+.8,ladder.position.y,CV.LADDER.z),r:1.8,cond:()=>P.pos.y<8,fn:()=>startClimb({x:CV.LADDER.x+.55,z:CV.LADDER.z,y0:ladder.position.y,y1:CV.LADDER.y1-.6,yaw:Math.PI/2,top:winGame,ladder:true})});
 for(const[x,y,z,fx,fz]of CV.NICHES){const L=Math.hypot(fx,fz),f=new V3(fx/L,0,fz/L),fl=floorAt(x,y,z);const spot={cam:new V3(x-f.x*.15,fl+1.0,z-f.z*.15),yaw:Math.atan2(-f.x,-f.z),exit:new V3(x+f.x*1.5,fl,z+f.z*1.5),p:new V3(x,fl,z)};
  INTER.push({k:'hide',p:new V3(x+f.x*1.1,fl,z+f.z*1.1),r:1.7,cond:()=>true,fn:()=>enterHide(spot)})}
}

/* ---------- checkpoints & saving ---------- */
const CPS=[null,
 {at:[1.5,0,10],yaw:-Math.PI/2},{at:[28,0,5],yaw:-1.37},{at:[67,-3.5,35],yaw:-2.88},{at:[59.3,9.5,58.3],yaw:1.92},
 {at:[28,10,76.5],yaw:2.18},{at:[3.5,10,81.5],yaw:2.29},{at:[-24,3,75],yaw:0},{at:[-26.5,3,41],yaw:.17}];
const CP_TEST=[null,()=>false,p=>p.x>26.5&&p.z<12&&p.y<3,p=>p.distanceTo(NV('P5'))<4.5,p=>p.y>8&&p.distanceTo(NV('U0'))<6,p=>p.distanceTo(NV('C5E2'))<4.5,p=>p.distanceTo(NV('C5W2'))<4.5&&G.flags.bridge,p=>p.distanceTo(NV('M0'))<4.5,p=>p.distanceTo(NV('C8'))<6];
function defaultSave(){return{cp:1,inv:{battery:0,food:1,water:1,medkit:0,glowstick:0,rope:0,key:0},hp:100,food:55,water:50,bat:50,taken:[],flags:{rope:false,bridge:false,key:false,gate:false},events:[]}}
function snapshot(){return{cp:G.cp,inv:{...G.inv},hp:Math.max(40,P.hp),food:Math.max(25,P.food),water:Math.max(25,P.water),bat:Math.max(15,P.bat),taken:[...G.taken],flags:{...G.flags},events:[...G.events]}}
function loadSaved(){try{const s=JSON.parse(store.get(SAVE_KEY));return s&&s.cp?s:null}catch(e){return null}}
function reachCP(n){if(n<=G.cp)return;G.cp=n;G.save=snapshot();store.set(SAVE_KEY,JSON.stringify(G.save));toast(fmt(T().cpSaved,{n}));updateObjective();kForCP();AU.S.pick()}
function applySave(s){G.cp=s.cp;G.inv={...s.inv};G.taken=new Set(s.taken);G.flags={...s.flags};G.events=new Set(s.events);P.hp=s.hp;P.food=s.food;P.water=s.water;P.bat=s.bat;
 const c=CPS[s.cp];P.pos.set(c.at[0],floorAt(c.at[0],c.at[1],c.at[2]),c.at[2]);P.vel.set(0,0,0);P.yaw=c.yaw;P.pitch=0;P.state='walk';P.wantCrouch=false;P.stam=1;P.minVy=0;P.warn={};
 for(const it of ITEMS)it.mesh.visible=!G.taken.has(it.id);
 bridge.rotation.z=G.flags.bridge?0:-1.4;G.bridgeBox.on=G.flags.bridge;G.railBoxes.forEach(b=>b.on=G.flags.bridge);lever.userData.arm.rotation.x=G.flags.bridge?.8:-.7;
 ropeMesh.visible=G.flags.rope;gate.position.y=gate.userData.y0+(G.flags.gate?3.1:0);G.gateBox.on=!G.flags.gate;
 doorSlab.position.y=0;doorSky.visible=false;doorMoon.on=false;G.doorBox.on=true;
 for(const g of GLOWS){caveScene.remove(g.mesh);g.light.on=false}GLOWS.length=0;G.noises.length=0;
 torch.on=true;$('bTorch').classList.add('on');$('hideOv').classList.add('hide');FX.uniforms.uRed.value=0;FX.uniforms.uDist.value=0;
 kForCP();updateObjective();updateInv()}
function updateObjective(){$('obj').textContent=T().obj[G.cp-1]||''}

/* ---------- inventory UI ---------- */
const ICON={battery:'<svg viewBox="0 0 24 24"><path fill="#e8e2a0" d="M7 6h9v3h2v6h-2v3H7z"/></svg>',food:'<svg viewBox="0 0 24 24"><path fill="#d79a3a" d="M6 7h12v12H6z"/><path fill="#8a2418" d="M6 10h12v6H6z"/></svg>',
 water:'<svg viewBox="0 0 24 24"><path fill="#4aa3d8" d="M10 2h4v3l2 2v15H8V7l2-2z"/></svg>',medkit:'<svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="14" rx="2" fill="#b81b16"/><path fill="#fff" d="M11 9h2v3h3v2h-3v3h-2v-3H8v-2h3z"/></svg>',
 glowstick:'<svg viewBox="0 0 24 24"><rect x="10" y="3" width="4" height="18" rx="2" fill="#5f6" transform="rotate(30 12 12)"/></svg>',rope:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="7" fill="none" stroke="#b08a50" stroke-width="3"/></svg>',key:'<svg viewBox="0 0 24 24"><circle cx="7" cy="12" r="4" fill="none" stroke="#c9b48a" stroke-width="2.5"/><path stroke="#c9b48a" stroke-width="2.5" d="M11 12h10M18 12v4M15 12v3"/></svg>'};
function updateInv(){const el=$('inv');el.innerHTML='';const t=T().inv;
 for(const k of['battery','food','water','medkit','glowstick','rope','key']){const n=G.inv[k]||0;if((k==='rope'||k==='key')&&!n)continue;const b=document.createElement('button');b.className='chip'+(n?'':' off');b.innerHTML=ICON[k]+'<b></b>';b.querySelector('b').textContent=n;b.title=t[k];b.setAttribute('aria-label',t[k]);
  b.onclick=e=>{e.stopPropagation();k==='glowstick'?throwGlow():useItem(k)};el.appendChild(b)}
 $('glowN').textContent=G.inv.glowstick||0}
function useItem(k){if(G.mode!=='play'||!G.inv[k])return;const u=T().used;
 if(k==='battery'){if(P.bat>92)return;P.bat=Math.min(100,P.bat+50);AU.S.click()}else if(k==='food'){if(P.food>92)return;P.food=Math.min(100,P.food+40);AU.S.eat()}
 else if(k==='water'){if(P.water>92)return;P.water=Math.min(100,P.water+45);AU.S.drink()}else if(k==='medkit'){if(P.hp>92)return;P.hp=Math.min(100,P.hp+50);AU.S.pick()}else return;
 G.inv[k]--;toast(u[k]);updateInv()}
function takeItem(it){if(G.taken.has(it.id))return;
 if(it.kind==='note'){openNote(it.note);return}
 G.taken.add(it.id);it.mesh.visible=false;AU.S.pick();const g=T().got;
 if(it.kind==='backpack'){G.inv.battery+=2;G.inv.food+=1;G.inv.water+=1;G.inv.glowstick+=3;toast(g.backpack,3800)}
 else{G.inv[it.kind]=(G.inv[it.kind]||0)+(it.kind==='glowstick'?3:1);toast(g[it.kind])}
 if(it.kind==='key'){G.flags.key=true;if(K.state==='perch')wakeKalkutu(2.2)}
 updateInv()}
function openNote(id){const n=T().notes[id];if(!n)return;G.notes.add(id);$('noteT').textContent=n[0];$('noteB').textContent=n[1];$('noteOv').classList.remove('hide');G.mode='note';AU.S.click();unlock()}
$('bNoteClose').onclick=()=>{$('noteOv').classList.add('hide');G.mode='play';lockPointer()};

/* ---------- interactions ---------- */
function startClimb(c){P.state='climb';P.climb=c;P.pos.set(c.x,Math.max(P.pos.y,c.y0),c.z);P.yaw=c.yaw;P.pitch=-.2;P.vel.set(0,0,0);P.climbStep=0;toast(T().ladderUp,1800)}
function ropeTop(){P.state='walk';P.pos.set(59.3,floorAt(59.3,10.5,58.3),58.3);P.yaw=1.92;reachCP(4)}
function lowerBridge(){G.flags.bridge=true;AU.S.chain();AU.S.creak(.15,-.3);G.anim.push({t:0,d:2.6,f:k=>{bridge.rotation.z=-1.4*(1-k*k);lever.userData.arm.rotation.x=-.7+1.5*Math.min(1,k*3);if(k>=1){G.bridgeBox.on=true;G.railBoxes.forEach(b=>b.on=true);S_thud()}}});addNoise(lever.position,30)}
const S_thud=()=>{AU.S.thud(.6);AU.S.rocks(.3,0)};
function openGate(){G.flags.gate=true;G.inv.key=0;updateInv();AU.S.chain();AU.S.creak(.18);G.anim.push({t:0,d:3,f:k=>{gate.position.y=gate.userData.y0+3.1*k;if(k>=1)G.gateBox.on=false}});addNoise(gate.position,25)}
function enterHide(s){P.state='hide';P.spot=s;P.yaw=s.yaw;P.pitch=-.05;$('hideOv').classList.remove('hide');K.sawHide=K.vis&&K.state==='chase'&&K.seenT<.9;AU.S.thud(.12)}
function leaveHide(){const s=P.spot;P.state='walk';P.pos.copy(s.exit);P.vel.set(0,0,0);$('hideOv').classList.add('hide')}
function findAction(){if(P.state==='hide')return{k:'leave',fn:leaveHide};if(P.state==='climb')return null;
 const p=P.pos,f=camFwd();let best=null,bs=1e9;
 const look=(pt,r,k,fn)=>{const dx=pt.x-p.x,dz=pt.z-p.z,dy=pt.y-p.y,d=Math.hypot(dx,dz);if(d>r||Math.abs(dy)>2.2)return;const fc=d<.9?1:(dx*f.x+dz*f.z)/(d*Math.hypot(f.x,f.z)||1);if(fc<.25)return;const s=d-fc*.8;if(s<bs){bs=s;best={k,fn}}};
 for(const it of ITEMS)if(!G.taken.has(it.id))look(it.p,1.8,it.kind==='note'?'read':'take',()=>takeItem(it));
 for(const n of INTER)if(n.cond())look(n.p,n.r,n.k,n.fn);return best}
function doAction(){if(G.mode!=='play')return;const a=findAction();if(a)a.fn()}

/* ---------- glow sticks (thrown light, makes a sound where it lands) ---------- */
function throwGlow(){if(G.mode!=='play'||!G.inv.glowstick||P.state!=='walk')return;G.inv.glowstick--;updateInv();const f=camFwd(new V3());
 const m=new THREE.Mesh(new THREE.CylinderGeometry(.008,.008,.15,8),new THREE.MeshStandardMaterial({color:0x6bff7a,emissive:0x40ff60,emissiveIntensity:4}));m.add(glint(0x66ff88,.5));caveScene.add(m);
 const g={mesh:m,p:camera.position.clone().addScaledVector(f,.4),v:f.multiplyScalar(10).add(new V3(0,2.2,0)),life:120,landed:false,light:addLight(new V3(),0x40ff70,4,9,{prio:2.5})};GLOWS.push(g);AU.S.click()}
function glowUpdate(dt){for(let i=GLOWS.length-1;i>=0;i--){const g=GLOWS[i];g.life-=dt;g.v.y-=9.8*dt;g.p.addScaledVector(g.v,dt);const d=CV.rockDist(g.p.x,g.p.y,g.p.z);
  if(d<.04){CV.rockGrad(g.p.x,g.p.y,g.p.z,_g);g.p.addScaledVector(_g,.04-d);const vn=g.v.dot(_g);if(vn<0){g.v.addScaledVector(_g,-1.4*vn);g.v.multiplyScalar(.55);if(!g.landed&&-vn>2){g.landed=true;addNoise(g.p,12);AU.S.click()}}}
  g.mesh.position.copy(g.p);g.mesh.rotation.x+=g.v.length()*dt*3;g.light.p.copy(g.p).y+=.1;g.light.mul=g.life<10?g.life/10:1;if(g.life<=0){caveScene.remove(g.mesh);g.light.on=false;GLOWS.splice(i,1)}}}

/* ---------- player ---------- */
function playerUpdate(dt){
 if(P.state==='hide'){camera.position.copy(P.spot.cam);P.yaw=clamp(P.yaw,P.spot.yaw-.9,P.spot.yaw+.9);camera.rotation.set(P.pitch,P.yaw,0);return}
 if(P.state==='climb'){const c=P.climb,up=(inp.f-inp.b)-inp.jy;if(Math.abs(up)>.25){P.pos.y=clamp(P.pos.y+Math.sign(up)*2*dt,c.y0,c.y1);P.climbStep+=dt;if(P.climbStep>.38){P.climbStep=0;c.ladder?AU.S.ladder():AU.S.step(.4)}}
  P.pos.x=c.x;P.pos.z=c.z;camera.position.set(P.pos.x,P.pos.y+1.5,P.pos.z);P.yaw=clamp(P.yaw,c.yaw-1.2,c.yaw+1.2);camera.rotation.set(P.pitch,P.yaw,0);
  if(P.pos.y>=c.y1-.02){c.top();return}if(P.pos.y<=c.y0+.01&&up<-.25){P.state='walk'}return}
 const fx=(inp.r-inp.l)+inp.jx,fz=(inp.f-inp.b)-inp.jy,mag=Math.min(1,Math.hypot(fx,fz));
 const standClear=CV.rockDist(P.pos.x,P.pos.y+1.55,P.pos.z)>.28;P.crouch=P.wantCrouch||!standClear;
 if(!standClear&&!P.wantCrouch&&!P.warn.crawl){P.warn.crawl=1;toast(T().crawl,1500)}else if(standClear)P.warn.crawl=0;
 const run=(inp.run||inp.jrun)&&mag>.3&&!P.crouch&&P.stam>.02;P.running=run;P.stam=clamp(P.stam+(run?-.15:.1)*dt,0,1);
 let spd=(run?5:P.crouch?1.3:2.4)*mag;if(P.wet)spd*=.7;if(P.food<=0||P.water<=0)spd*=.8;
 const a=Math.atan2(fx,fz),tx=mag?Math.sin(a):0,tz=mag?Math.cos(a):0,wx=-Math.sin(P.yaw)*tz+Math.cos(P.yaw)*tx,wz=-Math.cos(P.yaw)*tz-Math.sin(P.yaw)*tx;
 const k=1-Math.exp(-(P.ground?12:2.5)*dt);P.vel.x+=(wx*spd-P.vel.x)*k;P.vel.z+=(wz*spd-P.vel.z)*k;P.vel.y=Math.max(-30,P.vel.y-16*dt);
 P.pos.addScaledVector(P.vel,dt);let ground=false;
 for(let it=0;it<2;it++){_c.set(P.pos.x,P.pos.y+.35,P.pos.z);if(collideSphere(_c,.35,P.vel)&1)ground=true;P.pos.set(_c.x,_c.y-.35,_c.z);
  const ho=P.eye-.08;_c.set(P.pos.x,P.pos.y+ho,P.pos.z);collideSphere(_c,.27,P.vel);P.pos.set(_c.x,_c.y-ho,_c.z)}
 if(ground){if(P.minVy<-9.5){P.hp-=(-P.minVy-9.5)*10;AU.S.hurt();G.shake=.4}P.minVy=0;if(P.vel.y<0)P.vel.y=-.6}else P.minVy=Math.min(P.minVy,P.vel.y);
 P.ground=ground;P.eye+=((P.crouch?.95:1.62)-P.eye)*Math.min(1,9*dt);
 if(P.hp<=0)return die('fall');
 if(P.pos.y<-14||(P.pos.x>12.6&&P.pos.x<19.4&&P.pos.z>69&&P.pos.z<91&&P.pos.y<5))return die('fall');
 P.wet=P.pos.y<-3.4&&Math.hypot(P.pos.x-70,P.pos.z-46)<15;
 const hs=Math.hypot(P.vel.x,P.vel.z);
 if(ground&&hs>.4){P.stepD+=hs*dt;P.bob+=hs*dt*2.3;const st=run?1.05:P.crouch?.55:.78;if(P.stepD>st){P.stepD=0;AU.S.step(run?1.3:P.crouch?.3:.8,P.wet);addNoise(P.pos,run?16:P.crouch?1.6:5.5);if(P.wet&&run)AU.S.splash(.1)}}
 const bob=Math.sin(P.bob)*.035*Math.min(1,hs/2.4),sw=Math.cos(P.bob*.5)*.025*Math.min(1,hs/2.4),sh=G.shake>0?G.shake*.06:0;
 camera.position.set(P.pos.x+Math.cos(P.yaw)*sw,P.pos.y+P.eye+bob,P.pos.z-Math.sin(P.yaw)*sw);camera.rotation.set(P.pitch+R(-sh,sh),P.yaw+R(-sh,sh),sw*.3)}

/* ---------- Kalkutu: rig driver + AI ---------- */
K={pos:new V3(),yaw:0,state:'away',mode:'walk',vis:false,path:null,pi:0,goal:new V3(),repath:0,stun:0,stunCd:0,lastSeen:new V3(),seenT:99,canSee:false,senseT:0,sawHide:false,fly:false,
 spawnIn:0,searchT:0,lookT:0,stepT:0,flapT:0,growlT:6,litT:0,script:null,st:0,anim:{t:0,shown:0,hold:0,tw:{on:false,until:0,next:1},shake:0}};
function kVis(v){K.vis=v;KR.root.visible=v;eyeLight.on=v}
function kAnim(dt,mode,jerky=true,o={}){const A=K.anim;A.t+=dt;if(jerky){A.hold-=dt;if(A.hold<=0){A.shown=A.t;A.hold=R(.03,.13)}}else A.shown=A.t;
 const tw=A.tw;if(tw.on){tw.until-=dt;if(tw.until<=0)tw.on=false}else if((tw.next-=dt)<=0){tw.on=true;tw.until=R(.12,.7);tw.next=R(mode==='sit'?.6:1.3,mode==='sit'?2.2:3.6);
  Object.assign(tw,{roll:R(-.95,.95),pitch:R(-.75,.3),yaw:R(-.6,.6),lean:R(-.14,.14),armL:R(-.5,.3),armR:R(-.5,.3),wing:Math.random()<.35?R(.15,.5):0,jaw:Math.random()<.45?R(.25,.75):0});
  if(K.vis&&K.pos.distanceTo(camera.position)<14)AU.S.crack(.06,relPan(K.pos))}
 if(A.shake>0)A.shake-=dt;MD.poseKalkutu(KR,mode,A.shown,{tw,shake:A.shake>0?1:0,...o})}
function kSync(){KR.root.position.copy(K.pos);KR.root.rotation.y=K.yaw;KR.head.getWorldPosition(eyeLight.p);eyeLight.p.y+=.05}
const ADJ=CV.buildGraph(),NODEV={};for(const k in CV.NODES)NODEV[k]=NV(k);
const gateEdge=(a,b)=>(a==='MG'||b==='MG')&&(a==='M0'||b==='M0'||a==='M1'||b==='M1');
function route(a,b){const dist={[a]:0},prev={},open=new Set([a]);while(open.size){let u=null,du=1e9;for(const k of open)if(dist[k]<du){du=dist[k];u=k}open.delete(u);if(u===b)break;
  for(const[v,f]of ADJ[u]){if(!G.flags.gate&&gateEdge(u,v))continue;const nd=du+NODEV[u].distanceTo(NODEV[v]);if(dist[v]===undefined||nd<dist[v]){dist[v]=nd;prev[v]=[u,f];open.add(v)}}}
 if(dist[b]===undefined)return null;const path=[];let c=b,fly=false;while(c!==a){path.unshift(c);const[pu,f]=prev[c];if(f==='climb'||f==='chasm')fly=true;c=pu}return{path,len:dist[b],fly:fly||dist[b]>32}}
function kGo(target,force){const a=CV.nearestNode(K.pos.x,K.pos.y,K.pos.z),b=CV.nearestNode(target.x,target.y,target.z);const r=route(a,b);K.goal.copy(target);if(!r){K.path=[];K.pi=0;return}K.path=r.path;K.pi=0;K.fly=r.fly}
function kMove(dt,speed,direct){let tgt=K.goal;if(!direct&&K.path){while(K.pi<K.path.length){const n=NODEV[K.path[K.pi]];if(Math.hypot(n.x-K.pos.x,n.z-K.pos.z)<1.4&&Math.abs(n.y-K.pos.y)<3.2)K.pi++;else break}if(K.pi<K.path.length)tgt=NODEV[K.path[K.pi]]}
 _t.set(tgt.x-K.pos.x,0,tgt.z-K.pos.z);const L=_t.length();if(L>.05){_t.divideScalar(L);K.pos.addScaledVector(_t,Math.min(L,speed*dt));let dy=Math.atan2(_t.x,_t.z)-K.yaw;dy=Math.atan2(Math.sin(dy),Math.cos(dy));K.yaw+=dy*Math.min(1,7*dt)}
 _c.set(K.pos.x,K.pos.y+1.2,K.pos.z);collideSphere(_c,.45,null);K.pos.x=_c.x;K.pos.z=_c.z;
 const fl=CV.floorBelow(K.pos.x,K.pos.y+(K.fly?2:1.6),K.pos.z,40);
 if(K.fly){let ty=Math.max(fl==null?K.pos.y:fl+2.2,tgt.y+1.6);if(CV.rockDist(K.pos.x,K.pos.y+2.9,K.pos.z)<.4)ty=Math.min(ty,K.pos.y-.3);K.pos.y+=clamp(ty-K.pos.y,-6*dt,6*dt)}
 else if(fl!=null)K.pos.y+=(fl-K.pos.y)*Math.min(1,10*dt);return L}
function torchOn(p,maxD=12){if(!torch.on||P.bat<3||P.state==='hide')return false;const f=camFwd(),d=_t.copy(p).sub(camera.position),L=d.length();if(L>maxD)return false;return d.divideScalar(L).dot(f)>Math.cos(.42)&&los(camera.position,p)}
function kSees(){const eye=_c.set(K.pos.x,K.pos.y+2.1,K.pos.z),d=eye.distanceTo(camera.position);const range=(torch.on&&P.bat>3?20:9)*(P.crouch?.6:1);if(d>range)return false;
 const fx=Math.sin(K.yaw),fz=Math.cos(K.yaw),dx=(camera.position.x-eye.x)/d,dz=(camera.position.z-eye.z)/d;if(d>3.5&&fx*dx+fz*dz<.2)return false;return los(eye.clone(),camera.position)}
const ZONE={4:['U0','U1','U2','U3','U4','U5'],5:['C5E2','C5E','C5W','C5W2','U4','U3'],6:['C6','MA','T6','C5W2'],7:['MB','M0','MG','M1','MS','ST','M2'],8:['M2','C8','M1']};
function kSpawnFar(){const z=ZONE[G.cp]||ZONE[4],pn=CV.nearestNode(P.pos.x,P.pos.y,P.pos.z);const opts=z.filter(n=>{const r=route(pn,n);return r&&r.len>18&&!los(NODEV[n].clone().setY(NODEV[n].y+2),camera.position)});
 const n=opts.length?opts[Math.floor(Math.random()*opts.length)]:z[0];K.pos.copy(NODEV[n]);K.state='patrol';K.fly=false;K.path=null;kVis(true);AU.S.flap(.12,relPan(K.pos));AU.S.growl(.12,relPan(K.pos))}
function kForCP(){K.script=null;K.stun=0;K.sawHide=false;K.seenT=99;K.fly=false;kVis(false);K.state='away';K.spawnIn=0;
 if(G.cp===4||G.cp===5)K.spawnIn=G.cp===4&&!G.events.has('c4')?16:7;
 if(G.cp===6){if(G.flags.key){K.spawnIn=3}else kPerch()}
 if(G.cp===7)K.spawnIn=7}
function kPerch(){K.state='perch';kVis(true);const s=throne.position.clone();K.pos.copy(s);K.yaw=throne.rotation.y;K.litT=0}
function wakeKalkutu(delay){if(K.state!=='perch')return;K.state='script';K.st=0;AU.S.growl(.4,relPan(K.pos));K.script=dt=>{K.st+=dt;
 if(K.st<delay){kAnim(dt,'sit',true,{jaw:.1});K.anim.tw.next=Math.min(K.anim.tw.next,.2);return}
 if(K.st<delay+1.6){if(!K.roared){K.roared=1;AU.S.roar(.8,relPan(K.pos));AU.S.stinger();K.anim.shake=.7;G.shake=.5}K.pos.copy(throne.position).add(new V3(Math.sin(K.yaw)*.8,0,Math.cos(K.yaw)*.8));kAnim(dt,'scare',true,{jaw:.9});return}
 K.roared=0;K.state='chase';K.seenT=0;K.lastSeen.copy(P.pos);K.repath=0}}
function kUpdate(dt){
 if(K.state==='away'){if(K.spawnIn>0&&(K.spawnIn-=dt)<=0)kSpawnFar();return}
 if(K.state==='script'){K.script(dt);kSync();return}
 if(K.state==='perch'){kSync();kAnim(dt,'sit',true,{jaw:.05});
  const d=K.pos.distanceTo(P.pos);if(torchOn(K.pos.clone().setY(K.pos.y+1.3),10))K.litT+=dt;else K.litT=Math.max(0,K.litT-dt*.5);
  for(const n of G.noises)if(G.time-n.t<.3&&n.p.distanceTo(K.pos)<n.r*.9)wakeKalkutu(.4);if(K.litT>1.3||d<1.1)wakeKalkutu(.3);return}
 if(K.state==='kill')return;
 const d=K.pos.distanceTo(P.pos);K.stunCd-=dt;
 if((K.senseT-=dt)<=0){K.senseT=.15;K.canSee=P.state!=='hide'&&P.state!=='climb'&&kSees()}
 if(K.canSee&&K.state!=='stun'){K.lastSeen.copy(P.pos);if(K.state!=='chase'){K.state='chase';K.repath=0;AU.S.roar(.5,relPan(K.pos));if(K.seenT>8)AU.S.stinger()}K.seenT=0}else K.seenT+=dt;
 if(K.state!=='chase'&&K.state!=='stun')for(const n of G.noises)if(G.time-n.t<.3&&n.p.distanceTo(K.pos)<n.r){K.state='investigate';kGo(n.p);K.lookT=3}
 if(K.state!=='stun'&&K.stunCd<=0&&d<9&&torchOn(K.pos.clone().setY(K.pos.y+1.6),9)){K.state='stun';K.stun=1.6;K.stunCd=8;P.bat=Math.max(0,P.bat-3);AU.S.screech(relPan(K.pos))}
 let mode='walk',spd=1.6;
 if(K.state==='stun'){K.stun-=dt;mode='stun';spd=0;if(K.stun<=0){K.state=K.canSee?'chase':'search';K.searchT=9;kGo(K.lastSeen)}}
 else if(K.state==='chase'){if(P.state==='hide'&&K.sawHide){kGo(P.spot.p);spd=4.3;mode='run'}else if(K.seenT>3.5){K.state='search';K.searchT=10;kGo(K.lastSeen)}
  else{if((K.repath-=dt)<=0){K.repath=.5;kGo(P.pos)}mode='run';spd=G.cp>=7?4.6:4.3}}
 else if(K.state==='investigate'){spd=2.8;mode='walk';if(K.goal.distanceTo(K.pos)<1.8){if((K.lookT-=dt)<=0)K.state='patrol';spd=0}}
 else if(K.state==='search'){spd=2;K.searchT-=dt;if(K.goal.distanceTo(K.pos)<1.8){const z=ZONE[G.cp]||[];const near=z.filter(n=>NODEV[n].distanceTo(K.lastSeen)<16);kGo(NODEV[near.length?near[Math.floor(Math.random()*near.length)]:z[0]||'C1'])}if(K.searchT<=0)K.state='patrol'}
 else if(K.state==='patrol'){if(!K.path||K.pi>=K.path.length||K.goal.distanceTo(K.pos)<1.8){const z=ZONE[G.cp]||ZONE[4];let n=z[Math.floor(Math.random()*z.length)];if(d>40){n=CV.nearestNode(P.pos.x,P.pos.y,P.pos.z)}kGo(NODEV[n]);if(d>40)K.fly=true}spd=K.fly?7:1.6}
 if(K.fly&&K.state!=='stun'){mode='fly';spd=Math.max(spd,7.5);if(d<9&&!(K.path&&K.path.slice(K.pi).some(n=>n==='U0'||n==='C5W'||n==='C5E'))&&K.pos.y-(CV.floorBelow(K.pos.x,K.pos.y+1,K.pos.z,6)??K.pos.y)<3)K.fly=false}
 const direct=K.state==='chase'&&K.canSee&&d<12&&Math.abs(K.pos.y-P.pos.y)<2.5;if(direct){K.goal.copy(P.pos);K.fly=false}
 if(spd>0)kMove(dt,spd,direct);kSync();kAnim(dt,mode,true);
 // sounds
 const pan=relPan(K.pos),vol=clamp(1.6/(1+d*d*.04),0,.6);
 if(mode==='fly'){if((K.flapT-=dt)<=0){K.flapT=.42;AU.S.flap(vol*.9,pan)}}else if(spd>0){if((K.stepT-=dt*spd)<=0){K.stepT=1.2;AU.S.hoof(vol,pan)}}
 if((K.growlT-=dt)<=0){K.growlT=R(4,9);if(d<25)AU.S.growl(vol*.7,pan)}
 // catch
 if(K.stun<=0&&P.state!=='hide'&&P.state!=='climb'&&Math.hypot(K.pos.x-P.pos.x,K.pos.z-P.pos.z)<1.15&&Math.abs(K.pos.y-P.pos.y)<1.8)die('k');
 if(P.state==='hide'&&K.sawHide&&K.pos.distanceTo(P.spot.p)<1.6)die('k')}
// scripted scares
function scriptFlyby(){if(G.events.has('c2'))return;G.events.add('c2');kVis(true);K.state='script';K.st=0;const A=new V3(50,5,27),B=new V3(70,6,12);AU.S.roar(.35,-.4);
 K.script=dt=>{K.st+=dt;const k=K.st/2.3;K.pos.copy(A).lerp(B,k);K.yaw=Math.atan2(B.x-A.x,B.z-A.z);kAnim(dt,'fly',false);if((K.flapT-=dt)<=0){K.flapT=.38;AU.S.flap(.4,relPan(K.pos))}if(k>=1){kVis(false);K.state='away'}}}
function scriptLake(){if(G.events.has('c3'))return;G.events.add('c3');const p=new V3(82.5,0,45.5);p.y=floorAt(p.x,-4,p.z);K.pos.copy(p);kVis(true);K.state='script';K.st=0;AU.S.growl(.3,relPan(p));
 K.script=dt=>{K.st+=dt;K.yaw=Math.atan2(P.pos.x-K.pos.x,P.pos.z-K.pos.z);
  if(!K.leave&&(K.st>4.5||torchOn(K.pos.clone().setY(K.pos.y+1.6),16))){K.leave=K.st;AU.S.screech(relPan(K.pos));AU.S.stinger()}
  if(K.leave){const t=K.st-K.leave;K.pos.x+=(78-K.pos.x)*dt*2;K.pos.z+=(41-K.pos.z)*dt*2;K.pos.y+=dt*(4+t*6);kAnim(dt,'fly',true);if((K.flapT-=dt)<=0){K.flapT=.35;AU.S.flap(.5,relPan(K.pos))}if(t>2.2){kVis(false);K.state='away';K.leave=0}}
  else kAnim(dt,'walk',true,{})}}
function scriptLadder(){if(K.state==='ladder')return;K.state='ladder';K.pos.set(-27,4,38);kVis(true);AU.S.roar(.8,0);AU.S.stinger();
 K.script=null}
function ladderChase(dt){if(K.state!=='ladder')return;const tx=CV.LADDER.x+1.2,tz=CV.LADDER.z;K.pos.x+=(tx-K.pos.x)*dt*2;K.pos.z+=(tz-K.pos.z)*dt*2;K.pos.y+=2.15*dt;K.yaw=-Math.PI/2;kSync();kAnim(dt,'fly',true);
 if((K.flapT-=dt)<=0){K.flapT=.36;AU.S.flap(.5,0)}if(Math.random()<dt*.5)AU.S.rocks(.2,R(-1,1));if(K.pos.distanceTo(camera.position)<1.6)die('k')}

/* ---------- death, jumpscare, win ---------- */
function die(kind){if(G.mode!=='play')return;G.mode='dead';G.deathKind=kind;unlock();$('hud').classList.add('hide');$('touch').classList.add('hide');$('hideOv').classList.add('hide');AU.setBus('chase',0);
 if(kind==='k'){G.scareT0=performance.now();K.state='kill';kVis(true);AU.S.scream();flash(.85);torch.on=true}
 else{AU.S.hurt();fade(true);setTimeout(showDead,900)}}
function showDead(){const t=T();$('dT').textContent=G.deathKind==='k'?t.dead:G.deathKind==='fall'?t.deadFall:t.deadStarve;$('dead').classList.remove('hide');fade(false);G.mode='deadmenu'}
function scareUpdate(){const t=(performance.now()-G.scareT0)/1000;const f=camFwd(new V3());f.y=0;f.normalize();const dist=t<.14?1.7-t*7:Math.max(.62,.8-t*.08);
 K.yaw=Math.atan2(-f.x,-f.z);KR.root.rotation.y=K.yaw;KR.root.position.set(0,0,0);kAnim(.016,'scare',true,{jaw:.95,shake:1});KR.root.updateMatrixWorld(true);KR.head.getWorldPosition(_t);
 KR.root.position.set(camera.position.x+f.x*dist-_t.x,camera.position.y-.05-_t.y,camera.position.z+f.z*dist-_t.z);eyeLight.p.copy(camera.position).addScaledVector(f,.4);
 camera.rotation.x=P.pitch*.3+R(-.02,.02);camera.rotation.z=R(-.03,.03);FX.uniforms.uDist.value=Math.max(0,.55-t*.25);FX.uniforms.uRed.value=Math.min(.85,t*.7);
 if(t>1.8){FX.uniforms.uDist.value=0;kVis(false);showDead()}}
function winGame(){P.state='walk';G.mode='win';unlock();AU.setBus('chase',0);AU.setBus('cave',0,1);fade(true);store.set(SAVE_KEY,'');
 setTimeout(()=>{buildOutside();setDawn(true);rpass.scene=outScene;camera.position.set(-40,MD.mountainH(-40,-150)+2,-150);camera.lookAt(0,10,40);
  KR.root.position.set(-22,MD.mountainH(-22,-175)+.1,-175);KR.root.rotation.y=.6;outScene.add(KR.root);kVis(true);MD.poseKalkutu(KR,'sit',0,{});
  $('hud').classList.add('hide');$('touch').classList.add('hide');$('wT').textContent=T().win;$('wB').textContent=T().winT;$('win').classList.remove('hide');fade(false);AU.setBus('forest',.25)},1300)}

/* ---------- outside: picnic camp, mountain, story ---------- */
let OUT=null;
function buildOutside(){if(OUT)return OUT;const o={};OUT=o;
 outScene.fog=new THREE.FogExp2(0x070a12,.011);
 o.sky=new THREE.Mesh(new THREE.SphereGeometry(800,32,16),new THREE.ShaderMaterial({side:THREE.BackSide,fog:false,depthWrite:false,uniforms:{uTop:{value:new THREE.Color(0x02040b)},uHor:{value:new THREE.Color(0x14203a)}},
  vertexShader:`varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`uniform vec3 uTop,uHor;varying vec3 vP;void main(){float h=normalize(vP).y;gl_FragColor=vec4(mix(uHor,uTop,smoothstep(-.05,.5,h)),1.);}`}));outScene.add(o.sky);
 const sp=new Float32Array(1600*3);for(let i=0;i<1600;i++){const a=Math.random()*6.28,b=Math.acos(Math.random()*.95);sp[i*3]=Math.sin(b)*Math.cos(a)*700;sp[i*3+1]=Math.cos(b)*700;sp[i*3+2]=Math.sin(b)*Math.sin(a)*700}
 const sg=new THREE.BufferGeometry();sg.setAttribute('position',new THREE.BufferAttribute(sp,3));o.stars=new THREE.Points(sg,new THREE.PointsMaterial({color:0xdfe6ff,size:1.6,sizeAttenuation:false,fog:false}));outScene.add(o.stars);
 o.moon=new THREE.Mesh(new THREE.SphereGeometry(16,24,16),new THREE.MeshBasicMaterial({color:0xe6ecff,fog:false}));o.moon.position.set(-260,240,-520);outScene.add(o.moon);
 o.hemi=new THREE.HemisphereLight(0x50618c,0x0a0c08,.5);outScene.add(o.hemi);
 o.torch=new THREE.SpotLight(0xfff0d8,0,45,.42,.55,1.6);o.torch.castShadow=true;o.torch.shadow.mapSize.set(1024,1024);outScene.add(o.torch,o.torch.target);
 o.sun=new THREE.DirectionalLight(0x9fb2e0,1.1);o.sun.position.set(-40,80,-60);o.sun.castShadow=true;o.sun.shadow.mapSize.set(2048,2048);Object.assign(o.sun.shadow.camera,{left:-25,right:25,top:25,bottom:-25,far:200});o.sun.shadow.bias=-.0005;o.sun.target.position.set(0,0,8);outScene.add(o.sun,o.sun.target);
 o.terrain=MD.buildMountain();outScene.add(o.terrain);
 // trees
 const tg=MD.buildTreeGeos(),N=QUAL==='high'?650:320,bark=new THREE.MeshStandardMaterial({map:MD.TEX.bark.map,normalMap:MD.TEX.bark.normalMap,roughness:.95}),
  needle=new THREE.MeshStandardMaterial({color:0x1d2a18,roughness:.92,normalMap:MD.TEX.grass.normalMap});
 const trunks=new THREE.InstancedMesh(tg.trunk,bark,N),fol=new THREE.InstancedMesh(tg.fol,needle,N);const m4=new THREE.Matrix4(),q=new THREE.Quaternion(),sc=new V3();let n=0;const rr=rng(77);
 o.mouthZ=-10;for(let z=0;z>-200;z-=1)if(MD.mountainH(0,z)>4.5){o.mouthZ=z;break}
 while(n<N){const a=rr()*6.28,d=11+Math.pow(rr(),.7)*320,x=Math.cos(a)*d,z=Math.sin(a)*d+10;if(Math.abs(x)<6&&z<12&&z>o.mouthZ-8)continue;const y=MD.mountainH(x,z);if(y>150)continue;
  const s=.7+rr()*.8;q.setFromAxisAngle(new V3(0,1,0),rr()*6.28);m4.compose(new V3(x,y-.2,z),q,sc.set(s,s*(.85+rr()*.4),s));trunks.setMatrixAt(n,m4);fol.setMatrixAt(n,m4);n++}
 trunks.castShadow=fol.castShadow=true;trunks.receiveShadow=fol.receiveShadow=true;outScene.add(trunks,fol);
 // camp
 const fire=new V3(0,0,10);o.fireP=fire;const barkM=new THREE.MeshStandardMaterial({map:MD.TEX.bark.map,normalMap:MD.TEX.bark.normalMap,roughness:.9}),charM=new THREE.MeshStandardMaterial({color:0x140c08,roughness:.9,emissive:0xff3a00,emissiveIntensity:.25});
 for(let k=0;k<6;k++){const l=new THREE.Mesh(new THREE.CylinderGeometry(.07,.09,1.1,8),charM);l.position.set(fire.x+Math.cos(k)*.25,.35,fire.z+Math.sin(k)*.25);l.rotation.set(Math.sin(k)*.7,0,Math.cos(k)*.7);l.castShadow=true;outScene.add(l)}
 for(let k=0;k<10;k++){const s=new THREE.Mesh(MD.blob(.13,.09,.12),new THREE.MeshStandardMaterial({map:MD.TEX.rock.map,roughness:.9}));s.position.set(fire.x+Math.cos(k/10*6.28)*.7,.05,fire.z+Math.sin(k/10*6.28)*.7);outScene.add(s)}
 const flameT=(()=>{const c=document.createElement('canvas');c.width=64;c.height=128;const g=c.getContext('2d'),gr=g.createRadialGradient(32,90,2,32,80,44);gr.addColorStop(0,'rgba(255,240,180,1)');gr.addColorStop(.35,'rgba(255,150,40,.8)');gr.addColorStop(1,'rgba(200,40,0,0)');g.fillStyle=gr;g.fillRect(0,0,64,128);return new THREE.CanvasTexture(c)})();
 o.flames=[];for(let k=0;k<14;k++){const s=new THREE.Sprite(new THREE.SpriteMaterial({map:flameT,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,color:0xffffff}));s.userData.ph=Math.random()*6;outScene.add(s);o.flames.push(s)}
 o.fireLight=new THREE.PointLight(0xff8a3a,40,28,2);o.fireLight.position.set(fire.x,1.2,fire.z);outScene.add(o.fireLight);
 const tents=[[-4.2,6.2,.6,MD.TEX.tentO],[4.4,5.4,-.7,MD.TEX.tentB],[.4,15.8,1.5,MD.TEX.tentO]];o.tents=tents.map(([x,z,r,t])=>{const te=MD.buildTent(t);te.position.set(x,MD.mountainH(x,z),z);te.rotation.y=r;outScene.add(te);return te});
 const seats=[[2.3,9],[-2.1,8.6],[.2,12.4],[-1.6,11.6]];for(const[x,z]of seats){const l=new THREE.Mesh(new THREE.CylinderGeometry(.2,.22,1.3,10),barkM);l.position.set(x,.22,z);l.rotation.set(0,Math.atan2(x-fire.x,z-fire.z)+Math.PI/2,Math.PI/2);l.castShadow=l.receiveShadow=true;outScene.add(l)}
 o.friends=[[2.3,9,MD.TEX.jacketR],[-2.1,8.6,MD.TEX.jacketG],[.2,12.4,MD.TEX.jacketB]].map(([x,z,t],i)=>{const f=MD.buildFriend(t,i===1?0x2a1a10:0x0c0806,i===1?0x9a6a4e:0x7a4e38);f.position.set(x,0,z);f.rotation.y=Math.atan2(fire.x-x,fire.z-z);outScene.add(f);return f});
 const bt=[],r1=rng(3);for(let z=8;z>o.mouthZ+2;z-=1.1){const x=4.4-(8-z)/(8-o.mouthZ)*4.4+(r1()-.5)*1.2;bt.push([x,MD.mountainH(x,z)+.04,z,.15+r1()*.3,r1()*6])}
 o.blood=decals(bt,new THREE.MeshStandardMaterial({map:bloodTex(),transparent:true,depthWrite:false,roughness:.25,polygonOffset:true,polygonOffsetFactor:-3}));outScene.add(o.blood);
 // cave mouth in the mountain
 const mz=o.mouthZ,my=MD.mountainH(0,mz);o.mouth=new V3(0,my,mz);const rockM=new THREE.MeshStandardMaterial({map:MD.TEX.rock.map,normalMap:MD.TEX.rock.normalMap,roughness:.95});
 for(let k=0;k<16;k++){const a=Math.PI*(k/15),r=3.4+Math.random()*.6;const b=new THREE.Mesh(MD.blob(1.6+Math.random(),1.3+Math.random(),1.5,(v,u)=>v.multiplyScalar(1+Math.sin(u.x*5+k)*.1)),rockM);b.position.set(Math.cos(a)*r,my+Math.sin(a)*r*1.1-.6,mz-1);b.castShadow=b.receiveShadow=true;outScene.add(b)}
 for(let k=0;k<22;k++){const b=new THREE.Mesh(MD.blob(3+Math.random()*3,2+Math.random()*3,3),rockM);const a=Math.random()*6.28;b.position.set(Math.cos(a)*(7+Math.random()*8),my+Math.random()*6,mz-4-Math.random()*6);outScene.add(b)}
 const hole=new THREE.Mesh(new THREE.CircleGeometry(3.3,24),new THREE.MeshBasicMaterial({color:0x000000}));hole.position.set(0,my+1.8,mz-.6);hole.scale.y=1.05;outScene.add(hole);
 const eb=new Float32Array(60*3);const eg=new THREE.BufferGeometry();eg.setAttribute('position',new THREE.BufferAttribute(eb,3));o.embers=new THREE.Points(eg,new THREE.PointsMaterial({map:glowTex,color:0xffa040,size:.09,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false}));outScene.add(o.embers);
 return o}
function setDawn(on){const o=OUT;o.sky.material.uniforms.uTop.value.set(on?0x2b3d63:0x02040b);o.sky.material.uniforms.uHor.value.set(on?0xe39a62:0x14203a);o.moon.visible=!on;o.stars.visible=!on;
 o.hemi.color.set(on?0xbac6dc:0x5a6c99);o.hemi.intensity=on?1.1:.8;o.sun.color.set(on?0xffc08a:0x9fb2e0);o.sun.intensity=on?2.2:1.6;o.torch.intensity=0;o.sun.position.set(on?120:-40,on?40:80,on?60:-60);outScene.fog.color.set(on?0x8a7c78:0x070a12);outScene.fog.density=on?.004:.011;o.fireLight.intensity=0;o.flames.forEach(f=>f.visible=false)}
let fireLevel=1;
function outUpdate(dt){const o=OUT;if(!o)return;const t=G.time;o.flames.forEach((s,i)=>{const ph=s.userData.ph+t*(2+i*.1);const k=fireLevel;s.visible=k>.05;s.position.set(o.fireP.x+Math.sin(ph*1.3)*.18*k,.35+((t*1.4+i*.31)%1)*.9*k,o.fireP.z+Math.cos(ph)*.18*k);const sc=(.55+.35*Math.sin(ph*2))*k*(1-((t*1.4+i*.31)%1)*.6);s.scale.set(sc*.6,sc,1)});
 o.fireLight.intensity=(28+Math.sin(t*13)*5+Math.sin(t*29)*4)*fireLevel;const e=o.embers.geometry.attributes.position;for(let i=0;i<e.count;i++){let y=e.getY(i)+dt*(.6+i%5*.2);if(y>4||y<.2){y=.3;e.setX(i,o.fireP.x+R(-.3,.3));e.setZ(i,o.fireP.z+R(-.3,.3))}e.setY(i,y)}e.needsUpdate=true;o.embers.visible=fireLevel>.05}

/* ---------- story (picnic → cave) ---------- */
const ST={i:0,t:0,dur:[7.5,7.5,7.5,8,4.5,7]};
function startStory(){buildOutside();G.mode='story';ST.i=-1;$('home').classList.add('hide');$('story').classList.remove('hide');$('bSkip').classList.remove('hide');AU.setBus('cave',0);nextSlide()}
function nextSlide(){ST.i++;ST.t=0;if(ST.i>=ST.dur.length){endStory();return}const s=T().story[ST.i];$('sTitle').textContent=s[0];$('sText').textContent='';
 const o=OUT;if(ST.i<=3){rpass.scene=outScene;setDawn(false);o.friends.forEach((f,k)=>f.visible=ST.i===0||(ST.i===1&&k>0));fireLevel=[1,.7,.25,.12][ST.i];o.blood.visible=ST.i>=2;AU.setBus('fire',[.35,.25,.1,0][ST.i]);AU.setBus('forest',.3);AU.setBus('wind',ST.i===3?.15:.04)}
 if(ST.i===4){rpass.scene=caveScene;AU.setBus('fire',0);AU.setBus('forest',0);AU.setBus('wind',.1);doorSlab.position.y=4.6;doorSky.visible=true;doorMoon.on=true;torch.on=false;KR.root.visible=false;eyeLight.on=false}
 if(ST.i===5){AU.setBus('cave',.5,2)}}
function storyUpdate(dt){ST.t+=dt;const i=ST.i,t=ST.t,o=OUT,s=T().story[i];if(!s)return;const n=Math.floor(t*38);$('sText').textContent=s[1].slice(0,n);
 if(i<=3)outUpdate(dt);if(Math.random()<dt*.6&&i<=3)AU.S.crickets();if(Math.random()<dt*.06&&i<=3)AU.S.owl();if(i<=1&&Math.random()<dt*3)AU.S.crackle();
 if(i===0){const a=.5+t*.06;camera.position.set(o.fireP.x+Math.sin(a)*6.5,1.9,o.fireP.z+Math.cos(a)*6.5);camera.lookAt(o.fireP.x,.8,o.fireP.z)}
 else if(i===1){camera.position.set(6.6,1.3,7.2-t*.08);camera.lookAt(4.4,.6,5.4)}
 else if(i===2){const z=6-t*.5;camera.position.set(3.8,.9+MD.mountainH(3.8,z),z+2.5);camera.lookAt(3,MD.mountainH(3,z-3),z-3)}
 else if(i===3){const k=Math.min(1,t/7.5),z=4+(o.mouthZ+6-4)*k,x=2.5*(1-k);camera.position.set(x,MD.mountainH(x,z)+1.7,z);camera.lookAt(0,o.mouth.y+1.6,o.mouth.z-4)}
 else if(i===4){camera.position.set(3,1.6,10.2);camera.rotation.set(0,Math.PI/2+Math.sin(t*.5)*.05,0);if(t>1.6&&doorSlab.position.y>0){doorSlab.position.y=Math.max(0,4.6-(t-1.6)*22);if(doorSlab.position.y===0){AU.S.slam();G.shake=1.2;doorSky.visible=false;doorMoon.on=false;flash(.25)}}
  if(G.shake>0){camera.rotation.x+=R(-.04,.04)*G.shake;camera.rotation.y+=R(-.04,.04)*G.shake}}
 else if(i===5){camera.position.set(1.5,1.6,10);camera.rotation.set(-.05,-Math.PI/2,0);if(t>2.2&&!torch.on){torch.on=true;torch.flick=.6;AU.S.click()}}
 if(o&&i<=3){const on=i>=2;o.torch.intensity=on?(Math.random()<.03?20:90):0;if(on){o.torch.position.copy(camera.position).add(new V3(.3,-.3,0).applyQuaternion(camera.quaternion));o.torch.target.position.copy(camera.position).add(camFwd(new V3()).multiplyScalar(8)).y-=1.2}}
 if(t>ST.dur[i])nextSlide()}
function endStory(){$('story').classList.add('hide');$('bSkip').classList.add('hide');rpass.scene=caveScene;startGame(defaultSave(),true)}
$('story').addEventListener('pointerdown',()=>{if(G.mode==='story'&&ST.t>1)nextSlide()});
$('bSkip').onclick=e=>{e.stopPropagation();if(G.mode==='story'){doorSlab.position.y=0;endStory()}};

/* ---------- start / home ---------- */
function startGame(save,fresh){G.save=JSON.parse(JSON.stringify(save));applySave(save);G.mode='play';G.anim=G.anim||[];rpass.scene=caveScene;caveScene.add(KR.root);
 $('home').classList.add('hide');$('dead').classList.add('hide');$('story').classList.add('hide');$('bSkip').classList.add('hide');$('hud').classList.remove('hide');$('touch').classList.remove('hide');
 AU.setBus('cave',.5);AU.setBus('fire',0);AU.setBus('forest',0);if(fresh){torch.flick=.4;store.set(SAVE_KEY,JSON.stringify(G.save))}lockPointer();resize()}
function goHome(){G.mode='home';unlock();for(const id of['pause','dead','win','noteOv','story','viewer'])$(id).classList.add('hide');$('bSkip').classList.add('hide');$('hud').classList.add('hide');$('touch').classList.add('hide');$('hideOv').classList.add('hide');
 rpass.scene=caveScene;rpass.camera=camera;caveScene.add(KR.root);kPerch();torch.on=false;FX.uniforms.uRed.value=0;FX.uniforms.uDist.value=0;AU.setBus('chase',0);AU.setBus('fire',0);AU.setBus('forest',0);AU.setBus('cave',.35);
 applyLang();$('home').classList.remove('hide');fade(false)}
function homeUpdate(dt){const th=throne.position,yaw=throne.rotation.y,t=G.time;const fx=Math.sin(yaw),fz=Math.cos(yaw);
 camera.position.set(th.x+fx*4.1+Math.sin(t*.13)*.4,th.y+1.55+Math.sin(t*.21)*.08,th.z+fz*4.1+Math.cos(t*.17)*.3);camera.lookAt(th.x+fx*.4,th.y+1.35,th.z+fz*.4);
 K.pos.copy(th);K.yaw=yaw;kSync();if(Math.random()<dt*.18)K.anim.shake=R(.3,.7);kAnim(dt,'sit',true,{});if(Math.random()<dt*.25)AU.S.drip(R(-1,1));if(Math.random()<dt*.05)AU.S.growl(.12,0)}

/* ---------- 3D model viewer (blockout → textured) ---------- */
const VW={list:['kalkutu','throne','battery','torch','food','water','medkit','glowstick','rope','key','phone','backpack','lever','cart','friend','mountain'],cur:0,obj:null,look:'tex',ry:.6,rx:.15,dist:3,cache:{},t:0,ready:false};
function viewerSetup(){if(VW.ready)return;VW.ready=true;viewScene.background=new THREE.Color(0x15171b);viewScene.add(new THREE.HemisphereLight(0xcfd8ea,0x2a2420,1.1));
 const key=new THREE.DirectionalLight(0xfff0dc,2.4);key.position.set(3,5,4);key.castShadow=true;key.shadow.mapSize.set(1024,1024);Object.assign(key.shadow.camera,{left:-3,right:3,top:3,bottom:-3});viewScene.add(key);
 const rim=new THREE.DirectionalLight(0x8fb0ff,1.6);rim.position.set(-4,3,-4);viewScene.add(rim);
 const fl=new THREE.Mesh(new THREE.CircleGeometry(6,48),new THREE.MeshStandardMaterial({color:0x24262b,roughness:.9}));fl.rotation.x=-Math.PI/2;fl.receiveShadow=true;viewScene.add(fl)}
function makeModel(n){if(n==='kalkutu'){const r=MD.buildKalkutu();r.root.userData.rig=r;return r.root}if(n==='throne')return MD.buildThrone();if(n==='lever')return MD.buildLever();if(n==='cart')return MD.buildCart();
 if(n==='friend')return MD.buildFriend(MD.TEX.jacketR);if(n==='mountain'){const m=MD.buildMountain();const g=new THREE.Group();g.add(m);m.scale.setScalar(.004);m.position.y=-.02;return g}
 const g=MD.buildItem(n);g.scale.setScalar(n==='rope'?4:n==='battery'?14:n==='key'?6:n==='glowstick'?7:5);return g}
function showModel(i){VW.cur=i;if(VW.obj)viewScene.remove(VW.obj);const n=VW.list[i];VW.obj=VW.cache[n]||(VW.cache[n]=makeModel(n));viewScene.add(VW.obj);MD.setLook(VW.obj,VW.look);
 const b=new THREE.Box3().setFromObject(VW.obj),s=b.getSize(new V3());VW.obj.position.y-=b.min.y;VW.dist=Math.max(s.x,s.y,s.z)*1.9+.4;VW.h=s.y*.5;$('vName').textContent=T().models_list[n];
 [...$('vList').children].forEach((c,k)=>c.classList.toggle('on',k===i))}
function buildViewerList(){const el=$('vList');el.innerHTML='';VW.list.forEach((n,i)=>{const b=document.createElement('button');b.textContent=T().models_list[n];b.onclick=()=>{showModel(i);b.scrollIntoView({inline:'center',behavior:'smooth'})};el.appendChild(b)})}
function setLookMode(m){VW.look=m;$('vClay').classList.toggle('on',m==='clay');$('vTex').classList.toggle('on',m==='tex');if(VW.obj)MD.setLook(VW.obj,m)}
$('vClay').onclick=()=>setLookMode('clay');$('vTex').onclick=()=>setLookMode('tex');
function openViewer(){viewerSetup();G.mode='viewer';$('home').classList.add('hide');$('viewer').classList.remove('hide');rpass.scene=viewScene;rpass.camera=vcam;buildViewerList();showModel(VW.cur);setLookMode(VW.look)}
function viewerUpdate(dt){VW.t+=dt;if(!VW.drag)VW.ry+=dt*.25;const d=VW.dist;vcam.position.set(Math.sin(VW.ry)*Math.cos(VW.rx)*d,VW.h+Math.sin(VW.rx)*d,Math.cos(VW.ry)*Math.cos(VW.rx)*d);vcam.lookAt(0,VW.h,0);
 const rig=VW.obj&&VW.obj.userData.rig;if(rig){K.anim.t+=0;const A=VW.anim||(VW.anim={t:0,tw:{on:false,until:0,next:1}});A.t+=dt;const tw=A.tw;if(tw.on){if((tw.until-=dt)<=0)tw.on=false}else if((tw.next-=dt)<=0){tw.on=true;tw.until=R(.2,.6);tw.next=R(1.5,3);Object.assign(tw,{roll:R(-.6,.6),pitch:R(-.4,.2),wing:R(0,1)<.5?1:.2,jaw:R(0,.7)})}MD.poseKalkutu(rig,'idle',A.t,{tw})}}
$('bVBack').onclick=()=>{$('viewer').classList.add('hide');rpass.camera=camera;goHome()};

/* ---------- input ---------- */
const KEYS={KeyW:'f',ArrowUp:'f',KeyS:'b',ArrowDown:'b',KeyA:'l',ArrowLeft:'l',KeyD:'r',ArrowRight:'r'};
addEventListener('keydown',e=>{if(KEYS[e.code])inp[KEYS[e.code]]=1;if(e.code==='ShiftLeft'||e.code==='ShiftRight')inp.run=true;if(G.mode!=='play')return;
 if(e.code==='KeyE'||e.code==='Space'){doAction();e.preventDefault()}if(e.code==='KeyF')toggleTorch();if(e.code==='KeyC'||e.code==='ControlLeft')toggleCrouch();if(e.code==='KeyG')throwGlow();
 const u={Digit1:'battery',Digit2:'food',Digit3:'water',Digit4:'medkit'}[e.code];if(u)useItem(u)});
addEventListener('keyup',e=>{if(KEYS[e.code])inp[KEYS[e.code]]=0;if(e.code==='ShiftLeft'||e.code==='ShiftRight')inp.run=false});
function lockPointer(){if(TOUCH)return;try{const r=$('g').requestPointerLock();r&&r.catch&&r.catch(()=>{})}catch(e){}}
function unlock(){try{document.pointerLockElement&&document.exitPointerLock()}catch(e){}}
document.addEventListener('pointerlockchange',()=>{if(!document.pointerLockElement&&G.mode==='play'&&!TOUCH)pause()});
addEventListener('mousemove',e=>{if((G.mode==='play')&&document.pointerLockElement){P.yaw-=e.movementX*.0022;P.pitch=clamp(P.pitch-e.movementY*.0022,-1.45,1.45)}
 if(G.mode==='viewer'&&VW.drag){VW.ry-=e.movementX*.008;VW.rx=clamp(VW.rx+e.movementY*.006,-.2,1.2)}});
$('g').addEventListener('mousedown',()=>{if(G.mode==='play'&&!TOUCH&&!document.pointerLockElement)lockPointer();if(G.mode==='viewer')VW.drag=true});
addEventListener('mouseup',()=>VW.drag=false);
addEventListener('wheel',e=>{if(G.mode==='viewer')VW.dist=clamp(VW.dist*(1+e.deltaY*.001),.2,40)},{passive:true});
function toggleTorch(){torch.on=!torch.on;AU.S.click();$('bTorch').classList.toggle('on',torch.on)}
function toggleCrouch(){P.wantCrouch=!P.wantCrouch;$('bCrouch').classList.toggle('on',P.wantCrouch)}
function pause(){if(G.mode!=='play')return;G.mode='pause';$('pause').classList.remove('hide');unlock()}
$('bPause').onclick=e=>{e.stopPropagation();pause()};$('bResume').onclick=()=>{$('pause').classList.add('hide');G.mode='play';AU.init();lockPointer()};
$('bHome1').onclick=$('bHome2').onclick=goHome;$('bRetry').onclick=()=>{$('dead').classList.add('hide');startGame(G.save||defaultSave())};
$('bAgain').onclick=()=>{$('win').classList.add('hide');caveScene.add(KR.root);goHome()};
// touch: fixed joystick on the left (push to the edge to run), drag anywhere else to look
const joy={id:null},look={id:null,x:0,y:0},vtouch={};
function joyCenter(){const r=$('joy').getBoundingClientRect();return[r.left+r.width/2,r.top+r.height/2,r.width/2]}
function onTS(e){if(G.mode==='viewer'){for(const t of e.changedTouches)vtouch[t.identifier]=[t.clientX,t.clientY];return}if(G.mode!=='play')return;
 for(const t of e.changedTouches){if(t.target.closest&&t.target.closest('button'))continue;if(t.clientX<innerWidth*.42&&joy.id===null){joy.id=t.identifier;moveJoy(t)}else if(look.id===null){look.id=t.identifier;look.x=t.clientX;look.y=t.clientY}}e.preventDefault()}
function moveJoy(t){const[cx,cy,rad]=joyCenter();let dx=t.clientX-cx,dy=t.clientY-cy;const L=Math.hypot(dx,dy),max=rad*.78;if(L>max){dx*=max/L;dy*=max/L}inp.jx=dx/max;inp.jy=dy/max;
 inp.jrun=Math.hypot(inp.jx,inp.jy)>.93;$('joyKnob').style.transform=`translate(${dx}px,${dy}px)`;$('joy').classList.toggle('run',inp.jrun)}
function onTM(e){if(G.mode==='viewer'){const ids=Object.keys(vtouch);for(const t of e.changedTouches){const p=vtouch[t.identifier];if(!p)continue;if(ids.length===1){VW.ry-=(t.clientX-p[0])*.01;VW.rx=clamp(VW.rx+(t.clientY-p[1])*.008,-.2,1.2)}vtouch[t.identifier]=[t.clientX,t.clientY]}
  if(ids.length===2){const[a,b]=ids.map(i=>vtouch[i]);const d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(VW.pd)VW.dist=clamp(VW.dist*VW.pd/d,.2,40);VW.pd=d}return}
 for(const t of e.changedTouches){if(t.identifier===joy.id)moveJoy(t);if(t.identifier===look.id){P.yaw-=(t.clientX-look.x)*.006;P.pitch=clamp(P.pitch-(t.clientY-look.y)*.006,-1.4,1.4);look.x=t.clientX;look.y=t.clientY}}e.preventDefault()}
function onTE(e){for(const t of e.changedTouches){delete vtouch[t.identifier];if(t.identifier===joy.id){joy.id=null;inp.jx=inp.jy=0;inp.jrun=false;$('joyKnob').style.transform='';$('joy').classList.remove('run')}if(t.identifier===look.id)look.id=null}VW.pd=0}
addEventListener('touchstart',onTS,{passive:false});addEventListener('touchmove',onTM,{passive:false});addEventListener('touchend',onTE);addEventListener('touchcancel',onTE);
const tap=(id,fn)=>$(id).addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();fn()});
tap('bAct',doAction);tap('bTorch',toggleTorch);tap('bCrouch',toggleCrouch);tap('bGlow',throwGlow);
$('bNew').onclick=()=>{AU.init();store.set(SAVE_KEY,'');startStory()};
$('bCont').onclick=()=>{AU.init();const s=loadSaved();if(s)startGame(s)};
$('bModels').onclick=()=>{AU.init();openViewer()};
$('bLang').onclick=()=>{LANG=LANG==='hi'?'en':'hi';store.set('kalkutu.lang',LANG);applyLang()};
$('bQual').onclick=()=>{QUAL=QUAL==='high'?'low':'high';store.set('kalkutu.q',QUAL);applyLang();resize()};
addEventListener('blur',()=>pause());
function applyLang(){const t=T();document.body.classList.toggle('hi',LANG==='hi');document.documentElement.lang=LANG;
 $('lTitle').textContent=$('hTitle').textContent=t.title;$('hTag').textContent=t.tag;$('bNew').textContent=t.play;const sv=loadSaved();$('bCont').classList.toggle('hide',!sv);if(sv)$('bCont').textContent=fmt(t.cont,{n:sv.cp});
 $('bModels').textContent=t.models;$('bLang').textContent=t.lang;$('bQual').textContent=t.q+': '+(QUAL==='high'?t.qh:t.ql);$('bSkip').textContent=t.skip;$('bNoteClose').textContent=t.close;$('pT').textContent=t.pause;
 $('bResume').textContent=t.resume;$('bHome1').textContent=$('bHome2').textContent=t.home;$('bRetry').textContent=t.retry;$('bAgain').textContent=t.again;$('vClay').textContent=t.blockout;$('vTex').textContent=t.textured;
 $('rotT').textContent=t.rotate;$('joyRun').textContent=LANG==='hi'?'दौड़':'RUN';$('loadTxt').textContent=t.loading;if(G.mode==='play')updateObjective();updateInv();if(G.mode==='viewer'){buildViewerList();showModel(VW.cur)}}

/* ---------- main loop ---------- */
function playUpdate(dt){
 for(let i=G.anim.length-1;i>=0;i--){const a=G.anim[i];a.t+=dt;const k=Math.min(1,a.t/a.d);a.f(k);if(k>=1)G.anim.splice(i,1)}
 playerUpdate(dt);if(G.mode!=='play')return;glowUpdate(dt);
 for(let n=1;n<CP_TEST.length;n++)if(n>G.cp&&CP_TEST[n](P.pos))reachCP(n);
 const C2=NV('C2'),C3=NV('C3');if(G.cp>=2&&P.pos.distanceTo(C2)<8)scriptFlyby();if(G.cp>=3&&P.pos.distanceTo(C3)<11&&!G.flags.rope)scriptLake();
 if(G.cp===4&&!G.events.has('c4')){G.events.add('c4');setTimeout(()=>{AU.S.roar(.35,R(-1,1));AU.S.rumble(.3)},2500)}
 if(P.state==='climb'&&P.climb.ladder&&P.pos.y>11&&K.state!=='ladder'&&K.state!=='kill')scriptLadder();
 if(!G.events.has('crawl')&&P.pos.distanceTo(NV('K1'))<2.5){G.events.add('crawl');AU.S.rocks(.4,.3);AU.S.rumble(.4);G.shake=.4;setTimeout(()=>AU.S.growl(.12,-1),2500)}
 kUpdate(dt);ladderChase(dt);if(G.mode!=='play')return;
 // survival meters
 P.food=Math.max(0,P.food-.085*dt);P.water=Math.max(0,P.water-.12*dt);if(torch.on)P.bat=Math.max(0,P.bat-.11*dt);
 if(P.food<=0||P.water<=0){P.hp-=.55*dt;if(Math.random()<dt*.15)AU.S.whisper(R(-1,1));if(P.hp<=0)return die('starve')}
 const W=P.warn;if(P.bat<15&&!W.bat){W.bat=1;toast(T().batLow)}if(P.bat>20)W.bat=0;if(P.food<12&&!W.food){W.food=1;toast(T().hungry)}if(P.food>20)W.food=0;if(P.water<12&&!W.water){W.water=1;toast(T().thirsty)}if(P.water>20)W.water=0;
 G.noises=G.noises.filter(n=>G.time-n.t<.5);if(G.shake>0)G.shake=Math.max(0,G.shake-dt);
 // ambience
 if(Math.random()<dt*.7)AU.S.drip(R(-1,1));if(Math.random()<dt*.02)AU.S.rumble(.2);
 let sh=99;for(const s of SHAFTS)sh=Math.min(sh,Math.hypot(camera.position.x-s.x,camera.position.z-s.z));AU.setBus('wind',clamp(.3-sh*.02,0,.3));AU.setBus('water',P.pos.distanceTo(C3)<18?.12:0);
 const kd=K.vis?K.pos.distanceTo(P.pos):99;AU.setBus('chase',K.state==='chase'||K.state==='ladder'?.35:0,1);
 if(kd<18&&(G.beat=(G.beat||0)-dt)<=0){AU.S.beat(.12+(1-kd/18)*.4);G.beat=1.1-(1-kd/18)*.6}
 FX.uniforms.uDist.value=kd<7?(7-kd)*.012:0;
 // water ripples
 G.water.material.normalMap.offset.set(G.time*.01,G.time*.007);
 // ui
 const a=findAction(),t=T().act;$('bActL').textContent=a?t[a.k]:'';$('bAct').classList.toggle('idle',!a);$('prompt').innerHTML=a?'<kbd>E</kbd>'+t[a.k]:'';
 $('mHp').firstChild.style.width=P.hp+'%';$('mFood').firstChild.style.width=P.food+'%';$('mWater').firstChild.style.width=P.water+'%';$('mBat').firstChild.style.width=P.bat+'%';
 $('stam').firstChild.style.width=P.stam*100+'%';$('stam').style.opacity=P.stam<.98?1:0;
 for(const it of ITEMS)if(it.mesh.visible)it.gl.material.opacity=.3+.25*Math.sin(G.time*3+it.p.x);
 // auto pick up things you walk over
 for(const it of ITEMS)if(!G.taken.has(it.id)&&it.kind!=='note'&&it.kind!=='key'&&Math.hypot(it.p.x-P.pos.x,it.p.z-P.pos.z)<.7&&Math.abs(it.p.y-P.pos.y)<1.5)takeItem(it)}
let last=performance.now();
function frame(now){requestAnimationFrame(frame);const dt=Math.min(.05,(now-last)/1000);last=now;if(G.mode==='loading')return;G.time+=dt;
 if(G.mode==='home')homeUpdate(dt);else if(G.mode==='story')storyUpdate(dt);else if(G.mode==='play')playUpdate(dt);else if(G.mode==='dead'&&G.deathKind==='k')scareUpdate();else if(G.mode==='viewer')viewerUpdate(dt);else if(G.mode==='win')outUpdate(dt);
 if(rpass.scene===caveScene){torchUpdate(dt);updatePools();for(const s of SHAFTS){const p=s.dust.geometry.attributes.position;for(let i=0;i<p.count;i+=3){let y=p.getY(i)-dt*.08;if(y<s.y0)y=s.y0+s.h;p.setY(i,y)}p.needsUpdate=true}}
 if(G.shake>0&&G.mode!=='play')G.shake=Math.max(0,G.shake-dt);
 FX.uniforms.uTime.value=G.time;composer.render()}

/* ---------- boot ---------- */
async function boot(){applyLang();resize();const bar=$('loadBar').firstChild,pr=p=>bar.style.width=Math.round(p*100)+'%';
 await new Promise(r=>setTimeout(r,30));MD.initTextures(QUAL==='high'?1024:512);pr(.15);
 await buildWorld(pr);pr(.97);await new Promise(r=>setTimeout(r,20));
 camera.position.set(-10,12.5,99);renderer.compile(caveScene,camera);
 $('load').classList.add('hide');goHome();pr(1)}
G.anim=[];requestAnimationFrame(frame);
boot().catch(e=>{$('err').textContent='Error: '+e.message+'\n'+(e.stack||'').split('\n').slice(0,3).join('\n')});
window.__G={G,P,K,CV,MD,startGame,defaultSave,reachCP,die,applySave,NV,ITEMS,openViewer,showModel,setLookMode,startStory,nextSlide,ST};
