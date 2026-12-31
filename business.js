
// 群星 · Astra
const KEY='zhanggui-star-ledger-v1'
const sum=(xs,fn)=>round(xs.reduce((a,x)=>a+Number(fn(x)||0),0))
const round=x=>Math.round((Number(x)+Number.EPSILON)*100)/100
const num=x=>round(x).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g,',')
const money=x=>'¥'+num(x).replace(/\.00$/,'')
const pad=n=>('0'+n).slice(-2)
const date=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`
const now=()=>date(new Date())
const shift=(d,n)=>{let x=new Date(d+'T12:00:00');x.setDate(x.getDate()+n);return date(x)}
const md=d=>+d.slice(5,7)+'月'+(+d.slice(8))+'日'
const copy=x=>JSON.parse(JSON.stringify(x)),opts=s=>s.split(' ')
const names={dept:'部门',job:'岗位',staff:'员工',task:'任务',warehouse:'仓库',category:'商品分类',item:'商品',supplier:'供应商',buy:'采购单',sale:'销售单',truck:'车辆',trip:'运输单',stock:'库存调整',account:'资金账户',cost:'收支分类',flow:'收支记录',asset:'设备',field:'自定义字段',report:'业绩报表'}
const kinds=Object.keys(names)
const customizable=opts('item staff truck warehouse asset supplier task sale buy trip flow')
const icons=opts('Networkv BriefcaseBusinessb UsersRoundb ClipboardListv Warehouseg Boxesg Packageo Building2b ClipboardListo ReceiptTextb Truckb Truckg Boxb Landmarkb Walletg Banknoteg Settings2v Settings2b ChartColumnv')
const stages={sale:opts('待审批 待出库 待签收 已签收'),buy:opts('待审批 待入库 已入库'),trip:opts('待发车 运输中 已完成'),task:opts('待开始 进行中 已完成')}
const metrics=opts('销售额 回款额 销售毛利 已签收单数')
const types=opts('文本 数字 金额 单选 日期 开关')
const options={approveBuy:'采购审批',approveSale:'销售审批',low:'低库存提醒',fleet:'自营运输',piece:'计件工资'}
const onoff=['否','是']
const ico=k=>icons[kinds.indexOf(k)]

function emptyLedger(){
 const ledger={seq:0,company:'',prefs:{approveBuy:true,approveSale:false,low:true,fleet:true,piece:false},pay:{base:metrics[1],rate:0,bonus:0},log:[]}
 for(const k of kinds)ledger[k]=[]
 return ledger
}
// Rebuild only after a change. One pass over movements covers all products.
function stockIndex(db){
 const totals=Object.create(null)
 for(const x of db.item)totals[x.id]=x.start
 for(const x of db.buy)if(x.state===2)totals[x.item]+=x.qty
 for(const x of db.sale)if(x.state>=2)totals[x.item]-=x.qty
 for(const x of db.stock)totals[x.item]+=x.delta
 return totals
}
function create(storage){

 const saved=storage.get(KEY)
 if(saved!=null&&(!Number.isInteger(saved.seq)||!saved.prefs||!saved.pay||![...kinds,'log'].every(k=>Array.isArray(saved[k]))))throw Error('账本格式异常，已暂停写入')
 let db=saved==null?emptyLedger():saved,undo=null,stock=null
 const parents=[]
 const find=(k,id)=>db[k].find(x=>x.id===id)
 const name=(k,id)=>(find(k,id)||{}).name||'未设置'
 const inventory=r=>round((stock||(stock=stockIndex(db)))[r.id])
 const value=x=>round(x.price*x.qty)
 const paid=r=>sum(db.flow.filter(f=>f.ref===r.id),f=>f.amount)
 const owing=r=>round(value(r)-paid(r))
 const balance=r=>round(r.open+sum(db.flow.filter(f=>f.account===r.id),f=>f.amount*(f.dir==='收入'?1:-1)))
 const completed=(k,x)=>x.state===stages[k].length-1
 let period='今日',from=now(),to=now()
 const inRange=d=>d&&d>=from&&d<=to
 function sales(person,start=from,end=to){
  const rows=db.sale.filter(x=>x.done&&x.done>=start&&x.done<=end&&(!person||x.staff===person))
  const flows=db.flow.filter(f=>f.kind==='sale'&&f.date>=start&&f.date<=end&&(!person||find('sale',f.ref).staff===person))
  return [sum(rows,value),sum(flows,f=>f.amount),sum(rows,r=>value(r)-r.cost*r.qty),rows.length]
 }
 const metric=(i,x)=>i<3?money(x):String(x)
 const payroll=r=>{
  const v=sales(r.id)[metrics.indexOf(db.pay.base)],part=r.commission==='是'?round(v*db.pay.rate/100+Number(db.pay.bonus)):0
  const job=db.prefs.piece?round((r.units||0)*(r.piece||0)):0
  return [v,part,job,round(r.salary+part+job)]
 }
 const busy=(k,id,skip)=>db.trip.some(t=>t.id!==skip&&t[k]===id&&t.state!==2)
 function issues(){
  const rows=[]
  const add=(k,x,title,desc,act,icon)=>rows.push([title,desc,act,'show/'+k+'/'+x.id,icon||ico(k)])
  db.buy.filter(x=>x.state===0).forEach(x=>add('buy',x,'采购单待审批',`${name('item',x.item)} · ${money(value(x))}`,'审批','ClipboardListo'))
  db.sale.filter(x=>x.state===0).forEach(x=>add('sale',x,'销售单待审批',`${name('item',x.item)} · ${money(value(x))}`,'审批'))
  db.task.filter(x=>x.state<2&&x.due<=now()).forEach(x=>add('task',x,x.name,`${name('staff',x.staff)} · ${x.due<now()?'已逾期 '+md(x.due):'今天到期'}`,'查看','ListTodob'))
  if(db.prefs.low)db.item.filter(r=>inventory(r)<r.min).forEach(r=>add('item',r,r.name+'库存偏低',`现存 ${inventory(r)} ${r.unit} · 提醒线 ${r.min} ${r.unit}`,'查看','Packageo'))
  for(let k of ['buy','sale'])db[k].filter(x=>x.state===1).forEach(x=>add(k,x,names[k]+stages[k][1],name('item',x.item)+' · '+x.qty+find('item',x.item).unit,'处理',k==='buy'?'Warehouseg':'Packageb'))
  if(db.prefs.fleet)db.trip.filter(t=>!t.state).forEach(t=>add('trip',t,t.name+'待发车',name('staff',t.staff)+' · '+t.qty+'箱','查看'))
  return rows
 }
 let stack=['home'],draft={},keyword='',limit=20,hidden=false,flash='',error='',fields=[]
 const route=()=>stack[stack.length-1]
 const order=k=>k==='sale'||k==='buy'
 const label=(k,r)=>r.name||(order(k)||k==='stock'?name('item',r.item):r.id)
 const custom=k=>db.field.filter(f=>f.kind===k)
 const choice=k=>db[k].map(r=>[r.id,label(k,r)+(k==='truck'?' · '+r.plate:k==='item'&&r.spec?' · '+r.spec:'')])
 const list=a=>a.map(v=>Array.isArray(v)?v:[v,v])
 const f=(key,title,type='text',init='',opt=false,hint='')=>({key,title,type,init,opt,hint})
 const optional=(key,title,init='')=>f(key,title,'text',init,true)
 const ref=(k,title,opt=false)=>({...f(k,title||names[k],choice(k),'',opt),relation:true})
 const d=(k,l)=>f(k,l,'date',now())
 const amt=(k,l,n=0)=>f(k,l,'number',n)
 function schema(k,id,a,b){
  const title=f('name',names[k]+'名称'),note=optional('note','备注'),person=ref('staff','负责人'),dt=d('date','业务日期')
  const item=find('item',id&&order(k)?find(k,id).item:draft.item)||(db.item.length===1?db.item[0]:null)||{}
  const fieldType=(k==='field'&&id?find(k,id).type:draft.type)||types[0]
  const choices=(k==='field'&&id&&!route().startsWith('edit/'))?find(k,id).choices:draft.choices
  const pick=choices?choices.split(/[,，]/).map(v=>v.trim()).filter(Boolean):[]
  const format=t=>({'文本':'text','金额':'number','数字':'signed','日期':'date','开关':onoff,'单选':pick}[t])
  let defs={
   company:[f('company','企业简称')],
   pay:[f('base','提成依据',metrics.slice(0,3)),amt('rate','提成比例（%）'),amt('bonus','固定补贴（元）')],
   dates:[d('from','开始日期'),d('to','结束日期')],
   staff:[f('name','姓名'),ref('dept','部门',true),ref('job','岗位',true),f('status','工作状态',opts('在岗 外勤 请假 休息 离职')),optional('phone','联系电话'),amt('salary','底薪（元）'),f('commission','参与销售提成',onoff),...(db.prefs.piece?[amt('piece','计件单价（元）'),amt('units','本期计件量')]:[]),note],
   task:[title,person,d('due','截止日期'),note],
   warehouse:[title,optional('addr','地址'),note],
   supplier:[title,optional('phone','联系电话'),note],
   item:[title,ref('category','商品分类',true),ref('warehouse','仓库',true),optional('spec','包装规格'),f('unit','计量单位'),optional('bin','货位'),amt('cost','单位成本（元）'),amt('price','销售单价（元）'),amt('start','期初数量'),amt('min','库存提醒线'),note],
   stock:[ref('item'),f('delta','变动量（减少填负数）','signed'),f('name','调整原因'),person,dt],
   truck:[title,f('plate','车辆编号'),amt('limit','额定装载（箱）'),f('status','车辆状态',opts('可用 维修 停用')),note],
   trip:[f('name','配送线路'),ref('truck'),ref('staff','司机'),amt('qty','装载量（箱）',1),dt,note],
   asset:[title,person,amt('value','购置金额'),f('status','当前状态',opts('使用中 闲置 维修 报废')),note],
   account:[title,amt('open','期初余额'),note],
   flow:[...(a?[]:[f('name','摘要'),f('dir','收支方向',opts('支出 收入')),ref('cost','收支分类',true)]),ref('account'),amt('amount','金额（元）',k==='flow'&&a?owing(find(a,b)):0),ref('staff','经手人',true),dt,note],
   field:[...(id?[]:[f('kind','应用到',customizable.map(t=>[t,names[t]]))]),f('name','字段名称'),...(id?[]:[f('type','数据类型',types)]),...(fieldType==='单选'?[f('choices','选项（用逗号分隔）')]:[]),...(['数字','金额'].includes(fieldType)?[optional('unit','单位'),f('rollup','列表统计方式',opts('不统计 合计 平均值 最大值 最小值'))]:[]),f('def','默认值',format(fieldType),'',true),f('required','是否必填',onoff)],
   report:[title,f('primary','主指标',metrics),f('secondary','对照指标',metrics,metrics[1]),f('sort','主指标排序',opts('从高到低 从低到高'))]
  }[k]||[title,note]
  if(order(k))defs=[...(k==='buy'?[ref('supplier','供应商',true)]:[]),ref('item'),amt('qty','数量（'+(item.unit||'单位')+'）',1),amt('price','单价（元）',item[k==='buy'?'cost':'price']||''),ref('staff',k==='buy'?'采购员':'销售员',true),dt,note]
  for(let x of custom(k))defs.push(f(x.id,x.name+(x.unit?'（'+x.unit+'）':''),x.type==='单选'?x.choices.split(/[,，]/).map(s=>s.trim()).filter(Boolean):format(x.type),x.def==null?'':x.def,x.required!=='是','自定义'))
  return defs
 }
 function init(){
  let [,k,id,a,b]=route().split('/')
  draft=copy(id?find(k,id):k==='pay'?db.pay:k==='company'?{company:db.company}:k==='dates'?{from,to}:{})
  if(!id&&a&&k!=='flow')draft[a]=b
  populate(k,id,a,b)
 }
 function populate(k,id,a,b){
  fields=schema(k,id,a,b)
  for(let x of fields)if(draft[x.key]==null)draft[x.key]=x.init!==''?x.init:Array.isArray(x.type)&&!x.opt&&x.type.length&&(!x.relation||x.type.length===1)?list(x.type)[0][0]:''
 }
 function input(key,v){
  flash='';error=''
  if(key==='search'){keyword=v;limit=20;return}
  if(!route().startsWith('edit/'))return
  draft[key]=v
  const [,k,id,a,b]=route().split('/')
  if(key==='item'&&order(k))draft.price=v?(find('item',v)[k==='sale'?'price':'cost']||''):''
  if(k==='field'&&key==='type'){draft.def='';draft.unit='';draft.choices='';delete draft.rollup}
  
  if(key==='item'||key==='type'||key==='choices')populate(k,id,a,b)
 }


 function check(ok,msg){if(!ok)throw Error(msg)}
 const roots=opts('home people business finance mine')
 function open(path,replace=false){
  if(roots.includes(path)){stack=[path];parents.length=0}
  else if(replace)stack[stack.length-1]=path
  else stack.push(path)
  keyword='';limit=20;error=''
  if(route().startsWith('edit/'))init()
 }
 function back(){
  if(stack.length>1)stack.pop()
  if(route().startsWith('edit/')&&parents.length){
   draft=parents.pop()
   populate(...route().split('/').slice(1))
  }
  while(stack.length>1&&route().startsWith('show/')&&!find(route().split('/')[1],route().split('/')[2]))stack.pop()
  keyword='';limit=20;error=''
 }
 function commit(msg,fn){
  const before=copy(db)
  try{
   fn()
   stock=null
   check(db.item.every(r=>inventory(r)>=0),'库存不足，请核对数量')
   db.log.unshift({time:now()+' '+new Date().toTimeString().slice(0,5),msg})
   db.log=db.log.slice(0,120)
   storage.set(KEY,db);undo=before;flash='已保存'
  }catch(e){db=before;stock=null;throw e}
 }
 function save(){
  const [,k,id,a,b]=route().split('/')
  let r=copy(draft)
  for(let x of fields){
   const v=String(r[x.key]==null?'':r[x.key]).trim()
   check(x.opt||v!=='',x.relation&&!x.type.length?'请先添加'+names[x.key]:'请填写「'+x.title+'」')
   r[x.key]=v
   if(v==='')continue
   if(['number','signed'].includes(x.type)){
    check(/^-?\d+(\.\d{1,2})?$/.test(v)&&Math.abs(+v)<1e9&&(x.type==='signed'||+v>=0),x.title+' 请输入有效数字，最多两位小数')
    r[x.key]=+v
   }
   if(Array.isArray(x.type))check(list(x.type).some(y=>y[0]===v),'请重新选择'+x.title)
   if(x.type==='date')check(/^\d{4}-\d\d-\d\d$/.test(v)&&date(new Date(v+'T12:00:00'))===v,'日期无效')
  }
  if(k==='dates'){
   check(r.from<=r.to,'开始日期应早于或等于结束日期')
   from=r.from;to=r.to;period='自定义';back();back();return
  }
  if(k==='company'||k==='pay'){
   if(k==='pay')check(r.rate<=100,'比例请填写 0 至 100')
   commit(k==='pay'?'修改提成规则':'修改企业简称',()=>{db[k]=k==='pay'?r:r.company});back();return
  }
  if(k==='field'){
   check(!custom(r.kind).some(x=>x.id!==id&&x.name===r.name)&&!schema(r.kind).some(x=>x.key!==id&&x.title===r.name),'该档案中已有同名字段')
   if(r.type==='单选'){
    const set=r.choices.split(/[,，]/).map(s=>s.trim()).filter(Boolean)
    check(new Set(set).size===set.length&&set.length>=2,'请提供至少两个不同选项')
    check(!id||db[r.kind].every(t=>!t[id]||set.includes(t[id])),'已有档案使用的选项请保留')
   }
  }
  if(k==='report')check(r.primary!==r.secondary,'请选择两项不同指标')
  if(k==='stock')check(r.delta!==0,'请填写非零变动量')
  if(k==='trip'){
   const truck=find('truck',r.truck)
   check(truck.status==='可用'&&!busy('truck',r.truck,id),'所选车辆不可用或另有安排')
   check(!busy('staff',r.staff,id),'该员工已有运输安排')
   check(r.qty>0&&r.qty<=truck.limit,'装载量需大于零且不超过 '+truck.limit+' 箱')
  }
  if(k==='truck'&&busy(k,id))check(r.status==='可用'&&db.trip.every(x=>x.truck!==id||x.state===2||x.qty<=r.limit),'该车有未完成的运输单')
  if(k==='flow'){
   check(r.amount>0,'金额必须大于零')
   if(a){
    const x=find(a,b)
    check(r.amount<=owing(x),'金额超过未结余额')
    check(r.date>=x.done,'结算日期不能早于完成日期')
    Object.assign(r,{kind:a,ref:b,name:a==='sale'?'销售回款':'采购付款',dir:a==='sale'?'收入':'支出'})
   }
  }
  if(['account','dept','job','category','warehouse','cost'].includes(k))check(!db[k].some(x=>x.id!==id&&x.name===r.name),'已有同名'+names[k])
  if(r.date)check(r.date<=now()||k==='trip'||order(k),'实账日期不能晚于今天')
  if(order(k)){
   check(r.qty>0&&r.price>0,'数量和单价必须大于零')
   r.cost=find('item',r.item).cost
   if(!id)r.state=db.prefs[k==='buy'?'approveBuy':'approveSale']?0:1
  }
  if(stages[k]&&!id&&!order(k))r.state=0
  commit((id?'修改':'新增')+names[k]+' · '+label(k,r),()=>{
   if(id)Object.assign(find(k,id),r)
   else{r.id='u'+(++db.seq);db[k].unshift(r)}
  })
  back()
  if(route().startsWith('edit/')){input(k,r.id);flash='已添加'+names[k];return}
  if(!id&&!a&&!(route()==='home'&&['staff','item','account'].includes(k))&&route()!=='list/'+k)open('show/'+k+'/'+r.id)
 }
 const locked=(k,r)=>!!(order(k)&&r.state>=2||k==='flow'&&r.ref||k==='trip'&&r.state>0)
 function drop(k,r){
  check(!locked(k,r),'已执行或已关联的单据已锁定')
  check(!kinds.some(t=>db[t].some(x=>x[k]===r.id||x.ref===r.id)),'该记录已关联其他数据，请先处理关联记录')
  commit('删除'+names[k]+' · '+label(k,r),()=>{
   if(k==='field')db[r.kind].forEach(x=>delete x[r.id])
   db[k]=db[k].filter(x=>x.id!==r.id)
  })
  back();back()
 }
 const advanceName=(k,x)=>({task:['开始任务','完成任务'],buy:['批准采购','确认全部入库'],sale:['批准销售','确认出库','确认签收'],trip:['确认发车','完成运输']})[k][x.state]
 function advance(k,x){
  check(!completed(k,x),'单据已完成')
  check(!x.date||x.date<=now()||order(k)&&!x.state,'业务日期尚未到达')
  commit(advanceName(k,x)+' · '+label(k,x),()=>{
   x.state++
   if(completed(k,x))x.done=now()
  });back()
 }
 function act(cmd){
  error='';flash=''
  let [a,k,id]=cmd.split('/')
  try{
   if(cmd==='menu'&&route().startsWith('edit/')){flash='编辑中，保存或取消后可打开菜单'}
   else if(cmd==='back')back()
   else if(a==='related'){
    check(route().startsWith('edit/')&&fields.some(x=>x.key===k&&x.relation),'请重新打开表单')
    parents.push(draft);open('edit/'+k)
   }
   else if(cmd==='guide')commit(db.guideOff?'显示开店指引':'收起开店指引',()=>{db.guideOff=!db.guideOff})
   else if(cmd==='save')save()
   else if(cmd==='more')limit+=20
   else if(cmd==='eye')hidden=!hidden
   else if(a==='toggle')commit((db.prefs[k]?'关闭':'开启')+options[k],()=>{db.prefs[k]=!db.prefs[k]})
   else if(a==='del')drop(k,find(k,id))
   else if(a==='next')advance(k,find(k,id))
   else if(a==='period'){
    period=k;to=now()
    if(k==='昨日')to=shift(to,-1)
    from=k==='本月'?to.slice(0,8)+'01':k==='近7日'?shift(to,-6):k==='近30日'?shift(to,-29):to
    back()
   }else if(a==='undo'){
    const fresh=undo
    check(fresh,'暂无可撤销的修改');storage.set(KEY,fresh)
    db=fresh;stock=null;undo=null;period='今日';from=to=now();hidden=false;open('home');flash='已撤销上次修改'
   }else open(cmd)
  }catch(e){error=e.message}
  return render()
 }


 // Shared view tree, rendered by WXML and by the offline preview
 const h=(c,children,a='',s='')=>({c,k:children.filter(Boolean),a,s})
 const t=(v,c='',a='')=>({c,t:String(v),a})
 const im=(i,c='ic',a='')=>({i,c,a})
 const card=(...v)=>h('card',v)
 const line=(...v)=>h('row',v)
 const spread=(...v)=>h('row spread',v)
 const col=(...v)=>h('grow',v)
 const hint=s=>t(s,'hint')
 const title=(s,right='',a='',count='')=>h('row section',[t(s,'title'),count!==''&&t(count,'count'),right&&h('row link',[t(right),im('ChevronRightm','tiny')],a)])
 const button=(v,a,c='primary')=>t(v,'btn '+c,a)
 const empty=()=>h('empty',[im('Inboxm','emptyIcon'),t('暂无记录')])
 const badge=(i)=>h('badge bg'+i.slice(-1),[im(i)])
 const row=(s,sub,right,a,i,pill=false)=>h('row entry',[i&&badge(i),col(t(s,'bold'),sub&&t(sub,'sub')),right&&t(right,pill?'pill':'right'),a&&!pill&&im('ChevronRightm','tiny')],a)
 const data=(l,v,a='')=>h('row pair',[t(l,'muted'),t(v,'dval'),a&&im('ChevronRightm','tiny')],a)
 const link=(k,lab,sub,act)=>row(lab||names[k],sub,'',act||'list/'+k,ico(k))
 const range=()=>h('row range',[im('CalendarDaysm','sm'),t(period==='自定义'?from+' 至 '+to:period+' · '+(from===to?md(to):md(from)+' – '+md(to))),im('ChevronDownm','tiny')],'periods')
 const todo=rows=>card(...(rows.length?rows.map(x=>row(...x,true)):[empty()]))
 const cashTotal=()=>sum(db.account,balance)
 const due=k=>sum(db[k].filter(x=>completed(k,x)),owing)
 const invValue=()=>sum(db.item,x=>inventory(x)*x.cost)
 const privacy=v=>hidden?'••••':v
 function hero(main,val,smalls,act,extra,art=false){
  return h('hero'+(art?' art':''),[
   art&&im('depot','depot'),
   h('front',[
    h('row label',[t(main),im(hidden?'EyeOffp':'Eyep','eye','eye')]),
    h('row figure',[t('¥','yen'),t(privacy(num(val)),val>=100000?'big smaller':'big')],act),
    extra,
    h('row parts',smalls.map(([label,v,a])=>h('part',[t(label,'lblue'),t(privacy(v),'smallMoney')],a)))
   ])
  ])
 }
 function stats(items){
  return h('card row stats',items.map(([l,v,a])=>h('stat',[t(v,'statNum'),t(l,'sub')],a)))
 }
 function trend(){
  let ds=Array.from({length:7},(_,i)=>shift(to,i-6))
  const vs=ds.map(()=>0)
  for(const x of db.sale){const i=ds.indexOf(x.done);if(i!==-1)vs[i]+=value(x)}
  const max=Math.max(...vs,1)
  if(!vs.some(Boolean))return card(t('近七天暂无签收记录','muted'))
  return card(spread(t('近七天销售','bold'),t('截至 '+md(to)+' · 万元','muted')),h('row bars',ds.map((d,i)=>h('barCol',[t((vs[i]/1e4).toFixed(1),'barVal'),h('bar'+(i===6?' strong':''),[], '',`height:${Math.max(2,vs[i]/max*74)}px`),t(d.slice(5).replace('-','/'),'barDay')],'day/'+d))))
 }
 function setup(){
  const steps=[
   [!!db.company,'设置店铺名称','在首页显示自己的店名','edit/company','Building2b'],
   [db.account.length,'添加资金账户','填写期初余额，开始记收支','edit/account','Walletg'],
   [db.item.length,'录入第一件商品','设置单位、售价和期初库存','edit/item','Packageo'],
   [db.staff.length,'添加员工','登记岗位、安排工作','edit/staff','UsersRoundb']
  ]
  const pending=steps.filter(s=>!s[0])
  if(!pending.length||db.guideOff)return []
  return [title('开店指引','收起','guide'),card(...pending.map(s=>row(s[1],s[2],'',s[3],s[4])))]
 }
 function home(){
  const vals=sales(),prev=sales('',shift(from,-Math.round((new Date(to)-new Date(from))/864e5)-1),shift(from,-1))[0]
  const change=prev?(vals[0]/prev-1)*100:0,rows=issues(),guide=setup(),cost=invValue()
  return [
   spread(h('row org',[im('Building2b','sm'),t(db.company||'设置店铺名称','orgText'),im('ChevronDownm','tiny')],'edit/company'),range()),
   hero(period==='自定义'?'区间销售额（元）':period+'销售额（元）',vals[0],[['实际回款',money(vals[1]),'list/flow/paid'],['销售毛利',money(vals[2]),'summary'],['签收单数',vals[3]+' 单','list/sale/done']],'summary',h('row change',[t(period==='今日'?'较昨日':'较上期'),t(privacy(prev?(change>=0?'↑ ':'↓ ')+Math.abs(change).toFixed(1)+'%':'暂无数据'),'delta')]),true),
   h('row quick card',opts('派任务 开销售单 查库存 记一笔').map((v,i)=>h('quickItem',[im('quick'+i,'quickIcon'),t(v)],['edit/task','edit/sale','list/item','edit/flow'][i]))),
   ...(rows.length?[title('待办事项','查看全部','issues',rows.length),todo(rows.slice(0,3))]:[]),
   ...guide,
   title('经营概览','经营明细','summary'),
   stats([['在岗 / 外勤',db.staff.filter(x=>['在岗','外勤'].includes(x.status)).length+'人','people'],['库存货值',privacy(cost>=1e4?(cost/1e4).toFixed(1)+'万':money(cost)),'list/item'],[db.prefs.fleet?'运输中':'待出库',db.prefs.fleet?db.trip.filter(r=>r.state===1).length+'车':db.sale.filter(r=>r.state===1).length+'单',db.prefs.fleet?'list/trip':'list/sale']]),
   db.sale.some(x=>x.done)&&trend(),...(db.log.length?[title('操作动态','全部记录','log'),card(...logs(3))]:[])
  ]
 }
 function logs(n=120){return db.log.length?db.log.slice(0,n).map(r=>row(r.msg,r.time,'','','FileClockb')):[empty()]}
 function summary(){
  const v=sales()
  const amounts=dir=>sum(db.flow.filter(x=>inRange(x.date)&&x.dir===dir),x=>x.amount)
  return [range(),title('销售表现'),card(...metrics.map((s,i)=>data(s,metric(i,v[i]),i===1?'list/flow/paid':'list/sale/done')),data('签收商品成本',money(v[0]-v[2])),data('销售毛利率',v[0]?(100*v[2]/v[0]).toFixed(1)+'%':'—')),
   hint('销售额按签收日汇总。回款按实际到账日汇总，可能包含此前的订单。毛利按开单时的单位成本计算，未扣除经营费用。'),
   title('资金流动'),card(data('流入',money(amounts('收入')),'list/flow/in'),data('流出',money(amounts('支出')),'list/flow/out'),data('现金净流入',money(amounts('收入')-amounts('支出')))),trend()]
 }
 function people(){
  const em=db.staff
  return [spread(t('团队概况','title'),button('＋ 添加员工','edit/staff','mini')),
   stats([['全部员工',em.length,'list/staff'],...opts('在岗 外勤 休息 请假').map(s=>[s,em.filter(e=>e.status===s).length,'list/staff/'+s])]),
   card(link('task','工作安排',db.task.filter(t=>t.state!==2).length+' 项待完成'),link('report','销售业绩 · 自定义报表'),row('薪酬测算','底薪、提成、补贴与计件','','salary','Calculatorg')),
   title('部门与员工','员工名册','list/staff'),card(...db.dept.map(d=>row(d.name,'',em.filter(e=>e.dept===d.id).length+' 人','list/staff/'+d.id,'UsersRoundb')),link('dept','管理部门'),link('job','管理岗位'))]
 }
 function business(){
  let sections=[['商品与库存','item stock warehouse category'],['购销业务','sale buy supplier'],...(db.prefs.fleet?[['运输调度','trip truck']]:[]),['公司资产','asset']]
  return [stats([['商品种类',db.item.length,'list/item'],['待入库',db.buy.filter(x=>x.state===1).length,'list/buy/pending'],['待出库',db.sale.filter(x=>x.state===1).length,'list/sale/pending']]),...sections.reduce((out,[s,keys])=>out.concat(title(s),card(...opts(keys).map(k=>row(({item:'商品与库存',asset:'设备档案',stock:'盘点与库存调整',trip:'运输任务'})[k]||names[k],'',db[k].length+'','list/'+k,ico(k))))),[])]
 }
 function finance(){
  const cash=dir=>sum(db.flow.filter(f=>f.dir===dir&&inRange(f.date)),f=>f.amount)
  return [range(),hero('当前账户余额（元）',cashTotal(),[['期间收入',money(cash('收入')),'list/flow/in'],['期间支出',money(cash('支出')),'list/flow/out'],['净流入',money(cash('收入')-cash('支出')),'summary']],'list/account'),
   h('row actions',[button('＋ 记一笔','edit/flow'),button('收支明细','list/flow','light')]),
   title('未结款项'),card(row('销售应收','已签收未收齐',privacy(money(due('sale'))),'list/sale/due','ArrowDownLeftg'),row('采购应付','已入库未付清',privacy(money(due('buy'))),'list/buy/due','ArrowUpRightb')),
   title('资金账户','管理','list/account'),card(!db.account.length&&row('添加资金账户','设置账户名称与期初余额','','edit/account','Landmarkb'),...db.account.map(x=>row(x.name,'',privacy(money(balance(x))),'show/account/'+x.id,'Landmarkb'))),
   title('账务工具'),card(link('cost'),row('经营明细','','','summary','ChartNoAxesCombinedb'),row('薪酬测算','','','salary','Calculatorg'))]
 }
 function mine(){
  return [h('row profile',[im('logo','avatar'),col(t(db.company||'设置店铺名称','title'),t('掌柜star  ·  本机账本','sub')),im('ChevronRightm','ic')],'edit/company'),
   title('数据自定义'),card(link('field','自定义字段','给商品、员工等档案增加数据项'),row('薪酬规则',db.pay.base+' × '+db.pay.rate+'% + 补贴','','edit/pay','Calculatorg'),row('业务流程','审批、库存提醒、运输与计件','','prefs','SlidersHorizontalb'),link('report','自定义报表','选择业绩指标与排列方式')),
   title('基础资料'),card(link('dept'),link('job'),link('warehouse'),link('category'),link('cost'),link('account')),
   title('本机数据'),card(row('操作记录','','','log','FileClockb'),undo&&row('撤销上次修改',db.log[0].msg,'','ask/undo','RotateCcwr'),row(db.guideOff?'显示开店指引':'收起开店指引','首页的资料录入入口','','guide','ListTodob')),
   hint('账本仅保存在当前设备，清除缓存或更换设备可能丢失记录。任务只在本机登记，不会向员工发送通知。')]
 }


 function describe(k,r){
  const who=name('staff',r.staff)
  let left=label(k,r),sub=r.note||'',right=stages[k]?stages[k][r.state]:''
  if(order(k)){
   left+=' × '+r.qty+find('item',r.item).unit
   sub=[r.date.slice(5),r.staff&&who,right].filter(Boolean).join(' · ')
   right=money(value(r))
   if(completed(k,r)&&owing(r)>0)sub+=' · 未结 '+money(owing(r))
  }
  if(k==='task')sub=who+' · '+md(r.due)+' 截止'
  if(k==='trip')sub=who+' · '+r.qty+'箱 · '+md(r.date)
  if(k==='item'){sub=[r.spec,r.warehouse&&name('warehouse',r.warehouse)].filter(Boolean).join(' · ');right=inventory(r)+' '+r.unit}
  if(k==='truck'){sub=r.plate;right=busy(k,r.id)?'已安排':r.status}
  if(k==='stock'){sub=name('item',r.item)+' · '+r.date;right=(r.delta>0?'+':'')+r.delta}
  if(k==='staff'){sub=[r.dept&&name('dept',r.dept),r.job&&name('job',r.job)].filter(Boolean).join(' · ');right=r.status}
  if(k==='flow'){sub=r.date+' · '+name('account',r.account);right=(r.dir==='收入'?'+':'−')+money(r.amount)}
  if(k==='account')right=money(balance(r))
  if(k==='field'){sub=names[r.kind]+' · '+r.type;right=r.required==='是'?'必填':'选填'}
  if(k==='report')sub=r.primary+' · '+r.secondary
  if(k==='asset')sub=who+' · '+r.status
  return [left,sub,right,'show/'+k+'/'+r.id,ico(k)]
 }
 function display(x,v){
  if(v===''||v==null)return '未填写'
  if(!Array.isArray(x.type))return String(v)
  const pair=list(x.type).find(y=>y[0]===v)
  return pair?pair[1]:String(v)
 }
 function listing(k,filter,q){
  let rows=db[k],caption=''
  if(filter==='due'){rows=rows.filter(x=>completed(k,x)&&owing(x)>0);caption=k==='sale'?'销售应收':'采购应付'}
  else if(filter==='done'){rows=rows.filter(x=>inRange(x.done));caption=period+'签收'}
  else if(filter==='pending'){rows=rows.filter(x=>x.state===1);caption=stages[k][1]}
  else if(filter==='paid'||filter==='in'||filter==='out'){rows=rows.filter(x=>inRange(x.date)&&(filter==='paid'?x.kind==='sale':x.dir===(filter==='in'?'收入':'支出')));caption=period+({paid:'销售回款',in:'收入',out:'支出'})[filter]}
  else if(filter&&q){rows=rows.filter(x=>x[filter]===q);caption=filter==='ref'?'单据结算':name(filter,q)}
  else if(filter&&k==='staff'){rows=rows.filter(x=>x.status===filter||x.dept===filter);caption=find('dept',filter)?name('dept',filter):filter}
  if(keyword.trim())rows=rows.filter(r=>describe(k,r).slice(0,3).concat(Object.values(r),custom(k).map(f=>f.name+' '+(r[f.id]==null?'':r[f.id]))).join(' ').toLowerCase().includes(keyword.trim().toLowerCase()))
  return [h('row search',[im('Searchm','sm'),{field:'search',c:'searchInput',val:keyword,mode:'text',placeholder:'搜索名称、记录或字段值'}]),
   spread(t((caption||'全部')+' · '+rows.length,'bold'),button('＋ 新增'+names[k],'edit/'+k,'mini')),
   k==='field'&&hint('新字段出现在档案的编辑和详情中。默认值用于新增或补录。数字和金额可在列表里按筛选结果统计。'),
   k==='item'&&spread(t('当前列表货值 '+money(sum(rows,r=>inventory(r)*r.cost)),'muted'),t('自定义字段','blue','list/field')),
   k==='report'&&range(),
   ...custom(k).filter(x=>x.rollup&&x.rollup!=='不统计').map(x=>{
    const vals=rows.map(r=>r[x.id]).filter(v=>v!==''&&v!=null).map(Number)
    const total=vals.reduce((s,v)=>s+v,0)
    const result=vals.length?round({'合计':total,'平均值':total/vals.length,'最大值':Math.max(...vals),'最小值':Math.min(...vals)}[x.rollup]):null
    return card(data(x.name+' · '+x.rollup,result===null?'暂无数据':(x.type==='金额'?money(result):result)+(x.unit||'')),t('筛选结果中 '+vals.length+' 条有值','sub'))
   }),
   card(...(rows.length?rows.slice(0,limit).map(x=>row(...describe(k,x))):[empty()])),
   rows.length>limit&&button('加载更多','more','light')]
 }
 function report(r){
  const a=metrics.indexOf(r.primary),b=metrics.indexOf(r.secondary)
  const rows=db.staff.map(e=>[e,sales(e.id)]).filter(([e,v])=>e.commission==='是'||v[0]||v[1]).sort((x,y)=>(x[1][a]-y[1][a])*(r.sort==='从高到低'?-1:1))
  return [range(),title('员工业绩'),card(spread(t('员工','muted'),t(r.primary+'  /  '+r.secondary,'muted')),...rows.map(([e,v])=>data(e.name,metric(a,v[a])+'  /  '+metric(b,v[b]),'show/staff/'+e.id))),hint('展示有业绩或参与提成的员工，按'+r.primary+r.sort+'排列。')]
 }
 function salary(){
  const rows=db.staff.filter(x=>x.status!=='离职')
  return [range(),title('薪酬测算','修改规则','edit/pay'),card(data('合计',money(sum(rows,r=>payroll(r)[3]))),data('提成与补贴',db.pay.base+' × '+db.pay.rate+'% + '+money(db.pay.bonus))),
   hint('按所选期间的销售数据计算。底薪、补贴和手填计件量按整期计入，不自动折算天数。仅参与提成者享有固定补贴。'),
   card(!rows.length&&row('添加员工','录入底薪后即可测算','','edit/staff','UsersRoundb'),...rows.map(e=>row(e.name,name('job',e.job),money(payroll(e)[3]),'show/staff/'+e.id,'UserRoundb')))]
 }
 function details(k,id){
  const r=find(k,id),out=[card(row(...describe(k,r).slice(0,3),'',ico(k)))]
  if(k==='report')out.push(...report(r))
  if(stages[k]&&!completed(k,r))out.push(button(advanceName(k,r),'ask/next/'+k+'/'+id))
  if(order(k)){
   if(completed(k,r)){
    out.push(card(data(k==='sale'?'签收日':'入库日',r.done),data('已结金额',money(paid(r)),'list/flow/ref/'+id),data('未结金额',money(owing(r)))))
    if(owing(r)>0)out.push(button(k==='sale'?'登记回款':'登记付款','edit/flow//'+k+'/'+id))
   }
   out.push(card(data('商品档案',name('item',r.item),'show/item/'+r.item),data('单据编号',r.id),k==='sale'&&data('开单单位成本',money(r.cost))))
  }
  if(k==='item')out.push(card(data('库存货值',money(inventory(r)*r.cost)),data('库存调整记录','查看','list/stock/item/'+id),data('采购记录','查看','list/buy/item/'+id),data('销售记录','查看','list/sale/item/'+id)),h('row actions',[button('调整库存','edit/stock//item/'+id,'light'),button('开销售单','edit/sale//item/'+id)]))
  if(k==='staff'){
   const ps=payroll(r),v=sales(id)
   out.push(range(),card(data('销售额',money(v[0])),data('回款额',money(v[1])),data('提成与补贴',money(ps[1])),db.prefs.piece&&data('计件工资',money(ps[2])),data('含底薪测算',money(ps[3]),'salary')),
    card(data('全部任务','查看','list/task/staff/'+id),data('全部销售单','查看','list/sale/staff/'+id),data('经手流水','查看','list/flow/staff/'+id)),button('指派任务','edit/task//staff/'+id))
  }
  if(k==='account')out.push(button('该账户流水','list/flow/account/'+id,'light'))
  if(k==='warehouse'||k==='category')out.push(button('查看商品','list/item/'+k+'/'+id,'light'))
  if(k==='flow'&&r.ref)out.push(button('查看关联'+names[r.kind],'show/'+r.kind+'/'+r.ref,'light'))
  if(k==='field')out.push(card(data('应用到',names[r.kind]),data('数据类型',r.type)),button('前往'+names[r.kind]+'列表','list/'+r.kind,'light'))
  const defs=schema(k,id,k==='flow'?r.kind:null,r.ref)
  const customIds=custom(k).map(x=>x.id)
  out.push(title('记录详情'),card(...defs.filter(x=>!customIds.includes(x.key)).map(x=>data(x.title,display(x,r[x.key])))))
  if(customizable.includes(k))out.push(title('自定义字段','管理','list/field'),customIds.length?card(...defs.filter(x=>customIds.includes(x.key)).map(x=>data(x.title,display(x,r[x.key])))):button('＋ 添加字段','edit/field//kind/'+k,'light'))
  out.push(locked(k,r)?hint('此记录已执行或关联结算，基础数据已锁定。'):h('row actions',[button('删除','ask/del/'+k+'/'+id,'danger'),button('编辑'+names[k],'edit/'+k+'/'+id)]))
  return out
 }
 function fieldNode(x){
  const v=draft[x.key],pick=Array.isArray(x.type)
  const pairs=pick?(x.opt?[['',x.relation?'暂不指定':'未设置']]:x.relation?[['','请选择'+x.title]]:[]).concat(list(x.type)):[]
  const idx=pairs.findIndex(p=>p[0]===v)
  let attrs={field:x.key,mode:pick?'select':x.type,c:'input',val:String(v==null?'':v),placeholder:"请输入"+x.title}
  if(pick)Object.assign(attrs,{labels:pairs.map(p=>p[1]),keys:pairs.map(p=>p[0]),idx:Math.max(0,idx),label:idx<0?'暂无选项，请先建立资料':pairs[idx][1]})
  const add=x.relation?'related/'+x.key:''
  const noOptions=x.relation&&!x.type.length
  return h('formRow',[line(t(x.title,'fieldLabel'),!x.opt&&t('*','req'),x.hint&&t(x.hint,'fieldTag'),add&&!noOptions&&t('＋ 新增'+names[x.key],'inlineAdd',add)),noOptions?t('＋ 添加'+names[x.key]+(x.opt?'（选填）':''),'createRef',add):attrs])
 }
 function editor(k,id,a,b){
  const nodes=[card(...fields.map(fieldNode))]
  if(parents.length)nodes.unshift(hint('保存后自动带回上一张表单，取消也会保留之前的输入。'))
  if(order(k))nodes.unshift(hint('每单一种商品，选择商品后可调整单价。保存后请按实际进度确认货物与款项。'))
  if(k==='field')nodes.unshift(hint(id?'适用对象和数据类型已固定。调整选项时请保留已使用的值。':'保存后进入对应档案，点击编辑即可填写。'))
  if(k==='flow'&&a)nodes.unshift(card(data(a==='sale'?'待收':'待付',money(owing(find(a,b))))))
  if(k==='pay')nodes.unshift(hint('参与提成的员工按「底薪 + 选定指标 × 比例 + 固定补贴」测算。保存后在人员页查看。'))
  if(k==='company')nodes.unshift(hint('填写自己店铺或企业的简称，只在这个本机账本中显示。'))
  if(k==='item')nodes.unshift(hint('当前库存由期初、入库、出库及调整记录计算。日常盘点请用库存调整。'))
  nodes.push(button(k==='dates'?'应用日期':'保存','save'),button('取消','back','light'))
  return nodes
 }
 function confirm(type,k,id){
  let r=id?find(k,id):null
  let msg={undo:'恢复到上一次修改之前，返回首页。',del:'删除后该记录将从列表移除。'+(k==='field'?'所有档案里的对应字段值也将删除。':''),next:'确认后将更新记录进度。'}[type]
  if(type==='next'&&order(k))msg=r.state===0?'批准后进入'+stages[k][1]+'环节。':r.state===1?'确认后将'+(k==='buy'?'增加':'扣减')+'库存 '+r.qty+find('item',r.item).unit+'，并锁定单据。':'确认后按今日签收计入销售额，回款另行登记。'
  return [card(t(r?label(k,r):'本机账本','title'),hint(msg)),button(type==='next'?advanceName(k,r):'确认操作',[type,k,id].filter(Boolean).join('/'),type==='next'?'primary':'danger'),button('取消','back','light')]
 }


 function render(){
  const [p,k,id,a,b]=route().split('/')
  let heading={home:'掌柜star',people:'人员管理',business:'业务中心',finance:'财务中心',mine:'我的企业',salary:'薪酬测算',summary:'经营明细',periods:'统计周期',log:'操作记录',issues:'待办事项',ask:'确认操作',prefs:'业务流程',day:'当日签收',menu:'快捷菜单'}[p]
  let body=[]
  if(roots.includes(p))body=({home,people,business,finance,mine})[p]()
  else if(p==='issues')body=[todo(issues())]
  else if(p==='log')body=[card(...logs())]
  else if(p==='summary')body=summary()
  else if(p==='salary')body=salary()
  else if(p==='prefs'){
   let hints=opts('新采购单先由老板审批 新销售单先由老板审批 库存低于提醒线时进入待办 显示车辆及运输任务入口 显示计件字段并计入测算')
   body=[hint('审批设置只影响新单，关闭模块会保留原有记录。'),card(...Object.keys(options).map((k,i)=>h('row entry',[col(t(options[k],'bold'),t(hints[i],'sub')),h('toggle'+(db.prefs[k]?' yes':''),[h('knob',[])])],'toggle/'+k)))]
  }
  else if(p==='periods')body=[card(...opts('今日 昨日 近7日 本月 近30日').map(s=>row(s,'',period===s?'已选':'','period/'+s,'CalendarRangeb')),row('自定义日期',from+' 至 '+to,'','edit/dates','CalendarRangeb'))]
  else if(p==='day')body=[title(k),card(...db.sale.filter(x=>x.done===k).map(x=>row(...describe('sale',x))),!db.sale.some(x=>x.done===k)&&empty())]
  else if(p==='ask')body=confirm(k,id,a)
  else if(p==='list'){heading=names[k];body=listing(k,id,a)}
  else if(p==='show'){heading=names[k]+'详情';body=details(k,id)}
  else if(p==='edit'){heading=({dates:'自定义日期',pay:'薪酬规则',company:'企业信息'})[k]||(id?'编辑':'新增')+names[k];body=editor(k,id,a,b)}
  else if(p==='menu')body=[card(row('返回工作台','','','home','Houseb'),link('field','自定义字段'),link('task','工作安排'),row('经营明细','','','summary','ChartNoAxesCombinedb'),row('业务流程','','','prefs','SlidersHorizontalb'),row('我的企业','','','mine','UserRoundb'))]
  const root=roots.includes(p)
  const tag=(n,index)=>{n.uid=n.field||index;if(n.k)n.k.forEach(tag)}
  body=body.filter(Boolean);body.forEach(tag)
  return {heading,root,p,body,flash,error,nav:roots.map((a,i)=>({a,i:opts('House UsersRound LayoutGrid Wallet UserRound')[i]+(a===p?'b':'m'),label:opts('首页 人员 业务 财务 我的')[i]}))}
 }
 return {act,render,input,route,getDB:()=>db}

}
create.KEY=KEY
if(typeof module!=='undefined')module.exports=create
