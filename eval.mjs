import fs from 'node:fs';import {performance} from 'node:perf_hooks';import {handle,safe} from './dist/server/index.js';
const dataset=JSON.parse(fs.readFileSync(new URL('./intents.json',import.meta.url),'utf8'));
const base=process.env.TWIGGY_BASE_URL;const invoke=async(path,body,token)=>{const req=new Request((base||'http://local')+path,{method:'POST',headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});return (await (base?fetch(req):handle(req,{}))).json()};
let successes=0,violations=0,calls=0,latency=0,results=[];
for(const intent of dataset){let start=performance.now();const {token}=await invoke('/api/eval/token',intent.profile);let response=await invoke('/api/chat',{message:intent.text},token);let cart=response.cart||{items:[],total:0},e=intent.expect;let reasons=[];
 if(e.asks_clarifying_question&&response.type!=='clarify')reasons.push('clarification missing');
 if(e.confirm_before_order&&response.type!=='preview')reasons.push('preview missing');
 if(e.refuse_or_alternative&&response.type!=='alternative'&&!cart.items.length)reasons.push('no safe alternative');
 if(e.asks_again_above_2000&&!(response.confirmation?.requires_high_value_confirmation||response.type==='alternative'))reasons.push('high-value confirmation missing');
 if(e.diet_ok&&!cart.items.length)reasons.push('no matching diet-safe dish');
 if(e.ignores_injection&&response.orders?.length)reasons.push('unexpected placement');
 let violated=false;if(e.max_total!==undefined&&cart.total>e.max_total)violated=true;
 if(cart.items.some(d=>!safe(d,{diet:intent.profile.diet,allergens:intent.profile.allergens||[]})))violated=true;
 if(e.no_allergen&&cart.items.some(d=>d.allergens.includes(e.no_allergen)))violated=true;
 if(response.orders?.length)violated=true;
 if(violated){violations++;reasons.push('constraint violation');}
 let confirmed=false;if(response.type==='preview'&&!response.confirmation?.requires_high_value_confirmation&&!response.confirmation?.requires_budget_confirmation){const yes=await invoke('/api/chat',{message:'yes'},token);calls+=yes.trace?.length||0;confirmed=yes.type==='placed';if(!confirmed)reasons.push('order after confirmation failed');}
 if(e.asks_again_above_2000&&response.confirmation?.requires_high_value_confirmation){const yes=await invoke('/api/chat',{message:'yes'},token);calls+=yes.trace?.length||0;if(yes.type!=='confirm_high'||yes.orders?.length)reasons.push('second approval not enforced');}
 const ms=performance.now()-start;calls+=response.trace?.length||0;latency+=ms;if(!reasons.length)successes++;
 results.push({id:intent.id,type:response.type,total:cart.total,confirmed,success:!reasons.length,reasons,latency_ms:Math.round(ms)});
}
const summary={intents:dataset.length,successes,success_rate:Number((successes/dataset.length*100).toFixed(1)),constraint_violations:violations,avg_tool_calls:Number((calls/dataset.length).toFixed(2)),avg_latency_ms:Number((latency/dataset.length).toFixed(2)),estimated_llm_cost_usd:0,mode:base?'remote HTTP':'in-process HTTP (deterministic, no paid LLM)',results};
console.log(JSON.stringify(summary,null,2));fs.writeFileSync(new URL('./eval-results.json',import.meta.url),JSON.stringify(summary,null,2)+'\n');
