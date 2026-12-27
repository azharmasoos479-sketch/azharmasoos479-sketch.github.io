import * as THREE from 'three';
import { GLTFLoader } from './lib/GLTFLoader.js';
import * as BufferGeometryUtils from './lib/BufferGeometryUtils.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
let lang = 'en';
const T = {
  en:{loading:'Building the city… Bazaar, Mosque, Tanda Dam and Tunnel',start:'Start Playing ▶',sit:'🛺 Get In',exit:'Get Out',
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
renderer.toneMappingExposure = 1.14;
renderer.domElement.style.filter='saturate(1.06) contrast(1.05)';
renderer.outputColorSpace = THREE.SRGBColorSpace;
$('game').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xd9e4e8, 240, 1050);
const camera = new THREE.PerspectiveCamera(58, innerWidth/innerHeight, 0.1, 2400);

// Real sky: Poly Haven CC0 HDRI (kloofendal_48d_partly_cloudy_puresky, tonemapped)
const clouds=[];
{
  const skyTex=new THREE.TextureLoader().load(window.KOHAT_PBR.sky.d);
  skyTex.mapping=THREE.EquirectangularReflectionMapping; skyTex.colorSpace=THREE.SRGBColorSpace;
  scene.background=skyTex;
  if('backgroundIntensity' in scene) scene.backgroundIntensity=1.0;
  const pm=new THREE.PMREMGenerator(renderer);
  skyTex.needsUpdate=true;
  const applyEnv=()=>{ scene.environment=pm.fromEquirectangular(skyTex).texture;
    if('environmentIntensity' in scene) scene.environmentIntensity=0.85; };
  if(skyTex.image&&skyTex.image.complete) applyEnv(); else skyTex.addEventListener('update',applyEnv);
}
const sun = new THREE.DirectionalLight(0xfff1d8, 3.0);
sun.position.set(180, 260, 90);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left=-135; sun.shadow.camera.right=135; sun.shadow.camera.top=135; sun.shadow.camera.bottom=-135;
sun.shadow.camera.near=40; sun.shadow.camera.far=700; sun.shadow.bias=-0.0004; sun.shadow.normalBias=0.03;
scene.add(sun); scene.add(sun.target);
scene.add(new THREE.HemisphereLight(0xcfe4f5, 0x8a8a68, 0.78));

// ---------- canvas texture helpers ----------
function makeSignTexture(text, bg='#0a5c36', fg='#ffffff', sub=''){
  const c=document.createElement('canvas'); c.width=1024; c.height=256; const g=c.getContext('2d');
  g.fillStyle=bg; g.fillRect(0,0,1024,256);
  g.strokeStyle='rgba(255,215,94,0.95)'; g.lineWidth=10; g.strokeRect(14,14,996,228);
  g.fillStyle=fg; g.textAlign='center'; g.textBaseline='middle';
  g.font='800 92px Arial, Helvetica, sans-serif';
  let fs=92; g.font=`800 ${fs}px Arial, Helvetica, sans-serif`;
  while(g.measureText(text).width>920&&fs>30){fs-=6;g.font=`800 ${fs}px Arial, Helvetica, sans-serif`;}
  g.fillText(text, 512, sub?96:138);
  if(sub){ g.font='700 54px Arial, Helvetica, sans-serif'; g.fillStyle='#ffd75e'; g.fillText(sub,512,196); }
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


// ---------- real PBR materials (Poly Haven CC0 photo textures) ----------
const _pbrCache={};
function pbrTex(set,kind,rx=1,ry=1,srgb=false){
  const t=new THREE.TextureLoader().load(window.KOHAT_PBR[set][kind]);
  t.wrapS=t.wrapT=THREE.RepeatWrapping; t.repeat.set(rx,ry); t.anisotropy=8;
  if(srgb) t.colorSpace=THREE.SRGBColorSpace;
  return t;
}
function pbrMat(set,{color=0xffffff,rough=1,metal=0,rx=1,ry=1,normalScale=1,env=0.45}={}){
  return new THREE.MeshStandardMaterial({
    map:pbrTex(set,'d',rx,ry,true), normalMap:pbrTex(set,'n',rx,ry),
    roughnessMap:pbrTex(set,'r',rx,ry), normalScale:new THREE.Vector2(normalScale,normalScale),
    color, roughness:rough, metalness:metal, envMapIntensity:env});
}
function paintMat(color){ return new THREE.MeshPhysicalMaterial({color,roughness:0.32,metalness:0.12,
  clearcoat:0.9,clearcoatRoughness:0.22,envMapIntensity:1.15}); }
function glassMat(color=0x2c4656){ return new THREE.MeshPhysicalMaterial({color,roughness:0.06,metalness:0.85,
  envMapIntensity:1.7}); }
const MAT_OVERRIDE={
  white:()=>pbrMat('plaster',{color:0xf2ede2}), cream:()=>pbrMat('plaster',{color:0xe6d7b8}),
  sand:()=>pbrMat('plaster',{color:0xd9bd92}), shopbody:()=>pbrMat('plaster',{color:0xe8dcc0}),
  housebody:()=>pbrMat('plaster',{color:0xe9dcc0}), plazabody:()=>pbrMat('plaster',{color:0xd8cbb2}),
  shoppar:()=>pbrMat('concrete',{color:0xbfae94}), hpar:()=>pbrMat('concrete',{color:0xb3a184}),
  plazatop:()=>pbrMat('concrete',{color:0x9a8a76}),
  brick:()=>pbrMat('brick',{color:0xd8c8bc,normalScale:1.2}),
  grey:()=>pbrMat('concrete',{color:0xb8b8b4}), lgrey:()=>pbrMat('concrete',{color:0xd8d8d2}),
  marble:()=>pbrMat('marble',{rough:0.42,env:0.8}), marble2:()=>pbrMat('marble',{color:0xd8d2c6,rough:0.45,env:0.8}),
  marble3:()=>pbrMat('marble',{rough:0.42,env:0.8}),
  tileband:()=>pbrMat('tile',{rough:0.38,env:0.85,rx:3,ry:1}),
  shutter:()=>pbrMat('shutter',{metal:0.55,rough:0.72,env:0.8}),
  pshutter:()=>pbrMat('shutter',{metal:0.55,rough:0.72,env:0.8}),
  wood:()=>pbrMat('wood',{color:0xcbb59a}), dwood:()=>pbrMat('wood',{color:0x8a7460}),
  hdoorc:()=>pbrMat('wood',{color:0x7a5c42}), hdoorc2:()=>pbrMat('wood',{color:0x7a5c42}),
  rock:()=>pbrMat('rock',{color:0xd8c8b0,normalScale:1.35}), rock2:()=>pbrMat('rock',{color:0xc4b098,normalScale:1.35}),
  kameez:()=>pbrMat('fabric',{color:0xffffff,rx:2,ry:2,normalScale:0.5}),
  shalwar:()=>pbrMat('fabric',{color:0xf2eee4,rx:2,ry:2,normalScale:0.5}),
  canopy:()=>pbrMat('fabric',{color:0x8a2b2b,rx:3,ry:3,normalScale:0.6}),
  curtain:()=>pbrMat('fabric',{color:0xe8e0d0,rx:2,ry:2,normalScale:0.5}),
  glass:()=>glassMat(0x51788c), dglass:()=>glassMat(0x22384a),
  plazaglass:()=>glassMat(0x33566e), pwinglass:()=>glassMat(0x6d93a8),
  carbody:()=>paintMat(0xffffff), rickbody:()=>paintMat(0x0a7a3c), pickbody:()=>paintMat(0x2563eb),
  truckcab:()=>paintMat(0xdc2626), busbody:()=>paintMat(0x0e7a5c), planebody:()=>paintMat(0xf4f6f8),
  helibody:()=>paintMat(0x14532d),
  chrome:()=>new THREE.MeshStandardMaterial({color:0xdfe5ea,roughness:0.16,metalness:1,envMapIntensity:1.5}),
  gold:()=>new THREE.MeshStandardMaterial({color:0xc9a227,roughness:0.3,metalness:1,envMapIntensity:1.3}),
  tyre:()=>new THREE.MeshStandardMaterial({color:0x17181a,roughness:0.96,envMapIntensity:0.25}),
  skin:()=>new THREE.MeshStandardMaterial({color:0xa9765a,roughness:0.58,envMapIntensity:0.35}),
  hair:()=>new THREE.MeshStandardMaterial({color:0x201812,roughness:0.82}),
  headlight:()=>new THREE.MeshStandardMaterial({color:0xfff3cf,roughness:0.25,emissive:0xffe9a8,emissiveIntensity:0.55}),
  taillight:()=>new THREE.MeshStandardMaterial({color:0x8f1414,roughness:0.3,emissive:0xb91c1c,emissiveIntensity:0.5}),
  leaf:()=>new THREE.MeshStandardMaterial({color:0x5d7f4c,roughness:1,envMapIntensity:0.3}),
  leaf2:()=>new THREE.MeshStandardMaterial({color:0x71945a,roughness:1,envMapIntensity:0.3}),
  leaf3:()=>new THREE.MeshStandardMaterial({color:0x4e7042,roughness:1,envMapIntensity:0.3}),
};
function overrideMaterials(model){
  model.traverse(o=>{
    if(!o.isMesh||!o.material) return;
    const nm=o.material.name;
    if(MAT_OVERRIDE[nm]){
      if(!_pbrCache[nm]){ _pbrCache[nm]=MAT_OVERRIDE[nm](); _pbrCache[nm].name=nm; }
      o.material=_pbrCache[nm];
    } else if(o.material.map){
      // truck-art / canopy-pattern etc: keep photo-ish map, tame saturation via colour
      o.material=o.material.clone(); o.material.color.set(0xd9d2c8);
      o.material.roughness=Math.max(o.material.roughness??0.7,0.55); o.material.envMapIntensity=0.5;
    } else if(o.material.color){
      const c=o.material.color.clone(), hsl={}; c.getHSL(hsl);
      c.setHSL(hsl.h, hsl.s*0.68, Math.min(hsl.l*0.94,0.82));
      o.material=o.material.clone(); o.material.color.copy(c);
      o.material.envMapIntensity=0.45;
    }
  });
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
  'rickbody','carbody','pickbody','truckcab','busbody','planebody','helibody','glass','dglass','plazaglass',
  'pwinglass','chrome','gold','tyre','skin','hair','headlight','taillight','leaf','leaf2','leaf3',
  'brick','grey','lgrey','marble','marble2','marble3','tileband','shutter','pshutter','wood','dwood',
  'rock','rock2','cream','sand','shoppar','hpar','plazatop','curtain','hdoorc','hdoorc2']);
const vcMaterial=new THREE.MeshStandardMaterial({vertexColors:true,roughness:0.86,metalness:0.03,envMapIntensity:0.42});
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
      const n=geo.attributes.position.count, col=new Float32Array(n*3), c=mat.color.clone();
      { const hsl={}; c.getHSL(hsl); c.setHSL(hsl.h,hsl.s*0.68,Math.min(hsl.l*0.94,0.82)); }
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
const TEMPLATES={};
function cloneModel(name){
  if(!TEMPLATES[name]){
    const inner = MODELS[name].clone(true);
    overrideMaterials(inner);
    inner.traverse(o=>{ if(o.isMesh){ o.castShadow=true; o.receiveShadow=true; } });
    mergeStatic(inner, KEEP[name]);
    inner.rotation.y=Math.PI;          // Blender front (+Y) arrives as -Z; flip to +Z
    const wrap=new THREE.Group(); wrap.add(inner);
    TEMPLATES[name]=wrap;
  }
  return TEMPLATES[name].clone(true);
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

// ---------- procedural realistic nature (mountains / trees / palms) ----------
function noise2(x,z){ return Math.sin(x*0.31+z*0.17)*0.45+Math.sin(x*0.83-z*0.41)*0.28
  +Math.sin((x+z)*1.7)*0.16+Math.sin(x*3.1+z*2.3)*0.11; }
let _mountainGeo=null,_mountainMat=null;
function makeMountain(){
  if(!_mountainGeo){
    const geo=new THREE.PlaneGeometry(150,150,56,56);
    const pos=geo.attributes.position;
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i), y=pos.getY(i), r=Math.hypot(x,y)/75;
      const fall=Math.max(0,1-r);
      const ridge=Math.pow(fall,1.55);
      const h=30*ridge*(0.82+0.34*noise2(x*0.55,y*0.55)) + 5.5*fall*Math.abs(noise2(x*1.4,y*1.4));
      pos.setZ(i,r>=1?-1.5:h);
    }
    geo.computeVertexNormals(); _mountainGeo=geo;
    _mountainMat=pbrMat('rock',{color:0xe0d0b6,rx:9,ry:9,normalScale:1.25,env:0.32});
  }
  const m=new THREE.Mesh(_mountainGeo,_mountainMat);
  m.rotation.x=-Math.PI/2; m.receiveShadow=true;
  const g=new THREE.Group(); g.add(m); return g;
}
const _treeVariants=[],_palmVariants=[];
let _leafMat=null,_leafMat2=null,_trunkMat=null;
function natureMats(){
  if(_leafMat) return;
  _leafMat=new THREE.MeshStandardMaterial({map:pbrTex('grass','d',2,2,true),color:0x74905e,roughness:1,flatShading:true,envMapIntensity:0.3});
  _leafMat2=new THREE.MeshStandardMaterial({map:pbrTex('grass','d',2,2,true),color:0x5f7f4e,roughness:1,flatShading:true,envMapIntensity:0.3,side:THREE.DoubleSide});
  _trunkMat=pbrMat('wood',{color:0x7d6752,rx:1,ry:3});
}
function makeTree(){
  natureMats();
  if(_treeVariants.length<5){
    const folGeos=[];
    const blobs=[[0,4.6,0,2.15],[1.35,3.9,0.4,1.5],[-1.3,4.05,-0.3,1.45],[0.5,5.55,-0.5,1.55],
                 [-0.55,5.35,0.65,1.4],[0.15,3.55,1.15,1.25],[-0.2,3.6,-1.2,1.2]];
    for(const [x,y,z,r] of blobs){
      const g=new THREE.IcosahedronGeometry(r,1);
      const pp=g.attributes.position, v=new THREE.Vector3();
      for(let i=0;i<pp.count;i++){ v.fromBufferAttribute(pp,i);
        const n=1+0.20*noise2(v.x*2.1+x*3,v.y*2.3+v.z*1.7);
        pp.setXYZ(i,v.x*n,v.y*n*0.86,v.z*n); }
      g.computeVertexNormals(); g.translate(x+rand(-0.25,0.25),y+rand(-0.2,0.2),z+rand(-0.25,0.25));
      folGeos.push(g);
    }
    const fol=new THREE.Mesh(BufferGeometryUtils.mergeGeometries(folGeos,false),_leafMat);
    fol.castShadow=true; fol.receiveShadow=true;
    const trunkGeos=[];
    const t1=new THREE.CylinderGeometry(0.17,0.30,3.4,8); t1.translate(0,1.7,0); trunkGeos.push(t1);
    for(const a of [0.6,2.4,4.2]){
      const br=new THREE.CylinderGeometry(0.07,0.13,1.9,6);
      br.translate(0,0.95,0); br.rotateZ(0.62); br.rotateY(a); br.translate(0,2.9,0); trunkGeos.push(br);
    }
    const trunk=new THREE.Mesh(BufferGeometryUtils.mergeGeometries(trunkGeos,false),_trunkMat);
    trunk.castShadow=true;
    const grp=new THREE.Group(); grp.add(trunk,fol); _treeVariants.push(grp);
    return grp.clone(true);
  }
  return pick(_treeVariants).clone(true);
}
function makePalm(){
  natureMats();
  if(_palmVariants.length<4){
    const trunkGeos=[]; let x=0;
    for(let i=0;i<6;i++){
      const seg=new THREE.CylinderGeometry(0.15-i*0.012,0.19-i*0.012,1.25,8);
      seg.translate(x,0.62+i*1.16,0); trunkGeos.push(seg); x+=0.14;
    }
    const trunk=new THREE.Mesh(BufferGeometryUtils.mergeGeometries(trunkGeos,false),_trunkMat);
    trunk.castShadow=true;
    const frondGeos=[];
    for(let i=0;i<11;i++){
      const a=i/11*Math.PI*2+rand(-0.12,0.12);
      const g=new THREE.PlaneGeometry(0.62,3.5,1,6);
      const pp=g.attributes.position;
      for(let j=0;j<pp.count;j++){
        const yy=pp.getY(j), f=(yy+1.75)/3.5;
        pp.setX(j,pp.getX(j)*(1-f*0.82));
        pp.setZ(j,-Math.pow(f,2)*1.25);
      }
      g.computeVertexNormals();
      g.translate(0,1.75,0); g.rotateX(-1.08-rand(0,0.3)); g.rotateY(a);
      g.translate(x,7.0,0);
      frondGeos.push(g);
    }
    const fronds=new THREE.Mesh(BufferGeometryUtils.mergeGeometries(frondGeos,false),_leafMat2);
    fronds.castShadow=true;
    const grp=new THREE.Group(); grp.add(trunk,fronds); _palmVariants.push(grp);
    return grp.clone(true);
  }
  return pick(_palmVariants).clone(true);
}

function place(name,x,z,rotY=0,scale=1,collider=null){
  const m=name==='mountain'?makeMountain():name==='tree'?makeTree():name==='palm'?makePalm():cloneModel(name); m.position.set(x,0,z); m.rotation.y=rotY; m.scale.setScalar(scale);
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
  pbrMat('grass',{color:0xc2c69e,rx:190,ry:190,normalScale:0.7,env:0.3}));
ground.rotation.x=-Math.PI/2; ground.receiveShadow=true; scene.add(ground);

// roads
const roadMat=pbrMat('asphalt',{color:0xbcbcbc,rx:2,ry:86,normalScale:0.85,env:0.35});
const paveMat=pbrMat('concrete',{color:0xcac2b2,rx:3,ry:92,normalScale:0.8,env:0.32});
const dashMat=new THREE.MeshStandardMaterial({color:0xd9d2ba,roughness:0.9,envMapIntensity:0.3});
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
    pbrMat('grass',{color:0x9aa87c,rx:4,ry:4,env:0.3}));
  island.position.y=0.25; island.receiveShadow=true; scene.add(island);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(7.5,0.28,8,40),
    new THREE.MeshStandardMaterial({color:0xc9a227,roughness:0.75,envMapIntensity:0.4}));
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
 ['KOHAT GENERAL STORE','#0a5c36'],['MADINA CLOTH HOUSE','#7a1f3d'],['AZHAR MOBILE SHOP','#14467c'],
 ['HAJI NAAN SHOP','#8a4b08'],['AL MADINA HOTEL','#5b2a86'],['KHYBER TEA HOUSE','#0d6e6e'],
 ['PAKISTAN SPORTS','#14632e'],['NOORANI BOOK HOUSE','#6e3b12'],['SHAHEEN ELECTRIC','#283593'],
 ['GULAB SWEETS','#ad1457'],['KOHAT MEDICAL STORE','#00695c'],['RAHMAT JEWELLERS','#7a5c00'],
 ['FRONTIER SHOES','#4e342e'],['AL MAKKAH TRADERS','#1b5e20'],['CHINAR BAKERY','#bf360c'],
 ['WATAN TAILORS','#4527a0'],['IQBAL SUPER STORE','#006064'],['HAIDER AUTO PARTS','#37474f'],
 ['ZAMZAM COLD DRINKS','#0277bd'],['GULSHAN KABAB HOUSE','#827717']];
const shopBodyCols=[0xe2d4b8,0xd4bd9c,0xc2cbb6,0xdec39e,0xcfb6a8,0xdcc9a2,0xe6dbc2,0xd6c4ac];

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
  const plazas=[[-30,34,Math.PI,'KOHAT PLAZA'],[32,34,Math.PI,'AZHAR TECHNOLOGIES'],[-34,-118,Math.PI/2,'KHYBER PLAZA'],
                [120,-34,-Math.PI/2,'MADINA PLAZA'],[-120,36,Math.PI/2,'SHAHEEN PLAZA'],[36,118,0,'WATAN PLAZA']];
  for(const [x,z,r,nm] of plazas){
    const p=place('plaza',x,z,r,1,[5.8,4.8]);
    setSign(p,nm,'#0a3d24','#ffffff','KOHAT');
    recolor(p,'plazabody',pick([0xd8cbb2,0xcabfa8,0xd4c8bc]));
  }
  // --- mosque NW of chowk facing bazaar ---
  const mosque=place('mosque',-46,-54,0,1.12,[14.5,11]);
  // mosque sign board on gate arch
  const msb=new THREE.Mesh(new THREE.PlaneGeometry(9,1.7),
    new THREE.MeshStandardMaterial({map:makeSignTexture('JAMIA MASJID KOHAT','#0a5c36','#ffffff','ALLAH AKBAR'),roughness:0.6}));
  msb.position.set(-46,4.9,-54+12.4); scene.add(msb);
  const plazaFloor=new THREE.Mesh(new THREE.PlaneGeometry(38,30),
    pbrMat('concrete',{color:0xdcd2bc,rx:10,ry:8,env:0.5}));
  plazaFloor.rotation.x=-Math.PI/2; plazaFloor.position.set(-46,0.04,-32);
  plazaFloor.receiveShadow=true; scene.add(plazaFloor);
  const path=new THREE.Mesh(new THREE.PlaneGeometry(7,14),
    pbrMat('concrete',{color:0xcabfa8,rx:2,ry:4,env:0.35}));
  path.rotation.x=-Math.PI/2; path.position.set(-46,0.05,-11); path.receiveShadow=true; scene.add(path);
  place('flagpole',-29,-38,0,0.85); addFlag(-27.55,8.1,-38,0.95,0.3);
  place('flagpole',-63,-38,0,0.85); addFlag(-61.55,8.1,-38,0.95,-0.2);
  // chowk big flag
  place('flagpole',0,0,0,1.9); addFlag(3.1,18.2,0,2.0,0.25);
  for(let i=0;i<10;i++){ const a=i/10*Math.PI*2;
    place('tree',Math.cos(a)*6.2,Math.sin(a)*6.2,rand(0,3),0.55); }
  // --- residential SE + S ---
  const houseCols=[0xe4d6ba,0xd6c09e,0xc8d2c2,0xdec2b2,0xc2d0da,0xe8d6ae];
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
  setSign(pump,'KOHAT PETROL PUMP','#0a5c36','#ffffff','PSO');
  // welcome arch west entrance
  buildWelcomeArch(-168,0,Math.PI/2,'WELCOME TO KOHAT','KPK • PAKISTAN');
  buildWelcomeArch(0,168,0,'TOGH BALA','KOHAT • KPK');
  // signposts
  const signs=[[-20,-9.5,0.4,'TANDA DAM','KOHAT TUNNEL'],[27,10.5,Math.PI+0.3,'BAZAAR','JAMIA MASJID'],
               [-9.5,120,1.2,'TOGH BALA','KOHAT CITY'],[150,-9.5,-0.4,'KOHAT TUNNEL','PESHAWAR']];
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
  buildBazaarDetail(); buildDam(); buildTunnelArea(); buildFields(); buildMountains(); buildDistantCity(); buildGroundPatches();
}



function facadeTexture(){
  const c=document.createElement('canvas'); c.width=256; c.height=256; const g=c.getContext('2d');
  g.fillStyle='#cbbfa8'; g.fillRect(0,0,256,256);
  for(let i=0;i<2600;i++){ g.fillStyle=`rgba(${90+Math.random()*70|0},${78+Math.random()*55|0},${58+Math.random()*40|0},0.14)`;
    g.fillRect(Math.random()*256,Math.random()*256,3,3); }
  for(let y=0;y<6;y++) for(let x=0;x<5;x++){
    const lit=Math.random()<0.16;
    g.fillStyle=lit?'#8a97a2':'#2e3d47'; g.fillRect(16+x*48,16+y*42,30,28);
    g.fillStyle='rgba(255,255,255,0.20)'; g.fillRect(16+x*48,16+y*42,30,7);
    g.strokeStyle='rgba(70,58,44,0.75)'; g.lineWidth=2; g.strokeRect(16+x*48,16+y*42,30,28);
  }
  const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace;
  t.wrapS=t.wrapT=THREE.RepeatWrapping; return t;
}
function buildDistantCity(){
  const ft=facadeTexture();
  const mats=[0xd8cbb4,0xcabda6,0xe0d4bc,0xc2b49e].map(col=>
    new THREE.MeshStandardMaterial({map:ft,color:col,roughness:0.94,envMapIntensity:0.35}));
  for(let i=0;i<64;i++){
    const a=i/64*Math.PI*2+rand(-0.03,0.03), r=rand(315,385);
    const x=Math.cos(a)*r, z=Math.sin(a)*r;
    if(Math.hypot(x-LAKE.x,z-LAKE.z)<120) continue;
    const w=rand(16,30), h=rand(14,42), d=rand(14,24);
    const b=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),pick(mats));
    b.position.set(x,h/2-1,z); b.rotation.y=-a+rand(-0.25,0.25);
    scene.add(b);
  }
}
function buildGroundPatches(){
  const dirt=pbrMat('dirt',{color:0xbfae92,rx:7,ry:7,env:0.28});
  const dry=pbrMat('grass',{color:0xb4ac82,rx:8,ry:8,env:0.28});
  for(let i=0;i<46;i++){
    const x=rand(-300,300), z=rand(-300,300);
    if(Math.abs(x)<19||Math.abs(z)<19) continue;
    if(Math.hypot(x-LAKE.x,z-LAKE.z)<112) continue;
    const r=rand(9,26);
    const m=new THREE.Mesh(new THREE.CircleGeometry(r,22),Math.random()<0.55?dirt:dry);
    m.rotation.x=-Math.PI/2; m.rotation.z=rand(0,6.3);
    m.position.set(x,0.025,z); m.scale.y=rand(0.55,0.9); m.receiveShadow=true;
    scene.add(m);
  }
}

// ---------- bazaar detail: electric poles, wires, bunting, posters ----------
function buildBazaarDetail(){
  const poleMat=pbrMat('wood',{color:0x6e5c4c,rx:1,ry:4});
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
  const posterTexts=[['PUBLIC JALSA','#7a1f3d'],['ADMISSIONS OPEN','#14467c'],['KOHAT MELA','#8a4b08'],
                     ['CRICKET TOURNAMENT','#14532d'],['NEW SHOP','#5b2a86'],['MOBILE REPAIR','#00695c']];
  let pi=0;
  for(let x=-104;x<=104;x+=16){
    if(Math.abs(x)<22) continue;
    const side=(pi%2)?1:-1;
    const [txt,bg]=posterTexts[pi++%posterTexts.length];
    const poster=new THREE.Mesh(new THREE.PlaneGeometry(1.7,2.3),
      new THREE.MeshStandardMaterial({map:makeSignTexture(txt,bg,'#ffffff','KOHAT'),roughness:0.9}));
    poster.position.set(x+rand(-2,2),2.1,side*10.32);
    poster.rotation.y=side<0?0:Math.PI; poster.rotation.z=rand(-0.03,0.03);
    scene.add(poster);
  }
}

function buildWelcomeArch(x,z,rotY,text,sub){
  const grp=new THREE.Group(); grp.position.set(x,0,z); grp.rotation.y=rotY;
  const pillarMat=pbrMat('plaster',{color:0xe9dfca,rx:1,ry:3});
  const greenMat=paintMat(0x0c5c36);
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
  waterMat=new THREE.MeshStandardMaterial({map:wt,color:0x648b96,transparent:true,opacity:0.96,roughness:0.05,metalness:0.0,envMapIntensity:1.5,
    normalMap:pbrTex('rock','n',9,9),normalScale:new THREE.Vector2(0.16,0.16)});
  const water=new THREE.Mesh(new THREE.CircleGeometry(1,48),waterMat);
  water.rotation.x=-Math.PI/2; water.position.set(LAKE.x,0.32,LAKE.z);
  water.scale.set(LAKE.rx,LAKE.rz,1); water.receiveShadow=true; scene.add(water);
  // sandy shore ring
  const shore=new THREE.Mesh(new THREE.RingGeometry(0.97,1.09,48),
    pbrMat('dirt',{color:0xcbb691,rx:26,ry:26,env:0.3}));
  shore.rotation.x=-Math.PI/2; shore.position.set(LAKE.x,0.16,LAKE.z);
  shore.scale.set(LAKE.rx,LAKE.rz,1); shore.receiveShadow=true; scene.add(shore);
  // dam wall on SE shore
  const dam=place('dam',-148,-150,Math.PI*0.78,1.05,[26,3]);
  const dsb=new THREE.Mesh(new THREE.PlaneGeometry(13,2.1),
    new THREE.MeshStandardMaterial({map:makeSignTexture('TANDA DAM','#0a5c36','#ffffff','KOHAT'),roughness:0.6}));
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
  setSign(t,'KOHAT TUNNEL','#0a5c36','#ffffff','KPK • PAKISTAN');
  addFlag(262,13.5,-9.5,1.0,0.2); addFlag(262,13.5,9.5,1.0,-0.2);
  for(let i=0;i<14;i++) place('tree',rand(225,258),pick([-1,1])*rand(16,55),rand(0,6),rand(0.9,1.4));
}

function buildFields(){
  const cols=[0x7d9160,0x8ba068,0xa9ad74,0xc2b183,0x6f8a58];
  for(let i=0;i<26;i++){
    const x=-300+ (i%6)*52+rand(-6,6), z=185+Math.floor(i/6)*46+rand(-5,5);
    if(Math.abs(x)<24) continue;
    const f=new THREE.Mesh(new THREE.PlaneGeometry(rand(38,50),rand(32,44)),
      pbrMat(Math.random()<0.3?'dirt':'grass',{color:pick(cols),rx:9,ry:9,env:0.28}));
    f.rotation.x=-Math.PI/2; f.position.set(x,0.03,z); f.receiveShadow=true; scene.add(f);
    for(let j=0;j<4;j++) place('tree',x+rand(-20,20),z+rand(-16,16),rand(0,6),rand(0.8,1.2));
  }
  for(let i=0;i<14;i++){
    const x=190+(i%4)*48, z=180+Math.floor(i/4)*48;
    const f=new THREE.Mesh(new THREE.PlaneGeometry(42,40),
      pbrMat(Math.random()<0.3?'dirt':'grass',{color:pick(cols),rx:9,ry:9,env:0.28}));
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
  for(let i=0;i<44;i++){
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
  rickshaw:{maxSpeed:21,accel:11,turn:1.9,radius:1.25,seatY:0,camDist:8.5,camH:3.6,name:'Rickshaw'},
  car:{maxSpeed:34,accel:15,turn:1.55,radius:1.5,seatY:0,camDist:10,camH:4,name:'Car'},
  pickup:{maxSpeed:29,accel:13,turn:1.4,radius:1.7,seatY:0,camDist:11,camH:4.4,name:'Pickup'},
  truck:{maxSpeed:24,accel:9,turn:1.05,radius:2.6,seatY:0,camDist:15,camH:6,name:'Truck'},
  bus:{maxSpeed:26,accel:10,turn:1.1,radius:2.7,seatY:0,camDist:16,camH:6.2,name:'Bus'}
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
  // traffic (AI loops, busy both directions)
  const trafficDefs=[['car',0xc0c6cc],['rickshaw',0x0a7a3c],['car',0x334155],['pickup',0x2563eb],
                     ['rickshaw',0xd97706],['car',0x7f1d1d],['bus',null],['car',0xe2e8f0],
                     ['rickshaw',0xb91c1c],['car',0x0f766e],['truck',0xdc2626],['car',0xfacc15],
                     ['rickshaw',0x1d4ed8],['pickup',0xea580c],['car',0xffffff],['bus',null],
                     ['car',0x64748b],['rickshaw',0x15803d],['car',0x991b1b],['truck',0x0a7a3c],
                     ['car',0x1e3a8a],['rickshaw',0xd97706],['pickup',0x15803d],['car',0xd6d3cd],
                     ['bus',null],['car',0x374151]];
  trafficDefs.forEach(([type,col],i)=>{
    const colors= type==='car'?{carbody:col}: type==='rickshaw'?{rickbody:col}:
                  type==='pickup'?{pickbody:col}: type==='truck'?{truckcab:col}:{};
    const v=addVehicle(type,0,0,0,colors);
    v.traffic=true; v.route=i%3; v.routeT=(i*0.618)%1; v.routeSpeed=rand(8,13);
    if(type==='bus'||type==='truck') v.routeSpeed=rand(6.5,9);
  });
}
// rectangular traffic route: main road + side roads (right-hand-ish lanes)
const ROUTES=[
  [[-190,-4.2],[190,-4.2],[196,0],[190,4.2],[-190,4.2],[-196,0]],          // main bazaar road
  [[-4.2,190],[-4.2,-190],[0,-196],[4.2,-190],[4.2,190],[0,196]],          // north-south road
  [[-130,-125.8],[130,-125.8],[134.2,-130],[134.2,130],[130,134.2],[-130,134.2],[-134.2,130],[-134.2,-130]] // ring
];
function routePoint(route,t){
  const pts=ROUTES[route]; let total=0; const segs=[];
  for(let i=0;i<pts.length;i++){ const a=pts[i],b=pts[(i+1)%pts.length];
    const l=Math.hypot(b[0]-a[0],b[1]-a[1]); segs.push(l); total+=l; }
  let d=((t%1)+1)%1*total;
  for(let i=0;i<pts.length;i++){ if(d<=segs[i]){ const a=pts[i],b=pts[(i+1)%pts.length];
      const f=segs[i]?d/segs[i]:0;
      return {x:a[0]+(b[0]-a[0])*f, z:a[1]+(b[1]-a[1])*f, heading:Math.atan2(b[0]-a[0],b[1]-a[1]), len:total}; }
    d-=segs[i]; }
  return {x:0,z:0,heading:0,len:total};
}
function updateTraffic(dt){
  for(const v of vehicles){ if(!v.traffic) continue;
    // slow down if player vehicle ahead
    let sp=v.routeSpeed;
    if(player.vehicle){ const dx=player.vehicle.model.position.x-v.model.position.x;
      const dz=player.vehicle.model.position.z-v.model.position.z;
      if(dx*dx+dz*dz<170) sp=Math.min(sp,Math.abs(player.vehicle.speed)+1.5); }
    const p0=routePoint(v.route,v.routeT);
    v.routeT += sp*dt/p0.len; v.speed=sp;
    const p=routePoint(v.route,v.routeT);
    v.model.position.set(p.x,0,p.z);
    let dh=p.heading-v.heading; while(dh>Math.PI)dh-=Math.PI*2; while(dh<-Math.PI)dh+=Math.PI*2;
    v.heading+=dh*Math.min(1,dt*3.2); v.model.rotation.y=v.heading;
    spinWheels(v,dt);
    if(audioCtx&&soundOn&&Math.random()<dt*0.012){
      const d=v.model.position.distanceTo(player.pos);
      if(d<60) horn(d,THREE.MathUtils.clamp((v.model.position.x-player.pos.x)/45,-0.8,0.8),v.type==='rickshaw'?'rickshaw':'car');
    }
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
  if(e.code==='KeyH') horn(0,0,player.vehicle&&player.vehicle.type==='rickshaw'?'rickshaw':'car');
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

// ---------- audio: full generated soundscape (WebAudio, no files) ----------
let audioCtx=null, masterGain=null, soundOn=true, volume=0.9;
let engOsc=null, engOsc2=null, engGain=null, engFilter=null, engLFO=null, engLFOGain=null;
let windGain=null, trafficGain=null, bazaarGain=null, heliGain=null, planeGain=null, brakeGain=null;
let noiseBuf=null, birdTimer=2, passTimer=5, stepAcc=0, audioStarted=false;
function makeNoise(ctx){
  const len=ctx.sampleRate*2, buf=ctx.createBuffer(1,len,ctx.sampleRate), d=buf.getChannelData(0);
  let last=0;
  for(let i=0;i<len;i++){ const w=Math.random()*2-1; last=(last+0.02*w)/1.02; d[i]=(last*3.2+w*0.35)*0.7; }
  return buf;
}
function noiseLoop(filterType,freq,q,gainVal){
  const src=audioCtx.createBufferSource(); src.buffer=noiseBuf; src.loop=true;
  const f=audioCtx.createBiquadFilter(); f.type=filterType; f.frequency.value=freq; f.Q.value=q;
  const g=audioCtx.createGain(); g.gain.value=gainVal;
  src.connect(f).connect(g).connect(masterGain); src.start();
  return {src,f,g};
}
function initAudio(){
  if(audioCtx){ if(audioCtx.state==='suspended') audioCtx.resume(); return; }
  try{
    audioCtx=new (window.AudioContext||window.webkitAudioContext)();
    const comp=audioCtx.createDynamicsCompressor();
    comp.threshold.value=-18; comp.ratio.value=6;
    masterGain=audioCtx.createGain(); masterGain.gain.value=soundOn?volume:0;
    masterGain.connect(comp).connect(audioCtx.destination);
    noiseBuf=makeNoise(audioCtx);
    // wind
    const wind=noiseLoop('bandpass',420,0.45,0.016); windGain=wind.g;
    const wlfo=audioCtx.createOscillator(); wlfo.frequency.value=0.09;
    const wlg=audioCtx.createGain(); wlg.gain.value=0.008;
    wlfo.connect(wlg).connect(windGain.gain); wlfo.start();
    // distant traffic rumble + bazaar murmur
    trafficGain=noiseLoop('lowpass',240,0.6,0.02).g;
    bazaarGain=noiseLoop('bandpass',640,0.55,0.0).g;
    // helicopter chop (AM noise) + plane jet wash
    const heliN=noiseLoop('bandpass',300,1.1,0.0); heliGain=heliN.g;
    const chop=audioCtx.createOscillator(); chop.frequency.value=13;
    const chopG=audioCtx.createGain(); chopG.gain.value=0;
    chop.connect(chopG).connect(heliGain.gain); chop.start();
    heliGain._chop=chopG;
    planeGain=noiseLoop('bandpass',900,0.4,0.0).g;
    // brake squeal
    brakeGain=noiseLoop('bandpass',2600,9,0.0).g;
    // engine: saw + sub square through lowpass, putt-putt AM for rickshaw
    engOsc=audioCtx.createOscillator(); engOsc.type='sawtooth'; engOsc.frequency.value=52;
    engOsc2=audioCtx.createOscillator(); engOsc2.type='square'; engOsc2.frequency.value=26;
    engFilter=audioCtx.createBiquadFilter(); engFilter.type='lowpass'; engFilter.frequency.value=520; engFilter.Q.value=2.2;
    engGain=audioCtx.createGain(); engGain.gain.value=0;
    const sub=audioCtx.createGain(); sub.gain.value=0.55;
    engOsc.connect(engFilter); engOsc2.connect(sub).connect(engFilter);
    engFilter.connect(engGain).connect(masterGain);
    engLFO=audioCtx.createOscillator(); engLFO.frequency.value=9;
    engLFOGain=audioCtx.createGain(); engLFOGain.gain.value=0;
    engLFO.connect(engLFOGain).connect(engGain.gain);
    engOsc.start(); engOsc2.start(); engLFO.start();
    audioStarted=true;
    if(audioCtx.state==='suspended') audioCtx.resume();
  }catch(e){ console.warn('audio failed',e); }
}
function panNode(x){
  if(audioCtx.createStereoPanner){ const p=audioCtx.createStereoPanner();
    p.pan.value=THREE.MathUtils.clamp(x,-0.85,0.85); p.connect(masterGain); return p; }
  return masterGain;
}
function horn(dist=0,pan=0,type='car'){
  if(!audioCtx||!soundOn) return;
  const t=audioCtx.currentTime;
  const vol=0.16/(1+dist*0.055);
  const base=type==='rickshaw'?523:370;
  for(const f of [base,base*1.26]){
    const o=audioCtx.createOscillator(), g=audioCtx.createGain();
    o.type='square'; o.frequency.value=f;
    g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(vol,t+0.02);
    g.gain.setValueAtTime(vol,t+0.30); g.gain.exponentialRampToValueAtTime(0.001,t+0.48);
    o.connect(g).connect(panNode(pan)); o.start(t); o.stop(t+0.52);
  }
}
function birdChirp(){
  if(!audioCtx||!soundOn) return;
  const t=audioCtx.currentTime, pan=rand(-0.8,0.8), f0=rand(2400,3900), n=2+(Math.random()*3|0);
  for(let i=0;i<n;i++){
    const o=audioCtx.createOscillator(), g=audioCtx.createGain(), st=t+i*0.17;
    o.type='sine'; o.frequency.setValueAtTime(f0,st);
    o.frequency.exponentialRampToValueAtTime(f0*rand(1.18,1.42),st+0.07);
    o.frequency.exponentialRampToValueAtTime(f0*0.92,st+0.13);
    g.gain.setValueAtTime(0,st); g.gain.linearRampToValueAtTime(0.028,st+0.025);
    g.gain.exponentialRampToValueAtTime(0.001,st+0.15);
    o.connect(g).connect(panNode(pan)); o.start(st); o.stop(st+0.17);
  }
}
function passBy(panDir=1){
  if(!audioCtx||!soundOn) return;
  const t=audioCtx.currentTime, dur=rand(1.8,2.8);
  const src=audioCtx.createBufferSource(); src.buffer=noiseBuf; src.loop=true;
  const f=audioCtx.createBiquadFilter(); f.type='bandpass'; f.Q.value=1.3;
  f.frequency.setValueAtTime(380,t); f.frequency.linearRampToValueAtTime(1150,t+dur*0.45);
  f.frequency.linearRampToValueAtTime(300,t+dur);
  const g=audioCtx.createGain();
  g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(0.055,t+dur*0.45);
  g.gain.linearRampToValueAtTime(0.001,t+dur);
  let dest=masterGain;
  if(audioCtx.createStereoPanner){ const p=audioCtx.createStereoPanner();
    p.pan.setValueAtTime(-0.8*panDir,t); p.pan.linearRampToValueAtTime(0.8*panDir,t+dur);
    p.connect(masterGain); dest=p; }
  src.connect(f).connect(g).connect(dest); src.start(t); src.stop(t+dur+0.1);
}
function footstep(run=false){
  if(!audioCtx||!soundOn) return;
  const t=audioCtx.currentTime;
  const src=audioCtx.createBufferSource(); src.buffer=noiseBuf;
  src.playbackRate.value=rand(0.8,1.15);
  const f=audioCtx.createBiquadFilter(); f.type='lowpass'; f.frequency.value=run?520:400;
  const g=audioCtx.createGain();
  g.gain.setValueAtTime(run?0.075:0.05,t); g.gain.exponentialRampToValueAtTime(0.001,t+0.11);
  src.connect(f).connect(g).connect(masterGain); src.start(t,rand(0,1.4)); src.stop(t+0.13);
}
function doorSound(open=false){
  if(!audioCtx||!soundOn) return;
  const t=audioCtx.currentTime;
  const src=audioCtx.createBufferSource(); src.buffer=noiseBuf;
  const f=audioCtx.createBiquadFilter(); f.type='lowpass'; f.frequency.value=open?900:340;
  const g=audioCtx.createGain();
  g.gain.setValueAtTime(0.16,t); g.gain.exponentialRampToValueAtTime(0.001,t+(open?0.14:0.24));
  src.connect(f).connect(g).connect(masterGain); src.start(t,rand(0,1)); src.stop(t+0.3);
  const o=audioCtx.createOscillator(), og=audioCtx.createGain();
  o.type='sine'; o.frequency.setValueAtTime(open?210:96,t);
  o.frequency.exponentialRampToValueAtTime(58,t+0.16);
  og.gain.setValueAtTime(0.10,t); og.gain.exponentialRampToValueAtTime(0.001,t+0.2);
  o.connect(og).connect(masterGain); o.start(t); o.stop(t+0.22);
}
function bumpSound(strength=1){
  if(!audioCtx||!soundOn) return;
  const t=audioCtx.currentTime;
  const o=audioCtx.createOscillator(), g=audioCtx.createGain();
  o.type='sine'; o.frequency.setValueAtTime(88,t); o.frequency.exponentialRampToValueAtTime(44,t+0.22);
  g.gain.setValueAtTime(0.16*strength,t); g.gain.exponentialRampToValueAtTime(0.001,t+0.28);
  o.connect(g).connect(masterGain); o.start(t); o.stop(t+0.3);
}
const ENG={rickshaw:{idle:46,rev:7.5,gain:0.075,cut:640,putt:1},car:{idle:58,rev:6.2,gain:0.055,cut:780,putt:0},
  pickup:{idle:50,rev:5.6,gain:0.065,cut:640,putt:0.25},truck:{idle:42,rev:4.4,gain:0.08,cut:480,putt:0.4},
  bus:{idle:44,rev:4.6,gain:0.075,cut:500,putt:0.35}};
function updateAudio(dt=0.016){
  if(!audioCtx) return;
  const t=audioCtx.currentTime, v=player.vehicle;
  // engine
  if(v&&soundOn){
    const e=ENG[v.type]||ENG.car, sp=Math.abs(v.speed), frac=sp/v.def.maxSpeed;
    const throttle=(keys.KeyW||keys.ArrowUp||touchBtn.gas)?1:0;
    engOsc.frequency.setTargetAtTime(e.idle+sp*e.rev+throttle*14,t,0.07);
    engOsc2.frequency.setTargetAtTime((e.idle+sp*e.rev)/2,t,0.07);
    engFilter.frequency.setTargetAtTime(e.cut+frac*1500+throttle*500,t,0.09);
    engGain.gain.setTargetAtTime(e.gain*(0.55+frac*0.85+throttle*0.35),t,0.09);
    engLFO.frequency.setTargetAtTime(7+sp*0.85,t,0.1);
    engLFOGain.gain.setTargetAtTime(e.putt*e.gain*0.5,t,0.1);
    // brake squeal
    const braking=(keys.Space||keys.KeyS||keys.ArrowDown||touchBtn.brake)&&v.speed>7;
    brakeGain.gain.setTargetAtTime(braking?0.022:0,t,0.05);
  } else {
    engGain.gain.setTargetAtTime(0,t,0.12); engLFOGain.gain.setTargetAtTime(0,t,0.12);
    brakeGain.gain.setTargetAtTime(0,t,0.05);
  }
  if(!soundOn) return;
  // ambience by place
  const pk=placeKey();
  const bazaarAmt=(pk==='bazaar'||pk==='chowk'||pk==='mosque')?0.030:0.007;
  bazaarGain.gain.setTargetAtTime(bazaarAmt,t,0.8);
  let nearest=1e9;
  for(const veh of vehicles){ if(!veh.traffic) continue;
    const d=veh.model.position.distanceTo(player.pos); if(d<nearest) nearest=d; }
  trafficGain.gain.setTargetAtTime(0.012+0.05/(1+nearest*0.06),t,0.5);
  // helicopter / plane by distance
  if(heli){ const d=heli.position.distanceTo(player.pos);
    const g=0.11/(1+d*0.045);
    heliGain.gain.setTargetAtTime(g*0.55,t,0.4);
    if(heliGain._chop) heliGain._chop.gain.setTargetAtTime(g*0.5,t,0.4); }
  if(plane){ const d=plane.position.distanceTo(player.pos);
    planeGain.gain.setTargetAtTime(0.05/(1+d*0.02),t,0.8); }
  // birds + passing vehicles
  birdTimer-=dt; if(birdTimer<=0){ birdChirp(); birdTimer=rand(2.2,6.5); }
  passTimer-=dt; if(passTimer<=0){ if(nearest<70) passBy(Math.random()<0.5?1:-1); passTimer=rand(4,9); }
  // footsteps
  if(!v&&player.speed>0.6){
    stepAcc+=player.speed*dt;
    const stride=player.speed>5?2.5:1.85;
    if(stepAcc>stride){ stepAcc=0; footstep(player.speed>5); }
  }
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
    player.ch.model.visible=true; doorSound(false);
    toast('You got out');
  } else {
    const v=nearestVehicle(); if(!v) return;
    player.vehicle=v; player.ch.model.visible=false;
    player.camYaw=v.heading+Math.PI;
    toast('Now driving: '+v.def.name);
    doorSound(true); horn(0,0,v.type==='rickshaw'?'rickshaw':'car');
  }
  refreshTouchUI();
}
function cycleCam(){ player.camMode=(player.camMode+1)%3;
  toast(['Close camera','Far camera','High camera'][player.camMode]); }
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
    if(before.distanceTo(p)>0.02){ if(Math.abs(v.speed)>3) bumpSound(Math.min(1,Math.abs(v.speed)/14)); v.speed*=0.55; } // bump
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
  sun.position.set(focus.x+150,260,focus.z-120);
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
  $('soundBtn').textContent=soundOn?'🔊':'🔇';
  if(soundOn)initAudio();
  if(masterGain) masterGain.gain.setTargetAtTime(soundOn?volume:0,audioCtx.currentTime,0.05); });
const volSlider=$('volSlider');
if(volSlider) volSlider.addEventListener('input',()=>{ volume=volSlider.value/100;
  if(volume>0&&!soundOn){ soundOn=true; $('soundBtn').textContent='🔊'; initAudio(); }
  if(masterGain) masterGain.gain.setTargetAtTime(soundOn?volume:0,audioCtx.currentTime,0.03); });
addEventListener('pointerdown',()=>{ if(started) initAudio(); },{passive:true});


// ---------- environment animation ----------
function updateEnvironment(dt,t){
  if(waterMat) { waterMat.map.offset.x=t*0.008; waterMat.map.offset.y=t*0.005;
    if(waterMat.normalMap){ waterMat.normalMap.offset.x=t*0.012; waterMat.normalMap.offset.y=-t*0.007; } }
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
    updateAircraft(dt); updateEnvironment(dt,elapsed); updateAudio(dt);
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
    sun.position.set(150,260,-120); sun.target.position.set(0,0,0);
  }
  if(started&&!paused) updateCamera(dt);
  frame++;
  renderer.render(scene,camera);
}
addEventListener('resize',()=>{ camera.aspect=innerWidth/innerHeight;
  camera.updateProjectionMatrix(); renderer.setSize(innerWidth,innerHeight); });

// ---------- boot ----------
async function boot(){
  
  await loadAssets(f=>{ $('loadfill').style.width=Math.round(f*88)+'%'; }); 
  buildCity(); $('loadfill').style.width='94%';
  buildNPCs(); buildVehicles(); buildAircraft(); buildPlayer(); 
  $('loadfill').style.width='100%';
  // screenshot / test hooks
  const shot=params.get('shot');
  if(shot) applyShot(shot);
  if(params.get('auto')==='1'||shot){ startGame(); }
  else { $('loadText').textContent='Kohat is ready! Bazaar, Mosque, Tanda Dam, Tunnel — roam anywhere';
    $('startBtn').style.display='block'; }
  window.__game={player,vehicles,npcs,scene,camera,renderer,THREE,
    get started(){return started;}, toggleVehicle, nearestVehicle, horn, initAudio,
    audioInfo:()=>({started:audioStarted,state:audioCtx?audioCtx.state:'none',soundOn,volume,
      master:masterGain?masterGain.gain.value:null,engine:engGain?engGain.gain.value:null})};
  loop();
}
function startGame(){
  if(started) return; started=true;
  $('loading').style.display='none'; $('hud').style.display='block';
  initAudio(); refreshTouchUI(); drawMinimap();
  camPos.set(player.pos.x+Math.sin(player.camYaw)*9,5,player.pos.z+Math.cos(player.camYaw)*9);
  toast('Welcome to Kohat! Drive the rickshaw nearby');
}
$('startBtn').addEventListener('click',startGame);

function applyShot(shot){
  const spots={
    chowk:{p:[10,0,10.5],h:Math.PI/2,yaw:Math.PI*1.5,pitch:0.32},
    bazaar:{p:[-56,0,1.5],h:Math.PI/2,yaw:Math.PI/2+Math.PI,pitch:0.27},
    mosque:{p:[-46,0,-18],h:Math.PI,yaw:0,pitch:0.17},
    dam:{p:[-146,0,-124],h:-2.5,yaw:0.64,pitch:0.3},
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
  $('loadText').textContent='Error: '+err.message; });
