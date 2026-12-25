// Collect only accepted states. Preserve the same continuation and
// event refinement as the full-field solve.
function firstPoint(cell,d,q,p){
  let k=0
  d.stresses.forEach((s,i)=>{if(Math.abs(s.s)>Math.abs(d.stresses[k].s))k=i})
  const {horizontal,bar}=cell.layers[k]
  const rho=cell.layers.reduce((a,l)=>a+(l.horizontal===horizontal?l.rho:0),0)
  const {e,s}=d.stresses[k]
  const item={kind:cell.kind,id:cell.id,q:q+1,bar:bar.name,axis:horizontal?'X':'Y',rho,e,s,
    x:cell.x+cell.w*(.5+(q<2?-1:1)/Math.sqrt(12)),
    y:cell.y+cell.h*(.5+(q%2?1:-1)/Math.sqrt(12)),
    elastic:200000*e,ex:d.ex,ey:d.ey,g:d.g}
  if(p.coupled==='cmm'||p.coupled==='csfm'){
    const input=panelInput(cell,p,p.panel)
    const a=horizontal?'sx':'sy',strain=[d.ex,d.ey,d.g]
    for(const key of ['cmm','csfm'])item[key]=Materials.panel(input,key).evaluate(strain)[a]
    const angle=.5*Math.atan2(d.g,d.ex-d.ey)
    const c=Math.abs(Math.cos(angle)),t=Math.abs(Math.sin(angle))
    const L=1/(c/p.panel.x+t/p.panel.y)
    item.projection=L/(Math.max(1e-12,horizontal?c:t)*(horizontal?p.panel.x:p.panel.y))
  }
  return item
}
function sensitivityRun(p,options,progress=()=>{}){
  const run={model:p.coupled||'frame',depth:options.depth,steps:options.steps,
    max:options.max,sign:options.sign,last:null,count:0,status:'complete',residual:0}
  const enough={}
  try{
    continuum(p,options,r=>{
      if(r.kind==='mesh'){run.cells=r.geom.length;return}
      if(r.kind!=='step')return
      const interval=[run.last??0,r.factor]
      run.count++
      run.last=r.factor
      run.residual=Math.max(run.residual,r.error)
      if(Math.abs(r.factor-1)<1e-8)run.shift=r.shift
      if(!run.yield&&r.yielded){
        run.yield=interval
        run.point=r.first
        run.base=r.base
        run.points=r.yielded
      }
      if(!run.longitudinal&&r.longYield)run.longitudinal=interval
      if(!run.strain&&r.maxSteelStrain>=p.fy/200000)run.strain=interval
      if(!run.peak&&r.peak)run.peak=interval
      progress(r.factor)
      if(options.early&&run.yield&&r.factor>=1&&r.factor<options.max)throw enough
    })
  }catch(e){
    if(e===enough)run.status='onset'
    else {run.status='stopped';run.reason=e.message}
  }
  return run
}
