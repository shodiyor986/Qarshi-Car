/* Qarshi Car — OSM asosidagi 3D open-world boshlang'ich versiya.
   Xarita: OpenStreetMap. Kredit: © OpenStreetMap contributors (ODbL).
   Eslatma: bu versiyada hududning tashqi qutisi vaqtinchalik o'yin chegarasi;
   skrinshotdagi uzilgan qora chiziqlar yakuniy yopiq poligon emas. */
(() => {
'use strict';
const $=id=>document.getElementById(id), clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const SAVE='qarshi-car-v2';
const B={south:38.70,west:65.55,north:39.18,east:66.45};
const MID={lat:(B.south+B.north)/2,lon:(B.west+B.east)/2};
const METER=111320, COS=Math.cos(MID.lat*Math.PI/180);
const toXZ=(lat,lon)=>({x:(lon-MID.lon)*METER*COS,z:-(lat-MID.lat)*METER});
const state=(()=>{try{return JSON.parse(localStorage.getItem(SAVE))||{money:25000,owned:['damas'],car:'damas',fuel:100}}catch{return{money:25000,owned:['damas'],car:'damas',fuel:100}}})();
const cars=[
{id:'damas',name:'Damas',price:0,max:105,acc:19,color:0xe8e8e8},
{id:'matiz',name:'Matiz',price:18000,max:125,acc:23,color:0x40a4db},
{id:'nexia',name:'Nexia 3',price:42000,max:155,acc:27,color:0x263f70},
{id:'lacetti',name:'Lacetti',price:65000,max:165,acc:29,color:0x25282d},
{id:'gentra',name:'Gentra',price:85000,max:175,acc:31,color:0x9b2525},
{id:'cobalt',name:'Cobalt',price:105000,max:185,acc:33,color:0xc6cbd0},
{id:'tracker',name:'Tracker',price:175000,max:180,acc:28,color:0x315f45}
];
let scene,camera,renderer,car,carBody,followCam=true,keys={},speed=0,heading=0,fuel=state.fuel||100;
let roads=[],roadMeshes=[],buildings=[],job=null,jobMarker=null,salonPos=null,last=performance.now(),toastTimer=0,lastMini=0;
const roadData=[],buildingData=[],waterData=[];
const save=()=>{state.fuel=fuel;localStorage.setItem(SAVE,JSON.stringify(state));};
function toast(s){$('toast').textContent=s;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),2600)}
function ui(){ $('money').textContent=Math.round(state.money).toLocaleString('uz-UZ');$('carName').textContent=cars.find(c=>c.id===state.car)?.name||'Damas';$('fuel').textContent=Math.round(fuel); }
function mat(color,roughness=1){return new THREE.MeshStandardMaterial({color,roughness})}
const groundMat=mat(0xb9b18a),asphalt=mat(0x44494d),buildingMat=mat(0xd9cdb8),waterMat=new THREE.MeshStandardMaterial({color:0x3989a8,roughness:.25,transparent:true,opacity:.85});
function init(){
 scene=new THREE.Scene();scene.background=new THREE.Color(0xa9c9dc);scene.fog=new THREE.Fog(0xa9c9dc,1500,7000);
 camera=new THREE.PerspectiveCamera(65,innerWidth/innerHeight,.1,18000);
 renderer=new THREE.WebGLRenderer({antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));renderer.setSize(innerWidth,innerHeight);renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;document.body.prepend(renderer.domElement);
 scene.add(new THREE.HemisphereLight(0xffffff,0x65704c,1.5));
 const sun=new THREE.DirectionalLight(0xfff0d2,2);sun.position.set(-900,1500,500);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);scene.add(sun);
 const g=new THREE.Mesh(new THREE.PlaneGeometry(100000,70000),groundMat);g.rotation.x=-Math.PI/2;g.position.y=-.15;g.receiveShadow=true;scene.add(g);
 createBoundary();createCar();createSalon();resize();addEvents();loadOSM().then(()=>{$('loadText').textContent='Yo‘llar tayyor. Kalitni burang va yo‘lga chiqing!';setTimeout(()=>$('loading').classList.add('hidden'),700)}).catch(e=>{console.error(e);$('loadText').textContent='Xarita serveri javob bermadi. Qayta yuklang.';toast('Xarita yuklanmadi. Internetni tekshiring.');setTimeout(()=>$('loading').classList.add('hidden'),1200)});
 animate();
}
function createBoundary(){
 // Vaqtinchalik geofenced hudud: koordinata qutisi. Keyingi bosqichda rasm poligoniga almashtiriladi.
 const corners=[[B.south,B.west],[B.south,B.east],[B.north,B.east],[B.north,B.west],[B.south,B.west]].map(p=>toXZ(...p));
 const pts=corners.map(p=>new THREE.Vector3(p.x,2,p.z));
 const geo=new THREE.BufferGeometry().setFromPoints(pts);
 const line=new THREE.Line(geo,new THREE.LineBasicMaterial({color:0xe34b3e,linewidth:2}));scene.add(line);
}
function createCar(){
 car=new THREE.Group();const bodyMat=mat(cars.find(c=>c.id===state.car)?.color||0xe8e8e8,.45);
 carBody=new THREE.Mesh(new THREE.BoxGeometry(2.15,.72,4.25),bodyMat);carBody.position.y=.85;carBody.castShadow=true;car.add(carBody);
 const cabin=new THREE.Mesh(new THREE.BoxGeometry(1.78,.82,2.15),mat(0x253b48,.35));cabin.position.set(0,1.55,-.2);car.add(cabin);
 const glass=new THREE.Mesh(new THREE.BoxGeometry(1.82,.56,1.75),new THREE.MeshStandardMaterial({color:0x85b8c8,metalness:.25,roughness:.2,transparent:true,opacity:.65}));glass.position.set(0,1.58,-.2);car.add(glass);
 for(const x of [-1.05,1.05])for(const z of [-1.35,1.35]){const w=new THREE.Mesh(new THREE.CylinderGeometry(.43,.43,.22,18),mat(0x17191b));w.rotation.z=Math.PI/2;w.position.set(x,.48,z);car.add(w)}
 const lightMat=new THREE.MeshBasicMaterial({color:0xfff4c5});for(const x of [-.72,.72]){const l=new THREE.Mesh(new THREE.BoxGeometry(.48,.18,.06),lightMat);l.position.set(x,.92,2.14);car.add(l)}
 const start=toXZ(38.861,65.79);car.position.set(start.x,0,start.z);scene.add(car);
}
function createSalon(){const p=toXZ(38.8615,65.795);salonPos=new THREE.Vector3(p.x,0,p.z);const b=new THREE.Mesh(new THREE.BoxGeometry(22,8,16),mat(0xe9e7df));b.position.set(p.x,4,p.z);b.castShadow=true;scene.add(b);const sign=new THREE.Mesh(new THREE.BoxGeometry(13,1.5,.3),mat(0xb52e25));sign.position.set(p.x,7,p.z+8.2);scene.add(sign);const marker=new THREE.Mesh(new THREE.CylinderGeometry(4,4,.25,24),mat(0xf0b52e));marker.position.set(p.x,.2,p.z+17);scene.add(marker)}
function roadWidth(tags){const h=tags.highway||'';return ({motorway:15,trunk:13,primary:12,secondary:10,tertiary:8,residential:6,unclassified:5,service:4,living_street:4,track:3,path:2,footway:1.5})[h]||5}
function addRoad(points,width,type){
 if(points.length<2)return;
 const material=type==='motorway'||type==='trunk'?mat(0x383d42):asphalt;
 for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i],dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);if(len<1||len>1500)continue;
 const mesh=new THREE.Mesh(new THREE.BoxGeometry(width,.12,len),material);mesh.position.set((a.x+b.x)/2,.02,(a.z+b.z)/2);mesh.rotation.y=Math.atan2(dx,dz);mesh.receiveShadow=true;scene.add(mesh);roadMeshes.push(mesh);roads.push({a,b,width})}
}
function addBuilding(coords,tags){
 if(coords.length<4)return;let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
 coords.forEach(p=>{minX=Math.min(minX,p.x);maxX=Math.max(maxX,p.x);minZ=Math.min(minZ,p.z);maxZ=Math.max(maxZ,p.z)});
 const w=maxX-minX,d=maxZ-minZ;if(w<3||d<3||w>100||d>100)return;
 const h=Number(tags['building:levels']||0)*3.1||3+Math.random()*5;
 const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),buildingMat);mesh.position.set((minX+maxX)/2,h/2,(minZ+maxZ)/2);mesh.castShadow=true;mesh.receiveShadow=true;scene.add(mesh);buildings.push(mesh);
}
async function loadOSM(){
 const q='[out:json][timeout:45];(way["highway"~"motorway|trunk|primary|secondary|tertiary|residential|unclassified|service|living_street|track"]('+B.south+','+B.west+','+B.north+','+B.east+');way["building"]('+B.south+','+B.west+','+B.north+','+B.east+');way["waterway"]('+B.south+','+B.west+','+B.north+','+B.east+'););out tags geom;';
 const endpoints=['https://overpass-api.de/api/interpreter','https://overpass.kumi.systems/api/interpreter'];let data=null;
 for(const url of endpoints){try{const r=await fetch(url,{method:'POST',body:'data='+encodeURIComponent(q)});if(!r.ok)throw Error('HTTP '+r.status);data=await r.json();break}catch(e){console.warn(url,e)}}
 if(!data)throw Error('OSM server unavailable');
 let roadCount=0,buildingCount=0;
 for(const el of data.elements||[]){if(!el.geometry)continue;const pts=el.geometry.map(n=>toXZ(n.lat,n.lon));
 if(el.tags?.highway){addRoad(pts,roadWidth(el.tags),el.tags.highway);roadCount++}
 else if(el.tags?.building && buildingCount<4500){addBuilding(pts,el.tags);buildingCount++}
 else if(el.tags?.waterway){const g=new THREE.BufferGeometry().setFromPoints(pts.map(p=>new THREE.Vector3(p.x,.12,p.z)));scene.add(new THREE.Line(g,new THREE.LineBasicMaterial({color:0x3989ad,linewidth:3})))}
 }
 // OSM ko'cha yo'llari ustiga ko'prik, daraxt va kichik ko'cha yoritgichlari keyingi optimizatsiya bosqichida qo'shiladi.
 $('loadText').textContent=roadCount+' ta yo‘l va '+buildingCount+' ta bino yuklandi.';
 drawMiniMap();toast(roadCount+' ta real OSM yo‘li yuklandi');
}
function nearestRoad(x,z){let best=null,dist=Infinity;for(const r of roads){const dx=r.b.x-r.a.x,dz=r.b.z-r.a.z,l2=dx*dx+dz*dz;if(!l2)continue;const t=clamp(((x-r.a.x)*dx+(z-r.a.z)*dz)/l2,0,1),px=r.a.x+t*dx,pz=r.a.z+t*dz,d=Math.hypot(x-px,z-pz);if(d<dist){dist=d;best={x:px,z:pz,d}}}return best}
function inBounds(x,z){const lat=MID.lat-z/METER,lon=MID.lon+x/(METER*COS);return lat>=B.south&&lat<=B.north&&lon>=B.west&&lon<=B.east}
function updateCar(dt){
 const forward=keys.KeyW||keys.ArrowUp,back=keys.KeyS||keys.ArrowDown,left=keys.KeyA||keys.ArrowLeft,right=keys.KeyD||keys.ArrowRight,brake=keys.Shift||keys.Space;
 const spec=cars.find(c=>c.id===state.car)||cars[0];if(forward&&fuel>0)speed+=spec.acc*dt;if(back)speed-=spec.acc*dt*.8;
 if(!forward&&!back)speed*=Math.pow(.986,dt*60);if(brake)speed*=Math.pow(.91,dt*60);
 speed=clamp(speed,-22,spec.max/3.6*1.25);const steer=(right?1:0)-(left?1:0);
 if(Math.abs(speed)>.25)heading+=steer*dt*(.65+Math.min(Math.abs(speed)/22,1))*Math.sign(speed);
 const nx=car.position.x+Math.sin(heading)*speed*dt,nz=car.position.z+Math.cos(heading)*speed*dt;
 if(inBounds(nx,nz)){car.position.x=nx;car.position.z=nz}else{speed=0;toast('Hudud chegarasi! Bu yerdan chiqib bo‘lmaydi.')}
 const road=nearestRoad(car.position.x,car.position.z);if(road&&road.d>14)speed*=Math.pow(.97,dt*60);
 car.rotation.y=heading;car.position.y=0;
 if(Math.abs(speed)>1){fuel=Math.max(0,fuel-dt*(Math.abs(speed)/35)*.018);if(fuel===0)speed=0}
 $('speedValue').textContent=Math.round(Math.abs(speed)*3.6);$('gear').textContent=speed<-.5?'R':speed>.5?'D':'N';ui();
}
function updateCamera(){
 if(followCam){const dist=followCam===true?12:10,height=followCam===true?6:2.2;const offset=new THREE.Vector3(Math.sin(heading)*-dist,height,Math.cos(heading)*-dist);camera.position.lerp(car.position.clone().add(offset),.09);camera.lookAt(car.position.x,car.position.y+1.2,car.position.z)}
 else{camera.position.lerp(car.position.clone().add(new THREE.Vector3(0,2.1,0)),.2);camera.rotation.set(0,heading+Math.PI,0)}
}
function animate(now=performance.now()){requestAnimationFrame(animate);const dt=Math.min((now-last)/1000,.04);last=now;updateCar(dt);updateCamera();renderer.render(scene,camera);if(job&&job.marker){job.marker.rotation.y+=dt;const d=car.position.distanceTo(job.marker.position);if(d<13)completeJob()}if(now-lastMini>250){drawMiniMap();lastMini=now}if(car&&salonPos&&car.position.distanceTo(salonPos)<24){$('prompt').style.display='block';$('prompt').textContent='E — AVTOSALON'}else if(!job){$('prompt').style.display='none'}}
function drawMiniMap(){const c=$('minimap');if(!c)return;const g=c.getContext('2d'),w=c.width;g.clearRect(0,0,w,w);g.fillStyle='#c5c8a8';g.fillRect(0,0,w,w);g.strokeStyle='#596168';g.lineWidth=1.7;for(const r of roads){g.beginPath();g.moveTo(w/2+r.a.x/230,w/2+r.a.z/230);g.lineTo(w/2+r.b.x/230,w/2+r.b.z/230);g.stroke()}if(car){g.fillStyle='#e54836';g.beginPath();g.arc(w/2+car.position.x/230,w/2+car.position.z/230,5,0,Math.PI*2);g.fill()}}
function openModal(title,desc,html){$('modalTitle').textContent=title;$('modalDesc').textContent=desc;$('modalContent').innerHTML=html;$('modal').classList.remove('hidden')}
function closeModal(){$('modal').classList.add('hidden')}
function salon(){const html=cars.map(c=>'<div class="carOption"><div><b>'+c.name+'</b><small>Tezlik: '+c.max+' km/h · '+(c.price?c.price.toLocaleString('uz-UZ')+' so‘m':'Boshlang‘ich mashina')+'</small></div><button data-buy="'+c.id+'">'+(state.owned.includes(c.id)?(state.car===c.id?'TANLANGAN':'HAYDASH'):(state.money>=c.price?'SOTIB OLISH':'MABLAG‘ YETARLI EMAS'))+'</button></div>').join('');openModal('🚘 Avtosalon','Pul: '+state.money.toLocaleString('uz-UZ')+' so‘m',html)}
function chooseCar(id){const c=cars.find(x=>x.id===id);if(!c)return;if(!state.owned.includes(id)){if(state.money<c.price){toast('Mablag‘ yetarli emas');return}state.money-=c.price;state.owned.push(id)}state.car=id;const old=car.children[0];old.material=mat(c.color,.45);ui();save();salon();toast(c.name+' tanlandi')}
function chooseJob(){openModal('Ish tanlash','Vazifani bajaring va pul ishlang.','<div class="jobOption"><div><b>🚕 Taksi</b><small>Yo‘lovchini olib, manzilga eltish</small></div><button data-job="taxi">BOSHLASH</button></div><div class="jobOption"><div><b>📦 Yetkazib berish</b><small>Buyurtmani belgilangan joyga eltish</small></div><button data-job="delivery">BOSHLASH</button></div><div class="jobOption"><div><b>🚚 Yuk tashish</b><small>Yukni omborga olib borish</small></div><button data-job="cargo">BOSHLASH</button></div>')}
function startJob(type){if(job?.marker)scene.remove(job.marker);const angle=Math.random()*Math.PI*2,dist=250+Math.random()*450;const p=car.position.clone().add(new THREE.Vector3(Math.sin(angle)*dist,0,Math.cos(angle)*dist));p.x=clamp(p.x,toXZ(MID.lat,B.west).x+100,toXZ(MID.lat,B.east).x-100);p.z=clamp(p.z,toXZ(B.north,MID.lon).z+100,toXZ(B.south,MID.lon).z-100);const marker=new THREE.Mesh(new THREE.CylinderGeometry(5,5,1,24),mat(0x32bd70));marker.position.set(p.x,.6,p.z);scene.add(marker);job={type,marker,pay:type==='taxi'?7000:type==='delivery'?9000:12000};$('jobTitle').textContent=type==='taxi'?'Taksi':type==='delivery'?'Yetkazib berish':'Yuk tashish';$('jobText').textContent='Yashil belgiga boring. Mukofot: '+job.pay.toLocaleString('uz-UZ')+' so‘m';$('jobButton').textContent='VAZIFANI BEKOR QILISH';closeModal();toast('Vazifa boshlandi! Yashil belgiga boring.')}
function completeJob(){if(!job)return;const reward=job.pay;state.money+=reward;scene.remove(job.marker);job=null;save();ui();$('jobTitle').textContent='Vazifa bajarildi!';$('jobText').textContent='Mukofot hisobingizga qo‘shildi.';$('jobButton').textContent='YANGI ISH';toast('Ajoyib! Mukofot: '+reward.toLocaleString('uz-UZ')+' so‘m.')}
function addEvents(){
 addEventListener('keydown',e=>{keys[e.code]=true;if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code))e.preventDefault();if(e.repeat)return;if(e.code==='KeyC'){followCam=followCam===true?false:true;toast(followCam?'Uchinchi shaxs kamerasi':'Salon kamerasi')}if(e.code==='KeyE'&&car.position.distanceTo(salonPos)<35)salon();if(e.code==='KeyR'){const r=nearestRoad(car.position.x,car.position.z);if(r){car.position.x=r.x;car.position.z=r.z;speed=0}}if(e.code==='Escape')closeModal()});
 addEventListener('keyup',e=>keys[e.code]=false);
 $('closeModal').onclick=closeModal;$('jobButton').onclick=()=>job?(scene.remove(job.marker),job=null,$('jobTitle').textContent='Erkin sayohat',$('jobText').textContent='Vazifa bekor qilindi.',$('jobButton').textContent='ISH TANLASH'):chooseJob();
 $('modalContent').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.buy)chooseCar(b.dataset.buy);if(b.dataset.job)startJob(b.dataset.job)});
 document.querySelectorAll('[data-key]').forEach(b=>{const k=b.dataset.key;b.addEventListener('pointerdown',e=>{e.preventDefault();keys[k]=true});['pointerup','pointerleave','pointercancel'].forEach(ev=>b.addEventListener(ev,()=>keys[k]=false))});
 addEventListener('resize',resize);$('modal').addEventListener('click',e=>{if(e.target===$('modal'))closeModal()});
}
function resize(){if(!renderer||!camera)return;camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight)}
init();ui();
})();