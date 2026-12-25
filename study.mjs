import {readFileSync,writeFileSync} from 'node:fs'
const file=name=>new URL(name,import.meta.url)
const read=name=>readFileSync(file(name),'utf8')
const solver=read('src/frame.html').split('<script id="solver">')[1].split('</script>')[0]
const api=Function([solver,...['vendor/membcheck/materials.js','src/replay.js','src/coupled.js','src/sensitivity.js'].map(read),
  'return {direction,defaults,sensitivityRun,frame}'].join('\n'))()
const sample='src/default-study.json'
let data=JSON.parse(read(sample))
if(process.argv.includes('--solve')){
  const input=api.direction(api.defaults,'X').p
  input.panel={x:150,y:150,aggregate:19,bond:100}
  data={input,results:[],full:[]}
  function run(model,depth,steps,early){
    const r=api.sensitivityRun({...input,coupled:model==='frame'?'':model},{depth,steps,max:5,sign:1,early})
    console.log(model,depth,steps,r.status,r.yield)
    return r
  }
  for(const models of [['mcft1987','mcft2014'],['cmm','csfm','frame']]){
    for(const [n,s] of [[4,20],[3,20],[4,40],[4,80],[6,20]]){
      for(const model of models)data.results.push(run(model,n,s,true))
    }
  }
  for(const n of [4,3,6])data.full.push(run('cmm',n,20,false))
  writeFileSync(file(sample),JSON.stringify(data,null,2)+'\n')
}
const {members}=api.frame(data.input)
const tag=id=>String.fromCharCode(65+id%data.input.cols)+Math.floor(id/data.input.cols)
const site=d=>!d?'':d.kind==='joint'?tag(d.id):tag(members[d.id].A.id)+'-'+tag(members[d.id].B.id)
const pct=a=>a?.map(v=>v*100)??['','']
const rows=[['scope','model','across','nominal_steps','cells','status','last_pct_E','roof_100_mm','yield_lo_pct_E','yield_hi_pct_E','long_lo_pct_E','long_hi_pct_E','strain_lo_pct_E','strain_hi_pct_E','peak_lo_pct_E','peak_hi_pct_E','region','bar','axis','rho','x_mm','y_mm','gauss','mean_strain','Es_e_MPa','steel_MPa','chord_projection','CMM_MPa','CSFM_MPa','max_relative_residual','stop_reason']]
for(const scope of ['results','full'])for(const r of data[scope]){
  const d=r.point
  rows.push([scope==='full'?'full':'onset',r.model,r.depth,r.steps,r.cells,r.status,r.last==null?'':r.last*100,r.shift,...pct(r.yield),...pct(r.longitudinal),...pct(r.strain),...pct(r.peak),site(d),d?.bar,d?.axis,d?.rho,d?.x,d?.y,d?.q,d?.e,d?.elastic,d?.s,d?.projection,d?.cmm,d?.csfm,r.residual,r.reason])
}
writeFileSync(file('sensitivity.csv'),rows.map(row=>row.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\n')+'\n')
