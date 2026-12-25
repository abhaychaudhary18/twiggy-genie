const JSON_HEADERS={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Authorization, Content-Type, MCP-Protocol-Version, Accept','Access-Control-Allow-Methods':'GET, POST, PATCH, DELETE, OPTIONS'};
const json=(x,status=200)=>new Response(JSON.stringify(x),{status,headers:JSON_HEADERS});
const hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
const hash=async t=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t)));
async function passwordHash(password,salt){const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);return hex(await crypto.subtle.deriveBits({name:'PBKDF2',salt:new TextEncoder().encode(salt),iterations:100000,hash:'SHA-256'},key,256))}
const ACCOUNT_SESSION_MS=30*86400000, EVAL_SESSION_MS=7*86400000;
const randomToken=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
const memory=new Map();
const storeFor=env=>env.DB?{
 async insert(r){await env.DB.prepare('INSERT INTO accounts (id,email,salt,password_hash,token_hash,expires_at,state,version) VALUES (?,?,?,?,?,?,?,0)').bind(r.id,r.email,r.salt,r.password_hash,r.token_hash,r.expires_at,r.state).run()},
 async byToken(t){return env.DB.prepare('SELECT * FROM accounts WHERE token_hash=? AND expires_at>?').bind(t,Date.now()).first()},
 async byEmail(e){return env.DB.prepare('SELECT * FROM accounts WHERE email=?').bind(e).first()},
 async save(r,s){const res=await env.DB.prepare('UPDATE accounts SET state=?,version=version+1 WHERE id=? AND version=? AND token_hash=?').bind(JSON.stringify(s),r.id,r.version,r.token_hash).run();return res.meta.changes===1},
 async rotate(r,h,exp){await env.DB.prepare('UPDATE accounts SET token_hash=?,expires_at=?,version=version+1 WHERE id=?').bind(h,exp,r.id).run()},
 async extend(r,exp){await env.DB.prepare('UPDATE accounts SET expires_at=? WHERE id=? AND token_hash=? AND expires_at>?').bind(exp,r.id,r.token_hash,Date.now()).run()},
 async revoke(r){await env.DB.prepare('UPDATE accounts SET expires_at=0 WHERE id=? AND token_hash=?').bind(r.id,r.token_hash).run()}
}:{
 async insert(r){if(r.email&&[...memory.values()].some(x=>x.email===r.email))fail('Email already exists.');memory.set(r.id,{...r,version:0})},
 async byToken(t){return [...memory.values()].find(x=>x.token_hash===t&&x.expires_at>Date.now())},
 async byEmail(e){return [...memory.values()].find(x=>x.email===e)},
 async save(r,s){const latest=memory.get(r.id);if(latest.version!==r.version||latest.token_hash!==r.token_hash)return false;memory.set(r.id,{...latest,state:JSON.stringify(s),version:latest.version+1});return true},
 async rotate(r,h,exp){const latest=memory.get(r.id);memory.set(r.id,{...latest,token_hash:h,expires_at:exp,version:latest.version+1})},
 async extend(r,exp){const latest=memory.get(r.id);if(latest?.token_hash===r.token_hash&&latest.expires_at>Date.now())memory.set(r.id,{...latest,expires_at:exp})},
 async revoke(r){const latest=memory.get(r.id);if(latest?.token_hash===r.token_hash)memory.set(r.id,{...latest,expires_at:0})}
};
async function createAccount(db,p,email=null,password=null){const token=randomToken(),salt=password?randomToken():null, user={id:uuid(),email,salt,password_hash:password?await passwordHash(password,salt):null,token_hash:await hash(token),expires_at:Date.now()+(email?ACCOUNT_SESSION_MS:EVAL_SESSION_MS),state:JSON.stringify(fresh(p))};await db.insert(user);return {token,profile:JSON.parse(user.state).profile,user_id:user.id};}
async function auth(req,db){const t=req.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];if(!t)return null;return db.byToken(await hash(t));}
const rpc=(id,result)=>({jsonrpc:'2.0',id,result});
const rpcErr=(id,code,message)=>({jsonrpc:'2.0',id,error:{code,message}});
function toolResult(result,error=false){return {content:[{type:'text',text:JSON.stringify(result)}],structuredContent:result,isError:error}}
async function handle(req,env={}){
 const url=new URL(req.url),path=url.pathname,db=storeFor(env);
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:JSON_HEADERS});
 if(['/','/index.html','/dashboard','/genie','/explore','/real-food','/cart','/orders','/profile','/login','/signup','/mcp-info'].includes(path)||/^\/restaurant\/R\d{3}$/.test(path))return new Response(HTML,{headers:{'content-type':'text/html; charset=utf-8','x-content-type-options':'nosniff'}});
 if(path.startsWith('/fonts/')&&Object.prototype.hasOwnProperty.call(FONT_ASSETS,path.slice(7)))return new Response(Uint8Array.from(atob(FONT_ASSETS[path.slice(7)]),c=>c.charCodeAt(0)),{headers:{'content-type':'font/ttf','cache-control':'public,max-age=604800'}});
 if(path.startsWith('/slides/')&&Object.prototype.hasOwnProperty.call(PHOTO_ASSETS,path.slice(8)))return new Response(Uint8Array.from(atob(PHOTO_ASSETS[path.slice(8)]),c=>c.charCodeAt(0)),{headers:{'content-type':'image/jpeg','cache-control':'public,max-age=604800'}});
 if(path==='/hero.jpg'&&HERO.length)return new Response(Uint8Array.from(atob(HERO),c=>c.charCodeAt(0)),{headers:{'content-type':'image/jpeg','cache-control':'public,max-age=86400'}});
 if(path==='/health')return json({ok:true,restaurants:RESTAURANTS.length,dishes:DISHES.length,storage:env.DB?'D1':'memory',agent:env.GEMINI_API_KEY?'gemini-with-safe-fallback':'deterministic',model:env.GEMINI_API_KEY?(env.GEMINI_MODEL||GEMINI_DEFAULT_MODEL):null,model_daily_limit:env.GEMINI_API_KEY?100:0});
 if(path==='/api/catalog')return json({cities:Object.keys(CITIES),diets:DIETS,allergens:ALLERGENS});
 try{
 if(path==='/api/eval/token'&&req.method==='POST')return json(await createAccount(db,await req.json()));
 if(path==='/api/auth/signup'&&req.method==='POST'){const b=await req.json(),email=String(b.email||'').trim().toLowerCase(),pass=String(b.password||'');if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||pass.length<8||pass.length>256)fail('Enter a valid email and password of at least 8 characters.');if(email.endsWith('@mcp.twiggy.invalid'))fail('Reserved email domain.');if(await db.byEmail(email))fail('Email already registered. Please sign in.');return json(await createAccount(db,b.profile||b,email,pass));}
 if(path==='/api/auth/login'&&req.method==='POST'){const b=await req.json(),r=await db.byEmail(String(b.email||'').trim().toLowerCase());if(!r||!r.password_hash||await passwordHash(String(b.password||''),r.salt)!==r.password_hash)return json({error:'Invalid email or password.'},401);const token=randomToken();await db.rotate(r,await hash(token),Date.now()+ACCOUNT_SESSION_MS);return json({token,profile:JSON.parse(r.state).profile});}
 if(path==='/mcp'&&req.method==='POST'&&env.TWIGGY_SITES_MCP==='true'&&!req.headers.get('authorization')){const x=await req.clone().json();if(x.method==='server/discover')return json(rpc(x.id,{supportedVersions:['2026-07-28'],capabilities:{tools:{}}}));if(req.headers.get('oai-authenticated-user-id')&&x.method==='tools/list')return json(rpc(x.id,{tools:TOOL_DEFS}));}
 let r=await auth(req,db);
 // Platform dispatch authenticates /mcp and injects a trusted site-scoped ID.
 // Never trust these headers on the public /api/mcp alias or standalone server.
 if(!r&&path==='/mcp'&&env.TWIGGY_SITES_MCP==='true'){
  const identity=req.headers.get('oai-authenticated-user-id');
  if(identity&&identity.length<=256){
    const email='mcp-'+await hash(identity)+'@mcp.twiggy.invalid';
    r=await db.byEmail(email);
    if(!r){try{await createAccount(db,{diet:'veg',city:'Bengaluru',allergens:[],budget:500},email)}catch{}r=await db.byEmail(email)}
  }
 }
 if(!r)return json({error:'A valid Bearer token is required.'},401);
 if(path==='/api/auth/logout'&&req.method==='POST'){await db.revoke(r);return json({ok:true})}
 // Renew only account sessions that are nearing expiration. Token rotation and logout remain enforced.
 if(r.email&&r.expires_at<Date.now()+15*86400000)await db.extend(r,Date.now()+ACCOUNT_SESSION_MS);
 const s=JSON.parse(r.state),save=async()=>{if(!await db.save(r,s))fail('Cart changed concurrently. Retry with current cart.','CONFLICT')};
 if(path==='/mcp'||path==='/api/mcp'){
 if(req.method==='GET')return new Response(null,{status:405,headers:JSON_HEADERS});
 if(req.method!=='POST')return json({error:'POST required'},405);
 const b=await req.json();if(!b||b.jsonrpc!=='2.0')return json(rpcErr(b?.id??null,-32600,'Invalid request'));
 if(b.id===undefined)return new Response(null,{status:202,headers:JSON_HEADERS});
 if(b.method==='initialize')return json(rpc(b.id,{protocolVersion:['2025-03-26','2025-06-18','2025-11-25','2026-07-28'].includes(b.params?.protocolVersion)?b.params.protocolVersion:'2025-03-26',capabilities:{tools:{listChanged:false}},serverInfo:{name:'twiggy-genie',version:'1.0.0'}}));
 if(b.method==='server/discover')return json(rpc(b.id,{supportedVersions:['2026-07-28'],capabilities:{tools:{}}}));
 if(b.method==='ping')return json(rpc(b.id,{}));
 if(b.method==='tools/list')return json(rpc(b.id,{tools:TOOL_DEFS}));
 if(b.method==='tools/call'){try{const name=b.params?.name,args=b.params?.arguments||{},result=tool(s,name,validatedToolArgs(name,args));if(['add_to_cart','preview_order','place_order','cancel_order'].includes(name))await save();return json(rpc(b.id,toolResult(result)));}catch(e){return json(rpc(b.id,toolResult({error:e.message,code:e.code||'TOOL_ERROR'},true)));}}
 return json(rpcErr(b.id,-32601,'Method not found'));
 }
 if(path==='/api/me'&&req.method==='GET')return json({profile:s.profile,cart:cartView(s),orders:s.orders.map(o=>status(o)),email:r.email});
 if(path==='/api/profile'&&req.method==='PATCH'){const patch=await req.json();const next={...s.profile,...patch};if(patch.city&&patch.city!==s.profile.city){delete next.lat;delete next.lng;}s.profile=profile(next);s.confirmation=null;s.chat={};s.cart=s.cart.filter(i=>safe(D.get(i.dish_id),s.profile)&&R.get(D.get(i.dish_id).restaurant_id).city===s.profile.city);await save();return json({profile:s.profile,cart:cartView(s)});}
 if(path==='/api/chat'&&req.method==='POST'){const b=await req.json();if(typeof b.message!=='string'||!b.message.trim()||b.message.length>1500)fail('Enter a message of up to 1,500 characters.');const result=await agent(s,b.message,env);await save();
 if(req.headers.get('accept')?.includes('text/event-stream')){const stream=new ReadableStream({start(controller){const enc=new TextEncoder();const send=(event,data)=>controller.enqueue(enc.encode('event: '+event+'\ndata: '+JSON.stringify(data)+'\n\n'));for(const x of result.trace)send('tool',x);for(const part of result.reply.match(/.{1,35}(?:\s|$)|\S+/g)||[])send('delta',part);send('done',result);controller.close();}});return new Response(stream,{headers:{...JSON_HEADERS,'Content-Type':'text/event-stream','Cache-Control':'no-cache'}});}return json(result);}
 if(path==='/api/orders'&&req.method==='GET')return json({orders:s.orders.map(o=>status(o))});
 if(path==='/api/restaurants'&&req.method==='GET')return json(tool(s,'search_restaurants',Object.fromEntries(url.searchParams)));
 if(path.startsWith('/api/menu/')&&req.method==='GET')return json(tool(s,'get_menu',{restaurant_id:path.split('/').pop()}));
 if(path.startsWith('/api/tools/')&&req.method==='POST'){const name=path.split('/').pop(),result=tool(s,name,validatedToolArgs(name,await req.json()));if(['add_to_cart','preview_order','place_order','cancel_order'].includes(name))await save();return json(result);}
 return json({error:'Not found'},404);
 }catch(e){return json({error:e.message,code:e.code||'ERROR'},e.code==='CONFLICT'?409:400);}
}
export default {fetch:handle};
export {handle,tool,agent,fresh,safe,eta,status,TOOL_DEFS};
