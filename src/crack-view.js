const crackPalette=['#eff5f4','#93c5cc','#4b8fa3','#de802d','#9e2247']
function crackModel(globalView){
  return predictionKey(p,$(globalView?'globalWidthLaw':'localWidthLaw').value)
}
function openingMap(globalView,r){
  return globalView?widthField(meshCells,r.trace,p,crackModel(true)):widthField(m.cells,null,p,crackModel(false))
}
function crackDescription(a,i){
  const w=a.widths[i]
  return methods[a.key]+' · '+(w>0?'w '+fmt(w,4)+' mm · line '+fmt(a.angles[i]*180/Math.PI,1)+'° · Gauss '+(a.points[i]+1):'no predicted opening')
}
function crackCaption(a){
  return methods[a.key]+(p.coupled===a.key?' · coupled':' · strain replay')+' · max '+fmt(a.max,4)+' mm · '+a.count+' cells with w > 0'
}
function crackHistory(i){
  const history=pathSteps.map(r=>openingMap(true,r).max)
  const high=Math.max(...history),start=history.findIndex(v=>v>0)
  const x=k=>53+243*pathSteps[k].factor/(pathSteps.at(-1).factor||1)
  const y=v=>121-96*v/(high||1)
  let g=txt(9,12,'Peak w · mm','start')
  for(const f of [0,.5,1]){
    const v=high*f
    if(!high&&f)continue
    g+=line(53,y(v),296,y(v),'var(--rule)')+txt(49,y(v)+4,fmt(v,3),'end')
  }
  g+=txt(53,141,'0%')+txt(296,141,fmt(pathSteps.at(-1).factor*100,1)+'% E','end')
  g+=`<polyline points="${history.map((v,k)=>x(k)+','+y(v)).join(' ')}" fill="none" stroke="var(--teal)" stroke-width="2"/>`
  history.forEach((v,k)=>{
    g+=`<circle data-step="${k}" cx="${x(k)}" cy="${y(v)}" r="${k===i?5:3}" fill="${k===i?'var(--orange)':'var(--teal)'}"><title>${fmt(pathSteps[k].factor*100,1)}% E · ${fmt(v,4)} mm</title></circle>`
  })
  $('openingCurve').innerHTML=svg(322,150,g,'Maximum predicted opening over the accepted load path')
  $('openingNote').textContent=start<0?'No positive width in this path.':
    'First positive width at '+(start===0?'gravity':fmt(100*pathSteps[start].factor,2)+'% E')+'. '+(crackModel(true).startsWith('mcft')?'MCFT uses strain above its cracking threshold.':'Stabilized field estimate for any positive principal strain.')
}
for(const [id,redraw] of [['localWidthLaw',drawField],['globalWidthLaw',renderPath]]){
  const select=$(id)
  for(const [k,v] of Object.entries(methods))select.add(new Option(v,k))
  select.onchange=redraw
}
