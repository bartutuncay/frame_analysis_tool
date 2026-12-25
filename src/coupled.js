// CSFM has a finite strength jump at zero transverse tension. In the
// coupled analysis ramp that jump over the first 10 microstrain.
function solverPanel(input,key){
  const panel=Materials.panel(input,key)
  if(key!=='csfm')return panel
  const evaluate=panel.evaluate
  panel.evaluate=(strain,h)=>{
    const d=evaluate(strain,h)
    if(d.e1>0&&d.e1<1e-5&&d.e2<0){
      const delta=d.f2*((1.2+55*d.e1)/(1+.2*d.e1/1e-5+55*d.e1)-1)
      const c=Math.cos(d.angle),s=Math.sin(d.angle)
      d.f2+=delta
      d.stress[0]+=delta*s*s
      d.stress[1]+=delta*c*c
      d.stress[2]-=delta*c*s
    }
    return d
  }
  return panel
}
// Keep trial evaluations pure. Only report() advances plastic history.
function makePanelPoint(cell,p){
  const input=panelInput(cell,p,p.panel)
  const panel=solverPanel(input,p.coupled)
  const history=Array.from({length:4},()=>[0,0])
  function response(ex,ey,g,q,tangent,collect){
    const e=[ex,ey,g],h=history[q]
    const d=panel.evaluate(e,h)
    const [sx,sy,tau]=d.stress
    if(tangent){
      // Numerical material Jacobian in (ex,ey,engineering shear).
      const a=[]
      for(let j=0;j<3;j++){
        const step=1e-9+Math.abs(e[j])*1e-6
        const v=e.slice()
        v[j]+=step
        const r=panel.evaluate(v,h).stress
        if(Math.abs(d.e1)<2e-9||Math.abs(d.e2)<2e-9){
          v[j]-=2*step
          const l=panel.evaluate(v,h).stress
          for(let i=0;i<3;i++)a.push((r[i]-l[i])/(2*step))
        }else for(let i=0;i<3;i++)a.push((r[i]-d.stress[i])/step)
      }
      const [xx,yx,gx,xy,yy,gy,xg,yg,gg]=a
      return {sx,sy,tau,xx,yx,gx,xy,yy,gy,xg,yg,gg}
    }
    if(!collect)return {sx,sy,tau}
    const steelX=input.steel_x.ratio?d.sx:0,steelY=input.steel_y.ratio?d.sy:0
    return {sx,sy,tau,ex,ey,g,high:d.e1,low:d.e2,angle:d.angle+Math.PI/2,
      capacity:-panel.evaluate([Math.max(0,d.e1),-panel.peak,0]).f2,compression:Math.max(0,-d.f2),steelX,steelY,plastic:d.plastic,
      stresses:cell.layers.map(({bar,horizontal})=>({bar,s:horizontal?steelX:steelY,e:horizontal?ex:ey})),
      yieldRatio:Math.max(Math.abs(steelX),Math.abs(steelY))/p.fy}
  }
  return {response,commit(){cell.samples.forEach((d,i)=>history[i]=d.plastic)}}
}
// Equivalent element end actions. Integrate Bᵀσ on nodes of the
// member's first face, excluding the adjacent joint block.
function endActions(cells,members){
  const ends=members.map(()=>[0,0,0])
  for(const cell of cells){
    if(!cell.firstFace)continue
    const beam=cell.kind==='beam',end=ends[cell.id]
    const {quadrature,volume}=cell.rule
    for(let q=0;q<4;q++){
      const {X,Y,G}=quadrature[q],{sx,sy,tau}=cell.samples[q]
      for(const i of beam?[0,3]:[0,1]){
        const fx=volume*(X[2*i]*sx+G[2*i]*tau)/1000
        const fy=volume*(Y[2*i+1]*sy+G[2*i+1]*tau)/1000
        const a=members[cell.id].A
        end[0]+=fx
        end[1]+=fy
        end[2]+=beam?-(cell.y/1000+(i?cell.h/1000:0)-a.y)*fx:
          (cell.x/1000+(i?cell.w/1000:0)-a.x)*fy
      }
    }
  }
  return ends
}
