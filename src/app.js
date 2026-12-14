(function(){
'use strict';
const D=window.GDATA,GLS=D.glaciers,Y0=1970,Y1=D.global_ref[D.global_ref.length-1][0],YEARS=d3.range(Y0,Y1+1),NY=YEARS.length;
const LMAX=80; // shared drop scale: a full drop = 80 m water equivalent
const REDUCE=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
const $=id=>document.getElementById(id);
const f1=d3.format('.1f'),f0=d3.format(',.0f'),f2=d3.format('.2f');
const sg=v=>(v>0.05?'+':v<-0.05?'−':'')+f1(Math.abs(v));
const ICE='#7fe3ff',MELT='#ff6b3d',GAIN='#9fe8ff';
const iceCol=d3.scaleLinear().domain([5,0,-15,-35,-55,-75]).range(['#ffffff','#e4f9ff','#7fe3ff','#5b8cff','#b06bff','#ff5d73']).clamp(true);

// ---------- data helpers ----------
for(const g of GLS){
 g.byYear=new Map(g.series.map(r=>[r[0],r]));
 g.end=g.series[g.series.length-1][0];
 // tidy agency list: "490. Stockholm University > Tarfala Research Station | 489. ..." → "Tarfala Research Station (Stockholm University)"
 const ag=[...new Set((g.agencies||'').split('|').map(s=>s.replace(/^\s*\d+\.\s*/,'').trim()).filter(Boolean).map(s=>{const p=s.split(' > ');return p.length>1?p[p.length-1]+' ('+p[0]+')':p[0];}))];
 g.agencyText=ag.slice(0,2).join(' · ');
}
// cumulative balance (m w.e.) at the end of year y; null before the record starts
function cumAt(g,y){if(y<g.base)return null;const yy=Math.min(y,g.end);return g.byYear.get(yy)[2];}
function cumAtF(g,t){ // fractional year, for smooth animation
 const a=Math.floor(t),b=a+1,ca=cumAt(g,a);if(ca==null)return 0;const cb=cumAt(g,b);if(cb==null)return ca;return ca+(cb-ca)*(t-a);}
const frac=c=>Math.max(0.025,Math.min(1.15,(LMAX+(c||0))/LMAX));
const GREF=new Map(D.global_ref.map(r=>[r[0],{n:r[1],ann:r[2]/1000,cum:r[3]/1000}]));
const gCum=y=>GREF.has(y)?GREF.get(y).cum:null;
// world reference balance summed over the years this glacier was actually measured, up to year y
function worldSame(g,y){let s=0;for(const r of g.series){if(r[0]>y)break;if(r[1]!=null&&GREF.has(r[0]))s+=GREF.get(r[0]).ann;}return s;}

// ---------- regions ----------
const REG=d3.groups(GLS,g=>g.region).map(([name,gs])=>({name,gs}));
for(const g of GLS)g.reg=REG.find(r=>r.name===g.region);
function regionMean(r,y){const v=r.gs.map(g=>cumAt(g,y)).filter(v=>v!=null);return v.length?{m:d3.mean(v),n:v.length}:null;}

// ---------- state ----------
const S={year:Y1,view:'world',region:null,glacier:null,last:performance.now()};

// ---------- stage ----------
const stage=$('stage');let scale=1;
function fit(){scale=Math.min(innerWidth/1920,innerHeight/1080);const ox=(innerWidth-1920*scale)/2,oy=(innerHeight-1080*scale)/2;stage.style.transform='translate('+ox+'px,'+oy+'px) scale('+scale+')';render(true);}

// ---------- projections ----------
const LANDF=topojson.feature(window.LANDTOPO,window.LANDTOPO.objects.land);
const frame=[];for(let lon=-180;lon<=180;lon+=5){frame.push([lon,84],[lon,-64]);}
const P0=d3.geoNaturalEarth1().fitExtent([[40,190],[1640,900]],{type:'MultiPoint',coordinates:frame});
const s0=P0.scale(),t0=P0.translate();
function projFor(view){ // view = {k,dx,dy}: screen = k*world + d
 return d3.geoNaturalEarth1().scale(s0*view.k).translate([t0[0]*view.k+view.dx,t0[1]*view.k+view.dy]).precision(.3);}
const WORLD={k:1,dx:0,dy:0};
function regionView(r){
 const pts=r.gs.map(g=>P0([g.lon,g.lat]));const cx=d3.mean(pts,p=>p[0]),cy=d3.mean(pts,p=>p[1]);
 let [x0,x1]=d3.extent(pts,p=>p[0]),[y0,y1]=d3.extent(pts,p=>p[1]);
 const minSpan=22;if(x1-x0<minSpan){x0=cx-minSpan/2;x1=cx+minSpan/2;}if(y1-y0<minSpan*.6){y0=cy-minSpan*.3;y1=cy+minSpan*.3;}
 const box=[[620,330],[1520,850]];const bw=box[1][0]-box[0][0],bh=box[1][1]-box[0][1];
 const k=Math.min(bw/(x1-x0),bh/(y1-y0),26);
 const mx=(x0+x1)/2,my=(y0+y1)/2;return {k,dx:(box[0][0]+bw/2)-mx*k,dy:(box[0][1]+bh/2)-my*k};
}

// ---------- land: a dot matrix sampled from a land mask, constant density at any zoom ----------
const canvas=$('land');const mask=document.createElement('canvas');mask.width=480;mask.height=270;const mctx=mask.getContext('2d',{willReadFrequently:true});
function drawLand(view){
 const k=scale*(window.devicePixelRatio||1);
 canvas.width=Math.round(1920*k);canvas.height=Math.round(1080*k);canvas.style.width='1920px';canvas.style.height='1080px';
 const ctx=canvas.getContext('2d');ctx.setTransform(k,0,0,k,0,0);ctx.clearRect(0,0,1920,1080);
 const P=projFor(view);
 mctx.setTransform(1,0,0,1,0,0);mctx.clearRect(0,0,480,270);mctx.setTransform(.25,0,0,.25,0,0);mctx.fillStyle='#fff';mctx.beginPath();d3.geoPath(P,mctx)(LANDF);mctx.fill();
 const img=mctx.getImageData(0,0,480,270).data;
 const step=view.k>1?9:7,rad=view.k>1?1.7:1.5;
 // soft glow under glaciers
 ctx.globalCompositeOperation='lighter';
 for(const g of GLS){const p=P([g.lon,g.lat]);if(!p)continue;const R=view.k>1?140:46;const gr=ctx.createRadialGradient(p[0],p[1],0,p[0],p[1],R);gr.addColorStop(0,'rgba(127,227,255,.10)');gr.addColorStop(1,'rgba(127,227,255,0)');ctx.fillStyle=gr;ctx.fillRect(p[0]-R,p[1]-R,2*R,2*R);}
 ctx.globalCompositeOperation='source-over';
 ctx.fillStyle='rgba(120,145,180,.34)';
 for(let y=step/2;y<1080;y+=step)for(let x=step/2;x<1920;x+=step){const i=((y>>2)*480+(x>>2))*4+3;if(img[i]>100){ctx.beginPath();ctx.arc(x,y,rad,0,6.283);ctx.fill();}}
 if(view.k>1){ctx.strokeStyle='rgba(127,227,255,.18)';ctx.lineWidth=1.2;ctx.beginPath();d3.geoPath(P,ctx)(LANDF);ctx.stroke();}
}

// ---------- drop shape ----------
// unit drop: tip at y=-1, round bottom at y=1.1 (height 2.1, width 1.5)
const DROP='M0,-1C0.3,-0.55 0.75,-0.15 0.75,0.35A0.75,0.75 0 1,1 -0.75,0.35C-0.75,-0.15 -0.3,-0.55 0,-1Z';
// a drop of height h whose bottom sits at (x,by)
const dropT=(x,by,h)=>{const s=h/2.1;return 'translate('+x+','+(by-1.1*s)+') scale('+s+')';};

// ---------- SVG map ----------
const svg=d3.select('#map-svg').attr('width',1920).attr('height',1080);
const defs=svg.append('defs');
const gf=defs.append('filter').attr('id','glow').attr('x','-100%').attr('y','-100%').attr('width','300%').attr('height','300%');gf.append('feGaussianBlur').attr('stdDeviation',4).attr('result','b');const gm=gf.append('feMerge');gm.append('feMergeNode').attr('in','b');gm.append('feMergeNode').attr('in','SourceGraphic');
const gRing=svg.append('g'),gLine=svg.append('g'),gDrop=svg.append('g'),gLab=svg.append('g');
let targets=[]; // touch targets for the current view: {x,y,r,act}

function render(resize){
 const view=S.view==='world'?WORLD:regionView(S.region);
 drawLand(view);
 const P=projFor(view);
 gRing.selectAll('*').remove();gLine.selectAll('*').remove();gDrop.selectAll('*').remove();gLab.selectAll('*').remove();targets=[];
 if(S.view==='world')renderWorld(P);else renderRegion(P);
 paintDrops(false);
}
function renderWorld(P){
 // tiny drops at their true positions
 gDrop.selectAll('path').data(GLS).join('path').attr('class','gd').attr('d',DROP).style('stroke','rgba(255,255,255,.7)').style('vector-effect','non-scaling-stroke').style('stroke-width',.8)
  .each(function(g){const p=P([g.lon,g.lat]);g._x=p[0];g._y=p[1];});
 // one halo ring per region, around its drops
 const rings=REG.map(r=>{const pts=r.gs.map(g=>[g._x,g._y]);const cx=d3.mean(pts,p=>p[0]),cy=d3.mean(pts,p=>p[1]);const rr=Math.max(28,Math.min(80,d3.max(pts,p=>Math.hypot(p[0]-cx,p[1]-cy))+16));return {r,cx,cy,rr};});
 gRing.selectAll('circle.ring').data(rings).join('circle').attr('class','ring').attr('cx',d=>d.cx).attr('cy',d=>d.cy).attr('r',d=>d.rr).style('fill','rgba(127,227,255,.05)').style('stroke','rgba(127,227,255,.55)').style('stroke-width',1.5).style('stroke-dasharray','4 5');
 // labels outside the rings, avoiding each other
 const placed=[];const ov=(a,b)=>a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h;
 const ringBoxes=rings.map(d=>({x:d.cx-d.rr*.75,y:d.cy-d.rr*.75,w:d.rr*1.5,h:d.rr*1.5}));
 for(const d of [...rings].sort((a,b)=>b.r.gs.length-a.r.gs.length)){
  const w=Math.max(d.r.name.length*9.4,110)+8,h=40,a=d.rr+8;
  const cands=[[d.cx-w/2,d.cy+a],[d.cx-w/2,d.cy-a-h],[d.cx+a,d.cy-h/2],[d.cx-a-w,d.cy-h/2],[d.cx+a*.7,d.cy+a*.7],[d.cx-a*.7-w,d.cy+a*.7],[d.cx+a*.7,d.cy-a*.7-h],[d.cx-a*.7-w,d.cy-a*.7-h]];
  for(const [x,y] of cands){const b={x,y,w,h};if(x<10||x+w>1910||y<170||y+h>900)continue;if(!placed.some(p=>ov(p.b,b))&&!ringBoxes.some(rb=>ov(rb,b))){placed.push({d,b});break;}}
 }
 const lg=gLab.selectAll('g').data(placed).join('g').attr('transform',p=>'translate('+p.b.x+','+p.b.y+')');
 lg.append('text').attr('class','reg-lab').attr('y',16).text(p=>p.d.r.name);
 lg.append('text').attr('class','reg-sub').attr('class','reg-sub rs').attr('y',35);
 targets=rings.map(d=>({x:d.cx,y:d.cy,r:d.rr+14,act:()=>openRegion(d.r,d)}));
 S._rings=rings;
}
function renderRegion(P){
 const r=S.region;const R=24,HIT=32;
 const nodes=r.gs.map(g=>{const p=P([g.lon,g.lat]);return {g,x0:p[0],y0:p[1],x:p[0],y:p[1]};});
 const sim=d3.forceSimulation(nodes).force('x',d3.forceX(d=>d.x0).strength(.3)).force('y',d3.forceY(d=>d.y0).strength(.3)).force('c',d3.forceCollide(HIT+6).strength(1)).stop();
 for(let i=0;i<300;i++)sim.tick();
 for(const n of nodes){n.x=Math.max(560,Math.min(1540,n.x));n.y=Math.max(300,Math.min(850,n.y));n.g._x=n.x;n.g._y=n.y;}
 const moved=nodes.filter(n=>Math.hypot(n.x-n.x0,n.y-n.y0)>R*.5);
 gLine.selectAll('line').data(moved).join('line').attr('x1',n=>n.x0).attr('y1',n=>n.y0).attr('x2',n=>n.x).attr('y2',n=>n.y).style('stroke','rgba(255,255,255,.3)').style('stroke-width',1.2);
 gLine.selectAll('circle').data(moved).join('circle').attr('cx',n=>n.x0).attr('cy',n=>n.y0).attr('r',2.5).style('fill','#fff');
 // ghost of the full drop behind each glacier
 gRing.selectAll('path').data(nodes).join('path').attr('d',DROP).attr('transform',n=>dropT(n.x,n.y+R*1.05,R*2.2)).style('fill','none').style('stroke','rgba(255,255,255,.35)').style('stroke-dasharray','3 3').style('vector-effect','non-scaling-stroke');
 gDrop.selectAll('path').data(r.gs).join('path').attr('class','gd').attr('d',DROP).attr('filter','url(#glow)').style('stroke','rgba(255,255,255,.85)').style('vector-effect','non-scaling-stroke').style('stroke-width',1.2);
 // labels
 const boxes=nodes.map(n=>({x:n.x-R,y:n.y-R*1.3,w:2*R,h:R*2.6}));const ov=(a,b)=>a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h;const labs=[];
 for(const n of [...nodes].sort((a,b)=>(cumAt(a.g,Y1)||0)-(cumAt(b.g,Y1)||0))){const w=n.g.name.length*9.6+6,h=22;
  const c=[[n.x+R+8,n.y-h/2],[n.x-R-8-w,n.y-h/2],[n.x-w/2,n.y+R*1.35],[n.x-w/2,n.y-R*1.35-h],[n.x+R*.8,n.y-R*1.2-h],[n.x-R*.8-w,n.y-R*1.2-h],[n.x+R*.8,n.y+R*1.1],[n.x-R*.8-w,n.y+R*1.1]];
  for(const [x,y] of c){const b={x,y,w,h};if(x<540||x+w>1650||y<280||y+h>895)continue;if(!boxes.some(o=>ov(o,b))&&!labs.some(l=>ov(l.b,b))){labs.push({n,b});break;}}}
 gLab.selectAll('text').data(labs).join('text').attr('class',l=>'gl-lab'+(l.n.g.cc==='IT'?' it':'')).attr('x',l=>l.b.x).attr('y',l=>l.b.y+l.b.h/2).attr('dy','.35em').text(l=>l.n.g.name);
 targets=nodes.map(n=>({x:n.x,y:n.y,r:HIT+8,act:()=>openGlacier(n.g,n)}));
}
// size and colour every drop for the current year
function paintDrops(animate){
 const big=S.view!=='world',R=big?24:10;
 const sel=gDrop.selectAll('path.gd');
 const tr=animate&&!REDUCE?sel.transition().duration(650):sel;
 tr.attr('transform',g=>{const c=cumAt(g,S.year);const h=(big?R*2.2:R*2.2)*Math.sqrt(frac(c));return dropT(g._x,g._y+(big?R*1.05:R*1.05),c==null?h*.0001:h);})
  .style('fill',g=>{const c=cumAt(g,S.year);return c==null?'transparent':iceCol(c);})
  .style('opacity',g=>cumAt(g,S.year)==null?0:1);
 if(S.view==='world'&&S._rings){gLab.selectAll('.rs').text(p=>{const m=regionMean(p.d.r,S.year);return p.d.r.gs.length+' glaciers'+(m?' · '+sg(m.m)+' m':'');});}
 if(S.view==='region')regionInfo();
}

// ---------- header, legend, timeline ----------
function header(){
 $('year-big').textContent=String(S.year);
 const c=gCum(S.year),ys=$('year-sub');ys.replaceChildren();
 if(S.year===Y0){ys.append('1970 is the starting line: every drop is full.');}
 else{ys.append('Reference glaciers worldwide have lost ');const b=document.createElement('b');b.textContent=f1(-c)+' m of water';ys.append(b,' since 1970, about '+f0(-c/0.9)+' m of ice thickness.');}
}
(function legend(){
 const s=d3.select('#legend-drops');const vals=[0,-20,-40,-60,-75];const x=d3.scalePoint().domain(d3.range(vals.length)).range([22,228]);
 const g=s.selectAll('g').data(vals).join('g');
 g.append('path').attr('d',DROP).attr('transform',(v,i)=>dropT(x(i),44,40*Math.sqrt(frac(v)))).style('fill',v=>iceCol(v)).style('stroke','rgba(255,255,255,.7)').style('vector-effect','non-scaling-stroke');
 g.append('text').attr('x',(v,i)=>x(i)).attr('y',62).attr('text-anchor','middle').style('fill','#93a3b8').style('font-family','var(--mono)').style('font-size','13px').text(v=>v===0?'0 m':sg(v));
})();
const TW=1776,TH=130;
const tl=d3.select('#timeline').append('svg').attr('width',TW).attr('height',TH);
const tx=d3.scaleBand().domain(YEARS).range([0,TW]).padding(.14);
const ty=d3.scaleLinear().domain([0.3,-1.4]).range([0,86]);
tl.append('text').attr('x',0).attr('y',-10).style('fill','#93a3b8').style('font-size','16px').text('Each bar: one year of the world’s reference glaciers · down = ice lost · touch a year');
tl.append('line').attr('x1',0).attr('x2',TW).attr('y1',ty(0)).attr('y2',ty(0)).style('stroke','rgba(255,255,255,.25)');
const tg=tl.selectAll('g.ty').data(YEARS).join('g').attr('class','ty');
tg.append('rect').attr('class','tb').attr('x',y=>tx(y)).attr('width',tx.bandwidth()).attr('rx',3)
 .attr('y',y=>{const a=GREF.get(y).ann;return a<0?ty(0):ty(a);}).attr('height',y=>Math.max(2,Math.abs(ty(GREF.get(y).ann)-ty(0))))
 .style('fill',y=>GREF.get(y).ann<0?d3.interpolateRgb('#ffb08f','#ff4d4d')(Math.min(1,-GREF.get(y).ann/1.2)):GAIN);
tg.append('text').attr('class','tt').attr('x',y=>tx(y)+tx.bandwidth()/2).attr('y',116).attr('text-anchor','middle').style('font-family','var(--mono)').style('font-size','15px').text(y=>y%5===0||y===Y1?y:'');
const tmark=tl.append('rect').attr('y',-4).attr('height',98).attr('width',tx.bandwidth()+8).attr('rx',6).style('fill','none').style('stroke','#fff').style('stroke-width',2.5);
tl.append('rect').attr('width',TW).attr('height',TH).style('fill','transparent').on('pointerdown',e=>{e.stopPropagation();touch();const [mx]=d3.pointer(e);const i=Math.max(0,Math.min(NY-1,Math.floor(mx/TW*NY)));setYear(YEARS[i]);});
function setYear(y,anim=true){S.year=y;header();paintDrops(anim);gauge(anim);tmark.transition().duration(REDUCE||!anim?0:350).attr('x',tx(y)-4);tg.select('.tt').style('fill',d=>d===y?'#fff':'#93a3b8').style('font-weight',d=>d===y?700:400).text(d=>d===y||d%5===0||d===Y1?d:'');}


// ---------- sea-level gauge ----------
// water = global mean sea-level rise since 1993 (NOAA satellite altimetry, annual means);
// bright band = the part that came from melting glaciers since 2000 (GlaMBIE mass loss / 362.5 Gt per mm)
const SEA=window.SEA,SY0=SEA.years[0],SY1=SEA.years[SEA.years.length-1],GM=SEA.gmsl,GY0=GM.years[0],GY1=GM.years[GM.years.length-1];
const seaCum=(arr,y)=>y<SY0?0:arr[Math.min(y,SY1)-SY0];
const gmslAt=y=>y<GY0?null:GM.rise_mm_vs_1993[Math.min(y,GY1)-GY0];
const GW=210,GH=660,TX0=56,TW2=70,TY0=184,TH2=400,MMAX=110;
const gs=d3.select('#gauge').attr('width',GW).attr('height',GH);
const gy=d3.scaleLinear().domain([0,MMAX]).range([TY0+TH2,TY0]);
const gdef=gs.append('defs');const wg=gdef.append('linearGradient').attr('id','water').attr('x1',0).attr('x2',0).attr('y1',0).attr('y2',1);
wg.append('stop').attr('offset','0%').attr('stop-color','#3d8bff');wg.append('stop').attr('offset','100%').attr('stop-color','#0d2a66');
gdef.append('clipPath').attr('id','tube').append('rect').attr('x',TX0).attr('y',TY0-20).attr('width',TW2).attr('height',TH2+20).attr('rx',14);
gs.append('text').attr('x',GW/2).attr('y',18).attr('text-anchor','middle').style('font-family','var(--mono)').style('font-size','14px').style('letter-spacing','.16em').style('fill','#7fe3ff').text('SEA LEVEL');
const gBig=gs.append('text').attr('x',GW/2).attr('y',72).attr('text-anchor','middle').style('font-family','var(--serif)').style('font-size','56px').style('fill','#fff');
const gSub=gs.append('text').attr('x',GW/2).attr('y',98).attr('text-anchor','middle').style('font-size','14px').style('fill','#c9d3df');
const gG=gs.append('text').attr('x',GW/2).attr('y',128).attr('text-anchor','middle').style('font-size','15px').style('font-weight',600).style('fill','#bff3ff');
const gG3=gs.append('text').attr('x',GW/2).attr('y',164).attr('text-anchor','middle').style('font-size','13px').style('fill','#bff3ff');
const gG2=gs.append('text').attr('x',GW/2).attr('y',146).attr('text-anchor','middle').style('font-size','13px').style('fill','#c9d3df');
const gwat=gs.append('g').attr('clip-path','url(#tube)');
const wave=gwat.append('path').style('fill','url(#water)');
const gband=gwat.append('rect').attr('x',TX0).attr('width',TW2).style('fill','#7fe3ff').style('opacity',.9);
const rband=gwat.append('rect').attr('x',TX0).attr('width',TW2).style('fill','#ffffff').style('opacity',.95);
gs.append('rect').attr('x',TX0).attr('y',TY0-20).attr('width',TW2).attr('height',TH2+20).attr('rx',14).style('fill','none').style('stroke','rgba(255,255,255,.7)').style('stroke-width',2);
d3.range(0,MMAX+1,20).forEach(v=>{gs.append('line').attr('x1',TX0+TW2).attr('x2',TX0+TW2+10).attr('y1',gy(v)).attr('y2',gy(v)).style('stroke','rgba(255,255,255,.5)');gs.append('text').attr('x',TX0+TW2+14).attr('y',gy(v)).attr('dy','.35em').style('font-family','var(--mono)').style('font-size','13px').style('fill','#93a3b8').text(v+' mm');});
const gNote=gs.append('text').attr('x',GW/2).attr('y',TY0+TH2+30).attr('text-anchor','middle').style('font-size','13px').style('fill','#93a3b8');
const gNote2=gs.append('text').attr('x',GW/2).attr('y',TY0+TH2+48).attr('text-anchor','middle').style('font-size','13px').style('fill','#93a3b8');
const gNote3=gs.append('text').attr('x',GW/2).attr('y',TY0+TH2+66).attr('text-anchor','middle').style('font-size','12px').style('fill','#56657a').text('NOAA LSA · GlaMBIE/WGMS');
let gL=0,gLT=0,gGl=0,gGlT=0,gR=0,gRT=0;
function gauge(anim){
 const y=S.year,tot=gmslAt(y);gLT=tot==null?0:tot;gGlT=seaCum(SEA.global.mm_cum,y);
 const r=S.view==='region'&&S.region&&SEA.regions[S.region.name];gRT=r?seaCum(r.mm_cum,y):0;
 if(!anim||REDUCE){gL=gLT;gGl=gGlT;gR=gRT;}
 if(tot==null){gBig.text('—');gSub.text('satellites start in 1993');}
 else{gBig.text('+'+f0(tot)+' mm');gSub.text('since 1993'+(y>GY1?' (to '+GY1+')':''));}
 if(y<SY0){gG.text('');gG2.text('');gG3.text('');}
 else{gG.text('glaciers: +'+f1(gGlT)+' mm');gG2.text('since 2000'+(y>SY1?' (to '+SY1+')':''));gG3.text(y>=SY1?'≈ '+f0(SEA.gmsl.glacier_share_pct)+'% of the rise in '+SY0+'–'+SY1:'');}
 gNote.text(r?S.region.name+':':'light blue = melted glaciers');
 gNote2.text(r?'+'+f1(gRT)+' mm (white band)':y<SY0?'glacier data start in 2000':'≈ '+f0(-d3.sum(SEA.global.gt.slice(0,Math.max(0,Math.min(y,SY1)-SY0+1))))+' billion t of ice');
}
d3.timer(t=>{gL+=(gLT-gL)*.06;gGl+=(gGlT-gGl)*.06;gR+=(gRT-gR)*.06;const top=gy(gL),amp=gL>0.5?3:0;
 const pts=d3.range(0,TW2+1,4).map(x=>[TX0+x,top+Math.sin(x/9+t/380)*amp]);
 wave.attr('d','M'+pts.map(p=>p.join(',')).join('L')+'L'+(TX0+TW2)+','+(TY0+TH2+20)+'L'+TX0+','+(TY0+TH2+20)+'Z');
 const gh=gy(0)-gy(Math.min(gGl,gL));gband.attr('y',gy(0)-gh).attr('height',Math.max(0,gh));
 const rh=gy(0)-gy(gR);rband.attr('y',gy(0)-rh).attr('height',Math.max(0,rh));
});

// ---------- map touch: nearest target wins (no overlapping hit areas) ----------
const hit=d3.select('#map-layer').on('pointerup',e=>{if(S.glacier)return;touch();const r=stage.getBoundingClientRect();const x=(e.clientX-r.left)/scale,y=(e.clientY-r.top)/scale;
 let best=null,bd=1e9;for(const t of targets){const d=Math.hypot(t.x-x,t.y-y)-t.r;if(d<bd){bd=d;best=t;}}
 if(best&&bd<0)best.act();});

// ---------- region zoom ----------
function ripple(x,y){const r=document.createElement('div');r.className='ripple';r.style.left=x+'px';r.style.top=y+'px';stage.append(r);setTimeout(()=>r.remove(),1200);}
let busy=false;
function zoomTo(nextView,done){
 const ml=$('map-layer'),cur=S.view==='world'?WORLD:regionView(S.region);
 // CSS transform that maps the current view onto the next one, then redraw crisp
 const k=nextView.k/cur.k,dx=nextView.dx-cur.dx*k,dy=nextView.dy-cur.dy*k;
 if(REDUCE){done();render();return;}
 busy=true;ml.style.transition='transform .85s cubic-bezier(.65,0,.35,1),opacity .45s ease .4s';ml.style.transform='matrix('+k+',0,0,'+k+','+dx+','+dy+')';ml.style.opacity='0';
 setTimeout(()=>{done();ml.style.transition='none';ml.style.transform='';render();void ml.offsetWidth;ml.style.transition='opacity .5s ease';ml.style.opacity='1';busy=false;},880);
}
function openRegion(r,ring){if(busy)return;if(ring)ripple(ring.cx,ring.cy);zoomTo(regionView(r),()=>{S.view='region';S.region=r;gauge(true);$('title').style.opacity=0;$('legend').style.opacity=0;$('world-btn').classList.add('on');$('region-info').classList.add('on');$('prompt-t').textContent='Touch a glacier';});}
function toWorld(){if(busy||S.view==='world')return;zoomTo(WORLD,()=>{S.view='world';S.region=null;gauge(true);$('title').style.opacity=1;$('legend').style.opacity=1;$('world-btn').classList.remove('on');$('region-info').classList.remove('on');$('prompt-t').textContent='Touch a region';});}
$('world-btn').addEventListener('pointerup',e=>{e.stopPropagation();touch();toWorld();});
function regionInfo(){
 const r=S.region,m=regionMean(r,S.year),el=$('region-info');el.replaceChildren();
 const k=document.createElement('div');k.className='ri-k';k.textContent=r.gs.length+' measured glaciers';
 const n=document.createElement('div');n.className='ri-n';n.textContent=r.name;
 const v=document.createElement('div');v.className='ri-v';v.textContent=m?sg(m.m)+' m':'–';v.style.color=m?iceCol(m.m):'#fff';
 const l=document.createElement('div');l.className='ri-l';
 l.textContent=m?'Average change by '+S.year+', in metres of water per square metre of ice ('+(m.m<0?'lost':'gained')+'), each glacier counted from its first measured year. '+m.n+' of '+r.gs.length+' were measured by then.':'No glacier here was measured yet in '+S.year+'.';
 el.append(k,n,v,l);
 const rs=SEA.regions[r.name];if(rs){const yy=Math.min(S.year,SY1);const sl=document.createElement('div');sl.className='ri-l ri-sea';
  if(S.year<SY0)sl.textContent='Sea level: satellite-era estimates (GlaMBIE) start in 2000.';
  else{const mm=seaCum(rs.mm_cum,yy),gm=seaCum(SEA.global.mm_cum,yy);sl.innerHTML='';const bb=document.createElement('b');bb.textContent=f1(mm)+' mm';sl.append('Sea level: all glaciers of this region added ',bb,' to the world’s oceans in 2000–'+yy+', '+f0(mm/gm*100)+'% of the glacier total (GlaMBIE, all glaciers of the region, not only those measured on the ground).');}
  el.append(sl);}
}

// ---------- glacier scene ----------
function el(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;}
const DS=d3.select('#drop-svg');const DX=380,DB=790,DH=560; // drop centre x, bottom y, full height (inside #drop-svg)
let anim=null,sceneYear=Y1;
function openGlacier(g,n){
 if(busy)return;S.glacier=g;ripple(n.x,n.y);
 const ml=$('map-layer');ml.classList.add('away');$('hud').classList.add('dim');
 buildScene(g);setTimeout(()=>{if(S.glacier===g){$('scene').classList.add('on');play(g.base,g.end,true);}},REDUCE?0:300);
}
function closeGlacier(){if(anim){anim.stop();anim=null;}S.glacier=null;$('scene').classList.remove('on');$('map-layer').classList.remove('away');$('hud').classList.remove('dim');$('idle-bar').style.width='0';}
$('back').addEventListener('pointerup',e=>{e.stopPropagation();touch();closeGlacier();});
function buildScene(g){
 // left column
 const L=$('scene-left');L.replaceChildren();
 L.append(el('div','c-place anim-in',g.region+' · '+g.country));
 const nm=el('div','c-name anim-in',g.name);L.append(nm);
 L.append(el('div','c-badge anim-in',(g.kind==='reference'?'WGMS reference glacier':'WGMS benchmark glacier')+' · measured since '+g.first_ever));
 const big=el('div','c-big anim-in');big.id='c-big';L.append(big);
 const bl=el('div','c-big-l anim-in');bl.id='c-big-l';L.append(bl);
 const ice=el('div','c-fact anim-in');ice.id='c-ice';L.append(ice);
 if(g.gaps<=5&&g.area_first&&g.area_last&&g.area_last_year-g.area_first_year>=10&&Math.abs(g.area_last-g.area_first)>.005){
  const a=el('div','c-fact anim-in');const pc=(g.area_last/g.area_first-1)*100;
  a.append('Surface area ',el('b',null,f2(g.area_first)+' km²'),' ('+g.area_first_year+') → ',el('b',null,f2(g.area_last)+' km²'),' ('+g.area_last_year+'): ',el('b',null,(pc<0?'−':'+')+f0(Math.abs(pc))+'%'));L.append(a);}
 const w=el('div','c-fact anim-in');w.id='c-world';L.append(w);
 const rs=SEA.regions[g.region];if(rs){const sf=el('div','c-fact anim-in');sf.style.borderLeftColor='#3d8bff';sf.append('Sea level: the glaciers of '+g.region+' added ',el('b',null,f1(rs.mm_cum[rs.mm_cum.length-1])+' mm'),' to the oceans in 2000–'+SY1+'; all the world’s glaciers ',el('b',null,f1(SEA.global.mm_cum[SEA.global.mm_cum.length-1])+' mm'),' (GlaMBIE).');L.append(sf);}
 let note='';if(g.gaps>0)note+='Years without measurements ('+g.gaps+') are not counted. ';if(g.end<Y1)note+='Last measured year: '+g.end+'. ';
 if(g.agencyText)note+='Measured by '+g.agencyText+'.';
 L.append(el('div','c-note anim-in',note));
 requestAnimationFrame(()=>{if(nm.scrollWidth>560)nm.style.fontSize=Math.max(54,104*560/nm.scrollWidth)+'px';});
 // drop stage
 DS.selectAll('*').remove();
 const df=DS.append('defs');
 const rg=df.append('radialGradient').attr('id','dropfill').attr('cx','38%').attr('cy','62%').attr('r','70%');
 rg.append('stop').attr('offset','0%').attr('stop-color','#ffffff').attr('stop-opacity',.95);rg.append('stop').attr('offset','35%').attr('stop-color','#bff3ff');rg.append('stop').attr('offset','75%').attr('stop-color','#3fb8e6');rg.append('stop').attr('offset','100%').attr('stop-color','#1b4f9c');
 const pg=df.append('radialGradient').attr('id','poolfill');pg.append('stop').attr('offset','0%').attr('stop-color','#7fe3ff').attr('stop-opacity',.55);pg.append('stop').attr('offset','100%').attr('stop-color','#1b4f9c').attr('stop-opacity',0);
 const hf=df.append('radialGradient').attr('id','halofill');hf.append('stop').attr('offset','0%').attr('stop-color','#7fe3ff').attr('stop-opacity',.28);hf.append('stop').attr('offset','100%').attr('stop-color','#7fe3ff').attr('stop-opacity',0);
 const bf=df.append('filter').attr('id','dglow').attr('x','-50%').attr('y','-50%').attr('width','200%').attr('height','200%');bf.append('feGaussianBlur').attr('stdDeviation',18).attr('result','b');const bm=bf.append('feMerge');bm.append('feMergeNode').attr('in','b');bm.append('feMergeNode').attr('in','SourceGraphic');
 DS.append('text').attr('id','d-year').attr('x',DX).attr('y',150).attr('text-anchor','middle').style('font-family','var(--serif)').style('font-size','120px').style('fill','#fff');
 DS.append('path').attr('d',DROP).attr('transform',dropT(DX,DB,DH)).style('fill','none').style('stroke','rgba(255,255,255,.4)').style('stroke-width',1.5).style('stroke-dasharray','6 8').style('vector-effect','non-scaling-stroke');
 DS.append('text').attr('x',DX+DH*.39).attr('y',DB-DH*.95).style('fill','#93a3b8').style('font-size','17px').text((g.base)+' size');
 DS.append('ellipse').attr('id','d-pool').attr('cx',DX).attr('cy',960).attr('rx',0).attr('ry',0).style('fill','url(#poolfill)');
 DS.append('text').attr('id','d-pool-l').attr('x',DX).attr('y',1010).attr('text-anchor','middle').style('fill','#93a3b8').style('font-size','17px');
 DS.append('g').attr('id','d-drips');
 DS.append('ellipse').attr('id','d-halo').style('fill','url(#halofill)');
 DS.append('path').attr('id','d-drop').attr('d',DROP).style('fill','url(#dropfill)').style('stroke','rgba(255,255,255,.85)').style('stroke-width',1.5).style('vector-effect','non-scaling-stroke');
 DS.append('ellipse').attr('id','d-shine').style('fill','rgba(255,255,255,.55)');
 // replay button
 let rb=$('replay');if(!rb){rb=el('div','replay','▶  Watch it melt again');rb.id='replay';$('scene').append(rb);rb.addEventListener('pointerup',e=>{e.stopPropagation();touch();if(S.glacier)play(S.glacier.base,S.glacier.end,false);});}
 charts(g);
}
function setDrop(g,t){
 const c=cumAtF(g,t),f=frac(c),h=DH*Math.sqrt(f);
 d3.select('#d-drop').attr('transform',dropT(DX,DB,h));
 const s=h/2.1;d3.select('#d-halo').attr('cx',DX).attr('cy',DB-s*.75).attr('rx',s*1.35).attr('ry',s*1.45);d3.select('#d-shine').attr('cx',DX-s*.32).attr('cy',DB-1.1*s+s*.15).attr('rx',s*.13).attr('ry',s*.24).attr('transform','rotate(18,'+(DX-s*.32)+','+(DB-1.1*s+s*.15)+')');
 const lost=Math.max(0,-c);const pr=Math.sqrt(lost/LMAX)*300;
 d3.select('#d-pool').attr('rx',pr).attr('ry',pr*.16);
 d3.select('#d-pool-l').text(lost>0.05?'water released: '+f1(lost)+' m over every square metre of ice':'');
 const y=Math.round(t);d3.select('#d-year').text(Math.floor(t));
 const big=$('c-big');big.replaceChildren(document.createTextNode(sg(c)),el('small',null,'m'));big.style.color=iceCol(c);
 $('c-big-l').textContent=(c<=0?'of water lost':'of water gained')+' per square metre of ice, '+(g.base)+'–'+Math.floor(t)+' (water equivalent).';
 const ice=$('c-ice');ice.replaceChildren();
 if(c<-0.5){const th=-c/0.9,fl=Math.round(th/3);ice.append('That is about ',el('b',null,f0(th)+' m'),' of ice thickness'+(fl>=2?', the height of a '+fl+'-storey building.':'.'));}
 else ice.append('Close to balance: this glacier has kept roughly as much ice as it lost.');
 const wc=worldSame(g,Math.floor(t)),wr=$('c-world');wr.replaceChildren('Reference glaciers worldwide over the same measured years: ',el('b',null,sg(wc)+' m'));
 const fy=Math.floor(t);d3.selectAll('#charts .yb').style('opacity',d=>d[0]<=fy?1:.18);
 d3.select('#charts .cursor').attr('x1',cX(t)).attr('x2',cX(t));
 sceneYear=fy;
}
function drip(g,y){
 const r=g.byYear.get(y);if(!r||r[1]==null)return;const b=r[1];const n=Math.min(7,Math.round(Math.abs(b)*2.2));
 const f=frac(cumAt(g,y)),h=DH*Math.sqrt(f),s=h/2.1;const host=d3.select('#d-drips');
 for(let i=0;i<n;i++){
  if(b<0){const x=DX+(Math.random()-.5)*s*.9;const d=host.append('path').attr('d',DROP).attr('transform',dropT(x,DB-6,14)).style('fill','#9feaff').style('opacity',.9);
   d.transition().delay(i*90).duration(700).ease(d3.easeQuadIn).attr('transform',dropT(x+(Math.random()-.5)*30,955,12)).style('opacity',.2).remove();}
  else{const a=Math.random()*Math.PI,x=DX+Math.cos(a)*s*.7,y0=DB-1.1*s-60;const d=host.append('circle').attr('cx',x).attr('cy',y0).attr('r',4).style('fill','#fff').style('opacity',0);
   d.transition().delay(i*90).duration(800).attr('cy',DB-1.1*s+s*.6).style('opacity',.9).transition().duration(300).style('opacity',0).remove();}
 }
}
function play(from,to,first){
 const g=S.glacier;if(anim)anim.stop();d3.select('#d-drips').selectAll('*').remove();
 if(REDUCE){setDrop(g,to);return;}
 const per=Math.max(110,Math.min(190,7200/(to-from)));const dur=(to-from)*per;let lastY=from;setDrop(g,from);
 anim=d3.timer(el=>{const t=from+Math.min(1,el/dur)*(to-from);const fy=Math.floor(t);if(fy>lastY){for(let y=lastY+1;y<=fy;y++)drip(g,y);lastY=fy;}setDrop(g,t);if(el>=dur){anim.stop();anim=null;setDrop(g,to);}},first?600:0);
}
let cX=()=>0;
function charts(g){
 const host=d3.select('#charts');host.selectAll('*').remove();const W=560;
 const yrs=g.series.slice(1);
 // annual balances
 host.append('div').attr('class','ch-t').html('Every year’s balance · <b>down = ice lost</b>, up = ice gained');
 const H1=250,s1=host.append('svg').attr('width',W).attr('height',H1+30);
 const x=d3.scaleBand().domain(YEARS).range([48,W]).padding(.18);cX=t=>Math.max(0,Math.min(W,x(Math.min(Y1,Math.floor(t)))+x.bandwidth()/2));
 const yA=d3.scaleLinear().domain([3,-6]).range([0,H1]).clamp(true);
 s1.append('line').attr('x1',48).attr('x2',W).attr('y1',yA(0)).attr('y2',yA(0)).style('stroke','rgba(255,255,255,.3)');
 [-2,-4].forEach(v=>{s1.append('line').attr('x1',48).attr('x2',W).attr('y1',yA(v)).attr('y2',yA(v)).style('stroke','rgba(255,255,255,.08)');s1.append('text').attr('x',0).attr('y',yA(v)+5).attr('text-anchor','start').style('fill','#56657a').style('font-family','var(--mono)').style('font-size','13px').text(v+' m');});
 s1.selectAll('rect.yb').data(yrs.filter(r=>r[1]!=null)).join('rect').attr('class','yb').attr('x',r=>x(r[0])).attr('width',x.bandwidth()).attr('rx',2)
  .attr('y',r=>r[1]<0?yA(0):yA(r[1])).attr('height',r=>Math.max(2,Math.abs(yA(r[1])-yA(0)))).style('fill',r=>r[1]<0?MELT:GAIN);
 s1.selectAll('text.yl').data([1970,1980,1990,2000,2010,2020]).join('text').attr('class','yl').attr('x',y=>x(y)+x.bandwidth()/2).attr('y',H1+24).attr('text-anchor','middle').style('fill','#93a3b8').style('font-family','var(--mono)').style('font-size','14px').text(String);
 s1.append('line').attr('class','cursor').attr('y1',0).attr('y2',H1).style('stroke','#fff').style('stroke-width',2).style('opacity',.8);
 // cumulative vs the world
 host.append('div').attr('class','ch-t').style('margin-top','34px').html('Running total since '+g.base+' · <b style="color:'+ICE+'">this glacier</b> vs <span style="color:#fff">world reference average</span>');
 const H2=300,s2=host.append('svg').attr('width',W).attr('height',H2+30);
 const wser=YEARS.filter(y=>y>=g.base&&y<=g.end).map(y=>[y,worldSame(g,y)]);
 const lo=Math.min(d3.min(yrs,r=>r[2])||0,d3.min(wser,r=>r[1]),-5),hi=Math.max(d3.max(yrs,r=>r[2])||0,2);
 const yC=d3.scaleLinear().domain([hi,lo]).nice().range([0,H2]);
 yC.ticks(5).forEach(v=>{s2.append('line').attr('x1',48).attr('x2',W).attr('y1',yC(v)).attr('y2',yC(v)).style('stroke',v===0?'rgba(255,255,255,.3)':'rgba(255,255,255,.08)');s2.append('text').attr('x',0).attr('y',yC(v)+5).attr('text-anchor','start').style('fill','#56657a').style('font-family','var(--mono)').style('font-size','13px').text(v+' m');});
 const cx=y=>x(y)+x.bandwidth()/2;
 s2.append('path').datum(wser).attr('d',d3.line().x(r=>cx(r[0])).y(r=>yC(r[1]))).style('fill','none').style('stroke','#fff').style('stroke-width',2).style('stroke-dasharray','6 6').style('opacity',.7);
 s2.append('path').datum([[g.base,null,0]].concat(yrs)).attr('d',d3.line().x(r=>cx(r[0])).y(r=>yC(r[2]))).style('fill','none').style('stroke',ICE).style('stroke-width',4).style('stroke-linejoin','round');
 s2.selectAll('text.yl').data([1970,1980,1990,2000,2010,2020]).join('text').attr('class','yl').attr('x',y=>cx(y)).attr('y',H2+24).attr('text-anchor','middle').style('fill','#93a3b8').style('font-family','var(--mono)').style('font-size','14px').text(String);
 s2.append('line').attr('class','cursor').attr('y1',0).attr('y2',H2).style('stroke','#fff').style('stroke-width',2).style('opacity',.8);
 // touch either chart to jump to a year
 [s1,s2].forEach(s=>s.append('rect').attr('width',W).attr('height',+s.attr('height')).style('fill','transparent').on('pointerdown',e=>{e.stopPropagation();touch();const [mx]=d3.pointer(e);const y=YEARS[Math.max(0,Math.min(NY-1,Math.floor((mx-48)/(W-48)*NY)))];if(anim){anim.stop();anim=null;}const t=Math.max(g.base,Math.min(g.end,y));d3.select('#d-drips').selectAll('*').remove();setDrop(g,t);}));
 host.append('div').attr('class','ch-t').style('margin-top','26px').style('font-size','15px').text('m = metres of water equivalent: the mass lost over each square metre of the glacier, written as a depth of water.');
}

// ---------- idle / attract ----------
function touch(){S.last=performance.now();}
let lastAuto=0,hold=0;
function loop(now){
 const idle=now-S.last;
 if(S.glacier){const left=Math.max(0,1-(idle-50000)/15000);$('idle-bar').style.width=idle>50000?(left*100)+'%':'0';if(idle>65000){closeGlacier();toWorldSoon();touch();S.last=now-20000;}}
 else if(S.view==='region'&&idle>45000){toWorld();touch();S.last=now-25000;}
 else if(S.view==='world'&&idle>25000&&!REDUCE&&!busy){
  if(now-lastAuto>(S.year===Y1?4500:520)){lastAuto=now;setYear(S.year===Y1?Y0:S.year+1);}
 }
 $('prompt').style.opacity=S.glacier?0:1;
 requestAnimationFrame(loop);
}
function toWorldSoon(){setTimeout(toWorld,700);}

// ---------- input hygiene for a public wall ----------
['contextmenu','gesturestart','dblclick'].forEach(ev=>document.addEventListener(ev,e=>e.preventDefault(),{passive:false}));
document.addEventListener('pointerdown',touch);
let mt;document.addEventListener('pointermove',e=>{if(e.pointerType==='mouse'){document.body.classList.remove('hide-cursor');clearTimeout(mt);mt=setTimeout(()=>document.body.classList.add('hide-cursor'),3000);}});
document.addEventListener('keydown',e=>{if(e.key==='f'||e.key==='F'){if(!document.fullscreenElement)document.documentElement.requestFullscreen().catch(()=>{});else document.exitFullscreen();}if(e.key==='Escape'){if(S.glacier)closeGlacier();else toWorld();}});
window.addEventListener('resize',fit);
// test hooks (automated checks only)
window.ICE={state:S,setYear,openRegion:name=>{const r=REG.find(x=>x.name===name);openRegion(r,(S._rings||[]).find(d=>d.r===r));},openGlacier:name=>{const g=GLS.find(x=>x.name===name);openGlacier(g,{x:g._x||960,y:g._y||540});},closeGlacier,toWorld,targets:()=>targets};

fit();header();setYear(Y1,false);
requestAnimationFrame(loop);
})();
