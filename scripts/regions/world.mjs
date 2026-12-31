// The eighteen regions of the Concord, put together from Natural Earth countries and provinces.
export const THEATRE = [-180, -60, 180, 84];
export const SLIVER_KM2 = 900;
const all = (list) => list.split(' ');
export const REGIONS = [
  { id: 'pacifica', name: 'Pacifica', members: [{ a: 'USA', r: 'West' }, { a: 'CAN', r: 'Western Canada' }, { a: 'CAN', n: 'Yukon' }, { a: 'CAN', n: 'Northwest Territories' }] },
  { id: 'atlantica', name: 'Atlantic Seaboard', members: [{ a: 'USA', r: 'Midwest' }, { a: 'USA', r: 'Northeast' }, { a: 'USA', r: 'South' }, { a: 'CAN', r: 'Eastern Canada' }, { a: 'CAN', n: 'Nunavut' }] },
  { id: 'gulf', name: 'The Gulf', members: all('MEX GTM BLZ HND SLV NIC CRI PAN CUB JAM HTI DOM BHS PRI') },
  { id: 'andes', name: 'The Andes', members: all('COL VEN ECU PER BOL CHL') },
  { id: 'amazon', name: 'Amazon & Plate', members: [...all('BRA GUY SUR PRY URY ARG'), { a: 'FRA', r: 'Guyane française' }] },
  { id: 'west', name: 'Western Europe', members: [...all('GBR IRL BEL LUX DEU CHE AUT ITA DNK LIE'), { a: 'NLD', not: ['Bonaire', 'Saba', 'St. Eustatius'] }, { a: 'ESP', not: ['Las Palmas', 'Santa Cruz de Tenerife'] }, { a: 'PRT', not: ['Azores', 'Madeira'] },
    ...['Auvergne-Rhône-Alpes', 'Bourgogne-Franche-Comté', 'Bretagne', 'Centre-Val de Loire', 'Corse', 'Grand Est', 'Hauts-de-France', 'Normandie', 'Nouvelle-Aquitaine', 'Occitanie', 'Pays de la Loire', "Provence-Alpes-Côte-d'Azur", 'Île-de-France'].map((r) => ({ a: 'FRA', r }))] },
  { id: 'north', name: 'The North', members: [...all('SWE FIN ISL EST LVA LTU'), { a: 'NOR', not: ['Svalbard', 'Bouvet Island'] }] },
  { id: 'marches', name: 'Eastern Marches', members: all('POL CZE SVK HUN ROU BGR MDA UKR BLR SVN HRV BIH SRB MNE KOS ALB MKD GRC') },
  { id: 'volga', name: 'Volga', members: ['Central', 'Northwestern', 'Volga', 'Urals'].map((r) => ({ a: 'RUS', r })) },
  { id: 'siberia', name: 'Siberia', members: ['Siberian', 'Far Eastern'].map((r) => ({ a: 'RUS', r })) },
  { id: 'steppe', name: 'The Steppe', members: all('KAZ UZB TKM TJK KGZ MNG AFG') },
  { id: 'levant', name: 'The Levant', members: all('TUR SYR LBN ISR PSX JOR IRQ IRN SAU YEM OMN ARE QAT KWT GEO ARM AZE') },
  { id: 'sahara', name: 'The Sahara', members: all('MAR SAH DZA TUN LBY EGY SDN TCD NER MLI MRT') },
  { id: 'guinea', name: 'Guinea Coast', members: all('SEN GMB GNB GIN SLE LBR CIV BFA GHA TGO BEN NGA CMR GNQ GAB COG CAF') },
  { id: 'cape', name: 'Congo & Cape', members: all('COD AGO ZMB ZWE MOZ MWI TZA KEN UGA RWA BDI SDS ETH ERI DJI SOM NAM BWA ZAF LSO SWZ MDG') },
  { id: 'deccan', name: 'Indus & Deccan', members: all('IND PAK NPL BTN BGD LKA') },
  { id: 'yellow', name: 'Yellow Sea', members: all('CHN TWN PRK KOR JPN') },
  { id: 'austral', name: 'The Archipelago', members: all('MMR THA LAO VNM KHM MYS IDN PHL PNG BRN TLS AUS NZL SLB') },
];
