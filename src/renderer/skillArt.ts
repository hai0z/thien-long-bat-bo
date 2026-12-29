import type { VisualEffect } from '../types/game';

const tau = Math.PI * 2;
const outlines = new Map<string, Path2D>();

// The same effect coordinates and timing are sent to the PvP guest.
export function drawArt(c: CanvasRenderingContext2D, e: VisualEffect, p: number) {
  const x = e.x ?? 0, y = e.y ?? 0, r = e.radius ?? 60;
  const length = Math.hypot((e.x2 ?? x) - x, (e.y2 ?? y) - y);
  const col = e.color ?? '#edb47a', light = '#fff8db';
  const rise = 1 - (1 - p) ** 3;
  c.translate(x, y);
  c.lineJoin = c.lineCap = 'round';
  c.globalAlpha *= Math.min(1, (1 - p) * 4);
  function glyph(d: string, fill: string, stroke = light, w = 1.2) {
    if (!outlines.has(d)) outlines.set(d, new Path2D(d));
    const path = outlines.get(d)!;
    c.fillStyle = fill; c.fill(path);
    c.strokeStyle = stroke; c.lineWidth = w; c.stroke(path);
  }
  function at(x: number, y: number, a: number, size: number, fn: () => void) {
    c.save(); c.translate(x,y); c.rotate(a); c.scale(size,size); fn(); c.restore();
  }
  function trail(points: number[], width: number, color = col) {
    c.beginPath();
    c.moveTo(points[0],points[1]);
    for (let i = 2; i < points.length; i += 2) c.lineTo(points[i],points[i + 1]);
    for (const [w, tint] of [[width * 2.4, color + '32'], [width, color], [width * 0.28, light]] as const) {
      c.strokeStyle = tint; c.lineWidth = w; c.stroke();
    }
  }
  function ring(size: number, tint: string, width = 2, fill = false) {
    c.beginPath(); c.arc(0,0,size,0,tau);
    if (fill) {c.fillStyle = tint + '19'; c.fill();}
    c.strokeStyle = tint; c.lineWidth = width; c.stroke();
  }
  function star() {
    glyph('M-4 -4L0 -19L4 -4L14 0L4 4L0 19L-4 4L-14 0Z', col);
    glyph('M0 -9L3 0L0 9L-3 0Z',light);
  }
  function swallow() {
    glyph('M18 0L7 -4Q-3 -30 -27 -36Q-12 -23 -14 -12L-6 -4L-31 -10L-18 0L-31 10L-6 4L-14 12Q-12 23 -27 36Q-3 30 7 4Z','#6644a9',col,2);
    glyph('M12 0L-6 -3L-18 0L-6 3Z',light);
    trail([-17,-27,-2,-6,8,0,-2,6,-17,27],2);
  }
  function petal() {
    glyph('M0 0C-24 -17 -17 -38 -4 -36L0 -31L4 -36C17 -38 24 -17 0 0Z','#e04c79c9','#ffc5d4');
    glyph('M0 -2L-4 -21L0 -14L4 -21Z','#ffe2c9');
  }
  function crystal() {
    glyph('M26 0L-4 -9L-18 0L-4 9Z','#9df1ff');
    glyph('M21 0L-7 -2L-13 1L-5 6Z','#4b84ca');
  }
  function fissure(size: number, n: number) {
    for (let i=0;i<n;i++) {
      const d = size * (0.83 + 0.16 * Math.sin(i * 25.7));
      at(0,0,tau * i/n,1,()=>{
        trail([0,0,0.31*d,7,0.5*d,-8,0.78*d,5,d,0],6);
        trail([d*0.5,-8,d*0.63,-18,d*0.8,-20],2);
        at(d*0.73, -12*p, i+3*p, 0.55+p, () => glyph('M-9 -6L2 -10L10 0L4 9L-11 3Z','#613325','#ffb657'));
      });
    }
  }
  function ribbon(size: number, width: number, sweep: number) {
    c.beginPath();
    c.arc(0,0,size,-sweep,sweep);
    c.quadraticCurveTo(size*1.15,0,size*Math.cos(sweep),-size*Math.sin(sweep));
    c.fillStyle = col+'45';
    c.fill();
    c.strokeStyle = col;
    c.lineWidth = width;
    c.stroke();
  }
  function sword(size: number) {
    at(0,0,0,size,()=>{
      glyph('M35 0L23 -5L-20 -4L-26 0L-20 4L23 5Z','#8df2eb');
      glyph('M29 0H-19L21 4Z','#3287a4');
      glyph('M-20 -12L-15 -6L-16 6L-20 12L-22 3H-34V-3H-22Z','#efbe62');
    });
  }
  // The spark wake is anchored to the impact, with a separate travel speed for each style.
  if (e.text === 'mdb_r' || e.text === 'tsdl_e' || e.text === 'tvs_r' || e.text === 'fracture') {
    for (let i=0;i<26;i++) {
      const u = (p + i * 0.618) % 1;
      const a = i * 2.4 + p;
      const d = r * (e.text==='fracture' ? u : 1-u);
      at(d*Math.cos(a), d*Math.sin(a), a, 0.1 + 0.22*Math.sin(Math.PI*u), star);
    }
  }
  switch (e.text) {
    case 'nest':
      c.translate(0,-30);
      c.globalAlpha*=0.66;
      for (let i=0;i<2;i++) {
        const a=tau*(p*2+i/2);
        at(42*Math.cos(a),18*Math.sin(a),Math.cos(a)>0?Math.PI:0,0.5,swallow);
      }
      c.scale(1,0.41);
      ring(48,col,2,true);
      break;
    case 'thread': {
      c.translate(0,-24); c.rotate(e.angle??0);
      const tip=length*Math.min(1,0.1+3*p);
      for(const sign of [-1,1]){
        const path=[];
        for(let i=0;i<=18;i++) {
          const t=i/18;
          path.push(tip*t,sign*13*Math.sin(t*Math.PI)*Math.cos(t*8-p*9));
        }
        trail(path,2.4,sign===1?'#d5a7ff':'#9277f3');
      }
      at(tip,0,p*4,0.88,star);
      break;
    }
    case 'fault':
      ring(r*rise,col,2);
      for(let i=0;i<8;i++) at(0,0,tau*i/8,1,()=>{
        const d=r*rise;
        trail([d*0.28,0,d*0.7,7,d*0.78,-2,d,4],3);
        at(d*0.9, -Math.sin(p*Math.PI)*23,i+p*5,0.65+0.45*Math.sin(i),()=>{
          glyph('M-11 4L-4 -12L12 -5L8 8L-3 10Z','#572723','#ffb25c');
          glyph('M-11 4L-4 -12L2 -2Z','#ffc578');
        });
      });
      break;
    case 'bloom':
      c.globalAlpha*=0.78;
      ring(r,col,1.8,true);
      for(let i=0;i<10;i++)at(0,0,tau*i/10+0.55*p,1,()=>{
        const d=r*(0.25+rise*0.69);
        at(d,0,Math.PI/2+p*2,0.7,petal);
        if(i%2===0)at(d*0.76,0,Math.PI,0.54,crystal);
      });
      break;
    case 'mirror_cut':
      c.translate(0,-31); c.rotate(e.angle??0);
      for(const side of [-1,1]){
        const path=[];
        for(let i=0;i<=24;i++){
          const a=i/24;
          path.push(length*a,side*58*Math.sin(Math.PI*a)*Math.cos(Math.PI*p));
        }
        trail(path,3,side>0?'#69ffe8':'#68b4ff');
        at(length*rise,side*58*Math.sin(Math.PI*rise)*Math.cos(Math.PI*p),0,1,()=>sword(1.3));
      }
      break;
    case 'mdb_q':
      c.translate(0,-32); c.rotate(e.angle ?? 0);
      trail([0,0,length,0],10*(1-p)+2,'#e6ceff');
      for (const side of [-1, 1]) {
        const arc = [];
        for (let i = 0; i <= 14; i++) {
          const t = i / 14;
          arc.push(length * t, side * 34 * Math.sin(t * Math.PI));
        }
        trail(arc, 3.2 * (1 - p) + 0.8, side > 0 ? '#ffdfa4' : '#bd8aff');
      }
      for (let i=0;i<5;i++) at(length*(i+1)/6,0,p*3+i,0.82,star);
      at(length*rise,0,0,1.08,swallow);
      break;
    case 'mdb_w':
      at(0,-40-44*p,0,1.25+0.95*p,swallow);
      for (let i=0;i<6;i++) at(0,-15,tau*i/6+p,1,()=>at(r*rise,0,0,0.48,swallow));
      break;
    case 'mdb_e':
    case 'mdb_r': {
      const ult=e.text==='mdb_r', n=ult?7:4, t=Math.min(1,p/(ult?0.34:0.48));
      ring(r, ult ? '#e6ceff' : col, ult ? 3.5 : 2.0, true);
      if (ult) {
        // PRO MAX Đẩu Chuyển Tinh Di Grandmaster Domain: twin counter-rotating cosmic mirror rings & golden 7-star aura!
        ring(r * 0.82, '#ffdfa4', 2.2);
        ring(r * (0.28 + 0.12 * Math.sin(p * 16)), '#d2a6ff', 2.6, true);
        for (let m = 0; m < 7; m++) {
          const ma = tau * m / 7 - p * 3.2;
          at(Math.cos(ma) * r * 0.9, Math.sin(ma) * r * 0.9, ma + p * 3, 0.82, star);
        }
      }
      const radius=r*(1-t**4);
      const points=[];
      for(let i=0;i<=n;i++) {
        const a=t*tau*0.45+tau*i*(ult?3:1)/n;
        points.push(Math.cos(a)*radius,Math.sin(a)*radius);
      }
      trail(points, ult ? 3.8 : 3.0, ult ? '#ffdfa4' : col);
      for(let i=0;i<n;i++) at(points[i*2],points[i*2+1],tau*i/n+p*2,ult?1.2:0.78,star);
      if (ult) at(0,-16,p*1.6,2.05,swallow);
      if(t===1 && p < 0.65) ring(r*(p-0.34)*3.2,light,ult?10:7);
      break;
    }
    case 'tvs_q':
      c.rotate(e.angle ?? 0);
      at(length*Math.min(1,p*2),-14,0,1,()=>ribbon(61,3,1.25));
      for (let j=-2;j<=2;j++) {
        const d=length*Math.min(1,p*2);
        trail([d*p,j*22,d,j*15,d+14,j*10],6);
      }
      break;
    case 'tvs_w':
      for(let i=0;i<8;i++) at(0,-34,tau*i/8+p,1,()=>at(0,-r*rise,0,1,()=>{
        glyph('M-20 9L-19 -7L0 -15L19 -7L20 9L0 18Z','#7f3829','#ffda83',2);
        glyph('M-9 0L0 -7L9 0L0 10Z','#ffaf40');
      }));
      break;
    case 'tvs_e':
    case 'fracture':
      ring(r*rise,col,4,true);
      if(e.text==='fracture') {
        const height=105*Math.sin(p*Math.PI);
        for(let i=-2;i<=2;i++)at(i*r*0.29,0,0,1,()=>{
          const h=height*(1-0.19*Math.abs(i));
          const g=c.createLinearGradient(0,0,0,-h);
          g.addColorStop(0,'#ffb7399a');g.addColorStop(1,'#ff6e1900');
          c.fillStyle=g;c.fillRect(-19,-h,38,h);
          trail([-10,0,0,-h*0.44,8,-h*0.75],1.5);
        });
      }
      if(e.text==='fracture') for(let j=0;j<10;j++) {
        at(0,0,j*tau/10,1,()=>at(r*rise*0.86,0,0,1-p,()=>{
          glyph('M-28 0L20 -10L49 1L20 7Z','#e18139aa','#ffeb91');
        }));
      }
      fissure(r*rise,e.text==='fracture'?12:6);
      break;
    case 'tvs_r':
      ring(r,col,2,true); ring(90,light,2);
      for(let i=0;i<4;i++) at(0,0,i*tau/4,1,()=>at(r*(1-p),0,0,1,()=>glyph('M0 0L32 -15L23 0L32 15Z',col)));
      break;
    case 'tsdl_q':
    case 'harvest':
      c.translate(0,-26); c.rotate(e.angle ?? 0);
      trail([length*Math.max(0,p-0.28),0,length*p,0],5,'#8ee4ff');
      at(length*p,0,0,1,crystal);
      for(let i=0;i<4;i++) at(length*p-i*21,11*Math.sin(i+p*9),p*4+i,0.34,petal);
      break;
    case 'tsdl_w':
      c.rotate(e.angle ?? 0);
      for(let i=0;i<8;i++) at(length*i/7,26*Math.cos(2*i+p),p*3+i,0.55,()=>{
        for(let j=0;j<5;j++){c.rotate(tau/5);petal();}
      });
      break;
    case 'tsdl_e':
    case 'tsdl_r': {
      const ult=e.text==='tsdl_r', n=ult?8:5, t=Math.min(1,p/(ult?0.43:0.68));
      ring(r,col,2,true);
      for(let i=0;i<n;i++) at(0,0,tau*i/n+p,1,()=>{
        const extent=r*(1-t**3);
        if(ult){
          trail([0,0,extent,0],2,'#7ddcff');
          at(extent,0,Math.PI,1.25,crystal);
        }
        at(0,-(ult ? 56 : 34)*(1-t),0,ult ? 1.6 : Math.max(0.15,extent/49),()=>{
          c.globalAlpha*=0.76;
          petal();
        });
      });
      if(t===1)for(let i=0;i<12;i++)at(0,0,tau*i/12,1,()=>at((p-0.4)*r,0,0,0.84,crystal));
      break;
    }
    case 'ltt_q':
      c.translate(0,-26); c.rotate(e.angle ?? 0);
      for (const side of [-1, 1]) {
        const arc = [];
        for (let i = 0; i <= 14; i++) {
          const u = i / 14;
          arc.push(length * u, side * 48 * Math.sin(u * Math.PI));
        }
        trail(arc, 3.2 * (1 - p) + 0.8, side > 0 ? '#75ffe1' : '#ffd777');
      }
      at(length*p,0,0,1.22,()=>{
        glyph('M-27 -47Q70 0 -27 47Q25 0 -27 -47Z','#75ffe1c8','#fff6d6',3.2);
        trail([-86,0,16,0],5,'#75ffe1');
      });
      break;
    case 'ltt_w':
      c.rotate(e.angle ?? 0);
      for(let j=-1;j<=1;j++){
        const line=[];
        for(let i=0;i<=20;i++)line.push(i*length/20,j*36*Math.sin(i*Math.PI/20)+14*Math.sin(i*0.5+6*p));
        trail(line,3.6,j===0?'#ffd777':'#75ffe1');
      }
      break;
    case 'ltt_e':
      c.rotate(e.angle ?? 0);
      ribbon(r*rise,3.6,0.9);
      for(let i=0;i<7;i++)at(0,0,(i-3)*0.3,1,()=>{
        trail([0,0,r*rise,0],3.2,i%2===0?'#75ffe1':'#ffd777');
        at(r*rise,0,0,1.12,()=>sword(1.05));
      });
      break;
    case 'ltt_r':
      c.translate(0,-22); c.rotate(e.angle ?? 0);
      trail([0,0,length,0],16*(1-p)+2,'#75ffe1');
      for (const side of [-1,1]){
        c.beginPath();
        c.moveTo(0,0);
        c.quadraticCurveTo(length*0.5,side*130*p,length,0);
        c.quadraticCurveTo(length*0.5,side*100*p,0,0);
        c.fillStyle=side>0?'#75ffe19a':'#96b3ff9e';
        c.fill(); c.strokeStyle=light; c.lineWidth=1.4; c.stroke();
      }
      for(let i=0;i<7;i++)at(length*i/6,(i%2?1:-1)*p*72,0,1.1-p*0.8,star);
      at(length*rise,0,0,1,()=>sword(2.05));
      break;
    case 'spatial_rift': {
      // Mộ Dung Bác [W]: Space-time inversion warp link & cosmic opening ring (NO shadow clone!)
      c.rotate(e.angle ?? 0);
      ring(r * (0.55 + 0.45 * rise), '#bd8aff', 3.2, true);
      ring(r * 0.65 * (1 - p * 0.4), '#ffdfa4', 2);
      if (length > 20) {
        for (const side of [-1, 1]) {
          const pts: number[] = [];
          for (let i = 0; i <= 14; i++) {
            const u = i / 14;
            pts.push(length * u, side * 26 * Math.sin(u * Math.PI) * (1 - p * 0.6));
          }
          trail(pts, 3.2 * (1 - p) + 0.8, side > 0 ? '#ffdfa4' : '#d2a6ff');
        }
      }
      for (let i = 0; i < 6; i++) {
        const a = tau * i / 6 + p * 3.5;
        at(Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.38, a, 0.55, star);
      }
      break;
    }
    case 'cross_star': {
      // Mộ Dung Bác [Q/E/R]: Blazing 90° Cross-Star Astral Slash!
      c.translate(0, -24);
      c.rotate(e.angle ?? 0);
      const half = Math.max(85, length * 0.5);
      const mid = length > 20 ? length * 0.5 : 0;
      trail([mid - half, 0, mid + half, 0], 11 * (1 - p) + 2, '#ffe49e');
      trail([mid, -half * 0.75, mid, half * 0.75], 8 * (1 - p) + 1.5, '#d2a6ff');
      at(mid, 0, p * 3, 1.45 * (1 - p * 0.35), star);
      break;
    }
    case 'silk_whip': {
      // Lý Thu Thủy [E]: Twin Luminous White-Jade Silk Ribbons sweeping a wide crescent fan!
      c.rotate(e.angle ?? 0);
      ribbon(r * rise, 3.8, 0.94);
      for (const side of [-1, 1]) {
        const pts: number[] = [];
        for (let i = 0; i <= 18; i++) {
          const u = i / 18;
          const dist = r * rise * u;
          const wave = side * (42 * u + 22 * Math.sin(u * Math.PI * 2.5 - p * 8));
          pts.push(dist, wave);
        }
        trail(pts, 4.4 * (1 - p * 0.55), side > 0 ? '#dafffa' : '#75ffe1');
      }
      for (let i = -2; i <= 2; i++) {
        at(0, 0, i * 0.32, 1, () => at(r * rise * 0.88, 0, 0, 0.9, crystal));
      }
      break;
    }
    case 'prism_shatter': {
      // Lý Thu Thủy [E/R]: Explosive Fan of Faceted Rainbow-Jade Crystal Shards!
      c.rotate(e.angle ?? 0);
      ring(r * 0.38 * rise, '#9effed', 4, true);
      for (let i = 0; i < 13; i++) {
        const spread = ((i / 12) - 0.5) * 2.1;
        const d = r * (0.28 + 0.72 * rise) * (0.78 + 0.22 * Math.sin(i * 4.3));
        at(0, 0, spread, 1, () => {
          trail([d * 0.22, 0, d, 0], 3.2 * (1 - p) + 0.8, i % 3 === 0 ? '#ffd777' : i % 2 === 0 ? '#75ffe1' : '#96d8ff');
          at(d, 0, 0, 1.15 - p * 0.35, crystal);
        });
      }
      break;
    }
    case 'prism_cage': {
      // Lý Thu Thủy [R]: 6-Mirror Hexagonal Prism Cage around the target arena!
      ring(r, '#75ffe1', 2.8, true);
      ring(r * 0.84, '#ffd777', 1.6);
      const pts: number[] = [];
      for (let k = 0; k <= 6; k++) {
        const a = (e.angle ?? 0) + (k * tau) / 6;
        pts.push(Math.cos(a) * r, Math.sin(a) * r);
      }
      trail(pts, 2.8, '#75ffe1');
      // 6 Tall Luminous Crystal Mirror Panels standing at the hexagon vertices
      for (let k = 0; k < 6; k++) {
        const a = (e.angle ?? 0) + (k * tau) / 6;
        const vx = Math.cos(a) * r;
        const vy = Math.sin(a) * r;
        c.save();
        c.translate(vx, vy);
        c.fillStyle = k % 2 === 0 ? 'rgba(117, 255, 225, 0.55)' : 'rgba(255, 228, 138, 0.45)';
        c.strokeStyle = '#ffffff';
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(-14, 0);
        c.lineTo(14, 0);
        c.lineTo(10, -56 * Math.min(1, p * 4));
        c.lineTo(-10, -56 * Math.min(1, p * 4));
        c.closePath();
        c.fill();
        c.stroke();
        c.restore();
      }
      break;
    }
  }
}
