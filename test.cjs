
// Run with node test.cjs. No filesystem writes or device storage access.
const assert=require('node:assert/strict'),create=require('./business.js'),fs=require('node:fs'),path=require('node:path')
const map=new Map([['unrelated', {staff:[{name:'old'}]}]])
let full=false
const store={get:key=>map.has(key)?structuredClone(map.get(key)):null,set:(key,v)=>{if(full)throw Error('设备存储不足');map.set(key,structuredClone(v))}}
let app=create(store)
let count=0
function inspect(n){
 if(n.i)assert.ok(fs.existsSync(path.join(__dirname,'images',n.i+'.png')),n.i)
 if(n.k)n.k.forEach(inspect)
}
function act(a){
 const v=app.act(a);assert.equal(v.error,'',a+' '+v.error);assert(v.heading&&v.body.length,a)
 v.body.concat(v.nav).forEach(inspect)
 assert.doesNotMatch(JSON.stringify(v),/NaN|undefined/)
 count++;return v
}
const fill=values=>{for(const [k,v] of Object.entries(values))app.input(k,v)}
const save=values=>{fill(values);return act('save')}
const confirm=a=>{act('ask/'+a);return act(a)}
const current=()=>app.getDB()
const val=k=>app.render().body.filter(n=>n.c==='card').flatMap(g=>g.k.map(n=>n.k[1])).find(x=>x.field===k).val
const kinds=Object.keys(current()).filter(k=>Array.isArray(current()[k])&&k!=='log')
const zero=()=>{for(let a of Object.values(current()))if(Array.isArray(a))assert.equal(a.length,0)}
zero()
assert.equal(current().company,'')
assert.equal(current().pay.rate,0)
assert.equal(current().pay.bonus,0)
assert.equal(act('home').heading,'掌柜star')
for(let a of ['people','business','finance','mine','summary','salary','log','issues','prefs','periods','menu','day/2000-01-01','edit/company','edit/pay','edit/dates']){act('home');act(a)}
for(let k of kinds){act('home');act('list/'+k);act('edit/'+k);act('back');act('back')}
zero()
assert.equal(map.size,1)
act('edit/flow')
fill({name:'A',amount:'35'})
assert.match(app.act('save').error,/资金账户/)
act('related/account');save({name:'B',open:100})
assert.equal(val('amount'),'35')
assert.equal(val('account'),current().account[0].id)
save({})
assert.equal(current().flow.length,1)
assert.match(JSON.stringify(act('finance')),/65.00/)
act('home');act('edit/sale');fill({qty:2})
act('related/item');fill({name:'C',unit:'件',price:30,cost:20,start:8})
act('related/warehouse');save({name:'D'})
assert.equal(val('name'),'C')
act('related/category');act('back');assert.equal(val('price'),'30')
save({})
assert.equal(val('price'),'30');assert.equal(val('qty'),'2')
act('related/staff');fill({name:'E',salary:600,commission:'是'})
act('related/dept');save({name:'F'})
act('related/job');save({name:'G'})
save({});assert.equal(val('staff'),current().staff[0].id)
save({})
const sale=current().sale[0]
assert.equal(sale.qty,2)
confirm('next/sale/'+sale.id);confirm('next/sale/'+sale.id)
act('edit/flow//sale/'+sale.id)
assert.equal(val('amount'),'60')
fill({amount:61});assert.match(app.act('save').error,/超过/)
save({amount:35})
assert.match(JSON.stringify(act('home')),/60.00/)
assert.match(JSON.stringify(act('finance')),/100.00/)
assert.match(JSON.stringify(act('list/item')),/6 件/)
act('mine');act('edit/company');save({company:'H'})
act('edit/pay');save({rate:5,bonus:10,base:'销售额'})
assert.match(JSON.stringify(act('salary')),/613/)
act('home');act('edit/stock');fill({name:'I',delta:-10});assert.match(app.act('save').error,/库存不足/);act('back')
act('edit/buy');save({qty:5})
const id=current().buy[0].id
confirm('next/buy/'+id);confirm('next/buy/'+id)
assert.match(JSON.stringify(act('list/item')),/11 件/)
act('people');act('edit/task');save({name:'J'});let tid=current().task[0].id
confirm('del/task/'+tid);assert(!current().task.length)
act('mine');confirm('undo');assert.equal(current().task.length,1)
act('mine');act('list/field');act('edit/field')
save({kind:'item',name:'K',type:'数字',def:0,rollup:'合计',required:'是'})
const key=current().field[0].id
act('edit/item/'+current().item[0].id);assert.equal(val(key),'0');save({[key]:10})
app=create(store);assert.equal(current().item[0][key],10)
assert.equal(current().company,'H');assert.equal(map.get('unrelated').staff[0].name,'old')
act('mine');act('edit/company');full=true;fill({company:'Z'});assert.match(app.act('save').error,/存储/);assert.equal(current().company,'H')
full=false
for(let k of kinds)for(let r of current()[k]){
 act('home');act('list/'+k);act('show/'+k+'/'+r.id)
}
assert.throws(()=>create({get:()=>({})}),/账本格式/)
console.log('OK',count,'checks including blank ledger, linked forms, stock, payments, persistence and failed writes')

