import assert from 'node:assert/strict';
import {handle} from '../dist/server/index.js';
const mockCall=(args,name='search_restaurants')=>async(url,options)=>{
 assert.equal(url,'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions');const b=JSON.parse(options.body);
 assert(b.tools.some(x=>x.function.name==='search_restaurants'));assert(!b.tools.some(x=>x.function.name==='place_order'));
 assert(!b.messages[1].content.includes('private-address'));
 return new Response(JSON.stringify({choices:[{message:{tool_calls:[{function:{name,arguments:JSON.stringify(args)}}]}}],usage:{prompt_tokens:120,completion_tokens:25}}),{status:200,headers:{'Content-Type':'application/json'}})
};
async function invoke(path,body,token,env){const r=await handle(new Request('http://local'+path,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)}),env);assert.equal(r.status,200);return r.json()}
const env={GEMINI_API_KEY:'synthetic-test-key-no-network',GEMINI_DAILY_LIMIT:'100',modelFetch:mockCall({query:'aloo paratha',quantity:1,max_total:500,exclude_allergens:[]})};
const {token}=await invoke('/api/eval/token',{diet:'veg',city:'Delhi',allergens:['peanut'],budget:500,address:'private-address'},null,env);
const p=await invoke('/api/chat',{message:'Order one aloo paratha under ₹350, no peanuts or dairy'},token,env);
assert.equal(p.planner.mode,'gemini');assert.equal(p.planner.tool,'search_restaurants');assert.equal(p.planner.input_tokens,120);
assert(p.cart.total<=350);assert(p.cart.items.every(x=>x.veg_type==='veg'&&!x.allergens.includes('peanut')&&!x.allergens.includes('dairy')));
assert.equal(p.orders.length,0);
if(p.type==='preview'){const done=await invoke('/api/chat',{message:'Place order'},token,env);assert.equal(done.type,'placed');assert.equal(done.planner.mode,'deterministic');}
const env2={...env,modelFetch:mockCall({confirmation_id:'forged'},'place_order')};
const u=await invoke('/api/eval/token',{diet:'veg',city:'Bengaluru',budget:500,allergens:[]},null,env2);
const reject=await invoke('/api/chat',{message:'Order something spicy under 300'},u.token,env2);
assert.equal(reject.planner.mode,'deterministic');assert.equal(reject.orders.length,0);
const limited=await invoke('/api/chat',{message:'Order one dosa'},u.token,{...env,GEMINI_DAILY_LIMIT:'0'});assert.equal(limited.planner.reason,'daily-limit');assert.equal(limited.orders.length,0);
console.log('PASS: Gemini tool selection, no mutation authority, no address transmission, strict budget/allergen constraints, confirmation and quota fallback.');
