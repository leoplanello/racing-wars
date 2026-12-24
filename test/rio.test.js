import test from 'node:test';
import assert from 'node:assert/strict';
import { makeCar, placeCar, stepCar, DT } from '../sim/car.js';
import { Traps } from '../sim/traps.js';
import { bigSites } from '../sim/bigactions.js';
import rio from '../sim/tracks/rio.js';
import { buildTrack } from '../sim/track.js';
import { ChaseCamera } from '../sim/camera.js';

test('Rio: rua cheia, praia, pontos de estilo e desvios', () => {
  const t = buildTrack(rio);
  assert.ok(t.length > 3500);
  assert.equal(new Traps(t).sites.length, 32);
  assert.equal(bigSites(t).length, 4);
  assert.equal(rio.boxes.length, 10);
  for (const a of rio.bigActions) {
    const b = rio.branches[a.branch];
    assert.ok(b.from < a.from && b.to > a.to);
  }
  assert.ok(rio.living.people.some(z => z.act === 'dance' && z.d0 < -10 && z.count >= 120));
  assert.ok(rio.living.people.filter(z => z.outfit === 'surfer').reduce((n,z)=>n+z.count,0) >= 250);
});

test('Rio: a TV mostra o Cristo e mantém os carros, sem mexer na câmera das regras', () => {
  const t = buildTrack(rio), cam = new ChaseCamera();
  const a = rio.landmarks.find(a => a.kind === 'cristo');
  const s = a.at * t.length, p = t.pointAt(s), q = t.pointAt(s - 95);
  const cars = [0, -4, -8].map(d => ({...t.pointAt(s - 95 + d), progress:s - 95 + d, y:t.elevAt(s - 95 + d)}));
  cam.track = t;
  cam.aspect = 16 / 9;
  cam.leadCar = cars[0];
  cam.frameSet = new Set(cars);
  Object.assign(cam,{x:q.x-q.tx*24,z:q.z-q.tz*24,y:cars[0].y+14,yaw:Math.atan2(q.tz,q.tx),pitch:0.55,fov:52});
  cam.view(0);
  assert.equal(cam.fov,52);
  assert.ok(cam.rfov > 52);
  const top = cam.projectView(p.x+p.nx*a.d,t.elevAt(s)+a.height,p.z+p.nz*a.d);
  assert.ok(top.d>0 && Math.abs(top.ny)<1 && Math.abs(top.nx)<1);
  for(const c of cars) assert.ok(Math.abs(cam.projectView(c.x,c.y+0.6,c.z).ny)<1);
});

test('Rio: controle lateral no ar e pouso na areia sem capotar', () => {
  const t = buildTrack(rio);
  for (const speed of [25,48,70]) {
    const car = makeCar(0), events = [];
    placeCar(car,t,rio.landing.from*t.length-4,0);
    car.vx = speed;
    car.locked = false;
    for (let i=0; i<360 && car.y>.01; i++) {
      if (car.air) car.steer = .45;
      stepCar(car,t,DT,events);
    }
    assert.equal(car.state,'run');
    assert.ok(car.near.d>2 && car.near.d<10);
    assert.equal(t.surfaceAt(car.near.idx),8);
    assert.ok(events.some(e=>e.type==='land'));
  }
});

test('Rio: bloqueios sólidos nas saídas erradas, trajeto e desvios livres', async () => {
  const { buildScenery } = await import('../sim/scenery.js');
  const t = buildTrack(rio), city = buildScenery(t);
  assert.ok(city.blocks.length >= 5);
  for (const b of city.blocks) {
    assert.ok(city.query(b.x,b.z,7).some(c => c.kind==='traffic'));
  }
  const n=t.newNear();
  for(const c of city.colliders.filter(c=>c.kind==='traffic'||c.kind==='facade')) {
    t.nearest(c.x,c.z,-1,n);
    assert.ok(n.dist-c.r>t.hwAt(n.idx), c.kind+' na rua '+c.x+' '+c.z);
    assert.ok(!t.branchAt(c.x,c.z,c.r));
  }
});
