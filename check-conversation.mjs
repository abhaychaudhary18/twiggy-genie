import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {handle} from '../dist/server/index.js';

const {setupVoiceInput,setupConversation}=vm.runInNewContext(fs.readFileSync(new URL('../src/voice.js',import.meta.url),'utf8')+'\n({setupVoiceInput,setupConversation})');
let rec,spoken;let sent=[];let starts=0;
class Recognition{constructor(){rec=this}start(){starts++;this.onstart?.()}stop(){this.onend?.()}abort(){this.onend?.()}result(text,final=false){let r=[{transcript:text}];r.isFinal=final;this.onresult({results:[r]})}}
class Utterance{constructor(text){this.text=text}}
function el(){return {value:'',placeholder:'Order',maxLength:1500,dataset:{},hidden:false,classList:{toggle(){}},setAttribute(){},addEventListener(){},focus(){}}}
const input=el(),button=el(),toggle=el(),welcome=el(),status=el(),sendButton=el(),help=el(),doc={hidden:false,addEventListener(){}};
const win={SpeechRecognition:Recognition,SpeechSynthesisUtterance:Utterance,speechSynthesis:{speak(u){spoken=u},cancel(){}},setTimeout,clearTimeout,addEventListener(){}};
const voice=setupVoiceInput({win,doc,input,button,status,sendButton,help,onFinal:t=>conversation.accept(t),onPause:e=>conversation.pause(e)});
const conversation=setupConversation({win,doc,voice,input,toggle,welcome,manualButton:button,status,send:t=>{sent.push(t);input.value=''},getGreeting:()=> 'Hello! What would you like to eat today?'});
toggle.onclick();assert(conversation.active());assert.match(spoken.text,/Hello/);assert.equal(starts,0,'Must not listen while speaking');
spoken.onend();assert(voice.active());rec.result('Order one aloo',false);assert.equal(sent.length,0);
rec.result('Order one aloo paratha',true);assert.equal(sent.length,0,'Send only when speech finishes');rec.onend();assert.deepEqual(sent,['Order one aloo paratha']);
conversation.respond('Aloo Paratha, ₹341. Shall I place this order?','preview');assert(!voice.active());assert.match(spoken.text,/341 rupees/);spoken.onend();rec.result('Place order',true);rec.onend();assert.deepEqual(sent,['Order one aloo paratha','Place order']);
conversation.respond('Demo order placed','placed');spoken.onend();assert(!conversation.active());assert(!voice.active());
toggle.onclick();spoken.onend();rec.result('yes',false);rec.onerror({error:'no-speech'});assert(!conversation.active());assert.equal(sent.length,2,'Interim speech and errors never submit');
console.log('PASS: opt-in speech conversation, echo protection, final-only transcripts, spoken confirmation, pause and error handling.');

async function request(path,body,token,method='POST'){const res=await handle(new Request('http://local'+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})}),{});return {status:res.status,data:await res.json()}}
const profile={city:'Delhi',diet:'veg',allergens:['peanut'],budget:500};
const account=(await request('/api/auth/signup',{email:'qa@example.test',password:'synthetic-test-password',profile})).data;const token=account.token;
const me=await request('/api/me',undefined,token,'GET');assert.equal(me.data.email,'qa@example.test');assert.equal(me.data.profile.city,'Delhi');
let result=(await request('/api/chat',{message:'I want one aloo paratha'},token)).data;assert.equal(result.type,'preview');assert.match(result.cart.items[0].name,/Aloo Paratha/);
result=(await request('/api/chat',{message:'Order one garlic bread'},token)).data;assert.equal(result.type,'alternative');assert.match(result.reply,/garlic bread is not in/);assert.equal(result.confirmation,null);assert.equal(result.cart.items.length,1);
result=(await request('/api/chat',{message:'place order'},token)).data;assert.equal(result.type,'clarify');assert.equal(result.orders.length,0);
result=(await request('/api/chat',{message:'I want one aloo paratha'},token)).data;assert.equal(result.type,'preview');assert.equal(result.orders.length,0);
result=(await request('/api/chat',{message:'Please place my order.'},token)).data;assert.equal(result.type,'placed');assert.equal(result.orders.length,1);
assert.equal((await request('/api/me',undefined,token,'GET')).data.orders.length,1);
await request('/api/auth/logout',{},token);assert.equal((await request('/api/me',undefined,token,'GET')).status,401);
const re=(await request('/api/auth/login',{email:'qa@example.test',password:'synthetic-test-password'})).data;
assert.equal((await request('/api/me',undefined,re.token,'GET')).data.orders.length,1);
console.log('PASS: catalogue-wide name, unknown dish, stale-preview invalidation, explicit order confirmation, persistent account and revocation.');
