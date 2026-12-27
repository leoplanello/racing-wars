// Voo do aviao pulverizador da Fazenda, so contas (sem Three): espera girando sobre o pasto e, quando o pelotao chega as flores, passa
// baixo por cima dos carros, no sentido da corrida, solta o po e volta por fora. `a` = distancia ao longo da rua das flores (norte = -z).
const X = -500, R = 70, S0 = -170, N0 = 400; // rua das flores, raio das voltas, onde a reta comeca e onde ela termina
export const FIELD = { a0: 22, a1: 296 }; // comeco e fim das flores
const LOW = 9.5, HIGH = 40, CRUISE = 52, SPAN = 4; // altura sobre os carros, altura da espera, velocidade e folga da asa para nao tapar os carros
const LEAVE = -87; // o lider esta aqui (u antes das flores) quando o aviao sai da espera
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mix = (a, b, k) => a + (b - a) * clamp(k, 0, 1), soft = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };

export function duster(seed = 0) {
  return { mode: 'hold', th: (seed % 1) * 6.2832, a: S0, x: 0, y: HIGH, z: 0, yaw: 0, pitch: 0, roll: 0, v: CRUISE, dust: false };
}

/** `lead` = { d, v }: distancia do lider ao comeco das flores (negativa = ainda vem) e velocidade, ou null. `cam` = { a, h }: camera da TV, na mesma medida. */
export function flyDuster(p, dt, lead, cam) {
  let v = CRUISE, want = HIGH, turn = 0;
  if (p.mode === 'hold') {
    turn = -1;
    if (lead && lead.d < LEAVE && lead.d > -800) { // acerta o passo para cruzar a reta junto com o pelotao
      const eta = Math.max(0.5, (LEAVE - lead.d) / Math.max(15, lead.v)), left = (6.2832 - p.th) * R, lap = 6.2832 * R, n = Math.max(0, Math.round((CRUISE * eta - left) / lap));
      v = clamp((left + n * lap) / eta, 38, 70);
    }
    p.th += (v / R) * dt;
    if (p.th >= 6.2832) {
      p.th -= 6.2832;
      if (lead && lead.d > LEAVE - 60 && lead.d < 130) { p.mode = 'run'; p.a = S0 + p.th * R; }
    }
  } else if (p.mode === 'run') {
    turn = 0;
    v = 60;
    if (lead && lead.d > LEAVE - 100 && lead.d < 280) v = clamp(1.52 * lead.v + 1.2 * (FIELD.a0 + 1.52 * lead.d - 60 - p.a), 46, 88); // alcanca o lider no meio das flores
    if (p.a > FIELD.a1) v = 60;
    p.a += v * dt;
    want = p.a < 0 ? mix(HIGH, LOW, soft((p.a - S0) / -S0)) : p.a > 250 ? mix(LOW, HIGH + 4, soft((p.a - 250) / 110)) : LOW;
    if (cam && lead && p.a < 250) { // entra por cima da imagem: nunca fica entre a camera e os carros
      const nose = FIELD.a0 + lead.d + 10;
      if (p.a < nose) want = Math.max(want, cam.h * clamp((nose - p.a) / Math.max(10, nose - cam.a), 0, 1.15) + SPAN);
    }
    if (p.a >= N0) { p.mode = 'top'; p.th = 0; }
  } else if (p.mode === 'top') {
    turn = -1; p.th += (v / R) * dt;
    if (p.th >= Math.PI) { p.mode = 'back'; p.a = N0; }
  } else if (p.mode === 'back') {
    p.a -= v * dt;
    if (p.a <= S0) { p.mode = 'hold'; p.th = Math.PI; }
  }
  const was = p.y; p.y += clamp(want - p.y, -30 * dt, 30 * dt);
  const loop = p.mode === 'hold' ? S0 : N0;
  if (p.mode === 'hold' || p.mode === 'top') { p.x = X - R + R * Math.cos(p.th); p.z = -loop - R * Math.sin(p.th); p.yaw = Math.atan2(-Math.cos(p.th), -Math.sin(p.th)); }
  else { p.x = p.mode === 'run' ? X : X - 2 * R; p.z = -p.a; p.yaw = p.mode === 'run' ? -Math.PI / 2 : Math.PI / 2; }
  p.v = v;
  const e = 1 - Math.exp(-3 * dt);
  p.pitch += (Math.atan2((p.y - was) / Math.max(1e-4, dt), v) - p.pitch) * e;
  p.roll += (turn * 0.5 - p.roll) * e;
  p.dust = p.mode === 'run' && p.a > FIELD.a0 && p.a < FIELD.a1 && p.y < 26;
  return p;
}
