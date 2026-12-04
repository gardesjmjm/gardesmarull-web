{
const BANDS=[[0,300,'#fbe7a3','< 300'],[300,400,'#f7c66a','300 – 399'],[400,500,'#f29c4b','400 – 499'],[500,600,'#e2693a','500 – 599'],[600,700,'#c63d3f','600 – 699'],[700,800,'#932a4e','700 – 799'],[800,1e9,'#561d4d','800 o más']];
const bandOf=v=>BANDS.findIndex(b=>v>=b[0]&&v<b[1]);
const $=id=>document.getElementById(id);
const applyS=r=>{for(const e of r.querySelectorAll('[data-s]'))e.style.cssText=e.dataset.s};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>Math.round(n).toLocaleString('es-AR');
const KX=111320*Math.cos(-34.6*Math.PI/180),KY=110540;
const REF_LAT=-34.7,MY=lat=>Math.log(Math.tan(Math.PI/4+lat*Math.PI/360))*180/Math.PI,MY0=MY(REF_LAT);
const dist=(a,b,c,d)=>Math.hypot((a-c)*KX,(b-d)*KY);
let LOTES=[],META={},MZ=null,EST=null,NEAR=null,minBand=-1;
const S={rad:1200,pow:2,fr:true,sl:true,sb:true};

const map=L.map('map',{zoomControl:true,zoomSnap:.5,zoomAnimation:false,preferCanvas:true,attributionControl:false,minZoom:11,maxZoom:18});
map.fitBounds([[-34.70,-58.53],[-34.535,-58.34]]);

/* lienzo de manzanas */
const Mz=L.Layer.extend({
 onAdd(m){this.c=L.DomUtil.create('canvas','',m.getPanes().overlayPane);this.c.style.pointerEvents='none';m.on('move zoomend resize viewreset',this.q,this);this.draw()},
 onRemove(m){this.c.remove();m.off('move zoomend resize viewreset',this.q,this)},
 q(){if(!this.r)this.r=requestAnimationFrame(()=>{this.r=0;this.draw()})},
 draw(){
  const m=this._map,c=this.c,sz=m.getSize(),dpr=window.devicePixelRatio||1;
  if(!MZ)return;
  c.width=sz.x*dpr;c.height=sz.y*dpr;c.style.width=sz.x+'px';c.style.height=sz.y+'px';
  L.DomUtil.setPosition(c,m.containerPointToLayerPoint([0,0]));
  const g=c.getContext('2d');g.setTransform(dpr,0,0,dpr,0,0);
  const z=m.getZoom(),sc=256*Math.pow(2,z)/360,o=m.latLngToContainerPoint([REF_LAT,-58.6]);
  const nodc=getComputedStyle($('nodc')).color;
  for(let i=0;i<MZ.length;i++){
   const r=MZ[i],f=r.f;
   const px=o.x+r.px*sc,py=o.y-r.py*sc;
   if(px<-60||py<-60||px>sz.x+60||py>sz.y+60)continue;
   const e=EST[i];let col=nodc,a=1;
   if(e>0){const b=bandOf(e);col=BANDS[b][2];a=NEAR[i]<350?1:Math.max(.35,1-(NEAR[i]-350)/(S.rad-350)*.65);if(minBand>=0&&b<minBand){col=nodc;a=1}}
   g.globalAlpha=a;g.fillStyle=col;g.beginPath();
   g.moveTo(o.x+f[0]*sc,o.y-f[1]*sc);
   for(let k=2;k<f.length;k+=2)g.lineTo(o.x+f[k]*sc,o.y-f[k+1]*sc);
   g.closePath();g.fill();
  }
  g.globalAlpha=1;
 }
});
const mzLayer=new Mz().addTo(map);
const lotLayer=L.layerGroup().addTo(map),lblLayer=L.layerGroup().addTo(map);

function estimateAt(x,y,list){
 let sw=0,sv=0,near=1e9,n=0;
 for(const l of list){const d=dist(x,y,l.x,l.y);if(d<near)near=d;if(d>S.rad)continue;const w=1/Math.pow(Math.max(d,80),S.pow);sw+=w;sv+=w*l.v;n++}
 return {v:n?sv/sw:0,near,n};
}
const active=()=>LOTES.filter(l=>S.fr||l.f===1);

function compute(){
 if(!MZ)return;const A=active();
 for(let i=0;i<MZ.length;i++){const r=MZ[i];const e=estimateAt(r.cx/1e5-58.6,r.cy/1e5-34.7,A);EST[i]=e.v;NEAR[i]=e.near}
 mzLayer.draw();ranking();
}

function drawLots(){
 lotLayer.clearLayers();if(!S.sl)return;
 const z=map.getZoom();
 for(const l of LOTES){
  const dim=!S.fr&&l.f>1;
  if(l.poly)L.polygon(l.poly.map(p=>[p[1],p[0]]),{color:'#1d1f22',weight:1.5,fill:false,dashArray:'4 3',interactive:false,opacity:dim?.3:1}).addTo(lotLayer);
  const t=esc(l.v)+(l.f>1?'<sup>'+(l.f===2?'2F':'3F')+'</sup>':'');
  const mk=z>=13.5?L.marker([l.y,l.x],{icon:L.divIcon({className:'',html:'<div class="lot'+(dim?' dim':'')+'">'+t+'</div>',iconSize:[l.f>1?44:34,18],iconAnchor:[l.f>1?22:17,9]})})
   :L.circleMarker([l.y,l.x],{radius:4,color:'#1d1f22',weight:1.5,fillColor:'#fff',fillOpacity:1,opacity:dim?.3:1});
  mk.bindPopup(()=>'<div class="pop"><b class="num">USD '+esc(l.v)+'/m²</b>'+esc(l.n)+(l.d?'<br><span class="mut">Cargado el '+esc(l.d.split('-').reverse().join('/'))+'</span>':'')+'</div>');
  mk.addTo(lotLayer);
 }
}
function drawLabels(){
 lblLayer.clearLayers();if(!S.sb||!META.labels)return;
 if(map.getZoom()<12)return;
 for(const [n,x,y] of META.labels)L.marker([y,x],{interactive:false,icon:L.divIcon({className:'',html:'<div class="lbl">'+esc(n)+'</div>',iconSize:[120,14],iconAnchor:[60,7]})}).addTo(lblLayer);
}
map.on('zoomend',()=>{drawLots();drawLabels()});

/* tooltip y clic */
const tip=$('tip');
function nearestBarrio(x,y){let b=null,bd=1e9;for(const r of MZ){const d=Math.abs(r.cx/1e5-58.6-x)+Math.abs(r.cy/1e5-34.7-y);if(d<bd){bd=d;b=r.b}}return bd<.006?META.barrios[b]:null}
const HOVER=matchMedia('(hover:hover) and (pointer:fine)').matches;
map.on('mousemove',e=>{
 if(!MZ||!HOVER)return;const {lat,lng}=e.latlng;const r=estimateAt(lng,lat,active());
 const bn=nearestBarrio(lng,lat);
 tip.innerHTML=(r.v?'<b>≈ USD '+fmt(Math.round(r.v/5)*5)+'/m²</b><br>':'<span class="mut">Sin lotes cerca</span><br>')+(bn?esc(bn)+' · ':'')+'lote más cercano a '+fmt(r.near)+' m';
 const p=e.containerPoint,W=map.getSize().x;tip.style.display='block';
 tip.style.left=Math.min(p.x+14,W-tip.offsetWidth-6)+'px';tip.style.top=(p.y+14)+'px';
});
map.on('mouseout popupopen',()=>tip.style.display='none');
map.on('click',e=>{
 if(!MZ)return;const {lat,lng}=e.latlng;const A=active();const r=estimateAt(lng,lat,A);
 const nn=A.map(l=>[dist(lng,lat,l.x,l.y),l]).sort((a,b)=>a[0]-b[0]).slice(0,4);
 const bn=nearestBarrio(lng,lat);
 L.popup().setLatLng(e.latlng).setContent('<div class="pop">'+(bn?'<span class="mut">'+esc(bn)+'</span>':'')+(r.v?'<b class="num">≈ USD '+fmt(Math.round(r.v/5)*5)+'/m²</b>incidencia máxima estimada':'<b class="num">Sin dato</b>ningún lote a menos de '+fmt(S.rad)+' m')+'<table>'+nn.map(([d,l])=>'<tr><td>'+esc(l.n)+'</td><td>'+fmt(d)+' m</td></tr>').join('')+'</table></div>').openOn(map);
});

/* leyenda */
function legend(){
 $('lg').innerHTML=BANDS.slice().reverse().map((b,j)=>{const i=BANDS.length-1-j;return '<button data-i="'+i+'" class="'+(minBand>=0&&i<minBand?'off':'')+'"><i data-s="background:'+b[2]+'"></i><span>'+b[3]+'</span></button>'}).join('')+'<button data-i="-2" data-s="'+(minBand<0?'display:none':'')+'"><span class="mut">Mostrar todo</span></button>';applyS($('lg'));
}
$('lg').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const i=+b.dataset.i;minBand=(i===-2||i===minBand)?-1:i;legend();mzLayer.draw();ranking()});

/* ranking */
function ranking(){
 const by={};MZ.forEach((r,i)=>{(by[r.b]=by[r.b]||[]).push(EST[i])});
 const rows=[];
 for(const k in by){const a=by[k],v=a.filter(x=>x>0).sort((p,q)=>p-q);if(v.length<Math.max(8,a.length/3))continue;rows.push([META.barrios[k],v[Math.floor(v.length/2)],v.length/a.length])}
 rows.sort((a,b)=>b[1]-a[1]);
 const mx=rows.length?rows[0][1]:1;
 $('rk').innerHTML=rows.length?rows.map(([n,v,c])=>'<span class="nm">'+esc(n)+'</span><div><div class="bar" data-s="width:'+(v/mx*100).toFixed(1)+'%;background:'+BANDS[bandOf(v)][2]+';opacity:'+(minBand>=0&&bandOf(v)<minBand?.25:1)+'"></div></div><span class="v">'+fmt(Math.round(v/5)*5)+'</span>').join(''):'<p class="mut">Sin barrios con cobertura suficiente con este alcance.</p>';applyS($('rk'));
}

function kpis(){
 const v=active().map(l=>l.v).sort((a,b)=>a-b);
 $('k1').textContent=LOTES.length;$('k2').textContent=v.length?fmt(v[Math.floor(v.length/2)]):'—';
 $('k3').textContent=v.length?v[0]+'–'+v[v.length-1]:'—';
 const d=META.actualizado||'';$('k4').textContent=d?d.split('-').reverse().slice(0,2).join('/'):'—';
}

/* controles */
const powName=p=>p<=1.5?'alto':p<=2.5?'medio':'bajo';
$('rad').oninput=e=>{S.rad=+e.target.value;$('radv').textContent=fmt(S.rad)+' m';compute()};
$('pow').oninput=e=>{S.pow=5-+e.target.value;$('powv').textContent=powName(S.pow);compute()};
$('fr').onchange=e=>{S.fr=e.target.checked;compute();drawLots();kpis()};
$('sl').onchange=e=>{S.sl=e.target.checked;drawLots()};
$('sb').onchange=e=>{S.sb=e.target.checked;drawLabels()};
$('tg').onclick=()=>{const c=$('ctrl');c.classList.toggle('open');$('tg').setAttribute('aria-expanded',c.classList.contains('open'))};
$('pow').value=5-S.pow;

/* carga */
const getLotes=()=>fetch('lotes.json',{cache:'no-cache'}).then(r=>r.json());
Promise.all([getLotes(),fetch('manzanas.json').then(r=>r.json())]).then(([lj,mj])=>{
 LOTES=lj.lotes;META.actualizado=lj.actualizado;
 META.barrios=mj.barrios;META.labels=mj.labels;
 MZ=mj.m.map(([b,cx,cy,q])=>{const f=new Float64Array(q.length);for(let k=0;k<q.length;k+=2){f[k]=q[k]/1e5;f[k+1]=MY(q[k+1]/1e5-34.7)-MY0}return {b,cx,cy,f,px:cx/1e5,py:MY(cy/1e5-34.7)-MY0}});EST=new Float32Array(MZ.length);NEAR=new Float32Array(MZ.length);
 $('status').remove();legend();kpis();compute();drawLots();drawLabels();
}).catch(()=>{$('status').textContent='No se pudieron cargar los datos.'});
}
