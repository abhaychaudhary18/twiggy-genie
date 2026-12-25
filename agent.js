const WORD_NUMBERS={zero:0,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19,twenty:20,thirty:30,forty:40,fifty:50,sixty:60,seventy:70,eighty:80,ninety:90};
// All canonical dish names come from the supplied structured catalogue, never descriptions.
const CATALOG_NAMES=[...new Set(DISHES.map(d=>norm(d.name.replace(/\s*\([^)]*\)\s*$/,'' )).trim()))].sort((a,b)=>b.length-a.length);
const GENERIC_FOOD=['chicken biryani','paneer biryani','prawn curry','egg fried rice','paneer tikka','veg biryani','masala dosa','fried rice','butter chicken','dal makhani','garlic bread','french fries','sandwich','burger','pizza','momos','pasta','samosa','idli','dosa','biryani','paneer','noodles','chicken','salad','thali','roll','vada','sambar','rice','gulab jamun','ice cream','rasmalai'];
const FOOD_TERMS=[...new Set([...CATALOG_NAMES,...GENERIC_FOOD])].sort((a,b)=>b.length-a.length);
const isApproval=t=>/^(?:please )?(?:yes(?: please)?(?: (?:please )?(?:place|confirm|order) (?:it|(?:my |the |this )?order))?|y|confirm(?: (?:it|(?:my |the |this )?order))?|place(?:d)? (?:it|(?:my |the |this )?order)|order it|go ahead|haan|ha|sure|ok|okay|proceed|confirmed)(?: please)?$/.test(t);
const NUM_TOKEN=Object.keys(WORD_NUMBERS).concat(['hundred','thousand']).join('|');
const NUM_PHRASE='(?:'+NUM_TOKEN+')(?:[ -]+(?:and[ -]+)?(?:'+NUM_TOKEN+'))*';
function spokenNumber(phrase){let total=0,current=0;for(const word of phrase.toLowerCase().split(/[ -]+/)){if(word==='and')continue;if(word==='hundred')current=(current||1)*100;else if(word==='thousand'){total+=(current||1)*1000;current=0}else current+=WORD_NUMBERS[word]??0;}return total+current;}
function normalizeSpokenOrder(text){
 const cues='under|below|within|less than|budget(?: of)?|up to|upto|in|order|get me|add|make it|make that|i want|i would like|give me|bring me|i d like|i need|can i have';
 return String(text).replace(new RegExp('\\b('+cues+')\\s+((?:rupees?|rs\\.?|₹)\\s*)?('+NUM_PHRASE+')\\b','gi'),(_,cue,currency,number)=>cue+' '+(currency||'')+spokenNumber(number))
 .replace(new RegExp('\\b('+NUM_PHRASE+')\\s+(rupees?|minutes?|mins?)\\b','gi'),(_,number,unit)=>spokenNumber(number)+' '+unit);
}
function parseIntent(text){
 text=normalizeSpokenOrder(text);
 const t=norm(text).trim(),price=text.match(/(?:under|below|within|less than|budget(?: of)?|up to|upto)\s*(?:₹|rs\.?\s*|rupees?\s*)?(\d+)\b(?!\s*(?:minutes?|mins?)\b)/i), time=text.match(/(?:in|within|under|less than)\s*(\d+)\s*(?:minutes?|mins?)/i);
 const count=text.match(/(?:order|get me|add|make it|make that|i want|i would like|give me|bring me|i need|can i have|i'd like)\s+(\d+)\b/i)||text.match(/\b(\d+)\s+(?:paneer|chicken|veg|biryani|dosa|roll|items?)\b/i);
 let q=count?Math.min(50,Number(count[1])):/\b(?:for two|make it two|make that two|two portions|double)\b/.test(t)?2:1;
 let query=FOOD_TERMS.find(w=>new RegExp('(?:^| )'+w+'(?:s|es)?(?: |$)').test(t))||'';
 if(query&&!count){const quantityBefore=t.match(new RegExp('(?:^| )('+NUM_PHRASE+'|[0-9]+) '+query+'(?:s|es)?(?: |$)'));if(quantityBefore)q=Math.min(50,/^[0-9]+$/.test(quantityBefore[1])?Number(quantityBefore[1]):spokenNumber(quantityBefore[1]));}
 if(query==='veg biryani')query='veg dum biryani';
 const cuisine=Object.keys({Chinese:1,'South Indian':1,'North Indian':1,'Street Food':1,Seafood:1,Healthy:1,Desserts:1}).find(c=>t.includes(norm(c)))||(/dessert|sweet/.test(t)?'Desserts':/light|healthy/.test(t)?'Healthy':'');
 const ex=ALLERGENS.filter(a=>{let word=a.replace('_','[ _-]');return new RegExp('(?:no|without|avoid|allergic to|allergy to|free from)\\s+(?:any\\s+)?'+word+'s?\\b|'+word+'[ -]+free','i').test(text)});if(/no peanuts|peanuts? allergy/i.test(text))ex.push('peanut');if(/no milk|without milk|lactose.free/i.test(text))ex.push('dairy');
 const clauses=[...text.matchAll(/(?:\b(?:without|avoid|allergic to|allergy to|no|free from)\b)\s+([^.!?;]+?)(?=\b(?:under|within|in \d+|budget|delivery|vegetarian|i am|i m|please|from)\b|[.!?;]|$)/gi)].map(m=>m[1]);
 const allergyWords={peanut:/\b(?:peanuts?|groundnuts?)\b/i,tree_nut:/\b(?:tree[ -]?nuts?|almonds?|cashews?|walnuts?|pistachios?|nuts)\b/i,dairy:/\b(?:dairy|milk|lactose)\b/i,gluten:/\b(?:gluten|wheat)\b/i,soy:/\b(?:soy|soya)\b/i,shellfish:/\b(?:shellfish|prawns?|shrimp|crabs?)\b/i,egg:/\b(?:eggs?)\b/i};
 for(const [name,re] of Object.entries(allergyWords))if(clauses.some(x=>re.test(x)))ex.push(name);
 const restaurant=text.match(/\b(?:from|at)\s+([\w ]+?)(?:,|\bwhatever\b|\bunder\b|$)/i)?.[1]?.trim();
 return {t,query,cuisine,q,quantityExplicit:!!count||q!==1,max:price?Number(price[1]):null,maxEta:time?Number(time[1]):null,exclude:[...new Set(ex)],minSpice:/\bspicy\b/.test(t)&&!/less spicy|not spicy|mild/.test(t)?4:0,maxSpice:/less spicy|not spicy|mild/.test(t)?2:5,restaurant,jain:/\bjain\b/.test(t),veg:/\bvegetarian\b|\bveg\b/.test(t)&&!/non.?veg/.test(t)};
}
async function agent(s,text,env={}){
 const trace=[];let reply='',type='message',planner={mode:'deterministic',reason:'code-enforced-control'};const call=(name,args={})=>{try{const out=tool(s,name,args);trace.push({name,args,ok:true});return out;}catch(e){trace.push({name,args,ok:false,error:e.message});throw e}};
 const out=()=>({reply,type,trace,planner:{mode:planner.mode,model:planner.model,reason:planner.reason,tool:planner.tool,input_tokens:planner.input_tokens||0,output_tokens:planner.output_tokens||0},cart:cartView(s),confirmation:s.confirmation?{confirmation_id:s.confirmation.id,requires_high_value_confirmation:s.confirmation.total>2000,requires_budget_confirmation:s.confirmation.total>s.profile.budget}:null,orders:s.orders.map(o=>status(o))});
 let i=parseIntent(text);const t=i.t;
 s.chat=s.chat||{};
 try{
 if(isApproval(t)){
  if(!s.confirmation){reply='There is no pending preview. Tell me what you would like to order first.';type='clarify';return out();}
  const high=s.confirmation.total>2000||s.confirmation.total>s.profile.budget;
  if(high&&s.chat.highAck!==s.confirmation.id){s.chat.highAck=s.confirmation.id;reply='This order costs ₹'+s.confirmation.total+', above '+(s.confirmation.total>2000?'₹2,000':'your default budget')+'. Please confirm again with “yes” if you want to continue.';type='confirm_high';return out();}
  const o=call('place_order',{confirmation_id:s.confirmation.id,confirm_high_value:high,confirm_over_budget:high});reply='Demo order '+o.id+' is placed! No real payment was collected. Follow the order simulator; estimated delivery: '+o.eta_minutes+' minutes.';type='placed';return out();
 }
 if(/^(no|no thanks|not now|stop|don t order)$/.test(t)){s.confirmation=null;reply='No problem. I haven’t placed an order. Your cart is still available.';return out();}
 if(/track|where.*order|order status/.test(t)){const o=call('track_order');reply='Order '+o.id+' is '+o.status.replaceAll('_',' ').toLowerCase()+'.';type='tracking';return out();}
 if(/cancel.*order/.test(t)){const o=call('cancel_order');reply='Order '+o.id+' was cancelled.';return out();}
 if(/clear.*cart|empty.*cart/.test(t)){for(const x of [...s.cart])call('add_to_cart',{dish_id:x.dish_id,quantity:0});reply='Your cart is empty.';return out();}
 if(/^(?:please )?(?:review|preview|checkout|check out)(?: (?:my |the )?(?:cart|order))?$/.test(t)){
  const p=call('preview_order');reply='Your cart: '+p.items.map(d=>d.quantity+' × '+d.name).join(', ')+'. Total ₹'+p.total+'. Delivery in '+p.eta_minutes+' minutes. Shall I place this demo order?';type='preview';return out();
 }
 if(/view cart|show.*cart|what.*cart/.test(t)){call('view_cart');reply=s.cart.length?'Here’s your current cart.':'Your cart is empty.';return out();}
 // A new request supersedes the prior confirmation, even if unavailable.
 s.confirmation=null;s.chat.highAck=null;
 if(/make (it|that)|double|change.*quantity|remove/.test(t)){
  if(!s.cart.length){reply='Which dish would you like me to add or adjust?';type='clarify';return out();}
  const first=s.cart[0];call('add_to_cart',{dish_id:first.dish_id,quantity:/remove/.test(t)?0:i.q,set_quantity:true,max_total:s.chat.max??undefined,exclude_allergens:s.chat.exclude||[]});
 }else{
  planner=await geminiPlan(s,text,env);
  s.chat.recent=[...(Array.isArray(s.chat.recent)?s.chat.recent:[]),String(text).slice(0,220)].slice(-4);
  if(planner.mode==='gemini'&&planner.clarify){reply=planner.question&&planner.question.endsWith('?')?planner.question:'What dish or cuisine would you like, and do you have a budget?';type='clarify';return out();}
  i=mergeModelIntent(i,planner);
  if(/^(something nice|anything|food|order food|i m hungry|hungry|hello|hi|hey|help)$/.test(t)){reply='What are you in the mood for — spicy, comforting, or something light?';type='clarify';return out();}
  if(/egg fried rice/.test(t)&&s.profile.allergens.includes('egg')||/prawn|shrimp|crab/.test(t)&&s.profile.allergens.includes('shellfish')||/chicken|mutton|fish|prawn/.test(t)&&['veg','jain'].includes(s.profile.diet)){reply='I can’t add that dish because it conflicts with your saved dietary or allergy preferences. Would you like a safe alternative instead?';type='alternative';return out();}
  if(i.q<1){reply='Please tell me a quantity of at least one.';type='clarify';return out();}
 const q=i.q, cap=i.max??(q>=8?100000:s.profile.budget), explicitSwap=/swap|instead|less spicy/.test(t)&&s.cart.length>0;
  let a={query:i.query||undefined,cuisine:i.cuisine||undefined,max_price:Math.floor(cap/q),max_eta_minutes:i.maxEta??undefined,min_spice:i.minSpice,max_spice:i.maxSpice,exclude_allergens:i.exclude,vegetarian:i.veg||undefined,jain_friendly:i.jain||undefined};
  if(explicitSwap){const replacement=t.match(/(?:swap|replace).+? (?:for|with) (.+)$/)?.[1];const explicitTarget=replacement&&FOOD_TERMS.find(w=>replacement.includes(w));if(explicitTarget||i.targetedSwap){a.query=explicitTarget||i.query||undefined;a.cuisine=undefined;}else{a.query=undefined;a.cuisine=R.get(D.get(s.cart[0].dish_id).restaurant_id).cuisine;}a.max_spice=i.maxSpice;}
  if(i.restaurant){const restaurant=RESTAURANTS.find(r=>r.city===s.profile.city&&norm(r.name)===norm(i.restaurant));if(!restaurant){reply='I couldn’t find that restaurant in '+s.profile.city+'. Would you like another open restaurant with safe dishes?';type='alternative';return out();}a.restaurant_id=restaurant.id;}
  if(!i.query&&!i.cuisine&&!i.restaurant&&!explicitSwap){
   const requested=t.match(/^(?:please )?(?:order|get me|i want|i would like|give me|i need|can i have|add) (?:a |an |some |[0-9]+ )?(.+?)(?: under | below | within | in [0-9]+ | for | without | no |$)/)?.[1];
   if(requested&&!/something|anything|meal|food|lunch|dinner|breakfast|snack|dessert|vegetarian|jain|spicy|healthy|light|usual|recommend/.test(requested)&&!i.query){
    reply='I couldn’t find '+requested+' in the current demo catalogue. I have not changed the cart or placed an order. Would you like me to suggest a matching dish from the available menu?';type='alternative';return out();
   }
  }
  if(!i.query&&!i.cuisine&&!i.restaurant&&!i.max&&!i.minSpice&&!i.jain&&!i.veg&&!i.exclude.length&&!/dinner|lunch|breakfast|snack|recommend|meal|usual|spicy|food/.test(t)&&!explicitSwap){
   reply='I didn’t recognize a dish in the Twiggy catalogue. Try Pav Bhaji, Aloo Paratha, Veg Manchurian or ask me to recommend something. What sounds good?';type='clarify';return out();
  }
  const search=call('search_restaurants',{...a,limit:30});
  let options=search.restaurants.flatMap(r=>r.matching_dishes).filter(d=>!explicitSwap||d.id!==s.cart[0]?.dish_id);
  options.sort((x,y)=>y.rating-x.rating||x.eta_minutes-y.eta_minutes||x.price-y.price);
  if(!options.length){
   const absent=i.query&&!DISHES.some(d=>norm(d.name).includes(i.query));
   if(absent){const alt=call('search_restaurants',{...a,query:undefined,restaurant_id:undefined,cuisine:undefined,limit:12});const names=[...new Set(alt.restaurants.flatMap(r=>r.matching_dishes).sort((x,y)=>y.rating-x.rating).map(d=>d.name.replace(/\s*\([^)]*\)$/,'')))].slice(0,3);
    reply='Sorry, '+i.query+' is not in the current Twiggy demo menu. I haven’t changed your cart or placed an order. '+(names.length?'I can find '+names.join(', ')+' within your preferences. Would you like one of those instead?':'Would you like me to suggest a different dish?');
   }else{reply='I couldn’t find '+(i.query?i.query:'a matching dish')+' from an open restaurant that meets your saved restrictions and budget. I haven’t placed an order. Would you like a different dish or a higher budget?';}
   type='alternative';return out();
  }
  let d=options[0];const menu=call('get_menu',{restaurant_id:d.restaurant_id,exclude_allergens:i.exclude});
  if(!menu.dishes.some(x=>x.id===d.id))fail('Dish is not safe.');
  call('add_to_cart',{dish_id:d.id,quantity:q,replace_cart:!!s.cart.length,max_total:i.max??undefined,exclude_allergens:i.exclude});s.chat.max=i.max;s.chat.exclude=i.exclude;s.chat.highAck=null;
 }
 if(!s.cart.length){reply='I removed the item. Your cart is empty.';return out();}
 const p=call('preview_order',{max_total:s.chat.max??undefined});
 reply='I found '+p.items.map(d=>d.quantity+' × '+d.name).join(', ')+' from '+p.items[0].restaurant+'. Total ₹'+p.total+'. Estimated delivery '+p.eta_minutes+' min. '+(p.requires_high_value_confirmation?'This is above ₹2,000 — I’ll need an extra confirmation. ':'')+(p.requires_budget_confirmation?'This exceeds your default budget. ':'')+'Shall I place this order?';type='preview';
 }catch(e){reply=e.message;type='alternative';}
 return out();
}
