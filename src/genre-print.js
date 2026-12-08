// Eight original screen prints, composed on a 512-unit artboard. Each is rendered once to public/genre-art/<slug>.webp
// (see tools/render-prints.md); the page loads the file, not this code.
const S = 512, TAU = Math.PI * 2;

function seeded(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
function shape(g, path, ink) {
  g.fillStyle = ink;
  g.fill(new Path2D(path));
}
function polygon(g, points, ink) {
  g.beginPath();
  points.forEach(([x,y], i) => i ? g.lineTo(x,y) : g.moveTo(x,y));
  g.closePath(); g.fillStyle = ink; g.fill();
}
function oval(g, x, y, a, b, ink, rotation=0) {
  g.beginPath(); g.ellipse(x,y,a,b,rotation,0,TAU);
  g.fillStyle = ink; g.fill();
}
function line(g, x1,y1,x2,y2, width, ink) {
  g.beginPath(); g.moveTo(x1,y1); g.lineTo(x2,y2);
  g.strokeStyle=ink; g.lineWidth=width; g.stroke();
}
function stroke(g, d, width, ink) {
  g.strokeStyle=ink; g.lineWidth=width; g.stroke(new Path2D(d));
}
function ground(g, color) { g.fillStyle=color; g.fillRect(0,0,S,S); }

// A flight of impossible concrete steps, cut from vermilion and soot.
function alternative(g) {
  const ink='#202325', stone='#e4ddcc';
  ground(g, stone);
  oval(g,166,191,116,116,'#e74630');
  g.save();
  g.beginPath(); g.arc(166,191,116,0,TAU); g.clip();
  for(let y=181;y<316;y+=4.8) for(let x=42;x<287;x+=4.8) {
    const r=(y-178)/110*1.4;
    oval(g,x+(Math.floor(y/4.8)%2)*2.4,y,r,r,'#b53528');
  }
  g.restore();
  // A broken return flight is seen through the larger cantilever.
  polygon(g,[[275,384],[363,259],[456,275],[372,408]],'#aaa89c');
  for(let i=0;i<11;i++) {
    const x=277+i*7.4,y=382-i*10.7;
    line(g,x,y,x+91,y+16,2.5,'#585956');
  }
  const n=16, dx=15, dy=-18.4, startX=22, startY=395, wx=133, wy=36;
  const farX=startX+dx*n+wx, farY=startY+dy*n+wy;
  polygon(g,[[startX+wx,startY+wy],[farX,farY],[farX+7,farY+65],
    [285,374],[246,476],[195,492],[213,404],[startX+wx+4,startY+wy+44]],ink);
  for(let i=n-1;i>=0;i--) {
    const x=startX+dx*i, y=startY+dy*i;
    polygon(g,[[x,y],[x+wx,y+wy],[x+wx+dx,y+wy-5],[x+dx,y-5]],i%4===0?'#f0eada':'#c9c8ba');
    polygon(g,[[x,y],[x+wx,y+wy],[x+wx,y+wy+14],[x,y+14]],ink);
    line(g,x,y+1,x+wx,y+wy+1,1.05,'#94968d');
  }
  polygon(g,[[263,103],[323,39],[455,72],[395,139]],ink);
  polygon(g,[[395,139],[455,72],[458,92],[398,158]],'#777b73');
  for(let i=0;i<9;i++) line(g,271+i*13.4,102+i*3.7,325+i*13.4,46+i*3.4,1.3,'#81857c');
}

// An interlocked tube is engraved as a band of cross sections.
function electronic(g) {
  const cobalt='#2439aa', ink='#141d62';
  ground(g,cobalt);
  for(let i=0;i<3;i++) stroke(g,'M -18 '+(86+13*i)+' L 181 '+(-18+13*i),1.5,'#4566c4');
  for(let i=0;i<3;i++) stroke(g,'M 330 '+(529+13*i)+' L 532 '+(424+13*i),1.5,'#4566c4');
  const steps=120, sides=16, rings=[];
  const position=t=>[(2+.72*Math.cos(3*t))*Math.cos(2*t),(2+.72*Math.cos(3*t))*Math.sin(2*t),1.08*Math.sin(3*t)];
  const unit=v=>{const l=Math.hypot(...v);return v.map(x=>x/l);};
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  function orient([x,y,z]) {
    const cy=y*.91-z*.415, cz=y*.415+z*.91;
    return [x*.958-cy*.286,x*.286+cy*.958,cz];
  }
  for(let i=0;i<steps;i++) {
    const t=i*TAU/steps,p=position(t),b=position(t+.001),a=position(t-.001);
    const tangent=unit(b.map((v,k)=>v-a[k])), side=unit([-tangent[1],tangent[0],0]), up=cross(tangent,side);
    const ring=[];
    for(let j=0;j<sides;j++) {
      const u=j*TAU/sides, n=side.map((v,k)=>v*Math.cos(u)+up[k]*Math.sin(u));
      const xyz=orient(p.map((v,k)=>v+.37*n[k])), normal=orient(n);
      ring.push({xy:[250+75*xyz[0],248-77*xyz[1]],z:xyz[2],normal});
    }
    rings.push(ring);
  }
  const faces=[], palette=['#152061','#173183','#205294','#32799f','#68a7b0','#abd3b7','#e0efae'];
  for(let i=0;i<steps;i++) for(let j=0;j<sides;j++) {
    const f=[rings[i][j],rings[(i+1)%steps][j],rings[(i+1)%steps][(j+1)%sides],rings[i][(j+1)%sides]];
    const n=unit([0,1,2].map(k=>f.reduce((a,v)=>a+v.normal[k],0)));
    if(n[2]<-.15) continue;
    const light=Math.max(0,Math.min(1,.33-.31*n[0]+.45*n[1]+.30*n[2]));
    faces.push({p:f.map(v=>v.xy),z:f.reduce((a,v)=>a+v.z,0),color:palette[Math.round(light*6)],rib:i%2===0});
  }
  faces.sort((a,b)=>a.z-b.z);
  for(const f of faces) {
    polygon(g,f.p,f.color);
    g.strokeStyle=f.color; g.lineWidth=.8; g.stroke();
    if(f.rib) line(g,...f.p[0],...f.p[3],1.15,ink);
  }
}

// A pressure-printed rosette. Each fold has a separate scarlet plate.
function pop(g) {
  ground(g,'#f2a3b3');
  shape(g,'M -26 373 Q 163 294 54 -24 L 0 -24 Z','#fac6c7');
  shape(g,'M 531 326 Q 432 389 402 530 L 529 530 Z','#e58b9d');
  const petal='M -8 24 C -38 13 -72 -32 -69 -88 C -67 -132 -37 -195 -12 -195 C 18 -195 58 -129 56 -84 C 55 -34 22 17 -8 24 Z';
  const fold='M -9 22 C 22 -37 34 -118 -12 -195 C 18 -195 58 -129 56 -84 C 55 -34 22 17 -9 22 Z';
  const cut='M -44 -69 C -54 -103 -37 -152 -22 -169 C -38 -132 -44 -100 -44 -69 Z';
  const angles=[-.13,.78,1.69,2.51,3.47,4.43,5.39], sizes=[.93,1.05,.92,1.10,1,.84,1.07];
  for(let pass=0;pass<2;pass++) {
    for(let i=0;i<angles.length;i++) {
      g.save(); g.translate(237+(pass?0:12),265+(pass?0:14)); g.rotate(angles[i]); g.scale(sizes[i]*1.17,sizes[i]*1.17);
      shape(g,petal,pass?['#ef492f','#f0583a','#ff6240'][i%3]:'#9d355c');
      if(pass) {
        shape(g,fold,i%2?'#ce304a':'#c62c4b');
        g.save();g.clip(new Path2D(fold));
        for(let row=0;row<19;row++) for(let col=0;col<6;col++) {
          const x=7+col*6+(row%2)*3, y=-139+row*6, r=.4+col*.19;
          oval(g,x,y,r,r,'#ae2847');
        }
        g.restore();shape(g,cut,'#ff9471');
      }
      g.restore();
    }
  }
  oval(g,237,265,46,35,'#392d78',-.52);
  oval(g,232,253,31,18,'#f4d66c',-.52);
  stroke(g,'M 211 260 Q 227 245 244 241',2.4,'#fff0a0');
}

// Three physically offset strips of a two-driver sound-system print.
function hiphop(g) {
  const ink='#292727', rust='#e05c32', gold='#dfa639', pale='#ecd49c';
  ground(g,gold);
  polygon(g,[[-18,104],[176,69],[196,66],[205,70],[364,34],[389,65],[405,62],[418,63],[442,53],[548,416],[185,481],[173,478],[67,503]],pale);
  polygon(g,[[411,20],[486,34],[479,470],[399,455]],rust);
  for(let y=0;y<520;y+=8) for(let x=0;x<135;x+=8) {
    const r=1.4+.9*Math.sin(y*.014);
    oval(g,x+((y/8)%2)*4,y,r,r,'#b68b4e');
  }
  function cabinet() {
    polygon(g,[[-147,-158],[142,-158],[161,-143],[161,162],[-129,162],[-147,146]],'#876b49');
    polygon(g,[[-147,-158],[142,-158],[142,146],[-147,146]],ink);
    for(let i=0;i<7;i++) line(g,-117,-120+i*6,-28,-120+i*6,2.6,'#957f60');
    function driver(x,y,r) {
      for(const [f,col] of [[1,'#121e22'],[.94,'#b99e70'],[.90,ink],[.81,'#837758'],[.75,'#393831'],[.66,'#9f8962'],[.605,'#4f493c']]) oval(g,x,y,r*f,r*f,col);
      for(let i=0;i<8;i++) {
        g.beginPath(); g.arc(x,y,r*(.37+i*.032),-2.8,-.70); g.lineWidth=1.4;g.strokeStyle='#beaa7d';g.stroke();
      }
      for(let k=0;k<19;k++) {
        const t=.18+k*.056, c=Math.cos(t), s=Math.sin(t);
        line(g,x+c*.32*r,y+s*.32*r,x+c*.60*r,y+s*.60*r,.85,'#9e8b65');
      }
      oval(g,x,y,r*.30,r*.30,ink);oval(g,x-r*.025,y-r*.04,r*.18,r*.14,'#77684f',-.55);
    }
    driver(80,-96,39); driver(-8,33,104);
  }
  g.save();g.translate(246,253);g.rotate(-.12);
  for(const [top,bottom,offset] of [[-188,-48,-10],[-48,69,9],[69,191,-4]]) {
    g.save();g.beginPath();g.rect(-193,top,394,bottom-top);g.clip();g.translate(offset,0);cabinet();g.restore();
  }
  g.restore();
}

// A brush-cut bell and its curling countershape, printed in brass and teal.
function jazz(g) {
  ground(g,'#19483f');
  shape(g,'M -20 317 C 69 270 65 136 168 35 C 80 77 2 178 -20 228 Z','#276051');
  shape(g,'M 202 534 C 268 420 415 398 540 343 L 540 532 Z','#215648');
  for(let i=0;i<4;i++) stroke(g,'M '+(-27+i*12)+' 433 C 70 352 58 164 161 54',1.65,'#65907d');
  const bend='M 74 113 C 126 68 185 73 198 113 C 215 167 160 242 151 311 C 144 362 171 385 204 381 C 247 376 262 329 266 277 L 308 263 C 313 342 286 424 223 441 C 150 463 94 407 103 322 C 112 243 172 165 169 128 C 165 100 132 94 88 123 Z';
  g.save();g.translate(9,7);shape(g,bend,'#11342e');g.restore();
  shape(g,bend,'#eeca7e');
  shape(g,'M 112 311 C 119 271 147 219 167 190 C 149 229 131 280 124 319 C 118 355 126 385 141 401 C 117 383 106 345 112 311 Z','#b68c50');
  const bell='M 254 329 C 278 270 272 242 251 211 C 307 195 373 169 432 138 C 404 206 357 278 302 326 C 285 339 268 340 254 329 Z';
  shape(g,bell,'#e3af5e');
  g.save();g.clip(new Path2D(bell));
  for(let row=0;row<27;row++) for(let col=0;col<13;col++) {
    const x=254+col*5.5+(row%2)*2.75,y=196+row*5.3,r=.35+(12-col)*.085;
    oval(g,x,y,r,r,'#bf8c4d');
  }
  g.restore();
  shape(g,'M 255 209 C 282 212 389 157 431 133 C 452 121 451 135 431 152 C 393 184 318 226 273 234 C 247 238 239 223 255 209 Z','#f9e3ab');
  shape(g,'M 272 214 C 312 205 381 169 426 143 C 396 170 326 211 283 224 C 274 226 263 223 272 214 Z','#193d35');
  shape(g,'M 69 111 L 92 88 L 118 91 L 90 121 L 69 127 Z','#f4e9cd');
  for(let i=0;i<3;i++) {
    const x=153-i*8,y=230+i*23;line(g,x,y,x+18,y-4,2.4,'#a97e47');oval(g,x+18,y-4,6.6,4.4,'#f5df9c',-.43);
  }
  shape(g,'M 323 356 Q 367 310 422 289 Q 387 316 348 359 L 317 386 Q 311 382 323 356 Z','#d47e51');
}

// A plectrum struck across three strings, the middle one still ringing; its red plate has slipped.
function rock(g) {
  const soot='#1d1b1e', cream='#efe4cb', red='#e2392c', steel='#b9b5ad';
  ground(g,soot);
  polygon(g,[[-10,-10],[522,-10],[522,34],[-10,86]],'#2a2628');
  for(let i=0;i<3;i++) { const y=150+i*96; line(g,-10,y+30,522,y-30,i===1?2.2:1.5,steel); }
  for(let k=0;k<9;k++) {
    const amp=(k-4)*4.4;
    g.beginPath();
    for(let x=-10;x<=522;x+=6) { const t=(x+10)/532, y=276-60*t+amp*Math.sin(t*Math.PI*3); x===-10?g.moveTo(x,y):g.lineTo(x,y); }
    g.strokeStyle='rgba(205,201,190,.72)'; g.lineWidth=1.05; g.stroke();
  }
  const pick='M 0 -150 C 70 -150 125 -110 125 -50 C 125 40 50 120 0 150 C -50 120 -125 40 -125 -50 C -125 -110 -70 -150 0 -150 Z';
  g.save(); g.translate(262,268); g.rotate(.42);
  g.save(); g.translate(15,12); shape(g,pick,red); g.restore();
  shape(g,pick,cream);
  g.save(); g.clip(new Path2D(pick));
  for(let row=0;row<60;row++) for(let col=0;col<50;col++) {
    const x=-130+col*5.4+(row%2)*2.7, y=-155+row*5.4, d=Math.hypot(x+30,y+40)/150, r=Math.max(0,1.9-d*1.55);
    if(r>.15) oval(g,x,y,r,r,'#cbbd9a');
  }
  g.restore();
  g.save(); g.scale(.88,.88); stroke(g,pick,1.7,'#d8cbab'); g.restore();
  g.restore();
  polygon(g,[[352,392],[456,364],[462,386],[358,414]],red);
  for(let i=0;i<9;i++) line(g,356+i*12,398-i*3.2,352+i*12,418-i*3.2,1.4,'#ffb9a8');
}

// Four-point sparkles bursting across the sheet, each printed in two candy plates a hair apart.
function denpa(g) {
  const star=(r,w)=>{const q=r*w;return `M 0 ${-r} Q ${q} ${-q} ${r} 0 Q ${q} ${q} 0 ${r} Q ${-q} ${q} ${-r} 0 Q ${-q} ${-q} 0 ${-r} Z`;};
  ground(g,'#cdb9f3');
  shape(g,'M -20 540 C 120 380 260 300 540 140 L 540 540 Z','#bda4ef');
  shape(g,'M -20 -20 C 160 60 300 20 540 -20 Z','#d9c8f8');
  const random=seeded(31), plates=['#ff5fa2','#ffd94a','#5fe0ff'];
  const stars=[[214,250,150,0],[412,112,52,1],[94,420,44,2],[440,330,30,1],[70,96,28,0],[332,440,36,2],[150,118,20,1],[468,452,18,0],[300,60,14,2],[36,300,16,1]];
  stars.forEach(([x,y,r,c],i) => {
    const w=.11+random()*.04, rot=(i%2?.08:-.06);
    g.save(); g.translate(x,y); g.rotate(rot);
    g.save(); g.translate(r*.06+3,r*.05+3); shape(g,star(r,w),plates[c]); g.restore();
    shape(g,star(r,w),'#fff7ea');
    if(r>100) {
      g.save(); g.clip(new Path2D(star(r,w)));
      for(let row=0;row<62;row++) for(let col=0;col<62;col++) {
        const px=-160+col*5.2+(row%2)*2.6, py=-160+row*5.2, d=Math.hypot(px,py)/r, rr=Math.max(0,1.8-d*2.6);
        if(rr>.2) oval(g,px,py,rr,rr,'#ff8fc0');
      }
      g.restore();
      g.save(); g.scale(.86,.86); stroke(g,star(r,w),1.4,'#ffc3dd'); g.restore();
    }
    g.restore();
  });
  for(let i=0;i<34;i++) { const x=random()*S, y=random()*S, r=1.2+random()*2.4; oval(g,x,y,r,r,plates[i%3]); }
  g.save(); g.translate(214,250); for(let k=0;k<12;k++) { const a=k*TAU/12+.13; line(g,Math.cos(a)*168,Math.sin(a)*168,Math.cos(a)*(186+(k%3)*10),Math.sin(a)*(186+(k%3)*10),1.6,'#8e6fd6'); } g.restore();
}

// A stage before the overture: velvet parted on a lit floor, one chair and a stand waiting.
function orchestral(g) {
  const velvet='#9c1f36', deep='#5e1022', fringe='#e5c27a', floor='#2b2026';
  ground(g,'#3a0d18');
  polygon(g,[[0,356],[512,356],[512,512],[0,512]],floor);
  for(let i=0;i<14;i++) line(g,46+i*33,356,-40+i*45,512,1,'#4a3238');
  oval(g,256,436,196,54,'#d9c08a'); oval(g,256,436,150,40,'#f3e5c3');
  g.save(); g.beginPath(); g.ellipse(256,436,196,54,0,0,TAU); g.clip();
  for(let row=0;row<24;row++) for(let col=0;col<80;col++) { const x=60+col*5+(row%2)*2.5, y=382+row*5, d=Math.hypot((x-256)/196,(y-436)/54), r=Math.max(0,(d-.55)*3.4); if(r>.2) oval(g,x,y,Math.min(r,1.8),Math.min(r,1.8),'#b89a66'); }
  g.restore();
  function curtain() {
    polygon(g,[[0,0],[214,0],[194,150],[122,300],[152,418],[0,470]],velvet);
    for(let i=0;i<7;i++) { const x=16+i*28; g.beginPath(); g.moveTo(x,0); g.quadraticCurveTo(x-12,180,x*.62+58,300); g.quadraticCurveTo(x*.7+66,380,x*.5+78,418); g.strokeStyle=deep; g.lineWidth=i%2?9:4; g.stroke(); }
    polygon(g,[[106,284],[200,262],[204,282],[112,304]],fringe);
    for(let i=0;i<9;i++) line(g,110+i*11,300,106+i*11,318,1.6,fringe);
    for(let i=0;i<16;i++) { const x=i*9.6, y=470-(x/152)*52; line(g,x,y,x+2,y+15,1.4,fringe); }
  }
  g.save(); curtain(); g.restore();
  g.save(); g.translate(512,0); g.scale(-1,1); curtain(); g.restore();
  polygon(g,[[0,0],[512,0],[512,44],[0,44]],deep);
  for(let i=0;i<8;i++) oval(g,32+i*64,44,34,24,'#7e1529');
  for(let i=0;i<64;i++) line(g,4+i*8,60,4+i*8,72,1.2,fringe);
  // the chair and the stand, in silhouette on the lit floor
  const ink='#1a1115';
  polygon(g,[[228,372],[272,372],[276,420],[224,420]],'#241820');
  for(let i=0;i<4;i++) line(g,236+i*9.5,376,235+i*9.5,416,1.5,'#3a2730');
  polygon(g,[[222,420],[278,420],[282,436],[218,436]],ink);
  for(const [x1,x2] of [[224,218],[276,282]]) line(g,x1,436,x2,478,2.6,ink);
  line(g,340,478,340,396,2.8,ink); polygon(g,[[318,404],[366,392],[370,366],[322,378]],ink); stroke(g,'M 322 378 L 370 366',2.2,'#4a3238'); line(g,322,478,358,478,2.8,ink);
}

const makers=[alternative,electronic,pop,hiphop,jazz,rock,denpa,orchestral];
let grainTile;
function grain(g,canvas,index) {
  const random=seeded(7069+index*901);
  if(!grainTile) {
    const tile=canvas.ownerDocument?.createElement('canvas') ??
      (typeof OffscreenCanvas==='function' ? new OffscreenCanvas(128,128) : null);
    if(tile) {
      tile.width=tile.height=128;
      const c=tile.getContext('2d'), data=c.createImageData(128,128), rng=seeded(257);
      for(let i=0;i<data.data.length;i+=4) {
        const value=rng()<.48?245:16;
        data.data[i]=data.data[i+1]=data.data[i+2]=value;data.data[i+3]=Math.floor(rng()*29);
      }
      c.putImageData(data,0,0);grainTile=tile;
    }
  }
  if(grainTile) {
    const texture=g.createPattern(grainTile,'repeat');
    if(texture){ g.fillStyle=texture;g.fillRect(0,0,S,S); }
  }
  for(let i=0;i<210;i++) {
    const x=random()*S,y=random()*S;
    line(g,x,y,x+random()*3.3,y+random()*.9,.45+random()*.7,i%3?'rgba(15,14,20,.18)':'rgba(255,247,218,.28)');
  }
}

/** 0 Alternative, 1 Electronic, 2 Pop, 3 Hip-Hop, 4 Jazz, 5 Rock, 6 Denpa, 7 Orchestral. */
export function drawGenrePrint(canvas,index=0) {
  const g=canvas?.getContext('2d');
  if(!g || !canvas.width || !canvas.height) return;
  const which=Number.isInteger(index) && index>=0 && index<makers.length ? index : 0;
  g.save();
  try {
    g.setTransform(canvas.width/S,0,0,canvas.height/S,0,0);
    g.globalAlpha=1;g.globalCompositeOperation='source-over';g.lineCap='butt';g.lineJoin='round';
    makers[which](g);
    grain(g,canvas,which);
  } finally { g.restore(); }
}
