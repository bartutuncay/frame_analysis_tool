const laws=['',...Object.keys(methods)]
const lawName=key=>methods[key]||'Frame'
const lawColor=key=>['var(--ink)','var(--column)','var(--beam)','#a174d5','#c84487'][laws.indexOf(key)]
const group=$('compareGroup'),compare=$('compareLaws')
let runs=new Map(),signature='',batch=null,queue=[],activeRun,ready=false
function cancelBatch(){
  if(batch)for(const [k,r] of runs)if(k!==p.coupled&&r.status==='Solving')r.status='Stopped'
  batch?.terminate()
  batch=null
  queue=[]
  compare.textContent='Compare all models'
}
function compact(r){
  const {factor,shift,base,ends,steelId,concreteId,yielded,peak}=r
  const flags=Uint8Array.from({length:r.data.length/6},(_,i)=>r.data[6*i+5])
  return {factor,shift,base,ends,steelId,concreteId,yielded,peak,flags}
}
window.otherPaths=()=>laws.filter(k=>k!==p.coupled&&runs.has(k)).map(k=>({
  name:lawName(k),color:lawColor(k),steps:runs.get(k).steps
}))
window.addEventListener('model-clear',()=>{
  cancelBatch()
  compare.disabled=true
  ready=false
  if(activeRun?.status==='Solving')activeRun.status='Stopped'
  activeRun=null
  for(const id of ['forceTable','comparisonStatus','comparisonDiagram','comparisonNote'])$(id).replaceChildren()
})
window.addEventListener('model-start',()=>{
  const key=JSON.stringify([{...p,coupled:null},pushOptions()])
  if(key!==signature){
    signature=key
    runs.clear()
    group.replaceChildren()
    for(let i=1;i<=p.levels;i++){
      group.add(new Option('Storey '+i+' · columns','c'+i))
      group.add(new Option('Level '+i+' · beams','b'+i))
    }
  }
  activeRun={steps:[],status:'Solving'}
  runs.set(p.coupled,activeRun)
  compare.disabled=false
})
window.addEventListener('frame-step',()=>{
  if(activeRun)activeRun.steps.push(compact(pathSteps.at(-1)))
})
window.addEventListener('model-render',drawComparison)
window.addEventListener('model-finish',e=>{
  if(!activeRun)return
  ready=true
  activeRun.status=e.detail?'Stopped':'Complete'
  drawComparison()
  nextLaw()
})
compare.onclick=()=>{
  if(batch||queue.length){cancelBatch();drawComparison();return}
  queue=laws.filter(k=>k!==p.coupled&&runs.get(k)?.status!=='Complete')
  if(!queue.length){drawComparison();return}
  compare.textContent='Stop comparison'
  nextLaw()
}
function nextLaw(){
  if(!queue.length){cancelBatch();drawComparison();return}
  if(!ready){
    $('comparisonStatus').textContent='Queued after the active solve'
    return
  }
  const key=queue.shift(),run={steps:[],status:'Solving'}
  runs.set(key,run)
  const worker=batch=new Worker(pathUrl)
  function finish(reason){
    if(worker!==batch)return
    run.status=reason?'Stopped':'Complete'
    worker.terminate()
    batch=null
    if(pathSteps.length)drawPathCurve(+$('stepPush').value)
    nextLaw()
  }
  worker.onmessage=({data:r})=>{
    if(worker!==batch)return
    if(r.kind==='step'){
      run.steps.push(r)
      drawComparison()
    }else finish(r.message)
  }
  worker.onerror=e=>finish(e.message||'Worker stopped')
  worker.postMessage({p:{...p,coupled:key},options:pushOptions(),summary:true})
  drawComparison()
}
$('compareAt').onchange=group.onchange=$('forceKind').onchange=drawComparison
function overview(step,key){
  if(!step)return `<div><b>${lawName(key)}</b><p>No matching step</p></div>`
  const height=p.levels*p.height*1000+p.beam/2
  const width=p.along.length*1000+p.column
  const scale=Math.min(150/width,108/height)
  let shape='',marks=''
  meshCells.forEach((c,i)=>{
    const x=80+(c.x+p.column/2-width/2)*scale,y=112-(c.y+c.h)*scale
    const w=c.w*scale,h=c.h*scale
    shape+=`M${x.toFixed(1)} ${y.toFixed(1)}h${(w+.25).toFixed(1)}v${(h+.25).toFixed(1)}h-${(w+.25).toFixed(1)}Z`
    if(step.flags[i])marks+=circle(x+w/2,y+h/2,2.4,stateColors[step.flags[i]])
  })
  return `<div><b>${lawName(key)}</b>${svg(160,118,'<path fill="var(--muted)" opacity=".38" d="'+shape+'"/>'+marks,lawName(key)+' limits')}</div>`
}
function drawComparison(){
  if(!activeRun||!meshCells.length)return
  const keys=laws.filter(k=>runs.has(k))
  const current=pathSteps[+$('stepPush').value]
  const loading=keys.find(k=>runs.get(k).status==='Solving')
  const candidates=keys.map(k=>runs.get(k).steps).filter(s=>s.length)
  // Only compare reported states. Never interpolate steel or concrete limits.
  const common=$('compareAt').value==='slider'?current:candidates[0]?.findLast(r=>r.factor<=(current?.factor??Infinity)&&
    candidates.every(s=>s.some(t=>t.factor===r.factor)))
  const matched=common?'Comparison at '+fmt(common.factor*100,1)+'% E · '+fmt(common.base,1)+' kN':'Waiting for equilibrium'
  $('comparisonStatus').textContent=matched+(loading!==undefined?' · Solving '+lawName(loading)+'…':
    current&&common?.factor!==current.factor?' · Latest common step at or below slider':'')
  const beam=group.value[0]==='b',level=+group.value.slice(1)
  const ids=cases.elastic.members.flatMap((m,i)=>m.beam===beam&&Math.round(m.B.y/p.height)===level?[i]:[])
  const kind=$('forceKind').value
  const component=kind==='moment'?2:kind==='shear'?(beam?1:0):(beam?0:1)
  const action=(r,id)=>r.ends[id][component]*(kind==='moment'?1:-1)
  const atMatch=k=>runs.get(k)?.steps.find(s=>s.factor===common?.factor)
  const baseline=atMatch('')
  const rows=keys.map(k=>{
    const {steps,status}=runs.get(k),r=atMatch(k)
    function first(type,id){
      const i=steps.findIndex(s=>s[type])
      if(i<0)return '—'
      const hit=steps[i]
      return (i?fmt(steps[i-1].factor*100,1)+'–'+fmt(hit.factor*100,1)+'%':'Gravity')+'<br>'+regionName(meshCells[hit[id]])
    }
    const end=steps.at(-1)
    const label=`<span style="color:${k===p.coupled?'var(--teal)':lawColor(k)}">●</span> ${lawName(k)}${k===p.coupled?' ✓':''}`
    return [label,r?fmt(r.shift,2):'—',...ids.map(id=>{
      if(!r)return '—'
      const v=action(r,id),delta=baseline&&k?v-action(baseline,id):null
      return fmt(v,1)+(delta==null?'':`<br><small>Δ ${delta>0?'+':''}${fmt(delta,1)}</small>`)
    }),first('yielded','steelId'),first('peak','concreteId'),status+(end?' · '+fmt(end.factor*100,1)+'%':'')]
  })
  table('forceTable',['Model','Roof mm',...ids.map(i=>memberLabel(cases.elastic.members[i])),'First yield','First peak','Path'],rows)
  $('comparisonDiagram').innerHTML=keys.length>1?keys.map(k=>overview(atMatch(k),k)).join(''):''
  const sign=kind==='moment'?'CCW end action':kind==='axial'?'tension positive':beam?'up positive':'right positive'
  $('comparisonNote').textContent=(beam?'Left':'Lower')+' face · '+sign+' · Δ vs native Frame. First limits cover the full solved path. A stop is not a collapse estimate.'
  if(keys.length>1)$('comparisonNote').textContent+=' Maps show current yield (orange), compression peak (red) and both (purple).'
  if(!batch&&!queue.length){
    compare.disabled=keys.length===laws.length&&keys.every(k=>k===p.coupled||runs.get(k).status==='Complete')
    compare.textContent=compare.disabled?'Models compared':keys.length===laws.length?'Retry stopped models':'Compare all models'
  }
}
