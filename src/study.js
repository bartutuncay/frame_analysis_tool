const study=$('study'),runButton=$('studyRun'),studyMetric=$('studyMetric')
const studyInputs=[...study.querySelectorAll('.studyInputs select')]
let pane='field',runs5=[],studyWorker=null,pending=[],total=0,choice=null,source='',context=''
const modelText=k=>methods[k]||'Frame'
const studyModels=['frame',...Object.keys(methods)]
function studyOptions(){
  const {depth,steps,max,sign}=pushOptions()
  const mode=$('studyDesign').value,model=$('studyModel').value
  const early=$('studyStop').value==='early'
  const list=[]
  for(const n of new Set([depth,3,4,6]))for(const s of new Set([steps,20,40,80])){
    if(mode==='mesh'&&s!==steps||mode==='steps'&&n!==depth||mode==='cross'&&n!==depth&&s!==steps)continue
    for(const key of model==='all'?studyModels:[model])list.push({model:key,depth:n,steps:s,max,sign,early})
  }
  return list
}
function describePlan(){
  const {depth,steps,max,sign}=pushOptions()
  const opt=studyOptions()
  const a=[...new Set(opt.map(o=>o.depth))].sort((a,b)=>a-b)
  const b=[...new Set(opt.map(o=>o.steps))].sort((a,b)=>a-b)
  $('studyPlan').textContent=`${opt.length} runs · ${a.join(' / ')} across · ${b.join(' / ')} steps · ${sign>0?'+':'−'}${max*100}% E`+
    ($('studyDesign').value==='cross'?` · Vary one input at a time from ${depth} across, ${steps} steps.`:'')+
    (opt[0].early?' Stops after first yield and 100% E, or earlier if the solve ends.':'')
}
function stopStudy(){
  studyWorker?.terminate()
  studyWorker=null
  pending=[]
  runButton.textContent='Run study'
  studyInputs.forEach(el=>el.disabled=false)
  $('studyProgress').hidden=true
}
function studyKey(input){
  const {coupled,...rest}=input
  return JSON.stringify([Object.keys(rest).sort().map(k=>[k,rest[k]]),studyOptions()])
}
function resetStudy(){
  stopStudy()
  describePlan()
  choice=null
  context=studyKey(p)
  const saved=studyOptions().map(o=>(o.early?sampleStudy.results:sampleStudy.full).find(r=>
    ['depth','steps','sign','max','model'].every(k=>r[k]===o[k])))
  runs5=studyKey(sampleStudy.input)===context&&saved.every(Boolean)?saved:[]
  source=runs5.length?'Precomputed · default frame':''
  runButton.textContent=runs5.length?'Recalculate':'Run study'
  $('studyStatus').textContent=source+(runs5.some(r=>r.status==='stopped')?' · Some runs stopped before target':'')
  paintStudy()
}
function updateStudy(){
  if(!p||!pathKey)return
  if(studyKey(p)!==context)resetStudy()
}
function selectPane(key){
  pane=key
  $('whole').dataset.pane=key
  for(const b of $('pushTabs').children)b.classList.toggle('active',b.dataset.pane===key)
  $('redistribution').hidden=key!=='forces'
  $('fieldBoard').hidden=key!=='field'
  study.hidden=key!=='study'
  if(key==='study'){stopPlayback();updateStudy()}
  if(key==='forces'&&meshCells.length)drawComparison()
}
$('pushTabs').onclick=e=>{if(e.target.dataset.pane)selectPane(e.target.dataset.pane)}
for(const [button,target] of [['layerToggle','overlay'],['wholeLayerToggle','wholeOverlay'],['settingsButton','pathSettings']]){
  $(button).onclick=()=>{
    $(target).hidden=!$(target).hidden
    $(button).setAttribute('aria-expanded',String(!$(target).hidden))
  }
}
document.addEventListener('click',e=>{
  const menu=document.querySelector('.projectMenu')
  if(!menu.contains(e.target)||e.target.tagName==='BUTTON')menu.open=false
})
window.addEventListener('model-start',()=>{
  runButton.disabled=false
  updateStudy()
})
window.addEventListener('model-clear',()=>{
  stopStudy()
  runButton.disabled=true
  if(runs5.length)$('studyStatus').textContent='Previous run · awaiting model'
  $('studyResults').hidden=true
  $('studySave').disabled=true
  context=''
})
for(const el of studyInputs)el.onchange=resetStudy
runButton.onclick=()=>{
  if(studyWorker){
    stopStudy()
    $('studyStatus').textContent=`Cancelled · ${runs5.length} of ${total} runs retained`
    return
  }
  if(!pathKey||!p)return
  pending=studyOptions()
  total=pending.length
  runs5=[]
  source='Live'
  choice=null
  studyInputs.forEach(el=>el.disabled=true)
  runButton.textContent='Stop study'
  $('studyProgress').hidden=false
  $('studyProgress').value=0
  paintStudy()
  runNext()
}
function runNext(){
  if(!pending.length){
    stopStudy()
    const n=runs5.filter(r=>r.status==='stopped').length
    $('studyStatus').textContent=`${total} runs · ${n} stopped before the requested endpoint`
    return
  }
  const options=pending.shift()
  const worker=studyWorker=new Worker(pathUrl)
  const label=`${runs5.length+1} / ${total} · ${modelText(options.model)} · ${options.depth} across · ${options.steps} steps`
  $('studyStatus').textContent=label
  function finish(r){
    if(studyWorker!==worker)return
    worker.terminate()
    runs5.push(r)
    $('studyProgress').value=runs5.length/total
    paintStudy()
    runNext()
  }
  const failed=reason=>finish({...options,status:'stopped',last:null,reason,count:0})
  worker.onmessage=({data:r})=>{
    if(worker!==studyWorker)return
    if(r.kind==='progress'){
      $('studyStatus').textContent=label+' · '+fmt(r.factor*100,1)+'% E'
      $('studyProgress').value=(runs5.length+r.factor/options.max)/total
    }else if(r.kind==='study')finish(r.result)
    else failed(r.message)
  }
  worker.onerror=e=>failed(e.message)
  worker.postMessage({p:{...p,coupled:options.model==='frame'?'':options.model},options,study:true})
}
function measure(r){
  return studyMetric.value==='shift'?r.shift:r[studyMetric.value]?.[1]*100
}
const interval5=a=>a?(`${fmt(a[0]*100,2)}–${fmt(a[1]*100,2)}%`):'—'
function site(d){
  return d?regionName(d)+' · '+d.bar:'—'
}
function describeHit(r){
  const d=r.point
  if(!d)return r.status==='stopped'?'Stopped before observed yield.':'No yield in the accepted steps.'
  const law=modelText(r.model)
  const basis=r.model==='cmm'||r.model==='csfm'?'steel at crack':r.model==='frame'?'native steel':'mean steel'
  const details=`First steel hit · ${law} · ${r.depth} across, ${r.steps} steps · ${site(d)} · ${d.axis} · ρ ${fmt(d.rho*100,3)}% · Gauss ${d.q} at (${fmt(d.x,0)}, ${fmt(d.y,0)}) mm`
  let text=`Mean ε${d.axis.toLowerCase()} ${fmt(d.e*1e6,1)} με · Es ε ${fmt(d.elastic,1)} MPa · ${basis} ${fmt(d.s,1)} MPa.`
  if(d.projection!=null&&d.e>0)text+=` At these strains, CMM multiplies the base chord ratio by ${fmt(d.projection,2)} and gives ${fmt(d.cmm,1)} MPa. CSFM uses fixed spacing ratio 0.67 and gives ${fmt(d.csfm,1)} MPa.`
  return `<b>${details}</b><div>${text}</div>`
}
function paintStudy(){
  $('studyResults').hidden=!runs5.length
  $('studySave').disabled=!runs5.length
  if(!runs5.length){
    $('studyRows').replaceChildren()
    $('studyDetail').replaceChildren()
    return
  }
  const metric=studyMetric.value
  const finite=runs5.map(measure).filter(Number.isFinite)
  const max=Math.max(0,...finite),min=Math.min(0,...finite)
  const scale=x=>100*(x-min)/(max-min||1)
  const data=studyModels.filter(k=>runs5.some(r=>r.model===k))
  $('studyBands').innerHTML='<div class="band key5"><b>Model</b><div></div><span>Range</span><span>Mesh Δ</span><span>Step Δ</span><small>Runs</small></div>'+data.map(k=>{
    const group=runs5.filter(r=>r.model===k)
    const values=group.map(measure).filter(Number.isFinite)
    const lo=Math.min(...values),hi=Math.max(...values)
    const track=values.length?`<i style="left:${scale(lo)}%;width:${scale(hi)-scale(lo)}%"></i>`+group.filter(r=>Number.isFinite(measure(r))).map(r=>`<button data-trial="${runs5.indexOf(r)}" title="${modelText(k)} · ${r.depth} across · ${r.steps} steps · ${fmt(measure(r))}" style="left:${scale(measure(r))}%"></button>`).join(''):''
    const spread=rows=>{
      const xs=rows.map(measure).filter(Number.isFinite)
      return xs.length<2?'—':fmt(Math.max(...xs)-Math.min(...xs),2)
    }
    const base=pushOptions()
    const mesh=spread(group.filter(r=>r.steps===base.steps))
    const steps=spread(group.filter(r=>r.depth===base.depth))
    return `<div class="band"><b>${modelText(k)}</b><div>${track}</div><span>${values.length?fmt(lo,2)+' – '+fmt(hi,2):'—'}</span><span>${mesh}</span><span>${steps}</span><small>${values.length}/${group.length}</small></div>`
  }).join('')
  $('studyBasis').textContent=(metric==='shift'?'Signed roof shift relative to gravity.':'Ranges use the first observed upper load in each bracket. ')+
    ` Δ is the spread in ${metric==='shift'?'mm':'percentage points'} at fixed ${pushOptions().steps} steps or ${pushOptions().depth} across. Counts exclude missing observations.`
  if(!choice)choice=runs5.find(r=>r.model===(p.coupled||'cmm'))||runs5[0]
  const row=r=>`<tr data-trial="${runs5.indexOf(r)}" class="${choice===r?'picked':''}"><td><button>${modelText(r.model)}</button></td><td>${r.depth}</td><td>${r.steps}</td><td>${metric==='shift'?num(r.shift):interval5(r[metric])}</td><td>${site(r.point)}</td><td>${r.status==='onset'?'Yield run':r.status==='complete'?'Target':'Stopped'} · ${r.last==null?'—':fmt(100*r.last,1)+'%'}</td></tr>`
  $('studyRows').innerHTML=`<div class="scroll"><table><thead><tr><th>Model</th><th>Across</th><th>Steps</th><th>${studyMetric.selectedOptions[0].text}</th><th>First hit · any steel</th><th>Last accepted</th></tr></thead><tbody>${data.map(k=>runs5.filter(r=>r.model===k).map(row).join('')).join('')}</tbody></table></div>`
  $('studyDetail').innerHTML=describeHit(choice)
  if(choice.reason)$('studyDetail').append(document.createTextNode(' '+choice.reason))
}
studyMetric.onchange=paintStudy
$('studyResults').onclick=e=>{
  const row=e.target.closest('[data-trial]')
  if(!row)return
  const scroll=$('studyRows').firstChild
  const {scrollTop,scrollLeft}=scroll
  choice=runs5[+row.dataset.trial]
  paintStudy()
  Object.assign($('studyRows').firstChild,{scrollTop,scrollLeft})
}
$('studySave').onclick=()=>{
  const fields=['model','depth','steps','sign','max','cells','status','last','count','residual','shift','base','points']
  const hits=['yield','longitudinal','strain','peak']
  const dims=['bar','axis','rho','x','y','q','ex','ey','g','e','elastic','s','projection','cmm','csfm']
  const rows=[[...fields,...hits.flatMap(k=>[k+'_lower_factor',k+'_upper_factor']),'region',...dims,'source','reason'],
    ...runs5.map(r=>[...fields.map(k=>r[k]),...hits.flatMap(k=>r[k]??['','']),r.point?regionName(r.point):'',...dims.map(k=>r.point?.[k]),source,r.reason])]
  const csv=rows.map(row=>row.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\r\n')
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}))
  link.download='frame-sensitivity.csv'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}
