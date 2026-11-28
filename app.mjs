import {BINS, partsFor, plan, stateAt, forward} from './cell.mjs';

const get=id=>document.getElementById(id);
const canvas=get('cell'), ctx=canvas.getContext('2d');
const labels={fifo:'First in, first out',nearest:'Shortest approach time'};
let plans, schedule, parts, elapsed=0, running=false, previous=null, request=null;
const seconds=value=>value.toFixed(2)+' s';

function draw() {
  const ratio=window.devicePixelRatio||1;
  const w=canvas.clientWidth,h=canvas.clientHeight;
  const dw=Math.round(w*ratio),dh=Math.round(h*ratio);
  if(canvas.width!==dw||canvas.height!==dh){canvas.width=dw;canvas.height=dh;}
  ctx.setTransform(ratio,0,0,ratio,0,0);
  ctx.clearRect(0,0,w,h);
  const scale=Math.min(w/1.15,h/1.28);
  const x=n=>w/2+(n-.34)*scale,y=n=>h/2-(n-.04)*scale;
  const actual=stateAt(schedule,elapsed);
  const [elbow,tip]=forward(actual.angles);
  const sorted=schedule.jobs.filter(j=>elapsed>=j.drop);
  const picked=new Set(schedule.jobs.filter(j=>elapsed>=j.pickup).map(j=>j.id));
  ctx.strokeStyle='#223745';ctx.lineWidth=1;
  for(let i=-2;i<=9;i++){ctx.beginPath();ctx.moveTo(x(i/10),0);ctx.lineTo(x(i/10),h);ctx.stroke();}
  for(let i=-6;i<=6;i++){ctx.beginPath();ctx.moveTo(0,y(i/10));ctx.lineTo(w,y(i/10));ctx.stroke();}
  ctx.fillStyle='#172d3a';ctx.strokeStyle='#3b5867';
  ctx.fillRect(x(.15),y(.59),.58*scale,.50*scale);
  ctx.strokeRect(x(.15),y(.59),.58*scale,.50*scale);
  ctx.font='600 13px system-ui';ctx.fillStyle='#acbfca';
  ctx.fillText('INPUT TRAY',x(.15),y(.59)-8);
  BINS.forEach((b,i)=>{
    const width=.15*scale,height=.13*scale;
    ctx.fillStyle='#122530';ctx.strokeStyle=b.color;ctx.lineWidth=2;
    ctx.fillRect(x(b.x)-width/2,y(b.y)-height/2,width,height);
    ctx.strokeRect(x(b.x)-width/2,y(b.y)-height/2,width,height);
    ctx.fillStyle=b.color;ctx.textAlign='center';
    ctx.fillText(b.label+' · '+sorted.filter(k=>k.bin===i).length,x(b.x),y(b.y)+5);
    ctx.textAlign='left';
  });
  for(const p of parts){
    if(picked.has(p.id))continue;
    ctx.fillStyle=BINS[p.bin].color;ctx.beginPath();ctx.arc(x(p.x),y(p.y),8,0,2*Math.PI);ctx.fill();
    ctx.font='600 10px system-ui';ctx.fillStyle='#122530';ctx.textAlign='center';ctx.fillText(String(p.id),x(p.x),y(p.y)+3.5);ctx.textAlign='left';
  }
  ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle='#d2e4eb';ctx.lineWidth=13;
  ctx.beginPath();ctx.moveTo(x(0),y(0));ctx.lineTo(x(elbow.x),y(elbow.y));ctx.lineTo(x(tip.x),y(tip.y));ctx.stroke();
  for(const joint of [{x:0,y:0},elbow,tip]){
    ctx.fillStyle='#7895a9';ctx.strokeStyle='#14313e';ctx.lineWidth=2;
    ctx.beginPath();ctx.arc(x(joint.x),y(joint.y),8,0,2*Math.PI);ctx.fill();ctx.stroke();
  }
  if(actual.carried!==null){
    const p=parts.find(p=>p.id===actual.carried);
    ctx.fillStyle=BINS[p.bin].color;ctx.beginPath();ctx.arc(x(tip.x),y(tip.y),5,0,2*Math.PI);ctx.fill();
  }
  get('phase').textContent=actual.phase;
  get('part').textContent=actual.part?'Part '+actual.part+' · '+BINS[parts.find(p=>p.id===actual.part).bin].label:'—';
  get('sorted').textContent=sorted.length+' / '+parts.length;
  get('height').textContent=(actual.z*1000).toFixed(0)+' mm';
  get('time').textContent=seconds(elapsed)+' / '+seconds(schedule.duration);
  get('seek').value=elapsed;
}
function setRunning(value){
  running=value;previous=null;get('play').textContent=running?'Pause':'Play';
  if(request!==null){cancelAnimationFrame(request);request=null;}
  if(running)request=requestAnimationFrame(frame);
}
function frame(now){
  request=null;
  if(!running)return;
  if(previous!==null)elapsed=Math.min(schedule.duration,elapsed+Math.min(.1,(now-previous)/1000)*Number(get('speed').value));
  previous=now;draw();
  if(elapsed>=schedule.duration)setRunning(false);
  else request=requestAnimationFrame(frame);
}
function update(){
  setRunning(false);
  parts=partsFor(get('recipe').value);
  plans=Object.fromEntries(Object.keys(labels).map(p=>[p,plan(parts,p)]));
  const policy=get('policy').value;
  schedule=plans[policy];elapsed=0;get('seek').max=schedule.duration;
  get('scores').innerHTML=Object.entries(plans).map(([p,s])=>'<tr class="'+(p===policy?'selected':'')+'"><th scope="row">'+labels[p]+'</th><td>'+seconds(s.duration)+'</td><td>'+seconds(s.duration/parts.length)+'</td><td>'+Math.round(3600*parts.length/s.duration)+'</td></tr>').join('');
  const delta=plans.nearest.duration-plans.fifo.duration;
  get('finding').textContent=Math.abs(delta)<.005?'The modeled times tie to two decimal places.':'Shortest approach is '+seconds(Math.abs(delta))+(delta>0?' slower':' faster')+' on this tray.';
  draw();
}
for(const id of ['recipe','policy'])get(id).onchange=update;
get('play').onclick=()=>{if(!running&&elapsed>=schedule.duration)elapsed=0;setRunning(!running);draw();};
get('reset').onclick=()=>{setRunning(false);elapsed=0;draw();};
get('seek').oninput=()=>{setRunning(false);elapsed=Number(get('seek').value);draw();};
get('export').onclick=()=>{
  const header='recipe,policy,sequence,part,bin,cycle_start_seconds,pick_seconds,release_seconds,cycle_end_seconds';
  const lines=schedule.jobs.map((j,i)=>[get('recipe').value,get('policy').value,i+1,j.id,BINS[j.bin].label,j.start,j.pickup,j.drop,j.end].join(','));
  const url=URL.createObjectURL(new Blob([header+'\n'+lines.join('\n')+'\n'],{type:'text/csv'}));
  const link=document.createElement('a');link.href=url;link.download='robot-cell-cycle.csv';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
update();
new ResizeObserver(draw).observe(canvas);
