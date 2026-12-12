// Procedural sound: everything is synthesised, no audio files.
let AC=null,out,nb,bus={};
const R=(a,b)=>a+Math.random()*(b-a);
export const ready=()=>!!AC;
export function init(){if(AC){AC.resume&&AC.resume();return}try{AC=new(window.AudioContext||window.webkitAudioContext)()}catch(e){return}
 const comp=AC.createDynamicsCompressor();comp.threshold.value=-16;out=AC.createGain();out.gain.value=.9;out.connect(comp);comp.connect(AC.destination);
 nb=AC.createBuffer(1,AC.sampleRate*3,AC.sampleRate);const d=nb.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
 // cave drone
 bus.cave=gain(0);const lp=filt('lowpass',140,6);lp.connect(bus.cave);for(const f of[36.7,37.1,55,73.4]){const o=AC.createOscillator();o.type='sawtooth';o.frequency.value=f;o.connect(lp);o.start()}
 const lfo=AC.createOscillator();lfo.frequency.value=.04;const lg=gain(60,false);lfo.connect(lg);lg.connect(lp.frequency);lfo.start();
 loopNoise('lowpass',90,1,bus.cave,.6);
 bus.wind=gain(0);loopNoise('bandpass',520,.8,bus.wind,1);const wl=AC.createOscillator();wl.frequency.value=.13;const wg=gain(300,false);wl.connect(wg);wg.connect(bus.windF.frequency);wl.start();
 bus.fire=gain(0);loopNoise('lowpass',1800,.4,bus.fire,.5);
 bus.forest=gain(0);bus.chase=gain(0);bus.water=gain(0);loopNoise('highpass',2500,.3,bus.water,.4);
 for(const f of[73.4,77.8,110,116.5]){const o=AC.createOscillator();o.type='sawtooth';o.frequency.value=f;const g=gain(.05,false);const tr=AC.createOscillator();tr.frequency.value=7.5;const tg=gain(.04,false);tr.connect(tg);tg.connect(g.gain);o.connect(g);g.connect(bus.chase);o.start();tr.start()}
}
function gain(v,toOut=true){const g=AC.createGain();g.gain.value=v;if(toOut)g.connect(out);return g}
function filt(t,f,q){const b=AC.createBiquadFilter();b.type=t;b.frequency.value=f;b.Q.value=q;return b}
function loopNoise(t,f,q,dest,v){const s=AC.createBufferSource();s.buffer=nb;s.loop=true;const fl=filt(t,f,q);const g=gain(v,false);s.connect(fl);fl.connect(g);g.connect(dest);s.start(0,Math.random()*2);if(dest===bus.wind)bus.windF=fl;return fl}
export function setBus(name,v,time=.5){if(!AC||!bus[name])return;bus[name].gain.setTargetAtTime(v,AC.currentTime,time)}
const pan=p=>{if(!AC.createStereoPanner)return null;const s=AC.createStereoPanner();s.pan.value=Math.max(-1,Math.min(1,p||0));return s};
function wire(l){l=l.filter(Boolean);for(let i=0;i<l.length-1;i++)l[i].connect(l[i+1])}
function env(g,t,a,v,d){g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(Math.max(v,.0002),t+a);g.gain.exponentialRampToValueAtTime(.0001,t+a+d)}
export function noise(dur,type,f,q,vol,p=0,dl=0,a=.004){if(!AC)return;const t=AC.currentTime+dl,s=AC.createBufferSource(),g=AC.createGain();s.buffer=nb;env(g,t,a,vol,dur);wire([s,filt(type,f,q),g,pan(p),out]);s.start(t,Math.random()*2);s.stop(t+dur+a+.1)}
export function tone(type,f0,f1,dur,vol,p=0,dl=0,a=.005){if(!AC)return;const t=AC.currentTime+dl,o=AC.createOscillator(),g=AC.createGain();o.type=type;o.frequency.setValueAtTime(f0,t);o.frequency.exponentialRampToValueAtTime(Math.max(1,f1),t+dur);env(g,t,a,vol,dur);wire([o,g,pan(p),out]);o.start(t);o.stop(t+dur+a+.1)}
export const S={
 step:(v,wet)=>{noise(.08,'lowpass',wet?1400:500+Math.random()*300,1,.11*v);noise(.05,'bandpass',2400,2,.03*v);if(wet)noise(.18,'bandpass',900,1.5,.08*v,0,.02)},
 pick:()=>{tone('sine',700,1050,.18,.12);noise(.06,'highpass',3000,1,.05)},
 click:()=>{noise(.02,'highpass',2500,1,.15);tone('square',1800,1700,.02,.03)},
 thud:(v,p=0,dl=0)=>{tone('sine',80,32,.3,v,p,dl);noise(.15,'lowpass',200,1,v*.5,p,dl)},
 beat:v=>{S.thud(v);S.thud(v*.7,0,.19)},
 drip:p=>{const f=R(900,2200);tone('sine',f,f*1.6,.06,.05,p);tone('sine',f*.7,f*1.2,.15,.02,p,.05)},
 hoof:(v,p)=>{noise(.05,'bandpass',1600,3,v*.5,p);tone('sine',120,60,.12,v,p)},
 flap:(v,p)=>{noise(.32,'lowpass',380,1,v,p,0,.08);noise(.2,'bandpass',900,1,v*.3,p,.04,.05)},
 growl:(v,p)=>{if(!AC)return;const t=AC.currentTime,o=AC.createOscillator(),m=AC.createOscillator(),mg=AC.createGain(),g=AC.createGain();o.type='sawtooth';o.frequency.value=R(55,75);m.frequency.value=R(18,28);mg.gain.value=25;m.connect(mg);mg.connect(o.frequency);env(g,t,.15,v,1.3);wire([o,filt('lowpass',600,4),g,pan(p),out]);o.start();m.start();o.stop(t+1.6);m.stop(t+1.6);noise(1.2,'bandpass',300,2,v*.5,p,0,.2)},
 crack:(v,p)=>{for(let k=0;k<3;k++)noise(.03,'highpass',1800,1,v,p,k*R(.03,.07))},
 screech:p=>{tone('sawtooth',900,1600,.5,.08,p,0,.03);tone('sawtooth',1240,1800,.45,.05,p,.04,.03);noise(.5,'bandpass',3000,2,.08,p)},
 roar:(v=.5,p=0)=>{if(!AC)return;const t=AC.currentTime;for(let k=0;k<4;k++){const o=AC.createOscillator(),g=AC.createGain();o.type='sawtooth';const b=R(80,160);o.frequency.setValueAtTime(b,t);o.frequency.linearRampToValueAtTime(b*1.6,t+.3);o.frequency.linearRampToValueAtTime(b*.8,t+1.6);env(g,t,.08,v*.25,1.6);wire([o,filt('lowpass',900,2),g,pan(p),out]);o.start();o.stop(t+1.9)}noise(1.5,'bandpass',700,1,v*.6,p,0,.1)},
 scream:()=>{if(!AC)return;const t=AC.currentTime,ws=AC.createWaveShaper(),cu=new Float32Array(1024);for(let i=0;i<1024;i++)cu[i]=Math.tanh((i/512-1)*7);ws.curve=cu;const g=AC.createGain();env(g,t,.015,.6,1.9);wire([ws,g,out]);
  for(let k=0;k<6;k++){const o=AC.createOscillator(),v=AC.createOscillator(),vg=AC.createGain();o.type='sawtooth';const b=R(180,520);o.frequency.setValueAtTime(b,t);o.frequency.exponentialRampToValueAtTime(b*2.3,t+.2);o.frequency.exponentialRampToValueAtTime(b*.6,t+1.9);v.frequency.value=R(22,40);vg.gain.value=b*.09;v.connect(vg);vg.connect(o.frequency);o.connect(ws);o.start(t);v.start(t);o.stop(t+2.1);v.stop(t+2.1)}
  noise(1.7,'bandpass',2400,.8,.5);tone('sine',90,24,1.6,1)},
 stinger:()=>{for(const f of[740,784,831,880,1245])tone('sawtooth',f,f*1.02,1.4,.06,0,0,.01);noise(.9,'highpass',3500,1,.2);tone('sine',62,26,1.3,.8)},
 slam:()=>{tone('sine',55,20,2.2,1);noise(2.4,'lowpass',260,1,.9,0,0,.01);noise(1.6,'bandpass',900,1,.3,0,.05);for(let k=0;k<12;k++)noise(.08,'bandpass',R(1500,4000),3,.05,R(-1,1),.2+k*R(.05,.12))},
 rumble:(v=.4)=>{noise(3,'lowpass',120,1,v,R(-.5,.5),0,.6)},
 rocks:(v,p)=>{for(let k=0;k<8;k++){noise(.1,'bandpass',R(400,1600),2,v*R(.3,1),p,k*R(.05,.14))}},
 whisper:p=>{for(let k=0;k<6;k++)noise(R(.2,.5),'bandpass',R(2400,5000),9,.06,p,k*.2)},
 chain:()=>{for(let k=0;k<18;k++){noise(.05,'bandpass',R(2500,5500),6,.08,0,k*.09);tone('triangle',R(1800,3200),R(1500,2800),.08,.02,0,k*.09)}},
 creak:(v=.1,p=0)=>{if(!AC)return;const t=AC.currentTime,o=AC.createOscillator(),g=AC.createGain(),m=AC.createOscillator(),mg=AC.createGain();o.type='sawtooth';o.frequency.value=110;m.frequency.value=23;mg.gain.value=35;m.connect(mg);mg.connect(o.frequency);o.frequency.linearRampToValueAtTime(70,t+1.3);env(g,t,.1,v,1.3);wire([o,filt('bandpass',700,3),g,pan(p),out]);o.start();m.start();o.stop(t+1.6);m.stop(t+1.6)},
 splash:v=>{noise(.4,'bandpass',1200,1,v);noise(.25,'highpass',3000,1,v*.4,0,.05)},
 eat:()=>{for(let k=0;k<4;k++)noise(.07,'bandpass',R(800,2000),2,.1,0,k*.16)},
 drink:()=>{for(let k=0;k<5;k++)tone('sine',R(300,500),R(200,300),.09,.08,0,k*.18)},
 crickets:()=>{for(let k=0;k<6;k++)tone('sine',4400,4300,.03,.02,R(-1,1),k*.06)},
 owl:()=>{tone('sine',380,340,.4,.05,R(-1,1));tone('sine',380,320,.6,.05,0,.6)},
 crackle:()=>{for(let k=0;k<4;k++)noise(.02,'highpass',R(1500,4000),1,R(.03,.1),R(-.3,.3),Math.random()*.3)},
 ladder:()=>{tone('triangle',R(700,900),R(600,700),.08,.05);noise(.04,'bandpass',2000,3,.05)},
 hurt:()=>{noise(.3,'lowpass',500,1,.4);tone('sine',140,60,.3,.4)},
 bird:()=>{const p=R(-1,1),f=R(2200,3800);for(let k=0;k<R(2,5);k++)tone('sine',f*R(.9,1.15),f*R(.7,1.3),R(.05,.12),.035,p,k*R(.09,.16))},
 wood:(v=.25)=>{tone('triangle',R(180,240),R(90,120),.12,v);noise(.08,'bandpass',R(600,1100),3,v*.6);noise(.05,'highpass',2500,1,v*.3,0,.04)},
 whoosh:()=>{noise(1.1,'bandpass',500,.7,.35,0,0,.25);noise(.9,'lowpass',260,1,.4,0,.05,.2);for(let k=0;k<8;k++)noise(.03,'highpass',R(2000,4500),1,.08,R(-.4,.4),.3+k*R(.05,.12))},
 sizzle:(d=3)=>{noise(d,'highpass',3200,.6,.12,0,0,.3);for(let k=0;k<d*10;k++)noise(.02,'highpass',R(2500,6000),1,R(.02,.07),R(-.3,.3),Math.random()*d)},
 squeak:()=>{tone('sine',2400,3400,.08,.06);tone('sine',2600,1900,.1,.05,0,.1)},
 rustle:(v=.15)=>{for(let k=0;k<5;k++)noise(R(.05,.12),'bandpass',R(2500,5000),2,v*R(.4,1),R(-.5,.5),k*R(.04,.09))},
 swipe:(p=0)=>{noise(.22,'bandpass',1400,1.2,.32,p,0,.02);noise(.16,'highpass',3500,1,.12,p,.03,.01);tone('sawtooth',220,90,.18,.05,p)},
 done:()=>{tone('sine',660,660,.16,.08);tone('sine',880,880,.22,.08,0,.13);tone('sine',1320,1320,.3,.05,0,.26)},
};
