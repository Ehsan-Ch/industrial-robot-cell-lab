// Idealized SCARA-style planar arm. Positions are in metres and time is in seconds.
export const LINKS = [0.48, 0.39];
const RATES = [1.6, 2.1];
const STROKE = 0.18;
const LIFT_RATE = 0.75;
const DWELL = 0.12;
export const BINS = [
  {x: 0.27, y: -0.45, label: 'Bin A', color: '#58d2bc'},
  {x: 0.49, y: -0.37, label: 'Bin B', color: '#f3bb79'},
  {x: 0.66, y: -0.22, label: 'Bin C', color: '#a7aeff'},
];
export const HOME = {x: 0.43, y: 0};
export const RECIPES = {
  mixed: [2,0,1,0,2,1,2,0,1,2,0,1,0,2,1,0],
  batches: [2,2,2,2,2,0,0,0,0,0,1,1,1,1,1,1],
  alternating: [2,1,0,2,1,0,2,1,0,2,1,0,2,1,0,2],
};
// Tray slots in arrival order. Each recipe represents a different ready queue.
const SLOT_ORDER = {
  mixed: [12,3,8,15,2,9,5,10,1,13,6,0,11,4,14,7],
  batches: [0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15],
  alternating: [3,12,7,8,11,4,15,0,2,13,6,9,10,5,14,1],
};

export function partsFor(recipe) {
  const order = RECIPES[recipe];
  if (!order) throw new RangeError('Unknown tray recipe');
  return order.map((bin, i) => {
    const slot = SLOT_ORDER[recipe][i];
    return {id:i+1,bin,x:0.22+(slot%4)*0.145,y:0.16+Math.floor(slot/4)*0.12};
  });
}

export function solve({x,y}) {
  const [a,b] = LINKS;
  const cosine = (x*x+y*y-a*a-b*b)/(2*a*b);
  if (!Number.isFinite(cosine)||cosine < -1-1e-12||cosine > 1+1e-12) {
    throw new RangeError('Target is outside the arm workspace');
  }
  const elbow = Math.acos(Math.min(1,Math.max(-1,cosine)));
  return [Math.atan2(y,x)-Math.atan2(b*Math.sin(elbow),a+b*Math.cos(elbow)),elbow];
}

export function forward([shoulder,elbow]) {
  const first = {x:LINKS[0]*Math.cos(shoulder),y:LINKS[0]*Math.sin(shoulder)};
  const second = {x:first.x+LINKS[1]*Math.cos(shoulder+elbow),y:first.y+LINKS[1]*Math.sin(shoulder+elbow)};
  return [first,second];
}

export function travel(from,to) {
  return Math.max(...from.map((angle,i)=>Math.abs(angle-to[i])/RATES[i]));
}

export function plan(parts, policy) {
  if (!['fifo','nearest'].includes(policy)) throw new RangeError('Unknown policy');
  const pending = parts.map(part=>({...part,angles:solve(part)}));
  const actions = [];
  const jobs = [];
  let time=0, angles=solve(HOME), z=STROKE;
  function step(kind,nextAngles,nextHeight,duration,part) {
    const end=time+duration;
    if(duration>0)actions.push({kind,part,start:time,end,from:angles,to:nextAngles,z0:z,z1:nextHeight});
    time=end;angles=nextAngles;z=nextHeight;
  }
  const liftTime=STROKE/LIFT_RATE;
  while(pending.length) {
    let index=0;
    if(policy==='nearest') {
      for(let i=1;i<pending.length;i++) {
        if(travel(angles,pending[i].angles)<travel(angles,pending[index].angles)) index=i;
      }
    }
    const [part]=pending.splice(index,1);
    const start=time;
    const bin=solve(BINS[part.bin]);
    step('Approach part',part.angles,STROKE,travel(angles,part.angles),part.id);
    step('Lower gripper',angles,0,liftTime,part.id);
    step('Grip part',angles,0,DWELL,part.id);
    const pickup=time;
    step('Lift part',angles,STROKE,liftTime,part.id);
    step('Move to bin',bin,STROKE,travel(angles,bin),part.id);
    step('Lower into bin',angles,0,liftTime,part.id);
    step('Release part',angles,0,DWELL,part.id);
    const drop=time;
    step('Raise empty gripper',angles,STROKE,liftTime,part.id);
    jobs.push({id:part.id,bin:part.bin,start,pickup,drop,end:time});
  }
  return {jobs,actions,duration:time};
}

export function stateAt(schedule,elapsed) {
  const t=Math.max(0,Math.min(elapsed,schedule.duration));
  const action=schedule.actions.find(a=>t<a.end);
  if(!action) {
    const last=schedule.actions.at(-1);
    return {angles:last?.to??solve(HOME),z:last?.z1??STROKE,phase:'Complete',carried:null};
  }
  const fraction=(t-action.start)/(action.end-action.start);
  const carried=schedule.jobs.find(j=>t>=j.pickup&&t<j.drop);
  return {
    angles:action.from.map((v,i)=>v+(action.to[i]-v)*fraction),
    z:action.z0+(action.z1-action.z0)*fraction,
    phase:action.kind,part:action.part,carried:carried?.id??null,
  };
}
