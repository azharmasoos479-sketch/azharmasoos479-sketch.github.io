import * as THREE from 'three';
import { GLTFLoader } from './lib/GLTFLoader.js';
import * as BufferGeometryUtils from './lib/BufferGeometryUtils.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
let lang = 'ur';
const T = {
  ur:{loading:'شہر بن رہا ہے… بازار، مسجد، ٹانڈہ ڈیم اور سرنگ',start:'کھیل شروع کریں ▶',sit:'🛺 بیٹھیں',exit:'اتریں',
      speed:'کلومیٹر/گھنٹہ',pause:'وقفہ',resume:'کھیل جاری رکھیں',restart:'شروع سے آغاز',
      places:{bazaar:'کوہاٹ بازار',mosque:'جامع مسجد کوہاٹ',dam:'ٹانڈہ ڈیم',tunnel:'کوہاٹ سرنگ',togh:'توغ بالا',
              chowk:'کوہاٹ چوک',residential:'رہائشی علاقہ',fields:'کھیت',pump:'پیٹرول پمپ',city:'کوہاٹ شہر'}},
  en:{loading:'Building the city… bazaar, mosque, Tanda Dam and tunnel',start:'Start Playing ▶',sit:'🛺 Get In',exit:'Get Out',
      speed:'km/h',pause:'Paused',resume:'Resume',restart:'Restart',
      places:{bazaar:'Kohat Bazaar',mosque:'Jamia Masjid Kohat',dam:'Tanda Dam',tunnel:'Kohat Tunnel',togh:'Togh Bala',
              chowk:'Kohat Chowk',residential:'Residential Area',fields:'Fields',pump:'Petrol Pump',city:'Kohat City'}}
};

// ---------- renderer / scene ----------
const renderer = new THREE.WebGLRenderer({antialias:true, powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio, innerWidth<760?1.8:2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.outputColorSpace = THREE.SRGBColorSpace;
$('game').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xcfe4f2, 260, 980);
const camera = new THREE.PerspectiveCamera(58, innerWidth/innerHeight, 0.1, 2400);

// sky dome gradient
const sky = new THREE.Mesh(new THREE.SphereGeometry(1150, 24, 14), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite:false, fog:false,
  uniforms:{top:{value:new THREE.Color(0x2e7cd6)},mid:{value:new THREE.Color(0x9fd0f2)},bot:{value:new THREE.Color(0xf6e3c0)}},
  vertexShader:'varying vec3 vP; void main(){vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
  fragmentShader:`varying vec3 vP; uniform vec3 top; uniform vec3 mid; uniform vec3 bot;
    void main(){float h=normalize(vP).y; vec3 c=h>0.18?mix(mid,top,smoothstep(0.18,0.75,h)):mix(bot,mid,smoothstep(-0.05,0.18,h));
    gl_FragColor=vec4(c,1.0);}`
}));
scene.add(sky);

// sun + ambient
const sun = new THREE.DirectionalLight(0xffe3b3, 3.2);
sun.position.set(180, 260, 90);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left=-190; sun.shadow.camera.right=190; sun.shadow.camera.top=190; sun.shadow.camera.bottom=-190;
sun.shadow.camera.near=40; sun.shadow.camera.far=700; sun.shadow.bias=-0.0006;
scene.add(sun); scene.add(sun.target);
scene.add(new THREE.HemisphereLight(0xbfe0ff, 0x8a9a5b, 0.85));
{ // gradient environment for realistic PBR reflections
  const c=document.createElement('canvas'); c.width=64; c.height=256;
  const gr=c.getContext('2d').createLinearGradient(0,0,0,256);
  gr.addColorStop(0,'#3a86d8'); gr.addColorStop(0.55,'#bcd9ef'); gr.addColorStop(0.72,'#e8d9b0'); gr.addColorStop(1,'#6d7a4a');
  const g2=c.getContext('2d'); g2.fillStyle=gr; g2.fillRect(0,0,64,256);
  const envTex=new THREE.CanvasTexture(c);
  envTex.mapping=THREE.EquirectangularReflectionMapping; envTex.colorSpace=THREE.SRGBColorSpace;
  const pm=new THREE.PMREMGenerator(renderer);
  scene.environment=pm.fromEquirectangular(envTex).texture;
}
const fill = new THREE.DirectionalLight(0xd8ecff, 0.6); fill.position.set(-150,120,-160); scene.add(fill);

// clouds (soft sprites)
function cloudTexture(){
  const c=document.createElement('canvas'); c.width=c.height=256; const g=c.getContext('2d');
  for(let i=0;i<26;i++){const x=40+Math.random()*176,y=95+Math.random()*60,r=22+Math.random()*42;
    const gr=g.createRadialGradient(x,y,0,x,y,r); gr.addColorStop(0,'rgba(255,255,255,0.85)'); gr.addColorStop(1,'rgba(255,255,255,0)');
    g.fillStyle=gr; g.beginPath(); g.arc(x,y,r,0,7); g.fill();}
  const t=new THREE.CanvasTexture(c); return t;
}
const clouds=[];
{ const ct=cloudTexture();
  for(let i=0;i<26;i++){ const m=new THREE.SpriteMaterial({map:ct,transparent:true,opacity:0.75,depthWrite:false,fog:false});
    const s=new THREE.Sprite(m); const a=Math.random()*Math.PI*2, r=420+Math.random()*480;
    s.position.set(Math.cos(a)*r, 150+Math.random()*110, Math.sin(a)*r);
    const w=170+Math.random()*200; s.scale.set(w,w*0.36,1); scene.add(s); clouds.push(s);} }

// ---------- canvas texture helpers ----------
function makeSignTexture(text, bg='#0a5c36', fg='#ffffff', sub=''){
  const c=document.createElement('canvas'); c.width=1024; c.height=256; const g=c.getContext('2d');
  g.fillStyle=bg; g.fillRect(0,0,1024,256);
  g.strokeStyle='rgba(255,215,94,0.95)'; g.lineWidth=10; g.strokeRect(14,14,996,228);
  g.fillStyle=fg; g.textAlign='center'; g.textBaseline='middle';
  g.font='700 88px "Noto Nastaliq Urdu", serif';
  g.fillText(text, 512, sub?96:138);
  if(sub){ g.font='700 52px "Noto Nastaliq Urdu", serif'; g.fillStyle='#ffd75e'; g.fillText(sub,512,196); }
  const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; t.anisotropy=4; return t;
}
function flagTexture(){
  const c=document.createElement('canvas'); c.width=600; c.height=400; const g=c.getContext('2d');
  g.fillStyle='#01411c'; g.fillRect(0,0,600,400);
  g.fillStyle='#ffffff'; g.fillRect(0,0,150,400);
  g.beginPath(); g.arc(390,200,105,0,7); g.fill();
  g.fillStyle='#01411c'; g.beginPath(); g.arc(425,178,92,0,7); g.fill();
  g.fillStyle='#ffffff'; g.save(); g.translate(478,128); g.rotate(-0.42); g.beginPath();
  for(let i=0;i<10;i++){const r=i%2?17:42,a=i*Math.PI/5-Math.PI/2; g[i?'lineTo':'moveTo'](Math.cos(a)*r,Math.sin(a)*r);}
  g.closePath(); g.fill(); g.restore();
  const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; return t;
}
const flagTex = flagTexture();
const flags=[];
function addFlag(x,y,z,scale=1,rotY=0){
  const geo=new THREE.PlaneGeometry(3.2*scale,2.13*scale,16,8);
  const m=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({map:flagTex,side:THREE.DoubleSide,roughness:0.85}));
  m.position.set(x,y,z); m.rotation.y=rotY; m.castShadow=true;
  m.userData.base=geo.attributes.position.array.slice(); m.userData.phase=Math.random()*6;
  scene.add(m); flags.push(m); return m;
}

// ---------- asset loading ----------
const loader = new GLTFLoader();
const MODELS = {};
async function loadAssets(onProgress){
  const names = Object.keys(window.KOHAT_ASSETS);
  let done=0;
  for(const name of names){
    const b64 = window.KOHAT_ASSETS[name];
    const bin = atob(b64); const buf = new ArrayBuffer(bin.length); const u8=new Uint8Array(buf);
    for(let i=0;i<bin.length;i++) u8[i]=bin.charCodeAt(i);
    const gltf = await loader.parseAsync(buf,'');
    gltf.scene.traverse(o=>{ if(o.isMesh){o.castShadow=true; o.receiveShadow=true;} });
    MODELS[name]=gltf.scene;
    done++; onProgress(done/names.length);
  }
}
const KEEP={
  character:n=>['ArmL','ArmR','HandL','HandR','LegL','LegR','ShoeL','ShoeR'].includes(n),
  rickshaw:n=>/^Wheel(F|RL|RR)$/.test(n), car:n=>/^Wheel(F|R)(L|R)$/.test(n),
  pickup:n=>/^Wheel(F|R)(L|R)$/.test(n), truck:n=>/^Wheel/.test(n)&&!n.includes('Hub')&&!n.includes('Cap'),
  bus:n=>/^Wheel(F|R)(L|R)$/.test(n),
  helicopter:n=>['RotorBlade','RotorTip','RotorHub','TailRotor','TailRotor2'].includes(n)
};
const RECOLORABLE=new Set(['shopbody','canopy','housebody','plazabody','kameez','shalwar','waistcoat','white',
  'rickbody','carbody','pickbody','truckcab']);
const vcMaterial=new THREE.MeshStandardMaterial({vertexColors:true,roughness:0.84,metalness:0.04});
function mergeStatic(model, keepFn){
  model.updateMatrixWorld(true);
  const groups=new Map(), vcGeos=[], remove=[];
  model.traverse(o=>{
    if(!o.isMesh) return;
    if(o.name.startsWith('SignBoard') || (keepFn&&keepFn(o.name))) return;
    let geo=o.geometry.clone();
    if(geo.index) geo=geo.toNonIndexed();
    geo.applyMatrix4(o.matrixWorld);
    for(const k of Object.keys(geo.attributes))
      if(!['position','normal','uv'].includes(k)) geo.deleteAttribute(k);
    const mat=o.material;
    if(mat.transparent || mat.map || RECOLORABLE.has(mat.name)){
      const key=mat.uuid;
      if(!groups.has(key)) groups.set(key,{mat,geos:[],name:mat.name});
      groups.get(key).geos.push(geo);
    } else {
      const n=geo.attributes.position.count, col=new Float32Array(n*3), c=mat.color;
      for(let i=0;i<n;i++){ col[i*3]=c.r; col[i*3+1]=c.g; col[i*3+2]=c.b; }
      geo.setAttribute('color',new THREE.BufferAttribute(col,3));
      vcGeos.push(geo);
    }
    remove.push(o);
  });
  for(const o of remove) o.parent.remove(o);
  for(const {mat,geos,name} of groups.values()){
    const merged=geos.length===1?geos[0]:BufferGeometryUtils.mergeGeometries(geos,false);
    if(!merged) continue;
    const mesh=new THREE.Mesh(merged,mat);
    mesh.castShadow=true; mesh.receiveShadow=true; mesh.userData.matName=name;
    model.add(mesh);
  }
  if(vcGeos.length){
    const merged=vcGeos.length===1?vcGeos[0]:BufferGeometryUtils.mergeGeometries(vcGeos,false);
    if(merged){ const mesh=new THREE.Mesh(merged,vcMaterial);
      mesh.castShadow=true; mesh.receiveShadow=true; model.add(mesh); }
  }
  return model;
}
function cloneModel(name){
  const inner = MODELS[name].clone(true);
  inner.traverse(o=>{ if(o.isMesh){ o.castShadow=true; o.receiveShadow=true; } });
  mergeStatic(inner, KEEP[name]);
  inner.rotation.y=Math.PI;            // Blender front (+Y) arrives as -Z; flip to +Z
  const wrap=new THREE.Group(); wrap.add(inner);
  return wrap;
}
function recolor(model, matName, hex){
  model.traverse(o=>{ if(o.isMesh && o.material && (o.material.name===matName || o.userData.matName===matName)){
    o.material=o.material.clone(); o.material.color.set(hex); } });
}
function setSign(model, text, bg, fg, sub, boardName='SignBoard'){
  model.traverse(o=>{ if(o.isMesh && o.name===boardName){
    // Blender cube UVs are an atlas; replace with a fresh box for clean 0-1 UVs
    o.geometry.computeBoundingBox();
    const bb=o.geometry.boundingBox, size=new THREE.Vector3(), ctr=new THREE.Vector3();
    bb.getSize(size); bb.getCenter(ctr);
    const geo=new THREE.BoxGeometry(Math.max(size.x,0.02),Math.max(size.y,0.02),Math.max(size.z,0.02));
    geo.translate(ctr.x,ctr.y,ctr.z);
    o.geometry=geo;
    o.material=new THREE.MeshStandardMaterial({map:makeSignTexture(text,bg,fg,sub),roughness:0.6}); } });
}

// ---------- world building ----------
const colliders=[]; // {minX,maxX,minZ,maxZ}
function addCollider(cx,cz,hw,hd){ colliders.push({minX:cx-hw,maxX:cx+hw,minZ:cz-hd,maxZ:cz+hd}); }
const NO_SHADOW=new Set(['lamp','bench','crates','cart','signpost','flagpole']);
function place(name,x,z,rotY=0,scale=1,collider=null){
  const m=cloneModel(name); m.position.set(x,0,z); m.rotation.y=rotY; m.scale.setScalar(scale);
  if(NO_SHADOW.has(name)) m.traverse(o=>{if(o.isMesh)o.castShadow=false;});
  scene.add(m);
  if(collider){ const [hw,hd]=collider; const swap=Math.abs(Math.sin(rotY))>0.7;
    addCollider(x,z,(swap?hd:hw)*scale,(swap?hw:hd)*scale); }
  return m;
}
const rand=(a,b)=>a+Math.random()*(b-a);
const pick=a=>a[Math.floor(Math.random()*a.length)];

// ground with painted texture (grass / dirt patches)
function groundTexture(){
  const c=document.createElement('canvas'); c.width=c.height=1024; const g=c.getContext('2d');
  g.fillStyle='#5f8c44'; g.fillRect(0,0,1024,1024);
  for(let i=0;i<2600;i++){ g.fillStyle=pick(['#57823e','#6c9c4e','#618f45','#74a655','#6f9e50']);
    g.globalAlpha=0.22; const r=3+Math.random()*15;
    g.beginPath(); g.ellipse(Math.random()*1024,Math.random()*1024,r,r*0.6,Math.random()*3,0,7); g.fill(); }
  g.globalAlpha=1;
  const t=new THREE.CanvasTexture(c); t.wrapS=t.wrapT=THREE.RepeatWrapping; t.repeat.set(38,38);
  t.colorSpace=THREE.SRGBColorSpace; return t;
}
function dataTexture(name,rx,ry){
  const t=new THREE.TextureLoader().load(window.KOHAT_TEXTURES[name]);
  t.wrapS=t.wrapT=THREE.RepeatWrapping; t.repeat.set(rx,ry);
  t.colorSpace=THREE.SRGBColorSpace; t.anisotropy=8; return t;
}
const ground=new THREE.Mesh(new THREE.PlaneGeometry(1500,1500),
  new THREE.MeshStandardMaterial({map:dataTexture('grass',220,220),roughness:1}));
ground.rotation.x=-Math.PI/2; ground.receiveShadow=true; scene.add(ground);

// roads
const roadMat=new THREE.MeshStandardMaterial({map:dataTexture('asphalt',3,60),roughness:0.96});
const paveMat=new THREE.MeshStandardMaterial({map:dataTexture('pavement',2,60),roughness:1});
const dashMat=new THREE.MeshBasicMaterial({color:0xf5f2e4});
const dashGeo=new THREE.PlaneGeometry(0.32,3.2);
const dashes=[];
function road(x,z,len,rotY,width=13){
  const grp=new THREE.Group(); grp.position.set(x,0,z); grp.rotation.y=rotY;
  const pave=new THREE.Mesh(new THREE.PlaneGeometry(width+7,len),paveMat);
  pave.rotation.x=-Math.PI/2; pave.position.y=0.02; pave.receiveShadow=true; grp.add(pave);
  const r=new THREE.Mesh(new THREE.PlaneGeometry(width,len),roadMat);
  r.rotation.x=-Math.PI/2; r.position.y=0.045; r.receiveShadow=true; grp.add(r);
  for(const sx of [-1,1]){ const line=new THREE.Mesh(new THREE.PlaneGeometry(0.28,len),dashMat);
    line.rotation.x=-Math.PI/2; line.position.set(sx*(width/2-0.5),0.06,0); grp.add(line); }
  scene.add(grp);
  const dirx=Math.sin(rotY), dirz=Math.cos(rotY);
  for(let d=-len/2+4; d<len/2-2; d+=7) dashes.push([x+dirx*d, z+dirz*d, rotY]);
  return grp;
}
function buildRoads(){
  road(0,0,560,Math.PI/2,15);            // main bazaar road (E-W)
  road(0,0,560,0,14);                    // N-S road
  road(-130,0,430,Math.PI/2,11); road(130,0,430,Math.PI/2,11);
  road(0,-130,430,0,11); road(0,130,430,0,11);
  road(-195,-95,240,Math.PI/4,10);       // to dam (NW diagonal approx via segments below)
  // dam road segments
  road(-150,-150,190,Math.PI/2,10);
  road(-215,-105,110,0,10);
  // chowk roundabout
  const circ=new THREE.Mesh(new THREE.CircleGeometry(17,40),roadMat);
  circ.rotation.x=-Math.PI/2; circ.position.y=0.055; circ.receiveShadow=true; scene.add(circ);
  const island=new THREE.Mesh(new THREE.CylinderGeometry(7.5,7.5,0.5,32),
    new THREE.MeshStandardMaterial({color:0x5d9c46,roughness:1}));
  island.position.y=0.25; island.receiveShadow=true; scene.add(island);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(7.5,0.28,8,40),
    new THREE.MeshStandardMaterial({color:0xf2c230,roughness:0.8}));
  ring.rotation.x=Math.PI/2; ring.position.y=0.5; scene.add(ring);
  // dashes instanced
  const inst=new THREE.InstancedMesh(dashGeo,dashMat,dashes.length);
  const m4=new THREE.Matrix4(), q=new THREE.Quaternion(), e=new THREE.Euler(), v=new THREE.Vector3(), s=new THREE.Vector3(1,1,1);
  dashes.forEach((d,i)=>{ e.set(-Math.PI/2,0,-d[2]); q.setFromEuler(e); v.set(d[0],0.065,d[1]);
    m4.compose(v,q,s); inst.setMatrixAt(i,m4); });
  scene.add(inst);
}

// ---------- city ----------
const shopNames=[
 ['کوہاٹ جنرل سٹور','#0a5c36'],['مدینہ کلاتھ ہاؤس','#7a1f3d'],['اظہر موبائل شاپ','#14467c'],
 ['حاجی نان شاپ','#8a4b08'],['المدینہ ہوٹل','#5b2a86'],['خیبر چائے خانہ','#0d6e6e'],
 ['پاکستان سپورٹس','#14632e'],['نورانی کتاب گھر','#6e3b12'],['شاہین الیکٹرک سٹور','#283593'],
 ['گلاب مٹھائی شاپ','#ad1457'],['کوہاٹ میڈیکل سٹور','#00695c'],['رحمت اللہ جیولرز','#7a5c00'],
 ['فرنٹیئر شوز','#4e342e'],['المکہ ٹریڈرز','#1b5e20'],['چنار بیکری','#bf360c'],
 ['وطن ٹیلرز','#4527a0'],['اقبال سپر سٹور','#006064'],['حیدر آٹو پارٹس','#37474f'],
 ['زمزم کولڈ ڈرنکس','#0277bd'],['گلشن کباب ہاؤس','#827717']];
const shopBodyCols=[0xe8dcc0,0xdcc7a8,0xcfd8c8,0xe6cfae,0xd8c4b8,0xe3d3ae,0xe9ddc4,0xdccdb4];

function buildCity(){
  buildRoads();
  // --- bazaar shops both sides of main road ---
  let si=0;
  for(const side of [-1,1]){
    for(let x=-112;x<=112;x+=8.2){
      if(Math.abs(x)<20) continue;                       // chowk gap
      if(Math.abs(Math.abs(x)-65)<5) continue;           // cross streets
      if(side<0 && x>-62 && x<-30) continue;              // mosque front opening
      const z=side*13.6, rotY=side<0?0:Math.PI;
      const shop=place('shop',x+rand(-0.2,0.2),z,rotY,1,[3.6,3.2]);
      const [nm,bg]=shopNames[si++%shopNames.length];
      setSign(shop,nm,bg);
      recolor(shop,'shopbody',pick(shopBodyCols));
      recolor(shop,'canopy',pick([0x8a2b2b,0x14532d,0x1e3a6e,0x6b21a8]));
      if(Math.random()<0.45) place('crates',x+rand(-2.6,2.6),side*8.6,rand(0,3),rand(0.9,1.25));
    }
  }
  // second row shops on N-S road north
  for(const side of [-1,1]){
    for(let z=-112;z<=-26;z+=8.2){
      if(Math.abs(Math.abs(z)-65)<5) continue;
      const x=side*13.2, rotY=side<0?Math.PI/2:-Math.PI/2;
      const shop=place('shop',x,z,rotY,1,[3.6,3.2]);
      const [nm,bg]=shopNames[si++%shopNames.length];
      setSign(shop,nm,bg); recolor(shop,'shopbody',pick(shopBodyCols));
    }
  }
  // plaza buildings at corners
  const plazas=[[-30,34,Math.PI,'کوہاٹ پلازہ'],[32,34,Math.PI,'اظہر ٹیکنالوجیز'],[-34,-118,Math.PI/2,'خیبر پلازہ'],
                [120,-34,-Math.PI/2,'مدینہ پلازہ'],[-120,36,Math.PI/2,'شاہین پلازہ'],[36,118,0,'وطن پلازہ']];
  for(const [x,z,r,nm] of plazas){
    const p=place('plaza',x,z,r,1,[5.8,4.8]);
    setSign(p,nm,'#0a3d24','#ffffff','کوہاٹ');
    recolor(p,'plazabody',pick([0xd8cbb2,0xcabfa8,0xd4c8bc]));
  }
  // --- mosque NW of chowk facing bazaar ---
  const mosque=place('mosque',-46,-54,0,1.12,[14.5,11]);
  // mosque sign board on gate arch
  const msb=new THREE.Mesh(new THREE.PlaneGeometry(9,1.7),
    new THREE.MeshStandardMaterial({map:makeSignTexture('جامع مسجد کوہاٹ','#0a5c36','#ffffff','اللہ اکبر'),roughness:0.6}));
  msb.position.set(-46,4.9,-54+12.4); scene.add(msb);
  const plazaFloor=new THREE.Mesh(new THREE.PlaneGeometry(38,30),
    new THREE.MeshStandardMaterial({color:0xd8cfb8,roughness:0.95}));
  plazaFloor.rotation.x=-Math.PI/2; plazaFloor.position.set(-46,0.04,-32);
  plazaFloor.receiveShadow=true; scene.add(plazaFloor);
  const path=new THREE.Mesh(new THREE.PlaneGeometry(7,14),
    new THREE.MeshStandardMaterial({color:0xcabfa2,roughness:0.95}));
  path.rotation.x=-Math.PI/2; path.position.set(-46,0.05,-11); path.receiveShadow=true; scene.add(path);
  place('flagpole',-29,-38,0,0.85); addFlag(-27.55,8.1,-38,0.95,0.3);
  place('flagpole',-63,-38,0,0.85); addFlag(-61.55,8.1,-38,0.95,-0.2);
  // chowk big flag
  place('flagpole',0,0,0,1.9); addFlag(3.1,18.2,0,2.0,0.25);
  for(let i=0;i<10;i++){ const a=i/10*Math.PI*2;
    place('tree',Math.cos(a)*6.2,Math.sin(a)*6.2,rand(0,3),0.55); }
  // --- residential SE + S ---
  const houseCols=[0xe9dcc0,0xdcc7a8,0xd6e0d0,0xe6cfc0,0xd0dbe4,0xead9b8];
  for(let gx=0;gx<5;gx++) for(let gz=0;gz<4;gz++){
    const x=48+gx*24+rand(-2,2), z=52+gz*26+rand(-2,2);
    if(Math.abs(x-130)<16||Math.abs(z-130)<16) continue;
    const h=place('house',x,z,pick([0,Math.PI,Math.PI/2,-Math.PI/2]),rand(0.95,1.15),[5.2,4.6]);
    recolor(h,'housebody',pick(houseCols));
  }
  for(let gx=0;gx<4;gx++) for(let gz=0;gz<3;gz++){
    const x=-52-gx*26+rand(-2,2), z=56+gz*28+rand(-2,2);
    if(Math.abs(x+130)<16||Math.abs(z-130)<16) continue;
    const h=place('house',x,z,pick([0,Math.PI]),rand(0.95,1.15),[5.2,4.6]);
    recolor(h,'housebody',pick(houseCols));
  }
  // NE houses
  for(let i=0;i<8;i++){
    const x=52+(i%4)*26, z=-58-Math.floor(i/4)*30;
    if(Math.abs(x-130)<16) continue;
    const h=place('house',x,z,Math.PI,rand(0.95,1.1),[5.2,4.6]);
    recolor(h,'housebody',pick(houseCols));
  }
  // petrol pump NE
  const pump=place('petrolpump',96,-40,-Math.PI/2,1,[5,4]);
  setSign(pump,'کوہاٹ پیٹرول پمپ','#0a5c36','#ffffff','PSO');
  // welcome arch west entrance
  buildWelcomeArch(-168,0,Math.PI/2,'کوہاٹ میں خوش آمدید','WELCOME TO KOHAT');
  buildWelcomeArch(0,168,0,'توغ بالا','TOGH BALA • KOHAT');
  // signposts
  const signs=[[-20,-9.5,0.4,'ٹانڈہ ڈیم ←','کوہاٹ سرنگ →'],[27,10.5,Math.PI+0.3,'بازار','جامع مسجد'],
               [-9.5,120,1.2,'توغ بالا ↓','کوہاٹ شہر ↑'],[150,-9.5,-0.4,'کوہاٹ سرنگ →','پشاور']];
  for(const [x,z,r,a,b] of signs){
    const sp=place('signpost',x,z,r,1.15);
    setSign(sp,a,'#0a5c36','#ffffff','','SignBoard');
    setSign(sp,b,'#14467c','#ffffff','','SignBoard2');
  }
  // street lamps along main roads
  for(let x=-150;x<=150;x+=25){ if(Math.abs(x)<18) continue;
    place('lamp',x,-9.3,0,1); place('lamp',x+12,9.3,Math.PI,1); }
  for(let z=-150;z<=150;z+=25){ if(Math.abs(z)<18) continue;
    place('lamp',-9.3,z,Math.PI/2,1); place('lamp',9.3,z+12,-Math.PI/2,1); }
  // trees scattered + palm rows
  for(let i=0;i<130;i++){
    const x=rand(-300,300), z=rand(-300,300);
    if(Math.abs(x)<16||Math.abs(z)<16) continue;
    if(Math.hypot(x+205,z+205)<105) continue;         // lake
    if(x>-125&&x<125&&Math.abs(z)<22) continue;
    if(x>-72&&x<-20&&z>-72&&z<-12) continue;   // mosque grounds
    place(Math.random()<0.22?'palm':'tree',x,z,rand(0,6.3),rand(0.8,1.45));
  }
  for(let x=-140;x<=140;x+=20){ if(Math.abs(x)<22) continue; if(x>-60&&x<-32) continue;
    place('palm',x,-10.8,rand(0,3),0.92); place('palm',x+10,10.8,rand(0,3),0.92); }
  // benches + carts in bazaar
  for(let i=0;i<7;i++){ const x=-95+i*30+rand(-4,4);
    place('bench',x,-9.8,0,1); place('bench',x+14,9.8,Math.PI,1); }
  for(let i=0;i<8;i++){ let x=-100+i*27+rand(-5,5); const side=i%2?1:-1; if(side<0&&x>-58&&x<-34)x=-28;
    place('cart',x,side*9.6,side<0?0:Math.PI,1,[1.3,0.8]); }
  buildBazaarDetail(); buildDam(); buildTunnelArea(); buildFields(); buildMountains();
}


// ---------- bazaar detail: electric poles, wires, bunting, posters ----------
function buildBazaarDetail(){
  const poleMat=new THREE.MeshStandardMaterial({color:0x4a4238,roughness:0.9});
  const wireMat=new THREE.LineBasicMaterial({color:0x1a1a1c,transparent:true,opacity:0.85});
  const poleTops=[];
  for(let x=-120;x<=120;x+=24){
    if(Math.abs(x)<16) continue;
    for(const side of [-1,1]){
      const px=x+(side>0?12:0), pz=side*10.6;
      const pole=new THREE.Mesh(new THREE.CylinderGeometry(0.14,0.18,9.5,10),poleMat);
      pole.position.set(px,4.75,pz); pole.castShadow=true; scene.add(pole);
      const cross=new THREE.Mesh(new THREE.BoxGeometry(2.4,0.14,0.14),poleMat);
      cross.position.set(px,8.9,pz); cross.castShadow=true; scene.add(cross);
      for(const dx of [-1,0,1]){
        const ins=new THREE.Mesh(new THREE.CylinderGeometry(0.09,0.11,0.28,8),
          new THREE.MeshStandardMaterial({color:0xe8e4da,roughness:0.4}));
        ins.position.set(px+dx,9.1,pz); scene.add(ins);
      }
      poleTops.push({x:px,z:pz,side});
    }
  }
  // sagging wires along each side + across street
  function wire(a,b,sag=0.9){
    const pts=[]; const mid=a.clone().add(b).multiplyScalar(0.5); mid.y-=sag;
    const curve=new THREE.QuadraticBezierCurve3(a,mid,b);
    const geo=new THREE.BufferGeometry().setFromPoints(curve.getPoints(18));
    scene.add(new THREE.Line(geo,wireMat));
  }
  for(const side of [-1,1]){
    const tops=poleTops.filter(p=>p.side===side).sort((a,b)=>a.x-b.x);
    for(let i=0;i<tops.length-1;i++) for(const dx of [-1,0,1])
      wire(new THREE.Vector3(tops[i].x+dx,9.15,tops[i].z),
           new THREE.Vector3(tops[i+1].x+dx,9.15,tops[i+1].z),0.8);
  }
  // bunting across bazaar every 32m
  const flagCols=[0x0a7a3c,0xffffff,0xf2c230,0xe11d48,0x2563eb];
  const flagGeo=new THREE.BufferGeometry();
  flagGeo.setAttribute('position',new THREE.BufferAttribute(new Float32Array([-0.32,0,0, 0.32,0,0, 0,-0.72,0]),3));
  flagGeo.computeVertexNormals();
  const flagMats=flagCols.map(c=>new THREE.MeshStandardMaterial({color:c,side:THREE.DoubleSide,roughness:0.85}));
  for(let x=-96;x<=96;x+=32){
    if(Math.abs(x)<18) continue;
    const a=new THREE.Vector3(x,7.6,-11.5), b=new THREE.Vector3(x,7.6,11.5);
    const mid=a.clone().add(b).multiplyScalar(0.5); mid.y-=1.5;
    const curve=new THREE.QuadraticBezierCurve3(a,mid,b);
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(24)),wireMat));
    for(let i=1;i<20;i++){
      const p=curve.getPoint(i/20);
      const f=new THREE.Mesh(flagGeo,flagMats[i%flagMats.length]);
      f.position.copy(p); f.rotation.y=Math.PI/2; scene.add(f);
    }
  }
  // Urdu posters on shop walls
  const posterTexts=[['جلسہ عام','#7a1f3d'],['داخلہ جاری ہے','#14467c'],['کوہاٹ میلہ','#8a4b08'],
                     ['کرکٹ ٹورنامنٹ','#14532d'],['نئی دکان','#5b2a86'],['موبائل مرمت','#00695c']];
  let pi=0;
  for(let x=-104;x<=104;x+=16){
    if(Math.abs(x)<22) continue;
    const side=(pi%2)?1:-1;
    const [txt,bg]=posterTexts[pi++%posterTexts.length];
    const poster=new THREE.Mesh(new THREE.PlaneGeometry(1.7,2.3),
      new THREE.MeshStandardMaterial({map:makeSignTexture(txt,bg,'#ffffff','کوہاٹ'),roughness:0.9}));
    poster.position.set(x+rand(-2,2),2.1,side*10.32);
    poster.rotation.y=side<0?0:Math.PI; poster.rotation.z=rand(-0.03,0.03);
    scene.add(poster);
  }
}

function buildWelcomeArch(x,z,rotY,text,sub){
  const grp=new THREE.Group(); grp.position.set(x,0,z); grp.rotation.y=rotY;
  const pillarMat=new THREE.MeshStandardMaterial({color:0xf3ead6,roughness:0.85});
  const greenMat=new THREE.MeshStandardMaterial({color:0x0a5c36,roughness:0.7});
  for(const sx of [-1,1]){
    const p=new THREE.Mesh(new THREE.BoxGeometry(1.6,11,1.6),pillarMat);
    p.position.set(sx*8.6,5.5,0); p.castShadow=true; grp.add(p);
    const cap=new THREE.Mesh(new THREE.ConeGeometry(1.5,1.8,4),greenMat);
    cap.position.set(sx*8.6,11.9,0); cap.rotation.y=Math.PI/4; cap.castShadow=true; grp.add(cap);
    const band=new THREE.Mesh(new THREE.BoxGeometry(1.8,0.7,1.8),greenMat);
    band.position.set(sx*8.6,8.6,0); grp.add(band);
  }
  const beam=new THREE.Mesh(new THREE.BoxGeometry(19,2.6,0.7),greenMat);
  beam.position.y=10.2; beam.castShadow=true; grp.add(beam);
  for(const s of [1,-1]){
    const board=new THREE.Mesh(new THREE.PlaneGeometry(17.5,2.3),
      new THREE.MeshStandardMaterial({map:makeSignTexture(text,'#0a5c36','#ffffff',sub),roughness:0.6}));
    board.position.set(0,10.2,s*0.37); if(s<0) board.rotation.y=Math.PI; grp.add(board);
  }
  scene.add(grp);
  const swap=Math.abs(Math.sin(rotY))>0.7;
  addCollider(x+(swap?0:-8.6),z+(swap?-8.6:0),1,1); addCollider(x+(swap?0:8.6),z+(swap?8.6:0),1,1);
}

// Tanda Dam lake NW
const LAKE={x:-212,z:-212,rx:96,rz:72};
let waterMat;
function buildDam(){
  // water
  const c=document.createElement('canvas'); c.width=c.height=256; const g=c.getContext('2d');
  g.fillStyle='#1b7f9e'; g.fillRect(0,0,256,256);
  for(let i=0;i<380;i++){ g.strokeStyle=`rgba(255,255,255,${0.05+Math.random()*0.16})`; g.lineWidth=1.6;
    const y=Math.random()*256,x=Math.random()*256,l=14+Math.random()*44;
    g.beginPath(); g.moveTo(x,y); g.quadraticCurveTo(x+l/2,y-3,x+l,y); g.stroke(); }
  const wt=new THREE.CanvasTexture(c); wt.wrapS=wt.wrapT=THREE.RepeatWrapping; wt.repeat.set(7,7);
  wt.colorSpace=THREE.SRGBColorSpace;
  waterMat=new THREE.MeshStandardMaterial({map:wt,transparent:true,opacity:0.93,roughness:0.08,metalness:0.35,envMapIntensity:1.6});
  const water=new THREE.Mesh(new THREE.CircleGeometry(1,48),waterMat);
  water.rotation.x=-Math.PI/2; water.position.set(LAKE.x,0.32,LAKE.z);
  water.scale.set(LAKE.rx,LAKE.rz,1); water.receiveShadow=true; scene.add(water);
  // sandy shore ring
  const shore=new THREE.Mesh(new THREE.RingGeometry(0.97,1.09,48),
    new THREE.MeshStandardMaterial({color:0xd9c491,roughness:1}));
  shore.rotation.x=-Math.PI/2; shore.position.set(LAKE.x,0.16,LAKE.z);
  shore.scale.set(LAKE.rx,LAKE.rz,1); shore.receiveShadow=true; scene.add(shore);
  // dam wall on SE shore
  const dam=place('dam',-148,-150,Math.PI*0.78,1.05,[26,3]);
  const dsb=new THREE.Mesh(new THREE.PlaneGeometry(13,2.1),
    new THREE.MeshStandardMaterial({map:makeSignTexture('ٹانڈہ ڈیم','#0a5c36','#ffffff','TANDA DAM • KOHAT'),roughness:0.6}));
  dsb.position.set(-138,11.6,-140); dsb.rotation.y=Math.PI*0.78; scene.add(dsb);
  // palms + benches around shore
  for(let i=0;i<16;i++){ const a=rand(-0.4,2.4);
    const x=LAKE.x+Math.cos(a)*(LAKE.rx+7), z=LAKE.z+Math.sin(a)*(LAKE.rz+7);
    place(Math.random()<0.6?'palm':'tree',x,z,rand(0,6),rand(0.9,1.3)); }
  for(let i=0;i<5;i++){ const a=0.5+i*0.42;
    place('bench',LAKE.x+Math.cos(a)*(LAKE.rx+4),LAKE.z+Math.sin(a)*(LAKE.rz+4),-a+Math.PI/2,1); }
  place('flagpole',-132,-132,0,1.05); addFlag(-130.3,9.9,-132,1.1,0.5);
}

function buildTunnelArea(){
  // big mountain east with tunnel portal facing west
  const m=place('mountain',372,0,0.6,2.6);
  m.position.y=-2;
  const t=place('tunnel',266,0,-Math.PI/2,1.35,[4,16]);
  setSign(t,'کوہاٹ سرنگ','#0a5c36','#ffffff','KOHAT TUNNEL');
  addFlag(262,13.5,-9.5,1.0,0.2); addFlag(262,13.5,9.5,1.0,-0.2);
  for(let i=0;i<14;i++) place('tree',rand(225,258),pick([-1,1])*rand(16,55),rand(0,6),rand(0.9,1.4));
}

function buildFields(){
  const cols=[0x5da244,0x74b84e,0x9cc24e,0xc9b45e,0x4e9440];
  for(let i=0;i<26;i++){
    const x=-300+ (i%6)*52+rand(-6,6), z=185+Math.floor(i/6)*46+rand(-5,5);
    if(Math.abs(x)<24) continue;
    const f=new THREE.Mesh(new THREE.PlaneGeometry(rand(38,50),rand(32,44)),
      new THREE.MeshStandardMaterial({color:pick(cols),roughness:1}));
    f.rotation.x=-Math.PI/2; f.position.set(x,0.03,z); f.receiveShadow=true; scene.add(f);
    for(let j=0;j<4;j++) place('tree',x+rand(-20,20),z+rand(-16,16),rand(0,6),rand(0.8,1.2));
  }
  for(let i=0;i<14;i++){
    const x=190+(i%4)*48, z=180+Math.floor(i/4)*48;
    const f=new THREE.Mesh(new THREE.PlaneGeometry(42,40),
      new THREE.MeshStandardMaterial({color:pick(cols),roughness:1}));
    f.rotation.x=-Math.PI/2; f.position.set(x,0.03,z); f.receiveShadow=true; scene.add(f);
  }
}

function buildMountains(){
  const ring=[[0,-430,3.4],[ -240,-390,3.0],[240,-390,3.2],[-430,-160,3.1],[430,-190,3.3],
              [-440,120,3.2],[445,150,3.0],[-260,420,3.3],[40,445,3.5],[300,410,3.1],
              [-470,-330,3.6],[470,-340,3.6],[-480,330,3.4],[480,340,3.5]];
  for(const [x,z,s] of ring){ const m=place('mountain',x,z,rand(0,6.3),s); m.position.y=-3; }
  // nearer hills north
  for(const [x,z,s] of [[-90,-300,1.7],[90,-305,1.9],[-300,-60,1.6],[310,120,1.7],[-315,210,1.8]]){
    const m=place('mountain',x,z,rand(0,6.3),s); m.position.y=-2; }
}

// ---------- characters ----------
function makeCharacter(kameezCol, vestCol, capCol=0xffffff, turban=false){
  const m=cloneModel(turban?'character2':'character');
  recolor(m,'kameez',kameezCol); recolor(m,'shalwar',kameezCol);
  recolor(m,'waistcoat',vestCol); recolor(m,'white',capCol);
  const parts={};
  m.traverse(o=>{ if(['ArmL','ArmR','HandL','HandR','LegL','LegR','ShoeL','ShoeR'].includes(o.name)) parts[o.name]=o; });
  return {model:m, parts, phase:Math.random()*6};
}
function animateWalk(ch, speed, dt){
  ch.phase += dt*(2.2+speed*1.55);
  const swing = Math.min(1,speed/4)*0.62, s=Math.sin(ch.phase)*swing, c=Math.cos(ch.phase)*swing;
  if(ch.parts.ArmL){ ch.parts.ArmL.rotation.x=s; ch.parts.HandL.rotation.x=s;
    ch.parts.ArmR.rotation.x=-s; ch.parts.HandR.rotation.x=-s;
    ch.parts.LegL.rotation.x=-s*0.92; ch.parts.ShoeL.rotation.x=-s*0.92;
    ch.parts.LegR.rotation.x=s*0.92; ch.parts.ShoeR.rotation.x=s*0.92; }
  ch.model.position.y = Math.abs(Math.cos(ch.phase))*0.055*Math.min(1,speed/4);
}

// NPCs in bazaar
const npcs=[];
function buildNPCs(){
  const cols=[[0xffffff,0x1c2733],[0xdfe9f5,0x3a2a1a],[0xf3e5c8,0x14532d],[0xe8f0e4,0x4a1f2b],
              [0xf7f3e8,0x283593],[0xe4eef7,0x5d4037],[0xffffff,0x6d4c00],[0xf0e6da,0x263238]];
  for(let i=0;i<30;i++){
    const [k,v]=pick(cols);
    const ch=makeCharacter(k,v,pick([0xffffff,0xffffff,0xf3ead6,0x14532d]),Math.random()<0.45);
    const onMain=Math.random()<0.72;
    const side=pick([-1,1]);
    const npc={ch, side, onMain, t:rand(-108,108), dir:pick([-1,1]), speed:rand(1.1,2.0),
               lane:rand(10.1,10.9), pause:0};
    scene.add(ch.model); npcs.push(npc);
  }
}
function updateNPCs(dt){
  for(const n of npcs){
    if(n.pause>0){ n.pause-=dt; animateWalk(n.ch,0,dt); continue; }
    n.t += n.dir*n.speed*dt;
    if(n.t>112){n.t=112;n.dir=-1;} if(n.t<-112){n.t=-112;n.dir=1;}
    if(Math.random()<dt*0.02) n.pause=rand(1.5,4);
    const m=n.ch.model;
    if(n.onMain){ m.position.x=n.t; m.position.z=n.side*n.lane;
      m.rotation.y=n.dir>0?Math.PI/2:-Math.PI/2; }
    else { m.position.x=n.side*n.lane; m.position.z=n.t*0.9;
      m.rotation.y=n.dir>0?0:Math.PI; }
    animateWalk(n.ch,n.speed,dt);
  }
}

// ---------- vehicles ----------
const vehicles=[];   // drivable
const vehicleDefs={
  rickshaw:{maxSpeed:21,accel:11,turn:1.9,radius:1.25,seatY:0,camDist:8.5,camH:3.6,name:'رکشہ'},
  car:{maxSpeed:34,accel:15,turn:1.55,radius:1.5,seatY:0,camDist:10,camH:4,name:'گاڑی'},
  pickup:{maxSpeed:29,accel:13,turn:1.4,radius:1.7,seatY:0,camDist:11,camH:4.4,name:'پک اپ'},
  truck:{maxSpeed:24,accel:9,turn:1.05,radius:2.6,seatY:0,camDist:15,camH:6,name:'ٹرک'},
  bus:{maxSpeed:26,accel:10,turn:1.1,radius:2.7,seatY:0,camDist:16,camH:6.2,name:'بس'}
};
function addVehicle(type,x,z,rotY,colors={}){
  const m=cloneModel(type); m.position.set(x,0,z); m.rotation.y=rotY; scene.add(m);
  for(const [matName,col] of Object.entries(colors)) recolor(m,matName,col);
  const wheels=[]; m.traverse(o=>{ if(o.name.startsWith('Wheel')&&!o.name.includes('Hub')&&!o.name.includes('Cap')) wheels.push(o); });
  const v={type,model:m,heading:rotY,speed:0,steer:0,wheels,def:vehicleDefs[type],traffic:false};
  vehicles.push(v); return v;
}
function buildVehicles(){
  // player-start rickshaw near chowk + others parked
  addVehicle('rickshaw',14,6.5,Math.PI/2,{rickbody:0x0a7a3c});
  addVehicle('rickshaw',-38,6.8,Math.PI/2,{rickbody:0xd97706,canopy:0x7c2d12});
  addVehicle('rickshaw',58,-6.8,-Math.PI/2,{rickbody:0x1d4ed8,canopy:0x831843});
  addVehicle('rickshaw',-78,-6.8,-Math.PI/2,{rickbody:0xb91c1c});
  addVehicle('car',24,-6.5,-Math.PI/2,{carbody:0xffffff});
  addVehicle('car',-58,6.5,Math.PI/2,{carbody:0xc0c6cc});
  addVehicle('car',86,6.5,Math.PI/2,{carbody:0x2563eb});
  addVehicle('car',6.5,58,0,{carbody:0xdc2626});
  addVehicle('car',-6.5,-84,Math.PI,{carbody:0x0f766e});
  addVehicle('pickup',104,-6.5,-Math.PI/2,{pickbody:0xea580c});
  addVehicle('pickup',-104,6.5,Math.PI/2,{pickbody:0x15803d});
  addVehicle('truck',-6.5,104,Math.PI,{truckcab:0xdc2626});
  addVehicle('bus',118,6.5,Math.PI/2,{});
  addVehicle('car',96,-26,-Math.PI/2,{carbody:0xfacc15});   // at petrol pump
  // traffic (AI loop on rectangle roads)
  const trafficDefs=[['car',0xc0c6cc],['rickshaw',0x0a7a3c],['car',0x334155],['pickup',0x2563eb],
                     ['rickshaw',0xd97706],['car',0x7f1d1d],['bus',null],['car',0xe2e8f0]];
  trafficDefs.forEach(([type,col],i)=>{
    const colors= type==='car'?{carbody:col}: type==='rickshaw'?{rickbody:col}: type==='pickup'?{pickbody:col}:{};
    const v=addVehicle(type,0,0,0,colors);
    v.traffic=true; v.routeT=i/trafficDefs.length; v.routeSpeed=rand(8.5,12.5);
  });
}
// rectangular traffic route: main road + side roads (right-hand-ish lanes)
const ROUTE=[[-150,-4.2],[150,-4.2],[154,0],[150,4.2],[-150,4.2],[-154,0]];
function routePoint(t){
  // perimeter param
  const pts=ROUTE; let total=0; const segs=[];
  for(let i=0;i<pts.length;i++){ const a=pts[i],b=pts[(i+1)%pts.length];
    const l=Math.hypot(b[0]-a[0],b[1]-a[1]); segs.push(l); total+=l; }
  let d=((t%1)+1)%1*total;
  for(let i=0;i<pts.length;i++){ if(d<=segs[i]){ const a=pts[i],b=pts[(i+1)%pts.length];
      const f=segs[i]?d/segs[i]:0;
      return {x:a[0]+(b[0]-a[0])*f, z:a[1]+(b[1]-a[1])*f, heading:Math.atan2(b[0]-a[0],b[1]-a[1])}; }
    d-=segs[i]; }
  return {x:0,z:0,heading:0};
}
const ROUTE_LEN=(()=>{let t=0;for(let i=0;i<ROUTE.length;i++){const a=ROUTE[i],b=ROUTE[(i+1)%ROUTE.length];t+=Math.hypot(b[0]-a[0],b[1]-a[1]);}return t;})();
function updateTraffic(dt){
  for(const v of vehicles){ if(!v.traffic) continue;
    // slow down if player vehicle ahead
    let sp=v.routeSpeed;
    if(player.vehicle){ const dx=player.vehicle.model.position.x-v.model.position.x;
      const dz=player.vehicle.model.position.z-v.model.position.z;
      if(dx*dx+dz*dz<170) sp=Math.min(sp,Math.abs(player.vehicle.speed)+1.5); }
    v.routeT += sp*dt/ROUTE_LEN; v.speed=sp;
    const p=routePoint(v.routeT);
    v.model.position.set(p.x,0,p.z);
    let dh=p.heading-v.heading; while(dh>Math.PI)dh-=Math.PI*2; while(dh<-Math.PI)dh+=Math.PI*2;
    v.heading+=dh*Math.min(1,dt*3.2); v.model.rotation.y=v.heading;
    spinWheels(v,dt);
  }
}
const _wq=new THREE.Quaternion(), _wz=new THREE.Vector3(0,0,1);
function spinWheels(v,dt){
  _wq.setFromAxisAngle(_wz, -v.speed*dt/0.36);
  for(const w of v.wheels) w.quaternion.multiply(_wq);
}

// ---------- plane & helicopter ----------
let plane, heli, heliParts={};
function buildAircraft(){
  plane=cloneModel('plane'); plane.scale.setScalar(1.15); scene.add(plane);
  heli=cloneModel('helicopter'); scene.add(heli);
  heli.traverse(o=>{ if(o.name==='TailRotor'||o.name==='TailRotor2') (heliParts.tail??=[]).push(o); });
  // rotor group: collect blades/tips/hub into a pivot group
  const pivot=new THREE.Group(); pivot.position.set(0,3.95,0.15*-1); // glTF: Blender +Y -> -Z
  const parts=[];
  heli.traverse(o=>{ if(['RotorBlade','RotorTip','RotorHub'].includes(o.name)) parts.push(o); });
  heli.add(pivot);
  for(const p of parts){ const wp=new THREE.Vector3(); p.getWorldPosition(wp);
    pivot.attach(p); }
  heliParts.rotor=pivot;
}
let airT=0;
function updateAircraft(dt){
  airT+=dt;
  // plane big circle, banked
  const pa=airT*0.045, pr=430;
  plane.position.set(Math.cos(pa)*pr, 128+Math.sin(airT*0.3)*7, Math.sin(pa)*pr);
  plane.rotation.set(0, -pa, 0.16);
  // helicopter tour: mosque -> dam -> tunnel loop (lissajous)
  const ha=airT*0.07;
  const hx=Math.sin(ha)*185-40, hz=Math.sin(ha*2)*120-60, hy=52+Math.sin(airT*0.55)*6;
  const prev=heli.position.clone();
  heli.position.set(hx,hy,hz);
  const vel=heli.position.clone().sub(prev);
  if(vel.lengthSq()>0.000001){
    const targetHeading=Math.atan2(vel.x,vel.z);
    let dh=targetHeading-heli.rotation.y; while(dh>Math.PI)dh-=Math.PI*2; while(dh<-Math.PI)dh+=Math.PI*2;
    heli.rotation.y+=dh*Math.min(1,dt*2.2);
    heli.rotation.x=THREE.MathUtils.clamp(vel.length()*0.55,0,0.20);
  }
  if(heliParts.rotor) heliParts.rotor.rotation.y+=dt*22;
  if(heliParts.tail) for(const t of heliParts.tail) t.rotation.x+=dt*30;
}

// ---------- player ----------
const player={ch:null, pos:new THREE.Vector3(10,0,10.5), heading:Math.PI/2, speed:0,
              vehicle:null, camYaw:Math.PI*1.5, camPitch:0.32, camMode:0};
function buildPlayer(){
  player.ch=makeCharacter(0xffffff,0x35485e,0xffffff);
  player.ch.model.position.copy(player.pos);
  scene.add(player.ch.model);
}

// ---------- collision ----------
function collide(pos, radius){
  for(const c of colliders){
    const nx=THREE.MathUtils.clamp(pos.x,c.minX,c.maxX);
    const nz=THREE.MathUtils.clamp(pos.z,c.minZ,c.maxZ);
    const dx=pos.x-nx, dz=pos.z-nz, d2=dx*dx+dz*dz;
    if(d2<radius*radius){
      if(d2>0.0001){ const d=Math.sqrt(d2); pos.x=nx+dx/d*radius; pos.z=nz+dz/d*radius; }
      else { // inside: push out nearest side
        const left=pos.x-c.minX,right=c.maxX-pos.x,top=pos.z-c.minZ,bot=c.maxZ-pos.z;
        const m=Math.min(left,right,top,bot);
        if(m===left)pos.x=c.minX-radius; else if(m===right)pos.x=c.maxX+radius;
        else if(m===top)pos.z=c.minZ-radius; else pos.z=c.maxZ+radius;
      }
    }
  }
  // lake: keep out of water
  const ex=(pos.x-LAKE.x)/ (LAKE.rx+1.5), ez=(pos.z-LAKE.z)/(LAKE.rz+1.5);
  const e=ex*ex+ez*ez;
  if(e<1 && e>0.0001){ const s=1/Math.sqrt(e);
    pos.x=LAKE.x+ex*(LAKE.rx+1.5)*s; pos.z=LAKE.z+ez*(LAKE.rz+1.5)*s; }
  // world bounds (mountains)
  const B=345;
  pos.x=THREE.MathUtils.clamp(pos.x,-B,B); pos.z=THREE.MathUtils.clamp(pos.z,-B,B);
}

// ---------- input ----------
const keys={};
addEventListener('keydown',e=>{ keys[e.code]=true;
  if(e.code==='KeyE') toggleVehicle();
  if(e.code==='KeyC') cycleCam();
  if(e.code==='KeyH') horn();
  if(e.code==='KeyP'||e.code==='Escape') togglePause();
  if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup',e=>keys[e.code]=false);

// touch joystick + camera drag
const joy={active:false,x:0,y:0,id:null};
const joyBase=$('joyBase'), joyKnob=$('joyKnob');
function joySet(dx,dy){ const m=Math.hypot(dx,dy), max=42;
  if(m>max){dx*=max/m;dy*=max/m;}
  joy.x=dx/max; joy.y=dy/max;
  joyKnob.style.transform=`translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`; }
joyBase.addEventListener('pointerdown',e=>{joy.active=true;joy.id=e.pointerId;joyBase.setPointerCapture(e.pointerId);
  const r=joyBase.getBoundingClientRect(); joySet(e.clientX-(r.left+r.width/2), e.clientY-(r.top+r.height/2));});
joyBase.addEventListener('pointermove',e=>{ if(!joy.active||e.pointerId!==joy.id)return;
  const r=joyBase.getBoundingClientRect(); joySet(e.clientX-(r.left+r.width/2), e.clientY-(r.top+r.height/2));});
const joyEnd=()=>{joy.active=false;joy.x=joy.y=0;joyKnob.style.transform='translate(-50%,-50%)';};
joyBase.addEventListener('pointerup',joyEnd); joyBase.addEventListener('pointercancel',joyEnd);

const touchBtn={gas:false,brake:false,left:false,right:false};
function bindHold(el,prop){ const on=e=>{e.preventDefault();touchBtn[prop]=true;};
  const off=e=>{e.preventDefault();touchBtn[prop]=false;};
  el.addEventListener('pointerdown',on); el.addEventListener('pointerup',off);
  el.addEventListener('pointerleave',off); el.addEventListener('pointercancel',off); }
bindHold($('pedalGas'),'gas'); bindHold($('pedalBrake'),'brake');
bindHold($('steerL'),'left'); bindHold($('steerR'),'right');

let dragging=false,lastPX=0,lastPY=0;
renderer.domElement.addEventListener('pointerdown',e=>{dragging=true;lastPX=e.clientX;lastPY=e.clientY;});
addEventListener('pointermove',e=>{ if(!dragging)return;
  player.camYaw -= (e.clientX-lastPX)*0.0052;
  player.camPitch = THREE.MathUtils.clamp(player.camPitch+(e.clientY-lastPY)*0.004,0.05,1.15);
  lastPX=e.clientX; lastPY=e.clientY; });
addEventListener('pointerup',()=>dragging=false);
addEventListener('wheel',e=>{ player.camPitch=THREE.MathUtils.clamp(player.camPitch+e.deltaY*0.0006,0.05,1.15); },{passive:true});

// ---------- audio (generated) ----------
let audioCtx=null, engineOsc=null, engineGain=null, soundOn=true;
function initAudio(){
  if(audioCtx) return;
  try{ audioCtx=new (window.AudioContext||window.webkitAudioContext)();
    engineOsc=audioCtx.createOscillator(); engineOsc.type='sawtooth'; engineOsc.frequency.value=55;
    const filt=audioCtx.createBiquadFilter(); filt.type='lowpass'; filt.frequency.value=420;
    engineGain=audioCtx.createGain(); engineGain.gain.value=0;
    engineOsc.connect(filt).connect(engineGain).connect(audioCtx.destination); engineOsc.start();
  }catch(e){}
}
function horn(){ if(!audioCtx||!soundOn)return;
  const o=audioCtx.createOscillator(),g=audioCtx.createGain();
  o.type='square'; o.frequency.value=392; g.gain.setValueAtTime(0.12,audioCtx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001,audioCtx.currentTime+0.45);
  o.connect(g).connect(audioCtx.destination); o.start(); o.stop(audioCtx.currentTime+0.5); }
function updateAudio(){
  if(!audioCtx) return;
  const v=player.vehicle;
  const target=(soundOn&&v)?0.028+Math.abs(v.speed)/v.def.maxSpeed*0.05:0;
  engineGain.gain.setTargetAtTime(target,audioCtx.currentTime,0.1);
  if(v) engineOsc.frequency.setTargetAtTime(52+Math.abs(v.speed)*4.6,audioCtx.currentTime,0.08);
}

// ---------- gameplay ----------
let paused=false, started=false;
function nearestVehicle(){
  let best=null,bd=1e9;
  for(const v of vehicles){ if(v.traffic) continue;
    const d=v.model.position.distanceTo(player.pos);
    if(d<bd){bd=d;best=v;} }
  return bd<5.2?best:null;
}
function toggleVehicle(){
  if(!started||paused) return;
  if(player.vehicle){
    const v=player.vehicle; v.speed=0;
    player.pos.copy(v.model.position);
    player.pos.x+=Math.cos(v.heading)*2.4; player.pos.z-=Math.sin(v.heading)*2.4;
    collide(player.pos,0.55);
    player.heading=v.heading; player.vehicle=null;
    player.ch.model.visible=true;
    toast(lang==='ur'?'گاڑی سے اتر گئے':'You got out');
  } else {
    const v=nearestVehicle(); if(!v) return;
    player.vehicle=v; player.ch.model.visible=false;
    player.camYaw=v.heading+Math.PI;
    toast((lang==='ur'?'اب آپ چلا رہے ہیں: ':'Now driving: ')+v.def.name);
    horn();
  }
  refreshTouchUI();
}
function cycleCam(){ player.camMode=(player.camMode+1)%3;
  toast(lang==='ur'?['قریبی کیمرہ','دور کا کیمرہ','اونچا کیمرہ'][player.camMode]
                   :['Close camera','Far camera','High camera'][player.camMode]); }
function toast(msg){ const t=$('toast'); t.textContent=msg; t.style.display='block';
  clearTimeout(t._h); t._h=setTimeout(()=>t.style.display='none',2400); }

function inputVector(){
  let x=0,z=0;
  if(keys.KeyW||keys.ArrowUp)z+=1; if(keys.KeyS||keys.ArrowDown)z-=1;
  if(keys.KeyA||keys.ArrowLeft)x-=1; if(keys.KeyD||keys.ArrowRight)x+=1;
  if(joy.active){ x+=joy.x; z+=-joy.y; }
  const m=Math.hypot(x,z); if(m>1){x/=m;z/=m;}
  return {x,z,m:Math.min(1,m)};
}

function updatePlayer(dt){
  const inp=inputVector();
  if(player.vehicle){
    const v=player.vehicle, def=v.def;
    const gas=(keys.KeyW||keys.ArrowUp||touchBtn.gas||(joy.active&&joy.y<-0.25))?1:0;
    const rev=(keys.KeyS||keys.ArrowDown||touchBtn.brake||(joy.active&&joy.y>0.35))?1:0;
    const brake=keys.Space?1:0;
    if(gas) v.speed+=def.accel*dt*(1-Math.max(0,v.speed)/def.maxSpeed*0.75);
    if(rev){ if(v.speed>0.6) v.speed-=def.accel*1.7*dt; else v.speed-=def.accel*0.55*dt; }
    if(brake) v.speed-=Math.sign(v.speed)*Math.min(Math.abs(v.speed),26*dt);
    v.speed-=v.speed*0.32*dt;                       // drag
    v.speed=THREE.MathUtils.clamp(v.speed,-9,def.maxSpeed);
    if(Math.abs(v.speed)<0.04&&!gas&&!rev) v.speed=0;
    let steer=0;
    if(keys.KeyA||keys.ArrowLeft||touchBtn.left||(joy.active&&joy.x<-0.3)) steer+=1;
    if(keys.KeyD||keys.ArrowRight||touchBtn.right||(joy.active&&joy.x>0.3)) steer-=1;
    v.steer += (steer-v.steer)*Math.min(1,dt*7);
    const spdF=THREE.MathUtils.clamp(Math.abs(v.speed)/7,0,1);
    v.heading += def.turn*v.steer*spdF*dt*(v.speed<0?-1:1);
    const p=v.model.position;
    p.x+=Math.sin(v.heading)*v.speed*dt;
    p.z+=Math.cos(v.heading)*v.speed*dt;
    const before=p.clone(); collide(p,def.radius);
    if(before.distanceTo(p)>0.02) v.speed*=0.55;      // bump
    v.model.rotation.y=v.heading;
    v.model.rotation.z=THREE.MathUtils.clamp(-v.steer*Math.abs(v.speed)*0.0016,-0.05,0.05);
    spinWheels(v,dt);
    player.pos.copy(p); player.heading=v.heading;
    // camera gently aligns behind vehicle
    if(!dragging && Math.abs(v.speed)>2){
      let target=v.heading+Math.PI, d=target-player.camYaw;
      while(d>Math.PI)d-=Math.PI*2; while(d<-Math.PI)d+=Math.PI*2;
      player.camYaw+=d*Math.min(1,dt*1.6);
    }
    $('speedVal').textContent=Math.round(Math.abs(v.speed)*3.6);
  } else {
    const run=(keys.ShiftLeft||keys.ShiftRight)?1.75:1;
    const sp=inp.m*4.6*run;
    if(inp.m>0.08){
      const moveAng=player.camYaw+Math.atan2(-inp.x,inp.z)+Math.PI;
      let d=moveAng-player.heading;
      while(d>Math.PI)d-=Math.PI*2; while(d<-Math.PI)d+=Math.PI*2;
      player.heading+=d*Math.min(1,dt*11);
      player.pos.x+=Math.sin(player.heading)*sp*dt;
      player.pos.z+=Math.cos(player.heading)*sp*dt;
      collide(player.pos,0.55);
    }
    player.speed=sp;
    player.ch.model.position.set(player.pos.x,player.ch.model.position.y,player.pos.z);
    player.ch.model.rotation.y=player.heading;
    animateWalk(player.ch,sp,dt);
  }
}

// ---------- camera ----------
const camTarget=new THREE.Vector3(), camPos=new THREE.Vector3(30,16,34);
function updateCamera(dt){
  const base=player.vehicle?player.vehicle.def.camDist:8.2;
  const dist=base*[1,1.65,1.25][player.camMode];
  const pitch=player.camPitch+(player.camMode===2?0.55:0);
  const focus=player.vehicle?player.vehicle.model.position:player.pos;
  camTarget.set(focus.x,focus.y+(player.vehicle?2.1:1.75),focus.z);
  const cx=focus.x+Math.sin(player.camYaw)*Math.cos(pitch)*dist;
  const cz=focus.z+Math.cos(player.camYaw)*Math.cos(pitch)*dist;
  const cy=camTarget.y+Math.sin(pitch)*dist;
  camPos.lerp(new THREE.Vector3(cx,Math.max(cy,1.4),cz),Math.min(1,dt*7));
  camera.position.copy(camPos);
  camera.lookAt(camTarget);
  // sun shadow follows player
  sun.position.set(focus.x+180,260,focus.z+90);
  sun.target.position.set(focus.x,0,focus.z);
}

// ---------- minimap + place name ----------
const mm=$('minimap').getContext('2d');
function drawMinimap(){
  const S=296, C=S/2, scale=S/760;
  mm.clearRect(0,0,S,S);
  mm.fillStyle='#7fae5a'; mm.fillRect(0,0,S,S);
  const X=x=>C+x*scale, Y=z=>C+z*scale;
  // fields
  mm.fillStyle='#93c25e'; mm.fillRect(X(-330),Y(160),330*scale,190*scale);
  // lake
  mm.fillStyle='#2b93b8'; mm.beginPath();
  mm.ellipse(X(LAKE.x),Y(LAKE.z),LAKE.rx*scale,LAKE.rz*scale,0,0,7); mm.fill();
  // roads
  mm.strokeStyle='#4a4f55'; mm.lineCap='round';
  const roadLine=(x1,z1,x2,z2,w)=>{mm.lineWidth=w*scale;mm.beginPath();mm.moveTo(X(x1),Y(z1));mm.lineTo(X(x2),Y(z2));mm.stroke();};
  roadLine(-280,0,280,0,15); roadLine(0,-280,0,280,14);
  roadLine(-215,-130,215,-130,11); roadLine(-215,130,215,130,11);
  roadLine(-130,-215,-130,215,11); roadLine(130,-215,130,215,11);
  roadLine(-150,-150,-215,-105,10);
  // mosque + tunnel markers
  mm.fillStyle='#0a7a3c'; mm.beginPath(); mm.arc(X(-46),Y(-54),7,0,7); mm.fill();
  mm.fillStyle='#fff'; mm.font='bold 13px serif'; mm.textAlign='center'; mm.fillText('☪',X(-46),Y(-54)+4.5);
  mm.fillStyle='#6b4f2a'; mm.beginPath(); mm.arc(X(262),Y(0),6.5,0,7); mm.fill();
  mm.fillStyle='#fff'; mm.fillText('⛰',X(262),Y(0)+4.5);
  // vehicles
  mm.fillStyle='#ffd75e';
  for(const v of vehicles){ if(v===player.vehicle) continue;
    mm.beginPath(); mm.arc(X(v.model.position.x),Y(v.model.position.z),3.2,0,7); mm.fill(); }
  // player arrow
  const px=X(player.pos.x), py=Y(player.pos.z), h=player.heading;
  mm.save(); mm.translate(px,py); mm.rotate(Math.atan2(Math.sin(h),-Math.cos(h))+Math.PI);
  mm.fillStyle='#e11d48'; mm.strokeStyle='#fff'; mm.lineWidth=2;
  mm.beginPath(); mm.moveTo(0,-11); mm.lineTo(7,8); mm.lineTo(0,4); mm.lineTo(-7,8); mm.closePath();
  mm.fill(); mm.stroke(); mm.restore();
  // north
  mm.fillStyle='rgba(6,53,31,0.85)'; mm.beginPath(); mm.arc(C,20,13,0,7); mm.fill();
  mm.fillStyle='#fff'; mm.font='bold 14px Arial'; mm.fillText('N',C,25);
}
function placeKey(){
  const {x,z}=player.pos;
  if(Math.hypot(x+46,z+54)<46) return 'mosque';
  if(Math.hypot((x-LAKE.x)/1.25,z-LAKE.z)<135) return 'dam';
  if(x>205&&Math.abs(z)<60) return 'tunnel';
  if(Math.abs(x)<24&&Math.abs(z)<24) return 'chowk';
  if(Math.abs(z)<24&&Math.abs(x)<150) return 'bazaar';
  if(z>150&&Math.abs(x)<40) return 'togh';
  if(Math.abs(x-96)<30&&Math.abs(z+40)<30) return 'pump';
  if(z>165) return 'fields';
  if(x>35&&z>35) return 'residential';
  return 'city';
}

// ---------- UI ----------
const isTouch=matchMedia('(pointer:coarse)').matches;
function refreshTouchUI(){
  const driving=!!player.vehicle;
  $('speedo').style.display=driving?'flex':'none';
  $('joyBase').style.display=(isTouch&&!driving)?'block':'none';
  $('pedals').style.display=(isTouch&&driving)?'flex':'none';
  $('steerBtns').style.display=(isTouch&&driving)?'flex':'none';
  updateActionBtn();
}
function updateActionBtn(){
  const btn=$('actionBtn');
  if(player.vehicle){ btn.style.display='block'; btn.textContent=T[lang].exit; }
  else if(nearestVehicle()){ btn.style.display='block'; btn.textContent=T[lang].sit; }
  else btn.style.display='none';
}
$('actionBtn').addEventListener('click',toggleVehicle);
function togglePause(force){
  if(!started) return;
  paused=force!==undefined?force:!paused;
  $('pauseOverlay').style.display=paused?'flex':'none';
}
$('pauseBtn').addEventListener('click',()=>togglePause());
$('resumeBtn').addEventListener('click',()=>togglePause(false));
$('restartBtn').addEventListener('click',()=>{
  if(player.vehicle){player.vehicle.speed=0;player.vehicle=null;player.ch.model.visible=true;}
  player.pos.set(10,0,10.5); player.heading=Math.PI/2; player.camYaw=Math.PI*1.5;
  togglePause(false); refreshTouchUI();
});
$('camBtn').addEventListener('click',cycleCam);
$('soundBtn').addEventListener('click',()=>{ soundOn=!soundOn;
  $('soundBtn').textContent=soundOn?'🔊':'🔇'; if(soundOn)initAudio(); });
$('langBtn').addEventListener('click',()=>{
  lang=lang==='ur'?'en':'ur';
  document.documentElement.lang=lang;
  document.documentElement.dir=lang==='ur'?'rtl':'ltr';
  $('langBtn').textContent=lang==='ur'?'EN':'اردو';
  $('loadText').textContent=T[lang].loading;
  $('startBtn').textContent=T[lang].start;
  document.querySelector('#speedo small').textContent=T[lang].speed;
  document.querySelector('#pauseOverlay h2').textContent=T[lang].pause;
  $('resumeBtn').textContent=T[lang].resume;
  $('restartBtn').textContent=T[lang].restart;
  updateActionBtn();
});

// ---------- environment animation ----------
function updateEnvironment(dt,t){
  if(waterMat) { waterMat.map.offset.x=t*0.008; waterMat.map.offset.y=t*0.005; }
  for(const f of flags){
    const pos=f.geometry.attributes.position, base=f.userData.base;
    for(let i=0;i<pos.count;i++){
      const bx=base[i*3];
      pos.setZ(i, Math.sin(bx*1.7+t*5.2+f.userData.phase)*(0.10+ (bx+1.6)*0.09));
    }
    pos.needsUpdate=true; f.geometry.computeVertexNormals();
  }
  for(const c of clouds){ c.position.x+=dt*1.6; if(c.position.x>980)c.position.x=-980; }
}

// ---------- main loop ----------
const clock=new THREE.Clock();
let elapsed=0, frame=0;
function loop(){
  requestAnimationFrame(loop);
  const dt=Math.min(clock.getDelta(),0.05);
  if(started&&!paused){
    elapsed+=dt;
    updatePlayer(dt); updateNPCs(dt); updateTraffic(dt);
    updateAircraft(dt); updateEnvironment(dt,elapsed); updateAudio();
    if(frame%4===0){ drawMinimap(); $('placeName').textContent=T[lang].places[placeKey()]; updateActionBtn(); }
  } else if(started){
    // paused: still render
  } else {
    // menu orbit camera around chowk
    elapsed+=dt;
    const a=elapsed*0.07;
    camera.position.set(Math.cos(a)*86,34+Math.sin(elapsed*0.23)*5,Math.sin(a)*86);
    camera.lookAt(-14,4,-10);
    updateNPCs(dt); updateTraffic(dt); updateAircraft(dt); updateEnvironment(dt,elapsed);
    sun.position.set(180,260,90); sun.target.position.set(0,0,0);
  }
  if(started&&!paused) updateCamera(dt);
  frame++;
  renderer.render(scene,camera);
}
addEventListener('resize',()=>{ camera.aspect=innerWidth/innerHeight;
  camera.updateProjectionMatrix(); renderer.setSize(innerWidth,innerHeight); });

// ---------- boot ----------
async function boot(){
  try{ await document.fonts.load('700 100px "Noto Nastaliq Urdu"'); }catch(e){}
  await loadAssets(f=>{ $('loadfill').style.width=Math.round(f*88)+'%'; });
  buildCity(); $('loadfill').style.width='94%';
  buildNPCs(); buildVehicles(); buildAircraft(); buildPlayer();
  $('loadfill').style.width='100%';
  // screenshot / test hooks
  const shot=params.get('shot');
  if(shot) applyShot(shot);
  if(params.get('auto')==='1'||shot){ startGame(); }
  else { $('loadText').textContent=lang==='ur'?'کوہاٹ تیار ہے! بازار، مسجد، ٹانڈہ ڈیم، سرنگ — جہاں چاہیں گھومیں':'Kohat is ready! Bazaar, mosque, Tanda Dam, tunnel — roam anywhere';
    $('startBtn').style.display='block'; }
  window.__game={player,vehicles,npcs,scene,camera,renderer,THREE,
    get started(){return started;}, toggleVehicle, nearestVehicle};
  loop();
}
function startGame(){
  if(started) return; started=true;
  $('loading').style.display='none'; $('hud').style.display='block';
  initAudio(); refreshTouchUI(); drawMinimap();
  camPos.set(player.pos.x+Math.sin(player.camYaw)*9,5,player.pos.z+Math.cos(player.camYaw)*9);
  toast(lang==='ur'?'کوہاٹ میں خوش آمدید! قریب کھڑا رکشہ چلائیں 🛺':'Welcome to Kohat! Drive the rickshaw nearby');
}
$('startBtn').addEventListener('click',startGame);

function applyShot(shot){
  const spots={
    chowk:{p:[10,0,10.5],h:Math.PI/2,yaw:Math.PI*1.5,pitch:0.32},
    bazaar:{p:[-64,0,4],h:Math.PI/2,yaw:Math.PI/2+Math.PI,pitch:0.22},
    mosque:{p:[-46,0,-18],h:Math.PI,yaw:0,pitch:0.17},
    dam:{p:[-116,0,-102],h:-2.36,yaw:0.78,pitch:0.34},
    tunnel:{p:[218,0,3],h:Math.PI/2,yaw:-Math.PI/2,pitch:0.24},
    aerial:{p:[0,0,60],h:Math.PI,yaw:0.6,pitch:0.95},
    rickshaw:{p:[11,0,9.5],h:Math.PI*0.7,yaw:Math.PI*0.7+2.6,pitch:0.3},
    heli:{p:[-20,0,-20],h:0,yaw:2.6,pitch:0.75}
  };
  const s=spots[shot]||spots.chowk;
  player.pos.set(...s.p); player.heading=s.h; player.camYaw=s.yaw; player.camPitch=s.pitch;
  if(['aerial','mosque','dam','tunnel'].includes(shot)) player.camMode=1;
  if(player.ch){ player.ch.model.position.copy(player.pos); player.ch.model.rotation.y=s.h; }
}
boot().catch(err=>{ console.error(err);
  $('loadText').textContent='خرابی: '+err.message; });
