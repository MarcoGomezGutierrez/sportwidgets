// Beast generator: pixel creature on a 28x28 grid, drawn only with rectangles (reusable in Scriptable).
// build(form 1-10, {speed,endurance,strength} 0-3, level 1-50) -> grid of color keys; toSvg(grid, scale) -> SVG string.
const W=28, CX=13.5, G=27;
const FORM_START_LEVELS=[1,4,8,13,19,26,33,40,46,50];
const PAL={m:'#5f7ea8',d:'#34495f',l:'#cfdcec',a:'#ff8a3d',e:'#1c1c24',w:'#ffffff',
 v:'#35d0c8',V:'#1d8f89',u:'#8a5cd6',U:'#4f2f92',s:'#e24b4a',S:'#a32d2d',A:'#d9561a',
 // auras: speed 1-3, endurance 4-6, strength 7-9, neutral o/O/0
 '1':'#7fe6df','2':'#b8fff6','3':'#f2fffd','4':'#b08cf0','5':'#d9c4ff','6':'#f6eeff','7':'#ff7a6e','8':'#ffb09a','9':'#fff0e8','o':'#ffb347','O':'#ffd75e','0':'#fff6c8'};
const FORMS=[[4.5,4,3,2.5,1,2],[4.5,4,3.5,3,1,3],[5,4.5,4,3.5,2,3],[5,4.5,4.5,4,2,4],[5.5,5,5,4,2,4],
 [5.5,5,5.5,4.5,2,4],[6,5,6,4.5,2,5],[6,5.5,6.5,5,2,5],[6.5,5.5,7,5,2,5],[6.5,5.5,7.5,5,2,5]];
function build(form,t,level){
 level=level||FORM_START_LEVELS[form-1];
 const wSpeed=t.speed/3, wEndu=t.endurance/3, wStr=t.strength/3;
 const g=Array.from({length:W},()=>Array(W).fill('.'));
 const P=(x,y,c)=>{x=Math.round(x);y=Math.round(y);if(x>=0&&x<W&&y>=0&&y<W)g[y][x]=c};
 const PM=(x,y,c)=>{P(x,y,c);P(27-x,y,c)};
 const inE=(x,y,cx,cy,rx,ry)=>((x-cx)/rx)**2+((y-cy)/ry)**2<=1;
 const ell=(cx,cy,rx,ry,c,only)=>{for(let y=0;y<W;y++)for(let x=0;x<W;x++)if(inE(x,y,cx,cy,rx,ry)&&(!only||only(x,y)))P(x,y,c)};
 const ellM=(cx,cy,rx,ry,c)=>{for(let y=0;y<W;y++)for(let x=0;x<W;x++)if(inE(x,y,cx,cy,rx,ry))PM(x,y,c)};
 let [hrx,hry,brx,bry,lh,eh]=FORMS[form-1];
 const adult=form>=3;
 const dv=Math.max(0,Math.min(1,(form-3)/4)); // how much the face diverges by branch
 const sh=Math.max(2,brx*(1+0.34*wStr+0.20*wSpeed-0.30*wEndu));
 const wa=Math.max(1.8,brx*(1+0.08*wStr+0.02*wSpeed-0.38*wEndu));
 hrx=hrx*(1+(0.14*wStr-0.10*wSpeed-0.04*wEndu)*dv);
 hry=hry*(1+(0.10*wSpeed-0.05*wStr)*dv);
 if(adult)lh=lh+Math.round(2*wEndu*(form>=5?1:0.5)+1*wSpeed*(form>=5?1:0));
 eh=eh+Math.round((2.5*wSpeed-1.5*wStr)*dv);
 const bcy=G-lh-bry, hcy=bcy-bry-hry+2, top=bcy-bry;
 eh=Math.max(1,Math.min(eh,Math.floor(hcy-hry*0.7)));
 const armW=adult?Math.max(2,2+Math.round(3.6*wStr+1.2*wSpeed-0.8*wEndu)):0;
 const armL=adult?5+Math.round(2.4*wStr+0.6*wSpeed):0;
 const mx=Math.max(t.speed,t.endurance,t.strength);
 const dom=[];if(mx>0){if(t.speed===mx)dom.push('v');if(t.endurance===mx)dom.push('u');if(t.strength===mx)dom.push('s')}
 // ---- AURA by level: always drawn first, fills the whole background ----
 const I=Math.min(1,level/50);
 if(I>=0.2){const th=dom.length===1?dom[0]:'n';const ch={v:['1','2','3'],u:['4','5','6'],s:['7','8','9'],n:['o','O','0']}[th];
  const ry=8+5.5*I, rx=7.5+6*I, cy=G-ry+0.5; // anchored to the ground
  for(let y=0;y<W;y++)for(let x=0;x<W;x++){
   const nx=(x-CX)/rx,ny=(y-cy)/ry,d=Math.sqrt(nx*nx+ny*ny),ang=Math.atan2(ny,nx);
   const fl=I>=0.5?1+0.14*I*Math.abs(Math.sin(4*ang+1))*(ny<0?1.9:0.5):1,dd=d/fl;
   if(dd>1)continue;
   if(dd>0.84){ if(I>=0.5||(x+y)%2===0)P(x,y,ch[0]) }
   else if(dd>0.68&&I>=0.3)P(x,y,ch[1]);
   else P(x,y,I>=0.7?ch[2]:I>=0.3?ch[1]:ch[0]);
  }}
 // ---- solid mane attached to the head (with spikes) ----
 if(form>=4){const k=Math.min(2.2,0.8+(form-3)*0.22), amp=Math.min(2.6,0.9+(form-3)*0.25), N=form>=8?8:6;
  const mcx=CX,mcy=hcy+0.3;
  for(let y=0;y<W;y++)for(let x=0;x<W;x++){
   if(y>hcy+hry*0.55)continue;
   const nx=(x-mcx)/(hrx+k),ny=(y-mcy)/(hry+k),d=Math.sqrt(nx*nx+ny*ny);
   const ang=Math.atan2(ny,nx),tri=Math.abs(((ang*N/(2*Math.PI))%1+1)%1-0.5)*2;
   const reach=1+amp*tri/(hrx+k)*1.6;
   if(d<=reach*0.9&&!inE(x,y,CX,hcy,hrx,hry)){
     const inner=inE(x,y,CX,hcy,hrx+1.2,hry+1.2);
     P(x,y,inner?'A':'a')}}}
 // ---- trapezoid torso ----
 const rows=[];
 for(let y=Math.floor(top);y<=Math.ceil(bcy+bry);y++){const u=(y-bcy)/bry;if(Math.abs(u)>1)continue;
  const base=sh+(wa-sh)*(u+1)/2, hw=base*Math.sqrt(1-Math.pow(Math.abs(u),4));
  rows.push([y,hw]);for(let x=0;x<W;x++)if(Math.abs(x-CX)<=hw)P(x,y,'m')}
 if(adult&&mx>0)rows.forEach(([y,hw],i)=>{if(i<2||i>=rows.length-1)return;const c=dom[Math.min(dom.length-1,Math.floor((i-2)/(rows.length-3)*dom.length))];for(let x=0;x<W;x++)if(Math.abs(x-CX)<=hw-1.4)P(x,y,c)});
 else ell(CX,bcy+1,wa*0.6,bry*0.6,'l');
 // ---- legs ----
 const legW=1+Math.round(1+0.8*wStr+1.0*wSpeed-0.8*wEndu);
 const lx=Math.round(CX-Math.max(2,wa*0.5)),lx0=lx-Math.floor(legW/2);
 for(let i=0;i<lh;i++){const y=G-lh+1+i;for(let k=0;k<legW;k++)PM(lx0+k,y,((t.speed>=2&&i>=lh-1)||(t.speed>=3&&i===0))?'v':'m')}
 if(form>=7){PM(lx0,G,'w');PM(lx0+legW-1,G,'w')}
 // ---- arms ----
 if(adult){const acx=CX-sh-armW/2+1.4;
  const ya=top+armL*0.32+1, yb=top+armL*0.78+1;
  ellM(acx,ya,armW/2+0.3,armL*0.40,'m');
  ellM(acx+0.2,yb,Math.max(1,armW/2-0.9),armL*0.30,'m');
  if(wStr>=0.6)PM(Math.round(acx),Math.round(top+armL*0.25+1),'l');
  PM(Math.round(acx),Math.round(top+armL+2),'d');PM(Math.round(acx)+1,Math.round(top+armL+2),'d');
  const band=(y,c)=>{const yy=Math.round(y);for(let x=0;x<14;x++)if(g[yy][x]==='m')PM(x,yy,c)};
  if(t.speed>=1)band(yb+1,'v'); if(t.speed>=2)band(ya-1,'v'); if(t.speed>=3)band(ya+1,'V')}
 // ---- ears ----
 const roundEars=wStr*dv>=0.5&&wStr>wSpeed;
 if(roundEars){const ex=CX-hrx*0.85,ey=hcy-hry*0.7;ellM(ex,ey,2.2,2.2,'m');ellM(ex+0.3,ey+0.3,1,1,'d')}
 else for(let i=0;i<eh;i++){const ex=Math.round(CX-hrx*0.7)+Math.floor(i/3);const ey=Math.round(hcy-hry*0.7)-i;PM(ex,ey,'m');PM(ex+1,ey,'m');if(i<eh-1)PM(ex+2,ey,'m');PM(ex+1,ey+1,'d')}
 // ---- head ----
 ell(CX,hcy,hrx,hry,'m');
 const mzw=hrx*(0.5+0.2*wStr*dv-0.12*wSpeed*dv), mzh=hry*(0.38+0.10*wSpeed*dv);
 ell(CX,hcy+hry*0.45,mzw,mzh,'l');
 P(13,Math.round(hcy+hry*0.3),'d');P(14,Math.round(hcy+hry*0.3),'d');
 const ex=Math.round(CX-hrx*0.48),ey=Math.round(hcy-hry*0.15);
 const ec=form>=8?'a':'e';PM(ex,ey,ec);if(form>=3)PM(ex,ey+1,ec);if(form<8)PM(ex+1,ey,'w');
 if(wStr*dv>=0.5){PM(ex,ey-1,'d');PM(ex+1,ey-1,'d')}
 if(form>=5)PM(Math.round(CX-1.5),Math.round(hcy+hry*0.75),'w');
 if(wStr*dv>=0.65){PM(Math.round(CX-3),Math.round(hcy+hry*0.7),'w');PM(Math.round(CX-3),Math.round(hcy+hry*0.7)+1,'w')}
 if(mx>=1&&adult){const y=Math.round(hcy-hry*0.5);for(let x=0;x<W;x++)if(inE(x,y,CX,hcy,hrx,hry))P(x,y,dom[0])}
 return g;
}
function toSvg(g,sc){let o='';g.forEach((r,y)=>r.forEach((c,x)=>{if(c!=='.')o+=`<rect x="${x*sc}" y="${y*sc}" width="${sc}" height="${sc}" fill="${PAL[c]}"/>`}));return `<svg xmlns="http://www.w3.org/2000/svg" width="${W*sc}" height="${W*sc}" viewBox="0 0 ${W*sc} ${W*sc}" shape-rendering="crispEdges">${o}</svg>`}
if(typeof module!=='undefined')module.exports={build,toSvg,PAL,FORMS,W,FORM_START_LEVELS};
