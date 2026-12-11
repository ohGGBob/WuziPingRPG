/* 天工 · 课程表（纯逻辑，不依赖 DOM，方便单元测试）
 * 周课表：7 天 × 12 节。课程 {id,name,place,teacher,day,start,len,color,weeks}。
 * weeks 为空数组=每周都上；否则只在上那些周。day 1=周一..7=周日。
 * 提供"正在上 / 下一节课"实时判定与冲突检测。 */

export const DAYS=['周一','周二','周三','周四','周五','周六','周日'];
/* 常见高校作息（分钟） */
export const PERIODS=[
  [480,525],[535,580],[600,645],[655,700],
  [840,885],[895,940],[960,1005],[1015,1060],
  [1140,1185],[1195,1240],[1250,1295],[1305,1350]
];
export const COURSE_COLORS=['#e05545','#f6a13c','#c7a24b','#4f8f7b','#2fd4bf','#5b8cff','#8a6fc0','#ff5dc8'];
const DAYMS=86400000;
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const num=(v,f)=>Number.isFinite(+v)?+v:f;
const str=(v,max)=>typeof v==='string'?v.slice(0,max):'';

export function courseSanitize(raw,fallbackId){
  const r=raw&&typeof raw==='object'?raw:{};
  const name=str(r.name,40).trim();
  if(!name)return null;
  const start=clamp(Math.round(num(r.start,1)),1,12);
  const len=clamp(Math.round(num(r.len,2)),1,12-start+1);
  const weeks=Array.isArray(r.weeks)?[...new Set(r.weeks.map(w=>clamp(Math.round(num(w,0)),1,30)).filter(w=>w>=1))].sort((a,b)=>a-b):[];
  return {
    id:Math.max(1,Math.floor(num(r.id,fallbackId))),
    name,place:str(r.place,40),teacher:str(r.teacher,20),
    day:clamp(Math.round(num(r.day,1)),1,7),
    start,len,
    color:clamp(Math.round(num(r.color,0)),0,COURSE_COLORS.length-1),
    weeks
  };
}

export function scheduleSanitize(raw){
  const r=raw&&typeof raw==='object'?raw:{};
  const courses=[];
  const list=Array.isArray(r.courses)?r.courses.slice(0,200):[];
  for(const c of list){const s=courseSanitize(c,courses.length+1);if(s)courses.push(s);}
  const seen=new Set();
  for(const c of courses){while(seen.has(c.id))c.id++;seen.add(c.id);}
  let nextId=Math.max(1,Math.floor(num(r.nextId,1)));
  for(const c of courses)nextId=Math.max(nextId,c.id+1);
  const termStart=(/^\d{4}-\d{2}-\d{2}$/).test(r.termStart||'')?r.termStart:'';
  return {nextId,termStart,courses};
}

/* 两门课是否在同一天、节次重叠、周次相交。 */
export function conflicts(a,b){
  if(a.day!==b.day)return false;
  const aS=a.start,aE=a.start+a.len-1,bS=b.start,bE=b.start+b.len-1;
  if(aE<bS||bE<aS)return false;
  if(!a.weeks.length||!b.weeks.length)return true;
  return a.weeks.some(w=>b.weeks.includes(w));
}

export function addCourse(sched,fields){
  const s=scheduleSanitize(sched);
  const c=courseSanitize({...fields},s.nextId);
  if(!c)return {sched:s,ok:false};
  if(s.courses.some(x=>conflicts(x,c)))return {sched:s,ok:false,conflict:true};
  c.id=s.nextId;
  return {sched:{...s,nextId:s.nextId+1,courses:[...s.courses,c]},ok:true,course:c};
}
export function updateCourse(sched,id,fields){
  const s=scheduleSanitize(sched);
  const cur=s.courses.find(c=>c.id===id);
  if(!cur)return {sched:s,ok:false};
  const merged=courseSanitize({...cur,...fields},id);
  if(!merged)return {sched:s,ok:false};
  if(s.courses.some(x=>x.id!==id&&conflicts(x,merged)))return {sched:s,ok:false,conflict:true};
  return {sched:{...s,courses:s.courses.map(c=>c.id===id?merged:c)},ok:true};
}
export function removeCourse(sched,id){
  const s=scheduleSanitize(sched);
  return {...s,courses:s.courses.filter(c=>c.id!==id)};
}

export function weekActive(course,week){
  return !course.weeks.length||course.weeks.includes(week);
}
export function coursesOnDay(sched,day,week){
  return scheduleSanitize(sched).courses
    .filter(c=>c.day===day&&weekActive(c,week))
    .sort((a,b)=>a.start-b.start||a.id-b.id);
}

/* 本地日历日序号，避开夏令时把相邻午夜差成 23 或 25 小时。 */
function dayNumber(date){
  return Math.floor(Date.UTC(date.getFullYear(),date.getMonth(),date.getDate())/DAYMS);
}
/* 由日期与开学日推算 {day,minutes,week}。
   教学周从开学日所在的周一开始，到周日结束。开学日不是周一时，
   不能按「距开学日的天数 ÷ 7」进位，否则同一日历周会在周中改周次。 */
export function nowInfo(date,termStart){
  const d=date instanceof Date?date:new Date(date);
  const day=((d.getDay()+6)%7)+1;
  const minutes=d.getHours()*60+d.getMinutes();
  let week=1;
  if(/^\d{4}-\d{2}-\d{2}$/.test(termStart||'')){
    const [y,m,dayOfMonth]=termStart.split('-').map(Number);
    const t=new Date(y,m-1,dayOfMonth);
    if(t.getFullYear()===y&&t.getMonth()===m-1&&t.getDate()===dayOfMonth){
      const termMonday=new Date(y,m-1,dayOfMonth-((t.getDay()+6)%7));
      const today=new Date(d.getFullYear(),d.getMonth(),d.getDate());
      week=clamp(Math.floor((dayNumber(today)-dayNumber(termMonday))/7)+1,1,30);
    }
  }
  return {day,minutes,week};
}

/* 正在上 / 下一节课。next 带 day、week 与 deltaMin（今天为分钟差，跨天为 null）。
   今天没有后续课时，向后找最多 7 天；跨过周日时周次 +1，不再把本周已经上过的课当成下一节。 */
export function currentStatus(sched,info){
  const s=scheduleSanitize(sched);
  const src=info&&typeof info==='object'?info:{};
  const day=clamp(Math.round(num(src.day,1)),1,7);
  const minutes=clamp(Math.round(num(src.minutes,0)),0,24*60-1);
  const week=clamp(Math.round(num(src.week,1)),1,30);
  const today=coursesOnDay(s,day,week);
  let now=null,next=null;
  for(const c of today){
    const [ps,pe]=PERIODS[c.start-1];
    const end=PERIODS[c.start+c.len-2]?PERIODS[c.start+c.len-2][1]:pe;
    if(minutes>=ps&&minutes<end){now=c;break;}
  }
  for(const c of today){
    const ps=PERIODS[c.start-1][0];
    if(ps>minutes){next={course:c,day,deltaMin:ps-minutes,week};break;}
  }
  if(!next){
    for(let off=1;off<=7;off++){
      const cursor=day-1+off;
      const nextDay=cursor%7+1;
      const nextWeek=week+Math.floor(cursor/7);
      if(nextWeek>30)break;
      const list=coursesOnDay(s,nextDay,nextWeek);
      if(list.length){next={course:list[0],day:nextDay,deltaMin:null,week:nextWeek};break;}
    }
  }
  return {now,next,week,day};
}

export function fmtMin(m){
  const h=Math.floor(m/60),mm=m%60;
  return String(h).padStart(2,'0')+':'+String(mm).padStart(2,'0');
}
export function weeksText(c){
  if(!c.weeks.length)return '每周';
  const weeks=c.weeks;
  const contiguous=weeks.every((w,i)=>i===0||w===weeks[i-1]+1);
  if(weeks.length>6&&contiguous)return weeks[0]+'-'+weeks[weeks.length-1]+'周';
  if(weeks.length<=6)return weeks.join(',')+'周';
  /* 超过 6 周但不连续时，不能收成首尾区间，否则没排的周也会被说成要上课。 */
  const parts=[];
  let i=0;
  while(i<weeks.length){
    let j=i;
    while(j+1<weeks.length&&weeks[j+1]===weeks[j]+1)j++;
    parts.push(j===i?String(weeks[i]):weeks[i]+'-'+weeks[j]);
    i=j+1;
  }
  return parts.join(',')+'周';
}