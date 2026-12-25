import assert from 'node:assert/strict';
import {handle} from '../dist/server/index.js';
async function req(path,body,token,method='POST'){
 const response=await handle(new Request('https://local'+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})}),{});
 return {status:response.status,data:await response.json()}
}
const {data:{token}}=await req('/api/eval/token',{diet:'veg',allergens:['peanut'],city:'Delhi',budget:5000});
const call=(name,args={})=>req('/api/tools/'+name,args,token);
const {data:search}=await call('search_restaurants',{max_price:300});
const dish=search.restaurants[0].matching_dishes[0];
assert.equal((await call('add_to_cart',{dish_id:dish.id})).status,200);
assert.notEqual((await call('preview_order',{payment_method:'live_card'})).status,200);
const upi=(await call('preview_order',{payment_method:'demo_upi'})).data;
assert.equal(upi.payment_mode,'simulation');assert.equal(upi.payment_method,'demo_upi');
const card=(await call('preview_order',{payment_method:'demo_card'})).data;
assert.notEqual(card.confirmation_id,upi.confirmation_id);
assert.notEqual((await call('place_order',{confirmation_id:upi.confirmation_id})).status,200);
const order=(await call('place_order',{confirmation_id:card.confirmation_id})).data;
assert.equal(order.payment.method,'demo_card');assert.equal(order.payment.mode,'simulation');assert.equal(order.payment.status,'SIMULATED_SUCCESS');assert.equal(order.payment.amount,order.total);
const tracked=(await call('track_order',{order_id:order.id})).data;
assert.equal(tracked.payment.reference,order.payment.reference);
const cancelled=(await call('cancel_order',{order_id:order.id})).data;
assert.equal(cancelled.payment.status,'DEMO_CANCELLED');
console.log('PASS: simulated payments, invalid methods rejected, preview-bound method, stale preview rejection, persisted receipt and cancellation.');
