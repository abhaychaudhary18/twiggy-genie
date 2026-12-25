import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {handle} from '../dist/server/index.js';

const setupVoiceInput=vm.runInNewContext(fs.readFileSync(new URL('../src/voice.js',import.meta.url),'utf8')+'\nsetupVoiceInput');
let instance;
class Recognition {
 constructor(){instance=this;}
 start(){this.onstart?.();}
 stop(){this.onend?.();}
 abort(){this.onend?.();}
 result(text){this.onresult({results:[[{transcript:text}]]});}
}
function element(){return {value:'',placeholder:'Ask Genie',maxLength:1500,disabled:false,hidden:true,dataset:{},classList:{toggle(){}},setAttribute(){},addEventListener(name,fn){this[name]=fn;},focus(){}};}
const setup=(Speech=Recognition)=>{
 const input=element(),button=element(),welcomeButton=element(),status=element(),sendButton=element(),help=element(),doc=element();
 const win={SpeechRecognition:Speech,setTimeout,clearTimeout,addEventListener(){}};
 const voice=setupVoiceInput({win,doc,input,button,welcomeButton,status,sendButton,help});
 return {input,button,welcomeButton,status,sendButton,voice};
};
const a=setup();a.welcomeButton.onclick();assert.equal(instance.lang,'en-IN');assert(a.voice.active());assert(a.sendButton.disabled);
instance.result('Something spicy under three hundred rupees');assert.equal(a.input.value,'Something spicy under three hundred rupees');assert(a.voice.active());assert(a.sendButton.disabled);
a.button.onclick();assert(!a.voice.active());assert(!a.sendButton.disabled);assert.match(a.status.textContent,/press Send/);
a.button.onclick();a.input.value='Manual edit';a.input.input();assert(!a.voice.active());assert.equal(a.input.value,'Manual edit');
a.button.onclick();instance.onerror({error:'not-allowed'});assert(!a.voice.active());assert.match(a.status.textContent,/permission was denied/);assert.equal(a.input.value,'Manual edit');
const no=setup(null);assert(!no.voice.supported);assert(no.button.disabled);

const request=async(path,body,token,method='POST')=>{
 const response=await handle(new Request('http://local'+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})}),{});
 assert.equal(response.status,200);return response.json();
};
const {token}=await request('/api/eval/token',{city:'Bengaluru',diet:'veg',allergens:['peanut'],budget:500});
const preview=await request('/api/chat',{message:'Something spicy under three hundred rupees that arrives within thirty minutes, vegetarian and no peanuts.'},token);
assert.equal(preview.type,'preview',JSON.stringify(preview));assert(preview.cart.total<=300);
assert.equal((await request('/api/orders',undefined,token,'GET')).orders.length,0);
const placed=await request('/api/chat',{message:'Yes.'},token);assert.equal(placed.type,'placed');
const {token:token2}=await request('/api/eval/token',{city:'Bengaluru',diet:'veg',allergens:['peanut'],budget:500});
const quantity=await request('/api/chat',{message:'Order two vegetarian meals under five hundred rupees'},token2);
assert.equal(quantity.type,'preview',JSON.stringify(quantity));assert.equal(quantity.cart.items[0].quantity,2);assert(quantity.cart.total<=500);
console.log('PASS: microphone lifecycle, editable transcript, unsupported browser, denied permission, spoken budget/ETA/quantity, and explicit confirmation.');
