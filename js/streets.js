// SCC — hand-laid street network modelled on the layout of Los Santos & Blaine County.
// k: 0 = city street, 1 = county road / trail, 2 = freeway / highway, 3 = neighborhood side street
window.SCC = window.SCC || {};
SCC.STREETS = [
  // ---------------- Freeways & highways ----------------
  { name: 'Del Perro Fwy', k: 2, pts: [[175,1095],[250,1095],[330,1100],[410,1115],[480,1130],[545,1140]] },
  { name: 'Olympic Fwy', k: 2, pts: [[545,1140],[600,1165],[660,1175],[720,1180],[790,1185]] },
  { name: 'La Puerta Fwy', k: 2, pts: [[545,1140],[500,1180],[450,1230],[400,1270],[350,1300],[320,1320]] },
  { name: 'Los Santos Fwy', k: 2, pts: [[840,900],[815,960],[790,1030],[770,1110],[760,1180],[740,1250],[700,1300],[640,1330]] },
  { name: 'Elysian Fields Fwy', k: 2, pts: [[545,1140],[560,1200],[580,1260],[600,1310],[640,1330],[690,1350]] },
  { name: 'Senora Fwy', k: 2, pts: [[840,900],[870,820],[885,740],[875,660],[850,580],[830,520],[845,440],[815,360],[760,280],[700,220],[650,180]] },
  { name: 'Great Ocean Hwy', k: 2, pts: [[215,1150],[185,1090],[160,1030],[130,970],[120,920],[158,860],[205,790],[195,740],[212,680],[170,600],[150,520],[170,430],[195,330],[230,240],[300,160],[400,115],[500,120],[580,150],[650,180]] },
  { name: 'Route 68', k: 2, pts: [[205,770],[270,765],[340,760],[410,730],[480,725],[560,720],[640,705],[720,695],[800,690],[880,705]] },

  // ---------------- West Los Santos ----------------
  { name: 'Boulevard Del Perro', k: 0, pts: [[200,1005],[290,1002],[370,998],[440,1000]] },
  { name: 'Prosperity St', k: 0, pts: [[195,1040],[270,1035],[350,1030],[420,1025]] },
  { name: 'Bay City Ave', k: 0, pts: [[210,1125],[290,1120],[370,1120],[430,1120]] },
  { name: 'Vespucci Blvd', k: 0, pts: [[230,1165],[320,1160],[400,1155],[480,1160],[560,1170]] },
  { name: 'Portola Dr', k: 0, pts: [[330,995],[325,1060],[318,1125],[305,1200]] },
  { name: 'Palomino Ave', k: 0, pts: [[255,1008],[255,1080],[252,1150]] },
  { name: 'Rockford Dr', k: 0, pts: [[375,995],[378,1060],[382,1120],[385,1150]] },
  { name: 'Ginger St', k: 0, pts: [[410,1030],[411,1090],[412,1150]] },
  { name: 'Magellan Ave', k: 0, pts: [[205,1095],[215,1145],[235,1175]] },

  // ---------------- Downtown, Vinewood, Mirror Park, La Mesa ----------------
  { name: 'Vinewood Park Dr', k: 0, pts: [[565,948],[620,962],[700,975],[780,978]] },
  { name: 'Vinewood Blvd', k: 0, pts: [[440,1002],[520,996],[600,1000],[680,1008],[760,1020],[820,1035]] },
  { name: 'Hawick Ave', k: 0, pts: [[440,1040],[540,1040],[640,1048],[740,1058],[825,1068]] },
  { name: 'San Andreas Ave', k: 0, pts: [[440,1100],[520,1100],[600,1105],[680,1110],[760,1120]] },
  { name: 'Alta St', k: 0, pts: [[470,992],[470,1060],[475,1140]] },
  { name: 'Elgin Ave', k: 0, pts: [[505,988],[510,1060],[515,1140],[520,1150]] },
  { name: 'Power St', k: 0, pts: [[545,970],[550,1060],[555,1135]] },
  { name: 'Popular St', k: 0, pts: [[620,1000],[625,1080],[630,1150],[640,1240]] },
  { name: 'Mirror Park Blvd', k: 0, pts: [[700,988],[720,1040],[735,1100]] },
  { name: 'Nikola Ave', k: 0, pts: [[760,988],[770,1040],[780,1100]] },
  { name: 'El Rancho Blvd', k: 0, pts: [[660,1120],[665,1190],[670,1255]] },
  { name: 'Capital Blvd', k: 0, pts: [[690,1200],[740,1205],[785,1210]] },

  // ---------------- South Los Santos ----------------
  { name: 'Innocence Blvd', k: 0, pts: [[440,1205],[520,1210],[600,1215],[640,1220]] },
  { name: 'Strawberry Ave', k: 0, pts: [[440,1155],[445,1230],[450,1310]] },
  { name: 'Davis Ave', k: 0, pts: [[485,1160],[495,1240],[505,1320],[510,1365]] },
  { name: 'Grove St', k: 0, pts: [[515,1185],[535,1215],[550,1240]] },
  { name: 'Carson Ave', k: 0, pts: [[390,1250],[480,1255],[570,1262],[630,1268]] },
  { name: 'Forum Dr', k: 0, pts: [[530,1195],[560,1235],[590,1275]] },
  { name: 'Macdonald St', k: 0, pts: [[420,1290],[520,1295],[610,1300]] },
  { name: 'Roy Lowenstein Blvd', k: 0, pts: [[575,1160],[585,1230],[590,1300]] },
  { name: 'Jamestown St', k: 0, pts: [[400,1200],[410,1280],[420,1340]] },
  { name: 'Brouge Ave', k: 0, pts: [[340,1240],[390,1235],[440,1232]] },
  { name: 'New Empire Way', k: 0, pts: [[290,1290],[340,1315],[400,1340],[460,1350]] },
  { name: 'Buccaneer Way', k: 0, pts: [[600,1320],[660,1340],[720,1350]] },
  { name: 'Dutch London St', k: 0, pts: [[540,1330],[600,1345],[660,1360]] },

  // ---------------- Vinewood Hills, Great Chaparral, Chumash ----------------
  { name: 'Marlowe Dr', k: 1, pts: [[440,985],[460,935],[510,910],[570,900],[630,885]] },
  { name: 'Mad Wayne Thunder Dr', k: 1, pts: [[380,985],[400,940],[440,905],[480,905]] },
  { name: 'North Rockford Dr', k: 1, pts: [[330,995],[320,940],[300,880],[262,842]] },
  { name: 'Galileo Rd', k: 1, pts: [[560,935],[590,900],[610,880]] },
  { name: 'Baytree Canyon Rd', k: 1, pts: [[300,880],[360,860],[430,860],[500,860],[560,850],[640,850],[700,860]] },
  { name: 'Tongva Dr', k: 1, pts: [[158,860],[220,870],[300,880]] },
  { name: 'Banham Canyon Dr', k: 1, pts: [[130,970],[180,965],[240,980],[300,992]] },
  { name: 'Tataviam Truckway', k: 1, pts: [[700,860],[760,890],[815,905],[840,900]] },
  { name: 'Senora Rd', k: 1, pts: [[600,930],[640,870],[700,820],[740,760],[760,700]] },

  // ---------------- Blaine County: Grand Senora, Sandy Shores, Grapeseed ----------------
  { name: 'Marina Dr', k: 1, pts: [[460,640],[530,648],[600,652],[660,642],[720,615],[770,580]] },
  { name: 'Alhambra Dr', k: 1, pts: [[620,652],[640,690],[660,730]] },
  { name: 'Panorama Dr', k: 1, pts: [[680,640],[700,700],[710,760]] },
  { name: 'Niland Ave', k: 1, pts: [[600,692],[660,690],[720,682]] },
  { name: 'Joshua Rd', k: 1, pts: [[560,722],[600,780],[680,800],[760,790]] },
  { name: 'East Joshua Rd', k: 1, pts: [[760,690],[790,620],[800,560],[790,510]] },
  { name: 'Grapeseed Main St', k: 1, pts: [[760,500],[790,540],[830,580]] },
  { name: 'Seaview Rd', k: 1, pts: [[680,572],[720,540],[770,520]] },
  { name: 'Cat-Claw Ave', k: 1, pts: [[460,640],[440,610],[420,570]] },
  { name: 'Harmony Rd', k: 1, pts: [[420,728],[430,690],[440,650]] },
  { name: 'Humane Labs Rd', k: 1, pts: [[880,705],[870,740],[860,765]] },
  { name: 'Grand Senora Trail', k: 1, pts: [[480,725],[500,790],[560,810],[640,815]] },

  // ---------------- Paleto Bay, Mount Chiliad, Zancudo ----------------
  { name: 'Paleto Blvd', k: 1, pts: [[560,225],[600,200],[640,178]] },
  { name: 'Duluoz Ave', k: 1, pts: [[575,170],[610,205],[640,232]] },
  { name: 'Procopio Dr', k: 1, pts: [[640,178],[690,200],[720,230]] },
  { name: 'North Calafia Way', k: 1, pts: [[500,120],[540,180],[560,225]] },
  { name: 'Chiliad Mountain Trail', k: 1, pts: [[540,232],[520,280],[480,330],[440,380],[380,420],[330,432]] },
  { name: 'Chiliad State Rd', k: 1, pts: [[560,310],[600,360],[700,400],[760,420],[830,430]] },
  { name: 'Raton Canyon Rd', k: 1, pts: [[330,432],[300,480],[260,520],[220,520]] },
  { name: 'Zancudo Rd', k: 1, pts: [[170,600],[230,590],[290,580],[350,560],[420,540],[500,520],[560,505]] },
  { name: 'Mount Gordo Rd', k: 1, pts: [[845,440],[800,390],[790,360]] },
  { name: 'Braddock Pass', k: 1, pts: [[700,400],[760,345],[815,360]] },
  { name: 'Sawmill Rd', k: 1, pts: [[400,115],[440,160],[470,180]] },
];

// Neighborhood side streets: small grids [x0, y0, x1, y1, spacing]
SCC.BLOCKS = [
  [430, 1170, 560, 1345, 18],  // Davis / Strawberry / Chamberlain
  [585, 1215, 640, 1300, 18],  // Rancho
  [232, 1128, 335, 1205, 16],  // Vespucci Canals
  [262, 1005, 420, 1095, 22],  // Rockford Hills / Morningwood / Little Seoul
  [470, 1000, 610, 1135, 17],  // Pillbox Hill / Alta / Downtown
  [690, 990, 800, 1100, 20],   // Mirror Park / East Vinewood
  [640, 1120, 760, 1170, 20],  // La Mesa
  [605, 662, 705, 725, 17],    // Sandy Shores
  [560, 165, 660, 235, 17],    // Paleto Bay
  [765, 512, 825, 570, 20],    // Grapeseed
  [405, 700, 445, 740, 14],    // Harmony
];

// neighbourhood names shown on the map at mid zoom
SCC.HOODS = [
  ['STRAWBERRY', 440, 1190], ['DAVIS', 500, 1235], ['CHAMBERLAIN HILLS', 398, 1240], ['RANCHO', 590, 1255], ['BANNING', 480, 1330],
  ['VESPUCCI CANALS', 285, 1175], ['DEL PERRO', 205, 1060], ['ROCKFORD HILLS', 325, 1030], ['MORNINGWOOD', 262, 1000], ['LITTLE SEOUL', 380, 1095],
  ['PILLBOX HILL', 520, 1090], ['ALTA', 455, 1060], ['WEST VINEWOOD', 455, 1010], ['EAST VINEWOOD', 660, 1020], ['MIRROR PARK', 735, 1000],
  ['LA MESA', 690, 1150], ['CYPRESS FLATS', 710, 1215], ['EL BURRO HEIGHTS', 765, 1215], ['ELYSIAN ISLAND', 665, 1350],
  ['SANDY SHORES', 650, 700], ['PALETO BAY', 610, 190], ['GRAPESEED', 795, 540], ['HARMONY', 425, 712], ['CHUMASH', 135, 925],
];

// freeway names drawn on the map
SCC.ROADS = SCC.STREETS.filter((s) => s.k === 2);
