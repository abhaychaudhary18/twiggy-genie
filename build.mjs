import fs from 'node:fs'; import path from 'node:path';
const read=p=>fs.readFileSync(p,'utf8');
fs.mkdirSync('dist/server',{recursive:true});fs.mkdirSync('dist/.openai',{recursive:true});
const restaurants=JSON.parse(read('restaurants.json')),dishes=JSON.parse(read('dishes.json'));
const out='const HERO='+JSON.stringify(fs.existsSync('hero.jpg')?fs.readFileSync('hero.jpg').toString('base64'):'')+';\nconst RESTAURANTS='+JSON.stringify(restaurants)+';\nconst DISHES='+JSON.stringify(dishes)+';\nconst HTML='+JSON.stringify(read('index.html').replace('</body>',read('pages.html')+'</body>'))+';\n'+['core.js','agent.js','http.js'].map(read).join('\n');
fs.writeFileSync('dist/server/index.js',out);fs.writeFileSync('dist/.openai/hosting.json',JSON.stringify({d1:'DB',r2:null}));
console.log('Built worker · '+restaurants.length+' restaurants · '+dishes.length+' dishes');
