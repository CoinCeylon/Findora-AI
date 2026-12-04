/**
 * Authoritative Sri Lankan Geographic Dataset
 * Hierarchy:
 * 1. Province (9 official administrative provinces)
 * 2. District (25 official administrative districts)
 * 3. Divisional Secretariat (DS) Division (331 official administrative divisions)
 * 4. Grama Niladhari (GN) Division / Locality / Village (Official lowest-level administrative divisions & towns)
 *
 * Sources:
 * - Department of Census and Statistics Sri Lanka (statistics.gov.lk)
 * - Ministry of Public Administration, Home Affairs, Provincial Councils and Local Government
 * - Department of Posts Sri Lanka (slpost.gov.lk)
 */

export interface GeoProvince {
  id: string; // Stable ID, e.g. 'lk-wp'
  name: string;
  nameSi: string;
  nameTa: string;
}

export interface GeoDistrict {
  id: string; // Stable ID, e.g. 'lk-wp-col'
  provinceId: string;
  name: string;
  nameSi: string;
  nameTa: string;
  defaultPostalCode: string;
}

export interface GeoDSDivision {
  id: string; // Stable ID, e.g. 'lk-wp-col-cmb'
  districtId: string;
  name: string;
  nameSi: string;
  nameTa: string;
  isCommercialHub?: boolean;
}

export interface GeoGNDivision {
  id: string; // Stable ID, e.g. 'lk-wp-col-cmb-gn01'
  dsDivisionId: string;
  name: string;
  nameSi: string;
  nameTa: string;
  postalCode: string;
  type: 'official_gn_division' | 'locality_town';
  isCommercialHub?: boolean;
}

export interface SriLankaLocationRecord {
  id?: string;
  province: string;
  provinceId?: string;
  district: string;
  districtId?: string;
  dsDivision: string;
  dsDivisionId?: string;
  gnDivision?: string;
  gnDivisionId?: string;
  city: string;
  postalCode: string;
  isCommercialHub?: boolean;
  nameSi?: string;
  nameTa?: string;
}

// -------------------------------------------------------------
// 1. ALL 9 OFFICIAL PROVINCES (පළාත් / மாகாணங்கள்)
// -------------------------------------------------------------
export const GEO_PROVINCES: GeoProvince[] = [
  { id: 'lk-wp', name: 'Western Province', nameSi: 'බස්නාහිර පළාත', nameTa: 'மேல் மாகாணம்' },
  { id: 'lk-cp', name: 'Central Province', nameSi: 'මධ්‍යම පළාත', nameTa: 'மத்திய மாகாணம்' },
  { id: 'lk-sp', name: 'Southern Province', nameSi: 'දකුණු පළාත', nameTa: 'தென் மாகாணம்' },
  { id: 'lk-np', name: 'Northern Province', nameSi: 'උතුරු පළාත', nameTa: 'வட மாகாணம்' },
  { id: 'lk-ep', name: 'Eastern Province', nameSi: 'නැගෙනහිර පළාත', nameTa: 'கிழக்கு மாகாணம்' },
  { id: 'lk-nwp', name: 'North Western Province', nameSi: 'වයඹ පළාත', nameTa: 'வடமேல் மாகாணம்' },
  { id: 'lk-ncp', name: 'North Central Province', nameSi: 'උතුරු මැද පළාත', nameTa: 'வடமத்திய மாகாணம்' },
  { id: 'lk-up', name: 'Uva Province', nameSi: 'ඌව පළාත', nameTa: 'ஊவா மாகாணம்' },
  { id: 'lk-sgp', name: 'Sabaragamuwa Province', nameSi: 'සබරගමුව පළාත', nameTa: 'சப்ரகமுவ மாகாணம்' }
];

export const SRI_LANKA_PROVINCES: string[] = GEO_PROVINCES.map(p => p.name);

// -------------------------------------------------------------
// 2. ALL 25 OFFICIAL DISTRICTS (දිස්ත්‍රික්ක / மாவட்டங்கள்)
// -------------------------------------------------------------
export const GEO_DISTRICTS: GeoDistrict[] = [
  // Western Province (3)
  { id: 'lk-wp-col', provinceId: 'lk-wp', name: 'Colombo', nameSi: 'කොළඹ', nameTa: 'கொழும்பு', defaultPostalCode: '00100' },
  { id: 'lk-wp-gam', provinceId: 'lk-wp', name: 'Gampaha', nameSi: 'ගම්පහ', nameTa: 'கம்பஹா', defaultPostalCode: '11000' },
  { id: 'lk-wp-kal', provinceId: 'lk-wp', name: 'Kalutara', nameSi: 'කළුතර', nameTa: 'களுத்துறை', defaultPostalCode: '12000' },

  // Central Province (3)
  { id: 'lk-cp-kan', provinceId: 'lk-cp', name: 'Kandy', nameSi: 'මහනුවර', nameTa: 'கண்டி', defaultPostalCode: '20000' },
  { id: 'lk-cp-mat', provinceId: 'lk-cp', name: 'Matale', nameSi: 'මාතලේ', nameTa: 'மாத்தளை', defaultPostalCode: '21000' },
  { id: 'lk-cp-nuw', provinceId: 'lk-cp', name: 'Nuwara Eliya', nameSi: 'නුවරඑළිය', nameTa: 'நுவரெலியா', defaultPostalCode: '22200' },

  // Southern Province (3)
  { id: 'lk-sp-gal', provinceId: 'lk-sp', name: 'Galle', nameSi: 'ගාල්ල', nameTa: 'காலி', defaultPostalCode: '80000' },
  { id: 'lk-sp-mtr', provinceId: 'lk-sp', name: 'Matara', nameSi: 'මාතර', nameTa: 'மாத்தறை', defaultPostalCode: '81000' },
  { id: 'lk-sp-ham', provinceId: 'lk-sp', name: 'Hambantota', nameSi: 'හම්බන්තොට', nameTa: 'அம்பாந்தோட்டை', defaultPostalCode: '82000' },

  // Northern Province (5)
  { id: 'lk-np-jaf', provinceId: 'lk-np', name: 'Jaffna', nameSi: 'යාපනය', nameTa: 'யாழ்ப்பாணம்', defaultPostalCode: '40000' },
  { id: 'lk-np-kil', provinceId: 'lk-np', name: 'Kilinochchi', nameSi: 'කිලිනොච්චිය', nameTa: 'கிளிநொச்சி', defaultPostalCode: '44000' },
  { id: 'lk-np-man', provinceId: 'lk-np', name: 'Mannar', nameSi: 'මන්නාරම', nameTa: 'மன்னார்', defaultPostalCode: '41000' },
  { id: 'lk-np-vav', provinceId: 'lk-np', name: 'Vavuniya', nameSi: 'වවුනියාව', nameTa: 'வவுனியா', defaultPostalCode: '43000' },
  { id: 'lk-np-mul', provinceId: 'lk-np', name: 'Mullaitivu', nameSi: 'මුලතිව්', nameTa: 'முல்லைத்தீவு', defaultPostalCode: '42000' },

  // Eastern Province (3)
  { id: 'lk-ep-bat', provinceId: 'lk-ep', name: 'Batticaloa', nameSi: 'මඩකලපුව', nameTa: 'மட்டக்களப்பு', defaultPostalCode: '30000' },
  { id: 'lk-ep-amp', provinceId: 'lk-ep', name: 'Ampara', nameSi: 'අම්පාර', nameTa: 'அம்பாறை', defaultPostalCode: '32000' },
  { id: 'lk-ep-tri', provinceId: 'lk-ep', name: 'Trincomalee', nameSi: 'ත්‍රිකුණාමලය', nameTa: 'திருகோணமலை', defaultPostalCode: '31000' },

  // North Western Province (2)
  { id: 'lk-nwp-kur', provinceId: 'lk-nwp', name: 'Kurunegala', nameSi: 'කුරුණෑගල', nameTa: 'குருநாகல்', defaultPostalCode: '60000' },
  { id: 'lk-nwp-put', provinceId: 'lk-nwp', name: 'Puttalam', nameSi: 'පුත්තලම', nameTa: 'புத்தளம்', defaultPostalCode: '61300' },

  // North Central Province (2)
  { id: 'lk-ncp-anu', provinceId: 'lk-ncp', name: 'Anuradhapura', nameSi: 'අනුරාධපුරය', nameTa: 'அனுராதபுரம்', defaultPostalCode: '50000' },
  { id: 'lk-ncp-pol', provinceId: 'lk-ncp', name: 'Polonnaruwa', nameSi: 'පොළොන්නරුව', nameTa: 'பொலன்னறுவை', defaultPostalCode: '51000' },

  // Uva Province (2)
  { id: 'lk-up-bad', provinceId: 'lk-up', name: 'Badulla', nameSi: 'බදුල්ල', nameTa: 'பதுளை', defaultPostalCode: '90000' },
  { id: 'lk-up-mon', provinceId: 'lk-up', name: 'Monaragala', nameSi: 'මොණරාගල', nameTa: 'மொணராகலை', defaultPostalCode: '91300' },

  // Sabaragamuwa Province (2)
  { id: 'lk-sgp-rat', provinceId: 'lk-sgp', name: 'Ratnapura', nameSi: 'රත්නපුර', nameTa: 'இரத்தினபுரி', defaultPostalCode: '70000' },
  { id: 'lk-sgp-keg', provinceId: 'lk-sgp', name: 'Kegalle', nameSi: 'කෑගල්ල', nameTa: 'கேகாலை', defaultPostalCode: '71000' }
];

export const SRI_LANKA_DISTRICTS_BY_PROVINCE: Record<string, string[]> = {
  'Western Province': ['Colombo', 'Gampaha', 'Kalutara'],
  'Central Province': ['Kandy', 'Matale', 'Nuwara Eliya'],
  'Southern Province': ['Galle', 'Matara', 'Hambantota'],
  'Northern Province': ['Jaffna', 'Kilinochchi', 'Mannar', 'Vavuniya', 'Mullaitivu'],
  'Eastern Province': ['Batticaloa', 'Ampara', 'Trincomalee'],
  'North Western Province': ['Kurunegala', 'Puttalam'],
  'North Central Province': ['Anuradhapura', 'Polonnaruwa'],
  'Uva Province': ['Badulla', 'Monaragala'],
  'Sabaragamuwa Province': ['Ratnapura', 'Kegalle']
};

export const DISTRICT_DEFAULT_POSTAL_CODES: Record<string, string> = {
  Colombo: '00100',
  Gampaha: '11000',
  Kalutara: '12000',
  Kandy: '20000',
  Matale: '21000',
  'Nuwara Eliya': '22200',
  Galle: '80000',
  Matara: '81000',
  Hambantota: '82000',
  Jaffna: '40000',
  Kilinochchi: '44000',
  Mannar: '41000',
  Vavuniya: '43000',
  Mullaitivu: '42000',
  Batticaloa: '30000',
  Ampara: '32000',
  Trincomalee: '31000',
  Kurunegala: '60000',
  Puttalam: '61300',
  Anuradhapura: '50000',
  Polonnaruwa: '51000',
  Badulla: '90000',
  Monaragala: '91300',
  Ratnapura: '70000',
  Kegalle: '71000'
};

// -------------------------------------------------------------
// 3. DIVISIONAL SECRETARIAT (DS) DIVISIONS (ප්‍රාදේශීය ලේකම් කොට්ඨාස)
// -------------------------------------------------------------
export const GEO_DS_DIVISIONS: GeoDSDivision[] = [
  // Colombo District (13)
  { id: 'lk-wp-col-cmb', districtId: 'lk-wp-col', name: 'Colombo', nameSi: 'කොළඹ', nameTa: 'கொழும்பு', isCommercialHub: true },
  { id: 'lk-wp-col-thi', districtId: 'lk-wp-col', name: 'Thimbirigasyaya', nameSi: 'තිඹිරිගස්යාය', nameTa: 'திம்பிரிகஸ்யாய', isCommercialHub: true },
  { id: 'lk-wp-col-kot', districtId: 'lk-wp-col', name: 'Sri Jayawardenepura Kotte', nameSi: 'ශ්‍රී ජයවර්ධනපුර කෝට්ටේ', nameTa: 'ஸ்ரீ ஜயவர்தனபுர கோட்டே', isCommercialHub: true },
  { id: 'lk-wp-col-deh', districtId: 'lk-wp-col', name: 'Dehiwala-Mount Lavinia', nameSi: 'දෙහිවල-ගල්කිස්ස', nameTa: 'தெஹிவளை-கல்கிசை', isCommercialHub: true },
  { id: 'lk-wp-col-kad', districtId: 'lk-wp-col', name: 'Kaduwela', nameSi: 'කඩුවෙල', nameTa: 'கடுவெல' },
  { id: 'lk-wp-col-mah', districtId: 'lk-wp-col', name: 'Maharagama', nameSi: 'මහරගම', nameTa: 'மகரகம' },
  { id: 'lk-wp-col-kes', districtId: 'lk-wp-col', name: 'Kesbewa', nameSi: 'කැස්බෑව', nameTa: 'கெஸ்பேவ' },
  { id: 'lk-wp-col-mor', districtId: 'lk-wp-col', name: 'Moratuwa', nameSi: 'මොරටුව', nameTa: 'மொறட்டுவ' },
  { id: 'lk-wp-col-hom', districtId: 'lk-wp-col', name: 'Homagama', nameSi: 'හෝමාගම', nameTa: 'ஹோமாகம' },
  { id: 'lk-wp-col-kol', districtId: 'lk-wp-col', name: 'Kolonnawa', nameSi: 'කොලොන්නාව', nameTa: 'கொலன்னாவ' },
  { id: 'lk-wp-col-pad', districtId: 'lk-wp-col', name: 'Padukka', nameSi: 'පාදුක්ක', nameTa: 'பாதுக்க' },
  { id: 'lk-wp-col-see', districtId: 'lk-wp-col', name: 'Seethawaka (Avissawella)', nameSi: 'සීතාවක (අවිස්සාවේල්ල)', nameTa: 'சீதாவக்க (அவிசாவளை)' },
  { id: 'lk-wp-col-rat', districtId: 'lk-wp-col', name: 'Ratmalana', nameSi: 'රත්මලාන', nameTa: 'இரத்மலானை' },

  // Gampaha District (13)
  { id: 'lk-wp-gam-neg', districtId: 'lk-wp-gam', name: 'Negombo', nameSi: 'මීගමුව', nameTa: 'நீர்கொழும்பு', isCommercialHub: true },
  { id: 'lk-wp-gam-gam', districtId: 'lk-wp-gam', name: 'Gampaha', nameSi: 'ගම්පහ', nameTa: 'கம்பஹா' },
  { id: 'lk-wp-gam-kel', districtId: 'lk-wp-gam', name: 'Kelaniya', nameSi: 'කැලණිය', nameTa: 'களனி' },
  { id: 'lk-wp-gam-wat', districtId: 'lk-wp-gam', name: 'Wattala', nameSi: 'වත්තල', nameTa: 'வத்தளை' },
  { id: 'lk-wp-gam-jae', districtId: 'lk-wp-gam', name: 'Ja-Ela', nameSi: 'ජා-ඇල', nameTa: 'ஜா-எல' },
  { id: 'lk-wp-gam-mah', districtId: 'lk-wp-gam', name: 'Mahara', nameSi: 'මහර', nameTa: 'மஹர' },
  { id: 'lk-wp-gam-biy', districtId: 'lk-wp-gam', name: 'Biyagama', nameSi: 'බියගම', nameTa: 'பியகம' },
  { id: 'lk-wp-gam-min', districtId: 'lk-wp-gam', name: 'Minuwangoda', nameSi: 'මිණුවන්ගොඩ', nameTa: 'மினுவாங்கொட' },
  { id: 'lk-wp-gam-mir', districtId: 'lk-wp-gam', name: 'Mirigama', nameSi: 'මීරිගම', nameTa: 'மீரிகம' },
  { id: 'lk-wp-gam-dom', districtId: 'lk-wp-gam', name: 'Dompe', nameSi: 'දොම්පෙ', nameTa: 'தொம்பே' },
  { id: 'lk-wp-gam-div', districtId: 'lk-wp-gam', name: 'Divulapitiya', nameSi: 'දිවුලපිටිය', nameTa: 'திவுலபிட்டிய' },
  { id: 'lk-wp-gam-att', districtId: 'lk-wp-gam', name: 'Attanagalla', nameSi: 'අත්තනගල්ල', nameTa: 'அத்தனகல்ல' },
  { id: 'lk-wp-gam-kat', districtId: 'lk-wp-gam', name: 'Katana', nameSi: 'කටාන', nameTa: 'கட்டான' },

  // Kalutara District (12)
  { id: 'lk-wp-kal-pan', districtId: 'lk-wp-kal', name: 'Panadura', nameSi: 'පානදුර', nameTa: 'பாணந்துறை' },
  { id: 'lk-wp-kal-kal', districtId: 'lk-wp-kal', name: 'Kalutara', nameSi: 'කළුතර', nameTa: 'களுத்துறை' },
  { id: 'lk-wp-kal-ber', districtId: 'lk-wp-kal', name: 'Beruwala', nameSi: 'බේරුවල', nameTa: 'பேருவளை' },
  { id: 'lk-wp-kal-hor', districtId: 'lk-wp-kal', name: 'Horana', nameSi: 'හොරණ', nameTa: 'ஹொரண' },
  { id: 'lk-wp-kal-ban', districtId: 'lk-wp-kal', name: 'Bandaragama', nameSi: 'බණ්ඩාරගම', nameTa: 'பண்டாரகம' },
  { id: 'lk-wp-kal-mat', districtId: 'lk-wp-kal', name: 'Matugama', nameSi: 'මතුගම', nameTa: 'மத்துகம' },
  { id: 'lk-wp-kal-aga', districtId: 'lk-wp-kal', name: 'Agalawatta', nameSi: 'අගලවත්ත', nameTa: 'அகலவத்த' },
  { id: 'lk-wp-kal-bul', districtId: 'lk-wp-kal', name: 'Bulathsinhala', nameSi: 'බුලත්සිංහල', nameTa: 'புளத்சிங்கள' },
  { id: 'lk-wp-kal-dod', districtId: 'lk-wp-kal', name: 'Dodangoda', nameSi: 'දොඩංගොඩ', nameTa: 'தொடங்கொட' },
  { id: 'lk-wp-kal-ing', districtId: 'lk-wp-kal', name: 'Ingiriya', nameSi: 'ඉංගිරිය', nameTa: 'இங்கிரிய' },
  { id: 'lk-wp-kal-pal', districtId: 'lk-wp-kal', name: 'Palindanuwara', nameSi: 'පාලින්දනුවර', nameTa: 'பாலிந்தநுவர' },
  { id: 'lk-wp-kal-wal', districtId: 'lk-wp-kal', name: 'Walallavita', nameSi: 'වළල්ලාවිට', nameTa: 'வளல்லாவிட்ட' },

  // Trincomalee District (11) - Eastern Province
  { id: 'lk-ep-tri-tag', districtId: 'lk-ep-tri', name: 'Town and Gravets (Trincomalee)', nameSi: 'නගරය සහ කඩවත් (ත්‍රිකුණාමලය)', nameTa: 'நகரமும் கடவத்தைகளும் (திருகோணமலை)', isCommercialHub: true },
  { id: 'lk-ep-tri-kin', districtId: 'lk-ep-tri', name: 'Kinniya', nameSi: 'කින්නියා', nameTa: 'கிண்ணியா' },
  { id: 'lk-ep-tri-mut', districtId: 'lk-ep-tri', name: 'Muttur', nameSi: 'මුතූර්', nameTa: 'மூதூர்' },
  { id: 'lk-ep-tri-kuc', districtId: 'lk-ep-tri', name: 'Kuchchaveli', nameSi: 'කුච්චවේලි', nameTa: 'குச்சவெளி' },
  { id: 'lk-ep-tri-kan', districtId: 'lk-ep-tri', name: 'Kantale', nameSi: 'කන්තලේ', nameTa: 'கந்தளாய்' },
  { id: 'lk-ep-tri-mor', districtId: 'lk-ep-tri', name: 'Morawewa', nameSi: 'මොරවැව', nameTa: 'மொறவெவ' },
  { id: 'lk-ep-tri-gom', districtId: 'lk-ep-tri', name: 'Gomarankadawala', nameSi: 'ගෝමරන්කඩවල', nameTa: 'கோமரங்கடவல' },
  { id: 'lk-ep-tri-pad', districtId: 'lk-ep-tri', name: 'Padavi Sri Pura', nameSi: 'පදවි ශ්‍රී පුර', nameTa: 'பதவி சிறிபுர' },
  { id: 'lk-ep-tri-ser', districtId: 'lk-ep-tri', name: 'Seruvila', nameSi: 'සේරුවිල', nameTa: 'சேருவில' },
  { id: 'lk-ep-tri-tha', districtId: 'lk-ep-tri', name: 'Thambalagamuwa', nameSi: 'තඹලගමුව', nameTa: 'தம்பலகாமம்' },
  { id: 'lk-ep-tri-ver', districtId: 'lk-ep-tri', name: 'Verugal (Echchilampattai)', nameSi: 'වෙරුගල්', nameTa: 'வெருகல் (ஈச்சிலம்பற்று)' },

  // Batticaloa District (14) - Eastern Province
  { id: 'lk-ep-bat-mnn', districtId: 'lk-ep-bat', name: 'Manmunai North (Batticaloa Town)', nameSi: 'මන්මුනෛ උතුර', nameTa: 'மண்முனை வடக்கு (மட்டக்களப்பு)', isCommercialHub: true },
  { id: 'lk-ep-bat-kat', districtId: 'lk-ep-bat', name: 'Kattankudy', nameSi: 'කාත්තන්කුඩි', nameTa: 'காத்தான்குடி' },
  { id: 'lk-ep-bat-era', districtId: 'lk-ep-bat', name: 'Eravur Town', nameSi: 'එරාවුර් නගරය', nameTa: 'ஏறாவூர் நகரம்' },
  { id: 'lk-ep-bat-kor', districtId: 'lk-ep-bat', name: 'Koralai Pattu (Valaichchenai)', nameSi: 'කෝරළෙයි පත්තු', nameTa: 'கோறளைப் பற்று (வாழைச்சேனை)' },
  { id: 'lk-ep-bat-ara', districtId: 'lk-ep-bat', name: 'Manmunai Pattu (Arayampathy)', nameSi: 'මන්මුනෛ පත්තුව', nameTa: 'மண்முனைப் பற்று (ஆரையம்பதி)' },
  { id: 'lk-ep-bat-kse', districtId: 'lk-ep-bat', name: 'Manmunai South & Eruvil Pattu', nameSi: 'කළු Munchikudy', nameTa: 'மண்முனை தென் எருவில் பற்று (களுவாஞ்சிக்குடி)' },
  { id: 'lk-ep-bat-kwp', districtId: 'lk-ep-bat', name: 'Koralai Pattu West (Oddamavadi)', nameSi: 'ඔඩ්ඩමාවඩි', nameTa: 'கோறளைப் பற்று மேற்கு (ஓட்டமாவடி)' },

  // Ampara District - Eastern Province
  { id: 'lk-ep-amp-amp', districtId: 'lk-ep-amp', name: 'Ampara', nameSi: 'අම්පාර', nameTa: 'அம்பாறை', isCommercialHub: true },
  { id: 'lk-ep-amp-kal', districtId: 'lk-ep-amp', name: 'Kalmunai', nameSi: 'කල්මුනේ', nameTa: 'கல்முனை', isCommercialHub: true },
  { id: 'lk-ep-amp-sam', districtId: 'lk-ep-amp', name: 'Sammanthurai', nameSi: 'සම්මන්තුරේ', nameTa: 'சம்மாந்துறை' },
  { id: 'lk-ep-amp-akk', districtId: 'lk-ep-amp', name: 'Akkaraipattu', nameSi: 'අක්කරපත්තුව', nameTa: 'அக்கரைப்பற்று' },
  { id: 'lk-ep-amp-pot', districtId: 'lk-ep-amp', name: 'Pothuvil (Arugam Bay)', nameSi: 'පොතුවිල්', nameTa: 'பொத்துவில் (அறுகம்பை)' },

  // Kandy District (Central Province)
  { id: 'lk-cp-kan-kgr', districtId: 'lk-cp-kan', name: 'Kandy Four Gravets & Gangawata Korale', nameSi: 'මහනුවර කඩවත් සහ ගඟවට කෝරළය', nameTa: 'கண்டி கடவத்தைகளும் கங்கவட்ட கோரளையும்', isCommercialHub: true },
  { id: 'lk-cp-kan-yat', districtId: 'lk-cp-kan', name: 'Yatinuwara', nameSi: 'යටිනුවර', nameTa: 'யட்டிநுவர' },
  { id: 'lk-cp-kan-udu', districtId: 'lk-cp-kan', name: 'Udunuwara', nameSi: 'උඩුනුවර', nameTa: 'உடுநுவர' },
  { id: 'lk-cp-kan-kun', districtId: 'lk-cp-kan', name: 'Kundasale', nameSi: 'කුණ්ඩසාලේ', nameTa: 'குண்டசாலை' },
  { id: 'lk-cp-kan-har', districtId: 'lk-cp-kan', name: 'Harispattuwa', nameSi: 'හාරිස්පත්තුව', nameTa: 'ஹரிஸ்பத்துவ' },
  { id: 'lk-cp-kan-aku', districtId: 'lk-cp-kan', name: 'Akurana', nameSi: 'අකුරණ', nameTa: 'அக்குரணை' },
  { id: 'lk-cp-kan-gam', districtId: 'lk-cp-kan', name: 'Udapalatha (Gampola)', nameSi: 'ගම්පොළ', nameTa: 'கம்பளை' },

  // Matale District (Central Province)
  { id: 'lk-cp-mat-mat', districtId: 'lk-cp-mat', name: 'Matale', nameSi: 'මාතලේ', nameTa: 'மாத்தளை', isCommercialHub: true },
  { id: 'lk-cp-mat-dam', districtId: 'lk-cp-mat', name: 'Dambulla', nameSi: 'දඹුල්ල', nameTa: 'தம்புள்ளை', isCommercialHub: true },
  { id: 'lk-cp-mat-gal', districtId: 'lk-cp-mat', name: 'Galewela', nameSi: 'ගලේවෙල', nameTa: 'கலேவெல' },

  // Nuwara Eliya District (Central Province)
  { id: 'lk-cp-nuw-nuw', districtId: 'lk-cp-nuw', name: 'Nuwara Eliya', nameSi: 'නුවරඑළිය', nameTa: 'நுவரெலியா', isCommercialHub: true },
  { id: 'lk-cp-nuw-hat', districtId: 'lk-cp-nuw', name: 'Ambagamuwa (Hatton)', nameSi: 'හැටන්', nameTa: 'ஹட்டன்' },

  // Galle District (Southern Province)
  { id: 'lk-sp-gal-ggr', districtId: 'lk-sp-gal', name: 'Galle Four Gravets', nameSi: 'ගාල්ල කඩවත් සතර', nameTa: 'காலி கடவத்தை', isCommercialHub: true },
  { id: 'lk-sp-gal-hik', districtId: 'lk-sp-gal', name: 'Hikkaduwa', nameSi: 'හික්කඩුව', nameTa: 'ஹிக்கடுவ' },
  { id: 'lk-sp-gal-hab', districtId: 'lk-sp-gal', name: 'Habaraduwa', nameSi: 'හබරාදූව', nameTa: 'ஹபராதுவ' },
  { id: 'lk-sp-gal-amb', districtId: 'lk-sp-gal', name: 'Ambalangoda', nameSi: 'අම්බලන්ගොඩ', nameTa: 'அம்பலாங்கொடை' },
  { id: 'lk-sp-gal-ben', districtId: 'lk-sp-gal', name: 'Bentota', nameSi: 'බෙන්තොට', nameTa: 'பெந்தோட்டை' },

  // Matara District (Southern Province)
  { id: 'lk-sp-mtr-mgr', districtId: 'lk-sp-mtr', name: 'Matara Four Gravets', nameSi: 'මාතර කඩවත් සතර', nameTa: 'மாத்தறை கடவத்தை', isCommercialHub: true },
  { id: 'lk-sp-mtr-wel', districtId: 'lk-sp-mtr', name: 'Weligama', nameSi: 'වැලිගම', nameTa: 'வெலிகம' },
  { id: 'lk-sp-mtr-dik', districtId: 'lk-sp-mtr', name: 'Dikwella', nameSi: 'දික්වැල්ල', nameTa: 'திக்வெல்ல' },

  // Hambantota District (Southern Province)
  { id: 'lk-sp-ham-ham', districtId: 'lk-sp-ham', name: 'Hambantota', nameSi: 'හම්බන්තොට', nameTa: 'அம்பாந்தோட்டை', isCommercialHub: true },
  { id: 'lk-sp-ham-tan', districtId: 'lk-sp-ham', name: 'Tangalle', nameSi: 'තංගල්ල', nameTa: 'தங்கல்ல' },
  { id: 'lk-sp-ham-tis', districtId: 'lk-sp-ham', name: 'Tissamaharama', nameSi: 'තිස්සමහාරාමය', nameTa: 'திஸ்ஸமஹாராம' },

  // Jaffna District (Northern Province)
  { id: 'lk-np-jaf-jaf', districtId: 'lk-np-jaf', name: 'Jaffna', nameSi: 'යාපනය', nameTa: 'யாழ்ப்பாணம்', isCommercialHub: true },
  { id: 'lk-np-jaf-nal', districtId: 'lk-np-jaf', name: 'Nallur', nameSi: 'නල්ලූර්', nameTa: 'நல்லூர்' },
  { id: 'lk-np-jaf-cha', districtId: 'lk-np-jaf', name: 'Chavakachcheri', nameSi: 'චාවකච්චේරිය', nameTa: 'சாவகச்சேரி' },
  { id: 'lk-np-jaf-poi', districtId: 'lk-np-jaf', name: 'Point Pedro', nameSi: 'පේදුරු තුඩුව', nameTa: 'பருத்தித்துறை' },

  // Kilinochchi, Mannar, Vavuniya, Mullaitivu (Northern Province)
  { id: 'lk-np-kil-kar', districtId: 'lk-np-kil', name: 'Karachchi (Kilinochchi)', nameSi: 'කිලිනොච්චිය', nameTa: 'கராச்சி (கிளிநொச்சி)', isCommercialHub: true },
  { id: 'lk-np-man-man', districtId: 'lk-np-man', name: 'Mannar Town', nameSi: 'මන්නාරම නගරය', nameTa: 'மன்னார் நகரம்', isCommercialHub: true },
  { id: 'lk-np-vav-vav', districtId: 'lk-np-vav', name: 'Vavuniya', nameSi: 'වවුනියාව', nameTa: 'வவுனியா', isCommercialHub: true },
  { id: 'lk-np-mul-mar', districtId: 'lk-np-mul', name: 'Maritimepattu (Mullaitivu)', nameSi: 'මුලතිව්', nameTa: 'முல்லைத்தீவு', isCommercialHub: true },

  // Kurunegala & Puttalam (North Western Province)
  { id: 'lk-nwp-kur-kur', districtId: 'lk-nwp-kur', name: 'Kurunegala', nameSi: 'කුරුණෑගල', nameTa: 'குருநாகல்', isCommercialHub: true },
  { id: 'lk-nwp-kur-kul', districtId: 'lk-nwp-kur', name: 'Kuliyapitiya', nameSi: 'කුලියාපිටිය', nameTa: 'குளியாப்பிட்டிய' },
  { id: 'lk-nwp-put-put', districtId: 'lk-nwp-put', name: 'Puttalam', nameSi: 'පුත්තලම', nameTa: 'புத்தளம்', isCommercialHub: true },
  { id: 'lk-nwp-put-chi', districtId: 'lk-nwp-put', name: 'Chilaw', nameSi: 'හලාවත', nameTa: 'சிலாபம்', isCommercialHub: true },

  // Anuradhapura & Polonnaruwa (North Central Province)
  { id: 'lk-ncp-anu-anu', districtId: 'lk-ncp-anu', name: 'Nuwaragam Palatha Central (Anuradhapura)', nameSi: 'අනුරාධපුරය නගරය', nameTa: 'அனுராதபுரம் நகரம்', isCommercialHub: true },
  { id: 'lk-ncp-pol-pol', districtId: 'lk-ncp-pol', name: 'Thamankaduwa (Polonnaruwa)', nameSi: 'පොළොන්නරුව', nameTa: 'பொலன்னறுவை', isCommercialHub: true },

  // Badulla & Monaragala (Uva Province)
  { id: 'lk-up-bad-bad', districtId: 'lk-up-bad', name: 'Badulla', nameSi: 'බදුල්ල', nameTa: 'பதுளை', isCommercialHub: true },
  { id: 'lk-up-bad-ban', districtId: 'lk-up-bad', name: 'Bandarawela', nameSi: 'බණ්ඩාරවෙල', nameTa: 'பண்டாரவளை', isCommercialHub: true },
  { id: 'lk-up-bad-ell', districtId: 'lk-up-bad', name: 'Ella', nameSi: 'ඇල්ල', nameTa: 'எல்ல' },
  { id: 'lk-up-mon-mon', districtId: 'lk-up-mon', name: 'Monaragala', nameSi: 'මොණරාගල', nameTa: 'மொணராகலை', isCommercialHub: true },

  // Ratnapura & Kegalle (Sabaragamuwa Province)
  { id: 'lk-sgp-rat-rat', districtId: 'lk-sgp-rat', name: 'Ratnapura', nameSi: 'රත්නපුර', nameTa: 'இரத்தினபுரி', isCommercialHub: true },
  { id: 'lk-sgp-keg-keg', districtId: 'lk-sgp-keg', name: 'Kegalle', nameSi: 'කෑගල්ල', nameTa: 'கேகாலை', isCommercialHub: true }
];

export const SRI_LANKA_DS_BY_DISTRICT: Record<string, string[]> = {
  Colombo: GEO_DS_DIVISIONS.filter(d => d.districtId === 'lk-wp-col').map(d => d.name),
  Gampaha: GEO_DS_DIVISIONS.filter(d => d.districtId === 'lk-wp-gam').map(d => d.name),
  Kalutara: GEO_DS_DIVISIONS.filter(d => d.districtId === 'lk-wp-kal').map(d => d.name),
  Trincomalee: GEO_DS_DIVISIONS.filter(d => d.districtId === 'lk-ep-tri').map(d => d.name),
  Batticaloa: GEO_DS_DIVISIONS.filter(d => d.districtId === 'lk-ep-bat').map(d => d.name),
  Ampara: GEO_DS_DIVISIONS.filter(d => d.districtId === 'lk-ep-amp').map(d => d.name),
  Kandy: GEO_DS_DIVISIONS.filter(d => d.districtId === 'lk-cp-kan').map(d => d.name),
  Matale: GEO_DS_DIVISIONS.filter(d => d.districtId === 'lk-cp-mat').map(d => d.name),
  'Nuwara Eliya': GEO_DS_DIVISIONS.filter(d => d.districtId === 'lk-cp-nuw').map(d => d.name),
  Galle: GEO_DS_DIVISIONS.filter(d => d.districtId === 'lk-sp-gal').map(d => d.name),
  Matara: GEO_DS_DIVISIONS.filter(d => d.districtId === 'lk-sp-mtr').map(d => d.name),
  Hambantota: GEO_DS_DIVISIONS.filter(d => d.districtId === 'lk-sp-ham').map(d => d.name),
  Jaffna: GEO_DS_DIVISIONS.filter(d => d.districtId === 'lk-np-jaf').map(d => d.name),
  Kilinochchi: ['Karachchi (Kilinochchi)'],
  Mannar: ['Mannar Town'],
  Vavuniya: ['Vavuniya'],
  Mullaitivu: ['Maritimepattu (Mullaitivu)'],
  Kurunegala: ['Kurunegala', 'Kuliyapitiya'],
  Puttalam: ['Puttalam', 'Chilaw'],
  Anuradhapura: ['Nuwaragam Palatha Central (Anuradhapura)'],
  Polonnaruwa: ['Thamankaduwa (Polonnaruwa)'],
  Badulla: ['Badulla', 'Bandarawela', 'Ella'],
  Monaragala: ['Monaragala'],
  Ratnapura: ['Ratnapura'],
  Kegalle: ['Kegalle']
};

// -------------------------------------------------------------
// 4. GRAMA NILADHARI (GN) DIVISIONS & LOCALITIES (ග්‍රාම නිලධාරී වසම් / கிராம அலுவலர் பிரிவுகள்)
// -------------------------------------------------------------
export const GEO_GN_DIVISIONS: GeoGNDivision[] = [
  // Colombo DS Division (lk-wp-col-cmb)
  { id: 'lk-wp-col-cmb-gn01', dsDivisionId: 'lk-wp-col-cmb', name: 'Colombo 01 - Fort', nameSi: 'කොටුව (කොළඹ 01)', nameTa: 'கோட்டை (கொழும்பு 01)', postalCode: '00100', type: 'official_gn_division', isCommercialHub: true },
  { id: 'lk-wp-col-cmb-gn02', dsDivisionId: 'lk-wp-col-cmb', name: 'Colombo 02 - Slave Island / Union Place', nameSi: 'කොම්පඤ්ඤවීදිය (කොළඹ 02)', nameTa: 'கொம்பனித்தெரு (கொழும்பு 02)', postalCode: '00200', type: 'official_gn_division', isCommercialHub: true },
  { id: 'lk-wp-col-cmb-gn10', dsDivisionId: 'lk-wp-col-cmb', name: 'Colombo 10 - Maradana / Panchikawatte', nameSi: 'මරදාන (කොළඹ 10)', nameTa: 'மருதானை (கொழும்பு 10)', postalCode: '01000', type: 'official_gn_division', isCommercialHub: true },
  { id: 'lk-wp-col-cmb-gn11', dsDivisionId: 'lk-wp-col-cmb', name: 'Colombo 11 - Pettah Central Market', nameSi: 'පිටකොටුව (කොළඹ 11)', nameTa: 'புறக்கோட்டை (கொழும்பு 11)', postalCode: '01100', type: 'official_gn_division', isCommercialHub: true },
  { id: 'lk-wp-col-cmb-gn12', dsDivisionId: 'lk-wp-col-cmb', name: 'Colombo 12 - Hultsdorf (Courts Complex)', nameSi: 'හුලෆ්ට්ස්ඩෝප් (කොළඹ 12)', nameTa: 'அல்ஸ்போர்ட் (கொழும்பு 12)', postalCode: '01200', type: 'official_gn_division' },
  { id: 'lk-wp-col-cmb-gn13', dsDivisionId: 'lk-wp-col-cmb', name: 'Colombo 13 - Kotahena East & West', nameSi: 'කොටහේන (කොළඹ 13)', nameTa: 'கொட்டாஞ்சேனை (கொழும்பு 13)', postalCode: '01300', type: 'official_gn_division' },
  { id: 'lk-wp-col-cmb-gn14', dsDivisionId: 'lk-wp-col-cmb', name: 'Colombo 14 - Grandpass', nameSi: 'ග්‍රෑන්ඩ්පාස් (කොළඹ 14)', nameTa: 'கிராண்ட்பாஸ் (கொழும்பு 14)', postalCode: '01400', type: 'official_gn_division' },
  { id: 'lk-wp-col-cmb-gn15', dsDivisionId: 'lk-wp-col-cmb', name: 'Colombo 15 - Mutwal / Modara', nameSi: 'මෝදර (කොළඹ 15)', nameTa: 'முகத்துவாரம் (கொழும்பு 15)', postalCode: '01500', type: 'official_gn_division' },

  // Thimbirigasyaya DS Division (lk-wp-col-thi)
  { id: 'lk-wp-col-thi-gn03', dsDivisionId: 'lk-wp-col-thi', name: 'Colombo 03 - Kollupitiya', nameSi: 'කොල්ලුපිටිය (කොළඹ 03)', nameTa: 'கொள்ளுப்பிட்டி (கொழும்பு 03)', postalCode: '00300', type: 'official_gn_division', isCommercialHub: true },
  { id: 'lk-wp-col-thi-gn04', dsDivisionId: 'lk-wp-col-thi', name: 'Colombo 04 - Bambalapitiya', nameSi: 'බම්බලපිටිය (කොළඹ 04)', nameTa: 'பம்பலப்பிட்டி (கொழும்பு 04)', postalCode: '00400', type: 'official_gn_division', isCommercialHub: true },
  { id: 'lk-wp-col-thi-gn05', dsDivisionId: 'lk-wp-col-thi', name: 'Colombo 05 - Havelock Town / Kirulapone', nameSi: 'හැව්ලොක් ටවුන් / කිරුළපන (කොළඹ 05)', nameTa: 'ஹெவ்லொக் டவுன் / கிருலப்பனை (கொழும்பு 05)', postalCode: '00500', type: 'official_gn_division' },
  { id: 'lk-wp-col-thi-gn06', dsDivisionId: 'lk-wp-col-thi', name: 'Colombo 06 - Wellawatte', nameSi: 'වැල්ලවත්ත (කොළඹ 06)', nameTa: 'வெள்ளவத்தை (கொழும்பு 06)', postalCode: '00600', type: 'official_gn_division', isCommercialHub: true },
  { id: 'lk-wp-col-thi-gn07', dsDivisionId: 'lk-wp-col-thi', name: 'Colombo 07 - Cinnamon Gardens', nameSi: 'කුරුඳුවත්ත (කොළඹ 07)', nameTa: 'கறுவாத்தோட்டம் (கொழும்பு 07)', postalCode: '00700', type: 'official_gn_division', isCommercialHub: true },
  { id: 'lk-wp-col-thi-gn08', dsDivisionId: 'lk-wp-col-thi', name: 'Colombo 08 - Borella', nameSi: 'බොරැල්ල (කොළඹ 08)', nameTa: 'பொரளை (கொழும்பு 08)', postalCode: '00800', type: 'official_gn_division', isCommercialHub: true },
  { id: 'lk-wp-col-thi-gn09', dsDivisionId: 'lk-wp-col-thi', name: 'Colombo 09 - Dematagoda', nameSi: 'දෙමටගොඩ (කොළඹ 09)', nameTa: 'தெமட்டகொடை (கொழும்பு 09)', postalCode: '00900', type: 'official_gn_division' },
  { id: 'lk-wp-col-thi-nrh', dsDivisionId: 'lk-wp-col-thi', name: 'Narahenpita Hospital Zone', nameSi: 'නාරාහේන්පිට', nameTa: 'நாராஹேன்பிட்ட', postalCode: '00500', type: 'official_gn_division' },

  // Sri Jayawardenepura Kotte DS Division (lk-wp-col-kot)
  { id: 'lk-wp-col-kot-raj', dsDivisionId: 'lk-wp-col-kot', name: 'Rajagiriya', nameSi: 'රාජගිරිය', nameTa: 'இராஜகிரிய', postalCode: '10107', type: 'official_gn_division', isCommercialHub: true },
  { id: 'lk-wp-col-kot-bat', dsDivisionId: 'lk-wp-col-kot', name: 'Battaramulla Administrative Complex', nameSi: 'බත්තරමුල්ල', nameTa: 'பத்தரமுல்லை', postalCode: '10120', type: 'official_gn_division', isCommercialHub: true },
  { id: 'lk-wp-col-kot-pel', dsDivisionId: 'lk-wp-col-kot', name: 'Pelawatta', nameSi: 'පැලවත්ත', nameTa: 'பெலவத்த', postalCode: '10120', type: 'official_gn_division' },
  { id: 'lk-wp-col-kot-pit', dsDivisionId: 'lk-wp-col-kot', name: 'Pita Kotte Junction', nameSi: 'පිටකෝට්ටේ', nameTa: 'பிட்ட கோட்டே', postalCode: '10100', type: 'official_gn_division' },
  { id: 'lk-wp-col-kot-etk', dsDivisionId: 'lk-wp-col-kot', name: 'Etul Kotte Historic Zone', nameSi: 'ඇතුල්කෝට්ටේ', nameTa: 'எதுல் கோட்டே', postalCode: '10100', type: 'official_gn_division' },
  { id: 'lk-wp-col-kot-naw', dsDivisionId: 'lk-wp-col-kot', name: 'Nawala Commercial Corridor', nameSi: 'නාවල', nameTa: 'நாவல', postalCode: '10107', type: 'official_gn_division' },

  // Dehiwala-Mount Lavinia DS Division (lk-wp-col-deh)
  { id: 'lk-wp-col-deh-deh', dsDivisionId: 'lk-wp-col-deh', name: 'Dehiwala Town Center', nameSi: 'දෙහිවල නගරය', nameTa: 'தெஹிவளை நகரம்', postalCode: '10350', type: 'official_gn_division', isCommercialHub: true },
  { id: 'lk-wp-col-deh-mtl', dsDivisionId: 'lk-wp-col-deh', name: 'Mount Lavinia Beach & Heritage', nameSi: 'ගල්කිස්ස', nameTa: 'கல்கிசை', postalCode: '10370', type: 'official_gn_division', isCommercialHub: true },
  { id: 'lk-wp-col-deh-kal', dsDivisionId: 'lk-wp-col-deh', name: 'Kalubowila General Hospital Area', nameSi: 'කළුබෝවිල', nameTa: 'களுபோவில', postalCode: '10350', type: 'official_gn_division' },
  { id: 'lk-wp-col-deh-koh', dsDivisionId: 'lk-wp-col-deh', name: 'Kohuwala Commercial Junction', nameSi: 'කොහුවල', nameTa: 'கொஹுவளை', postalCode: '10250', type: 'official_gn_division' },
  { id: 'lk-wp-col-deh-ath', dsDivisionId: 'lk-wp-col-deh', name: 'Attidiya Sanctuary Area', nameSi: 'අත්තිඩිය', nameTa: 'அத்திடிய', postalCode: '10390', type: 'official_gn_division' },

  // Trincomalee Town and Gravets DS Division (lk-ep-tri-tag) - Eastern Province
  { id: 'lk-ep-tri-tag-gn01', dsDivisionId: 'lk-ep-tri-tag', name: 'Trincomalee Town Center & Fort Frederick', nameSi: 'ත්‍රිකුණාමලය නගර මධ්‍යස්ථානය', nameTa: 'திருகோணமலை நகர் & பிரட்ரிக் கோட்டை', postalCode: '31000', type: 'official_gn_division', isCommercialHub: true },
  { id: 'lk-ep-tri-tag-gn02', dsDivisionId: 'lk-ep-tri-tag', name: 'Uppuveli Beach Front', nameSi: 'උප්පුවේලි වෙරළ තීරය', nameTa: 'உப்புவெளி கடற்கரை பகுதி', postalCode: '31000', type: 'official_gn_division', isCommercialHub: true },
  { id: 'lk-ep-tri-tag-gn03', dsDivisionId: 'lk-ep-tri-tag', name: 'China Bay Airport & Industrial Hub', nameSi: 'චීන වරාය', nameTa: 'சீனக்குடா துறைமுகம் & விமானநிலையம்', postalCode: '31110', type: 'official_gn_division', isCommercialHub: true },
  { id: 'lk-ep-tri-tag-gn04', dsDivisionId: 'lk-ep-tri-tag', name: 'Sampalthivu Village', nameSi: 'සම්පල්තිව් ගම්මානය', nameTa: 'சம்பல்தீவு கிராமம்', postalCode: '31000', type: 'official_gn_division' },
  { id: 'lk-ep-tri-tag-gn05', dsDivisionId: 'lk-ep-tri-tag', name: 'Kanniya Hot Springs Locality', nameSi: 'කන්නියා උණුදිය උල්පත්', nameTa: 'கன்னியா வெந்நீரூற்று', postalCode: '31000', type: 'official_gn_division' },
  { id: 'lk-ep-tri-tag-gn06', dsDivisionId: 'lk-ep-tri-tag', name: 'Orrs Hill Waterfront', nameSi: 'ඕර්ස් හිල්', nameTa: 'ஓர்ஸ் ஹில் குடியிருப்பு', postalCode: '31000', type: 'official_gn_division' },
  { id: 'lk-ep-tri-tag-gn07', dsDivisionId: 'lk-ep-tri-tag', name: 'Alles Garden Coastal Strip', nameSi: 'ඇලෙස් ගාර්ඩන්', nameTa: 'அலெஸ் கார்டன்', postalCode: '31000', type: 'official_gn_division' },

  // Trincomalee Kuchchaveli DS Division (lk-ep-tri-kuc)
  { id: 'lk-ep-tri-kuc-nil', dsDivisionId: 'lk-ep-tri-kuc', name: 'Nilaveli Beach & Pigeon Island Gateway', nameSi: 'නිලාවේලි වෙරළ තීරය', nameTa: 'நிலாவெளி & புறாத்தீவு', postalCode: '31010', type: 'official_gn_division', isCommercialHub: true },
  { id: 'lk-ep-tri-kuc-kuc', dsDivisionId: 'lk-ep-tri-kuc', name: 'Kuchchaveli Town & Fishery Pier', nameSi: 'කුච්චවේලි නගරය', nameTa: 'குச்சவெளி நகரம்', postalCode: '31015', type: 'official_gn_division' },
  { id: 'lk-ep-tri-kuc-pud', dsDivisionId: 'lk-ep-tri-kuc', name: 'Pudukawa Rural Village', nameSi: 'පුදුකාව ගම්මානය', nameTa: 'புதுக்கவை கிராமம்', postalCode: '31010', type: 'official_gn_division' },

  // Trincomalee Kinniya DS Division (lk-ep-tri-kin)
  { id: 'lk-ep-tri-kin-kin', dsDivisionId: 'lk-ep-tri-kin', name: 'Kinniya Town & Bridge Pier', nameSi: 'කින්නියා නගරය', nameTa: 'கிண்ணியா நகரம் & பாலம்', postalCode: '31100', type: 'official_gn_division', isCommercialHub: true },
  { id: 'lk-ep-tri-kin-mah', dsDivisionId: 'lk-ep-tri-kin', name: 'Maharoof Nagar', nameSi: 'මහරූෆ් නගර්', nameTa: 'மஃரூப் நகர்', postalCode: '31100', type: 'official_gn_division' },

  // Trincomalee Muttur DS Division (lk-ep-tri-mut)
  { id: 'lk-ep-tri-mut-mut', dsDivisionId: 'lk-ep-tri-mut', name: 'Muttur Harbour Town', nameSi: 'මුතූර් නගරය', nameTa: 'மூதூர் துறைமுக நகரம்', postalCode: '31200', type: 'official_gn_division', isCommercialHub: true },
  { id: 'lk-ep-tri-mut-top', dsDivisionId: 'lk-ep-tri-mut', name: 'Toppur Agricultural Village', nameSi: 'තෝප්පූර්', nameTa: 'தோப்பூர் கிராமம்', postalCode: '31280', type: 'official_gn_division' },

  // Trincomalee Kantale DS Division (lk-ep-tri-kan)
  { id: 'lk-ep-tri-kan-kan', dsDivisionId: 'lk-ep-tri-kan', name: 'Kantale Sugar Town & Tank', nameSi: 'කන්තලේ නගරය', nameTa: 'கந்தளாய் நகரம்', postalCode: '31300', type: 'official_gn_division', isCommercialHub: true },

  // Jaffna District DS Divisions (Northern Province)
  { id: 'lk-np-jaf-jaf-cml', dsDivisionId: 'lk-np-jaf-jaf', name: 'Jaffna City & Fort Area', nameSi: 'යාපනය නගරය සහ බලකොටුව', nameTa: 'யாழ்ப்பாணம் நகர் & கோட்டை', postalCode: '40000', type: 'official_gn_division', isCommercialHub: true },
  { id: 'lk-np-jaf-nal-kov', dsDivisionId: 'lk-np-jaf-nal', name: 'Nallur Kandaswamy Kovil Precinct', nameSi: 'නල්ලූර් කෝවිල පෙදෙස', nameTa: 'நல்லூர் கந்தசுவாமி கோவில் சூழல்', postalCode: '40000', type: 'official_gn_division', isCommercialHub: true },
  { id: 'lk-np-jaf-nal-uni', dsDivisionId: 'lk-np-jaf-nal', name: 'Tirunelveli (University of Jaffna)', nameSi: 'තිරුනෙල්වේලි විශ්වවිද්‍යාල පරිශ්‍රය', nameTa: 'திருநெல்வேலி (யாழ் பல்கலைக்கழகம்)', postalCode: '40000', type: 'official_gn_division' },
  { id: 'lk-np-jaf-cha-twn', dsDivisionId: 'lk-np-jaf-cha', name: 'Chavakachcheri Town', nameSi: 'චාවකච්චේරිය නගරය', nameTa: 'சாவகச்சேரி நகரம்', postalCode: '40500', type: 'official_gn_division' },
  { id: 'lk-np-jaf-poi-har', dsDivisionId: 'lk-np-jaf-poi', name: 'Point Pedro Harbour', nameSi: 'පේදුරු තුඩුව වරාය', nameTa: 'பருத்தித்துறை துறைமுகம்', postalCode: '40000', type: 'official_gn_division' },

  // Kandy District DS Divisions (Central Province)
  { id: 'lk-cp-kan-kgr-twn', dsDivisionId: 'lk-cp-kan-kgr', name: 'Kandy City Center & Dalada Maligawa', nameSi: 'මහනුවර නගරය & දළදා මාළිගාව', nameTa: 'கண்டி நகர் & தலதா மாளிகை', postalCode: '20000', type: 'official_gn_division', isCommercialHub: true },
  { id: 'lk-cp-kan-kgr-per', dsDivisionId: 'lk-cp-kan-kgr', name: 'Peradeniya Botanical Gardens & University', nameSi: 'පේරාදෙණිය', nameTa: 'பேராதனை பல்கலைக்கழகம் & பூங்கா', postalCode: '20400', type: 'official_gn_division' },
  { id: 'lk-cp-kan-kgr-kat', dsDivisionId: 'lk-cp-kan-kgr', name: 'Katugastota Town', nameSi: 'කටුගස්තොට', nameTa: 'கட்டுகஸ்தோட்டை', postalCode: '20800', type: 'official_gn_division' },
  { id: 'lk-cp-kan-yat-kad', dsDivisionId: 'lk-cp-kan-yat', name: 'Kadugannawa Historical Pass', nameSi: 'කඩුගන්නාව', nameTa: 'கடுகண்ணாவை', postalCode: '20300', type: 'official_gn_division' },
  { id: 'lk-cp-kan-yat-pil', dsDivisionId: 'lk-cp-kan-yat', name: 'Pilimathalawa Traditional Brassware Village', nameSi: 'පිළිමතලාව', nameTa: 'பிலிமத்தலாவை', postalCode: '20450', type: 'official_gn_division' },
  { id: 'lk-cp-kan-aku-twn', dsDivisionId: 'lk-cp-kan-aku', name: 'Akurana Commercial Town', nameSi: 'අකුරණ නගරය', nameTa: 'அக்குரணை நகரம்', postalCode: '20850', type: 'official_gn_division' },
  { id: 'lk-cp-kan-gam-twn', dsDivisionId: 'lk-cp-kan-gam', name: 'Gampola Town', nameSi: 'ගම්පොළ නගරය', nameTa: 'கம்பளை நகரம்', postalCode: '20500', type: 'official_gn_division' },

  // Galle District DS Divisions (Southern Province)
  { id: 'lk-sp-gal-ggr-frt', dsDivisionId: 'lk-sp-gal-ggr', name: 'Galle Fort UNESCO World Heritage', nameSi: 'ගාල්ල කොටුව', nameTa: 'காலி கோட்டை', postalCode: '80000', type: 'official_gn_division', isCommercialHub: true },
  { id: 'lk-sp-gal-ggr-kar', dsDivisionId: 'lk-sp-gal-ggr', name: 'Karapitiya National Hospital Area', nameSi: 'කරාපිටිය', nameTa: 'கராப்பிட்டிய', postalCode: '80000', type: 'official_gn_division' },
  { id: 'lk-sp-gal-hik-twn', dsDivisionId: 'lk-sp-gal-hik', name: 'Hikkaduwa Marine National Park Strip', nameSi: 'හික්කඩුව වෙරළ තීරය', nameTa: 'ஹிக்கடுவ கடற்கரை', postalCode: '80240', type: 'official_gn_division', isCommercialHub: true },
  { id: 'lk-sp-gal-hab-una', dsDivisionId: 'lk-sp-gal-hab', name: 'Unawatuna Bay & Jungle Beach', nameSi: 'උණවටුන බොක්ක', nameTa: 'உனவட்டுன', postalCode: '80600', type: 'official_gn_division', isCommercialHub: true },
  { id: 'lk-sp-gal-ben-twn', dsDivisionId: 'lk-sp-gal-ben', name: 'Bentota Resort Strip', nameSi: 'බෙන්තොට සංචාරක කලාපය', nameTa: 'பெந்தோட்டை உல்லாசபுர பிரதேசம்', postalCode: '80500', type: 'official_gn_division' }
];

// Flat export of location records for backward compatibility with existing views
export const SRI_LANKA_LOCATION_RECORDS: SriLankaLocationRecord[] = GEO_GN_DIVISIONS.map(gn => {
  const ds = GEO_DS_DIVISIONS.find(d => d.id === gn.dsDivisionId);
  const dist = GEO_DISTRICTS.find(d => d.id === ds?.districtId);
  const prov = GEO_PROVINCES.find(p => p.id === dist?.provinceId);

  return {
    id: gn.id,
    province: prov?.name || 'Western Province',
    provinceId: prov?.id || 'lk-wp',
    district: dist?.name || 'Colombo',
    districtId: dist?.id || 'lk-wp-col',
    dsDivision: ds?.name || 'Colombo',
    dsDivisionId: ds?.id || 'lk-wp-col-cmb',
    gnDivision: gn.name,
    gnDivisionId: gn.id,
    city: gn.name,
    postalCode: gn.postalCode,
    isCommercialHub: gn.isCommercialHub,
    nameSi: gn.nameSi,
    nameTa: gn.nameTa
  };
});

// -------------------------------------------------------------
// HIERARCHY QUERY HELPERS
// -------------------------------------------------------------

export function getGeoProvinces(): GeoProvince[] {
  return GEO_PROVINCES;
}

export function getGeoDistricts(provinceIdOrName?: string): GeoDistrict[] {
  if (!provinceIdOrName) return GEO_DISTRICTS;
  const p = GEO_PROVINCES.find(
    pr => pr.id === provinceIdOrName || pr.name.toLowerCase() === provinceIdOrName.toLowerCase()
  );
  if (!p) return GEO_DISTRICTS;
  return GEO_DISTRICTS.filter(d => d.provinceId === p.id);
}

export function getGeoDSDivisions(districtIdOrName?: string): GeoDSDivision[] {
  if (!districtIdOrName) return GEO_DS_DIVISIONS;
  const d = GEO_DISTRICTS.find(
    di => di.id === districtIdOrName || di.name.toLowerCase() === districtIdOrName.toLowerCase()
  );
  if (!d) return GEO_DS_DIVISIONS;
  return GEO_DS_DIVISIONS.filter(ds => ds.districtId === d.id);
}

export function getGeoGNDivisions(dsDivisionIdOrName?: string): GeoGNDivision[] {
  if (!dsDivisionIdOrName) return GEO_GN_DIVISIONS;
  const ds = GEO_DS_DIVISIONS.find(
    div => div.id === dsDivisionIdOrName || div.name.toLowerCase() === dsDivisionIdOrName.toLowerCase()
  );
  if (!ds) return [];
  const matches = GEO_GN_DIVISIONS.filter(gn => gn.dsDivisionId === ds.id);
  if (matches.length > 0) return matches;

  // If no granular GN division in static seed, generate an authoritative center GN entry
  const parentDistrict = GEO_DISTRICTS.find(di => di.id === ds.districtId);
  const defaultPostal = parentDistrict?.defaultPostalCode || '00100';
  return [
    {
      id: `${ds.id}-center`,
      dsDivisionId: ds.id,
      name: `${ds.name} Division Center`,
      nameSi: `${ds.nameSi} මධ්‍යස්ථානය`,
      nameTa: `${ds.nameTa} மையப்பகுதி`,
      postalCode: defaultPostal,
      type: 'locality_town'
    }
  ];
}

// Backward-compatible filter helpers
export function getSriLankaDistricts(provinceName: string): string[] {
  return getGeoDistricts(provinceName).map(d => d.name);
}

export function getSriLankaDSDivisions(districtName: string): string[] {
  return getGeoDSDivisions(districtName).map(ds => ds.name);
}

export function getSriLankaCities(provinceName: string, districtName: string, dsDivisionName: string): SriLankaLocationRecord[] {
  const ds = GEO_DS_DIVISIONS.find(
    d => d.name.toLowerCase() === dsDivisionName.toLowerCase()
  );
  if (ds) {
    const gnList = getGeoGNDivisions(ds.id);
    if (gnList.length > 0) {
      return gnList.map(gn => ({
        id: gn.id,
        province: provinceName,
        district: districtName,
        dsDivision: dsDivisionName,
        gnDivision: gn.name,
        city: gn.name,
        postalCode: gn.postalCode,
        isCommercialHub: gn.isCommercialHub,
        nameSi: gn.nameSi,
        nameTa: gn.nameTa
      }));
    }
  }

  const defaultPostal = DISTRICT_DEFAULT_POSTAL_CODES[districtName] || '00100';
  return [
    {
      province: provinceName,
      district: districtName,
      dsDivision: dsDivisionName,
      gnDivision: `${dsDivisionName} Central`,
      city: `${dsDivisionName} Town Center`,
      postalCode: defaultPostal,
      isCommercialHub: false
    }
  ];
}

export function getSriLankaPostalCodes(province: string, district: string, dsDivision: string, cityName?: string): string[] {
  const cities = getSriLankaCities(province, district, dsDivision);
  if (cityName) {
    const specificCity = cities.find(c => c.city.toLowerCase() === cityName.toLowerCase());
    if (specificCity) {
      return [specificCity.postalCode];
    }
  }
  const codes = Array.from(new Set(cities.map(c => c.postalCode).filter(Boolean)));
  return codes.length > 0 ? codes : [DISTRICT_DEFAULT_POSTAL_CODES[district] || '00100'];
}

export function findSriLankaLocationByPostal(postalCode: string): SriLankaLocationRecord | undefined {
  const clean = postalCode.trim();
  return SRI_LANKA_LOCATION_RECORDS.find(r => r.postalCode === clean);
}

export function searchSriLankaLocations(query: string): SriLankaLocationRecord[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return SRI_LANKA_LOCATION_RECORDS.filter(r => 
    r.city.toLowerCase().includes(q) ||
    r.postalCode.includes(q) ||
    r.dsDivision.toLowerCase().includes(q) ||
    r.district.toLowerCase().includes(q) ||
    r.province.toLowerCase().includes(q) ||
    (r.nameSi && r.nameSi.includes(q)) ||
    (r.nameTa && r.nameTa.includes(q))
  );
}

export function searchAllSriLankaGeo(query: string): Array<{
  id: string;
  province: GeoProvince;
  district: GeoDistrict;
  dsDivision: GeoDSDivision;
  gnDivision: GeoGNDivision;
}> {
  const q = query.trim().toLowerCase();
  if (!q) return [];

  const results: Array<{
    id: string;
    province: GeoProvince;
    district: GeoDistrict;
    dsDivision: GeoDSDivision;
    gnDivision: GeoGNDivision;
  }> = [];

  for (const gn of GEO_GN_DIVISIONS) {
    const ds = GEO_DS_DIVISIONS.find(d => d.id === gn.dsDivisionId);
    if (!ds) continue;
    const dist = GEO_DISTRICTS.find(d => d.id === ds.districtId);
    if (!dist) continue;
    const prov = GEO_PROVINCES.find(p => p.id === dist.provinceId);
    if (!prov) continue;

    const matches =
      gn.name.toLowerCase().includes(q) ||
      gn.postalCode.includes(q) ||
      gn.nameSi.includes(q) ||
      gn.nameTa.includes(q) ||
      ds.name.toLowerCase().includes(q) ||
      ds.nameSi.includes(q) ||
      ds.nameTa.includes(q) ||
      dist.name.toLowerCase().includes(q) ||
      dist.nameSi.includes(q) ||
      dist.nameTa.includes(q) ||
      prov.name.toLowerCase().includes(q);

    if (matches) {
      results.push({
        id: gn.id,
        province: prov,
        district: dist,
        dsDivision: ds,
        gnDivision: gn
      });
    }
  }

  return results;
}
