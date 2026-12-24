import assert from 'node:assert/strict';import {handle} from './dist/server/index.js';
for(const path of ['/','/explore','/restaurant/R001','/genie','/cart','/orders','/profile','/login','/signup','/mcp-info']){
 const r=await handle(new Request('http://local'+path),{});assert.equal(r.status,200);const html=await r.text();assert(html.includes('Twiggy'));for(const match of html.matchAll(/<script>([\s\S]*?)<\/script>/g))new Function(match[1]);
}
console.log('PASS: ten page routes and both browser scripts parse.');
