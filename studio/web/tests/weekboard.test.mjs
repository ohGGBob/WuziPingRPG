import test from 'node:test';
import assert from 'node:assert/strict';
import {buildWeekBoard,WEEKBOARD_TIMES,weekDates,weekSlotForMinute,clampWeekOffset,renderWeekBoard} from '../src/weekboard.js';

const date=new Date('2026-11-19T12:00:00+08:00');
const schedule={
  termStart:'2026-09-01',
  nextId:4,
  courses:[
    {id:1,name:'高数',place:'A101',teacher:'张老师',day:4,start:1,len:2,color:0,weeks:[]},
    {id:2,name:'晚课',place:'B202',teacher:'',day:4,start:9,len:1,color:2,weeks:[]},
    {id:3,name:'周六实验',place:'C303',teacher:'',day:6,start:3,len:1,color:3,weeks:[]}
  ]
};

test('weekboard exposes seven fixed display times and seven weekday dates',()=>{
  assert.deepEqual(WEEKBOARD_TIMES,[480,600,840,960,1080,1140,1200]);
  const days=weekDates(date,12);
  assert.equal(days.length,7);
  assert.equal(days[0].day,1);
  assert.equal(days[6].day,7);
});

test('weekboard maps courses to the display row and marks today',()=>{
  const board=buildWeekBoard(schedule,{now:date,weekOffset:0});
  assert.equal(board.week,12);
  assert.equal(board.days.length,7);
  assert.equal(board.days[3].today,true);
  assert.equal(board.days[3].courses.find(c=>c.name==='高数').slot,0);
  assert.equal(board.days[3].courses.find(c=>c.name==='晚课').slot,5);
});

test('weekend and evening settings filter columns and courses',()=>{
  const noWeekend=buildWeekBoard(schedule,{now:date,showWeekend:false});
  assert.equal(noWeekend.days.length,5);
  const noEvening=buildWeekBoard(schedule,{now:date,showEvening:false});
  assert.equal(noEvening.days[3].courses.some(c=>c.name==='晚课'),false);
});

test('week offset changes the week without changing today identity',()=>{
  const next=buildWeekBoard(schedule,{now:date,weekOffset:1});
  assert.equal(next.week,13);
  assert.equal(next.days.some(day=>day.today),false);
  assert.equal(next.days[0].date,23);
  assert.equal(next.days[0].month,11);
  const prev=buildWeekBoard(schedule,{now:date,weekOffset:-1});
  assert.equal(prev.week,11);
  assert.equal(prev.days[0].date,9);
});

test('week offset keeps dates correct across month and year boundaries',()=>{
  const month=buildWeekBoard({...schedule,termStart:'2026-11-01'},{now:new Date('2026-12-30T12:00:00+08:00'),weekOffset:1});
  assert.deepEqual(month.days.slice(0,2).map(day=>[day.month,day.date]),[[1,4],[1,5]]);
  const year=buildWeekBoard({...schedule,termStart:'2026-12-01'},{now:new Date('2026-12-31T12:00:00+08:00'),weekOffset:1});
  assert.deepEqual(year.days.slice(0,2).map(day=>[day.month,day.date]),[[1,4],[1,5]]);
});

test('evening rows and annotation follow the setting',()=>{
  const shown=buildWeekBoard(schedule,{now:date,showEvening:true});
  assert.equal(shown.slots.length,7);
  assert.equal(shown.slots.find(slot=>slot.eveningLabel).label,'18:00');
  const hidden=buildWeekBoard(schedule,{now:date,showEvening:false});
  assert.equal(hidden.slots.length,4);
  assert.equal(hidden.slots.some(slot=>slot.evening),false);
});

test('12:00 ties resolve to the later display slot',()=>{
  assert.equal(weekSlotForMinute(720),2);
  assert.equal(WEEKBOARD_TIMES[weekSlotForMinute(720)],840);
});

test('a calendar week keeps the same teaching-week number on Monday and Tuesday',()=>{
  const mon=buildWeekBoard({termStart:'2026-09-01',courses:[]},{now:new Date(2026,8,7,12,0)});
  const tue=buildWeekBoard({termStart:'2026-09-01',courses:[]},{now:new Date(2026,8,8,12,0)});
  assert.equal(mon.week,2);
  assert.equal(tue.week,2);
  assert.equal(mon.days[0].key,tue.days[0].key);
  assert.equal(mon.days[0].key,'2026-09-07');
});

test('week offset cannot be driven outside weeks 1 to 30',()=>{
  assert.equal(clampWeekOffset(1,0,-1),0);
  assert.equal(clampWeekOffset(1,0,1),1);
  assert.equal(clampWeekOffset(12,0,-1),-1);
  assert.equal(clampWeekOffset(12,-1,1),0);
  assert.equal(clampWeekOffset(30,0,1),0);
  assert.equal(clampWeekOffset(12,4,0),0);
});

function fakeDocument(){
  const doc={addEventListener(){},removeEventListener(){}};
  const matches=(node,selector)=>String(node.className||'').split(/\s+/).includes(selector.slice(1));
  const find=(node,selector,includeSelf)=>{
    if(includeSelf&&matches(node,selector))return node;
    for(const child of node.children){
      const found=find(child,selector,true);
      if(found)return found;
    }
    return null;
  };
  const make=tag=>{
    const node={
      tag,className:'',textContent:'',id:'',type:'',dataset:{},attrs:{},children:[],parent:null,onclick:null,
      style:{setProperty(key,value){this[key]=value;}},
      setAttribute(key,value){this.attrs[key]=String(value);},
      getAttribute(key){return Object.prototype.hasOwnProperty.call(this.attrs,key)?this.attrs[key]:null;},
      append(...kids){for(const kid of kids){if(!kid)continue;kid.parent=node;node.children.push(kid);}},
      querySelector(selector){return find(node,selector,false);},
      remove(){if(!this.parent)return;this.parent.children=this.parent.children.filter(child=>child!==this);this.parent=null;},
      contains(target){return target===this||this.children.some(child=>child.contains(target));}
    };
    return node;
  };
  doc.createElement=make;
  const container=make('div');
  container.ownerDocument=doc;
  return container;
}

function byClass(node,className,out=[]){
  if(String(node.className||'').split(/\s+/).includes(className))out.push(node);
  for(const child of node.children||[])byClass(child,className,out);
  return out;
}

test('courses that share a display row stay separately reachable',()=>{
  const separate=renderWeekBoard(fakeDocument(),{state:{schedule,ui:{}},open:true,onOpenCourse(){},onEdit(){}});
  assert.equal(byClass(separate,'weekboard-course').length,3);
  const shared={
    termStart:'2026-09-01',nextId:3,
    courses:[
      {id:1,name:'高数',place:'A101',teacher:'张老师',day:1,start:1,len:1,color:0,weeks:[]},
      {id:2,name:'英语',place:'B202',teacher:'李老师',day:1,start:2,len:1,color:1,weeks:[]}
    ]
  };
  const board=renderWeekBoard(fakeDocument(),{
    state:{schedule:shared,ui:{}},open:true,
    onOpenCourse(){},onEdit(){}
  });
  const buttons=byClass(board,'weekboard-course');
  assert.equal(buttons.length,1);
  assert.equal(buttons[0].getAttribute('data-count'),'2');
  assert.match(buttons[0].getAttribute('aria-label'),/高数/);
  assert.match(buttons[0].getAttribute('aria-label'),/英语/);
  buttons[0].onclick();
  const actions=byClass(board,'weekboard-detail-actions');
  assert.equal(actions.length,2);
  assert.equal(actions.filter(node=>node.children.some(child=>child.textContent==='进入上课')).length,2);
});
