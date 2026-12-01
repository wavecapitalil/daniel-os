import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {dayBounds,normalizeEvents} from './calendar-core.mjs';
import {SCOPE,createCalendar} from './calendar-server.mjs';
const origin='http://127.0.0.1:8765';
const owner='aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
const env={DANIEL_OS_CALENDAR:'1',DOS_SUPABASE_URL:'https://fixture.supabase.co',DOS_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_fixture',
  DOS_OWNER_ID:owner,DOS_OWNER_EMAIL:'owner@example.invalid',DOS_GOOGLE_CLIENT_ID:'test.apps.googleusercontent.com',DOS_GOOGLE_CLIENT_SECRET:'fixture',
  DOS_GOOGLE_VAULT_KEY:'00'.repeat(32)};
const start='2026-12-01T10:00:00Z', mid='2026-12-01T11:00:00Z', end='2026-12-01T12:00:00Z';
const dayEvent={id:'day',status:'confirmed',summary:'All-day',start:{date:'2026-11-30'},end:{date:'2026-12-02'}};
const e1={id:'first',status:'confirmed',summary:'Fiction <b>',start:{dateTime:start},end:{dateTime:end},
  recurringEventId:'series',location:'Sample street',htmlLink:'https://calendar.google.com/calendar/event?eid=example'};
const e2={id:'second',status:'confirmed',summary:'Overlap',start:{dateTime:mid},end:{dateTime:end},htmlLink:'javascript:bad()'};
test('Jerusalem midnight boundaries advance correctly over DST',()=>{
  const iso=n=>new Date(n).toISOString();
  const m=dayBounds(Date.parse('2026-03-27T12:00:00Z'));assert.equal(m.date,'2026-03-27');
  assert.equal(iso(m.from),'2026-03-26T22:00:00.000Z');assert.equal(iso(m.until),'2026-03-27T21:00:00.000Z');
  const oct=dayBounds(Date.parse('2026-10-25T12:00:00Z'));
  assert.equal(oct.until-oct.from,25*3600000);
});
test('all-day, recurring, overlap and canceled/suspicious links filtered',()=>{
  const events=normalizeEvents([e1,e2,dayEvent,{...e1,id:'gone',status:'cancelled'},
    {...dayEvent,id:'old',end:{date:'2026-12-01'}}],dayBounds(Date.parse(start)));
  assert.equal(events.length,3);assert.equal(events[0].allDay,true);assert.equal(events[1].recurring,true);
  assert.equal(events[1].overlap,true);assert.equal(events[1].title,'Fiction <b>');assert.equal(events[2].overlap,true);assert.equal(events[2].link,'');
  assert.equal(events[1].location,'Sample street');assert.equal(events[1].link,e1.htmlLink);
});
function model(settings=env){
  let clock=Date.parse(start),token=null,wrongOwner=false,expired=false,redirect,googleReads=0;
  const calls=[];
  const vault={read:async()=>token,save:async x=>{token=x;}};
  const send=async(url,opts)=>{
    const u=new URL(url);calls.push({u,opts});
    const out=(data,status=200)=>({ok:status===200,status,json:async()=>data});
    if(u.hostname==='fixture.supabase.co'){
      if(u.pathname.endsWith('/token'))return out({access_token:'supabase-fake-auth-token',expires_in:3600});
      return out({id:wrongOwner?'another':owner,email:env.DOS_OWNER_EMAIL});
    }
    if(u.hostname==='oauth2.googleapis.com'){
      if(expired)return out({error:'invalid_grant'},400);
      if(opts.body.get('grant_type')==='authorization_code'){
        const actual=createHash('sha256').update(opts.body.get('code_verifier')).digest('base64url');
        assert.equal(actual,redirect.searchParams.get('code_challenge'));
        assert.equal(opts.body.get('redirect_uri'),origin+'/api/calendar/callback');
      }
      return out({scope:SCOPE,access_token:'google-fake-access-token',refresh_token:'google-fake-refresh-token',expires_in:60,token_type:'Bearer'});
    }
    assert.equal(u.hostname,'www.googleapis.com');assert.equal(u.pathname,'/calendar/v3/calendars/primary/events');
    assert.equal(opts.method,undefined);assert.equal(u.searchParams.get('timeZone'),'Asia/Jerusalem');
    assert.equal(u.searchParams.get('singleEvents'),'true');assert.equal(u.searchParams.get('showDeleted'),'false');
    assert.equal(u.searchParams.get('timeMin'),'2026-11-30T22:00:00.000Z');
    googleReads++;
    return u.searchParams.has('pageToken')?out({items:[e2]}):out({items:[e1,dayEvent],nextPageToken:'two'});
  };
  const cal=createCalendar({origin,env:settings,reply:(r,status,body,type,headers)=>Object.assign(r,{status,body:body?JSON.parse(body):null,headers}),
    send,vault,now:()=>clock});
  async function request(path,{post=false,cookie,body={},from=origin}={}){
    const res={};await cal({url:'/api/calendar/'+path,method:post?'POST':'GET',headers:{origin:from,'content-type':'application/json',cookie}},res,async()=>body);return res;
  }
  return {request,calls,setRedirect(u){redirect=u;},deny(){wrongOwner=true;},expire(){expired=true;clock+=62000;},counts:()=>({token,googleReads})};
}
const login={post:true,body:{email:'owner@example.invalid',password:'mock-password'}};
test('disabled config and anonymous/foreign origin fail without external requests',async()=>{
  const disabled=model({});assert.equal((await disabled.request('today')).status,503);assert.equal(disabled.calls.length,0);
  const m=model();assert.equal((await m.request('today')).status,401);
  assert.equal((await m.request('login',{...login,from:'https://not-local.invalid'})).status,403);
  assert.equal(m.calls.length,0);
});
test('owner callback PKCE, state/replay, two Google GET pages, reconnect, logout',async()=>{
  const m=model();const signed=await m.request('login',login);assert.equal(signed.status,200);
  const cookie=signed.headers['set-cookie'].split(';')[0];
  assert.match(signed.headers['set-cookie'],/HttpOnly; SameSite=Lax/);
  assert.equal((await m.request('today',{cookie})).body.status,'disconnected');
  const c=await m.request('connect',{post:true,cookie});const redirect=new URL(c.body.url);m.setRedirect(redirect);
  assert.equal(redirect.origin,'https://accounts.google.com');assert.equal(redirect.searchParams.get('scope'),SCOPE);
  assert.equal(redirect.searchParams.get('code_challenge_method'),'S256');
  assert.equal((await m.request('callback?state=wrong&code=some-mock-code',{cookie})).headers.location,'/calendar?oauth=retry');
  const callback='callback?state='+redirect.searchParams.get('state')+'&code=some-mock-code';
  assert.equal((await m.request(callback,{cookie})).headers.location,'/calendar?oauth=connected');
  assert.equal((await m.request(callback,{cookie})).headers.location,'/calendar?oauth=retry');
  const packet=(await m.request('today',{cookie})).body;
  assert.equal(packet.events.length,3);assert.equal(packet.date,'2026-12-01');
  assert.equal(m.counts().googleReads,2);assert.equal(m.counts().token,'google-fake-refresh-token');
  assert.ok(!JSON.stringify(packet).includes('google-fake'));
  m.expire();
  assert.equal((await m.request('today',{cookie})).body.status,'disconnected');
  assert.equal((await m.request('logout',{post:true,cookie})).status,200);
  assert.equal((await m.request('today',{cookie})).status,401);
});
test('different Supabase user denied before touching Google',async()=>{
  const m=model();m.deny();assert.equal((await m.request('login',login)).status,401);
  assert.ok(m.calls.every(({u})=>u.hostname==='fixture.supabase.co'));
});
