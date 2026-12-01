const $=id=>document.getElementById(id);
const zone='Asia/Jerusalem', status=$('status'), date=$('date'), events=$('events');
const login=$('login'), connect=$('connect'), logout=$('logout'), refresh=$('refresh');
const formatDay=new Intl.DateTimeFormat('he-IL',{timeZone:zone,dateStyle:'full'});
const formatTime=new Intl.DateTimeFormat('he-IL',{timeZone:zone,timeStyle:'short',hourCycle:'h23'});
const delay=180000;
let timer, busy=false, last=0, midnight=0, current='loading', generation=0;
const outcome=new URLSearchParams(location.search).get('oauth');
if(outcome) history.replaceState(null,'','/calendar');
let oauthNotice=outcome==='retry'?'החיבור לא הושלם. אפשר לנסות שוב.':'';
function node(tag,value,cls){const n=document.createElement(tag);n.textContent=value;if(cls)n.className=cls;return n;}
function show(mode,data={}){
  current=mode;
  login.hidden=mode!=='signed-out';
  connect.hidden=mode!=='disconnected';
  logout.hidden=!['disconnected','connected'].includes(mode);
  refresh.hidden=!['connected','unavailable'].includes(mode);
  events.replaceChildren();date.textContent='';date.removeAttribute('datetime');
  if(mode!=='connected')midnight=0;
  const caption={loading:'בודק חיבור פרטי…','signed-out':'יש להתחבר כדי לראות את היומן.','unconfigured':'היומן עוד לא הוגדר ב־Daniel OS.',
    disconnected:'Google Calendar אינו מחובר או שההרשאה פגה.',unavailable:'לא ניתן לטעון את היומן כרגע.',connected:data.events?.length?'עודכן לפני רגע.':'אין אירועים היום ביומן הראשי.'};
  status.textContent=[oauthNotice,caption[mode]].filter(Boolean).join(' ');oauthNotice='';
  if(mode!=='connected')return;
  date.dateTime=data.date;date.textContent=formatDay.format(new Date(data.date+'T12:00:00Z'));
  midnight=Date.parse(data.nextDay);
  for(const e of data.events){
    const li=node('li','');li.append(node('strong',e.title));
    let time=e.allDay?'כל היום':formatTime.format(new Date(e.start))+' עד '+formatTime.format(new Date(e.end));
    if(!e.allDay){
      const localDate=x=>new Date(x).toLocaleDateString('sv-SE',{timeZone:zone});
      if(localDate(e.start)!==data.date)time='מיום קודם, '+time;
      if(localDate(e.end)!==data.date)time+=' (למחרת או אחריו)';
    }
    li.append(node('p',time));
    if(e.location){const place=node('p',e.location);place.dir='auto';li.append(place);}
    if(e.recurring||e.overlap)li.append(node('p',[e.recurring?'אירוע חוזר':'',e.overlap?'חופף לאירוע אחר':''].filter(Boolean).join(' · '),'calendar-flags'));
    if(e.link){
      const a=node('a','פתח ב־Google Calendar','chat-link');
      a.href=e.link;a.rel='noopener noreferrer';a.target='_blank';li.append(a);
    }
    events.append(li);
  }
}
async function api(path,data){
  const r=await fetch('/api/calendar/'+path,data===undefined?{cache:'no-store'}:{
    method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)
  });
  return r.json();
}
function schedule(){
  clearTimeout(timer);
  if(document.hidden||!['connected','unavailable'].includes(current))return;
  timer=setTimeout(load,Math.max(50,Math.min(Math.max(0,last+delay-Date.now()),midnight?Math.max(0,midnight-Date.now()):delay)));
}
async function load(){
  if(busy||document.hidden)return;
  if(midnight&&Date.now()>=midnight){const mark=last;show('loading');last=mark;}
  busy=true;last=Date.now();const id=generation;
  try {
    const result=await api('today');
    if(id!==generation)return;
    if(result.status==='rollover'){timer=setTimeout(load,100);return;}
    if(result.status==='connected'&&/^\d{4}-\d{2}-\d{2}$/.test(result.date)&&Number.isFinite(Date.parse(result.nextDay))&&Array.isArray(result.events))show(result.status,result);
    else show(['unconfigured','signed-out','disconnected'].includes(result.status)?result.status:'unavailable');
  } catch{if(id===generation)show('unavailable');}
  finally{busy=false;if(current!=='loading')schedule();}
}
function onForeground(){
  if(document.hidden){clearTimeout(timer);return;}
  if(!last||Date.now()-last>=delay||(midnight&&Date.now()>=midnight))load();
  else schedule();
}
document.addEventListener('visibilitychange',onForeground);window.addEventListener('focus',onForeground);
window.addEventListener('pageshow',e=>{if(e.persisted){generation++;show('loading');last=0;}onForeground();});
refresh.addEventListener('click',load);
login.addEventListener('submit',async e=>{
  e.preventDefault();const button=login.querySelector('button');
  if(button.disabled)return;button.disabled=true;
  const pass=$('password'),password=pass.value;
  pass.value='';
  try{
    const result=await api('login',{email:$('email').value,password});
    if(result.status==='signed-in'){show('loading');await load();}
    else status.textContent=result.status==='try-later'?'חכה רגע ונסה שוב.':'לא הצלחנו להתחבר. בדוק את הפרטים ונסה שוב.';
  }catch{status.textContent='לא ניתן להתחבר כרגע.';}
  finally{button.disabled=false;}
});
connect.addEventListener('click',async()=>{
  if(connect.disabled)return;connect.disabled=true;
  try{
    const result=await api('connect',{});
    if(result.status==='signed-out'){show('signed-out');return;}
    const url=new URL(result.url);
    if(url.origin!=='https://accounts.google.com'||url.pathname!=='/o/oauth2/v2/auth')throw Error();
    location.assign(url.href);
  }catch{status.textContent='לא ניתן להתחיל חיבור ל־Google כרגע.';}
  finally{connect.disabled=false;}
});
logout.addEventListener('click',async()=>{
  generation++;clearTimeout(timer);show('signed-out');login.hidden=true;
  try{const result=await api('logout',{});show(result.status==='signed-out'?'signed-out':'unavailable');}
  catch{show('unavailable');}
});
load();
