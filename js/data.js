// SCC — static game data: map, jurisdictions, units, calls, codes.
window.SCC = window.SCC || {};

// World is 1000 x 1400 units, north is up.
SCC.ZONES = [
  { id: 'davis', name: 'South Los Santos', station: 'Davis Sheriff Station', code: 1, cost: 0, rank: 0, rural: false,
    poly: [[380,1150],[620,1150],[640,1260],[780,1270],[760,1370],[560,1385],[420,1370],[260,1345],[300,1230]],
    sx: 490, sy: 1235, lx: 470, ly: 1300 },
  { id: 'vespucci', name: 'West Los Santos', station: 'Vespucci Beach Substation', code: 2, cost: 12000, rank: 1, rural: false,
    poly: [[150,1080],[180,1000],[420,985],[430,1150],[380,1150],[300,1230],[220,1190]],
    sx: 275, sy: 1095, lx: 300, ly: 1125 },
  { id: 'vinewood', name: 'Central & East Los Santos', station: 'East Vinewood Station', code: 3, cost: 30000, rank: 2, rural: false,
    poly: [[420,985],[560,935],[800,960],[835,1100],[780,1270],[640,1260],[620,1150],[430,1150]],
    sx: 610, sy: 1040, lx: 640, ly: 1080 },
  { id: 'hills', name: 'Vinewood Hills & Chumash', station: 'Great Chaparral Substation', code: 4, cost: 45000, rank: 3, rural: true,
    poly: [[90,1000],[110,900],[200,800],[420,830],[700,840],[880,880],[800,960],[560,935],[420,985],[180,1000],[150,1080]],
    sx: 330, sy: 880, lx: 420, ly: 880 },
  { id: 'sandy', name: 'Blaine County — Grand Senora', station: 'Sandy Shores Sheriff\'s Office', code: 5, cost: 70000, rank: 4, rural: true,
    poly: [[200,800],[170,720],[220,650],[300,560],[420,480],[600,460],[760,480],[880,560],[920,700],[880,880],[700,840],[420,830]],
    sx: 640, sy: 710, lx: 560, ly: 770 },
  { id: 'paleto', name: 'Blaine County — Paleto & Chiliad', station: 'Paleto Bay Sheriff\'s Office', code: 6, cost: 110000, rank: 5, rural: true,
    poly: [[140,640],[120,520],[160,380],[200,220],[300,110],[450,70],[650,120],[780,250],[860,400],[880,560],[760,480],[600,460],[420,480],[300,560],[220,650]],
    sx: 605, sy: 165, lx: 480, ly: 250 },
];

// Stations. The main station of a zone comes with the zone; extra stations are bought.
SCC.STATIONS = [
  { id: 'davis',     zone: 'davis',    name: 'Davis Sheriff Station',         code: 1, x: 490, y: 1235, main: true },
  { id: 'lsia',      zone: 'davis',    name: 'Aero Bureau Hangar — LSIA',     code: 7, x: 330, y: 1300, cost: 18000, rank: 3 },
  // SEB staging facility beside the airport: always operational, houses only the county-wide SEB team.
  { id: 'nmtc',      zone: 'davis',    name: 'Nelson Moler Training Center',  code: 11, x: 425, y: 1296, team: 'seb' },
  { id: 'vespucci',  zone: 'vespucci', name: 'Vespucci Beach Substation',     code: 2, x: 275, y: 1095, main: true },
  { id: 'vinewood',  zone: 'vinewood', name: 'East Vinewood Station',         code: 3, x: 610, y: 1040, main: true },
  { id: 'lamesa',    zone: 'vinewood', name: 'La Mesa Substation',            code: 8, x: 705, y: 1165, cost: 16000, rank: 3 },
  { id: 'hills',     zone: 'hills',    name: 'Great Chaparral Substation',    code: 4, x: 330, y: 880, main: true },
  { id: 'sandy',     zone: 'sandy',    name: 'Sandy Shores Sheriff\'s Office', code: 5, x: 640, y: 710, main: true },
  { id: 'grapeseed', zone: 'sandy',    name: 'Grapeseed Substation',          code: 9, x: 775, y: 560, cost: 22000, rank: 4 },
  { id: 'paleto',    zone: 'paleto',   name: 'Paleto Bay Sheriff\'s Office',  code: 6, x: 605, y: 165, main: true },
  { id: 'zancudo',   zone: 'paleto',   name: 'Raton Canyon Ranger Post',      code: 10, x: 315, y: 456, cost: 26000, rank: 5 },
];
SCC.STATION_CAP = 10; // patrol deputies per station (kept for older code paths)
// Each station has its own limit per unit type. Aero, SEB and bomb techs are county-wide teams instead.
SCC.STATION_CAPS = { patrol: 10, motor: 3, k9: 2, met: 2, det: 3, spt: 3, sar: 2 };
// County-wide teams: their members don't use station slots. Bomb techs are trained out of SEB and count toward it.
SCC.TEAMS = {
  aero: { name: 'Aero Bureau', max: 2, types: ['air'] },
  seb: { name: 'Special Enforcement Bureau', max: 10, types: ['seb', 'bomb'] },
};

// Prestige: permanent perks bought with Challenge Coins
SCC.PERKS = [
  { id: 'seed',     name: 'Seed Money',            desc: '+$5,000 starting cash per level.', costs: [1,2,3,4,5] },
  { id: 'legacy',   name: 'Sheriff Mendez\'s Legacy', desc: 'Sheriff Grant Mendez funds +1 free Patrol Cruiser at the start of each watch per level.', costs: [2,3,5] },
  { id: 'veteran',  name: 'Veteran Deputies',      desc: '+3% success chance on every call per level.', costs: [2,4,6] },
  { id: 'fasttrack',name: 'Fast Track Promotions', desc: '+15% XP earned per level.', costs: [1,2,3,5] },
  { id: 'favor',    name: 'County Favor',          desc: '+15% hourly county budget per level.', costs: [1,3,5,7] },
  { id: 'calltaker',name: 'Seasoned Call-Takers',  desc: '+10% call hold time per level.', costs: [2,3,5] },
  { id: 'pipeline', name: 'Academy Pipeline',      desc: '-8% unit purchase cost per level.', costs: [2,4,6] },
  { id: 'goodwill', name: 'Public Goodwill',       desc: '+10 starting public trust per level.', costs: [2,4] },
];
// Field Requisitions: spend Challenge Coins during a watch for an immediate boost
SCC.REQUISITIONS = [
  { id: 'funding', name: 'Emergency Funding', icon: '💵', cost: 1, desc: 'The Board releases emergency money: +$3,000, plus $1,500 per rank.' },
  { id: 'outreach', name: 'Community Outreach Blitz', icon: '🤝', cost: 1, desc: 'Town halls and school visits across the county: +8 public trust.' },
  { id: 'overtime', name: 'Overtime Callout', icon: '☕', cost: 2, desc: 'Fresh deputies on overtime: every unit\'s fatigue resets and anyone on a 10-7 break returns to service.' },
  { id: 'graduates', name: 'Academy Graduates', icon: '🎓', cost: 2, desc: 'A free Patrol Cruiser joins the station with the fewest units (if it has room).' },
  { id: 'directive', name: 'Sheriff Mendez\'s Directive', icon: '⭐', cost: 3, desc: 'All-hands order from Sheriff Grant Mendez: +8% success on every call for the next 3 in-game hours.' },
];
SCC.PRESTIGE_RANK = 5; // rank index needed to retire

SCC.WATER = [ { name: 'Alamo Sea', x: 570, y: 590, rx: 100, ry: 48 } ];


// Points of interest: [name, zone, x, y, tags]
SCC.POIS = [
  ['Davis Ave & Grove St', 'davis', 520, 1200, ['res','street']],
  ['Strawberry Ave', 'davis', 430, 1180, ['res','street']],
  ['Chamberlain Hills', 'davis', 400, 1225, ['res']],
  ['Rancho Projects', 'davis', 570, 1235, ['res']],
  ['LTD Gasoline, Davis', 'davis', 470, 1255, ['store']],
  ['24/7 Supermarket, Strawberry', 'davis', 445, 1200, ['store']],
  ['Davis Mega Mall', 'davis', 455, 1168, ['store','business']],
  ['Cluckin\' Bell, Davis', 'davis', 545, 1215, ['store']],
  ['LS International Airport', 'davis', 350, 1320, ['airport','business']],
  ['Elysian Island Docks', 'davis', 650, 1330, ['business','water']],
  ['Maze Bank Arena', 'davis', 565, 1305, ['business','event']],
  ['Olympic Fwy, Rancho', 'davis', 585, 1195, ['hwy']],
  ['Banning', 'davis', 480, 1335, ['res']],
  ['Fleeca Bank, Strawberry', 'davis', 415, 1165, ['bank']],

  ['Vespucci Beach Boardwalk', 'vespucci', 225, 1130, ['beach','store','event']],
  ['Del Perro Pier', 'vespucci', 182, 1073, ['beach','business','event']],
  ['Portola Dr, Rockford Hills', 'vespucci', 330, 1020, ['res','store']],
  ['Morningwood Blvd', 'vespucci', 265, 1015, ['res','street']],
  ['Little Seoul', 'vespucci', 370, 1110, ['res','store']],
  ['Vespucci Canals', 'vespucci', 290, 1165, ['res','water']],
  ['Fleeca Bank, Rockford Hills', 'vespucci', 355, 1045, ['bank']],
  ['Del Perro Fwy', 'vespucci', 305, 1080, ['hwy']],
  ['Bahama Mamas West', 'vespucci', 340, 1065, ['bar']],
  ['Vangelico Jewelry, Rockford Hills', 'vespucci', 312, 1035, ['bank','store']],

  ['Pillbox Hill', 'vinewood', 500, 1080, ['business','street']],
  ['Legion Square', 'vinewood', 515, 1105, ['park','street','event']],
  ['Pacific Standard Bank, Vinewood Blvd', 'vinewood', 530, 1000, ['bank','major']],
  ['Vinewood Blvd', 'vinewood', 480, 1005, ['street','bar','store','event']],
  ['Tequi-la-la, West Vinewood', 'vinewood', 455, 1000, ['bar']],
  ['Mirror Park', 'vinewood', 720, 1010, ['res','park']],
  ['East Vinewood', 'vinewood', 655, 1005, ['res']],
  ['La Mesa', 'vinewood', 680, 1140, ['res','business']],
  ['Cypress Flats', 'vinewood', 702, 1207, ['business']],
  ['El Burro Heights', 'vinewood', 760, 1200, ['res']],
  ['Pillbox Hill Medical Center', 'vinewood', 560, 1120, ['business']],
  ['Alta St', 'vinewood', 460, 1050, ['res']],
  ['LS Freeway, La Mesa', 'vinewood', 640, 1180, ['hwy']],
  ['Ammu-Nation, Pillbox Hill', 'vinewood', 540, 1060, ['store']],

  ['Vinewood Sign', 'hills', 560, 895, ['trail','park']],
  ['Vinewood Hills Estates', 'hills', 480, 905, ['res']],
  ['Tongva Hills', 'hills', 220, 870, ['trail','res']],
  ['Banham Canyon Dr', 'hills', 150, 960, ['res','street']],
  ['Great Chaparral', 'hills', 291, 864, ['res']],
  ['Richman Glen', 'hills', 391, 953, ['res']],
  ['Tataviam Mountains', 'hills', 790, 905, ['trail']],
  ['Land Act Dam', 'hills', 700, 870, ['water','trail']],
  ['Chumash Plaza', 'hills', 130, 940, ['store','beach']],
  ['Great Ocean Hwy, Chumash', 'hills', 154, 880, ['hwy']],
  ['Galileo Observatory', 'hills', 610, 880, ['park','trail']],
  ['Senora Fwy, Palomino', 'hills', 830, 905, ['hwy']],

  ['Sandy Shores', 'sandy', 650, 690, ['res','store']],
  ['Yellow Jack Inn', 'sandy', 560, 720, ['bar']],
  ['Liquor Ace, Sandy Shores', 'sandy', 675, 670, ['store']],
  ['Sandy Shores Airfield', 'sandy', 710, 659, ['airport']],
  ['Alamo Sea (on the water)', 'sandy', 570, 590, ['water']],
  ['Alamo Sea Shoreline', 'sandy', 454, 625, ['water','beach']],
  ['Grapeseed Farms', 'sandy', 790, 545, ['rural','res']],
  ['Harmony', 'sandy', 420, 725, ['store','street']],
  ['Route 68, Harmony', 'sandy', 335, 760, ['hwy']],
  ['Grand Senora Desert', 'sandy', 520, 790, ['trail','rural']],
  ['Bolingbroke Penitentiary', 'sandy', 760, 780, ['prison']],
  ['Humane Labs & Research', 'sandy', 860, 740, ['business','major']],
  ['Stab City', 'sandy', 430, 598, ['res','rural']],
  ['Senora Fwy, Grand Senora', 'sandy', 865, 646, ['hwy']],
  ['Sandy Shores Trailer Park', 'sandy', 605, 705, ['res']],

  ['Paleto Bay', 'paleto', 620, 185, ['res','store']],
  ['Blaine County Savings Bank, Paleto', 'paleto', 590, 205, ['bank','major']],
  ['Paleto Forest Sawmill', 'paleto', 460, 170, ['rural','trail']],
  ['Mount Chiliad Summit', 'paleto', 470, 330, ['trail']],
  ['Chiliad Mountain State Wilderness', 'paleto', 560, 310, ['trail']],
  ['Raton Canyon', 'paleto', 330, 420, ['trail','water']],
  ['Fort Zancudo Perimeter', 'paleto', 220, 520, ['military']],
  ['Lago Zancudo', 'paleto', 240, 590, ['water','trail']],
  ['Procopio Beach', 'paleto', 690, 200, ['beach']],
  ['Great Ocean Hwy, Paleto', 'paleto', 370, 133, ['hwy']],
  ['Mount Gordo', 'paleto', 800, 380, ['trail']],
  ['Braddock Pass', 'paleto', 700, 400, ['trail','hwy']],
  ['Cluckin\' Bell Farms, Paleto', 'paleto', 540, 235, ['business']],
];

// Capabilities shown as chips
SCC.CAPS = {
  patrol: { name: 'Patrol', short: 'PTL', color: '#3ee08f' },
  traffic:{ name: 'Traffic', short: 'TRF', color: '#7dd3fc' },
  k9:     { name: 'K-9', short: 'K9', color: '#f59e0b' },
  met:    { name: 'Mental Eval', short: 'MET', color: '#c084fc' },
  det:    { name: 'Detective', short: 'DET', color: '#94a3b8' },
  air:    { name: 'Aero', short: 'AIR', color: '#38bdf8' },
  spt:    { name: 'SPT', short: 'SPT', color: '#fb7185' },
  sar:    { name: 'Search & Rescue', short: 'SAR', color: '#fbbf24' },
  seb:    { name: 'SEB', short: 'SEB', color: '#ef4444' },
  bomb:   { name: 'Arson/Explosives', short: 'AED', color: '#f97316' },
};

// How well a unit with another capability can stand in for a missing one.
SCC.SUBS = {
  traffic: { patrol: 0.85 }, met: { patrol: 0.55 }, k9: { patrol: 0.6 }, det: { patrol: 0.6 },
  air: { patrol: 0.65 }, sar: { air: 0.8, patrol: 0.5 }, spt: { seb: 0.9, patrol: 0.55 },
  seb: { spt: 0.7, patrol: 0.3 }, bomb: { seb: 0.5 }, patrol: { traffic: 0.9, k9: 0.8, spt: 1.0 },
};

// speed in world units per game-second
SCC.UNIT_TYPES = {
  patrol: { name: 'Patrol Cruiser', vehicle: 'Stanier Sheriff Cruiser', caps: ['patrol'], cost: 2500, upkeep: 30, speed: 22, rank: 0,
            desc: 'The backbone of the department. The only unit you hire directly — every specialist starts as a patrol deputy.' },
  motor:  { name: 'Traffic Motor', vehicle: 'Sheriff Motorcycle', caps: ['traffic','patrol'], cost: 3000, from: 'patrol', upkeep: 32, speed: 30, rank: 1,
            desc: 'Fast traffic enforcement: collisions, DUIs, reckless drivers. Can fill a patrol slot.' },
  k9:     { name: 'K-9 Unit', vehicle: 'K-9 Granger', caps: ['k9'], cost: 6000, from: 'patrol', upkeep: 55, speed: 23, rank: 2,
            desc: 'Deploys the dog on fleeing suspects: big boost vs runners and faster apprehensions. Narcotics detection.' },
  met:    { name: 'Mental Evaluation Team', vehicle: 'Unmarked Stanier', caps: ['met'], cost: 5000, from: 'patrol', upkeep: 45, speed: 21, rank: 2,
            desc: 'Deputy + clinician. De-escalates 5150 and crisis calls.' },
  det:    { name: 'Detective Bureau', vehicle: 'Unmarked Fugitive', caps: ['det'], cost: 6500, from: 'patrol', upkeep: 55, speed: 21, rank: 2,
            desc: 'Investigators. Solve cases where the suspect is already gone (GOA) and raise apprehension odds on every crime.' },
  air:    { name: 'Aero Bureau', vehicle: 'Sheriff Maverick', caps: ['air'], cost: 20000, from: 'patrol', upkeep: 170, speed: 62, rank: 3,
            desc: 'County-wide team (max 2). Flies straight to scene. Critical for pursuits and searches. Frees the deputy\'s station slot.', team: 'aero' },
  spt:    { name: 'Special Problems Team', vehicle: 'SPT Sheriff Granger', caps: ['spt'], cost: 12000, from: 'patrol', upkeep: 110, speed: 23, rank: 4,
            desc: 'Station-level tactical team: gangs, riots, high-risk warrants.' },
  sar:    { name: 'Search & Rescue', vehicle: 'SAR Mesa', caps: ['sar'], cost: 10000, from: 'patrol', upkeep: 80, speed: 24, offroad: 1.3, rank: 4,
            desc: 'Mountain, desert and water rescue. Lost hikers, boats, crashes.' },
  seb:    { name: 'Special Enforcement Bureau', vehicle: 'SEB Riot Van', caps: ['seb'], cost: 25000, from: 'patrol', upkeep: 210, speed: 24, rank: 5,
            team: 'seb', desc: 'County-wide team (max 10 with bomb techs). Frees the deputy\'s station slot. SWAT. Stays on STANDBY — only deploys to calls that need a tactical response (armed/barricaded suspects, hostages, heists).', standby: true },
  bomb:   { name: 'Arson/Explosives Detail', vehicle: 'AED Truck', caps: ['bomb'], cost: 15000, from: 'seb', upkeep: 130, speed: 20, rank: 5,
            desc: 'Part of the county-wide SEB team. Suspicious packages, IEDs and arson investigation.', team: 'seb' },
};
SCC.UNIT_TYPES.sup = { name: 'Field Supervisor', vehicle: 'Supervisor Stanier', caps: ['patrol'], cost: 0, upkeep: 0, speed: 24, rank: 99, supervisor: true,
  desc: 'Your Field Sergeant in a supervisor car. Fills a patrol slot; on scene adds +5% success and +30% trust gained.' };
// Running costs: all upkeep 20% lower than the original sheet.
for (const k in SCC.UNIT_TYPES) SCC.UNIT_TYPES[k].upkeep = Math.round(SCC.UNIT_TYPES[k].upkeep * 0.8);
// Starting crime level per area (0-100). Later areas start rougher.
SCC.CRIME0 = { davis: 35, vespucci: 30, vinewood: 40, hills: 30, sandy: 45, paleto: 40 };
// Crime waves: a few hours of one kind of trouble in one area.
SCC.WAVES = [
  { id: 'gang', name: 'Gang war', icon: '🔫', calls: ['gang', '246', '245', '211', '201', '187', '417'], msg: 'Rival sets are feuding. Expect gang fights and shootings.' },
  { id: 'burglary', name: 'Burglary spree', icon: '🏚', calls: ['459R', '459P', '211A', '488', '10851R'], msg: 'A crew is hitting homes and stores across the area.' },
  { id: 'racing', name: 'Street racing surge', icon: '🏁', calls: ['1182', '1181', '1180', '23103', '23152', '1080'], msg: 'Street racers are out in force. Expect collisions and pursuits.' },
  { id: 'unrest', name: 'Civil unrest', icon: '📢', calls: ['415', 'riot', '245', '594'], msg: 'Protests are turning tense. Expect disturbances and fights.' },
];
// Certifications: patrol deputies trained for K-9 or MET work stay station patrol cars
// but can also cover those calls. One certification per car.
SCC.CERTS = {
  k9: { name: 'K-9 Handler', short: 'K9', base: 'patrol', upkeep: 20, desc: 'Deputy is paired with a patrol dog. The car stays on station patrol but can answer K-9 calls, track runners and run narcotics sweeps.' },
  met: { name: 'Crisis Intervention (MET)', short: 'MET', base: 'patrol', upkeep: 15, desc: 'Deputy is trained for crisis calls and works with a county clinician. Stays on patrol but can answer 918 / mental health calls and do welfare checks.' },
  sar: { name: 'Search & Rescue', short: 'SAR', base: 'patrol', upkeep: 20, desc: 'Deputy is trained for mountain, desert and water rescue. Stays on patrol but can answer SAR calls (lost hikers, boats, crashes) and runs trail and shoreline patrols.' },
  bomb: { name: 'Arson/Explosives (AED)', short: 'AED', base: 'seb', upkeep: 30, max: 2, desc: 'An SEB operator trained as a bomb tech (max 2 county-wide). Stays on the county-wide SEB team but can also handle suspicious packages, IEDs and arson calls.' },
};
SCC.UNIT_ORDER = ['patrol','motor','k9','met','det','air','spt','sar','seb','bomb'];

SCC.RANKS = [
  { name: 'Dispatcher Trainee', xp: 0 },
  { name: 'Dispatcher I', xp: 300 },
  { name: 'Dispatcher II', xp: 1100 },
  { name: 'Senior Dispatcher', xp: 2800 },
  { name: 'Lead Dispatcher', xp: 5500 },
  { name: 'SCC Supervisor', xp: 10000 },
  { name: 'SCC Watch Commander', xp: 22000 },
  { name: 'SCC Director', xp: 40000 },
];

// Per-class equipment, vehicles, qualifications and training.
// fx: succ = +success when this class is on scene, spd = +speed, scene = -time on scene, safe = -injury risk,
//     run = +success vs running suspects, goa = +success vs gone-on-arrival, armed = +success on violent calls,
//     pursuit = +success & +escape time on vehicle pursuits, trust = +trust gained
SCC.CLASS_UP = {
  patrol: [
    { id: 'spikes', name: 'Spike Strips (Stop Sticks)', desc: 'Tire deflation devices in every trunk. Pursuits end faster.', cost: 3500, rank: 0, fx: { pursuit: 0.08 } },
    { id: 'bwc', name: 'Body-Worn Cameras', desc: 'Transparency builds public trust on every call patrol handles.', cost: 5000, rank: 1, fx: { trust: 0.2 } },
    { id: 'ar15', name: 'Patrol Rifle Program (AR-15)', desc: 'Rifle-qualified deputies carry an AR-15 in the car rack.', cost: 6000, rank: 1, fx: { armed: 0.05 } },
    { id: 'interceptor', name: 'Police Interceptor Package', desc: 'Upfitted pursuit-rated Stanier: suspension, brakes, engine.', cost: 8000, rank: 1, fx: { spd: 0.12 } },
    { id: 'lesslethal', name: 'Less-Lethal: Taser 10 & 40mm', desc: 'Safer resolutions of violent encounters.', cost: 7000, rank: 2, fx: { safe: 0.3, succ: 0.02 } },
    { id: 'cit', name: 'Crisis Intervention Training', desc: '40-hour CIT course. Better outcomes across the board.', cost: 6500, rank: 2, fx: { succ: 0.03 } },
    { id: 'fto', name: 'Field Training Officer Program', desc: 'Experienced FTOs mentor every new deputy. Foot pursuits improve.', cost: 9000, rank: 3, fx: { succ: 0.02, run: 0.04 } },
  ],
  motor: [
    { id: 'lidar', name: 'LIDAR & Dash Cameras', desc: 'Evidence-grade speed enforcement.', cost: 3000, rank: 1, fx: { succ: 0.04 } },
    { id: 'dre', name: 'Drug Recognition Expert Cert', desc: 'DRE-certified motors win DUI and impairment cases.', cost: 5000, rank: 2, fx: { succ: 0.05 } },
    { id: 'bmw', name: 'Police Touring Motor Upgrade', desc: 'New-generation 1250cc police motors.', cost: 7000, rank: 2, fx: { spd: 0.15 } },
    { id: 'mait', name: 'Collision Investigation (MAIT)', desc: 'Multidisciplinary Accident Investigation Team training.', cost: 6000, rank: 3, fx: { scene: 0.25 } },
  ],
  k9: [
    { id: 'dualpurpose', name: 'Dual-Purpose K-9s', desc: 'Dogs certified for patrol apprehension AND narcotics detection.', cost: 6000, rank: 2, fx: { succ: 0.04 } },
    { id: 'tracking', name: 'Tracking & Apprehension Cert', desc: 'Handlers and dogs trained on long tracks and area searches.', cost: 8000, rank: 2, fx: { run: 0.08 } },
    { id: 'k9vest', name: 'Ballistic K-9 Vests', desc: 'Protects dog and handler on violent deployments.', cost: 5000, rank: 3, fx: { safe: 0.4 } },
    { id: 'k9car', name: 'Heat-Alarm K-9 Interceptor', desc: 'Dedicated K-9 vehicle with remote door popper.', cost: 7000, rank: 3, fx: { spd: 0.1, scene: 0.1 } },
  ],
  met: [
    { id: 'clinician', name: 'Licensed Clinician Pairing', desc: 'Each MET deputy rides with a Department of Mental Health clinician.', cost: 6000, rank: 2, fx: { succ: 0.06 } },
    { id: 'deesc', name: 'Advanced De-escalation', desc: 'Time, distance and cover. Fewer use-of-force incidents.', cost: 6000, rank: 3, fx: { safe: 0.35, succ: 0.02 } },
    { id: 'negot', name: 'Crisis Negotiation Certification', desc: 'MET members cross-train as negotiators for barricades and hostages.', cost: 10000, rank: 4, fx: { armed: 0.06 } },
  ],
  det: [
    { id: 'interview', name: 'Interview & Interrogation Cert', desc: 'Reid/PEACE interviewing. More confessions, better cases.', cost: 5000, rank: 2, fx: { succ: 0.04 } },
    { id: 'dna', name: 'Forensic Lab Fast-Track (DNA)', desc: 'Priority DNA and latent print processing.', cost: 9000, rank: 3, fx: { goa: 0.08 } },
    { id: 'alpr', name: 'ALPR & Camera Network', desc: 'License plate readers and business camera canvass tools.', cost: 10000, rank: 3, fx: { goa: 0.05, run: 0.04 } },
    { id: 'phone', name: 'Mobile Phone Forensics', desc: 'Digital extraction kits. Cases close faster.', cost: 8000, rank: 4, fx: { scene: 0.2 } },
  ],
  air: [
    { id: 'flir', name: 'FLIR Thermal Camera', desc: 'Finds hiding suspects in brush, yards and darkness.', cost: 12000, rank: 3, fx: { run: 0.08 } },
    { id: 'nightsun', name: 'Nightsun Searchlight', desc: '30-million-candlepower light for night operations.', cost: 6000, rank: 3, fx: { succ: 0.04 } },
    { id: 'tfo', name: 'Tactical Flight Officer Cert', desc: 'TFOs call pursuits from the air; ground units back off safely.', cost: 14000, rank: 4, fx: { pursuit: 0.08, safe: 0.2 } },
    { id: 'h125', name: 'Twin-Engine Airframe Upgrade', desc: 'Faster, heavier-lift helicopters with hoist capability.', cost: 30000, rank: 5, fx: { spd: 0.15 } },
  ],
  spt: [
    { id: 'shields', name: 'Rifles & Ballistic Shields', desc: 'Level IIIA shields and patrol rifles for every SPT member.', cost: 10000, rank: 4, fx: { armed: 0.05 } },
    { id: 'mff', name: 'Mobile Field Force Training', desc: 'Crowd control formations for riots and unrest.', cost: 12000, rank: 4, fx: { succ: 0.05 } },
    { id: 'breach', name: 'Breaching Certification', desc: 'Mechanical, ballistic and explosive entry.', cost: 14000, rank: 5, fx: { scene: 0.2 } },
    { id: 'armored', name: 'Armored Rescue Vehicle', desc: 'Armored vehicle for deputy and citizen rescue under fire.', cost: 25000, rank: 5, fx: { safe: 0.4 } },
  ],
  sar: [
    { id: 'rope', name: 'Technical Rope Rescue', desc: 'High-angle cliff and canyon rescues.', cost: 8000, rank: 4, fx: { scene: 0.2 } },
    { id: 'swift', name: 'Swiftwater & Dive Certification', desc: 'Water rescue on the Alamo Sea and coastline.', cost: 9000, rank: 4, fx: { succ: 0.05 } },
    { id: 'drones', name: 'Thermal Search Drones', desc: 'Cover huge areas fast when looking for the lost.', cost: 11000, rank: 5, fx: { succ: 0.04, run: 0.04 } },
    { id: 'offroad', name: 'Off-Road Rescue Trucks', desc: 'Lifted 4x4s with winches and rescue gear.', cost: 12000, rank: 5, fx: { spd: 0.18 } },
  ],
  seb: [
    { id: 'm4', name: 'Select-Fire Rifles & Optics', desc: 'Short-barreled rifles, red dots and suppressors.', cost: 15000, rank: 5, fx: { succ: 0.05 } },
    { id: 'cqb', name: 'Close Quarters Battle School', desc: 'Advanced room-clearing and hostage rescue drills.', cost: 18000, rank: 5, fx: { scene: 0.25, armed: 0.03 } },
    { id: 'bearcat', name: 'Armored BearCat', desc: 'Ballistic armored vehicle for tactical approaches.', cost: 30000, rank: 6, fx: { safe: 0.45, succ: 0.03 } },
    { id: 'sniper', name: 'Precision Marksman Team', desc: 'Overwatch snipers for barricades and hostage takers.', cost: 22000, rank: 6, fx: { armed: 0.06 } },
  ],
  bomb: [
    { id: 'suit', name: 'EOD-10 Bomb Suits', desc: 'Full-coverage blast protection for render-safe procedures.', cost: 12000, rank: 5, fx: { safe: 0.4, succ: 0.03 } },
    { id: 'robot', name: 'Remote Bomb Disposal Robot', desc: 'Tracked robot with manipulator arm and disruptor.', cost: 25000, rank: 6, fx: { succ: 0.06 } },
    { id: 'xray', name: 'Portable X-Ray Systems', desc: 'See inside packages without touching them.', cost: 15000, rank: 6, fx: { scene: 0.25 } },
  ],
};

// Field Sergeants — one per area. Perks apply to units based in that area. Locked in until you retire the watch.
SCC.SERGEANTS = [
  { id: 'roberts', name: 'Sgt. Samuel Roberts', title: 'SPT Coordinator — Patrol Division', init: 'SR', color: '#3ee08f',
    bio: 'Runs the Special Problems Team out of Patrol Division. Twenty years working Davis and Strawberry: he picks the deputies, plans the gang sweeps and knows every alley and shortcut by heart.',
    perks: ['SPT +6% success and +12% speed', 'SPT +5% vs running suspects, -20% injury risk', 'SPT training 25% cheaper', 'Patrol units +8% speed, +3% success on every call', '+10% hourly county budget (department-wide)'],
    fx: { spt: { succ: 0.06, spd: 0.12, run: 0.05, safe: 0.2 }, patrol: { spd: 0.08, succ: 0.03 } }, train: { spt: 0.25 }, budget: 0.10 },
  { id: 'callaghan', name: 'Sgt. Roger Callahan', title: 'Safe Streets Bureau — Detective Sgt.', init: 'RC', color: '#cbd5e1',
    bio: 'Runs gang investigations out of Safe Streets Bureau. Knows every set in South LS and who pulled the trigger last weekend.',
    perks: ['+8% success on gang calls (125G) and gunfire (923)', 'Detectives +10% vs GOA suspects', 'Detective training 30% cheaper'],
    fx: { det: { goa: 0.10 } }, train: { det: 0.30 }, gang: 0.08 },
  { id: 'rogers', name: 'Sgt. Julie Rogers', title: 'TB Coordinator', init: 'JR', color: '#f59e0b',
    bio: 'Ran the K-9 unit before moving to the field. Puts dogs and helicopters on runners before they reach the next block.',
    perks: ['K-9 & Aero +6% vs running suspects', 'K-9 units +12% speed', 'K-9 training 25% cheaper'],
    fx: { k9: { run: 0.06, spd: 0.12 }, air: { run: 0.06 } }, train: { k9: 0.25 } },
  { id: 'willis', name: 'Sgt. Larry Willis', title: 'Field Supervisor', init: 'LW', color: '#ef4444',
    bio: 'Ex-SEB team leader. Plans every high-risk approach like a warrant service.',
    perks: ['SPT & SEB +5% success', 'SPT & SEB -30% injury risk', 'Patrol +4% on violent calls'],
    fx: { spt: { succ: 0.05, safe: 0.3 }, seb: { succ: 0.05, safe: 0.3 }, patrol: { armed: 0.04 } } },
  { id: 'morterero', name: 'Sgt. Valentino Morerero', title: 'Homicide Bureau', init: 'VM', color: '#c084fc',
    bio: 'Homicide Bureau sergeant with a near-perfect clearance rate. No murder in Los Santos County goes cold on this watch.',
    perks: ['+10% success on homicides (201 / 203)', 'Detectives +5% on every crime, -30% time on scene', '+20% reward when a Detective is on scene'],
    fx: { det: { succ: 0.05, scene: 0.3 } }, detReward: 0.2, homicide: 0.10 },
  { id: 'avila', name: 'Sgt. Julie Avila', title: 'Patrol Enforcement', init: 'JA', color: '#22d3ee',
    bio: 'Came up through the traffic and gang enforcement teams. Her deputies never just drive around: they stop, check and book.',
    perks: ['Patrol arrests & warrants +10% success in her area', '+25% patrol enforcement revenue in her area', 'Patrol deputies tire 25% slower', 'Patrol +3% success on every call'],
    fx: { patrol: { succ: 0.03 } }, patrolOk: 0.10, patrolCash: 0.25, fatigue: 0.25 },
  { id: 'delgado', name: 'Sgt. Maria Delgado', title: 'Rural Operations', init: 'MD', color: '#fbbf24',
    bio: 'Grew up in Grapeseed and has worked every dirt road in Blaine County. Best suited to the county areas.',
    perks: ['All units in this area +12% speed', 'Search & Rescue and Aero +6% success', 'Patrol +4% vs running suspects'],
    fx: { all: { spd: 0.12 }, sar: { succ: 0.06 }, air: { succ: 0.06 }, patrol: { run: 0.04 } } },
];

SCC.UPGRADES = [
  { id: 'e911', name: 'Enhanced 911 Call-Taking', desc: 'Call-takers keep RPs on the line longer. +15% hold time per level.', costs: [4000, 12000, 30000], rank: [0,2,4] },
  { id: 'driving', name: 'EVOC Pursuit Driving Course', desc: 'Emergency vehicle operations training. +10% unit speed per level.', costs: [6000, 18000, 45000], rank: [1,3,5] },
  { id: 'training', name: 'Advanced Academy Training', desc: '+4% success chance on every call per level.', costs: [8000, 22000, 50000], rank: [1,3,5] },
  { id: 'reports', name: 'Mobile Report Writing', desc: 'MDTs in every car. -12% time on scene per level.', costs: [5000, 15000, 35000], rank: [1,2,4] },
  { id: 'lobby', name: 'Board of Supervisors Lobbying', desc: '+20% hourly county budget per level.', costs: [10000, 30000, 70000], rank: [1,3,5] },
  { id: 'community', name: 'Community Relations Office', desc: '+25% public trust gained, -15% trust lost per level.', costs: [9000, 26000], rank: [2,4] },
  { id: 'medical', name: 'Tactical Medic Program', desc: 'Downed deputies return faster; lower injury risk on failed violent calls.', costs: [12000, 30000], rank: [2,4] },
];

// Patrol enforcement: what idle units do on their own
SCC.PATROL_UPS = [
  { id: 'breakroom', name: 'Station Break Room & Gym', desc: 'Deputies recover from fatigue faster. -30% break time per level.', costs: [4000, 12000], rank: [0, 2] },
  { id: 'evoc', name: 'Emergency Driving Refresher', desc: 'Annual driving refresher. -40% chance of a collision while running Code, per level.', costs: [6000, 16000], rank: [1, 3] },
  { id: 'ecite', name: 'Electronic Citation Devices', desc: 'Handheld e-citation printers. -20% time per traffic stop per level.', costs: [3000, 9000], rank: [0, 2] },
  { id: 'otsgrant', name: 'OTS Traffic Safety Grant', desc: 'State grant money for traffic enforcement. +25% ticket revenue per level.', costs: [5000, 14000, 32000], rank: [0, 2, 4] },
  { id: 'alpr', name: 'ALPR Cameras on Patrol Cars', desc: 'Plate readers flag stolen and wanted vehicles. +20% more self-initiated activity and more 10-29V recoveries per level.', costs: [7000, 20000], rank: [1, 3] },
  { id: 'clets', name: 'MDT Warrant Access (CLETS)', desc: 'Instant 10-28 wants/warrants checks from the car. Doubles warrant arrests.', costs: [8000], rank: [2] },
  { id: 'narco', name: 'Street Narcotics Training', desc: 'Deputies recognise dealing and possession. +60% on-view narcotics arrests and higher arrest bounty.', costs: [9000], rank: [2] },
  { id: 'transport', name: 'Prisoner Transport Van', desc: 'A jail van collects arrestees in the field. Transports 50% faster.', costs: [11000], rank: [2] },
  { id: 'proactive', name: 'Proactive Policing Strategy', desc: 'Saturation patrols in hot spots. -5% incoming 911 calls per level (deterrence).', costs: [10000, 25000, 55000], rank: [1, 3, 5] },
  { id: 'saturation', name: 'DUI Saturation Patrols', desc: 'Night DUI enforcement. Activity at night pays +40% and finds more DUI drivers.', costs: [12000], rank: [3] },
];


// Call types.
// pr: 1 = Code 3 emergency, 2 = urgent, 3 = routine
// req: required caps; bonus: optional caps that raise success & reward
SCC.CALLS = [
  // ---- Priority 3 ----
  { id: '415', code: '125', name: 'Disturbance', pr: 3, req: { patrol: 1 }, tags: ['res','bar','street'], reward: 180, xp: 10, scene: 14, hold: 75, rank: 0, w: 10,
    esc: '245', backup: 0.08, descs: ['RP reports loud party and fighting neighbors at {loc}.', 'Verbal dispute between two males in front of {loc}.', 'Intoxicated subject yelling at customers, {loc}.'] },
  { id: '459R', code: '927', name: 'Burglary Report (cold)', pr: 3, req: { patrol: 1 }, bonus: ['det'], tags: ['res','store','business'], reward: 160, xp: 9, scene: 18, hold: 95, rank: 0, w: 7,
    descs: ['Homeowner returned to find rear door pried open, {loc}.', 'Business owner reports overnight break-in, {loc}.'] },
  { id: '488', code: '927', name: 'Shoplifter Detained', pr: 3, req: { patrol: 1 }, tags: ['store'], reward: 150, xp: 8, scene: 12, hold: 80, rank: 0, w: 8,
    descs: ['Loss prevention holding a shoplifter at {loc}.', 'Security detained a juvenile for theft at {loc}.'] },
  { id: '594', code: '927', name: 'Vandalism', pr: 3, req: { patrol: 1 }, tags: ['res','business','park','street'], reward: 130, xp: 7, scene: 10, hold: 90, rank: 0, w: 6,
    descs: ['Fresh graffiti and broken windows at {loc}.', 'Subjects tagging a wall at {loc}, last seen on foot.'] },
  { id: '925', code: '925', name: 'Suspicious Person', pr: 3, req: { patrol: 1 }, bonus: ['k9'], tags: ['res','business','park','store'], reward: 140, xp: 8, scene: 10, hold: 80, rank: 0, w: 7,
    esc: '459P', descs: ['Male checking car door handles at {loc}.', 'Subject loitering behind the building at {loc} for an hour.'] },
  { id: '10851R', code: '306', name: 'Stolen Vehicle Report', pr: 3, req: { patrol: 1 }, tags: ['res','store','business','street'], reward: 150, xp: 8, scene: 12, hold: 100, rank: 0, w: 5,
    descs: ['RP\'s vehicle stolen overnight from {loc}.', 'Rental car reported stolen from {loc}.'] },
  { id: '1182', code: '902T', name: 'Traffic Collision — Property Damage', pr: 3, req: { traffic: 1 }, tags: ['hwy','street'], reward: 170, xp: 9, scene: 12, hold: 85, rank: 0, w: 7,
    descs: ['Two-vehicle fender bender blocking a lane at {loc}.', 'Vehicle into a light pole, no injuries, {loc}.'] },
  { id: '23103', code: '927', name: 'Reckless Driver', pr: 3, req: { traffic: 1 }, tags: ['hwy','street'], reward: 160, xp: 9, scene: 8, hold: 60, rank: 1, w: 5,
    esc: '1181', descs: ['Lifted pickup weaving through traffic near {loc}.', 'Street racers spotted near {loc}.'] },
  { id: 'animal', code: '927', name: 'Animal Complaint', pr: 3, req: { patrol: 1 }, tags: ['trail','rural','res'], reward: 140, xp: 8, scene: 10, hold: 110, rank: 0, w: 4, rural: true,
    descs: ['Mountain lion sighted near homes at {loc}.', 'Loose cattle on the roadway at {loc}.', 'Coyotes attacking livestock, {loc}.'] },
  { id: '1057', code: '927', name: 'Missing Person', pr: 3, req: { patrol: 1 }, bonus: ['k9','air'], tags: ['res','park','trail'], reward: 220, xp: 12, scene: 20, hold: 110, rank: 0, w: 4,
    descs: ['Elderly male with dementia wandered away from {loc}.', 'Juvenile did not return home, last seen near {loc}.'] },

  // ---- Priority 2 ----
  { id: '211A', code: '927', name: 'Silent Hold-Up Alarm', pr: 2, req: { patrol: 2 }, bonus: ['det'], tags: ['bank','store'], reward: 420, xp: 22, scene: 14, hold: 50, rank: 0, w: 5,
    esc: '211', backup: 0.1, descs: ['Silent hold-up alarm activation at {loc}.', 'Panic button pressed at {loc}, no answer on callback.'] },
  { id: '459P', code: '925', name: 'Prowler / Burglary In Progress', pr: 2, req: { patrol: 2 }, bonus: ['k9'], tags: ['res','business','store'], reward: 450, xp: 24, scene: 16, hold: 50, rank: 0, w: 6,
    backup: 0.12, violent: true, descs: ['RP hears someone breaking glass downstairs, {loc}.', 'Two suspects inside a closed business at {loc}.'] },
  { id: '245', code: '125', name: 'Fight — Assault With a Weapon', pr: 2, req: { patrol: 2 }, bonus: ['det','k9'], tags: ['res','bar','street','park'], reward: 480, xp: 26, scene: 16, hold: 45, rank: 0, w: 6,
    esc: '246', backup: 0.15, violent: true, descs: ['Male struck with a bat at {loc}, suspect still on scene.', 'Stabbing reported outside {loc}.'] },
  { id: '417', code: '706', name: 'Person With a Gun', pr: 2, req: { patrol: 2 }, bonus: ['k9'], tags: ['store','street','bar','hwy'], reward: 430, xp: 24, scene: 12, hold: 45, rank: 0, w: 4,
    esc: '246', violent: true, descs: ['Road rage — driver pointed a handgun at RP near {loc}.', 'Subject waving a knife at customers, {loc}.'] },
  { id: '1181', code: '902T', name: 'Traffic Collision — Injuries', pr: 2, req: { traffic: 1, patrol: 1 }, tags: ['hwy','street'], reward: 400, xp: 22, scene: 18, hold: 55, rank: 0, w: 5,
    esc: '1180', descs: ['Three-car collision with minor injuries at {loc}.', 'Motorcycle down at {loc}, rider conscious.'] },
  { id: '23152', code: '927', name: 'Possible DUI Driver', pr: 2, req: { traffic: 1 }, tags: ['hwy','street','bar'], reward: 380, xp: 20, scene: 14, hold: 45, rank: 1, w: 5,
    esc: '1180', descs: ['Possible drunk driver, vehicle drifting across lanes at {loc}.', 'Bartender reports intoxicated patron driving off from {loc}.'] },
  { id: '5150', code: '918', name: 'Mental Health Crisis', pr: 2, req: { met: 1 }, tags: ['res','street','park'], reward: 460, xp: 26, scene: 22, hold: 60, rank: 2, w: 6,
    violent: true, descs: ['Subject on a rooftop threatening to jump, {loc}.', 'Adult son in crisis breaking furniture, parents outside, {loc}.'] },
  { id: '11350', code: '927', name: 'Narcotics Activity', pr: 2, req: { patrol: 1, k9: 1 }, tags: ['res','street','park','rural'], reward: 520, xp: 28, scene: 18, hold: 70, rank: 2, w: 5,
    backup: 0.1, descs: ['Hand-to-hand narcotics sales observed at {loc}.', 'Possible drug lab odor coming from trailer at {loc}.'] },
  { id: 'k9track', code: '925', name: 'Suspect Fled on Foot', pr: 2, req: { k9: 1, patrol: 1 }, bonus: ['air'], tags: ['res','trail','business'], reward: 560, xp: 30, scene: 18, hold: 50, rank: 2, w: 4,
    violent: true, descs: ['Burglary suspect jumped fences near {loc}, hiding in yards.', 'Suspect ditched a stolen car and ran into brush at {loc}.'] },
  { id: 'hiker', code: '902', name: 'Lost / Injured Hiker', pr: 2, req: { sar: 1 }, bonus: ['air'], tags: ['trail'], reward: 620, xp: 32, scene: 24, hold: 90, rank: 4, w: 6, rural: true,
    descs: ['Hiker fell off a trail and injured his leg, {loc}.', 'Group of hikers lost after dark near {loc}.'] },
  { id: 'boat', code: '902', name: 'Vessel in Distress', pr: 2, req: { sar: 1 }, tags: ['water'], reward: 600, xp: 32, scene: 22, hold: 70, rank: 4, w: 4,
    descs: ['Fishing boat capsized, two in the water at {loc}.', 'Jet ski rider missing near {loc}.'] },
  { id: 'gang', code: '125G', name: 'Gang Disturbance', pr: 2, req: { patrol: 3 }, bonus: ['spt','air','k9'], tags: ['res','street','park'], reward: 650, xp: 34, scene: 18, hold: 45, rank: 1, w: 4,
    esc: '246', backup: 0.2, violent: true, descs: ['Large group of rival gang members squaring off at {loc}.', 'Gang members blocking the street and throwing bottles, {loc}.'] },
  { id: 'warrant', code: '706', name: 'High-Risk Felony Warrant', pr: 2, req: { spt: 1, patrol: 1 }, bonus: ['k9','seb'], tags: ['res','rural'], reward: 900, xp: 45, scene: 22, hold: 100, rank: 4, w: 4,
    violent: true, descs: ['Detectives request assistance serving an armed-felon warrant at {loc}.', 'Parolee-at-large with weapons history located at {loc}.'] },
  { id: 'zancudo', code: '927', name: 'Trespass — Military Base', pr: 2, req: { patrol: 2 }, bonus: ['air'], tags: ['military'], reward: 700, xp: 36, scene: 16, hold: 50, rank: 0, w: 3,
    descs: ['Base security reports civilian vehicle crashing the gate at {loc}.', 'Subject climbed the perimeter fence at {loc}.'] },

  // ---- Priority 1 ----
  { id: '211', code: '706', name: 'Armed Robbery In Progress', pr: 1, req: { patrol: 2 }, bonus: ['air','k9','det'], tags: ['store','bank'], reward: 850, xp: 45, scene: 16, hold: 38, rank: 0, w: 5,
    backup: 0.18, violent: true, flee: 0.2, descs: ['Two armed suspects robbing the clerk at {loc} right now.', 'Masked male with a handgun holding up {loc}.'] },
  { id: '246', code: '923', name: 'Shots Fired', pr: 1, req: { patrol: 3 }, bonus: ['air','spt','seb','det'], tags: ['res','street','bar'], reward: 950, xp: 50, scene: 18, hold: 35, rank: 0, w: 4,
    backup: 0.2, violent: true, descs: ['Multiple shots fired into a residence at {loc}.', 'ShotSpotter activation, 6 rounds, {loc}.'] },
  { id: '187', code: '203', name: 'Homicide', pr: 1, req: { patrol: 2, det: 1 }, tags: ['res','street','business'], reward: 1300, xp: 70, scene: 30, hold: 60, rank: 3, w: 3,
    descs: ['Victim found deceased with gunshot wounds at {loc}.', 'Body discovered in a vehicle at {loc}.'] },
  { id: '1080', code: '306', name: 'Stolen Vehicle Pursuit', pr: 1, req: { patrol: 2 }, bonus: ['air'], tags: ['hwy','street'], reward: 1000, xp: 55, scene: 12, hold: 30, rank: 0, w: 4,
    moving: true, violent: true, descs: ['Stolen Sultan refusing to yield, heading through {loc}.', 'Robbery suspect vehicle fleeing at high speed near {loc}.'] },
  { id: '1180', code: '902T', name: 'Major Injury Collision', pr: 1, req: { traffic: 1, patrol: 1 }, bonus: ['air'], tags: ['hwy'], reward: 800, xp: 42, scene: 22, hold: 40, rank: 0, w: 4,
    descs: ['Head-on collision, multiple victims trapped at {loc}.', 'Tanker rollover blocking all lanes at {loc}.'] },
  { id: '207', code: '706', name: 'Kidnapping at Gunpoint', pr: 1, req: { patrol: 2, air: 1 }, bonus: ['det','k9'], tags: ['res','store','street'], reward: 1500, xp: 80, scene: 22, hold: 45, rank: 3, w: 3,
    violent: true, descs: ['Witness saw a child forced into a white van at {loc}.', 'Woman abducted at gunpoint from the parking lot at {loc}.'] },
  { id: 'riot', code: '125', name: 'Riot / Civil Unrest', pr: 1, req: { spt: 2, patrol: 2 }, bonus: ['air'], tags: ['event','park','street'], reward: 2400, xp: 110, scene: 30, hold: 60, rank: 4, w: 2,
    backup: 0.3, violent: true, descs: ['Crowd of 200+ looting and setting fires near {loc}.', 'Post-game crowd turned violent outside {loc}.'] },
  { id: 'prison', code: '927', name: 'Inmate Escape', pr: 1, req: { k9: 1, patrol: 2 }, bonus: ['air'], tags: ['prison'], reward: 2200, xp: 100, scene: 26, hold: 50, rank: 4, w: 3,
    violent: true, descs: ['Two inmates escaped {loc}, last seen heading into the desert.', 'Breach in the perimeter fence at {loc}, one inmate missing.'] },
  { id: 'barricade', code: '706', name: 'Armed Barricaded Suspect', pr: 1, req: { seb: 1, patrol: 2 }, bonus: ['k9','met'], tags: ['res','business','rural'], reward: 2800, xp: 130, scene: 34, hold: 70, rank: 5, w: 3,
    violent: true, descs: ['Suspect fired at deputies and barricaded inside {loc}.', 'Armed subject refusing to exit a home at {loc}.'] },
  { id: 'bomb', code: '927', name: 'Suspicious Package / IED', pr: 1, req: { bomb: 1, patrol: 1 }, tags: ['business','airport','bank','event'], reward: 2000, xp: 95, scene: 28, hold: 70, rank: 5, w: 3,
    descs: ['Unattended backpack with wires protruding at {loc}.', 'Threat called in to {loc}, package located near entrance.'] },
  { id: 'crash', code: '902', name: 'Aircraft Down', pr: 1, req: { sar: 1, air: 1 }, bonus: ['patrol'], tags: ['trail','airport'], reward: 2400, xp: 110, scene: 30, hold: 60, rank: 4, w: 2, rural: true,
    descs: ['Small plane crashed into the hillside near {loc}.', 'Skydiving plane went down near {loc}.'] },
  { id: 'hostage', code: '706', name: 'Hostage Situation', pr: 1, req: { seb: 1, spt: 1, air: 1 }, bonus: ['met'], tags: ['bank','store','res'], reward: 4500, xp: 200, scene: 40, hold: 70, rank: 5, w: 2,
    violent: true, descs: ['Robbery gone wrong — suspects holding hostages inside {loc}.', 'Domestic hostage situation, suspect armed with a rifle, {loc}.'] },
  { id: 'active', code: '923', name: 'Active Shooter', pr: 1, req: { seb: 1, patrol: 4 }, bonus: ['air','spt','det'], tags: ['business','event','store'], reward: 6000, xp: 260, scene: 34, hold: 30, rank: 6, w: 1,
    violent: true, descs: ['Multiple callers: gunman firing inside {loc}.'] },

  { id: '902M', code: '902', name: 'Person Sick or Injured', pr: 3, req: { patrol: 1 }, tags: ['res','store','park','street'], reward: 150, xp: 8, scene: 12, hold: 85, rank: 0, w: 5,
    descs: ['Elderly female fell and can\'t get up, {loc}. 902R is responding.', 'Diabetic male confused in the parking lot at {loc}. 902R en route.'] },
  { id: '929', code: '929', name: 'Person Down', pr: 2, req: { patrol: 1 }, bonus: ['met'], tags: ['street','park','store','res'], reward: 340, xp: 18, scene: 12, hold: 55, rank: 0, w: 4,
    descs: ['Male down on the sidewalk, not moving, at {loc}. 902R requested.', 'Caller reports a person collapsed outside {loc}.'] },
  { id: '201', code: '201', name: 'Capital Murder', pr: 1, req: { patrol: 3, det: 1 }, bonus: ['air','k9'], tags: ['res','business','bank'], reward: 2200, xp: 100, scene: 34, hold: 55, rank: 4, w: 2,
    violent: true, descs: ['Multiple victims found shot at {loc}. Suspect possibly still armed in the area.', 'Deputy-involved homicide scene at {loc} — suspect fled.'] },
  { id: '927S', code: '927', name: 'Suspicious Circumstances', pr: 3, req: { patrol: 1 }, bonus: ['det'], tags: ['res','business','park'], reward: 150, xp: 8, scene: 12, hold: 90, rank: 0, w: 5,
    descs: ['Front door wide open and lights on, nobody answering at {loc}.', 'Abandoned running vehicle with the driver door open at {loc}.'] },

  // ---- Special ----
  { id: '1199', code: '999', name: 'DEPUTY REQUIRES IMMEDIATE ASSISTANCE', pr: 1, req: { patrol: 2 }, bonus: ['air'], tags: [], reward: 500, xp: 40, scene: 10, hold: 40, rank: 99, w: 0,
    violent: false, descs: ['{unit} down — deputy injured, suspect still in the area at {loc}!'] },
];

// Major incidents: big, rare, announced calls
SCC.MAJORS = [
  { id: 'heist', code: '706', name: 'MAJOR: Bank Heist', pr: 1, req: { seb: 1, patrol: 3, air: 1 }, bonus: ['k9','spt','det'], tags: ['major'], reward: 8000, xp: 350, scene: 40, hold: 75, rank: 5,
    violent: true, descs: ['Heavily armed crew inside {loc}. Vault breached, hostages possible.'] },
  { id: 'unrest', code: '125', name: 'MAJOR: City-Wide Unrest', pr: 1, req: { spt: 2, patrol: 4 }, bonus: ['air','seb'], tags: ['event'], reward: 7000, xp: 300, scene: 40, hold: 80, rank: 4,
    violent: true, descs: ['Protest escalated to a riot at {loc}. Fires and looting spreading.'] },
  { id: 'breakout', code: '927', name: 'MAJOR: Mass Breakout', pr: 1, req: { k9: 2, patrol: 3, air: 1 }, bonus: ['seb','det'], tags: ['prison'], reward: 7500, xp: 320, scene: 38, hold: 80, rank: 4,
    violent: true, descs: ['Gang riot at {loc} — six inmates through the fence.'] },
  { id: 'wildfire', code: '902', name: 'MAJOR: Wildfire Evacuation', pr: 1, req: { patrol: 3, sar: 1, air: 1 }, tags: ['trail'], reward: 6500, xp: 280, scene: 40, hold: 80, rank: 4,
    descs: ['Brush fire jumping ridgelines near {loc}. Evacuation orders needed now.'] },
];

// Where the suspect is when deputies arrive: on = on scene, run = fleeing on foot, goa = gone on arrival.
// Missing entries = no suspect (collisions, rescues, reports without one).
SCC.SUSPECTS = {
  '415': { on: .8, run: .1, goa: .1 }, '459R': { goa: 1 }, '488': { on: 1 }, '594': { on: .2, run: .3, goa: .5 },
  '925': { on: .5, run: .3, goa: .2 }, '10851R': { goa: 1 }, '23103': { on: .7, run: .3 }, '211A': { on: .4, run: .3, goa: .3 },
  '459P': { on: .5, run: .4, goa: .1 }, '245': { on: .5, run: .35, goa: .15 }, '417': { on: .4, run: .3, goa: .3 },
  '23152': { on: .85, run: .15 }, '5150': { on: .85, run: .15 }, '11350': { on: .5, run: .4, goa: .1 }, 'k9track': { run: 1 },
  'gang': { on: .6, run: .4 }, 'warrant': { on: .6, run: .4 }, 'zancudo': { on: .5, run: .5 }, '211': { on: .35, run: .45, goa: .2 },
  '246': { on: .2, run: .4, goa: .4 }, '187': { on: .15, run: .25, goa: .6 }, '207': { run: .6, goa: .4 }, 'riot': { on: 1 },
  'prison': { run: 1 }, 'barricade': { on: 1 }, 'hostage': { on: 1 }, 'active': { on: 1 }, 'heist': { on: .6, run: .4 },
  'breakout': { run: 1 }, 'unrest': { on: 1 },
};
SCC.SUS_INFO = {
  on:  { label: 'SUSPECT ON SCENE', short: 'ON SCENE', col: '#3ee08f' },
  run: { label: 'SUSPECT FLED ON FOOT', short: 'RUNNING', col: '#ffb020', want: ['k9','air'], tip: 'K-9 or Aero will catch the runner' },
  goa: { label: 'SUSPECT GOA', short: 'GOA', col: '#c084fc', want: ['det'], tip: 'A Detective can investigate and identify the suspect' },
  unk: { label: 'SUSPECT STATUS UNKNOWN', short: 'UNKNOWN', col: '#94a3b8' },
};

// Reference shown in the Codes window
SCC.CODES = {
  'Incident Codes': [
    ['125', 'Disturbance'], ['125G', 'Disturbance (Gang Activity)'], ['201', 'Capital Murder'], ['203', 'Murder'],
    ['306', 'Grand Theft Auto'], ['706', 'Person With a Gun'], ['902', 'Person Sick or Injured'], ['902R', 'Rescue / Ambulance Responding'],
    ['902T', 'Traffic Collision (Unknown if Injuries)'], ['918', 'Insane Person'], ['923', 'Illegal Gunfire'], ['925', 'Person Acting Suspiciously'],
    ['927', 'Suspicious Circumstances'], ['929', 'Person Down'], ['997', 'Deputy Requires Urgent Assistance'],
    ['998', 'Deputy Involved in a Shootout'], ['999', 'Deputy Requires Immediate Assistance — All Units Respond'],
  ],
  'Radio 10-Codes': [
    ['10-1', 'Transmission Receiving Poorly'], ['10-2', 'Transmission Receiving Well'], ['10-3', 'Stop Transmitting'], ['10-4', 'Acknowledged'],
    ['10-6', 'Busy'], ['10-7', 'Out of Service'], ['10-8', 'In Service'], ['10-9', 'Repeat Transmission'],
    ['10-15', 'Unit Has a Prisoner in Custody'], ['10-19', 'Return to Indicated Location'], ['10-20', 'Location'], ['10-21', 'Unit Must Call Indicated Person'],
    ['10-22', 'Disregard / Cancel'], ['10-28', 'Unit Requesting a Wants/Warrants Check'], ['10-29F', 'Person Is a Felony Subject'], ['10-29M', 'Person Is a Misdemeanor Subject'],
    ['10-29V', 'Property Reported Stolen'], ['10-31', 'Unit Must Switch to Indicated Frequency'], ['10-33', 'Unit Requesting Emergency Clearance'], ['10-34', 'Unit Requesting Routine Clearance'],
    ['10-97', 'Unit Has Arrived at Call'], ['10-98', 'Unit Has Finished With Assignment'],
  ],
  'Priorities': [
    ['P1', 'Emergent — lights & siren. Red. Shortest hold time.'], ['P2', 'Urgent — crime in progress or injury. Amber.'], ['P3', 'Routine — reports and minor calls. Blue.'],
  ],
};

// Weather: changes every few in-game hours. fx: ground speed, air speed, call-rate, collision weight, patrol stops, wildfire
SCC.WEATHER = [
  { id: 'clear', name: 'Clear', icon: '☀', w: 46, fx: {} , desc: 'Clear skies over Los Santos.' },
  { id: 'cloudy', name: 'Overcast', icon: '☁', w: 20, fx: {}, desc: 'Marine layer rolling in.' },
  { id: 'rain', name: 'Rain', icon: '🌧', w: 14, fx: { ground: 0.86, air: 0.85, collisions: 2.6, stops: 0.6 }, desc: 'Wet roads: more 902T collisions, slower response, fewer traffic stops.' },
  { id: 'fog', name: 'Dense Fog', icon: '🌫', w: 8, fx: { ground: 0.9, air: 0.6, collisions: 1.6 }, desc: 'Poor visibility: air units slowed, more collisions.' },
  { id: 'heat', name: 'Heat Wave', icon: '🌡', w: 7, fx: { rate: 1.15, violent: 1.3 }, desc: 'Tempers flare: more calls and more violent crime.' },
  { id: 'wind', name: 'Santa Ana Winds', icon: '🌬', w: 5, fx: { air: 0.8, fire: 3 }, desc: 'Red-flag fire weather in the hills and county.' },
];
