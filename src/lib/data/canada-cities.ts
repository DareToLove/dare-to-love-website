/**
 * Suggestions for the "city" question on the registration form.
 *
 * A static list rather than a geocoding API: no key to rotate, no per-request
 * bill, no latency on every keystroke, and nothing a registrant types leaves the
 * server. It is deliberately lopsided - Ontario in depth down to small towns,
 * the rest of the country only at city scale - because the club plays in Peel
 * and all but a handful of players live within an hour of it.
 *
 * The list only ever *suggests*. `CityField` accepts whatever is typed, so a
 * hamlet that is missing here costs nobody a booking, and adding one later is
 * a one-line change with no migration.
 *
 * Names with duplicates across provinces (Milton, Stratford, Cornwall, London,
 * Chatham) are why every suggestion is shown with its province.
 */
export const CANADA_CITIES: readonly (readonly [string, string])[] = [
  // Ontario: Peel, Toronto, and the rest of the GTA
  ["Mississauga", "ON"], ["Brampton", "ON"], ["Caledon", "ON"], ["Bolton", "ON"],
  ["Toronto", "ON"], ["Etobicoke", "ON"], ["North York", "ON"], ["Scarborough", "ON"],
  ["East York", "ON"], ["York", "ON"],
  ["Oakville", "ON"], ["Burlington", "ON"], ["Milton", "ON"], ["Halton Hills", "ON"],
  ["Georgetown", "ON"], ["Acton", "ON"],
  ["Vaughan", "ON"], ["Woodbridge", "ON"], ["Maple", "ON"], ["Thornhill", "ON"],
  ["Markham", "ON"], ["Unionville", "ON"], ["Richmond Hill", "ON"], ["Newmarket", "ON"],
  ["Aurora", "ON"], ["King City", "ON"], ["Nobleton", "ON"], ["Whitchurch-Stouffville", "ON"],
  ["East Gwillimbury", "ON"], ["Georgina", "ON"], ["Keswick", "ON"], ["Sutton", "ON"],
  ["Bradford", "ON"],
  ["Pickering", "ON"], ["Ajax", "ON"], ["Whitby", "ON"], ["Oshawa", "ON"],
  ["Clarington", "ON"], ["Bowmanville", "ON"], ["Courtice", "ON"], ["Newcastle", "ON"],
  ["Uxbridge", "ON"], ["Port Perry", "ON"], ["Beaverton", "ON"], ["Cannington", "ON"],

  // Ontario: Hamilton and Niagara
  ["Hamilton", "ON"], ["Dundas", "ON"], ["Ancaster", "ON"], ["Stoney Creek", "ON"],
  ["Waterdown", "ON"], ["Binbrook", "ON"],
  ["St. Catharines", "ON"], ["Niagara Falls", "ON"], ["Niagara-on-the-Lake", "ON"],
  ["Welland", "ON"], ["Thorold", "ON"], ["Port Colborne", "ON"], ["Fort Erie", "ON"],
  ["Grimsby", "ON"], ["Beamsville", "ON"], ["Fonthill", "ON"], ["Smithville", "ON"],
  ["Wainfleet", "ON"],

  // Ontario: Waterloo, Wellington, Brant
  ["Kitchener", "ON"], ["Waterloo", "ON"], ["Cambridge", "ON"], ["Guelph", "ON"],
  ["Elmira", "ON"], ["New Hamburg", "ON"], ["Wellesley", "ON"], ["Ayr", "ON"],
  ["Fergus", "ON"], ["Elora", "ON"], ["Erin", "ON"], ["Rockwood", "ON"],
  ["Mount Forest", "ON"], ["Arthur", "ON"], ["Palmerston", "ON"], ["Harriston", "ON"],
  ["Brantford", "ON"], ["Paris", "ON"], ["St. George", "ON"],

  // Ontario: southwest
  ["London", "ON"], ["Strathroy", "ON"], ["Dorchester", "ON"], ["Komoka", "ON"],
  ["St. Thomas", "ON"], ["Aylmer", "ON"], ["Tillsonburg", "ON"], ["Port Stanley", "ON"],
  ["Woodstock", "ON"], ["Ingersoll", "ON"], ["Norwich", "ON"],
  ["Stratford", "ON"], ["St. Marys", "ON"], ["Mitchell", "ON"], ["Listowel", "ON"],
  ["Goderich", "ON"], ["Clinton", "ON"], ["Exeter", "ON"], ["Seaforth", "ON"],
  ["Windsor", "ON"], ["LaSalle", "ON"], ["Tecumseh", "ON"], ["Amherstburg", "ON"],
  ["Essex", "ON"], ["Kingsville", "ON"], ["Leamington", "ON"], ["Belle River", "ON"],
  ["Chatham", "ON"], ["Wallaceburg", "ON"], ["Tilbury", "ON"], ["Blenheim", "ON"],
  ["Sarnia", "ON"], ["Petrolia", "ON"], ["Forest", "ON"], ["Grand Bend", "ON"],
  ["Simcoe", "ON"], ["Port Dover", "ON"], ["Delhi", "ON"], ["Waterford", "ON"],
  ["Caledonia", "ON"], ["Hagersville", "ON"], ["Dunnville", "ON"],

  // Ontario: Simcoe, Dufferin, Grey, Bruce
  ["Barrie", "ON"], ["Innisfil", "ON"], ["Alcona", "ON"], ["Angus", "ON"],
  ["Alliston", "ON"], ["Orillia", "ON"], ["Midland", "ON"], ["Penetanguishene", "ON"],
  ["Collingwood", "ON"], ["Wasaga Beach", "ON"], ["Stayner", "ON"], ["Elmvale", "ON"],
  ["Orangeville", "ON"], ["Shelburne", "ON"], ["Grand Valley", "ON"], ["Alton", "ON"],
  ["Owen Sound", "ON"], ["Meaford", "ON"], ["Thornbury", "ON"], ["Hanover", "ON"],
  ["Durham", "ON"], ["Chesley", "ON"], ["Walkerton", "ON"], ["Kincardine", "ON"],
  ["Port Elgin", "ON"], ["Southampton", "ON"], ["Wiarton", "ON"], ["Tobermory", "ON"],

  // Ontario: Kawarthas, Muskoka, Quinte
  ["Peterborough", "ON"], ["Lakefield", "ON"], ["Lindsay", "ON"], ["Bobcaygeon", "ON"],
  ["Fenelon Falls", "ON"], ["Cobourg", "ON"], ["Port Hope", "ON"], ["Brighton", "ON"],
  ["Campbellford", "ON"], ["Trenton", "ON"], ["Belleville", "ON"], ["Picton", "ON"],
  ["Napanee", "ON"], ["Bancroft", "ON"], ["Haliburton", "ON"], ["Minden", "ON"],
  ["Gravenhurst", "ON"], ["Bracebridge", "ON"], ["Huntsville", "ON"], ["Parry Sound", "ON"],

  // Ontario: east and Ottawa valley
  ["Ottawa", "ON"], ["Kanata", "ON"], ["Nepean", "ON"], ["Orleans", "ON"],
  ["Gloucester", "ON"], ["Stittsville", "ON"], ["Barrhaven", "ON"], ["Manotick", "ON"],
  ["Kingston", "ON"], ["Gananoque", "ON"], ["Brockville", "ON"], ["Prescott", "ON"],
  ["Smiths Falls", "ON"], ["Perth", "ON"], ["Carleton Place", "ON"], ["Almonte", "ON"],
  ["Arnprior", "ON"], ["Renfrew", "ON"], ["Pembroke", "ON"], ["Petawawa", "ON"],
  ["Deep River", "ON"], ["Kemptville", "ON"], ["Cornwall", "ON"], ["Hawkesbury", "ON"],
  ["Rockland", "ON"], ["Casselman", "ON"], ["Embrun", "ON"], ["Alexandria", "ON"],
  ["Morrisburg", "ON"], ["Winchester", "ON"], ["Iroquois", "ON"],

  // Ontario: north
  ["Sudbury", "ON"], ["North Bay", "ON"], ["Sault Ste. Marie", "ON"], ["Timmins", "ON"],
  ["Thunder Bay", "ON"], ["Kenora", "ON"], ["Dryden", "ON"], ["Fort Frances", "ON"],
  ["Elliot Lake", "ON"], ["Espanola", "ON"], ["Blind River", "ON"], ["Sturgeon Falls", "ON"],
  ["Mattawa", "ON"], ["Kapuskasing", "ON"], ["Hearst", "ON"], ["Cochrane", "ON"],
  ["Iroquois Falls", "ON"], ["Kirkland Lake", "ON"], ["Temiskaming Shores", "ON"],
  ["Sioux Lookout", "ON"], ["Red Lake", "ON"], ["Atikokan", "ON"], ["Marathon", "ON"],
  ["Nipigon", "ON"], ["Terrace Bay", "ON"], ["Schreiber", "ON"], ["Wawa", "ON"],
  ["Chapleau", "ON"], ["Manitouwadge", "ON"], ["Moosonee", "ON"], ["Manitoulin Island", "ON"],

  // Quebec
  ["Montréal", "QC"], ["Québec", "QC"], ["Laval", "QC"], ["Gatineau", "QC"],
  ["Longueuil", "QC"], ["Sherbrooke", "QC"], ["Trois-Rivières", "QC"], ["Saguenay", "QC"],
  ["Lévis", "QC"], ["Terrebonne", "QC"], ["Brossard", "QC"], ["Repentigny", "QC"],
  ["Drummondville", "QC"], ["Granby", "QC"], ["Saint-Jérôme", "QC"], ["Saint-Hyacinthe", "QC"],
  ["Rimouski", "QC"], ["Val-d'Or", "QC"], ["Rouyn-Noranda", "QC"],

  // British Columbia
  ["Vancouver", "BC"], ["Surrey", "BC"], ["Burnaby", "BC"], ["Richmond", "BC"],
  ["Victoria", "BC"], ["Kelowna", "BC"], ["Abbotsford", "BC"], ["Coquitlam", "BC"],
  ["Langley", "BC"], ["Saanich", "BC"], ["Delta", "BC"], ["Nanaimo", "BC"],
  ["Kamloops", "BC"], ["Chilliwack", "BC"], ["Prince George", "BC"], ["Vernon", "BC"],
  ["Penticton", "BC"], ["North Vancouver", "BC"], ["New Westminster", "BC"],
  ["Maple Ridge", "BC"], ["Port Coquitlam", "BC"], ["Whistler", "BC"],

  // Alberta
  ["Calgary", "AB"], ["Edmonton", "AB"], ["Red Deer", "AB"], ["Lethbridge", "AB"],
  ["St. Albert", "AB"], ["Medicine Hat", "AB"], ["Grande Prairie", "AB"], ["Airdrie", "AB"],
  ["Spruce Grove", "AB"], ["Fort McMurray", "AB"], ["Okotoks", "AB"], ["Sherwood Park", "AB"],
  ["Leduc", "AB"], ["Banff", "AB"], ["Canmore", "AB"],

  // Prairies
  ["Saskatoon", "SK"], ["Regina", "SK"], ["Prince Albert", "SK"], ["Moose Jaw", "SK"],
  ["Swift Current", "SK"], ["Yorkton", "SK"],
  ["Winnipeg", "MB"], ["Brandon", "MB"], ["Steinbach", "MB"], ["Winkler", "MB"],
  ["Thompson", "MB"], ["Portage la Prairie", "MB"],

  // Atlantic
  ["Halifax", "NS"], ["Dartmouth", "NS"], ["Sydney", "NS"], ["Truro", "NS"],
  ["New Glasgow", "NS"], ["Kentville", "NS"], ["Bridgewater", "NS"], ["Amherst", "NS"],
  ["Milton", "NS"],
  ["Moncton", "NB"], ["Saint John", "NB"], ["Fredericton", "NB"], ["Dieppe", "NB"],
  ["Miramichi", "NB"], ["Bathurst", "NB"], ["Edmundston", "NB"],
  ["Charlottetown", "PE"], ["Summerside", "PE"], ["Stratford", "PE"], ["Cornwall", "PE"],
  ["St. John's", "NL"], ["Mount Pearl", "NL"], ["Corner Brook", "NL"],
  ["Conception Bay South", "NL"], ["Paradise", "NL"], ["Grand Falls-Windsor", "NL"],
  ["Gander", "NL"], ["Labrador City", "NL"],

  // Territories
  ["Whitehorse", "YT"], ["Yellowknife", "NT"], ["Hay River", "NT"], ["Iqaluit", "NU"],
];
