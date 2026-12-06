import {assets, artURLs} from './assets.js';
import {Game} from './Game.js';
import {Player} from './Player.js';
import {bindInput} from './input.js';
import {landsOnPlatform} from './collision.js';


const [room, orbit, garden, cat, wreck, hammock, dish, poses,workshop,exterior,impact,survivor,meteor]=Object.values(assets).map(src=>{const img=new Image();img.src=src;return img});
const ctx=screenContext();
const canvas=ctx.canvas, scene=document.querySelector('main');
let view=960, tall=540, offsetY=0;
function resize(){
 const w=canvas.clientWidth||window.innerWidth||960,h=canvas.clientHeight||window.innerHeight||540,ratio=Math.min(devicePixelRatio||1,2);
 canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
 const scale=Math.min(h/540,w/540);
 view=w/scale;tall=h/scale;offsetY=(tall-540)*.70;
 ctx.imageSmoothingQuality='high';
 ctx.setTransform(canvas.width/view,0,0,canvas.height/tall,0,0);
}
resize();window.addEventListener('resize',resize);
expand.hidden=!document.fullscreenEnabled;
expand.onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await scene.requestFullscreen()}catch{}expand.blur()};

function screenContext(){return document.getElementById('screen').getContext('2d')}
const keys=new Set();let mode='home',frozen=false,clock=0,cam=0,x=170,y=400,vy=0,ground=true,face=1,score=0,reach=0,platforms=[],stock=0,walking=false;
try{stock=Number(localStorage.getItem('meow-demo-stock'))||0}catch{}
const floor=495, bed=306, bowl=58, feedAt=bowl+51, bench=544, edge=1875, bedY=422;
const ease=t=>t*t*(3-2*t);
const clamp01=t=>Math.max(0,Math.min(1,t));
let energy=65, padded=false, restTime=0;
try{
 const saved=localStorage.getItem('meow-cat-energy');
 if(saved!==null && Number.isFinite(Number(saved)))energy=Math.max(0,Math.min(100,Math.round(Number(saved))));
 padded=localStorage.getItem('meow-padded-bed')==='yes';
}catch{}
function changeEnergy(points,source){
 if(points<0){const k=progress.sleepPoints>=progress.foodPoints?'sleepPoints':'foodPoints';progress[k]=Math.max(0,progress[k]+points)}
 else progress[source]=Math.min(50,progress[source]+points);
 energy=progress.sleepPoints+progress.foodPoints;save();
}
let feedingSide=1, destination=null;
function bedMotion(){
 if(activity==='sleep')return 4+3*Math.sin(elapsed*8)*Math.exp(-elapsed*2.7)+.4*Math.sin(elapsed*2);
 if(activity==='wake')return 4*(1-clamp01(elapsed/.4));
 return 0;
}
let activity='', elapsed=0, startX=0, power=false;
try{power=localStorage.getItem('meow-hangar-powered')==='yes'}catch{}
const gateButton=document.getElementById('gate'),terminalBox=document.getElementById('terminal');
let atTerminal=false, idleTime=0,idlePose=-1,idleAge=0,idleDuration=0;
function stir(){idleTime=0;idlePose=-1;idleAge=0}
function liveIdle(dt){
 if(walking||!ground||activity||destination||atTerminal){stir();return}
 idleTime+=dt;if(idleTime<5)return;
 if(idlePose<0||idleAge>=idleDuration){
  const next=idlePose<0?Math.floor(Math.random()*4):(idlePose+1+Math.floor(Math.random()*3))%4;
  idlePose=next;idleAge=0;idleDuration=3+Math.random()*4;
 }
 idleAge+=dt;
}
const isAtGate=()=>x>=edge-240;
gateButton.onclick=()=>{
 if(mode!=='home'||frozen||activity||atTerminal)return;
 stir();keys.clear();
 if(isAtGate())reset('run');
 else destination=targets.find(t=>t.name==='exit');
};
const termInfo=document.getElementById('termInfo');

const art={};
for(const [id,url] of Object.entries(artURLs)){art[id]=new Image();art[id].src=url}
const types=['fish','metal','battery'];
const resourceNames=['рыбки','металл','батареи'];
const furnishing={berth:'Гамак',feeder:'Кормушка',station:'Верстак'};
let furnishingKind='berth', previewLevel=1;
const fresh={sleepPoints:Math.ceil(energy/2),foodPoints:Math.floor(energy/2),bayPower:false,shipStage:0,order:false,packed:false,berth:1,feeder:1,station:1,berthMax:1,feederMax:1,stationMax:1,fish:0,metal:0,battery:stock,jet:0,charges:0,repair:power?1:0,antenna:false,lesson:false,best:0,departed:false};
const progress={...fresh};
try{
 const data=JSON.parse(localStorage.getItem('meow-station-v2'));
 if(data && data.shipStage===undefined){
  progress.bayPower=!!(data.repair||power);progress.shipStage=[0,0,2,6,9][data.repair]||0;
 }
 if(data)for(const k of Object.keys(furnishing)){
  progress[k]=3;progress[k+'Max']=3;
 }
 if(data)for(const k of Object.keys(progress)){
  if(typeof progress[k]==='boolean'){if(typeof data[k]==='boolean')progress[k]=data[k]}
  else if(Number.isSafeInteger(data[k])&&data[k]>=0)progress[k]=data[k];
 }
}catch{}
progress.jet=Math.min(progress.jet,2);for(const k of Object.keys(furnishing)){
 progress[k+'Max']=Math.min(10,Math.max(1,progress[k+'Max']));
 progress[k]=Math.min(progress[k+'Max'],Math.max(1,progress[k]));
}progress.repair=Math.min(progress.repair,4);
progress.shipStage=Math.min(9,progress.shipStage);
progress.sleepPoints=Math.min(50,progress.sleepPoints);progress.foodPoints=Math.min(50,progress.foodPoints);
energy=progress.sleepPoints+progress.foodPoints;
function save(){try{localStorage.setItem('meow-station-v2',JSON.stringify(progress))}catch{}}
let tab='gear',flight=0,gliding=false,jumpAt=-10,landAt=-10,runBag=[0,0,0],won=false,notice='',noticeUntil=0,chargeAnimation=-10;
const statline=()=>types.map((k,i)=>resourceNames[i]+' '+progress[k]).join(' · ');
function paintSprite(id,cx,bottom,w,h){
 const img=art[id];if(!img||!img.naturalWidth)return;
 const scale=Math.min(w/img.width,h/img.height),iw=img.width*scale,ih=img.height*scale;
 ctx.drawImage(img,cx-iw/2,bottom-ih,iw,ih)
}
function costText(cost){return types.map((k,i)=>cost[i]?resourceNames[i]+' ×'+cost[i]:'').filter(Boolean).join(' · ')}
function canBuy(cost){return types.every((k,i)=>progress[k]>=cost[i])}
function shopButton(text,fn,cost){
 const el=document.createElement('button');el.type='button';el.textContent=text+(cost?' · '+costText(cost):'');
 el.disabled=!!cost&&!canBuy(cost);el.onclick=()=>{
  if(!atTerminal||frozen||!el.isConnected||cost&&!canBuy(cost))return;
  if(cost)types.forEach((k,i)=>progress[k]-=cost[i]);
  fn();save();shop();ui()
 };return el
}
const shopBody=document.getElementById('shopBody');
function pic(key){const i=document.createElement('img');i.src=artURLs[key];i.alt='';return i}
const parts=[
 ['Посадочные опоры','Сними аварийные подпорки и поставь шаттл на три стойки.',4,0],
 ['Силовое ядро','Верни питание бортовым системам.',5,2],
 ['Сопло двигателя','Собери кормовую секцию двигателя.',6,0],
 ['Хвостовой киль','Восстанови вертикальный стабилизатор.',6,0],
 ['Крыло','Закрепи бирюзовое крыло на боковом лонжероне.',7,0],
 ['Носовой обтекатель','Закрой открытый носовой каркас.',7,0],
 ['Фонарь кабины','Установи остекление с электрообогревом.',8,1],
 ['Панели обшивки','Закрой открытые рёбра корпуса.',10,0],
 ['Антенна связи','Подключи антенну и навигационные огни.',8,2]
];
function partCost(i){return [0,Math.max(1,(4+2*i)-Math.floor(progress.station/3)),parts[i][3]]}
function shop(){
 const nav=document.getElementById('shopTabs');nav.innerHTML='';
 for(const [key,name] of [['gear','Ранец'],['room','Мебель'],['ship','Детали шаттла']]){
  const b=shopButton(name,()=>{tab=key;previewLevel=progress[furnishingKind]});b.setAttribute('aria-pressed',String(tab===key));nav.append(b)
 }
 termInfo.textContent=statline();shopBody.innerHTML='';
 const title=document.createElement('h3'),desc=document.createElement('p'),tools=document.createElement('div');tools.className='shopChoices';
 shopBody.append(title,desc,tools);
 if(tab==='gear'){
  const img=pic('pack'+(progress.charges?0:3));shopBody.prepend(img);
  title.textContent=progress.jet?'Реактивный ранец · запас запусков: '+progress.charges:'Самодельный ранец';
  desc.textContent='Дважды нажми пробел или кнопку прыжка. В верхней орбите обходи астероиды стрелками ↑ и ↓. Один запуск — '+(progress.jet===2?20:15)+' секунд.';
  if(!progress.jet)tools.append(shopButton('Собрать ранец',()=>{progress.jet=1},[0,2,0]));
  else{
   const available=Math.floor(progress.battery/3);
   const qty=document.createElement('input');qty.type='range';qty.min='1';qty.max=String(available);qty.value='1';qty.style.width='min(240px,45vw)';qty.disabled=!available;qty.max=String(Math.max(1,available));
   const label=document.createElement('label');label.append('Запусков ',qty);
   const count=document.createElement('output');label.className='chargeDial';label.append(count);const charge=document.createElement('button');
   function price(){
    const n=qty.valueAsNumber;count.textContent=available?n:0;charge.disabled=!Number.isSafeInteger(n)||n<1||n>available;
    charge.textContent=charge.disabled?'Нужно 3 батареи':'Купить запуски · батареи ×'+(3*n);
   }
   qty.oninput=price;price();
   charge.onclick=()=>{const n=qty.valueAsNumber;if(!atTerminal||frozen||!charge.isConnected||!Number.isSafeInteger(n)||n<1||3*n>progress.battery)return;
    progress.battery-=3*n;progress.charges+=n;chargeAnimation=performance.now();save();shop();ui()};
   tools.append(label,charge);
   if(available>1)tools.append(shopButton('Зарядить на все '+available,()=>{progress.charges+=available;chargeAnimation=performance.now()},[0,0,3*available]));
   if(progress.jet===1)tools.append(shopButton('Увеличить полёт до 20 с',()=>progress.jet=2,[0,3,2]));
   if(performance.now()-chargeAnimation<1500&&chargeAnimation>0){
    const t=chargeAnimation;
    for(let i=0;i<5;i++)setTimeout(()=>{if(img.isConnected&&chargeAnimation===t)img.src=artURLs['pack'+(i===4?0:i+4)]},i*250)
   }
  }
 }else if(tab==='room'){
  const k=furnishingKind,n=previewLevel,max=progress[k+'Max'];
  const filters=document.createElement('div');filters.className='shopChoices';shopBody.prepend(filters);
  for(const [kind,name] of Object.entries(furnishing))filters.append(shopButton(name,()=>{furnishingKind=kind;previewLevel=progress[kind]}));
  const grid=document.createElement('div');grid.className='catalog';filters.after(grid);
  for(let i=1;i<=10;i++){const btn=shopButton('',()=>previewLevel=i);btn.append(pic(k+i),String(i));btn.setAttribute('aria-pressed',String(i===n));grid.append(btn)}
  title.textContent=furnishing[k]+' · уровень '+n+' из 10';title.after(pic(k+n));
  desc.textContent={berth:'С каждым уровнем сон быстрее восстанавливает силы.',feeder:'С каждым уровнем порция даёт больше энергии.',station:'Каждые три уровня верстака экономят единицу металла при изготовлении деталей.'}[k];
  if(progress[k]===n)tools.append('Установлено');
  else if(n<=max)tools.append(shopButton('Установить',()=>progress[k]=n));
  else if(n===max+1)tools.append(shopButton('Улучшить',()=>{progress[k]=progress[k+'Max']=n},[n*n,0,0]));
  else tools.append('Сначала открой уровень '+(max+1)+'.');
 }else{
  const i=progress.shipStage,part=parts[i];
  if(!progress.bayPower){
   title.textContent='Подать питание в ангар';desc.textContent='Восстанови кабель и подключи резервную батарею шлюза.';
   tools.append(shopButton('Подключить питание',()=>progress.bayPower=true,[0,2,1]));
  }else if(!part){title.textContent='Шаттл восстановлен';desc.textContent='Все девять деталей установлены.'}
  else if(!progress.order){title.textContent='Осмотреть шаттл';desc.textContent='Выйди из верстака и войди в ангар, чтобы получить задание.'}
  else{shopBody.prepend(pic('component'+i));title.textContent=part[0];
   desc.textContent=progress.packed?'Деталь готова. Отнеси её в ангар.':part[1];
   if(!progress.packed)tools.append(shopButton('Изготовить деталь',()=>progress.packed=true,partCost(i)));
  }
 }
}
function endRun(reason){
 if(mode==='lost')return;
 mode='lost';loss=reason;keys.clear();flight=0;gliding=false;
 progress.best=Math.max(progress.best,Math.floor(reach/35));save();ui()
}
function collect(type){
 progress[types[type]]++;runBag[type]++;score++;save()
}
function randomResource(){const roll=Math.random();return roll<.43?0:roll<.75?1:2}
function placeResource(p){
 p.cell=Math.random()<.86;
 p.resource=randomResource();
 const obstacle=p.hazard||p.drone;
 const jump=obstacle||Math.random()<.43;
 if(jump){
  const takeoff=obstacle?p.w/2-82:130+Math.random()*(p.w-325);
  const t=.14+Math.random()*.42;
  p.lootX=p.x+takeoff+runSpeed*t;
  p.lootY=p.y-27-525*t+690*t*t;
 }else{
  p.lootX=p.x+140+Math.random()*(p.w-180);
  p.lootY=p.y-23-Math.random()*21;
 }
}
let lift=0,airAge=0,entryY=0,nextGate=0,gateNumber=0,skyObjects=[],landing=null;
function launchPack(){
 progress.charges--;flight=progress.jet===2?20:15;airAge=0;entryY=y;lift=0;
 gliding=false;vy=0;jumpAt=-10;nextGate=x+680;gateNumber=0;skyObjects=[];landing=null;save();ui()
}
function fly(dt){
 airAge+=dt;if(airAge>=1.3)flight=Math.max(0,flight-dt);ground=false;
 const direction=Number(keys.has('ArrowDown'))-Number(keys.has('ArrowUp')||keys.has('KeyW'));
 if(airAge<1.3){
  lift=ease(clamp01(airAge/1.3));y=entryY+(185-entryY)*lift;vy=-130*(1-lift);
 }else{
  lift=1;vy+=(direction*250-vy)*Math.min(1,dt*10);
  y=Math.max(65,Math.min(452,y+vy*dt));
 }
 while(nextGate<x+view+160){
  const lane=90+Math.random()*280;
  const rockY=lane<225?lane+100:lane-100;
  skyObjects.push({x:nextGate,y:rockY,r:25+gateNumber%3*3,rock:true,n:gateNumber});
  skyObjects.push({x:nextGate-45+Math.random()*65,y:lane,r:16,type:randomResource(),n:gateNumber});
  nextGate+=(reach/35>=240?270:300)+Math.random()*125;gateNumber++;
 }
 skyObjects=skyObjects.filter(o=>o.x>x-400&&!o.taken);
 if(airAge>=1.3)for(const o of skyObjects){
  if(Math.hypot(o.x-x,skyObjectY(o)-(y-27))>o.r+(o.rock?13:18))continue;
  if(o.rock){endRun('Столкновение с астероидом');return}
  o.taken=true;
  if(o.type===3){progress.antenna=true;notice='Антенна найдена';noticeUntil=clock+3;save()}else collect(o.type)
 }
 if(!flight){
  const safe=p=>!p.hazard&&!p.drone&&p.x+p.w-55>=x+245;
  while(!platforms.some(safe))extendRoute(platforms[platforms.length-1].x+900);
  const p=platforms.find(safe);
  const target=Math.max(x+245,p.x+55);
  landing={start:x,target,from:y,to:p.y};gliding=true;vy=80;
 }
}
function descend(){
 const t=clamp01((x-landing.start)/(landing.target-landing.start));
 lift=1-ease(t);y=landing.to+(landing.from-landing.to)*lift;
 if(t>=1){y=landing.to;vy=0;ground=true;landAt=clock;gliding=false;landing=null;skyObjects=[]}
}
function skyObjectY(o){return o.y+(o.rock?12*Math.sin(clock*1.1+o.n):0)}
function drawUpper(){
 if(!lift)return;
 ctx.save();ctx.globalAlpha=lift;
 const bg=art.upper,scale=Math.max(view/bg.width,tall/bg.height)*1.08;
 const w=bg.width*scale,h=bg.height*scale;
 ctx.drawImage(bg,(view-w)*(.5+.32*Math.sin(cam/3900)),(tall-h)*.5,w,h);
 ctx.translate(0,offsetY-(1-lift)*620);
 for(const o of skyObjects){
  if(o.taken||o.x-cam>view+45||o.x<cam-45)continue;
  const py=skyObjectY(o);
  if(o.rock){ctx.save();ctx.translate(o.x-cam,py);ctx.rotate(clock*.24+o.n);paintSprite('rock'+o.n%3,0,o.r,o.r*2.35,o.r*2);ctx.restore()}
  else paintSprite('loot'+((o.type===3&&Math.sin(clock*5)>0?8:4)+o.type),o.x-cam,py+o.r,o.r*2.2,o.r*2)
 }ctx.restore()
}

document.getElementById('closeTerm').onclick=()=>{atTerminal=false;ui()};
function nearby(){
 if(!ground)return '';
 if(Math.abs(x-bed)<95)return 'bed';
 if(Math.abs(x-bowl)<88)return 'bowl';
 if(Math.abs(x-bench)<73)return 'bench';
 return x>=edge-80?'exit':'';
}
const bayDoor=document.getElementById('bayDoor'),bayPanel=document.getElementById('bayPanel'),installPart=document.getElementById('installPart');
function bayUI(){
 const i=progress.shipStage,part=parts[i];
 document.getElementById('bayTitle').textContent='Ангар · '+(i+1)+'/10';
 document.getElementById('bayInfo').textContent=part?part[0]+' · '+(progress.packed?'деталь доставлена':part[1]+' Верстак: '+costText(partCost(i))):'Шаттл полностью восстановлен и готов к полёту.';
 document.getElementById("launchEarth").hidden=i!==9;installPart.hidden=!progress.packed||!part;installPart.textContent='Установить: '+(part?.[0]||'');
}
bayDoor.onclick=()=>{if(mode!=='home'||activity||atTerminal||!progress.bayPower||frozen)return;mode='bay';keys.clear();destination=null;progress.order=progress.shipStage<9;save();bayUI();ui()};
installPart.onclick=()=>{if(mode!=='bay'||!progress.packed||progress.shipStage>=9)return;progress.shipStage++;progress.packed=false;progress.order=progress.shipStage<9;save();bayUI()};
document.getElementById('leaveBay').onclick=()=>reset('home');
let endingFrame=0;
function showEnding(n){
 endingFrame=n;mode='ending';keys.clear();
 const panel=document.getElementById('endingView'),img=document.getElementById('endingImage'),btn=document.getElementById('endingNext');
 panel.hidden=false;img.src=artURLs['ending'+n];img.alt=['Кот поднимается на борт','Шаттл возвращается на Землю','Мяу, приём! Я дома.'][n];
 btn.textContent=n===2?'Посмотреть финал ещё раз':'Далее →';btn.focus();
 if(n===2){progress.departed=true;save()}
}
document.getElementById('launchEarth').onclick=()=>{if(mode==='bay'&&progress.shipStage===9)showEnding(0)};
document.getElementById('endingNext').onclick=()=>showEnding((endingFrame+1)%3);
let hudKey='';
function ui(){
 bayPanel.hidden=mode!=='bay';bayDoor.hidden=mode!=='home'||!!activity||atTerminal||frozen||!progress.bayPower;
 scene.dataset.mode=mode;
 terminalBox.hidden=!atTerminal;
 if(flight>0)scene.setAttribute('data-flying','');else scene.removeAttribute('data-flying');
 gateButton.hidden=mode!=='home'||!!activity||atTerminal||frozen;
 gateButton.disabled=energy===0;retry.disabled=energy===0;
 gateButton.classList.toggle('ready',isAtGate());
 gateButton.textContent=energy===0?'Нет сил · поешь или поспи':isAtGate()?'Начать вылазку  →':'К пробоине  →';

 const spot=nearby();
 const label=mode==='lost'?'На станцию':activity==='sleep'?'Проснуться':activity?'':({bed:'Отдохнуть',bowl:'Поесть',bench:'Открыть верстак',exit:''}[spot]||'');
 result.hidden=mode!=='lost';
 if(mode==='lost'){outcome.textContent=loss||'Капсула подобрала кота';summary.textContent=loss==='Курс на Землю!'?'Шаттл покинул станцию. Кот возвращается домой.':Math.floor(reach/35)+' м · Рекорд '+progress.best+' м · Доставлено: '+runBag.map((n,i)=>resourceNames[i]+' ×'+n).join(', ')}
 action.classList.toggle('launch',mode==='home'&&spot==='exit');
 action.hidden=atTerminal||frozen||mode!=='home'||!label;action.disabled=frozen;
 action.textContent=label;pause.hidden=mode==='lost'||mode==='bay';pause.textContent=frozen?'Продолжить':'Пауза';
 const status=mode==='home'?'Энергия '+energy+'% · Сон '+progress.sleepPoints+'/50 · Сытость '+progress.foodPoints+'/50':mode==='run'?Math.floor(reach/35)+' м'+(progress.jet?' · 🚀 '+progress.charges:'')+(flight?' · '+Math.ceil(flight)+' с':''):'';
 const counts=mode==='home'?types.map(k=>progress[k]):runBag;
 const sig=mode+status+'|'+counts.join(',');
 if(sig!==hudKey){hudKey=sig;hud.textContent=status;
  if(mode==='run'||mode==='home')counts.forEach((value,i)=>{const chip=document.createElement('span');chip.className='lootChip';const icon=pic('loot'+(4+i));icon.alt=resourceNames[i];chip.append(icon,String(value));hud.append(chip)})
 }
 const tip=mode==='lost'?'':mode==='home'?(activity==='inspect'?'Питание ангара восстановлено':activity||spot?'':x<700?'Щёлкни по лежанке, миске или верстаку · ← → ходить · Пробел прыгать':'Пробоина дальше справа  →'):'';
 if(hint.textContent!==tip)hint.textContent=tip;
}
function interact(){
 stir();if(atTerminal||frozen)return;
 if(mode==='lost'){reset('home');return}
 if(mode!=='home')return;
 if(activity==='sleep'){activity='wake';elapsed=0;ui();return}
 if(activity)return;
 const spot=nearby();
 if(spot==='bench'){
  atTerminal=true;shop();walking=false;keys.clear();stir();ui();return
 }
 if(spot==='exit'){reset('run');return}
 if(!spot)return;
 activity=spot==='bed'?'bedJump':'approach';elapsed=0;startX=x;
 feedingSide=-1;face=activity==='bedJump'?(x>bed?-1:1):feedingSide;
 walking=false;keys.clear();ui();
}
function mealTime(){return 6.5/(1+.15*(progress.feeder-1))}
function homeAction(dt){
 elapsed+=dt;
 if(activity==='approach'){
  const target=feedAt, distance=target-x;
  x+=Math.sign(distance)*Math.min(Math.abs(distance),dt*150);
  walking=Math.abs(distance)>1;
  if(!walking){activity='eat';elapsed=0}
 }else if(activity==='bedJump'||activity==='wake'){
  const wake=activity==='wake',t=clamp01((elapsed-(wake?.38:.13))/.53);
  x=wake?bed+face*75*ease(t):startX+(bed-startX)*ease(t);
  y=(wake?bedY+(floor-bedY)*t:floor+(bedY-floor)*t)-4*65*t*(1-t);
  if(t===1){activity=wake?'':'sleep';elapsed=0;restTime=0}
 }else if(activity==='sleep'){
  restTime+=dt;
  const interval=1.35/(1+.50*(progress.berth-1));
  if(restTime>=interval){restTime-=interval;changeEnergy(1,'sleepPoints')}
 }else if((activity==='eat'&&elapsed>=mealTime())||(activity==='inspect'&&elapsed>=2.3)){
  if(activity==='eat')changeEnergy(4+2*progress.feeder,'foodPoints');
  activity='';elapsed=0;
 }
 ui();
}
function reset(next){if(next==='run'&&energy<=0)return;lift=0;landing=null;skyObjects=[];flight=0;gliding=false;jumpAt=landAt=-10;noticeUntil=0;runBag=[0,0,0];atTerminal=false;stir();destination=null;canvas.style.cursor='';document.activeElement?.blur();activity='';elapsed=0;face=1;countdown=next==='run'?3:0;loss='';mode=next;keys.clear();frozen=false;cam=0;x=next==='home'?422:70;y=next==='home'?floor:408;vy=0;ground=true;walking=false;score=0;reach=0;platforms=[{x:0,y:408,w:310,id:0}];if(next==='run')extendRoute();game.resetClock();ui()}
action.onclick=()=>{destination=null;interact()};
retry.onclick=()=>reset('run');
returnHome.onclick=()=>reset('home');
function toggle(){if(mode==='lost'||mode==='bay')return;frozen=!frozen;keys.clear();game.resetClock();ui()}pause.onclick=toggle;
document.addEventListener('visibilitychange',()=>{if(!chapter&&document.hidden&&!frozen&&mode!=='lost')toggle()});
function press(k){
 if(mode==='ending'||atTerminal||activity||frozen||countdown>0||mode==='lost'||mode==='bay')return;
 stir();destination=null;
 if(k==='Space'&&mode==='run'&&!ground&&!flight&&!gliding&&clock-jumpAt<=.52&&progress.jet&&progress.charges){
  launchPack()
 }else if(['Space','KeyW','ArrowUp'].includes(k)&&ground&&!flight&&!keys.has(k)){
  vy=-Player.jumpSpeed;ground=false;jumpAt=k==='Space'?clock:-10
 }
 keys.add(k)
}

const targets=[
 {name:'bed',left:bed-128,right:bed+128,top:325,bottom:floor+2,at:bed+42},
 {name:'bowl',left:bowl-41,right:bowl+41,top:floor-39,bottom:floor+12,at:feedAt},
 {name:'bench',left:bench-104,right:bench+85,top:287,bottom:487,at:bench},
 {name:'exit',left:edge-82,right:edge+118,top:floor-115,bottom:floor+20,at:edge-20}
];
function hitTarget(event){
 if(mode!=='home'||atTerminal||frozen||(!ground)||(activity&&activity!=='sleep'))return null;
 const rect=canvas.getBoundingClientRect(),camera=homeCamera();
 const px=camera.left+(event.clientX-rect.left)*view/rect.width/camera.zoom;
 const py=camera.top+(event.clientY-rect.top)*tall/rect.height/camera.zoom;
 return targets.find(t=>px>=t.left&&px<=t.right&&py>=t.top&&py<=t.bottom&&(!activity||t.name==='bed'))||null;
}
canvas.onpointermove=e=>{canvas.style.cursor=hitTarget(e)?'pointer':''};
canvas.onpointerdown=e=>{
 if(e.button!==0)return;
 if(mode==='run'){press('Space');keys.delete('Space');return}
 const target=hitTarget(e);if(!target)return;stir();
 if(activity==='sleep'){interact();return}
 keys.clear();destination=target;
};
bindInput(keys,press,()=>Boolean(chapter));

const runSpeed=Player.runSpeed;
let countdown=0, loss='';
function extendRoute(limit=cam+view+240){
 while(platforms[platforms.length-1].x<limit){
  const prev=platforms[platforms.length-1], id=prev.id+1;
  let step=[-68,-48,32,55,76][Math.floor(Math.random()*5)];
  if(prev.y+step<226||prev.y+step>444)step=-step;
  const meters=(prev.x+prev.w-70)/35;
  const hazard=meters>=45&&id%(meters>=240?3:5)===0;
  const drone=!hazard&&meters>=100&&id%(meters>=240?5:8)===2;
  const wide=meters>=165&&id%4===1;
  const platform={id,x:prev.x+prev.w+(wide?88:42)+Math.random()*(wide?12:31),
   y:Math.max(226,Math.min(444,prev.y+(id===1?-32:step))),
   w:hazard||drone?436:350+Math.random()*95,hazard,drone};
  placeResource(platform);platforms.push(platform);
 }
}
function update(dt){if(mode==='bay'||atTerminal)return;clock+=dt;if(activity){homeAction(dt);return}if(countdown>0){countdown=Math.max(0,countdown-dt);return}if(mode==='home'&&destination&&Math.abs(destination.at-x)<4){
  const spot=destination.name;destination=null;walking=false;
  if(spot!=='exit')interact();
  ui();return;
 }
 const dir=mode==='run'?1:destination?Math.sign(destination.at-x):Number(keys.has('ArrowRight')||keys.has('KeyD'))-Number(keys.has('ArrowLeft')||keys.has('KeyA'));walking=!!dir;if(dir)face=dir;
x=Math.max(mode==='home'?34:cam+16,x+dir*(destination?Math.min(Math.abs(destination.at-x),275*dt):(mode==='run'?runSpeed:275)*dt));if(mode==='home')x=Math.min(edge,x);
const old=y,wasGround=ground;
if(!flight&&!gliding){vy=Player.fallingVelocity(vy,dt);y+=vy*dt;ground=false}
if(mode==='home'){if(y>=floor){y=floor;vy=0;ground=true}liveIdle(dt);ui();return}
cam=Math.max(cam,x-Math.min(270,view*.25));const oldReach=reach;reach=Math.max(reach,x-70);if(Math.floor(reach/400)>Math.floor(oldReach/400)){changeEnergy(-1);if(!energy){endRun('Силы закончились · пора поесть или поспать');return}}
extendRoute();
while(platforms.length>1&&platforms[0].x+platforms[0].w<cam-80)platforms.shift();
if(flight||gliding){if(flight)fly(dt);else descend();ui();return}
for(const p of platforms){
 const mid=p.x+p.w/2,dx=Math.abs(x-mid);
 if(!flight&&landsOnPlatform(x,y,old,vy,p)){y=p.y;ground=true;vy=0;gliding=false;if(!wasGround)landAt=clock}
 if(p.hazard&&dx<25&&y>p.y-27&&y-38<p.y){endRun('Кот попал под разряд');return}
 if(p.drone&&Math.abs(x-(p.x+p.w*.5+Math.sin(clock*1.6)*25))<22&&y>p.y-25&&y-32<p.y){endRun('Уборочный дрон преградил путь');return}
 if(p.cell&&Math.abs(x-p.lootX)<30&&Math.abs(y-27-p.lootY)<40){p.cell=false;collect(p.resource)}
}
if(y>630){endRun('Капсула подобрала кота');return}ui()}
function panorama(img){const offset=-cam*.085;const w=Math.max(1200,tall*1.5);let tile=Math.floor(-offset/w);for(let n=tile;n<=tile+Math.ceil(view/w);n++){ctx.save();ctx.translate(offset+n*w+(n%2?w:0),0);ctx.scale(n%2?-1:1,1);const sh=1536*tall/w;ctx.drawImage(img,0,(1024-sh)/2,1536,sh,0,0,w,tall);ctx.restore()}}
function polygon(points,color){
 ctx.beginPath();ctx.moveTo(...points[0]);for(const point of points.slice(1))ctx.lineTo(...point);ctx.closePath();ctx.fillStyle=color;ctx.fill();
}
const deckSheet=new Image();
deckSheet.src='images/deck-sheet.webp';
function drawDeck(p,left){
 const w=p.w;
 const sourceY=p.hazard?50:0;
 ctx.save();ctx.translate(left,p.y);
 const module=art['deck'+p.id%3];
 const count=w>330?2:1, span=w/count;
 for(let i=0;i<count;i++)ctx.drawImage(module,i*span,0,span,Math.max(18,Math.min(30,span*.105)));
 if(p.hazard){
  const m=w/2;ctx.fillStyle='#3c2332';ctx.fillRect(m-23,-6,46,6);
  for(const d of [-17,13]){ctx.fillStyle='#ffae57';ctx.fillRect(m+d,-20,5,18)}
  ctx.strokeStyle='#fff0bb';ctx.lineWidth=3;ctx.shadowColor='#ff632f';ctx.shadowBlur=10;
  ctx.beginPath();ctx.moveTo(m-15,-16);ctx.lineTo(m-5,-23+3*Math.sin(clock*20));ctx.lineTo(m+1,-12);ctx.lineTo(m+15,-19);ctx.stroke();
 }
 ctx.restore();
}
// Paint each prop once behind the cat, then only its physical front lip in front.
function furnitureLayer(front){
 const sag=bedMotion();
 ctx.save();ctx.translate(bed-126,338);ctx.scale(252/1122,(109+sag)/486);
 if(front){
  ctx.beginPath();ctx.moveTo(160,257);ctx.bezierCurveTo(365,391,636,432,870,264);
  ctx.lineTo(950,490);ctx.lineTo(110,490);ctx.closePath();ctx.clip();
 }
 ctx.drawImage(art['berth'+progress.berth],0,0,1122,486);ctx.restore();
 ctx.save();const width=progress.feeder>=6?80:64,height=progress.feeder>=7?62:24;
 ctx.translate(bowl-width/2,floor-height);ctx.scale(width/400,height/251);
 if(front){
  ctx.beginPath();ctx.moveTo(33,70);ctx.bezierCurveTo(36,149,358,146,365,69);
  ctx.lineTo(400,251);ctx.lineTo(0,251);ctx.closePath();ctx.clip();
 }
 ctx.drawImage(art['feeder'+progress.feeder],0,0,400,251);ctx.restore();
}
function homeCamera(){
 const zoom=Math.max(.94,tall/724,view/2172);
 const left=Math.max(0,Math.min(2172-view/zoom,x-view/zoom*.44));
 const top=Math.max(0,Math.min(724-tall/zoom,floor-tall/zoom*.73));
 return {left,top,zoom};
}
function drawHome(){
 const {left,top,zoom}=homeCamera();
 ctx.translate(-left*zoom,-top*zoom);ctx.scale(zoom,zoom);
 ctx.drawImage(room,0,0,2172,724);
 ctx.drawImage(art['station'+progress.station],bench-104,286,186,202);
 ctx.fillStyle='#153637';ctx.fillRect(bench-57,430,89,20);ctx.fillStyle='#ffdd98';ctx.font='bold 15px Deck, sans-serif';ctx.textAlign='center';ctx.fillText('ВЕРСТАК',bench-12,445);ctx.textAlign='left';
 if(power){ctx.save();ctx.shadowColor='#69ffcf';ctx.shadowBlur=10;ctx.fillStyle='#a1ffdb';for(let i=0;i<4;i++)ctx.fillRect(bench-43+i*15,457,11,3);ctx.restore()}
 if(!['sleep','wake','bedJump'].includes(activity)){
  const lift=clamp01((floor-y)/120);
  ctx.fillStyle='rgba(40,22,32,'+(.28-.15*lift)+')';ctx.beginPath();
  ctx.ellipse(x,floor+1,36-11*lift,5,0,0,Math.PI*2);ctx.fill();
 }
 furnitureLayer(false);
}
// Anchors are measured on the six drawings. The planted hind paw stays in place.
function pose(index,sx=1,sy=1,dy=0){
 const anchors=[83,59,103,114,127,116],bases=[498,498,498,930,930,930];
 const row=index<3?0:1,col=index%3,scale=.24;
 ctx.save();ctx.translate(0,dy);ctx.scale(sx,sy);
 ctx.drawImage(poses,col*512,row*512,512,512,-28-anchors[index]*scale,-(bases[index]-row*512)*scale,512*scale,512*scale);
 ctx.restore();
}
const chewingFrames=[];
function drawDomestic(row,col){
 if(!activity&&ground&&!walking&&idlePose>=0){
  const phase=Math.floor(idleAge*6);
  if(idlePose===0){row=7;col=Math.min(3,phase)}
  if(idlePose===1){row=11;col=[0,1,1,2,2,1,2,3][phase%8]}
  if(idlePose===2){row=phase<4?7:8;col=phase<4?phase:Math.min(3,phase-4)}
  if(idlePose===3){row=6;col=(phase%19<3)?phase%19:0}
 }
 if(activity==='eat'){
  const t=elapsed,lower=clamp01(Math.min(t/.58,(mealTime()-t)/.55));
  if(lower<.30){pose(0);return}
  if(lower<.82){pose(1);return}
  // The head bends independently while the paws stay on the deck.
  const phase=Math.round((1+Math.sin(t*12))*2);
  if(!chewingFrames[phase]){
   const frame=document.createElement('canvas');frame.width=512;frame.height=512;
   const ink=frame.getContext('2d');
   for(let u=0;u<512;u++){
    const shift=Math.round(ease(clamp01((u-325)/95))*(-50+phase*2));
    ink.drawImage(poses,1024+u,0,1,512,u,shift,1,512);
   }
   chewingFrames[phase]=frame;
  }
  ctx.drawImage(chewingFrames[phase],-28-103*.24,-498*.24,512*.24,512*.24);
  return;
 }
 if(activity==='sleep'||(activity==='wake'&&elapsed<.38)){
  const t=activity==='wake'?.53-elapsed:elapsed;
  pose(t<.13?3:t<.40?4:5,1,1+.013*Math.sin(clock*2.6),bedMotion());return;
 }
 if(activity==='bedJump'||activity==='wake'){
  row=activity==='bedJump'&&elapsed<.13?4:3;col=row===4?1:elapsed<.32?1:elapsed<.53?2:3;
 }
 ctx.drawImage(cat,col*128,row*128,128,128,-68,-121,136,136);
}
function render(){
 if(mode==='bay'){
  ctx.drawImage(art.bay,0,0,view,tall);
  const w=Math.min(view*.77,tall*1.35),h=w*307/512,base=tall*.855;
  ctx.drawImage(art['shuttle'+progress.shipStage],view*.52-w/2,base-h*[286, 285, 284, 284, 284, 284, 283, 283, 284, 284][progress.shipStage]/307,w,h);
  const size=w*.115;ctx.drawImage(cat,0,6*128,128,128,view*.12-size/2,tall*.81-size*.73,size,size);return
 }

 const home=mode==='home';
 if(home){ctx.save();drawHome()}
 else{
 const skies=[orbit,garden,wreck],phase=cam/1800,index=Math.floor(phase)%3;
 panorama(skies[index]);ctx.globalAlpha=Math.max(0,((phase%1)-.62)/.38);
 panorama(skies[(index+1)%3]);ctx.globalAlpha=1;
drawUpper();ctx.save();ctx.translate(0,offsetY+lift*(tall+600));for(const p of platforms){if(lift===1)break;const left=p.x-cam;drawDeck(p,left);const mid=left+p.w/2;
 if(p.cell)paintSprite('loot'+((Math.sin(clock*4+p.id)>.87?8:4)+p.resource),p.lootX-cam,p.lootY+14+2*Math.sin(clock*3+p.id),32,30);
 if(p.drone){
  const px=mid+Math.sin(clock*1.6)*25;
  ctx.fillStyle='#96dbbe55';ctx.beginPath();ctx.moveTo(px-9,p.y-15);ctx.lineTo(px-50,p.y-3);ctx.lineTo(px-18,p.y-2);ctx.fill();
  ctx.fillStyle='#273039';ctx.fillRect(px-17,p.y-8,34,8);ctx.fillStyle='#b59467';ctx.beginPath();ctx.ellipse(px,p.y-10,18,11,0,Math.PI,0);ctx.fill();ctx.fillRect(px-18,p.y-10,36,4);ctx.fillStyle='#93f1c7';ctx.fillRect(px-15,p.y-13,9,3)
 }
}ctx.restore()}
let row=6,col=mode==='home'?0:4;if(!ground){row=3;col+=vy<-130?1:vy<100?2:3}else if(walking&&mode==='run'){row=2;col+=Math.floor(clock*12)%4}else if(walking){const frame=Math.floor(clock*10)%8;row=Math.floor(frame/4);col+=frame%4}
ctx.save();ctx.translate(home?x:x-cam,home?y:y+offsetY);ctx.scale(face,1);
if(home)drawDomestic(row,col);
else if(progress.jet){
 const burnAge=(progress.jet===2?20:15)-flight;
 const frame=countdown>0?0:flight?(burnAge<.12?6:burnAge<.29?7:vy<-35?8:vy>35?11:9+Math.floor(clock*6)%2):gliding?12:!ground?(vy<0?5:12):clock-landAt<.06?13:clock-landAt<.14?14:clock-landAt<.22?15:Math.floor(clock*10)%4;
 paintSprite('catJet'+frame,0,0,87,68)
}
else {
 // The four running poses have different amounts of clear space below their boots.
 const foot=ground?(walking?[112,111,95,112][col%4]:112):114;
 ctx.drawImage(cat,col*128,row*128,128,128,-45,-foot*90/128,90,90);
}
ctx.restore();
if(home){
 // The upper hammock never covers a standing cat on the floor.
 if(activity==='sleep'||activity==='wake'||activity==='bedJump'||activity==='eat')furnitureLayer(true);
 ctx.restore();
}
if(countdown>0&&!frozen){ctx.save();ctx.textAlign='center';ctx.shadowColor='#0b1020';ctx.shadowBlur=12;ctx.font='bold 80px Deck, sans-serif';ctx.fillStyle='#ffe1a3';ctx.fillText(Math.ceil(countdown),view/2,tall*.34);ctx.font='bold 20px Deck, sans-serif';ctx.fillText((progress.jet?'Двойной пробел — ранец · ↑ ↓ высота':'Прыжок — пробел или касание'),view/2,tall*.34+36);ctx.restore()}
if(frozen){ctx.fillStyle='#10172aa9';ctx.fillRect(0,0,view,tall);ctx.fillStyle='white';ctx.font='bold 34px Deck, sans-serif';ctx.textAlign='center';ctx.fillText(frozen?'Пауза':loss||'Капсула подобрала кота',view/2,tall/2);ctx.textAlign='left'}}
const opening=document.getElementById('opening'),proceed=document.getElementById('proceed');
let chapter='title',filmTime=0,loaded=false;
const quiet=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
function chapterUI(){
 scene.dataset.opening=chapter;
 document.getElementById('gameName').hidden=chapter!=='title';
 document.getElementById('prologue').textContent=chapter==='safe'?'Астероид пробил станцию. Собирай ресурсы среди обломков для мастерской и жилого отсека. Обустраивай жилой отсек, а силы перед вылазкой восстанавливай едой и сном.':'';
 proceed.textContent=chapter==='title'?'Начать игру':chapter==='film'?'Пропустить':'В жилой отсек  →';
 proceed.disabled=!loaded;
}
function enterScene(){
 if(!loaded||!chapter)return;
 if(chapter==='title'&&progress.departed&&progress.shipStage===9){chapter='';opening.hidden=true;delete scene.dataset.opening;showEnding(2);return}
 if(chapter==='title'){chapter='film';filmTime=0;chapterUI();return}
 chapter='';opening.hidden=true;delete scene.dataset.opening;
 reset('home');canvas.focus({preventScroll:true});game.resetClock();
}
opening.onclick=enterScene;
window.addEventListener('keydown',e=>{
 if(!chapter)return;
 if(e.code==='Enter'||e.code==='NumpadEnter'){e.preventDefault();if(!e.repeat)enterScene()}
},true);
function introPicture(img,t){
 const scale=Math.max(view/img.width,tall/img.height)*(1+(quiet?0:t*.003));
 const w=img.width*scale,h=img.height*scale;
 const dx=(view-w)*.70,dy=(tall-h)*.49;
 ctx.drawImage(img,dx,dy,w,h);
 return {x:dx+.601*w,y:dy+.354*h};
}
function openingFrame(dt){
 if(document.hidden)return;
 filmTime+=dt;
 if(chapter==='film'&&filmTime>=5.6){chapter='safe';filmTime=0;chapterUI()}
 const t=filmTime,story=chapter==='film',age=t-2.25;
 if(chapter==='safe'||(story&&t>4.35)){
  introPicture(survivor,Math.min(t,7));
  ctx.fillStyle='rgba(194,48,29,'+(.035+.03*Math.sin(t*2))+')';ctx.fillRect(0,0,view,tall);
  if(story&&t<4.8){ctx.fillStyle='rgba(5,9,20,'+(1-(t-4.35)/.45)+')';ctx.fillRect(0,0,view,tall)}
  return;
 }
 ctx.save();
 const shake=story&&age>0&&!quiet?Math.exp(-age*5)*5:0;
 ctx.translate(shake*Math.sin(age*56),shake*Math.cos(age*64));
 const point=introPicture(story&&age>=0?impact:exterior,story?t:1.5+Math.sin(t*.25));
 if(story&&age<0){
  const u=Math.min(1,t/2.25),r=24+55*u;
  ctx.save();ctx.translate(point.x-(1-u)*(view+80),point.y-(1-u)*tall*.49);
  ctx.rotate(-.8+u*1.6);ctx.drawImage(meteor,-r,-r,r*2,r*2);ctx.restore();
 }else if(story){
  const intensity=Math.exp(-age*5);const radius=30+age*90;
  const glow=ctx.createRadialGradient(point.x,point.y,0,point.x,point.y,radius);
  glow.addColorStop(0,'rgba(255,244,187,'+intensity+')');glow.addColorStop(1,'rgba(255,122,38,0)');ctx.fillStyle=glow;ctx.fillRect(point.x-radius,point.y-radius,2*radius,2*radius);
  for(let n=0;n<40;n++){const angle=n*2.39996,dist=age*(25+(n*31)%120);
   ctx.fillStyle=n%3?'#ffc677':'#99b3bf';ctx.globalAlpha=Math.max(0,1-age/2.5);
   ctx.fillRect(point.x+Math.cos(angle)*dist,point.y+Math.sin(angle)*dist,2+n%4,2)}
  ctx.globalAlpha=1;
  if(t>3.9){ctx.fillStyle='rgba(5,9,20,'+Math.min(1,(t-3.9)/.45)+')';ctx.fillRect(0,0,view,tall)}
 }else{
  for(let n=0;n<28;n++){ctx.globalAlpha=.16+.15*Math.sin(t*1.6+n);ctx.fillStyle='#ffedcd';ctx.fillRect((n*73.9)%view,(n*61.7)%(tall*.8),2,2)}
 }
 ctx.restore();
}
const game = new Game(dt => {
  if (mode === 'ending') return;
  if (chapter) { openingFrame(dt); return; }
  if (!frozen && mode !== 'lost') update(dt);
  render();
});
Promise.all([...Object.values(art),deckSheet,room,orbit,garden,cat,wreck,hammock,dish,poses,workshop,exterior,impact,survivor,meteor].map(i=>i.complete&&i.naturalWidth?Promise.resolve():new Promise((resolve,reject)=>{i.onload=resolve;i.onerror=reject}))).then(()=>{loaded=true;chapterUI();introPicture(exterior,0);game.start()}).catch(()=>proceed.textContent='Не удалось загрузить графику. Открой файл ещё раз.');
