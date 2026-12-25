const methods = {mcft1987:'MCFT 1987',mcft2014:'MCFT 2014',cmm:'CMM',csfm:'CSFM'}
function panelInput(cell,p,settings){
  function layer(axis){
    const ratio=cell.layers.reduce((sum,l)=>sum+(!!l.horizontal===axis?l.rho:0),0)
    return {ratio,yield_mpa:p.fy}
  }
  return Materials.normalize({
    concrete:{strength_mpa:p.fc,peak_strain:2*p.fc/(1000*p.E),tensile_strength_mpa:p.fct||null,
      aggregate_mm:settings.aggregate,bond_parameter_mm:settings.bond},
    steel_x:layer(true),steel_y:layer(false),
    crack_spacing_x_mm:settings.x,crack_spacing_y_mm:settings.y
  })
}
// Strain control. Each point and each model has its own plastic history.
function replayPanel(input,steps,active){
  const panels=Object.keys(methods).map(key=>({key,panel:key===active?solverPanel(input,key):Materials.panel(input,key)}))
  return steps.map(({strain})=>panels.map(model=>{
    const d=model.panel.evaluate(strain,model.history)
    model.history=d.plastic
    const crack=crackState({
      crack_mm:d.width, angle_deg:d.angle*180/Math.PI,f1_mpa:d.f1,
      fx_mpa:d.stress[0],fy_mpa:d.stress[1],vxy_mpa:d.stress[2],
      steel_x_mpa:d.sx,steel_y_mpa:d.sy
    },input,model.key)
    return {...d,key:model.key,crack}
  }))
}
