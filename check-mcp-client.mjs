import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {handle} from '../dist/server/index.js';
import fs from 'node:fs';
const dishes=JSON.parse(fs.readFileSync(new URL('../data/dishes.json',import.meta.url),'utf8'));
let server,base=process.env.TWIGGY_BASE_URL,endpoint=process.env.TWIGGY_MCP_PATH||'/mcp';
if(!base){
 server=createServer(async(req,res)=>{try{let chunks=[];for await(const c of req)chunks.push(c);const body=Buffer.concat(chunks);const result=await handle(new Request('http://localhost'+req.url,{method:req.method,headers:req.headers,...(body.length?{body}:{})}),{});res.writeHead(result.status,Object.fromEntries(result.headers));res.end(Buffer.from(await result.arrayBuffer()))}catch{res.writeHead(500);res.end('Error')}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));base='http://127.0.0.1:'+server.address().port;
}
const clients=[];
try{
 const profile={diet:'veg',city:'Bengaluru',allergens:['peanut'],budget:500};
 const token=async p=>{const res=await fetch(base+'/api/eval/token',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(p)});assert.equal(res.status,200);return (await res.json()).token};
 const connect=async p=>{const t=await token(p);const c=new Client({name:'twiggy-official-sdk-check',version:'1.0.0'});clients.push(c);const transport=new StreamableHTTPClientTransport(new URL(endpoint,base),{requestInit:{headers:{Authorization:'Bearer '+t},redirect:'error'}});await c.connect(transport);return c};
 const a=await connect(profile),b=await connect({...profile,diet:'nonveg'});
 const list=await a.listTools();assert.equal(list.tools.length,8);assert(list.tools.every(t=>t.inputSchema?.type==='object'&&t.outputSchema?.properties));
 const call=async(c,name,args={})=>c.callTool({name,arguments:args});
 const search=await call(a,'search_restaurants',{max_price:300,max_eta_minutes:45,vegetarian:true,exclude_allergens:['peanut']});
 assert(!search.isError);const rs=search.structuredContent.restaurants;assert(rs.length>0);const dish=rs[0].matching_dishes[0];
 assert(dish.price<=300&&dish.eta_minutes<=45&&dish.veg_type==='veg'&&!dish.allergens.includes('peanut'));
 const menu=await call(a,'get_menu',{restaurant_id:dish.restaurant_id});assert(!menu.isError);assert(menu.structuredContent.dishes.some(x=>x.id===dish.id));
 const unsafe=dishes.find(x=>x.veg_type!=='veg'||x.allergens.includes('peanut'));
 assert((await call(a,'add_to_cart',{dish_id:unsafe.id})).isError);
 assert((await call(a,'add_to_cart',{dish_id:dish.id,max_total:1})).isError);
 assert(!(await call(a,'add_to_cart',{dish_id:dish.id,max_total:300})).isError);
 assert.equal((await call(b,'view_cart')).structuredContent.items.length,0);
 assert((await call(a,'place_order',{confirmation_id:'invalid'})).isError);
 const p=await call(a,'preview_order',{max_total:300});assert(!p.isError);
 assert((await call(b,'place_order',{confirmation_id:p.structuredContent.confirmation_id})).isError);
 const placed=await call(a,'place_order',{confirmation_id:p.structuredContent.confirmation_id});assert(!placed.isError,JSON.stringify(placed));assert.equal(placed.structuredContent.status,'PLACED');
 assert((await call(a,'place_order',{confirmation_id:p.structuredContent.confirmation_id})).isError);
 const orderId=placed.structuredContent.id;
 assert(!(await call(a,'track_order',{order_id:orderId})).isError);
 assert((await call(b,'track_order',{order_id:orderId})).isError);
 console.log(JSON.stringify({ok:true,client:'official @modelcontextprotocol/sdk StreamableHTTPClientTransport',endpoint:base+endpoint,tools:list.tools.length,checks:['initialize','tools/list with typed outputs','search','menu','diet/allergen rejection','budget rejection','per-user cart and order isolation','invalid/replayed/cross-user confirmation rejection','preview and place','tracking']},null,2));
}finally{for(const client of clients)try{await client.close()}catch{}if(server)await new Promise(resolve=>server.close(resolve))}
