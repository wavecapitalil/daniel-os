import test from 'node:test';
import assert from 'node:assert/strict';
import {normalize, connectProvider} from './providers.mjs';

const messages=[{role:'user',text:'one'},{role:'assistant',text:'two'},{role:'user',text:'three'}];
const cases={
  gpt:['OPENAI_API_KEY','OPENAI_CHAT_MODEL','api.openai.com',{choices:[{message:{content:'g'}}]},'g'],
  claude:['ANTHROPIC_API_KEY','ANTHROPIC_CHAT_MODEL','api.anthropic.com',{content:[{type:'text',text:'c'}]},'c'],
  gemini:['GEMINI_API_KEY','GEMINI_CHAT_MODEL','generativelanguage.googleapis.com',{candidates:[{content:{parts:[{thought:true,text:'hidden'},{text:'e'}]}}]},'e'],
};
for(const [model,[key,envModel,hostname,format,expected]] of Object.entries(cases)){
  test(model+' receives all roles in one thread', async()=>{
    const env={DANIEL_OS_ENABLE_LIVE:'1',[key]:'test-secret',[envModel]:'fake-model'};
    const answer=await connectProvider({model,messages},{env,send:async(url,req)=>{
      assert(new URL(url).hostname===hostname,'fixed provider');
      const body=JSON.parse(req.body), history=body.messages||body.contents;
      assert(history.length===3&&(history[1].content==='two'||(history[1].role==='model'&&history[1].parts[0].text==='two')),'history mapping');
      assert(!req.body.includes('test-secret')&&req.redirect==='error','no key in payload');
      return {ok:true,json:async()=>format};
    }});
    assert(answer===expected,'extract response');
  });
}
test('malformed model, role and length rejected',()=>{
  for(const input of [{model:'__proto__',messages},{model:'gpt',messages:messages.slice(1)},{model:'gpt',messages:messages.slice(0,2)},{model:'gpt',messages:[{role:'user',text:'x'.repeat(4001)}]}]){
    try{normalize(input);throw Error('accepted bad input');}
    catch(e){assert(e.message==='invalid-chat','reject malformed');}
  }
});
test('with live off, no external request even with configured key',async()=>{
  try{await connectProvider({model:'gpt',messages},{env:{OPENAI_API_KEY:'mock',OPENAI_CHAT_MODEL:'m'},send:()=>{throw Error('network attempted');}});throw Error('allowed');}
  catch(e){assert(e.message==='provider-disabled','default disabled');}
});
