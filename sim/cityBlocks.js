// Planta compartilhada pela física, pela TV, pelo editor e pelo celular.
export function cityBlocks(track) {
  const blocks=[], roads=[], buildings=[], colliders=[], trees=[];
  const near=track.newNear(), L=track.length, terrain=track.terrain;
  const ground=(x,z)=>terrain?.heightAt(x,z) ?? 0;
  function clear(x,z,r) {
    track.nearest(x,z,-1,near);
    return near.dist>track.edgeAt(near.idx)+r && !track.branchAt(x,z,r+1);
  }
  const addRoad=(x,z,yaw,len,w)=>roads.push({x,z,yaw,len,w});
  function local(p,u,v) {
    return {x:p.x+u*Math.cos(p.yaw)-v*Math.sin(p.yaw),z:p.z+v*Math.cos(p.yaw)+u*Math.sin(p.yaw)};
  }
  function collider(ref,x,z,r,kind,top) {
    colliders.push({x,z,r,top,kind,ref,dead:false,beh:{immune:true}});
  }
  for(const j of track.def.junctions) {
    const q=local(j,58,0);
    addRoad(q.x,q.z,j.yaw,122,25);
    function vehicle(kind,u,v,angle,len,w,h) {
      const b={...local(j,u,v),yaw:j.yaw+angle,len,w,h,kind};
      b.y=ground(b.x,b.z);
      const n=Math.ceil((len-w)/(w*.7));
      for(let i=0;i<=n;i++) {
        const p=local(b,(len-w)*(i/n-.5),0);
        collider(b,p.x,p.z,w*.5,'traffic',b.y+h);
      }
      blocks.push(b);
    }
    if(j.kind==='bus') vehicle('bus',32,0,Math.PI*.47,25,5,5.9);
    if(j.kind==='queue') for(let lane=-2;lane<=2;lane++) for(let row=0;row<3;row++)
      vehicle('car',32+row*9+((lane+2)*7+row)%5,lane*4.7,Math.PI+.04*lane,7.2,4,2.8);
    if(j.kind==='works') for(let k=-2;k<=2;k++) vehicle('barrier',29,k*5,Math.PI/2,5,2,2.3);
  }
  // Malha urbana atrás da avenida e ruas de serviço que terminam na encosta.
  for(const z of [64,132,201,270,341]) addRoad(190,z,0,924,14);
  for(const x of [-239,-157,-75,7,89,171,253,335,429,512,601]) addRoad(x,202,Math.PI/2,306,13);
  const overlapsRoad=(x,z,r)=>roads.some(p=>{
    const a=x-p.x,b=z-p.z,c=Math.cos(p.yaw),s=Math.sin(p.yaw);
    return Math.abs(a*c+b*s)<p.len/2+r && Math.abs(b*c-a*s)<p.w/2+r;
  });
  const reserved=track.def.landmarks.map(a=>({...a,...track.pointAt(a.at*L)}));
  function lot(x,z,yaw,w,depth,h,kind) {
    const radius=Math.hypot(w,depth)/2;
    if(!clear(x,z,radius)||overlapsRoad(x,z,radius)) return;
    for(const a of reserved) {
      const u=(x-a.x)*a.tx+(z-a.z)*a.tz,v=(x-a.x)*a.nx+(z-a.z)*a.nz-a.d;
      if(a.kind==='palace' && Math.abs(u)<38+radius && Math.abs(v)<18+radius) return;
      if(a.kind==='lapa' && Math.abs(u)<4+radius && Math.abs(v)<80+radius) return;
    }
    if(buildings.some(p=>Math.abs(p.x-x)<w+14 && Math.hypot(p.x-x,p.z-z)<(radius+p.radius)*.74)) return;
    const y=ground(x,z);
    const b={x,z,y,yaw,w,depth,h,radius,kind};
    buildings.push(b);
    const r=Math.min(w,depth)/4;
    for(const u of [-1,1]) for(const v of [-1,1]) {
      const p=local(b,u*w/4,v*depth/4);
      collider(b,p.x,p.z,r,'facade',y+h);
    }
  }
  for(let z=2;z<362;z+=17) for(let x=-275;x<=678;x+=17) {
    if(ground(x,z)>14 || (z>270 && x<165)) continue;
    lot(x,z,0,15,15,10+Math.abs(x*7+z*13)%30,'city');
  }
  for(let i=0;i<track.length;i+=16) {
    const p=track.pointAt(i),f=i/L;
    if(f<.079 || f>.955) lot(p.x+29*p.nx,p.z+29*p.nz,Math.atan2(p.tz,p.tx),15,17,25+(i%23),'hotel');
    if(f<.25 || f>.52) continue;
    for(const side of [-1,1]) for(let row=0;row<5;row++) for(const step of [-4,4]) {
      const d=side*(19+row*10);
      lot(p.x+p.nx*d+p.tx*step,p.z+p.nz*d+p.tz*step,Math.atan2(p.tz,p.tx),8,9,6+(i+row*13)%9,'hill');
    }
  }
  for(let z=360;z<855;z+=12) for(let x=192;x<699;x+=12)
    lot(x,z,0,10,10,7+Math.abs(z*3+x*7)%8,'hill');
  for(let z=-83;z<991;z+=11) for(let x=-821;x<312;x+=11) {
    const px=x+4*Math.sin(x+z*3),pz=z+4*Math.cos(z-x*3),y=ground(px,pz);
    if(y<17 || !clear(px,pz,5) || (px>156 && pz<760)) continue;
    if(Math.abs(near.s/L-.91)<.024 && near.dist<67) continue;
    if(Math.abs(near.s/L-.515)<.03 && near.dist<46) continue;
    trees.push({x:px,z:pz,y,h:6+Math.abs(x*7+z*9)%9});
  }
  return {roads,blocks,buildings,trees,colliders};
}
