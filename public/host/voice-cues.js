// [início, duração] em amostras a 24 kHz. Batman, Robin, Harley e Catwoman.
export const cues = [
  [4800, 15120],
  [24720, 12000],
  [41520, 14400],
  [60720, 14640],
  [80160, 15600],
  [100560, 15120],
  [120480, 18480],
  [143760, 18720],
  [167280, 18720],
  [190800, 17520],
  [213120, 18000],
  [235920, 36480],
  [277200, 20880],
  [302880, 21600],
  [329280, 25440],
  [359520, 25200],
  [389520, 23040],
  [417360, 24960],
  [447120, 22560],
  [474480, 30240],
  [509520, 28800],
  [543120, 21240],
  [569160, 24120],
  [598080, 15120],
  [618000, 15120],
  [637920, 15840],
  [658560, 23520],
  [686880, 17040],
  [708720, 29280],
  [742800, 14880],
  [762480, 14640],
  [781920, 16800],
  [803520, 15120],
  [823440, 19200],
  [847440, 20640],
  [872880, 15360],
  [893040, 14160],
  [912000, 19680],
  [936480, 21600],
  [962880, 21120],
];

// Os primeiros 29 cortes são de Batman e Robin. Os demais são de Harley e Catwoman.
// O índice após o último corte representa a gravação completa do Wilhelm.
export function chooseVoice(random, woman) {
  if (random < 0.07) return cues.length;
  const start = woman ? 29 : 0;
  const end = woman ? cues.length : 29;
  return Math.min(end - 1, start + Math.floor((random - 0.07) * (end - start) / 0.93));
}
