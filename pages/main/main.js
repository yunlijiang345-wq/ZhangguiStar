
const create=require('../../business')
Page({
 data:{pad:28,bar:46,ready:false,loadError:''},
 onLoad(){this.loadLedger()},
 loadLedger(){
  if(this.loading)return
  this.loading=true
  const fail=()=>{
   this.loading=false
   this.setData({ready:false,loadError:'本机账本读取失败，已暂停写入。请保留原数据并重试。'})
  }
  const start=stored=>{
   try{
    this.app=create({
     get:()=>stored,
     set:(key,v)=>{
      try{wx.setStorageSync(key,v)}
      catch{throw Error('保存失败，请检查本机存储空间')}
     }
    })
    const cap=wx.getMenuButtonBoundingClientRect()
    this.setData({...this.app.render(),ready:true,loadError:'',pad:Math.max(16,cap.top-6),bar:cap.height+12})
    this.loading=false
   }catch(e){fail()}
  }
  wx.getStorageInfo({
   success:info=>{
    if(!info.keys.includes(create.KEY))return start(null)
    wx.getStorage({key:create.KEY,success:res=>res.data?start(res.data):fail(),fail})
   },fail
  })
 },
 tap(e){
  const a=e.currentTarget.dataset.a
  if(!a)return
  const before=this.app.route()
  const v=this.app.act(a)
  this.setData(v,()=>{
   if(this.app.route()!==before)wx.pageScrollTo({scrollTop:0,duration:0})
  })
  if(v.error||v.flash)wx.showToast({title:v.error||v.flash,icon:'none',duration:2200})
 },
 onTyping(e){
  const key=e.currentTarget.dataset.key
  this.app.input(key,e.detail.value)
  if(key==='search')this.setData(this.app.render())
 },
 leaveField(e){
  if(e.currentTarget.dataset.key==='choices')this.setData(this.app.render())
 },
 pick(e){
  const {key,keys}=e.currentTarget.dataset
  this.app.input(key,keys?keys[Number(e.detail.value)]:e.detail.value)
  this.setData(this.app.render())
 }
})

