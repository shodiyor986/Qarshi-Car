/* Qarshi Car — OSM asosidagi 3D open-world boshlang'ich versiya.
   Xarita: OpenStreetMap. Kredit: © OpenStreetMap contributors (ODbL).
   Eslatma: bu versiyada hududning tashqi qutisi vaqtinchalik o'yin chegarasi;
   skrinshotdagi uzilgan qora chiziqlar yakuniy yopiq poligon emas. */
(() => {
'use strict';
const $=id=>document.getElementById(id), clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const SAVE='qarshi-car-v2';
const B={south:38.82,west:65.74,north:38.91,east:65.86};
// Qarshi markazi; barcha OSM koordinatalari shu nuqtaga nisbatan hisoblanadi.
const MID={lat:38.86111,lon:65.78472};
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
let playerMode=false,avatar,traffic=[],pedestrians=[],signals=[],snow=null,fireworks=[],gameDate=new Date(),gameSeconds=0,fireworkTimer=0,lastFine=0,newYearDone='',lastClock=0,carPaint=null,hemiLight=null,sunLight=null,crackerTimer=0;
if(!((gameDate.getMonth()===11&&gameDate.getDate()>=10)||(gameDate.getMonth()===0&&gameDate.getDate()<=10)))gameDate=new Date(gameDate.getFullYear(),11,10,8,0,0);
let roads=[],roadMeshes=[],buildings=[],mapMarkers=[],greenAreas=[],trees=[],job=null,jobMarker=null,salonPos=null,last=performance.now(),toastTimer=0,lastMini=0,lastVisibility=0;
const roadData=[],buildingData=[],waterData=[];
const save=()=>{state.fuel=fuel;localStorage.setItem(SAVE,JSON.stringify(state));};
function toast(s){$('toast').textContent=s;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),2600)}
function ui(){ $('money').textContent=Math.round(state.money).toLocaleString('uz-UZ');$('carName').textContent=cars.find(c=>c.id===state.car)?.name||'Damas';$('fuel').textContent=Math.round(fuel); }
function mat(color,roughness=1){return new THREE.MeshStandardMaterial({color,roughness})}
const groundMat=mat(0xb9b18a),asphalt=mat(0x44494d),buildingMat=mat(0xd9cdb8),waterMat=new THREE.MeshStandardMaterial({color:0x3989a8,roughness:.25,transparent:true,opacity:.85});
function init(){
 scene=new THREE.Scene();scene.background=new THREE.Color(0xa9c9dc);scene.fog=new THREE.Fog(0xa9c9dc,1500,7000);
 camera=new THREE.PerspectiveCamera(65,innerWidth/innerHeight,.1,18000);
 renderer=new THREE.WebGLRenderer({antialias:innerWidth>700,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio,innerWidth<700?1.15:1.5));renderer.setSize(innerWidth,innerHeight);renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;document.body.prepend(renderer.domElement);
 hemiLight=new THREE.HemisphereLight(0xffffff,0x65704c,1.5);scene.add(hemiLight);
 sunLight=new THREE.DirectionalLight(0xfff0d2,2);sunLight.position.set(-900,1500,500);sunLight.castShadow=true;sunLight.shadow.mapSize.set(1024,1024);scene.add(sunLight);
 const g=new THREE.Mesh(new THREE.PlaneGeometry(100000,70000),groundMat);g.rotation.x=-Math.PI/2;g.position.y=-.15;g.receiveShadow=true;scene.add(g);
 createBoundary();createCar();createSalon();createCity();createAvatar();createPeople();createSnow();resize();addEvents();loadOSM().then(()=>{$('loadText').textContent='Yo‘llar tayyor. Kalitni burang va yo‘lga chiqing!';setTimeout(()=>$('loading').classList.add('hidden'),700)}).catch(e=>{console.error(e);$('loadText').textContent='Xarita serveri javob bermadi. Qayta yuklang.';toast('Xarita yuklanmadi. Internetni tekshiring.');setTimeout(()=>$('loading').classList.add('hidden'),1200)});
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
 car=new THREE.Group();
 const paint=mat(cars.find(c=>c.id===state.car)?.color||0xe8e8e8,.3);carPaint=paint;
 carBody=new THREE.Mesh(new THREE.BoxGeometry(2.05,.62,4.35),paint);carBody.position.y=.78;carBody.castShadow=true;car.add(carBody);
 const hood=new THREE.Mesh(new THREE.BoxGeometry(1.98,.22,1.05),paint);hood.position.set(0,1.12,1.48);car.add(hood);
 const roof=new THREE.Mesh(new THREE.BoxGeometry(1.72,.16,1.85),paint);roof.position.set(0,1.78,-.2);car.add(roof);
 const glassMat=new THREE.MeshPhysicalMaterial({color:0x8fc9df,transparent:true,opacity:.38,roughness:.08,metalness:.05,side:THREE.DoubleSide});
 const windshield=new THREE.Mesh(new THREE.PlaneGeometry(1.65,.72),glassMat);windshield.position.set(0,1.43,.77);windshield.rotation.x=-.28;car.add(windshield);
 const rearGlass=new THREE.Mesh(new THREE.PlaneGeometry(1.55,.62),glassMat);rearGlass.position.set(0,1.43,-1.2);rearGlass.rotation.x=Math.PI+.28;car.add(rearGlass);
 for(const side of [-1,1]){
  const sideGlass=new THREE.Mesh(new THREE.PlaneGeometry(1.85,.58),glassMat);sideGlass.rotation.y=side*Math.PI/2;sideGlass.position.set(side*.88,1.47,-.15);car.add(sideGlass);
  const mirror=new THREE.Mesh(new THREE.BoxGeometry(.18,.16,.28),mat(0x171b1e));mirror.position.set(side*1.12,1.38,.65);car.add(mirror);
  for(const z of [-1.35,1.38]){const wheel=new THREE.Mesh(new THREE.CylinderGeometry(.42,.42,.25,24),mat(0x141719));wheel.rotation.z=Math.PI/2;wheel.position.set(side*1.02,.43,z);wheel.castShadow=true;car.add(wheel)}
 }
 const seatMat=mat(0x292c2c);for(const x of [-.48,.48]){const seat=new THREE.Mesh(new THREE.BoxGeometry(.42,.5,.48),seatMat);seat.position.set(x,1.08,-.25);car.add(seat)}
 const lights=new THREE.MeshStandardMaterial({color:0xfff4c5,emissive:0x665522});for(const x of [-.68,.68]){const l=new THREE.Mesh(new THREE.BoxGeometry(.42,.16,.05),lights);l.position.set(x,.88,2.19);car.add(l)}
 const rear=new THREE.Mesh(new THREE.BoxGeometry(.4,.13,.05),mat(0xc62920));for(const x of [-.68,.68]){const l=rear.clone();l.position.set(x,.85,-2.19);car.add(l)}
 const start=toXZ(38.861,65.79);car.position.set(start.x,0,start.z);scene.add(car);
}
function createSalon(){
 const p=toXZ(38.8615,65.795);salonPos=new THREE.Vector3(p.x,0,p.z);
 const shop=new THREE.Group();
 const floor=new THREE.Mesh(new THREE.BoxGeometry(34,.5,25),mat(0xbfc5c3));floor.position.y=.25;shop.add(floor);
 const back=new THREE.Mesh(new THREE.BoxGeometry(34,9,.7),mat(0xe5e2d8));back.position.set(0,4.75,-12);shop.add(back);
 for(const x of [-16.7,16.7]){const wall=new THREE.Mesh(new THREE.BoxGeometry(.7,9,25),mat(0xe5e2d8));wall.position.set(x,4.75,0);shop.add(wall)}
 const front=new THREE.Mesh(new THREE.PlaneGeometry(32,7.6),new THREE.MeshPhysicalMaterial({color:0x91d9ed,transparent:true,opacity:.18,roughness:.06,metalness:.1,side:THREE.DoubleSide}));front.position.set(0,4.6,12.38);shop.add(front);
 const roof=new THREE.Mesh(new THREE.BoxGeometry(36,.7,27),mat(0x343b40));roof.position.y=9.2;shop.add(roof);
 const sign=new THREE.Mesh(new THREE.BoxGeometry(20,1.8,.35),mat(0xb52e25));sign.position.set(0,7.6,12.8);shop.add(sign);
 shop.position.set(p.x,0,p.z);scene.add(shop);
 const lot=new THREE.Mesh(new THREE.PlaneGeometry(54,42),mat(0x66696a));lot.rotation.x=-Math.PI/2;lot.position.set(p.x,.015,p.z+42);scene.add(lot);
 cars.slice(1,5).forEach((c,i)=>{const display=createVehicle(c.color);display.scale.setScalar(1.05);display.position.set(p.x-12+i*8,.05,p.z+2);display.rotation.y=Math.PI;scene.add(display)});
 const marker=new THREE.Mesh(new THREE.CylinderGeometry(4,4,.25,24),mat(0xf0b52e));marker.position.set(p.x,.2,p.z+17);scene.add(marker);
}
function createVehicle(color){
 const group=new THREE.Group(),paint=mat(color,.3),glass=new THREE.MeshPhysicalMaterial({color:0x8fc9df,transparent:true,opacity:.4,roughness:.1});
 const body=new THREE.Mesh(new THREE.BoxGeometry(2,.7,4.1),paint);body.position.y=.75;group.add(body);
 const roof=new THREE.Mesh(new THREE.BoxGeometry(1.65,.75,2),paint);roof.position.set(0,1.42,-.25);group.add(roof);
 const wind=new THREE.Mesh(new THREE.BoxGeometry(1.68,.55,.05),glass);wind.position.set(0,1.45,.78);group.add(wind);
 for(const x of [-1,1])for(const z of [-1.3,1.3]){const w=new THREE.Mesh(new THREE.CylinderGeometry(.4,.4,.2,16),mat(0x111111));w.rotation.z=Math.PI/2;w.position.set(x,.4,z);group.add(w)}
 return group;
}
function createCity(){
 // Sun'iy katak yo'llar va tasodifiy binolar o'chirildi.
 // Shahar ko'chalari, binolari va yashil hududlar OSM geometriyasidan olinadi.
}

function createHolidayDecor(origin){
 const tree=new THREE.Group();const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.5,.8,3,8),mat(0x604329));trunk.position.y=1.5;tree.add(trunk);
 for(let i=0;i<4;i++){const cone=new THREE.Mesh(new THREE.ConeGeometry(5-i*.9,5,12),mat(0x17633e));cone.position.y=4+i*2.2;tree.add(cone)}
 const colors=[0xff3434,0xffd23f,0x39c8ff,0xff68cf];for(let i=0;i<34;i++){const a=i*2.4,r=1.2+(i%8)*.42,y=3+(i%4)*2.1;const ball=new THREE.Mesh(new THREE.SphereGeometry(.22,8,8),new THREE.MeshBasicMaterial({color:colors[i%4]}));ball.position.set(Math.cos(a)*r,y,Math.sin(a)*r);tree.add(ball)}
 const star=new THREE.Mesh(new THREE.OctahedronGeometry(.8),new THREE.MeshBasicMaterial({color:0xffdf65}));star.position.y=12.1;tree.add(star);tree.position.set(origin.x+55,0,origin.z+55);scene.add(tree);
 for(let n=0;n<8;n++){const pole=new THREE.Mesh(new THREE.CylinderGeometry(.12,.16,6,8),mat(0x374047));pole.position.set(origin.x-90+n*26,3,origin.z+15);scene.add(pole);const bulb=new THREE.PointLight([0xff5b4e,0xffd84a,0x53d9ff][n%3],1.2,35);bulb.position.set(origin.x-90+n*26,6,origin.z+15);scene.add(bulb)}
}
function addTrafficSignal(x,z){
 const pole=new THREE.Group(),stem=new THREE.Mesh(new THREE.CylinderGeometry(.12,.16,5.2,7),mat(0x30383d));
 stem.position.y=2.6;pole.add(stem);
 const box=new THREE.Mesh(new THREE.BoxGeometry(.78,2.1,.55),mat(0x171b1e));box.position.set(0,4.8,0);pole.add(box);
 const lamps=[];
 [0xe23c32,0xf5c542,0x35d45a].forEach((col,i)=>{
  const lamp=new THREE.Mesh(new THREE.SphereGeometry(.22,12,10),new THREE.MeshBasicMaterial({color:col}));
  lamp.position.set(0,5.45-i*.62,.31);pole.add(lamp);lamps.push(lamp);
 });
 pole.position.set(x,0,z);scene.add(pole);
 signals.push({bulbs:[lamps],position:new THREE.Vector3(x,0,z),phase:Math.random()*42,isRed:false});
}

function createAvatar(){
 avatar=new THREE.Group();const skin=mat(0xc68e68),shirt=mat(0x285b83),pants=mat(0x222d39);
 const torso=new THREE.Mesh(new THREE.CapsuleGeometry(.34,.72,4,8),shirt);torso.position.y=1.25;avatar.add(torso);
 const head=new THREE.Mesh(new THREE.SphereGeometry(.24,12,10),skin);head.position.y=1.95;avatar.add(head);
 for(const x of [-.18,.18]){const leg=new THREE.Mesh(new THREE.CapsuleGeometry(.12,.55,4,6),pants);leg.position.set(x,.48,0);avatar.add(leg)}
 avatar.visible=false;scene.add(avatar);
}
function createPeople(){
 const o=toXZ(38.861,65.79);
 for(let i=0;i<28;i++){const p=new THREE.Group(),skin=mat(0xc58c68),cloth=mat([0x284e72,0x6b473c,0x4b6c45,0x777078][i%4]);const body=new THREE.Mesh(new THREE.CapsuleGeometry(.28,.62,3,7),cloth);body.position.y=1.05;p.add(body);const head=new THREE.Mesh(new THREE.SphereGeometry(.2,10,8),skin);head.position.y=1.65;p.add(head);p.position.set(o.x+(Math.random()-.5)*900,0,o.z+(Math.random()-.5)*900);p.userData={angle:Math.random()*6.28,turn:Math.random()*4};scene.add(p);pedestrians.push(p)}
 for(let i=0;i<14;i++){const v=createVehicle([0xd8d8d8,0x253c6a,0x9b2824,0x252525,0xeeeeee][i%5]);v.scale.setScalar(.85);const axis=i%2;v.userData={axis,dir:i%4<2?1:-1,offset:(Math.floor(i/2)-3)*180,progress:Math.random()*1100};traffic.push(v);scene.add(v)}
}
function createSnow(){
 const count=1300,arr=new Float32Array(count*3);for(let i=0;i<count;i++){arr[i*3]=(Math.random()-.5)*500;arr[i*3+1]=Math.random()*90;arr[i*3+2]=(Math.random()-.5)*500}
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(arr,3));snow=new THREE.Points(geo,new THREE.PointsMaterial({color:0xffffff,size:1.25,transparent:true,opacity:.8}));scene.add(snow);
}
function winterActive(){const m=gameDate.getMonth(),d=gameDate.getDate();return (m===11&&d>=10)||(m===0&&d<=10)}
function updateSeason(dt){
 gameSeconds+=dt*30;gameDate=new Date(gameDate.getTime()+dt*30000);
 const h=gameDate.getHours(),m=gameDate.getMinutes(),night=h>=19||h<6;
 $('gameClock').textContent=String(h).padStart(2,'0')+':'+String(m).padStart(2,'0');
 const winter=winterActive();$('winterStat').textContent=winter?'❄️ QISH • YANGI YIL':'☀️ ODDIY MAVSUM';const daylight=h>=7&&h<19;sunLight.intensity=daylight?(winter?1.25:2):.16;hemiLight.intensity=daylight?1.35:.35;
 if(snow)snow.visible=winter;
 const key=gameDate.getFullYear()+'-'+gameDate.getMonth()+'-'+gameDate.getDate();
 if(gameDate.getMonth()===11&&gameDate.getDate()===31&&h===0&&m===0&&newYearDone!==key){newYearDone=key;for(let i=0;i<14;i++)setTimeout(()=>burstFirework(car.position.x+(Math.random()-.5)*500,100+Math.random()*100,car.position.z+(Math.random()-.5)*500),i*350);toast('🎆 YANGI YIL MUBORAK! Qarshida bayram salyuti!')}
 fireworkTimer-=dt;if(winter&&night&&fireworkTimer<=0){fireworkTimer=18+Math.random()*28;burstFirework(car.position.x+(Math.random()-.5)*450,35+Math.random()*75,car.position.z+(Math.random()-.5)*450)}crackerTimer-=dt;if(winter&&night&&crackerTimer<=0){crackerTimer=7+Math.random()*13;const p=pedestrians[Math.floor(Math.random()*pedestrians.length)];if(p)burstFirework(p.position.x,2,p.position.z)}
 if(snow&&winter){const a=snow.geometry.attributes.position.array;for(let i=0;i<a.length;i+=3){a[i]+=Math.sin(gameSeconds+i)*dt*.5;a[i+1]-=dt*(3+(i%11)*.13);a[i+2]+=dt*1.2;if(a[i+1]<0){a[i+1]=70+Math.random()*25;a[i]=car.position.x+(Math.random()-.5)*500;a[i+2]=car.position.z+(Math.random()-.5)*500}}snow.geometry.attributes.position.needsUpdate=true}
 scene.fog.color.set(night?0x172334:(winter?0xb8c9d4:0xa9c9dc));scene.background.copy(scene.fog.color);
}
function burstFirework(x,y,z){
 const n=65,positions=new Float32Array(n*3),vel=[];for(let i=0;i<n;i++){positions[i*3]=x;positions[i*3+1]=y;positions[i*3+2]=z;const a=Math.random()*Math.PI*2,el=Math.random()*Math.PI,sp=8+Math.random()*18;vel.push([Math.cos(a)*Math.sin(el)*sp,Math.cos(el)*sp,Math.sin(a)*Math.sin(el)*sp])}
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(positions,3));const colors=[0xff4a3d,0xffd84a,0x4bdcff,0x8cff66,0xff7bd5];const points=new THREE.Points(geo,new THREE.PointsMaterial({color:colors[Math.floor(Math.random()*colors.length)],size:2.8,transparent:true,opacity:1}));scene.add(points);fireworks.push({points,vel,life:2.2});
}
function updateFireworks(dt){for(let i=fireworks.length-1;i>=0;i--){const f=fireworks[i];f.life-=dt;const a=f.points.geometry.attributes.position.array;for(let j=0;j<f.vel.length;j++){f.vel[j][1]-=9*dt;for(let k=0;k<3;k++)a[j*3+k]+=f.vel[j][k]*dt}f.points.geometry.attributes.position.needsUpdate=true;f.points.material.opacity=Math.max(0,f.life/2.2);if(f.life<=0){scene.remove(f.points);f.points.geometry.dispose();f.points.material.dispose();fireworks.splice(i,1)}}}
function updateCityLife(dt){
 const o=toXZ(38.861,65.79);
 for(const v of traffic){v.userData.progress+=dt*11*v.userData.dir;if(v.userData.progress>950)v.userData.progress=-950;if(v.userData.progress< -950)v.userData.progress=950;if(v.userData.axis===0){v.position.set(o.x+v.userData.progress,.02,o.z+v.userData.offset);v.rotation.y=v.userData.dir>0?Math.PI/2:-Math.PI/2}else{v.position.set(o.x+v.userData.offset,.02,o.z+v.userData.progress);v.rotation.y=v.userData.dir>0?0:Math.PI}}
 for(const p of pedestrians){p.userData.turn-=dt;if(p.userData.turn<=0){p.userData.turn=2+Math.random()*5;p.userData.angle+=(Math.random()-.5)*2}p.position.x+=Math.sin(p.userData.angle)*dt*.8;p.position.z+=Math.cos(p.userData.angle)*dt*.8;p.rotation.y=p.userData.angle}
 for(const s of signals){const phase=(performance.now()/1000+s.phase)%42;const red=phase<20,amber=phase>=20&&phase<24,green=phase>=24;for(const lamps of s.bulbs){lamps[0].material.color.setHex(red?0xff3028:0x421615);lamps[1].material.color.setHex(amber?0xffd342:0x453718);lamps[2].material.color.setHex(green?0x35ff5a:0x18351e)}s.isRed=red}
}
function checkTrafficFine(){
 if(playerMode||Math.abs(speed)<4||performance.now()-lastFine<5000)return;
 for(const s of signals){if(car.position.distanceTo(s.position)<22&&s.isRed){const fine=50000;state.money=Math.max(0,state.money-fine);lastFine=performance.now();save();ui();toast('🚨 QIZIL CHIROQDAN O‘TDINGIZ! Jarima: 50 000 so‘m');break}}
}
function roadWidth(tags){const h=tags.highway||'';return ({motorway:15,trunk:13,primary:12,secondary:10,tertiary:8,residential:6,unclassified:5,service:4,living_street:4,track:3,path:2,footway:1.5})[h]||5}
function addRoad(points,width,type){
 if(points.length<2)return;
 const material=type==='motorway'||type==='trunk'?mat(0x383d42):asphalt;
 for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i],dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);if(len<1||len>12000)continue;
 const mesh=new THREE.Mesh(new THREE.BoxGeometry(width,.22,len),material);mesh.position.set((a.x+b.x)/2,.17,(a.z+b.z)/2);mesh.rotation.y=Math.atan2(dx,dz);mesh.receiveShadow=true;mesh.renderOrder=2;scene.add(mesh);roadMeshes.push(mesh);roads.push({a,b,width});if(width>=7){const count=Math.max(1,Math.floor(len/9));for(let m=0;m<count;m++){const t=(m+.5)/count,mark=new THREE.Mesh(new THREE.BoxGeometry(.2,.05,3.8),mat(0xf4edda));mark.position.set(a.x+dx*t,.31,a.z+dz*t);mark.rotation.y=Math.atan2(dx,dz);mark.renderOrder=3;scene.add(mark);roadMeshes.push(mark)}}}
}
function addBuilding(coords,tags){
 if(coords.length<4)return;let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
 coords.forEach(p=>{minX=Math.min(minX,p.x);maxX=Math.max(maxX,p.x);minZ=Math.min(minZ,p.z);maxZ=Math.max(maxZ,p.z)});
 const w=maxX-minX,d=maxZ-minZ;if(w<3||d<3||w>100||d>100)return;
 const h=Number(tags['building:levels']||0)*3.1||3+Math.random()*5;
 const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),buildingMat);mesh.position.set((minX+maxX)/2,h/2,(minZ+maxZ)/2);mesh.castShadow=false;mesh.receiveShadow=false;scene.add(mesh);buildings.push(mesh);
}
function addMapLabel(x,z,label,color=0xd49a2e){
 const group=new THREE.Group();
 const pin=new THREE.Mesh(new THREE.CylinderGeometry(.18,.28,2.5,7),mat(color));pin.position.y=1.25;group.add(pin);
 const canvas=document.createElement('canvas');canvas.width=512;canvas.height=128;
 const ctx=canvas.getContext('2d');ctx.fillStyle='rgba(12,22,28,.88)';ctx.beginPath();ctx.roundRect(8,8,496,112,18);ctx.fill();
 ctx.fillStyle='#fff';ctx.font='bold 36px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(label.slice(0,26),256,64);
 const tex=new THREE.CanvasTexture(canvas),sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,depthTest:false}));
 sprite.position.y=5;sprite.scale.set(24,6,1);group.add(sprite);group.position.set(x,0,z);scene.add(group);mapMarkers.push(group);
}
function addTree(x,z){
 const g=new THREE.Group();
 const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.13,.2,2.6,6),mat(0x76502f));trunk.position.y=1.3;g.add(trunk);
 const crown=new THREE.Mesh(new THREE.ConeGeometry(1.7,4.2,7),mat(0x477447));crown.position.y=4.2;g.add(crown);
 g.position.set(x,0,z);scene.add(g);trees.push(g);
}
function addGreenArea(points){
 if(points.length<3)return;
 const shapePts=points.map(p=>new THREE.Vector2(p.x,p.z));
 const shape=new THREE.Shape(shapePts),geo=new THREE.ShapeGeometry(shape);
 const mesh=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color:0x63865a,side:THREE.DoubleSide}));
 mesh.rotation.x=-Math.PI/2;mesh.position.y=-.04;scene.add(mesh);greenAreas.push(mesh);
}
function addKnownLandmarks(){
 const places=[
  {name:'QARSHI KO‘PRIGI',lat:38.8867,lon:65.8096,color:0xb66b38},
  {name:'ESKI BOZOR',lat:38.868565,lon:65.802102,color:0xc58a32},
  {name:'YANGI BOZOR',lat:38.85205,lon:65.78739,color:0xc58a32}
 ];
 for(const p of places){const q=toXZ(p.lat,p.lon);addMapLabel(q.x,q.z,p.name,p.color)}
}
function updateVisibility(){
 const target=playerMode&&avatar?avatar.position:car.position,limit=1450,limit2=limit*limit;
 for(const m of roadMeshes){const dx=m.position.x-target.x,dz=m.position.z-target.z;m.visible=dx*dx+dz*dz<limit2}
 for(const m of buildings){const dx=m.position.x-target.x,dz=m.position.z-target.z;m.visible=dx*dx+dz*dz<limit2}
 for(const m of mapMarkers){const dx=m.position.x-target.x,dz=m.position.z-target.z;m.visible=dx*dx+dz*dz<limit2}
 for(const m of greenAreas){const dx=m.position.x-target.x,dz=m.position.z-target.z;m.visible=dx*dx+dz*dz<limit2}
 for(const m of trees){const dx=m.position.x-target.x,dz=m.position.z-target.z;m.visible=dx*dx+dz*dz<limit2}
}
async function loadOSM(){
 const q='[out:json][timeout:45];(way["highway"~"motorway|trunk|primary|secondary|tertiary|residential|unclassified|service|living_street|track|pedestrian"]('+B.south+','+B.west+','+B.north+','+B.east+');way["building"]('+B.south+','+B.west+','+B.north+','+B.east+');way["waterway"]('+B.south+','+B.west+','+B.north+','+B.east+');way["landuse"~"grass|forest|recreation_ground|park"]('+B.south+','+B.west+','+B.north+','+B.east+');node["highway"="bus_stop"]('+B.south+','+B.west+','+B.north+','+B.east+');node["highway"="traffic_signals"]('+B.south+','+B.west+','+B.north+','+B.east+');node["public_transport"="platform"]('+B.south+','+B.west+','+B.north+','+B.east+');node["natural"="tree"]('+B.south+','+B.west+','+B.north+','+B.east+'););out body geom;';
 const endpoints=['https://overpass-api.de/api/interpreter','https://overpass.kumi.systems/api/interpreter'];let data=null;
 for(const url of endpoints){try{const r=await fetch(url,{method:'POST',body:'data='+encodeURIComponent(q)});if(!r.ok)throw Error('HTTP '+r.status);data=await r.json();break}catch(e){console.warn(url,e)}}
 if(!data)throw Error('OSM server unavailable');
 let roadCount=0,buildingCount=0;
 let stopCount=0,signalCount=0,greenCount=0,treeCount=0;
 for(const el of data.elements||[]){
  const tags=el.tags||{};
  if(el.type==='node'){
   const p=toXZ(el.lat,el.lon);
   if(tags.natural==='tree'&&treeCount<500){addTree(p.x,p.z);treeCount++}
   if(tags.highway==='bus_stop'||tags.public_transport==='platform'){
    addMapLabel(p.x,p.z,tags.name||'AVTOBUS BEKATI',0x2477b8);stopCount++;
   }
   if(tags.highway==='traffic_signals'){addTrafficSignal(p.x,p.z);signalCount++}
   continue;
  }
  if(!el.geometry)continue;
  const pts=el.geometry.map(n=>toXZ(n.lat,n.lon));
  if(tags.highway){addRoad(pts,roadWidth(tags),tags.highway);roadCount++}
  else if(tags.building && buildingCount<(innerWidth<700?850:1800)){addBuilding(pts,tags);buildingCount++}
  else if(tags.waterway){const g=new THREE.BufferGeometry().setFromPoints(pts.map(p=>new THREE.Vector3(p.x,.1,p.z)));scene.add(new THREE.Line(g,new THREE.LineBasicMaterial({color:0x3989ad,linewidth:3})))}
  else if(tags.landuse==='grass'||tags.landuse==='forest'||tags.landuse==='recreation_ground'||tags.landuse==='park'){addGreenArea(pts);greenCount++}
 }
 addKnownLandmarks();
 // Xarita obyektlari uzoqda bo'lsa chizilmaydi; kamera atrofidagi hududgina ko'rsatiladi.
 $('loadText').textContent=roadCount+' ta yo‘l, '+buildingCount+' ta bino, '+stopCount+' ta bekat yuklandi.';updateVisibility();
 drawMiniMap();toast(roadCount+' ta real yo‘l va '+stopCount+' ta bekat yuklandi');
}
function nearestRoad(x,z){let best=null,dist=Infinity;for(const r of roads){const dx=r.b.x-r.a.x,dz=r.b.z-r.a.z,l2=dx*dx+dz*dz;if(!l2)continue;const t=clamp(((x-r.a.x)*dx+(z-r.a.z)*dz)/l2,0,1),px=r.a.x+t*dx,pz=r.a.z+t*dz,d=Math.hypot(x-px,z-pz);if(d<dist){dist=d;best={x:px,z:pz,d}}}return best}
function inBounds(x,z){const lat=MID.lat-z/METER,lon=MID.lon+x/(METER*COS);return lat>=B.south&&lat<=B.north&&lon>=B.west&&lon<=B.east}
function updateCar(dt){
 if(playerMode){const f=keys.KeyW||keys.ArrowUp,b=keys.KeyS||keys.ArrowDown,l=keys.KeyA||keys.ArrowLeft,r=keys.KeyD||keys.ArrowRight;const move=(f?1:0)-(b?1:0),turn=(r?1:0)-(l?1:0);avatar.rotation.y+=turn*dt*2.5;const nx=avatar.position.x+Math.sin(avatar.rotation.y)*move*dt*5,nz=avatar.position.z+Math.cos(avatar.rotation.y)*move*dt*5;if(inBounds(nx,nz)){avatar.position.x=nx;avatar.position.z=nz}speed=Math.abs(move)*5;$('speedValue').textContent=Math.round(speed*3.6);$('gear').textContent='PIYODA';return}
 const forward=keys.KeyW||keys.ArrowUp,back=keys.KeyS||keys.ArrowDown,left=keys.KeyA||keys.ArrowLeft,right=keys.KeyD||keys.ArrowRight,brake=keys.Shift||keys.Space;
 const spec=cars.find(c=>c.id===state.car)||cars[0];if(forward&&fuel>0)speed+=spec.acc*dt;if(back)speed-=spec.acc*dt*.8;
 if(!forward&&!back)speed*=Math.pow(.986,dt*60);if(brake)speed*=Math.pow(.91,dt*60);
 speed=clamp(speed,-22,spec.max/3.6*1.25);const steer=(left?1:0)-(right?1:0);
 if(Math.abs(speed)>.25)heading+=steer*dt*(.65+Math.min(Math.abs(speed)/22,1))*Math.sign(speed);
 const nx=car.position.x+Math.sin(heading)*speed*dt,nz=car.position.z+Math.cos(heading)*speed*dt;
 if(inBounds(nx,nz)){car.position.x=nx;car.position.z=nz}else{speed=0;toast('Hudud chegarasi! Bu yerdan chiqib bo‘lmaydi.')}
 checkTrafficFine();
 const road=nearestRoad(car.position.x,car.position.z);if(road&&road.d>14)speed*=Math.pow(.97,dt*60);
 car.rotation.y=heading;car.position.y=0;
 if(Math.abs(speed)>1){fuel=Math.max(0,fuel-dt*(Math.abs(speed)/35)*.018);if(fuel===0)speed=0}
 $('speedValue').textContent=Math.round(Math.abs(speed)*3.6);$('gear').textContent=speed<-.5?'R':speed>.5?'D':'N';ui();
}
function updateCamera(){
 if(playerMode){const off=new THREE.Vector3(Math.sin(avatar.rotation.y)*-7,3.2,Math.cos(avatar.rotation.y)*-7);camera.position.lerp(avatar.position.clone().add(off),.12);camera.lookAt(avatar.position.x,avatar.position.y+1.3,avatar.position.z);return}
 if(followCam){const dist=followCam===true?12:10,height=followCam===true?6:2.2;const offset=new THREE.Vector3(Math.sin(heading)*-dist,height,Math.cos(heading)*-dist);camera.position.lerp(car.position.clone().add(offset),.09);camera.lookAt(car.position.x,car.position.y+1.2,car.position.z)}
 else{camera.position.lerp(car.position.clone().add(new THREE.Vector3(0,2.1,0)),.2);camera.rotation.set(0,heading+Math.PI,0)}
}
function animate(now=performance.now()){requestAnimationFrame(animate);const dt=Math.min((now-last)/1000,.04);last=now;updateSeason(dt);updateCityLife(dt);updateFireworks(dt);updateCar(dt);updateCamera();if(now-lastVisibility>600){updateVisibility();lastVisibility=now}renderer.render(scene,camera);if(job&&job.marker){job.marker.rotation.y+=dt;const d=car.position.distanceTo(job.marker.position);if(d<13)completeJob()}if(now-lastMini>250){drawMiniMap();lastMini=now}const pos=playerMode?avatar.position:car.position;const nearSalon=pos.distanceTo(salonPos)<38;const nearCar=playerMode&&avatar.position.distanceTo(car.position)<9;$('prompt').style.display=(nearSalon||nearCar)?'block':'none';$('prompt').textContent=nearSalon?'E — AVTOSALON':(nearCar?'F — MASHINAGA O‘TIRISH':'');$('actionBtn').style.display=playerMode?'block':'none';$('actionBtn').textContent='F — MASHINAGA O‘TIRISH';}
function drawMiniMap(){const c=$('minimap');if(!c)return;const g=c.getContext('2d'),w=c.width;g.clearRect(0,0,w,w);g.fillStyle='#c5c8a8';g.fillRect(0,0,w,w);g.strokeStyle='#596168';g.lineWidth=1.7;for(const r of roads){g.beginPath();g.moveTo(w/2+r.a.x/45,w/2+r.a.z/45);g.lineTo(w/2+r.b.x/45,w/2+r.b.z/45);g.stroke()}if(car){g.fillStyle='#e54836';g.beginPath();g.arc(w/2+car.position.x/230,w/2+car.position.z/230,5,0,Math.PI*2);g.fill()}}
function openModal(title,desc,html){$('modalTitle').textContent=title;$('modalDesc').textContent=desc;$('modalContent').innerHTML=html;$('modal').classList.remove('hidden')}
function closeModal(){$('modal').classList.add('hidden')}
function salon(){const html=cars.map(c=>'<div class="carOption"><div><b>🚘 '+c.name+'</b><small>Tezlik: '+c.max+' km/h · '+(c.price?c.price.toLocaleString('uz-UZ')+' so‘m':'Boshlang‘ich mashina')+'</small></div><button data-buy="'+c.id+'">'+(state.owned.includes(c.id)?(state.car===c.id?'TANLANGAN':'HAYDASH'):(state.money>=c.price?'SOTIB OLISH':'MABLAG‘ YETARLI EMAS'))+'</button></div>').join('');openModal('🚘 Avtosalon','Pul: '+state.money.toLocaleString('uz-UZ')+' so‘m',html)}
function chooseCar(id){const c=cars.find(x=>x.id===id);if(!c)return;if(!state.owned.includes(id)){if(state.money<c.price){toast('Mablag‘ yetarli emas');return}state.money-=c.price;state.owned.push(id)}state.car=id;if(carPaint)carPaint.color.setHex(c.color);ui();save();salon();toast(c.name+' tanlandi')}
function chooseJob(){openModal('Ish tanlash','Vazifani bajaring va pul ishlang.','<div class="jobOption"><div><b>🚕 Taksi</b><small>Yo‘lovchini olib, manzilga eltish</small></div><button data-job="taxi">BOSHLASH</button></div><div class="jobOption"><div><b>📦 Yetkazib berish</b><small>Buyurtmani belgilangan joyga eltish</small></div><button data-job="delivery">BOSHLASH</button></div><div class="jobOption"><div><b>🚚 Yuk tashish</b><small>Yukni omborga olib borish</small></div><button data-job="cargo">BOSHLASH</button></div>')}
function startJob(type){if(job?.marker)scene.remove(job.marker);const angle=Math.random()*Math.PI*2,dist=250+Math.random()*450;const p=car.position.clone().add(new THREE.Vector3(Math.sin(angle)*dist,0,Math.cos(angle)*dist));p.x=clamp(p.x,toXZ(MID.lat,B.west).x+100,toXZ(MID.lat,B.east).x-100);p.z=clamp(p.z,toXZ(B.north,MID.lon).z+100,toXZ(B.south,MID.lon).z-100);const marker=new THREE.Mesh(new THREE.CylinderGeometry(5,5,1,24),mat(0x32bd70));marker.position.set(p.x,.6,p.z);scene.add(marker);job={type,marker,pay:type==='taxi'?7000:type==='delivery'?9000:12000};$('jobTitle').textContent=type==='taxi'?'Taksi':type==='delivery'?'Yetkazib berish':'Yuk tashish';$('jobText').textContent='Yashil belgiga boring. Mukofot: '+job.pay.toLocaleString('uz-UZ')+' so‘m';$('jobButton').textContent='VAZIFANI BEKOR QILISH';closeModal();toast('Vazifa boshlandi! Yashil belgiga boring.')}
function completeJob(){if(!job)return;const reward=job.pay;state.money+=reward;scene.remove(job.marker);job=null;save();ui();$('jobTitle').textContent='Vazifa bajarildi!';$('jobText').textContent='Mukofot hisobingizga qo‘shildi.';$('jobButton').textContent='YANGI ISH';toast('Ajoyib! Mukofot: '+reward.toLocaleString('uz-UZ')+' so‘m.')}
function togglePlayer(){
 if(!playerMode){if(Math.abs(speed)>2){toast('Avval mashinani to‘xtating');return}playerMode=true;avatar.position.copy(car.position);avatar.position.x+=2.4;avatar.rotation.y=heading;avatar.visible=true;car.visible=true;speed=0;toast('Mashinadan tushdingiz. WASD bilan yuring.')}
 else{if(avatar.position.distanceTo(car.position)>10){toast('Mashina yoniga yaqinlashing');return}playerMode=false;avatar.visible=false;heading=car.rotation.y;speed=0;toast('Mashinaga o‘tirdingiz')}
}
function addEvents(){
 addEventListener('keydown',e=>{keys[e.code]=true;if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code))e.preventDefault();if(e.repeat)return;if(e.code==='KeyC'&&!playerMode){followCam=followCam===true?false:true;toast(followCam?'Uchinchi shaxs kamerasi':'Salon kamerasi')}if(e.code==='KeyE'&&(playerMode?avatar.position:car.position).distanceTo(salonPos)<40)salon();if(e.code==='KeyF')togglePlayer();if(e.code==='KeyR'&&!playerMode){const r=nearestRoad(car.position.x,car.position.z);if(r){car.position.x=r.x;car.position.z=r.z;speed=0}}if(e.code==='Escape')closeModal()});
 addEventListener('keyup',e=>keys[e.code]=false);
 $('closeModal').onclick=closeModal;$('actionBtn').onclick=togglePlayer;$('jobButton').onclick=()=>job?(scene.remove(job.marker),job=null,$('jobTitle').textContent='Erkin sayohat',$('jobText').textContent='Vazifa bekor qilindi.',$('jobButton').textContent='ISH TANLASH'):chooseJob();
 $('modalContent').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.buy)chooseCar(b.dataset.buy);if(b.dataset.job)startJob(b.dataset.job)});
 document.querySelectorAll('[data-key]').forEach(b=>{const k=b.dataset.key;b.addEventListener('pointerdown',e=>{e.preventDefault();try{b.setPointerCapture(e.pointerId)}catch{}keys[k]=true});const release=e=>{keys[k]=false};['pointerup','pointerleave','pointercancel','lostpointercapture'].forEach(ev=>b.addEventListener(ev,release))});
 addEventListener('resize',resize);$('modal').addEventListener('click',e=>{if(e.target===$('modal'))closeModal()});
}
function resize(){if(!renderer||!camera)return;camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight)}
init();ui();
})();