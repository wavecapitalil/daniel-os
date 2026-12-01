const ZONE='Asia/Jerusalem';
const parts=new Intl.DateTimeFormat('en-CA',{timeZone:ZONE,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
function wall(ms){
  const p=Object.fromEntries(parts.formatToParts(ms).map(x=>[x.type,x.value]));
  return {date:p.year+'-'+p.month+'-'+p.day,ms:Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute,+p.second)};
}
function midnight(date){
  const target=Date.parse(date+'T00:00:00Z');let t=target;
  for(let i=0;i<5;i++){const delta=target-wall(t).ms;if(!delta)return t;t+=delta;}
  throw new Error('calendar-time');
}
function dayBounds(now=Date.now()){
  const {date}=wall(now);
  const tomorrow=new Date(Date.parse(date+'T00:00:00Z')+86400000).toISOString().slice(0,10);
  return {date,from:midnight(date),until:midnight(tomorrow)};
}
function limited(value,n){return typeof value==='string'?value.slice(0,n):'';}
function googleLink(value){
  try{
    const u=new URL(value);
    return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&
      (u.hostname==='calendar.google.com'||u.hostname==='www.google.com')&&u.pathname.startsWith('/calendar/')?u.href:'';
  }catch{return '';}
}
function normalizeEvents(items,bounds){
  const accepted=new Map();
  const isoDate=/^\d{4}-\d{2}-\d{2}$/;
  for(const item of items){
    if(!item||!item.status||item.status==='cancelled'||typeof item.id!=='string'||item.id.length>1024)continue;
    const allDay=isoDate.test(item.start?.date)&&isoDate.test(item.end?.date);
    const start=allDay?Date.parse(item.start.date+'T00:00:00Z'):Date.parse(item.start?.dateTime);
    const end=allDay?Date.parse(item.end.date+'T00:00:00Z'):Date.parse(item.end?.dateTime);
    if(!Number.isFinite(start)||!Number.isFinite(end)||end<start)continue;
    if(allDay ? !(item.start.date<=bounds.date&&item.end.date>bounds.date) : !(start<bounds.until&&(end>bounds.from||(start===end&&start>=bounds.from))))continue;
    accepted.set(item.id,{
      title:limited(item.summary,400)||'ללא כותרת',location:limited(item.location,500),
      link:googleLink(item.htmlLink),allDay,start:allDay?item.start.date:new Date(start).toISOString(),
      end:allDay?item.end.date:new Date(end).toISOString(),recurring:Boolean(item.recurringEventId),
      overlap:false,
    });
  }
  const ordered=[...accepted.values()].sort((a,b)=>Number(b.allDay)-Number(a.allDay)||a.start.localeCompare(b.start)||a.end.localeCompare(b.end));
  const timed=ordered.filter(x=>!x.allDay&&x.start!==x.end);
  for(let i=0;i<timed.length;i++)for(let j=i+1;j<timed.length&&timed[j].start<timed[i].end;j++)timed[i].overlap=timed[j].overlap=true;
  return ordered;
}
export {ZONE,dayBounds,normalizeEvents};
