const keys=['reading','follow','reply'];
const labels={reading:'חדר הקריאה',follow:'חשוב למעקב',reply:'צריך תשובה'};
function deriveWidget(page){
  // The offline demo document is the single fixture source. Extract JSON only; do not inject or parse its HTML.
  if(typeof page!=='string'||page.length>100000)throw Error('mail-demo-shape');
  const found=page.match(/<script id="demo-data" type="application\/json">([^<]*)<\/script>/);
  if(!found)throw Error('mail-demo-shape');
  const {version,items}=JSON.parse(found[1]);
  if(version!==1||!Array.isArray(items)||items.length>500)throw Error('mail-demo-shape');
  const counts=Object.fromEntries(keys.map(key=>[key,0])), seen=new Set(), latest={};
  for(const x of items){
    if(!x||typeof x.id!=='string'||!/^demo-[a-z0-9]+$/.test(x.id)||seen.has(x.id)||!keys.includes(x.category)||
      typeof x.subject!=='string'||!x.subject.trim()||x.subject.length>300||!Number.isFinite(Date.parse(x.receivedAt)))throw Error('mail-demo-shape');
    seen.add(x.id);
    counts[x.category]++;
    if(Object.hasOwn(labels,x.category)&&(!latest[x.category]||x.receivedAt>latest[x.category].receivedAt))latest[x.category]=x;
  }
  return {counts,preview:['follow','reply','reading'].filter(key=>latest[key]).map(key=>({key,label:labels[key],subject:latest[key].subject}))};
}
async function load(){
  const status=document.getElementById('mail-widget-status');
  const list=document.getElementById('mail-previews');
  if(!status||!list)return;
  try{
    const response=await fetch('./mail.html',{cache:'no-store',credentials:'omit',redirect:'error'});
    if(!response.ok)throw Error('mail-demo-load');
    const {counts,preview}=deriveWidget(await response.text());
    for(const key of keys)document.getElementById('mail-count-'+key).textContent=String(counts[key]);
    list.replaceChildren(...preview.map(item=>{
      const li=document.createElement('li'),label=document.createElement('small'),subject=document.createElement('a');
      label.textContent=item.label;subject.textContent=item.subject;subject.href='./mail.html#'+item.key;subject.dir='auto';li.append(label,subject);return li;
    }));
    status.textContent='';
  }catch{status.textContent='לא ניתן לטעון את נתוני ההדגמה.';}
}
if(typeof document!=='undefined')load();
export {deriveWidget};