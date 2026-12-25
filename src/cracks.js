// Width depends only on current strain and the concrete/spacing inputs.
// The steel history does not enter either width expression in MembCheck.
const crackCache=new WeakMap()
function predictionKey(p,choice){
  return choice||p.coupled||'mcft2014'
}
function widthField(cells,trace,p,key){
  const owner=trace||cells
  const hash=JSON.stringify([key,p.fc,p.E,p.fct,p.panel])
  const cached=crackCache.get(owner)
  if(cached?.hash===hash)return cached
  // One panel is sufficient because the width laws do not use rho.
  const law=Materials.panel(panelInput(cells[0],p,p.panel),key)
  const widths=new Float64Array(cells.length),angles=new Float64Array(cells.length)
  const points=new Uint8Array(cells.length)
  let peak=0,count=0
  for(let i=0;i<cells.length;i++){
    for(let j=0;j<4;j++){
      const k=12*i+3*j,d=trace?null:cells[i].samples[j]
      const s=law.evaluate(trace?[trace[k],trace[k+1],trace[k+2]]:[d.ex,d.ey,d.g])
      if(s.width>widths[i]){
        widths[i]=s.width
        angles[i]=(s.angle+Math.PI/2)%Math.PI
        points[i]=j
      }
    }
    if(widths[i]>0)count++
    if(widths[i]>widths[peak])peak=i
  }
  const field={hash,key,widths,angles,points,peak,count,max:widths[peak]}
  crackCache.set(owner,field)
  return field
}
