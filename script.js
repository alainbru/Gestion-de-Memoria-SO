
(function(){
const COLORS=['#3a7bd5','#2ecc71','#9b59b6','#e67e22','#1abc9c','#e74c3c','#00b894','#6c5ce7','#fd79a8','#0984e3','#00cec9','#e17055','#74b9ff','#a29bfe'];
const NAMES=['Chrome','Firefox','VS Code','Spotify','Slack','Discord','Photoshop','Excel','Word','MySQL','Docker','Zoom','Node.js','Redis','Nginx','Postman'];

class MemSim{
  constructor(total=8192){
    this.fixed=false;
    this.partitionCount=0;
    this.partitionSize=0;
    this.total=total;
    this.blocks=[{type:'free',size:total,id:null,color:null,name:null}];
    this.nextId=1;this.algo='firstFit';
    this.procs={};this.ci=0;this.logs=[];this.lastFreed=null;
  }
  col(){return COLORS[(this.ci++)%COLORS.length];}
  rname(){return NAMES[Math.floor(Math.random()*NAMES.length)];}
  log(msg,type='info'){
    this.logs.unshift({msg,type,t:new Date().toLocaleTimeString()});
    if(this.logs.length>80)this.logs.pop();
  }
  initBlocks(){
    if(this.fixed && this.partitionCount>0 && this.partitionSize>0){
      this.total=this.partitionCount*this.partitionSize;
      this.blocks=Array.from({length:this.partitionCount},()=>({type:'free',size:this.partitionSize,id:null,color:null,name:null}));
    }else{
      this.blocks=[{type:'free',size:this.total,id:null,color:null,name:null}];
    }
  }
  findHole(sz){
    let holes=this.blocks.map((b,i)=>b.type==='free'&&b.size>=sz?{i,sz:b.size}:null).filter(Boolean);
    if(!holes.length)return null;
    if(this.fixed)return holes[0];
    if(this.algo==='bestFit')return holes.reduce((a,b)=>b.sz<a.sz?b:a);
    if(this.algo==='worstFit')return holes.reduce((a,b)=>b.sz>a.sz?b:a);
    return holes[0];
  }
  add(size,name=null){
    if(size<1||size>this.total)return{ok:false,msg:'Tamaño inválido'};
    const h=this.findHole(size);
    if(!h){
      this.log(`Sin espacio para ${size} MB. ${this.fixed?'Partición no disponible.':'Fragmentación externa.'}`,'warn');
      return{ok:false,msg:'Sin hueco suficiente'};
    }
    const id=this.nextId++;const nm=name||this.rname();const color=this.col();
    this.procs[id]={name:nm,color};
    const b=this.blocks[h.i];
    if(this.fixed){
      const internal=b.size-size;
      b.type='process';b.id=id;b.color=color;b.name=nm;b.procSize=size;
      const pos=this.pos(h.i);
      this.log(`P${id} "${nm}" (${size} MB) → Partición ${h.i+1} [${pos.s}-${pos.e}]${internal?` · frag. interna ${internal} MB`:''}`,'add');
    }else if(b.size===size){
      b.type='process';b.id=id;b.color=color;b.name=nm;
      const pos=this.pos(h.i);
      this.log(`P${id} "${nm}" (${size} MB) → pos ${pos.s}-${pos.e}`,'add');
    }else{
      const rem=b.size-size;b.size=size;b.type='process';b.id=id;b.color=color;b.name=nm;this.blocks.splice(h.i+1,0,{type:'free',size:rem,id:null,color:null,name:null});
      const pos=this.pos(h.i);
      this.log(`P${id} "${nm}" (${size} MB) → pos ${pos.s}-${pos.e}`,'add');
    }
    this.lastFreed=null;return{ok:true,id,name:nm,size,color,idx:h.i};
  }
  remove(id){
    const i=this.blocks.findIndex(b=>b.type==='process'&&b.id===id);
    if(i<0)return{ok:false};
    const b=this.blocks[i];const sz=b.procSize||b.size;const nm=b.name;
    b.type='free';b.id=null;b.color=null;b.name=null;delete b.procSize;
    this.lastFreed=sz;delete this.procs[id];if(!this.fixed)this.coalesce();
    this.log(`P${id} "${nm}" (${sz} MB) eliminado`,'remove');
    return{ok:true,size:sz,id};
  }
  coalesce(){
    for(let i=0;i<this.blocks.length-1;){
      if(this.blocks[i].type==='free'&&this.blocks[i+1].type==='free'){
        this.blocks[i].size+=this.blocks[i+1].size;this.blocks.splice(i+1,1);
      }else i++;
    }
  }
  pos(bi){let s=0;for(let i=0;i<bi;i++)s+=this.blocks[i].size;return{s,e:s+this.blocks[bi].size-1};}
  free(){return this.blocks.filter(b=>b.type==='free').reduce((a,b)=>a+b.size,0);}
  used(){return this.blocks.filter(b=>b.type==='process').reduce((a,b)=>a+(b.procSize||b.size),0);}
  maxHole(){const h=this.blocks.filter(b=>b.type==='free');return h.length?Math.max(...h.map(b=>b.size)):0;}
  frag(){const f=this.free();if(!f)return 0;const m=this.maxHole();return m?Math.round((1-m/f)*100):100;}
  holes(){let pos=0,r=[];for(const b of this.blocks){if(b.type==='free')r.push({size:b.size,s:pos,e:pos+b.size-1});pos+=b.size;}return r;}
  activeProcs(){let pos=0,r=[];for(const b of this.blocks){if(b.type==='process')r.push({id:b.id,name:b.name,size:b.procSize||b.size,color:b.color,s:pos,e:pos+b.size-1});pos+=b.size;}return r;}
  reset(sz=null,fixed=false,count=0,size=0){
    if(fixed && count>0 && size>0){
      this.fixed=true;this.partitionCount=count;this.partitionSize=size;
    }else{
      this.fixed=false;this.partitionCount=0;this.partitionSize=0;
      if(sz) this.total=sz;
    }
    this.initBlocks();
    this.nextId=1;this.procs={};this.ci=0;this.lastFreed=null;this.logs=[];
    const msg=fixed?`Reiniciado en modo particionado: ${count}×${size} MB = ${this.total} MB libres.`:`Reiniciado. ${this.total} MB libres.`;
    this.log(msg,'info');
  }
}

let sim=new MemSim();
let selIdx=null,autoInt=null,autoSpeed=5000;

const memBar=document.getElementById('memoryBar');
const ruler=document.getElementById('ruler');
const procTB=document.getElementById('procTableBody');
const holesList=document.getElementById('holesList');
const logWrap=document.getElementById('logWrap');
const procIdRemove=document.getElementById('procIdRemove');
const fixedCountInput=document.getElementById('fixedCount');
const fixedSizeInput=document.getElementById('fixedSize');
const btnToggleFixed=document.getElementById('btnToggleFixed');
const toastEl=document.getElementById('toast');

function toast(msg){
  toastEl.textContent=msg;toastEl.style.opacity='1';
  clearTimeout(toastEl._t);toastEl._t=setTimeout(()=>toastEl.style.opacity='0',2400);
}

function renderBar(){
  memBar.innerHTML='';ruler.innerHTML='';
  sim.blocks.forEach((b,i)=>{
    const pct=(b.size/sim.total)*100;
    const d=document.createElement('div');
    d.className='mem-block'+(b.type==='process'?' process-block':' free-block');
    d.style.width=pct+'%';d.style.flexShrink='0';
    if(b.type==='process'){
      const usedSize=b.procSize||b.size;
      d.style.background=b.color;
      d.textContent=pct>2.5?`P${b.id}:${b.name}`:(pct>1.2?`P${b.id}`:'');
      d.title=`P${b.id} | ${b.name} | ${usedSize} MB${sim.fixed?` / ${b.size} MB partición`:''}`;
    }else{
      d.textContent=pct>2?`${b.size} MB`:'';
      d.title=`Hueco libre | ${b.size} MB`;
    }
    if(sim.fixed && i<sim.blocks.length-1){
      d.style.boxShadow='inset -1px 0 0 rgba(255,255,255,.16)';
    }
    if(i===selIdx)d.classList.add('selected');
    d.addEventListener('click',()=>{
      selIdx=selIdx===i?null:i;
      if(b.type==='process'){procIdRemove.value=b.id;toast(`P${b.id} "${b.name}" seleccionado`);}
      else if(b.type==='free'){document.getElementById('procSize').value=b.size;toast(`Hueco de ${b.size} MB seleccionado`);}
      renderBar();
    });
    memBar.appendChild(d);
  });
  const steps=[0,.25,.5,.75,1];
  steps.forEach(f=>{
    const s=document.createElement('span');
    s.textContent=Math.round(f*sim.total)+' MB';
    s.style.left=(f*100)+'%';ruler.appendChild(s);
  });
}

function renderTable(){
  const procs=sim.activeProcs();
  if(!procs.length){procTB.innerHTML='<tr><td colspan="6" style="color:var(--text3);text-align:center;padding:18px;">Sin procesos en memoria</td></tr>';updateDrop([]);return;}
  procTB.innerHTML=procs.map(p=>`
    <tr>
      <td><span class="color-dot" style="background:${p.color}"></span><strong>P${p.id}</strong> ${p.name}</td>
      <td>${p.size} MB</td>
      <td>${p.s}–${p.e}</td>
      <td class="t-blue">${p.s}</td>
      <td class="t-green">${p.e}</td>
      <td><button class="btn btn-red" style="padding:3px 8px;font-size:11px;" data-rid="${p.id}">Quitar</button></td>
    </tr>`).join('');
  procTB.querySelectorAll('[data-rid]').forEach(btn=>btn.addEventListener('click',()=>doRemove(+btn.dataset.rid)));
  updateDrop(procs);
}

function updateDrop(procs){
  const v=procIdRemove.value;
  procIdRemove.innerHTML='<option value="">-- Seleccionar --</option>'+procs.map(p=>`<option value="${p.id}">P${p.id} - ${p.name} (${p.size} MB)</option>`).join('');
  if(v&&procs.some(p=>p.id===+v))procIdRemove.value=v;
}

function renderHoles(){
  const holes=sim.holes();
  if(!holes.length){holesList.innerHTML='<span style="font-size:11px;color:var(--red);">Memoria completamente llena</span>';return;}
  if(holes.length===1){holesList.innerHTML=`<span style="font-size:11px;color:var(--green);">Hueco único contiguo: <strong>${holes[0].size} MB</strong></span>`;return;}
  holesList.innerHTML=holes.map((h,i)=>`<span class="hole-tag">H${i+1}: ${h.size} MB [${h.s}–${h.e}]</span>`).join('');
}

function renderLog(){
  logWrap.innerHTML=sim.logs.slice(0,30).map(l=>`<div class="log-entry log-${l.type}">[${l.t}] ${l.msg}</div>`).join('');
}

function updateSidebar(){
  document.getElementById('sUsed').textContent=sim.used();
  document.getElementById('sFree').textContent=sim.free();
  const f=sim.frag();
  document.getElementById('sFrag').textContent=f+'%';
  document.getElementById('dAlgo').textContent=document.getElementById('algorithm').selectedOptions[0].text.split('(')[0].trim();
  document.getElementById('dTotal').textContent=sim.total+' MB';
  document.getElementById('dPartitions').textContent=sim.fixed?`${sim.partitionCount}×${sim.partitionSize} MB`:'N/A';
  document.getElementById('dProcs').textContent=sim.activeProcs().length;
  const holes=sim.holes();
  document.getElementById('dHoles').textContent=holes.length;
  document.getElementById('dMaxHole').textContent=sim.maxHole()+' MB';
}

function renderAll(){renderBar();renderTable();renderHoles();renderLog();updateSidebar();}

function doAdd(size,name=null){
  if(isNaN(size)||size<1){toast('Tamaño inválido');return;}
  const r=sim.add(size,name);
  if(r.ok){renderAll();document.getElementById('procSize').value=Math.floor(Math.random()*512)+64;document.getElementById('procName').value='';}
  else{renderAll();toast('Sin espacio: '+r.msg);}
}

function doRemove(id){
  const r=sim.remove(id);
  if(r.ok){selIdx=null;renderAll();toast(`P${id} eliminado. Hueco de ${r.size} MB liberado.`);}
  else{renderAll();toast('Proceso no encontrado');}
}

document.getElementById('btnAdd').onclick=()=>doAdd(+document.getElementById('procSize').value,document.getElementById('procName').value.trim()||null);

document.getElementById('csvInput').onchange=function(){
  const file=this.files[0];if(!file)return;
  const reader=new FileReader();
  reader.onload=e=>{
    const lines=e.target.result.split(/\r?\n/).map(l=>l.trim()).filter(Boolean);
    let loaded=0,errors=0;
    lines.forEach(line=>{
      // Ignorar encabezados
      if(/n[°o]?\s*trabajo|trabajo|memoria|tiempo/i.test(line))return;
      // Soporta separadores: coma, punto y coma, tab, espacio múltiple
      const parts=line.split(/[,;\t]|(?:\s{2,})/).map(p=>p.trim()).filter(Boolean);
      if(parts.length<2)return;
      // Buscar columna de memoria (puede ser "4k", "2048", "2k", etc.)
      let name=null,sizeMB=null,stayMs=null;
      // Columna 0: N° trabajo, Columna 1: Memoria, Columna 2: Tiempo
      const rawName=parts[0];
      const rawMem=parts[1];
      const rawTime=parts[2];
      // Parsear memoria
      const memMatch=rawMem.replace(/\s/g,'').match(/^(\d+(?:\.\d+)?)(k|kb|m|mb|g|gb)?$/i);
      if(!memMatch){errors++;return;}
      let memVal=parseFloat(memMatch[1]);
      const unit=(memMatch[2]||'').toLowerCase();
      if(unit==='k'||unit==='kb')memVal=Math.max(1,Math.round(memVal/1024*1024)); // kB → MB simplificado: tratar k como KB
      // Para esta sim tratamos: sin unidad=MB, k/kb=KB→convertir a MB (mínimo 1), m/mb=MB, g/gb=GB→MB
      if(unit==='k'||unit==='kb')sizeMB=Math.max(1,Math.ceil(memVal/1024));
      else if(unit==='m'||unit==='mb')sizeMB=Math.round(memVal);
      else if(unit==='g'||unit==='gb')sizeMB=Math.round(memVal*1024);
      else sizeMB=Math.round(memVal); // sin unidad asume MB
      if(sizeMB<1)sizeMB=1;
      name='J'+rawName.replace(/[^0-9a-zA-Z]/g,'');
      // Tiempo de estancia en segundos → programar auto-remoción
      if(rawTime){
        const t=parseFloat(rawTime);
        if(!isNaN(t)&&t>0)stayMs=Math.round(t*1000);
      }
      const r=sim.add(sizeMB,name);
      if(r.ok){
        loaded++;
        renderAll();
        if(stayMs){
          const pid=r.id;
          setTimeout(()=>{
            const still=sim.activeProcs().find(p=>p.id===pid);
            if(still){doRemove(pid);toast(`⏱ ${name} expiró y fue removido`);}
          },stayMs);
        }
      }else errors++;
    });
    renderAll();
    toast(`CSV cargado: ${loaded} trabajo(s)${errors?' · '+errors+' error(s)':''}`);
    this.value='';
  };
  reader.readAsText(file);
};
document.getElementById('btnRemove').onclick=()=>{const id=+procIdRemove.value;if(!id)return toast('Selecciona un proceso');doRemove(id);};
document.getElementById('btnAddRandom').onclick=()=>{const sz=Math.floor(Math.random()*1024)+64;doAdd(sz);};
document.getElementById('btnRemoveRandom').onclick=()=>{
  const p=sim.activeProcs();if(!p.length)return toast('No hay procesos');
  doRemove(p[Math.floor(Math.random()*p.length)].id);
};
document.getElementById('btnOccupyHole').onclick=()=>{
  if(!sim.lastFreed)return toast('Primero quita un proceso');
  doAdd(sim.lastFreed,'Reemplazo');
};
function setFixedState(enabled){
  btnToggleFixed.textContent=enabled?'Desactivar':'Activar';
  document.getElementById('algorithm').disabled=enabled;
}
btnToggleFixed.onclick=()=>{
  if(sim.fixed){
    const baseTotal=+document.getElementById('totalMemInput').value||sim.total;
    stopAuto();sim.reset(baseTotal,false);selIdx=null;document.getElementById('totalMemInput').value=sim.total;setFixedState(false);renderAll();toast('Particiones fijas desactivadas');
  }else{
    const count=+fixedCountInput.value;
    const size=+fixedSizeInput.value;
    if(isNaN(count)||count<1||count>128)return toast('Cantidad de particiones inválida');
    if(isNaN(size)||size<1||size>32768)return toast('Tamaño de partición inválido');
    const total=count*size;
    if(total>32768)return toast('Total excede 32768 MB');
    stopAuto();sim.reset(null,true,count,size);selIdx=null;document.getElementById('totalMemInput').value=sim.total;setFixedState(true);renderAll();toast(`Particiones fijas activadas: ${count}×${size} MB`);
  }
};
document.getElementById('btnReset').onclick=()=>{stopAuto();sim.reset(sim.total,sim.fixed,sim.partitionCount,sim.partitionSize);selIdx=null;document.getElementById('totalMemInput').value=sim.total;setFixedState(sim.fixed);renderAll();toast('Simulador reiniciado');};
document.getElementById('btnChangeTotal').onclick=()=>{
  const v=+document.getElementById('totalMemInput').value;
  if(isNaN(v)||v<64||v>32768)return toast('Valor entre 64 y 32768 MB');
  stopAuto();sim.reset(v,false);selIdx=null;setFixedState(false);renderAll();toast(`Memoria cambiada a ${v} MB`);
};
document.getElementById('algorithm').onchange=e=>{sim.algo=e.target.value;updateSidebar();toast('Algoritmo: '+e.target.selectedOptions[0].text.split('(')[0].trim());};

const speedSlider=document.getElementById('speedSlider');
const speedLabel=document.getElementById('speedLabel');
speedSlider.oninput=()=>{
  const v=+speedSlider.value;
  autoSpeed=Math.round(10000-(v-1)*944);
  speedLabel.textContent=(autoSpeed/1000).toFixed(1)+'s';
  if(autoInt){stopAuto();startAuto();}
};

const btnAuto=document.getElementById('btnAutoSim');
function startAuto(){
  autoInt=setInterval(()=>{
    const p=sim.activeProcs();const m=sim.maxHole();
    if(!p.length||(Math.random()<.6&&m>=64)){
      const sz=Math.min(m,Math.floor(sim.total/4));if(sz<64)return;
      sim.add(Math.floor(Math.random()*(sz-64+1))+64);
    }else if(p.length){sim.remove(p[Math.floor(Math.random()*p.length)].id);}
    renderAll();
  },autoSpeed);
  btnAuto.textContent='⏸ Pausar';btnAuto.classList.add('running');
}
function stopAuto(){clearInterval(autoInt);autoInt=null;btnAuto.textContent='▶ Auto';btnAuto.classList.remove('running');}
btnAuto.onclick=()=>autoInt?stopAuto():startAuto();

document.addEventListener('click',e=>{if(!e.target.closest('.mem-block')&&selIdx!==null){selIdx=null;renderBar();}});

speedSlider.oninput();setFixedState(sim.fixed);renderAll();toast('Simulador listo. Memoria: '+sim.total+' MB.');
})();