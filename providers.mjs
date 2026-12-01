
const configs={
  gpt:['OPENAI_API_KEY','OPENAI_CHAT_MODEL'],
  claude:['ANTHROPIC_API_KEY','ANTHROPIC_CHAT_MODEL'],
  gemini:['GEMINI_API_KEY','GEMINI_CHAT_MODEL'],
};
function normalize(input) {
  if(!input||!Object.hasOwn(configs,input.model)||!Array.isArray(input.messages)||!input.messages.length||input.messages.length>24) throw new Error('invalid-chat');
  let total=0;
  const messages=input.messages.map((m,i)=>{
    if(!m||m.role!==(i%2===0?'user':'assistant')||typeof m.text!=='string'||!m.text.trim()||m.text.length>4000) throw new Error('invalid-chat');
    total+=m.text.length;
    return {role:m.role,text:m.text};
  });
  if(total>24000||messages.at(-1).role!=='user') throw new Error('invalid-chat');
  return {model:input.model,messages};
}
function requestFor(provider, model, messages, key) {
  const history=messages.map(m=>({role:m.role,content:m.text}));
  const json={'content-type':'application/json'};
  if(provider==='gpt') return ['https://api.openai.com/v1/chat/completions',{...json,authorization:'Bearer '+key},{model,messages:history,max_completion_tokens:1024,store:false},p=>p.choices?.[0]?.message?.content];
  if(provider==='claude') return ['https://api.anthropic.com/v1/messages',{...json,'x-api-key':key,'anthropic-version':'2023-06-01'},{model,max_tokens:1024,messages:history},p=>p.content?.filter(x=>x.type==='text').map(x=>x.text).join('')];
  if(provider==='gemini') return ['https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(model)+':generateContent',{...json,'x-goog-api-key':key},{contents:messages.map(m=>({role:m.role==='assistant'?'model':'user',parts:[{text:m.text}]})),generationConfig:{maxOutputTokens:1024}},p=>p.candidates?.[0]?.content?.parts?.filter(x=>!x.thought&&typeof x.text==='string').map(x=>x.text).join('')];
  throw new Error('invalid-chat');
}
async function connectProvider(input,{env,send}={env:process.env,send:fetch}) {
  const {model:provider,messages}=normalize(input);
  const config=configs[provider];
  const key=env[config[0]], model=env[config[1]];
  if(env.DANIEL_OS_ENABLE_LIVE!=='1'||!key||typeof model!=='string'||!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,99}$/.test(model)) throw new Error('provider-disabled');
  const [url,headers,body,extract]=requestFor(provider,model,messages,key);
  const response=await send(url,{method:'POST',headers,body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(20000)});
  if(!response.ok) throw new Error('provider-error');
  const answer=extract(await response.json());
  if(typeof answer!=='string'||!answer.trim()) throw new Error('provider-error');
  return answer.slice(0,4000);
}

export {normalize, connectProvider};
