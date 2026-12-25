const aside=document.querySelector('aside')
let frameIndex=seed.index
function showInputs(show){
  aside.hidden=!show
  for(const id of ['open','save','json'])$(id).hidden=!show
  $('restoreFrame').hidden=!show&&!!request?.frame
  document.querySelector('main').classList.toggle('curvesOnly',!show)
  $('panelEdit').textContent=show?'Hide inputs':'Panel inputs'
}
function describeSource(response){
  const isFrame=request.frame&&response
  $('cursor').hidden=$('peak').hidden=isFrame&&seed.steps===1
  $('restoreFrame').hidden=aside.hidden&&!!request.frame
  $('measure').hidden=!!request.frame
  $('csv').hidden=!response
  $('horizontal').options[0].textContent=isFrame?'Load factor':'Control strain'
  $('origin').textContent=isFrame?
    (seed.steps===1?'Single state. Use Replay local ramp in the inspector for a curve. ':seed.steps+' solved states. ')+
    'Four material responses at the recorded strains. '+seed.basis:
    request.frame?'Independent panel study using this point’s reinforcement and materials. Sensitivity uses a pure shear path. Interaction uses axial stress and shear.':'Independent panel calculation. Frame results are unchanged.'
  if(isFrame)$('title').textContent='Frame strain history'
  for(const axis of ['x','y']){
    const absent=!request.panel['steel_'+axis].ratio
    const option=$('metric').querySelector('[value=steel_'+axis+'_mpa]')
    option.disabled=absent
    if(absent&&option.selected)$('metric').value='crack_mm'
  }
}
function restoreFrame(){
  revision++
  $('form').reset()
  loadPanel(seed.panel,seed.name)
  $('model').value='all'
  updateMethodInfo()
  setMode()
  vector('initial',[0,0,0])
  request={mode:'response',model:'all',method:'newton',vector:[0,0,1],initial:[0,0,0],
    control:'gxy',limit:18,panel:seed.panel,frame:true}
  result=seed.results
  abscissa='load_factor'
  $('horizontal').value=''
  $('context').textContent=seed.name
  $('metric').value='crack_mm'
  $('status').textContent='Frame strains loaded'
  $('csv').disabled=$('json').disabled=$('assumptions').hidden=false
  $('legend').replaceChildren()
  for(const row of result){
    const tag=document.createElement('span')
    tag.className=row.model
    tag.textContent=labels[row.model]
    $('legend').append(tag)
  }
  notice()
  showInputs(false)
  studyView.reset()
  $('studyModel').value=seed.model
}
$('panelEdit').onclick=()=>showInputs(aside.hidden)
$('restoreFrame').onclick=restoreFrame
$('open').addEventListener('click',()=>showInputs(true))
if(seed.dark){
  document.body.classList.add('dark')
  Object.assign(colors,{mcft1987:'#ffab73',mcft2014:'#51d9c5',cmm:'#b7a3fa',csfm:'#6bc6ff'})
}
initialPanel=pv20
restoreFrame()
