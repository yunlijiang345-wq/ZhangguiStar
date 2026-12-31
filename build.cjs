
const fs=require('fs'),path=require('path')
const read=p=>fs.readFileSync(path.join(__dirname,p),'utf8')
const images={}
for(let file of fs.readdirSync(path.join(__dirname,'images')))images[file.slice(0,-4)]='data:image/png;base64,'+fs.readFileSync(path.join(__dirname,'images',file)).toString('base64')
let page=read('preview.html').replace('ICONURL',images.logo)
for(let [key,v] of [['#css{}',read('pages/main/main.wxss')],['/*appcode*/',read('business.js')],['/*images*/{}',JSON.stringify(images)],['/*events*/',read('preview.js')]])page=page.replace(key,()=>v)
fs.writeFileSync(process.argv[2]||'掌柜star.html',page)

