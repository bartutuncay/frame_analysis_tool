import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'

const read=path=>readFileSync(new URL(path,import.meta.url),'utf8')
const solver=read('src/frame.html').split('<script id="solver">')[1].split('</script>')[0]
const api=Function([solver,read('vendor/membcheck/materials.js'),read('vendor/membcheck/crack.js'),
  read('src/replay.js'),read('src/coupled.js'),read('src/sensitivity.js'),read('src/cracks.js'),'return {direction,defaults,continuum,material,membrane,memberBody,panelInput,replayPanel,Materials,solverPanel,makePanelPoint,sensitivityRun,widthField,predictionKey}'].join('\n'))()
const {p,f}=api.direction(api.defaults,'X')
const settings={x:150,y:150,aggregate:19,bond:100}
const close=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<tol,a+' differs from '+b)

test('layer fractions, absence of Y steel, engineering shear and history reset',()=>{
  const layers=[.005,.008].map(rho=>({horizontal:true,rho,bar:{rho:.02}}))
  const input=api.panelInput({layers},p,settings)
  close(input.steel_x.ratio,.013)
  assert.equal(input.steel_y.ratio,0)
  const steps=[[0,0,.002],[.004,0,.001],[.002,0,.001]].map(strain=>({strain}))
  const results=api.replayPanel(input,steps)
  assert.equal(results[0].length,4)
  for(const [j,row] of results[0].entries()){
    close(row.e1,.001)
    close(row.e2,-.001)
    const panel=api.Materials.panel(input,row.key)
    let plastic
    for(const [i,{strain}] of steps.entries()){
      const ref=panel.evaluate(strain,plastic)
      assert.deepEqual(results[i][j].stress,ref.stress)
      plastic=ref.plastic
    }
  }
  assert.notEqual(results[2][0].sx,api.replayPanel(input,[steps[2]])[0][0].sx)
  assert.deepEqual(api.replayPanel(input,steps),results)
})

test('joint, beam and column ramps reproduce the direct strain solution',()=>{
  for(const body of [f.nodes[4],... [true,false].map(beam=>api.memberBody(f.members.find(m=>m.beam===beam),p))]){
    const direct=api.membrane(body,p)
    const traceCell=Math.floor(direct.cells.length/2)
    const path=api.membrane({...body,traceCell},p)
    assert.equal(path.length,21)
    direct.cells[traceCell].samples.forEach(({ex,ey,g},q)=>{
      ;[ex,ey,g].forEach((v,k)=>close(v,path.at(-1).points[q][k],1e-7))
    })
  }
})

test('reconstructed shear and peak steel match every reported cell at each load',()=>{
  let cells,count=0
  api.continuum(p,{depth:3,max:1,steps:3,sign:1},s=>{
    if(s.kind==='mesh'){cells=s.geom;return}
    if(s.kind!=='step')return
    count++
    assert.equal(s.trace.length,cells.length*12)
    cells.forEach((cell,i)=>{
      let tau=0,steel=0
      for(let q=0;q<4;q++){
        const k=12*i+3*q
        const d=api.material(...s.trace.subarray(k,k+3),cell,p,false)
        tau+=d.tau/4
        steel=Math.max(steel,d.yieldRatio)
      }
      close(tau,s.data[6*i+3],1e-5)
      close(steel,s.data[6*i+1])
    })
  })
  assert.ok(count>=4)
})

test('coupled point tangent, trial isolation, and committed MCFT unloading',()=>{
  const cell={layers:[true,false].map(horizontal=>({horizontal,bar:{},rho:.02}))}
  const e=[.00043,-.00073,.0013]
  for(const coupled of ['mcft1987','mcft2014','cmm','csfm']){
    const model={...p,panel:settings,coupled}
    const law=api.makePanelPoint(cell,model)
    const evaluate=v=>law.response(...v,0,false,true)
    const d=law.response(...e,0,true,false)
    const ref=api.Materials.panel(api.panelInput(cell,p,settings),coupled).evaluate(e)
    for(const [i,name] of ['sx','sy','tau'].entries()){
      close(d[name],ref.stress[i])
      for(let j=0;j<3;j++){
        const a=e.slice(),b=e.slice()
        a[j]+=1e-8
        b[j]-=1e-8
        const fd=(evaluate(a)[name]-evaluate(b)[name])/2e-8
        close(d['xyg'[i]+'xyg'[j]],fd,.1)
      }
    }
    const unloading=[.002,0,0],before=evaluate(unloading).steelX
    cell.samples=[evaluate([.004,0,0])]
    close(evaluate(unloading).steelX,before)
    law.commit()
    if(coupled.startsWith('mcft'))close(evaluate(unloading).steelX,100)
  }
})

test('CSFM transition is continuous and recovers the upstream response at 10 microstrain',()=>{
  const input=api.panelInput({layers:[]},p,settings)
  const response=api.solverPanel(input,'csfm')
  const f=x=>response.evaluate([x,-.001,0]).f2
  close(f(0),f(1e-14))
  for(const e of [1e-5,.00025])close(f(e),api.Materials.panel(input,'csfm').evaluate([e,-.001,0]).f2)
})

test('each law redistributes forces while maintaining storey equilibrium and replay parity',()=>{
  const shifts=[],forces=[]
  for(const coupled of ['','mcft1987','mcft2014','cmm','csfm']){
    let cells,last
    const histories=new Map()
    api.continuum({...p,coupled,panel:settings},{max:1,steps:4,depth:3,sign:1},s=>{
      if(s.kind==='mesh'){cells=s.geom;return}
      if(s.kind!=='step')return
      assert.ok(s.error<1.01e-6)
      const base=f.members.flatMap((m,i)=>!m.beam&&m.A.y===0?[s.ends[i]]:[])
      close(-base.reduce((a,b)=>a+b[0],0),s.base,.002)
      close(base.reduce((a,b)=>a+b[1],0),p.weight*p.levels,.002)
      if(coupled){
        for(const kind of ['joint','beam','column']){
          const i=cells.findIndex(c=>c.kind===kind)
          if(!histories.has(i))histories.set(i,[[],[],[],[]])
          let shear=0
          for(let q=0;q<4;q++){
            const k=12*i+3*q
            const h=histories.get(i)[q]
            h.push({strain:Array.from(s.trace.subarray(k,k+3))})
            const replay=api.replayPanel(api.panelInput(cells[i],p,settings),h,coupled)
            shear+=replay.at(-1).find(d=>d.key===coupled).stress[2]/4
          }
          close(shear,s.data[6*i+3],1e-5)
        }
      }
      last=s
    })
    close(last.factor,1)
    shifts.push(last.shift)
    forces.push(last.ends[0][0])
  }
  assert.equal(new Set(shifts.map(x=>x.toFixed(4))).size,5)
  assert.equal(new Set(forces.map(x=>x.toFixed(4))).size,5)
})

test('default sensitivity sweep separates mesh from load step and preserves bracketing',()=>{
  const {results,full}=JSON.parse(read('src/default-study.json'))
  assert.equal(results.length,25)
  for(const model of ['frame','mcft1987','mcft2014','cmm','csfm']){
    const rows=results.filter(r=>r.model===model)
    assert.deepEqual(rows.map(r=>[r.depth,r.steps]),[[4,20],[3,20],[4,40],[4,80],[6,20]])
    for(const r of rows){
      assert.ok(r.yield[0]<r.yield[1])
      close(r.last,r.yield[1])
      assert.ok(r.point&&r.residual<1.01e-6)
      assert.equal(r.status,'onset')
    }
  }
  assert.ok(full.every(r=>r.status==='stopped'&&r.last<r.max))
  assert.ok(full[0].longitudinal[0]>full[0].yield[1])
  assert.equal(full[2].longitudinal,undefined)
})

test('live CMM first link event and fixed-strain projection reproduce the saved diagnosis',()=>{
  const {input,results}=JSON.parse(read('src/default-study.json'))
  const r=api.sensitivityRun({...input,coupled:'cmm'},{max:5,depth:4,steps:20,sign:1,early:true})
  const expected=results.find(r=>r.model==='cmm')
  assert.deepEqual(r.yield,expected.yield)
  assert.equal(r.point.bar,'Beam links')
  assert.equal(r.point.axis,'Y')
  close(r.point.e,expected.point.e,1e-10)
  close(r.point.elastic,200000*r.point.e)
  close(r.point.cmm,input.fy)
  assert.ok(r.point.csfm<input.fy&&r.point.projection>2)
  assert.equal(r.longitudinal,undefined)
  const short=api.sensitivityRun({...input,coupled:'cmm'},{max:1,depth:4,steps:4,sign:1,early:true})
  assert.equal(short.status,'complete')
  assert.equal(short.yield,undefined)
  close(short.shift,r.shift,.001)
})

test('opening thresholds, projection, units and width-cache invalidation',()=>{
  const params={...p,panel:{...settings,x:100,y:200}}
  const sample=(ex,ey,g=0)=>({ex,ey,g})
  const cells=[{layers:[],samples:[sample(-.001,-.001),sample(.00001,0),sample(0,.001),sample(.001,0)]}]
  const point=api.panelInput(cells[0],p,params.panel)
  assert.equal(api.predictionKey(params),'mcft2014')
  assert.equal(api.predictionKey({...params,coupled:'cmm'}),'cmm')
  assert.equal(api.predictionKey({...params,coupled:'cmm'},'mcft1987'),'mcft1987')
  for(const model of ['mcft1987','mcft2014','cmm','csfm']){
    const law=api.Materials.panel(point,model)
    const a=api.widthField(cells,null,params,model)
    const expected=model.startsWith('mcft')?200*(.001-law.cracking):.67*200*.001
    close(a.max,expected)
    assert.equal(a.points[0],2)
    close(a.angles[0],0)
    assert.equal(a.count,1)
    assert.equal(a,api.widthField(cells,null,params,model))
    const wider=api.widthField(cells,null,{...params,panel:{...params.panel,y:400}},model)
    close(wider.max,expected*2)
    const zero=api.widthField(cells,new Float64Array(12),params,model)
    assert.equal(zero.max,0)
    assert.equal(zero.count,0)
  }
})

test('whole-frame width maxima and crack directions match point replay at each accepted step',()=>{
  const params={...p,panel:settings}
  let cells,paths
  api.continuum(params,{max:1,steps:3,depth:3,sign:-1},r=>{
    if(r.kind==='mesh'){cells=r.geom;paths=[];return}
    if(r.kind!=='step')return
    paths.push(r.trace)
    for(const key of ['mcft1987','mcft2014','cmm','csfm']){
      const map=api.widthField(cells,r.trace,params,key)
      close(map.max,Math.max(...map.widths))
      const i=map.peak,q=map.points[i],k=i*12+q*3
      const input=api.panelInput(cells[i],p,settings)
      const steps=paths.map(t=>({strain:Array.from(t.slice(k,k+3))}))
      const d=api.replayPanel(input,steps).at(-1).find(d=>d.key===key)
      close(map.max,d.width)
      if(d.width>0)close(Math.cos(map.angles[i]-d.angle),0)
    }
  })
  assert.ok(paths.length>=4)
})
