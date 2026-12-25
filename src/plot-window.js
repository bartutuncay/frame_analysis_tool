// The separate document keeps the original panel controls and studies
// isolated. Transfer a frozen copy of the current strain path.
function openPlots(){
  if(modal.classList.contains('plots'))return
  pause()
  const snapshot={
    index:+time.value,steps:steps.length,panel:input,model:$('mcModel').value,
    dark:document.body.classList.contains('dark'),
    name:$('mcPlace').textContent+' · cell '+(index+1)+' · Gauss '+(point.selectedIndex+1),
    basis:$('mcPath').textContent+(p.coupled==='csfm'?' · regularized CSFM replay':''),
    results:Object.keys(methods).map(key=>({
      model:key,control:'gxy',stop:'frame',
      rows:results.map((group,i)=>{
        const d=group.find(r=>r.key===key)
        return {
          load_factor:steps[i].factor,
          ex_mm_m:d.strain[0]*1000,ey_mm_m:d.strain[1]*1000,gxy_mm_m:d.strain[2]*1000,
          e1_mm_m:d.e1*1000,e2_mm_m:d.e2*1000,
          fx_mpa:d.stress[0],fy_mpa:d.stress[1],vxy_mpa:d.stress[2],
          steel_x_mpa:input.steel_x.ratio?d.sx:null,steel_y_mpa:input.steel_y.ratio?d.sy:null,
          f1_mpa:d.f1,f2_mpa:d.f2,angle_deg:d.angle*180/Math.PI,
          crack_mm:d.width,shear_limit_mpa:d.shear
        }
      })
    }))
  }
  switchInspector(true)
  const frame=document.createElement('iframe')
  frame.setAttribute('sandbox','allow-scripts allow-downloads allow-forms')
  frame.title='MembCheck response and parameter plots'
  frame.srcdoc=panelDocument.replace('/*FRAME_DATA*/',()=>JSON.stringify(snapshot).replaceAll('<','\\u003c'))
  $('plotHost').replaceChildren(frame)
}
$('mcExplore').onclick=openPlots
function switchInspector(plots){
  modal.classList.toggle('plots',plots)
  $('pointHost').hidden=plots
  $('plotHost').hidden=!plots
  for(const id of ['mcExplore','plotBack']){
    const selected=(id==='mcExplore')===plots
    $(id).classList.toggle('active',selected)
    $(id).setAttribute('aria-pressed',String(selected))
  }
  if(!plots)$('plotHost').replaceChildren()
  modal.scrollTop=0
}
$('plotBack').onclick=()=>{switchInspector(false);if(whole)refresh()}
modal.addEventListener('close',()=>switchInspector(false))
