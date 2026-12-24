// Coordenadas da cidade em unidades de jogo. Somente os pontos da spline usam scale.
const shore = [[-940,-240],[-530,-133],[-380,-95],[-200,-82],[0,-65],[120,-70],
  [242,-90],[345,-119],[425,-137],[670,-158],[970,-270]];
const sites = [
  ['highrise','Obras da orla',.055,-1],
  ['building','Prédio da Lapa',.141,1],
  ['building','Casario do morro',.428,1],
  ['pylon','Torre da serra',.638,-1],
];
const kinds = ['newsstand','stall','lamppost','parkedcar','scaffold','shopsign','pole','rooftank'];
const traps = [.012,.026,.038,.069,.10,.115,.133,.15,.171,.193,.217,.24,.26,.28,.301,.32,
  .338,.357,.375,.399,.451,.47,.492,.514,.539,.57,.61,.67,.717,.77,.808,.851]
  .map((at,i) => ({at,kind:i>=24 ? ['tree','pole','tree','lamppost'][i%4] : kinds[i%8]}));

export default {
  id:'rio', name:'Rio de Janeiro', freeDrive:true, scale:.78, halfWidth:12, verge:2,
  boundary:'wall', wallStyle:'none', openLand:true, baseSurface:0, laps:99,
  points:[
    [0,0], [150,-7], [310,-32], [440,-69], [504,-79], [546,-45],
    [548,80], [552,142], [611,168], [728,171], [773,212], [769,306],
    [730,345], [609,346], [510,348], [468,390], [482,469], [563,505],
    [701,500], [760,545], [731,615], [552,646], [476,705], [493,774],
    [581,797], [625,850], [559,912], [360,916], [202,872], [83,900],
    [-95,955], [-211,891], [-157,801], [2,735], [19,649], [-85,606],
    [-288,652], [-415,618], [-424,535], [-307,491], [-123,464], [-114,385],
    [-232,346], [-442,377], [-589,339], [-682,221], [-705,91], [-626,-16],
    [-485,-32], [-374,-25], [-245,-17], [-121,-8],
  ],
  widths:[{from:.25,to:.515,hw:9.5},{from:.529,to:.88,hw:10.5},{from:.921,to:.992,hw:16}],
  dirtVerge:false,
  surfaces:[{from:.926,to:.986,type:8},{from:.242,to:.38,type:3}],
  // A última amostra elevada termina no mirante. A praia fica diretamente abaixo do voo.
  profile:[[0,0],[16,0],[19,17],[22,32],[25,49],[26,54],[29,54],[32,64],
    [35,73],[37,73],[40,85],[43,94],[46,98],[48,98]],
  terrain:{
    box:[-940,-580,970,1100],cell:5,reach:57,noise:2.4,
    ocean:{shore,polygon:[...shore,[970,-580],[-940,-580]]},
    zones:[{from:.233,to:.9219,mode:'hill',slope:.17}],
    peaks:[
      {x:471,z:638,h:67,plateau:58,r1:279},
      {x:199,z:829,h:104,r1:274},
      {x:-198,z:450,h:100,plateau:93,r1:394},
      {x:-438,z:216,h:146,plateau:40,r1:289},
      {x:-536,z:33,h:107,plateau:64,r1:168},
      {x:-724,z:625,h:198,r1:363},
      {x:846,z:662,h:199,r1:328},
      {x:149,z:1018,h:230,r1:292},
    ],
  },
  landing:{from:.9219,to:.985,limit:79},
  labSigns:[['Orla',.003],['Ônibus',.067],['Lapa',.19],['Baile',.459],['Cristo',.89],['Salto',.919]],
  boxGroups:[.032,.109,.196,.267,.34,.407,.51,.615,.733,.824],
  boxes:[22,49,75,102,122].flatMap((x,i)=>[-4,4].map(d=>({at:[.9219+x/4855,d],h:[95,84,66,39,14][i]}))),
  branches:sites.map(([,name,at,side],i)=>({name,from:at-.014,to:at+.014,bow:i===0?38:i===1?-36:-side*40,hw:8})),
  bigActions:sites.map(([kind,name,at,side],branch)=>({kind,name,from:at-.0025,to:at+.0025,side,d:10,branch})),
  traps, barrels:false, objects:[], scenery:{trees:0,rocks:0,houses:0},
  // Continuação da rua de entrada em cada curva. Angulo em radianos no plano x,z.
  junctions:[
    {x:419,z:-62,yaw:-.13,kind:'bus',turn:1},
    {x:429,z:132,yaw:1.55,kind:'queue',turn:-1},
    {x:603,z:134,yaw:0,kind:'works',turn:1},
    {x:601,z:270,yaw:1.59,kind:'bus',turn:1},
    {x:365,z:271,yaw:Math.PI,kind:'queue',turn:-1},
    {x:368,z:392,yaw:1.51,kind:'works',turn:-1},
  ],
  landmarks:[
    {kind:'submarino',at:.039,d:-135,height:8},
    {kind:'palace',at:.014,d:37,height:34},
    {kind:'lapa',at:.205,d:0,height:23},
    {kind:'paredao',at:.477,d:-12,height:7},
    {kind:'cristo',at:.91,d:26,height:44},
  ],
  districts:[
    {kind:'orla',from:.93,to:.079},
    {kind:'centro',from:.08,to:.247},
    {kind:'morro',from:.248,to:.515},
    {kind:'mata',from:.515,to:.917},
  ],
  baile:{from:.44,to:.49,action:2},
  living:{people:[
    {from:.99,to:.072,outfit:'surfer',count:840,side:-1,d0:3,d1:35,cross:0},
    {from:.99,to:.076,outfit:'townsfolk',count:180,side:-1,d0:0,d1:8,cross:.04},
    {from:.184,to:.227,outfit:'townsfolk',count:55,d0:1,d1:6,cross:.1},
    {from:.456,to:.475,outfit:'clubber',street:true,count:310,d0:-11.4,d1:-2,act:'dance',walkR:0,cross:0},
    {from:.44,to:.456,outfit:'clubber',street:true,count:90,d0:-10,d1:-2,act:'dance',walkR:0,cross:0},
  ]},
  theme:{sky:['#554893','#ff9875','#ffe4a0'],fog:[0xffc79e,200,1200],hemi:[0xffefde,0x966f84,1.55],
    sun:[0xffddab,2.9,-100,85,-70],exposure:1},
};
