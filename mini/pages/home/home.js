const engine=require('../../engine.js')
const {api}=require('../../config.js')
const request=(path,data)=>new Promise((resolve,reject)=>wx.request({
  url:api+path,method:data?'POST':'GET',data,
  success:r=>r.statusCode>=400?reject(Error(r.data.error||'解析失败')):resolve(r),
  fail:()=>reject(Error('网络错误，请检查服务域名'))
}))
async function online(url){
  if(!api)throw Error('未配置服务，请使用本地清单')
  const task=await request('/resolve',{url})
  for(let i=0;i<360;i++){
    const r=await request('/jobs/'+task.data.job)
    if(r.statusCode===200)return r.data
    await new Promise(resolve=>setTimeout(resolve,1500))
  }
  throw Error('等待超时，请稍后重试')
}
Page({
  data:{text:'',names:[],rows:[],labels:[],mode:0,count:0,page:0,busy:false,warning:''},
  onLoad(){this.library=[]},
  input(e){this.setData({text:e.detail.value})},
  async add(){
    if(this.data.busy)return
    const raw=this.data.text.trim()
    if(!raw)return
    this.setData({busy:true})
    try{
      const next=/^https:\/\//.test(raw)?await online(raw):{name:'本地歌单 '+(this.library.length+1),tracks:engine.textRows(raw)}
      if(!next.tracks.length||this.library.length>=2)throw Error('请先清空或移除歌单')
      this.library.push(next)
      this.setData({text:'',mode:0})
      this.refresh()
    }catch(e){wx.showToast({title:e.message,icon:'none'})}
    finally{this.setData({busy:false})}
  },
  demo(){
    if(this.library.length||this.data.busy)return
    this.library=['海风 - 航线\n星光 - 蓝鲸','星光 - 蓝鲸\n海风 (Live) - 航线'].map((text,i)=>({name:'示例 '+(i+1),tracks:engine.textRows(text)}))
    this.refresh()
  },
  remove(e){
    if(this.data.busy)return
    this.library.splice(Number(e.currentTarget.dataset.i),1)
    this.setData({mode:0});this.refresh()
  },
  refresh(){
    const {groups}=engine.analyze(this.library)
    const parts=engine.compare(groups,0,1)
    this.sets=[engine.merge(groups),parts.left,parts.both,parts.right]
    this.setData({names:this.library.map(x=>x.name+' · '+x.tracks.length+' 首'),
      labels:['合并去重','仅 A 有','共有','仅 B 有'],
      warning:this.library.some(d=>d.status==='preview-only')?'含预览歌单，结果可能不完整':''})
    this.display(0)
  },
  change(e){this.setData({mode:Number(e.currentTarget.dataset.i)});this.display(0)},
  turn(e){this.display(this.data.page+Number(e.currentTarget.dataset.step))},
  display(page){
    const list=this.sets[this.data.mode]
    this.setData({count:list.length,rows:list.slice(page*30,page*30+30).map(r=>r.title+' - '+r.artist),page})
  },
  copy(){wx.setClipboardData({data:this.sets[this.data.mode].map(r=>r.title+' - '+r.artist).join('\n')})}
})
