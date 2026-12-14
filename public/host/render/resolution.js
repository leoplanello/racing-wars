// Cada amostra cobre meio segundo. Reage cedo a quedas persistentes,
// espera mais para recuperar nitidez e prolonga a espera se a tentativa falhar.
export function resolutionControl() {
  let slow = 0, fast = 0, wait = 10, probe = 0;
  return (fps) => {
    if (!fps) {
      slow = fast = probe = 0;
      wait = 10;
      return 0;
    }
    slow = fps < 57 ? slow + 1 : 0;
    fast = fps >= 59 ? fast + 1 : 0;
    if (slow >= 2) {
      if (probe) wait = Math.min(60, wait * 2);
      slow = probe = 0;
      return fps < 42 ? -0.25 : -0.125;
    }
    if (probe && --probe === 0) wait = 10;
    if (fast >= wait) {
      fast = 0;
      probe = 5;
      return 0.125;
    }
    return 0;
  };
}
