
const $=id=>document.getElementById(id)
let app
try{
 app=create({
  get:k=>{const data=localStorage.getItem(k);if(data===null)return null;const ledger=JSON.parse(data);if(!ledger)throw Error('账本格式异常');return ledger},
  set:(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{throw Error('无法保存，请检查浏览器存储权限和剩余空间')}}
 })
}catch{
 $('app').textContent='账本无法读取，已暂停写入。请检查当前浏览器的本地存储权限，保留原数据后刷新重试。'
}
const esc=v=>String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')
const attr=a=>a?` data-a="${esc(a)}" tabindex="0" role="button"`:''
const pic=(i,c,a='')=>`<img alt="" class="${c}" src="${images[i]}"${attr(a)}>`
function html(n){
 if(n.i)return pic(n.i,n.c,n.a)
 if(n.field){
  let props=`class="${n.c}" data-key="${n.field}" aria-label="${esc(n.placeholder)}"`
  if(n.mode==='select')return `<select ${props}>${n.labels.map((l,i)=>`<option value="${esc(n.keys[i])}" ${n.idx===i?'selected':''}>${esc(l)}</option>`).join('')||'<option>请先建立资料</option>'}</select>`
  return `<input ${props} placeholder="${esc(n.placeholder)}" value="${esc(n.val)}" type="${n.mode==='date'?'date':'text'}" ${n.mode==='number'?'inputmode="decimal"':''} autocomplete="off">`
 }
 return `<div class="${n.c}" ${attr(n.a)} style="${n.s||''}">${n.k?n.k.map(html).join(''):esc(n.t)}</div>`
}
let timer
function paint(vm,keep=false,focus=''){
 const scroll=innerWidth>=620?$('app'):document.scrollingElement,old=scroll.scrollTop
 const top=vm.root?pic('logo','headLogo'):`<div class="back" data-a="back" aria-label="返回" tabindex="0">${pic('ChevronLeftn','ic')}</div>`
 $('app').innerHTML=`<header class="top">${top}<div class="heading">${esc(vm.heading)}</div><div class="capsule"><div class="cap" data-a="${vm.p==='menu'?'back':'menu'}" aria-label="菜单">${pic('Ellipsisn','ic')}</div><div class="cap" data-a="home" aria-label="返回首页"><div class="ring"></div></div></div></header><div class="content ${vm.root?'hasNav':''}">${vm.body.map(html).join('')}</div>`
 $('navbar').innerHTML=vm.root?`<div class="nav">${vm.nav.map(n=>`<div class="navItem ${n.a===vm.p?'active':''}" ${attr(n.a)}>${pic(n.i,'navIcon')}${n.label}</div>`).join('')}</div>`:''
 scroll.scrollTop=keep?old:0
 if(focus){let el=document.querySelector(`[data-key="${focus}"]`);if(el)el.focus({preventScroll:true})}
 clearTimeout(timer)
 $('toast').textContent=vm.error||vm.flash
 timer=setTimeout(()=>$('toast').textContent='',vm.error?2800:1500)
}
const mem={}
function go(a){
 if(!app)return
 let r=app.route(),sc=innerWidth>=620?$('app'):document.scrollingElement
 mem[r]=sc.scrollTop
 const vm=app.act(a)
 paint(vm,r===app.route()&&!vm.root||!!vm.error||a==='eye')
 if(['back','save'].includes(a)&&!vm.error)sc.scrollTop=mem[app.route()]||0
}
document.addEventListener('click',e=>{const el=e.target.closest('[data-a]');if(el)go(el.dataset.a)})
document.addEventListener('keydown',e=>{if(e.key==='Escape')go('back');if(e.key==='Enter'&&e.target.dataset.a)go(e.target.dataset.a)})
function changed(e){
 const el=e.target,k=el.dataset.key
 if(!k||e.isComposing)return
 app.input(k,el.value)
 if(k==='search'||el.tagName==='SELECT')paint(app.render(),true,k)
}
document.addEventListener('input',changed)
document.addEventListener('compositionend',changed)
document.addEventListener('focusout',e=>{if(e.target.dataset.key==='choices'){
 const group=app.render().body.find(n=>n.c==='card');if(!group)return;const n=group.k.map(x=>x.k[1]).find(f=>f&&f.field==='def');const el=document.querySelector('[data-key="def"]');if(el&&n)el.outerHTML=html(n)
}})
if(app)paint(app.render())

