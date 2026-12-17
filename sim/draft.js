// Vacuo (slipstream): ganho suave atras de outro carro. Usado por sim/game.js (updateDraft) e sim/car.js (alvo de velocidade).
export const DRAFT = {
  boost: 0.08, // ate +8% na velocidade alvo, bem alinhado
  near: 4.5, // u: comeca logo atras do para-choque
  far: 22, // u: alcance do ar parado
  lat: 1.5, // u: meia largura da esteira junto ao carro da frente
  latGrow: 0.05, // a esteira abre um pouco com a distancia
  minSpeed: 18, // u/s: abaixo disso nao ha vacuo
  rise: 0.5, // s para chegar ao maximo
  fall: 0.8, // s para sumir ao sair da esteira
};
