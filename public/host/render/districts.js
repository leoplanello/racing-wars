import { cityBlocks } from '/sim/cityBlocks.js';
import * as THREE from 'three';

// Coordenadas locais: x segue a rua, z aponta para a direita. Uma instância por peça,
// agrupada por região e geometria para a TV e o celular descartarem bairros distantes.
export function buildDistricts(track, parent) {
  const shapes = {box:new THREE.BoxGeometry(), ball:new THREE.SphereGeometry(.5,10,7),
    tube:new THREE.CylinderGeometry(.5,.5,1,12), cone:new THREE.CylinderGeometry(.28,.5,1,10)};
  const material = new THREE.MeshStandardMaterial({roughness:.84,flatShading:true});
  const ink=0x17263b, cream=0xffedcd, glass=0x285370, gold=0xffb431;
  const colors=[0xd45a38,0xf3a35c,0x36a4ac,0xffdb93,0xde7771,0xb55840];
  const bins=new Map(), frame=new THREE.Object3D(), part=new THREE.Object3D();
  function place(s,d=0) {
    const p=track.pointAt(s);
    frame.position.set(p.x+p.nx*d,track.elevAt(s),p.z+p.nz*d);
    frame.rotation.y=-Math.atan2(p.tz,p.tx);
    frame.updateMatrix();
  }
  function shape(type,x,y,z,w,h,l,c,rx=0,rz=0) {
    part.position.set(x,y,z); part.scale.set(w,h,l); part.rotation.set(rx,0,rz); part.updateMatrix();
    if(!bins.has(type)) bins.set(type,[]);
    bins.get(type).push([new THREE.Matrix4().multiplyMatrices(frame.matrix,part.matrix),c]);
  }
  const box=(...a)=>shape('box',...a);
  const party = new THREE.Group(), ruins = new THREE.Group();
  parent.add(party,ruins);
  ruins.visible = false;
  function flush(target = parent) {
    for(const [type,list] of bins) {
      const m=new THREE.InstancedMesh(shapes[type],material,list.length);
      list.forEach(([matrix,c],i)=>{m.setMatrixAt(i,matrix);m.setColorAt(i,new THREE.Color(c))});
      m.receiveShadow=true;
      target.add(m);
    }
    bins.clear();
  }
  function house(x,z,w,h,depth,c,floors,side,hotel=false) {
    const face=z-side*depth/2;
    box(x,h/2-2,z,w,h+4,depth,c);
    box(x,h,z,w+.6,.6,depth+.6,cream);
    for(let i=0;i<floors;i++) {
      const y=(i+.5)*h/floors;
      box(x,y,face,w-.9,h/floors*.51,.25,glass);
      const n=Math.max(2,Math.round(w/3.5));
      for(let j=1;j<n;j++) box(x-w/2+j*w/n,y,face,.58,h/floors*.6,.48,c);
      if(hotel || i%2===0) box(x,y-h/floors*.32,face,w+.4,.32,1.45,cream);
    }
  }
  function palm(x,z) {
    shape('tube',x,5,z,.65,10,.65,0x915833);
    for(let i=0;i<7;i++) {
      const a=i*2*Math.PI/7;
      shape('ball',x+2*Math.cos(a),10+.4*Math.sin(i),z+2*Math.sin(a),4.4,1.1,3.1,i%2?0x419045:0x6cad36);
    }
  }
  function umbrella(x,z,i) {
    shape('tube',x,1.45,z,.095,2.9,.095,cream);
    shape('cone',x,2.8,z,4,.85,4,[0xff4a35,gold,0x278ac9][i%3]);
    shape('tube',x,2.45,z,4.05,.16,4.05,cream);
    box(x+1,.14,z+1,1.55,.09,3,colors[i%6]);
  }
  // A mesma planta determina a malha e as colisões, inclusive nas saídas erradas.
  const city=track.scenery?.city || (track.def.junctions && cityBlocks(track));
  function anchor(x,y,z,yaw=0) {
    frame.position.set(x,y,z);
    frame.rotation.y=-yaw;
    frame.updateMatrix();
  }
  if(city) {
    // A baía continua além da grade do terreno. Silhuetas ao fundo orientam a volta.
    anchor(0,0,0);
    box(0,-2.2,-1330,3900,1.6,1510,0x1b829f);
    for (const [x,z,w,h] of [[-755,-309,190,84],[277,-373,118,38],[390,-394,82,21],
      [778,-265,165,92],[847,-197,145,56],[899,52,160,57],[967,210,230,108]]) {
      shape('ball',x,-3,z,w,h*2,w*.83,0x596960);
      shape('ball',x,h*.69,z,w*.76,h*.65,w*.65,0x457145);
    }
    flush();
    for(const p of city.roads) {
      anchor(p.x,0,p.z,p.yaw);
      box(0,-.19,0,p.len,.38,p.w+7,0xa39988);
      box(0,-.14,0,p.len,.304,p.w,0x434752);
      for(let x=6;x<p.len-3;x+=10) box(x-p.len/2,.016,0,4,.004,.22,0xffcd62);
    }
    flush();
    for(const [i,b] of city.blocks.entries()) {
      anchor(b.x,b.y,b.z,b.yaw);
      const {len:w,w:d,h}=b;
      if(b.kind==='barrier') {
        box(0,1,0,w,2,d,0xe95119);
        for(const x of [-1.7,0,1.7]) box(x,1.1,0,.64,1.7,d+.05,cream,0,-.36);
        shape('ball',0,2.28,0,.72,.72,.72,gold);
      } else {
        const bus=b.kind==='bus',body=bus?0xffac0d:[0xe24834,cream,0x3299ad,0x243c60,0xef8e24][i%5];
        box(0,h*.38,0,w,h*.5,d,body);
        box(0,h*.77,0,w*(bus?.98:.65),h*.39,d*.94,glass);
        box(0,h*.96,0,w*(bus?1:.62),.23,d,body);
        if(bus) {
          for(let j=-11;j<=11;j+=2.75) box(j,4.5,0,.22,2,d,ink);
          box(0,2.2,0,w,.5,d+.1,cream);
          box(0,6,0,9,.48,3,cream);
        }
        for(const side of [-1,1]) {
          box(-w/2,h*.44,side*d*.34,.22,.55,.7,0xff2112);
          box(w/2,h*.44,side*d*.34,.22,.45,.7,cream);
          shape('tube',side*w*.33,h*.16,0,h*.34,d+.2,h*.34,ink,Math.PI/2);
        }
      }
    }
    for(const j of track.def.junctions) {
      anchor(j.x,0,j.z,j.yaw);
      // Placas no acostamento da rua interrompida.
      for(const z of [-8,8]) {
        box(23,2.6,z,.25,5.2,.25,ink);
        box(23,5,z,.38,3.6,5.8,ink);
        for(const k of [-1,1]) for(const side of [-1,1])
          box(22.75,5+k*.59,z+side*1.25,.15,.56,2.02,gold,k*j.turn*.72);
      }
    }
    flush();
    for(const [i,b] of city.buildings.entries()) {
      anchor(b.x,b.y,b.z,b.yaw);
      const c=b.kind==='hotel'?cream:colors[i%colors.length];
      if(b.kind==='city') box(0,-.24,0,b.w+6,.55,b.depth+6,0xb9ada1);
      const h=b.h;
      box(0,h/2-5,0,b.w,h+10,b.depth,c);
      box(0,h,0,b.w+.48,.46,b.depth+.48,cream);
      if(b.kind==='hill') {
        if(i%3===0) shape('tube',0,h+1,0,2.6,2,2.6,glass);
        for(const side of [-1,1]) box(0,h-2,side*b.depth/2,b.w*.59,1.36,.21,ink);
      } else {
        for(let y=2;y<h-1;y+=4) {
          box(0,y,0,b.w+.05,1.8,b.depth+.05,i%4===0?0x62787f:glass);
          if(b.kind==='hotel') box(0,y-1.1,0,b.w+.8,.32,b.depth+.8,cream);
        }
        for(const x of [-.36,0,.36]) box(b.w*x,h/2,0,.78,h,b.depth+.2,c);
      }
      if(i%120===119) flush();
    }
    flush();
    for(const [i,t] of city.trees.entries()) {
      anchor(t.x,t.y,t.z);
      shape('tube',0,t.h*.29,0,1.2,t.h*.74,1.2,0x643d29);
      shape('ball',0,t.h*.76,0,10+t.h*.27,t.h,12,[0x1e6946,0x43893a,0x2c703b,0x629737][i%4]);
      if(i%240===239) flush();
    }
    flush();
  }
  for(const zone of track.def.districts || []) {
    if(zone.kind!=='orla') continue;
    const start=zone.from*track.length,end=(zone.to+1)*track.length;
    for(let j=0,s=start;s<end;s+=15,j++) {
      place(s);
      const f=track.wrapS(s)/track.length;
      const landing=f>.923 && f<.986;
      if(!landing) box(0,-.39,20,16,.84,12,0xc2aba0);
      box(0,-.31,-38,17,.73,44,0xffd28b);
      if(!landing) {
        box(0,.09,-18,16,.12,8,cream);
        for(let i=0;i<20;i++) for(const off of [-1.8,1.8])
          box(-7.5+i*.75,.16,-18+off+Math.sin(i*Math.PI/10),.8,.05,1.1,ink);
        palm(0,-23);
      }
      for(let k=0;k<3;k++) umbrella(k*4-6,-28-(j*13+k*7)%28,j+k);
      if(j%5===0) {
        box(0,1.6,-27,6,3,4,0x28b7ad);
        box(0,3.35,-27,7,.45,5,gold);
        box(0,2,-25,5,1.5,.2,ink);
      }
      if(j%10===9) flush();
    }
    flush();
  }
  for(const a of track.def.landmarks || []) {
    place(a.at*track.length,a.d);
    if(a.kind==='submarino') {
      shape('ball',0,-1,0,69,10,12,ink);
      box(0,5,0,10,6,5,ink);
      box(2,10,0,.6,5,.6,ink);
      box(3,12,0,2,.6,.6,ink);
    } else if(a.kind==='palace') {
      house(0,0,72,26,28,0xfff8e9,6,1,true);
      for(const x of [-30,0,30]) {
        house(x,-3,14,x===0?33:29,26,cream,7,1,true);
        box(x,3,-18,13,.45,5,gold);
        for(const dx of [-5,5]) shape('tube',x+dx,1.5,-20,.48,3,.48,cream);
      }
    } else if(a.kind==='lapa') {
      for(const [base,w,h] of [[0,32,14],[14,16,9]]) {
        box(0,base+h-.65,0,5,1.3,160,cream);
        for(let z=-80;z<=80;z+=w) {
          box(0,base+h*.26,z,5,h*.56,2.4,cream);
          if(z===80) continue;
          for(let i=0;i<28;i++) {
            const u=(i+.5)/14-1, dy=h*(.54+.39*Math.sqrt(1-u*u));
            box(0,base+(h+dy)/2,z+(i+.5)*w/28,5,h-dy,w/28+.025,cream);
          }
        }
      }
      box(0,24.6,-10,3,3,12,gold); box(0,26.2,-10,3.3,.36,12.4,ink);
      for(let i=0;i<6;i++) box(0,25,-15+i*2,3.1,1.5,1.55,glass);
    } else if(a.kind==='paredao') {
      box(0,-.25,0,11,.5,6,0x666776);
      box(0,1.45,0,9,1.65,4.6,0xe33b27);
      box(4.5,1.2,0,.22,.7,4,ink);
      for(const side of [-1,1]) {
        box(4.6,1.6,side*1.6,.24,.46,.76,0xffee98);
        box(2.8,2,side*2.22,3,.19,.25,gold);
        box(-2,2.2,side*2.32,4.6,.3,.28,0xe33b27);
      }
      box(2.5,2.95,0,3.5,1.7,4.3,glass);
      box(2.5,3.85,0,3.7,.25,4.5,0xff392e);
      for(const x of [-3,3]) for(const z of [-2.1,2.1]) {
        shape('tube',x,1,z,2,.8,2,ink,Math.PI/2);
        shape('tube',x,1,z,1.1,.87,1.1,cream,Math.PI/2);
      }
      box(-2,4,0,3.2,5,6,ink);
      for(let i=0;i<5;i++) for(let j=0;j<4;j++) {
        const z=(i-2)*1.15, y=2.33+j*1.13;
        for(const [r,x,c] of [[1.09,-3.66,(i+j)%2?0xff28ac:0x25ffff],[.9,-3.8,0x08091a],[.4,-3.93,0x705588]])
          shape('tube',x,y,z,r,.18,r,c,0,Math.PI/2);
      }
      for(let i=0;i<6;i++) {
        const x=-10-i*17;
        for (const z of [1,23]) box(x,5,z,.22,10,.22,ink);
        box(x,10,12,.12,.12,22,ink);
        for(let j=0;j<11;j++) box(x,9.72,j*2+2,.38,.6,.48,[0xff2381,gold,0x32efea][(i+j)%3]);
      }
    } else if(a.kind==='cristo') {
      shape('cone',0,-17,0,38,38,38,0x78634a);
      shape('tube',0,3,0,19,6,19,0x534343);
      shape('cone',0,19,0,14,27,15,cream);
      for(let i=-6;i<=6;i++) shape('cone',0,15,i*.86,2.2,18-Math.abs(i),2,0xe7d7ba);
      for(const side of [-1,1]) {
        box(0,32,side*10,5,5.6,17,cream,-side*.04);
        shape('ball',0,32.9,side*19,3,2.3,5,cream);
        for(let i=0;i<9;i++) box(0,29-i*.32,side*(14-i),4,3+i*.6,1.2,cream);
      }
      shape('tube',0,36,0,4,5,4,cream);
      shape('ball',-.3,40,0,6.6,8.2,6.6,cream);
      shape('ball',-3.5,39.6,0,1.4,2,1,cream);
      shape('ball',1,41,0,5.8,6.9,6.9,0xd2c3a9);
    }
    flush(a.kind==='paredao' ? party : parent);
    if (a.kind==='paredao') {
      for(let i=0;i<28;i++) {
        const x=-110+i*6,z=i%2 ? 1 : 23;
        box(x,1,z,6,2.3,4,0x49332e,0,i%5*.23);
        if(i%3===0) {
          shape('cone',x,4,z,3,6,3,0xff5b15);
          shape('cone',x+1,3,z+1,1.6,5,2,gold);
          for(let k=0;k<5;k++) shape('ball',x+k,8+k*3,z,4+k,5,4+k,0x45404a);
        }
      }
      flush(ruins);
    }
  }
  return down => {
    party.visible = !down;
    ruins.visible = down;
  };
}
