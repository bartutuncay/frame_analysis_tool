const modal=$('mc'), time=$('mcTime'), point=$('mcPoint'), cellId=$('mcId')
const colors=['var(--ink)','var(--column)','var(--beam)','var(--teal)','#a273dc']
const metrics={
  'τxy · MPa':d=>d.stress[2], 'σx · MPa':d=>d.stress[0], 'σy · MPa':d=>d.stress[1],
  'Concrete f₂ · MPa':d=>d.f2, 'Crack width · mm':d=>d.width,
  'Steel X · MPa':d=>input.steel_x.ratio?d.sx:null,'Steel Y · MPa':d=>input.steel_y.ratio?d.sy:null
}
for(const key of Object.keys(metrics))$('mcMetric').add(new Option(key))
for(const [key,label] of Object.entries(methods))$('mcModel').add(new Option(label,key))
let whole,index,cell,ramp,steps,results,input,timerId,request=0
const strainOf=d=>[d.ex,d.ey,d.g]
function sample(step,q){
  const k=12*index+3*q
  return Array.from(step.trace.subarray(k,k+3))
}
function pause(){
  clearInterval(timerId)
  $('mcPlay').textContent='Play'
  timerId=null
}
function openPoint(globalView,event){
  whole=globalView
  const cells=whole?meshCells:m?.cells
  const i=+$('stepPush').value
  if(!cells?.length||(whole&&!pathSteps[i]))return
  stopPlayback()
  if(whole)follow=false
  cellId.max=cells.length
  let q
  const mapMode=whole?+$('wholeView').value===6:$('view').value==='opening'
  if(mapMode){
    const field=openingMap(whole,pathSteps[i])
    index=event?Number(event.target.dataset[whole?'cellid':'cell']):field.peak
    q=field.points[index]
    $('mcModel').value=field.key
  }else if(event){
    const t=event.target,r=t.getBoundingClientRect()
    index=Number(t.dataset[whole?'cellid':'cell'])
    q=t.dataset.sample!=null?+t.dataset.sample:
      (event.clientX>r.left+r.width/2?2:0)+(event.clientY<r.top+r.height/2?1:0)
  }else if(whole){
    index=pathSteps[i].steelId
    const ratios=[0,1,2,3].map(k=>material(...sample(pathSteps[i],k),cells[index],p,false).yieldRatio)
    q=pathSteps[i].steelPoint??ratios.indexOf(Math.max(...ratios))
  }else{
    const hit=critical(cells).steel
    index=cells.indexOf(hit.cell)
    q=hit.i
  }
  cellId.value=index+1
  point.selectedIndex=q
  if(!mapMode)$('mcModel').value=p.coupled||'mcft2014'
  if(mapMode)$('mcMetric').value='Crack width · mm'
  modal.showModal()
  modal.scrollTop=0
  changeCell()
}
function changeCell(){
  request++
  pause()
  ramp=null
  index=+cellId.value-1
  cell=(whole?meshCells:m.cells)[index]
  $('mcPlace').textContent=whole?regionName(cell):memberIndex<0?'Joint '+name(joint):
    (m.beam?'Beam ':'Column ')+memberLabel(f.members[memberIndex])
  $('mcRamp').hidden=whole
  $('mcRamp').disabled=false
  $('mcRamp').textContent='Replay local ramp'
  refresh(whole?+$('stepPush').value:0)
}
function refresh(i=+time.value){
  const q=point.selectedIndex
  $('mcError').textContent=''
  $('mcExplore').disabled=true
  $('mcBody').hidden=true
  $('mcPath').textContent=whole?'Gravity + seismic · '+pathSteps.length+' accepted states':
    model.action+(ramp?' · proportional ramp of all local actions'+(ramp.length<21?' · stopped before convergence at next step':''):' · single state from zero history')
  try{
    input=panelInput(cell,p,panelSettings())
    $('mcProps').textContent=`ρx ${fmt(input.steel_x.ratio*100,3)}%  ·  ρy ${fmt(input.steel_y.ratio*100,3)}%  ·  Reinforcement & panel settings`
    $('mcLayers').textContent=cell.layers.map(l=>`${l.horizontal?'X':'Y'} ${l.bar.name} ${fmt(100*l.rho,3)}%`).join('  ·  ')+
      `  |  fc ${p.fc} · fy ${p.fy} · fct ${p.fct||'model default'} MPa`
    steps=whole?pathSteps.map(s=>({factor:s.factor,strain:sample(s,q)})):
      ramp?ramp.map(s=>({factor:s.factor,strain:s.points[q]})):
      [{factor:1,strain:strainOf(cell.samples[q])}]
    results=replayPanel(input,steps,p.coupled)
    steps.forEach(({strain},k)=>{
      const d=material(...strain,cell,p,false)
      results[k].unshift({key:'frame',stress:[d.sx,d.sy,d.tau],sx:d.steelX,sy:d.steelY,
        f1:concrete(d.high,d.low,p).s,f2:concrete(d.low,d.high,p).s,native:d})
    })
    time.max=steps.length-1
    time.value=i
    $('mcTimeline').hidden=steps.length<2
    $('mcExplore').disabled=false
    $('mcBody').hidden=false
    draw()
  }catch(e){
    pause()
    $('mcError').textContent=e.message
  }
}
$('mcRamp').onclick=async()=>{
  pause()
  if(ramp){changeCell();return}
  const id=++request
  $('mcRamp').disabled=true
  $('mcPath').textContent='Solving local ramp…'
  try{
    const solved=await solveLocal({...localBody(f),traceCell:index},p)
    if(id!==request||!solved)return
    ramp=solved
    $('mcRamp').textContent='Return to snapshot'
    refresh(ramp.length-1)
  }catch(e){
    if(id===request)$('mcPath').textContent=e.message
  }finally{
    if(id===request)$('mcRamp').disabled=false
  }
}
for(const [id,globalView] of [['plot',false],['frameMap',true]]){
  $(id).addEventListener('click',e=>{
    if(e.target.hasAttribute(globalView?'data-cellid':'data-cell'))openPoint(globalView,e)
  })
}
$('mcWhole').onclick=()=>openPoint(true)
$('mcLocal').onclick=()=>openPoint(false)
$('mcClose').onclick=()=>modal.close()
modal.onclose=()=>{
  pause();request++
  const settings=panelSettings()
  if(Object.values(panelFields).some(id=>!$(id).checkValidity()||!$(id).value))applyPanelSettings(p.panel)
  else if(JSON.stringify(settings)!==JSON.stringify(p.panel)){
    if(p.coupled||pathSteps.length||pushWorker)calculate()
    else {p.panel=settings; if(m)drawField()}
  }
}
window.addEventListener('frame-step',()=>{if(modal.open&&whole&&!modal.classList.contains('plots'))refresh()})
cellId.onchange=()=>{if(cellId.value&&cellId.checkValidity())changeCell();else cellId.value=index+1}
point.onchange=$('mcSettings').onchange=()=>{pause();refresh()}
$('mcPlay').onclick=()=>{
  if(timerId){pause();return}
  if(+time.value===+time.max)seek(0)
  $('mcPlay').textContent='Pause'
  timerId=setInterval(()=>{
    seek(+time.value+1)
    if(+time.value>=+time.max)pause()
  },350)
}
function seek(i){
  time.value=i
  if(whole)selectStep(i,index)
  draw()
}
time.oninput=()=>{pause();seek(+time.value)}
$('mcMetric').onchange=$('mcModel').onchange=()=>draw()
const num=(v,n=2)=>Number.isFinite(v)?fmt(v,n):'—'
const steelText=(v,layer)=>!layer.ratio?'—':Math.abs(v)>=p.fy-1e-7?`<strong>${num(v,1)}</strong>`:num(v,1)
function draw(){
  const i=+time.value,rows=results[i],{strain,factor}=steps[i]
  const d=rows[0].native,active=rows.find(r=>r.key===p.coupled)||rows[0]
  $('mcFactor').textContent=fmt(100*factor,1)+'%'+(whole?' · '+fmt(pathSteps[i].base,1)+' kN':'')
  const labels=['εx','εy','γxy','ε₁','ε₂']
  $('mcStrain').textContent=[...strain,d.high,d.low].map((v,j)=>labels[j]+' '+fmt(v*1000,3)).join('  ·  ')+
    ' ‰   |   '+(methods[p.coupled]||'Frame')+' '+(Math.max(input.steel_x.ratio?Math.abs(active.sx):0,input.steel_y.ratio?Math.abs(active.sy):0)>=p.fy?'steel yielded':'steel below yield')+' · '+(atPeak(d)?'compression peak reached':'below compression peak')
  table('mcTable',['Model','σx','σy','τxy','fc₁','fc₂','σsx','σsy','w'],
    rows.map((r,j)=>[`<span style="color:${colors[j]}">●</span> ${(methods[r.key]||'Frame')+(r.key===(p.coupled||'frame')?' ✓':'')}`,
      ...r.stress.map(v=>num(v)),num(r.f1),num(r.f2),steelText(r.sx,input.steel_x),steelText(r.sy,input.steel_y),num(r.width,3)]))
  if(steps.length>1)chart(i)
  const state=rows.find(r=>r.key===$('mcModel').value)
  const c=state.crack
  $('mcCrack').innerHTML=c?`w ${num(state.width,4)} mm · line ${num((state.angle*180/Math.PI+90)%180,1)}° · τ ${num(c.crack_shear_mpa)}${state.shear?' / limit '+num(state.shear):''} · σn ${num(c.crack_normal_mpa)} MPa<br>Steel at crack X ${steelText(c.crack_steel_x_mpa,input.steel_x)} · Y ${steelText(c.crack_steel_y_mpa,input.steel_y)} MPa`:'No positive crack width'
  $('mcMohr').innerHTML=mohr('Strain · ‰  (γ/2)',strain[0]*1000,strain[1]*1000,strain[2]*500)+
    mohr('Total stress · MPa',...state.stress)+(c?mohr('At crack · MPa',c.fx_mpa,c.fy_mpa,c.vxy_mpa):
    mohr('Concrete · MPa',state.stress[0]-input.steel_x.ratio*state.sx,state.stress[1]-input.steel_y.ratio*state.sy,state.stress[2]))
}
function mohr(title,x,y,t){
  const a=(x+y)/2,r=Math.hypot((x-y)/2,t),s=53/Math.max(r,Math.abs(a)*.5,1e-9)
  const X=v=>130+(v-a)*s
  return `<svg viewBox="0 0 260 168" role="img" aria-label="${title}">
  <text x="130" y="15" text-anchor="middle">${title}</text>
  <path d="M10 86H250 M${X(0)} 24V146" stroke="var(--rule)"/>
  <circle cx="130" cy="86" r="${r*s}" fill="none" stroke="var(--teal)" stroke-width="2"/>
  <path d="M${X(x)} ${86-t*s}L${X(y)} ${86+t*s}" stroke="var(--column)"/>
  <circle cx="${X(x)}" cy="${86-t*s}" r="3" fill="var(--beam)"/>
  <text x="130" y="161" text-anchor="middle">min ${num(a-r,3)} · max ${num(a+r,3)}</text></svg>`
}
function chart(i){
  const read=metrics[$('mcMetric').value]
  const series=results[0].map((_,j)=>results.map(row=>read(row[j])))
  const values=series.flat().filter(Number.isFinite)
  if(!values.length){$('mcChart').textContent='No reinforcement in this direction';return}
  const lo=Math.min(0,...values),hi=Math.max(0,...values)||(!lo?1:0)
  const x=k=>75+700*steps[k].factor/(steps.at(-1).factor||1),y=v=>14+92*(hi-v)/(hi-lo)
  let html=''
  for(const v of new Set([hi,0,lo])){
    if(v===0&&lo<0&&hi>0&&Math.min(-lo,hi)<.16*(hi-lo))continue
    html+=`<path d="M70 ${y(v)}H782" stroke="var(--rule)"/><text x="64" y="${y(v)+4}" text-anchor="end">${num(v,hi-lo<1?3:1)}</text>`
  }
  for(let k=0;k<=4;k++)html+=`<text x="${75+175*k}" y="128" text-anchor="middle">${num(25*k*steps.at(-1).factor,1)}%</text>`
  html+=`<path d="M${x(i)} 6V110" stroke="var(--muted)" stroke-dasharray="3 3"/>`
  series.forEach((vs,j)=>{
    if(!vs.every(Number.isFinite))return
    html+=`<polyline points="${vs.map((v,k)=>x(k)+','+y(v)).join(' ')}" fill="none" stroke="${colors[j]}" stroke-width="${j?1.8:3}" ${j?'':'stroke-dasharray="6 3"'}/><circle cx="${x(i)}" cy="${y(vs[i])}" r="3" fill="${colors[j]}"/>`
  })
  $('mcChart').innerHTML=`<svg viewBox="0 0 810 135" aria-label="Response versus load factor">${html}</svg>`
}
