import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {normalize,connectProvider} from './providers.mjs';
import {createCalendar} from './calendar-server.mjs';

const host='127.0.0.1', port=8765, origin='http://'+host+':'+port;
const staticFiles=new Map([
  ['/','index.html'],['/index.html','index.html'],['/chat','chat.html'],['/chat.html','chat.html'],
  ['/calendar','calendar.html'],['/calendar.html','calendar.html'],['/calendar-ui.mjs','calendar-ui.mjs'],
  ['/mail','mail.html'],['/mail.html','mail.html'],['/mail-widget.mjs','mail-widget.mjs'],
  ['/style.css','style.css'],['/dashboard.mjs','dashboard.mjs'],['/model.mjs','model.mjs'],
  ['/data/dashboard.json','data/dashboard.json'],
]);
const types={html:'text/html',json:'application/json',mjs:'text/javascript',css:'text/css'};
const common={'cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer','x-frame-options':'DENY'};
function reply(res,status,body,type='application/json',headers={}){
  res.writeHead(status,{...common,...headers,'content-type':type+'; charset=utf-8'});
  res.end(body);
}
function error(res,status,code){reply(res,status,JSON.stringify({error:code}));}
async function parse(req) {
  const chunks=[]; let size=0;
  for await (const chunk of req) {
    size+=chunk.length;
    if(size>160000) return null;
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
const calendar=createCalendar({origin,reply});
const server=createServer(async (req,res)=>{
  if(req.headers.host!==host+':'+port) return error(res,403,'local-host-required');
  let request;
  try {request=new URL(req.url,origin);} catch {return error(res,400,'invalid-path');}
  if(request.origin!==origin||!req.url.startsWith('/')||req.url.startsWith('//'))return error(res,400,'invalid-path');
  const path=request.pathname;
  if(path.startsWith('/api/calendar/')) {
    if(Number(req.headers['content-length'])>160000) return error(res,413,'too-large');
    return calendar(req,res,parse);
  }
  if(req.method==='GET'&&staticFiles.has(path)) {
    const asset=staticFiles.get(path);
    try {return reply(res,200,await readFile(new URL(asset,import.meta.url)),types[asset.split('.').pop()]);}
    catch {return error(res,500,'file-not-available');}
  }
  if(req.url!=='/api/chat'||req.method!=='POST') return error(res,404,'not-found');
  if(req.headers.origin!==origin||!(req.headers['content-type']||'').toLowerCase().startsWith('application/json')) return error(res,403,'local-origin-required');
  if(Number(req.headers['content-length'])>160000) return error(res,413,'too-large');
  let input;
  try {input=await parse(req);normalize(input);}
  catch {return error(res,400,'invalid-chat');}
  try {reply(res,200,JSON.stringify({text:await connectProvider(input)}));}
  catch(e){error(res,e.message==='provider-disabled'?503:502,'provider-unavailable');}
});
server.requestTimeout=25000;
server.headersTimeout=10000;
server.listen(port,host,()=>console.log(origin));
