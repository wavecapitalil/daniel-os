import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {deriveWidget} from './mail-widget.mjs';
const html=readFileSync(new URL('./mail.html',import.meta.url),'utf8');
const home=readFileSync(new URL('./index.html',import.meta.url),'utf8');
const widgetSource=readFileSync(new URL('./mail-widget.mjs',import.meta.url),'utf8');
const source=html.match(/<script data-mail-logic>([\s\S]*?)<\/script>/)[1];
const raw=html.match(/<script id="demo-data" type="application\/json">([^<]*)<\/script>/)[1];
const fixture=JSON.parse(raw);
const helpers=new Function(source.split('/* end-mail-model */')[0]+'\nreturn {normalizeMail,getMail};')();
const {normalizeMail,getMail}=helpers;
test('exactly three requested buckets, shared counts and up to 3 exact linked subjects',()=>{
  const items=normalizeMail(fixture);
  assert.equal(items.length,6);
  const summary=deriveWidget(html);
  assert.deepEqual(summary.counts,{reading:2,follow:2,reply:2});
  assert.deepEqual(summary.preview.map(x=>x.key),['follow','reply','reading']);
  for(const row of summary.preview)assert.equal(row.subject,getMail(items,row.key)[0].subject);
  assert.match(widgetSource,/mail\.html#.*item\.key/);
});
test('normalized view rejects duplicates/invalid dates and strips raw bodies, links, identifiers not in the contract',()=>{
  const first=fixture.items[0];
  const withRaw=normalizeMail({version:1,items:[{...first,rawBody:'secret',html:'<test>',webLink:'javascript:bad()',gmailThread:'external'}]});
  assert.deepEqual(withRaw,[first]);
  for(const items of [[first,first],[{...first,category:'__proto__'}],[{...first,receivedAt:'2026-02-30T08:20:00.000Z'}]]){
    assert.throws(()=>normalizeMail({version:1,items}),/invalid-mail-item/);
  }
  assert.throws(()=>deriveWidget(html.replace('demo-r1','actual-message')),/mail-demo-shape/);
  assert.throws(()=>deriveWidget(html.replace('id="demo-data"','id="unknown"')),/mail-demo-shape/);
  assert.equal(getMail(normalizeMail(fixture),'reading','שאינו קיים').length,0);
});
test('RTL dedicated page honors deep-link, switching, search and literal subjects without network',()=>{
  assert.match(html,/<html lang="he" dir="rtl">/);
  assert.match(html,/connect-src 'none'/);
  assert.doesNotMatch(source,/\bfetch\(|\.innerHTML\s*=/);
  const nodes={}, windowEvents={};
  class Element{
    constructor(){this.listeners={};this.children=[];this.value='';this.textContent='';this.attrs={};}
    addEventListener(name,fn){this.listeners[name]=fn;}
    setAttribute(key,val){this.attrs[key]=val;}
    replaceChildren(){this.children=[];}
    append(...elements){this.children.push(...elements);}
    focus(){this.focused=true;}
  }
  const document={getElementById:id=>nodes[id]??=new Element(),createElement:()=>new Element(),documentElement:{classList:{add(){}}}};
  document.getElementById('demo-data').textContent=JSON.stringify({version:1,items:[...fixture.items,{...fixture.items[5],id:'demo-special',subject:'<img src=x>',receivedAt:'2026-12-01T10:20:00.000Z'}]});
  const location={protocol:'file:',hash:'#reply'}, history={replaceState(_data,_unused,hash){location.hash=hash;}};
  const window={addEventListener(name,fn){windowEvents[name]=fn;}};
  new Function('document','location','history','window',source)(document,location,history,window);
  assert.equal(nodes['tab-reply'].attrs['aria-selected'],'true');
  assert.equal(nodes.items.children[0].children[1].textContent,'<img src=x>');
  nodes['tab-reply'].listeners.keydown({key:'ArrowRight',preventDefault(){}});
  assert.equal(location.hash,'#follow');assert.equal(nodes['tab-follow'].focused,true);
  nodes.search.value='הזמנה';nodes.search.listeners.input();assert.equal(nodes.items.children.length,1);
  location.hash='#reading';nodes.search.value='';windowEvents.hashchange();assert.equal(nodes.items.children.length,2);
});
test('dashboard navigation remains available and dedicated active links point back',()=>{
  for(const route of ['chat','calendar','mail'])assert.match(home,new RegExp('href="./'+route+'\\.html"'));
  assert.match(home,/<nav class="dos-nav"[\s\S]*?href=".\/mail.html"/);
  assert.match(html,/href=".\/mail.html" aria-current="page"/);
  assert.match(html,/href=".\/index.html"/);
  assert.match(home,/mail-widget[\s\S]*<svg aria-hidden="true"/);
});
