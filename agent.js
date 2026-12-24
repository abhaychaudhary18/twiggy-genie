function parseIntent(text){
 const t=norm(text),price=text.match(/(?:under|below|within|less than|budget(?: of)?|up to|upto)\s*(?:₹|rs\.?\s*)?(\d+)/i), time=text.match(/(?:in|within|under|less than)\s*(\d+)\s*(?:minutes?|mins?)/i);
 const count=text.match(/(?:order|get me|add|make it|make that)\s+(\d+)\b/i)||text.match(/\b(\d+)\s+(?:paneer|chicken|veg|biryani|dosa|roll|items?)\b/i);
 const q=count?Math.min(50,Number(count[1])):/\b(?:for two|make it two|make that two|two portions|double)\b/.test(t)?2:1;
 const foodWords=['chicken biryani','paneer biryani','prawn curry','egg fried rice','paneer tikka','veg biryani','masala dosa','fried rice','butter chicken','dal makhani','idli','dosa','biryani','paneer','pizza','noodles','chicken','salad','thali','roll','momos','vada','sambar','rice','gulab jamun','ice cream','rasmalai'];
 const query=foodWords.find(w=>t.includes(w))||'';
 const cuisine=Object.keys({Chinese:1,'South Indian':1,'North Indian':1,'Street Food':1,Seafood:1,Healthy:1,Desserts:1}).find(c=>t.includes(norm(c)))||(/dessert|sweet/.test(t)?'Desserts':/light|healthy/.test(t)?'Healthy':'');
 const ex=ALLERGENS.filter(a=>{let word=a.replace('_','[ _-]');return new RegExp('(?:no|without|avoid|allergic to|allergy to|free from)\\s+(?:any\\s+)?'+word+'s?\\b|'+word+'[ -]+free','i').test(text)});if(/no peanuts|peanuts? allergy/i.test(text))ex.push('peanut');if(/no milk|without milk|lactose.free/i.test(text))ex.push('dairy');
 const restaurant=text.match(/\b(?:from|at)\s+([\w ]+?)(?:,|\bwhatever\b|\bunder\b|$)/i)?.[1]?.trim();
 return {t,query,cuisine,q,max:price?Number(price[1]):null,maxEta:time?Number(time[1]):null,exclude:[...new Set(ex)],minSpice:/\bspicy\b/.test(t)&&!/less spicy|not spicy|mild/.test(t)?4:0,maxSpice:/less spicy|not spicy|mild/.test(t)?2:5,restaurant,jain:/\bjain\b/.test(t),veg:/\bvegetarian\b|\bveg\b/.test(t)&&!/non.?veg/.test(t)};
}
async function agent(s,text,env={}){
 const trace=[];let reply='',type='message';const call=(name,args={})=>{try{const out=tool(s,name,args);trace.push({name,args,ok:true});return out;}catch(e){trace.push({name,args,ok:false,error:e.message});throw e}};
 const out=()=>({reply,type,trace,cart:cartView(s),confirmation:s.confirmation?{confirmation_id:s.confirmation.id,requires_high_value_confirmation:s.confirmation.total>2000,requires_budget_confirmation:s.confirmation.total>s.profile.budget}:null,orders:s.orders.map(o=>status(o))});
 const i=parseIntent(text), t=i.t;
 try{
 if(/^(yes|y|confirm|place (it|order)|order it|go ahead|haan|ha|sure|ok|okay|proceed|confirmed)( please)?$/.test(t)){
  if(!s.confirmation){reply='There is no pending preview. Tell me what you would like to order first.';type='clarify';return out();}
  const high=s.confirmation.total>2000||s.confirmation.total>s.profile.budget;
  if(high&&s.chat.highAck!==s.confirmation.id){s.chat.highAck=s.confirmation.id;reply='This order costs ₹'+s.confirmation.total+', above '+(s.confirmation.total>2000?'₹2,000':'your default budget')+'. Please confirm again with “yes” if you want to continue.';type='confirm_high';return out();}
  const o=call('place_order',{confirmation_id:s.confirmation.id,confirm_high_value:high,confirm_over_budget:high});reply='Order '+o.id+' is placed! Your food is on its way through our order simulator. Estimated delivery: '+o.eta_minutes+' minutes.';type='placed';return out();
 }
 if(/^(no|no thanks|not now|stop|don t order)$/.test(t)){s.confirmation=null;reply='No problem. I haven’t placed an order. Your cart is still available.';return out();}
 if(/track|where.*order|order status/.test(t)){const o=call('track_order');reply='Order '+o.id+' is '+o.status.replaceAll('_',' ').toLowerCase()+'.';type='tracking';return out();}
 if(/cancel.*order/.test(t)){const o=call('cancel_order');reply='Order '+o.id+' was cancelled.';return out();}
 if(/clear.*cart|empty.*cart/.test(t)){for(const x of [...s.cart])call('add_to_cart',{dish_id:x.dish_id,quantity:0});reply='Your cart is empty.';return out();}
 if(/view cart|show.*cart|what.*cart/.test(t)){call('view_cart');reply=s.cart.length?'Here’s your current cart.':'Your cart is empty.';return out();}
 if(/make (it|that)|double|change.*quantity|remove/.test(t)){
  if(!s.cart.length){reply='Which dish would you like me to add or adjust?';type='clarify';return out();}
  const first=s.cart[0];call('add_to_cart',{dish_id:first.dish_id,quantity:/remove/.test(t)?0:i.q,set_quantity:true,max_total:s.chat.max??undefined});
 }else{
  if(/^(something nice|anything|food|order food|i m hungry|hungry|hello|hi|hey|help)$/.test(t)){reply='What are you in the mood for — spicy, comforting, or something light?';type='clarify';return out();}
  if(/egg fried rice/.test(t)&&s.profile.allergens.includes('egg')||/prawn|shrimp|crab/.test(t)&&s.profile.allergens.includes('shellfish')||/chicken|mutton|fish|prawn/.test(t)&&['veg','jain'].includes(s.profile.diet)){reply='I can’t add that dish because it conflicts with your saved dietary or allergy preferences. Would you like a safe alternative instead?';type='alternative';return out();}
  const q=i.q, cap=i.max??(q>=8?100000:s.profile.budget), explicitSwap=/swap|instead|less spicy/.test(t)&&s.cart.length>0;
  let a={query:i.query||undefined,cuisine:i.cuisine||undefined,max_price:Math.floor(cap/q),max_eta_minutes:i.maxEta??undefined,min_spice:i.minSpice,max_spice:i.maxSpice,exclude_allergens:i.exclude,vegetarian:i.veg||undefined,jain_friendly:i.jain||undefined};
  if(explicitSwap){a.query=undefined;a.cuisine=R.get(D.get(s.cart[0].dish_id).restaurant_id).cuisine;a.max_spice=i.maxSpice;}
  if(i.restaurant){const restaurant=RESTAURANTS.find(r=>r.city===s.profile.city&&norm(r.name)===norm(i.restaurant));if(!restaurant){reply='I couldn’t find that restaurant in '+s.profile.city+'. Would you like another open restaurant with safe dishes?';type='alternative';return out();}a.restaurant_id=restaurant.id;}
  if(!i.query&&!i.cuisine&&!i.restaurant&&!i.max&&!i.minSpice&&!i.jain&&!i.veg&&!i.exclude.length&&!/dinner|lunch|breakfast|snack|recommend|meal|usual|spicy|food/.test(t)&&!explicitSwap){reply='Could you tell me a dish or cuisine you’d like?';type='clarify';return out();}
  const search=call('search_restaurants',{...a,limit:30});
  let options=search.restaurants.flatMap(r=>r.matching_dishes).filter(d=>!explicitSwap||d.id!==s.cart[0]?.dish_id);
  options.sort((x,y)=>y.rating-x.rating||x.eta_minutes-y.eta_minutes||x.price-y.price);
  if(!options.length){reply='I couldn’t find an open restaurant with a matching dish that meets your restrictions and budget. Would you like a different cuisine or a higher budget?';type='alternative';return out();}
  let d=options[0];const menu=call('get_menu',{restaurant_id:d.restaurant_id,exclude_allergens:i.exclude});
  if(!menu.dishes.some(x=>x.id===d.id))fail('Dish is not safe.');
  call('add_to_cart',{dish_id:d.id,quantity:q,replace_cart:!!s.cart.length,max_total:i.max??undefined,exclude_allergens:i.exclude});s.chat.max=i.max;s.chat.highAck=null;
 }
 if(!s.cart.length){reply='I removed the item. Your cart is empty.';return out();}
 const p=call('preview_order',{max_total:s.chat.max??undefined});
 reply='I found '+p.items.map(d=>d.quantity+' × '+d.name).join(', ')+' from '+p.items[0].restaurant+'. Total ₹'+p.total+'. Estimated delivery '+p.eta_minutes+' min. '+(p.requires_high_value_confirmation?'This is above ₹2,000 — I’ll need an extra confirmation. ':'')+(p.requires_budget_confirmation?'This exceeds your default budget. ':'')+'Shall I place this order?';type='preview';
 }catch(e){reply=e.message;type='alternative';}
 return out();
}
