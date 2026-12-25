import {readFile,writeFile} from 'node:fs/promises'
const file = path=>new URL(path,import.meta.url)
const read = async path=>(await readFile(file(path),'utf8')).replace(/\r\n/g,'\n')
const [frame,css,dialog,notice,materials,crack,replay,ui,coupled,compare,sensitivity,study,style,samples]=await Promise.all([
  'src/frame.html','src/inspector.css','src/dialog.html','vendor/membcheck/NOTICE',
  'vendor/membcheck/materials.js','vendor/membcheck/crack.js','src/replay.js','src/inspector.js','src/coupled.js','src/compare.js','src/sensitivity.js','src/study.js','src/study.css','src/default-study.json'
].map(read))
const vendor=name=>read('vendor/membcheck/'+name)
const [page,panelStyle,panelCSS,pv,solver,local,studies,diagrams,app,studyView,adapter,plotWindow,widths,crackView]=await Promise.all([
  ...['index.html','style.css'].map(vendor),read('src/panel.css'),...['pv20.json','solver.js','local.js','studies.js','diagrams.js','app.js','study-view.js'].map(vendor),
  read('src/panel-adapter.js'),read('src/plot-window.js'),read('src/cracks.js'),read('src/crack-view.js')
])
const modules=['const seed=/*FRAME_DATA*/; const pv20='+pv,local,crack,studies,diagrams,app,studyView,adapter]
const panelPage=page.replace(/<script defer src="[^"]+"><\/script>/g,'')
  .replace('<link rel="stylesheet" href="/style.css">',()=>'<style>'+panelStyle+panelCSS+'</style>')
  .replace('</body>',()=>['<script id="engine">',materials,solver,'</script>',...modules.map(s=>'<script>\n'+s+'\n</script>'),'</body>'].join('\n'))
const panelSource='const panelDocument='+JSON.stringify(panelPage).replaceAll('<','\\u003c')+';'
const scripts=['<script>','(()=>{',compare,ui,panelSource,plotWindow,'const sampleStudy='+samples,study,'})();','</script>']
const kernel=['/* '+notice+' */',materials,crack,replay,coupled,sensitivity,widths].join('\n')
const html=frame.replace('// CRACK_VIEW',()=>crackView).replace('<script id="solver">', ()=>dialog+'\n<script id="solver">\n"use strict";\n'+kernel+'\n').replace('</style>',()=>css+style+'\n</style>').replace('</body>',()=>[...scripts,'</body>'].join('\n'))
if(process.argv.includes('--check')){
  if(html!==await read('docs/index.html')) throw Error('Rebuild docs/index.html')
}else await writeFile(file('docs/index.html'),html)
