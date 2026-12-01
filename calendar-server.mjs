import {createHash,randomBytes,createCipheriv,createDecipheriv,timingSafeEqual} from 'node:crypto';
import {mkdir,readFile,writeFile,rename,unlink,lstat} from 'node:fs/promises';
import {resolve} from 'node:path';
import {homedir} from 'node:os';
import {ZONE,dayBounds,normalizeEvents} from './calendar-core.mjs';

const SCOPE='https://www.googleapis.com/auth/calendar.events.owned.readonly';
const COOKIE='dos_calendar_session';
const random=()=>randomBytes(32).toString('base64url');
const authHeaders=(key,token)=>({apikey:key,...(token?{authorization:'Bearer '+token}:{})});
const STOP='calendar-stop';
function vaultAt({dir,key,ownerId}){
  const path=resolve(dir,'google-calendar.gcm');
  const a=Buffer.from(ownerId,'utf8');
  return {
    async read(){
      try {
        const meta=await lstat(path);
        if(!meta.isFile()||meta.mode&0o077||meta.size>16384) throw Error(STOP);
        const data=await readFile(path);
        if(data.length<29||data.length>16384) throw Error(STOP);
        const d=createDecipheriv('aes-256-gcm',key,data.subarray(0,12));d.setAAD(a);d.setAuthTag(data.subarray(12,28));
        return Buffer.concat([d.update(data.subarray(28)),d.final()]).toString('utf8');
      }catch(e){if(e.code==='ENOENT')return null;throw e;}
    },
    async save(token){
      await mkdir(dir,{recursive:true,mode:0o700});
      const meta=await lstat(dir);
      if(!meta.isDirectory()||meta.mode&0o077)throw Error(STOP);
      const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key,iv);c.setAAD(a);
      const bytes=Buffer.concat([c.update(token,'utf8'),c.final()]);
      const pending=resolve(dir,'.pending-'+random());
      try {await writeFile(pending,Buffer.concat([iv,c.getAuthTag(),bytes]),{flag:'wx',mode:0o600});await rename(pending,path);}
      finally {await unlink(pending).catch(()=>{});}
    },
  };
}
function configuration(env){
  if(env.DANIEL_OS_CALENDAR!=='1')return null;
  const supabase=env.DOS_SUPABASE_URL??'', ownerId=env.DOS_OWNER_ID??'', ownerEmail=env.DOS_OWNER_EMAIL?.trim().toLowerCase()??'';
  const keyString=env.DOS_GOOGLE_VAULT_KEY??'';
  const cfg={supabase,ownerId,ownerEmail,sbKey:env.DOS_SUPABASE_PUBLISHABLE_KEY,
    client:env.DOS_GOOGLE_CLIENT_ID,secret:env.DOS_GOOGLE_CLIENT_SECRET,
    key:Buffer.from(keyString,'hex'),dir:resolve(env.DOS_PRIVATE_DIR||resolve(homedir(),'.daniel-os-private'))};
  if(!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(supabase)||!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(ownerId)||
    !ownerEmail.includes('@')||!/^sb_publishable_[\w-]+$/.test(cfg.sbKey??'')||!cfg.client?.endsWith('.apps.googleusercontent.com')||!cfg.secret||!/^[0-9a-f]{64}$/i.test(keyString))return null;
  return cfg;
}
function goodToken(x){return typeof x==='string'&&x.length>=8&&x.length<=8192&&!/[\r\n]/.test(x);}
function sameToken(a,b){return typeof a==='string'&&a.length===b.length&&/^[A-Za-z0-9_-]+$/.test(a)&&timingSafeEqual(Buffer.from(a),Buffer.from(b));}
function createCalendar({origin,reply,env=process.env,send=fetch,now=Date.now,vault:injectedVault}){
  const cfg=configuration(env);
  const vault=cfg?(injectedVault||vaultAt(cfg)):null;
  const redirectUri=origin+'/api/calendar/callback';
  let session=null, cached=null, runningLogin=false, nextLogin=0, renew=null, grant=0;
  const scopeOK=value=>value===SCOPE;
  function json(res,status,p,headers={}){reply(res,status,JSON.stringify(p),'application/json',headers);}
  function toPage(res,outcome){reply(res,303,'','text/plain',{location:'/calendar?oauth='+outcome});}
  function cookie(sid,age){return COOKIE+'='+sid+'; Path=/api/calendar; HttpOnly; SameSite=Lax; Max-Age='+age;}
  function findSession(req) {
    const parts=(req.headers.cookie??'').split(';').map(x=>x.trim()).filter(x=>x.startsWith(COOKIE+'='));
    return parts.length===1&&session&&session.expires>now()&&sameToken(parts[0].slice(COOKIE.length+1),session.sid)?session:null;
  }
  async function remote(url,options){
    return send(url,{...options,redirect:'error',signal:AbortSignal.timeout(8000)});
  }
  function isOwner(user){return user?.id===cfg.ownerId&&user?.email?.toLowerCase()===cfg.ownerEmail&&user?.is_anonymous!==true;}
  async function ownerAtSupabase(token){
    const r=await remote(cfg.supabase+'/auth/v1/user',{headers:authHeaders(cfg.sbKey,token)});
    return r.ok&&isOwner(await r.json());
  }
  async function googleToken(params){
    const r=await remote('https://oauth2.googleapis.com/token',{method:'POST',
      body:new URLSearchParams({...params,client_id:cfg.client,client_secret:cfg.secret}),
      headers:{'Content-Type':'application/x-www-form-urlencoded'}});
    const data=await r.json();
    if(!r.ok) {
      if(data.error==='invalid_grant')return null;
      throw Error(STOP);
    }
    if(!goodToken(data.access_token)||!Number.isFinite(data.expires_in)||data.expires_in<=0||data.token_type?.toLowerCase()!=='bearer'||
      (data.scope!==undefined&&!scopeOK(data.scope)))throw Error(STOP);
    return data;
  }
  function cache(data){cached={token:data.access_token,expires:now()+Math.min(data.expires_in,3600)*1000-30000};return cached.token;}
  async function googleAccess(){
    if(cached&&cached.expires>now())return cached.token;
    if(renew)return renew;
    const revision=grant;
    renew=(async()=>{
      const refresh=await vault.read();
      if(!goodToken(refresh))return null;
      const data=await googleToken({grant_type:'refresh_token',refresh_token:refresh});
      if(grant!==revision)return null;
      return data?cache(data):null;
    })();
    try{return await renew;}finally{renew=null;}
  }
  async function list(access,bounds){
    const url=new URL('https://www.googleapis.com/calendar/v3/calendars/primary/events');
    const search={singleEvents:'true',showDeleted:'false',orderBy:'startTime',timeZone:ZONE,
      timeMin:new Date(bounds.from).toISOString(),timeMax:new Date(bounds.until).toISOString(),maxResults:'250',
      fields:'nextPageToken,items(id,status,summary,location,htmlLink,start(date,dateTime),end(date,dateTime),recurringEventId)'};
    for(const [k,v] of Object.entries(search))url.searchParams.set(k,v);
    const items=[];let next, page=0;
    do {
      if(++page>8)throw Error(STOP);
      if(next)url.searchParams.set('pageToken',next);
      const r=await remote(url,{headers:{authorization:'Bearer '+access}});
      if(r.status===401){cached=null;return null;}
      if(!r.ok)throw Error(STOP);
      const data=await r.json();
      if(data.items!==undefined&&(!Array.isArray(data.items)||data.items.length>250))throw Error(STOP);
      items.push(...(data.items??[]));next=data.nextPageToken;
      if(next!==undefined&&(typeof next!=='string'||next.length>4096))throw Error(STOP);
    }while(next);
    return normalizeEvents(items,bounds);
  }
  return async function calendar(req,res,readJson){
    const url=new URL(req.url,origin), path=url.pathname;
    if(!cfg)return json(res,503,{status:'unconfigured'});
    if(req.method==='POST'&&
      (req.headers.origin!==origin||!(req.headers['content-type']||'').match(/^application\/json(?:\s*;|$)/i)))return json(res,403,{status:'forbidden'});
    try {
      if(path==='/api/calendar/login'&&req.method==='POST'){
        const input=await readJson(req);
        if(!input||typeof input.email!=='string'||input.email.trim().toLowerCase()!==cfg.ownerEmail||
          typeof input.password!=='string'||input.password.length<1||input.password.length>1024)return json(res,401,{status:'signed-out'});
        if(runningLogin||now()<nextLogin)return json(res,429,{status:'try-later'});
        runningLogin=true;nextLogin=now()+1500;
        try {
          const r=await remote(cfg.supabase+'/auth/v1/token?grant_type=password',{method:'POST',
            headers:{...authHeaders(cfg.sbKey),'Content-Type':'application/json'},body:JSON.stringify({email:cfg.ownerEmail,password:input.password})});
          if(!r.ok)return json(res,401,{status:'signed-out'});
          const data=await r.json();
          if(!goodToken(data.access_token)||!await ownerAtSupabase(data.access_token))return json(res,401,{status:'signed-out'});
          const age=Math.min(3600,Math.floor(data.expires_in));
          if(!Number.isFinite(age)||age<=0)return json(res,401,{status:'signed-out'});
          session={sid:random(),supabaseToken:data.access_token,expires:now()+age*1000,state:null};
          return json(res,200,{status:'signed-in'},{'set-cookie':cookie(session.sid,age)});
        } finally {runningLogin=false;}
      }
      const known=['/api/calendar/today','/api/calendar/connect','/api/calendar/callback','/api/calendar/logout'];
      if(!known.includes(path))return json(res,404,{status:'not-found'});
      const s=findSession(req);
      if(!s||!await ownerAtSupabase(s.supabaseToken)||s!==session)
        return path==='/api/calendar/callback'?toPage(res,'retry'):json(res,401,{status:'signed-out'});
      if(path==='/api/calendar/logout'&&req.method==='POST'){
        session=null;
        return json(res,200,{status:'signed-out'},{'set-cookie':cookie('',0)});
      }
      if(path==='/api/calendar/connect'&&req.method==='POST'){
        const state=random(), verifier=random(), challenge=createHash('sha256').update(verifier).digest('base64url');
        s.state={state,verifier,expires:now()+600000};
        const u=new URL('https://accounts.google.com/o/oauth2/v2/auth');
        for(const [k,v] of Object.entries({client_id:cfg.client,redirect_uri:redirectUri,
          response_type:'code',scope:SCOPE,access_type:'offline',prompt:'consent select_account',
          state,code_challenge:challenge,code_challenge_method:'S256'}))u.searchParams.set(k,v);
        return json(res,200,{url:u.href});
      }
      if(path==='/api/calendar/callback'&&req.method==='GET'){
        const p=s.state;
        if(!p||p.expires<now()||!sameToken(url.searchParams.get('state'),p.state))return toPage(res,'retry');
        s.state=null;
        const code=url.searchParams.get('code');
        if(url.searchParams.has('error')||!goodToken(code))return toPage(res,'retry');
        const data=await googleToken({grant_type:'authorization_code',code,code_verifier:p.verifier,redirect_uri:redirectUri});
        if(s!==session||!data||!scopeOK(data.scope)||!goodToken(data.refresh_token))return toPage(res,'retry');
        await vault.save(data.refresh_token);grant++;cache(data);
        return toPage(res,'connected');
      }
      if(path!=='/api/calendar/today'||req.method!=='GET')return json(res,404,{status:'not-found'});
      const access=await googleAccess();
      if(!access)return json(res,200,{status:'disconnected'});
      const bounds=dayBounds(now());
      const events=await list(access,bounds);
      if(s!==session||s.expires<=now())return json(res,401,{status:'signed-out'});
      if(events===null)return json(res,200,{status:'disconnected'});
      if(now()>=bounds.until)return json(res,409,{status:'rollover'});
      return json(res,200,{status:'connected',date:bounds.date,nextDay:new Date(bounds.until).toISOString(),events});
    }catch{
      return path==='/api/calendar/callback'?toPage(res,'retry'):json(res,503,{status:'unavailable'});
    }
  };
}
export {SCOPE,createCalendar};
