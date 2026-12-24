// Laboratório público. As posições são frações da volta e deslocamentos à direita da rua.
const sites = [
  ['highrise', 'Obras da orla', .121, 1],
  ['overpass', 'Viaduto da Lapa', .244, -1],
  ['building', 'Casario do morro', .589, 1],
  ['footbridge', 'Passarela da serra', .719, -1],
];
const kinds = ['newsstand','stall','lamppost','parkedcar','scaffold','shopsign','pole','rooftank'];
const traps = [.019,.038,.056,.074,.091,.149,.163,.178,.195,.211,.269,.285,.315,.333,.352,.376,.397,.416,.437,.456,.474,.489,.548,.566,.592,.623,.655,.69,.715,.783,.809,.846]
  .map((at,i) => ({at,kind:i>=24 ? ['tree','pole','tree','lamppost'][i%4] : kinds[i%8]}));

export default {
  id:'rio', name:'Rio de Janeiro', freeDrive:true, scale:1, halfWidth:13, verge:2,
  boundary:'wall', wallStyle:'none', openLand:true, baseSurface:0, laps:99,
  points:[[0,0],[250,0],[490,0],[680,0],[820,80],[850,295],[722,420],[590,480],
    [590,650],[720,810],[620,937],[310,940],[100,940],[-150,940],[-312,810],
    [-490,850],[-715,810],[-810,655],[-680,515],[-790,380],[-865,210],[-752,38],[-568,0],[-290,0]],
  surfaces:[{from:.95,to:.987,type:8},{from:.295,to:.41,type:3}],
  hills:[{from:.457,to:.517,height:27,rise:430,fall:215,rails:false},
    {from:.851,to:.942,height:42,rise:580,fall:0,rails:false}],
  landing: {from:.942,to:.985,limit:52},
  labSigns:[['Orla',.007],['Lapa',.272],['Baile',.482],['Cristo',.904],['Salto',.935]],
  boxGroups:[.044,.167,.303,.434,.57,.677,.81],
  boxes:[16,32,48,64,78].flatMap((x,i)=>[-4,4].map(d=>({at:[.942+x/5075,d],h:[41,36,29,19,8][i]}))),
  branches:sites.map(([,name,at,side])=>({name,from:at-.024,to:at+.024,bow:-side*49,hw:9})),
  bigActions:sites.map(([kind,name,at,side],branch)=>({kind,name,from:at-.003,to:at+.003,side,d:12,branch})),
  traps, barrels:false, objects:[], scenery:{trees:0,rocks:0,houses:0},
  landmarks:[
    {kind:'submarino',at:.078,d:-135,height:8},
    {kind:'palace',at:.033,d:39,height:34},
    {kind:'lapa',at:.293,d:0,height:23},
    {kind:'paredao',at:.504,d:-16,height:7},
    {kind:'cristo',at:.926,d:29,height:44},
  ],
  districts:[
    {kind:'orla',from:.948,to:.153},
    {kind:'centro',from:.181,to:.318},
    {kind:'morro',from:.336,to:.586},
    {kind:'mata',from:.594,to:.922},
  ],
  baile:{from:.464,to:.525,action:2},
  living:{ people:[
    {from:.002,to:.145,outfit:'surfer',count:840,side:-1,d0:2,d1:36,cross:0},
    {from:.005,to:.115,outfit:'townsfolk',count:180,side:-1,d0:0,d1:9,cross:.04},
    {from:.265,to:.315,outfit:'townsfolk',count:55,d0:1,d1:6,cross:.1},
    {from:.486,to:.502,outfit:'clubber',street:true,count:310,d0:-14.9,d1:-3,act:'dance',walkR:0,cross:0},
    {from:.467,to:.486,outfit:'clubber',street:true,count:90,d0:-12,d1:-2,act:'dance',walkR:0,cross:0},
  ]},
  theme:{sky:['#554893','#ff9875','#ffe4a0'],fog:[0xffc79e,160,880],hemi:[0xffefde,0x966f84,1.55],
    sun:[0xffddab,2.9,-100,85,-70],exposure:1},
};
