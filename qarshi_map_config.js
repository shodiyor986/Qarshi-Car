// ============================================================
// Qarshi shahri xaritasi — rasmga mos: 2.60 km x 3.40 km
// 1 birlik = 1 metr. Markaz (0,0) = shahar markazi.
// X: g'arbdan sharqqa (-1300..+1300)
// Z: shimoldan janubga (-1700..+1700)  (shimol = -Z)
// ============================================================

export const MAP = {
  width: 2600,
  depth: 3400,
  halfW: 1300,
  halfD: 1700,

  outerColor: 0x0f9fe0,      // rasmda tashqi ko'k fon
  cityColor: 0xf2ead8,       // shahar bej/oq hududi
  greenColor: 0xd7f0cf,      // parklar (och yashil)
  sidewalkColor: 0xc7bfae,   // piyodalar yo'lagi
  roadColor: 0x4b4b50,       // oddiy yo'l
  mainRoadColor: 0x404046,   // asosiy yo'l
  markingColor: 0xf5f5f5,    // yo'l chiziqlari
  padColor: 0x8f8f95         // avtosalon/zapravka maydonchasi
};

// Shahar chegarasi (rasmdagi oq/bej shakl), metrlarda [x, z]
export const CITY_POLYGON = [
  [-728, -1326], [-520, -1462], [-130, -1564], [ 260, -1632],
  [ 598, -1564], [ 728, -1360], [ 858,  -850], [ 962,  -170],
  [ 936,   510], [ 858,  1190], [ 780,  1394], [ 390,  1496],
  [-130,  1530], [-520,  1496], [-624,  1292], [-650,   748],
  [-676,   170], [-689,  -408], [-702,  -952]
];

// Yashil zonalar (rasmdagi parklar)
export const GREEN_ZONES = [
  // Shimoli-g'arbiy katta park
  [[-442, -1258], [0, -1394], [78, -782], [-364, -680]],
  // Sharqiy park chizig'i
  [[780, -1122], [923, -680], [975, 170], [910, 748], [780, 510], [754, -340]],
  // Shimoli-sharqiy kichik park
  [[520, -1581], [728, -1394], [754, -1156], [572, -1258]],
  // Janubiy-markaziy park
  [[260, 1020], [650, 952], [754, 1224], [572, 1428], [312, 1428]]
];

// Ko'chalar to'ri
export const STREETS = {
  vertical: [
    { x: -540, width: 10 },
    { x: -380, width: 10 },
    { x: -220, width: 14 },
    { x:  -80, width: 20, main: true }, // asosiy shimol-janub prospekti
    { x:   80, width: 10 },
    { x:  240, width: 14 },
    { x:  400, width: 10 },
    { x:  560, width: 14 },
    { x:  720, width: 10 },
    { x:  880, width: 10 }
  ],
  horizontal: [
    { z: -1480, width: 10 },
    { z: -1260, width: 10 },
    { z: -1040, width: 14 },
    { z:  -820, width: 10 },
    { z:  -600, width: 10 },
    { z:  -380, width: 14 },
    { z:  -160, width: 10 },
    { z:    60, width: 20, main: true }, // asosiy g'arb-sharq prospekti
    { z:   280, width: 10 },
    { z:   500, width: 14 },
    { z:   720, width: 10 },
    { z:   940, width: 10 },
    { z:  1160, width: 14 },
    { z:  1380, width: 10 }
  ]
};

// Muhim nuqtalar (avtosalon, zapravkalar, taksi, yetkazib berish)
export const POIS = [
  { id: 'showroom',      type: 'showroom',  x:   30, z:  420, radius: 55, name: 'Avtosalon' },
  { id: 'gas_n',         type: 'gas',       x:  -34, z: -562, radius: 26 },
  { id: 'gas_s',         type: 'gas',       x:  -34, z: 1198, radius: 26 },
  { id: 'gas_e',         type: 'gas',       x:  597, z:  100, radius: 26 },
  { id: 'gas_w',         type: 'gas',       x: -575, z:  100, radius: 26 },
  { id: 'taxi_center',   type: 'taxi',      x:  272, z:   95, radius: 22 },
  { id: 'delivery_depot',type: 'delivery',  x:  440, z: 1000, radius: 26 }
];

// O'yinchi paydo bo'ladigan joy (asosiy prospektda, shimolga qarab)
// heading: 0 = shimol (-Z), model forward +Z bo'lsa PI ishlatiladi
export const SPAWN = { x: -80, z: 1200, heading: Math.PI };

// Kamera va tuman uchun tavsiyalar
export const VIEW = {
  cameraFar: 9000,
  fogNear: 500,
  fogFar: 4600
};
