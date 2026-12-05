// Official ACAG (Apni Chhat Apna Ghar) Program Constants — Single Source of Truth

export const PUNJAB_DIVISIONS = [
  'Rawalpindi',
  'Sargodha',
  'Gujranwala',
  'Gujrat',
  'Faisalabad',
  'Lahore',
  'Sahiwal',
  'Multan',
  'D.G. Khan',
  'Bahawalpur',
];

export const DIVISION_DISTRICTS = {
  Rawalpindi: ['Attock', 'Chakwal', 'Jhelum', 'Murree', 'Rawalpindi', 'Talagang'],
  Sargodha: ['Bhakkar', 'Khushab', 'Mianwali', 'Sargodha'],
  Gujranwala: ['Gujranwala', 'Narowal', 'Sialkot'],
  Gujrat: ['Gujrat', 'Hafizabad', 'Mandi Bahauddin', 'Wazirabad'],
  Faisalabad: ['Chiniot', 'Faisalabad', 'Jhang', 'Toba Tek Singh'],
  Lahore: ['Kasur', 'Lahore', 'Nankana Sahib', 'Sheikhupura'],
  Sahiwal: ['Okara', 'Pakpattan', 'Sahiwal'],
  Multan: ['Khanewal', 'Lodhran', 'Multan', 'Vehari'],
  'D.G. Khan': ['D.G. Khan', 'Kot Addu', 'Layyah', 'Muzaffargarh', 'Rajanpur', 'Taunsa'],
  Bahawalpur: ['Bahawalnagar', 'Bahawalpur', 'Rahim Yar Khan'],
};

export const PUNJAB_DISTRICT_COORDS = {
  // Rawalpindi Division (6)
  Attock: { lat: 33.7660, lng: 72.3609, division: 'Rawalpindi' },
  Chakwal: { lat: 32.9328, lng: 72.8630, division: 'Rawalpindi' },
  Jhelum: { lat: 32.9425, lng: 73.7257, division: 'Rawalpindi' },
  Murree: { lat: 33.9070, lng: 73.3943, division: 'Rawalpindi' },
  Rawalpindi: { lat: 33.5651, lng: 73.0169, division: 'Rawalpindi' },
  Talagang: { lat: 32.9277, lng: 72.4150, division: 'Rawalpindi' },

  // Sargodha Division (4)
  Bhakkar: { lat: 31.6253, lng: 71.0657, division: 'Sargodha' },
  Khushab: { lat: 32.2967, lng: 72.3525, division: 'Sargodha' },
  Mianwali: { lat: 32.5839, lng: 71.5370, division: 'Sargodha' },
  Sargodha: { lat: 32.0836, lng: 72.6711, division: 'Sargodha' },

  // Gujranwala Division (3)
  Gujranwala: { lat: 32.1877, lng: 74.1945, division: 'Gujranwala' },
  Narowal: { lat: 32.1000, lng: 74.8746, division: 'Gujranwala' },
  Sialkot: { lat: 32.4945, lng: 74.5229, division: 'Gujranwala' },

  // Gujrat Division (4)
  Gujrat: { lat: 32.5731, lng: 74.1005, division: 'Gujrat' },
  Hafizabad: { lat: 32.0712, lng: 73.6895, division: 'Gujrat' },
  'Mandi Bahauddin': { lat: 32.5861, lng: 73.4917, division: 'Gujrat' },
  Wazirabad: { lat: 32.4432, lng: 74.1200, division: 'Gujrat' },

  // Faisalabad Division (4)
  Chiniot: { lat: 31.7200, lng: 72.9789, division: 'Faisalabad' },
  Faisalabad: { lat: 31.4504, lng: 73.1350, division: 'Faisalabad' },
  Jhang: { lat: 31.2781, lng: 72.3317, division: 'Faisalabad' },
  'Toba Tek Singh': { lat: 30.9709, lng: 72.4826, division: 'Faisalabad' },

  // Lahore Division (4)
  Kasur: { lat: 31.1179, lng: 74.4461, division: 'Lahore' },
  Lahore: { lat: 31.5204, lng: 74.3587, division: 'Lahore' },
  'Nankana Sahib': { lat: 31.4492, lng: 73.7125, division: 'Lahore' },
  Sheikhupura: { lat: 31.7131, lng: 73.9783, division: 'Lahore' },

  // Sahiwal Division (3)
  Okara: { lat: 30.8080, lng: 73.4458, division: 'Sahiwal' },
  Pakpattan: { lat: 30.3431, lng: 73.3894, division: 'Sahiwal' },
  Sahiwal: { lat: 30.6682, lng: 73.1114, division: 'Sahiwal' },

  // Multan Division (4)
  Khanewal: { lat: 30.3017, lng: 71.9321, division: 'Multan' },
  Lodhran: { lat: 29.5339, lng: 71.6324, division: 'Multan' },
  Multan: { lat: 30.1575, lng: 71.5249, division: 'Multan' },
  Vehari: { lat: 30.0445, lng: 72.3556, division: 'Multan' },

  // D.G. Khan Division (6)
  'D.G. Khan': { lat: 30.0489, lng: 70.6455, division: 'D.G. Khan' },
  'Kot Addu': { lat: 30.4691, lng: 70.9670, division: 'D.G. Khan' },
  Layyah: { lat: 30.9613, lng: 70.9390, division: 'D.G. Khan' },
  Muzaffargarh: { lat: 30.0744, lng: 71.1847, division: 'D.G. Khan' },
  Rajanpur: { lat: 29.1044, lng: 70.3301, division: 'D.G. Khan' },
  Taunsa: { lat: 30.7036, lng: 70.6505, division: 'D.G. Khan' },

  // Bahawalpur Division (3)
  Bahawalnagar: { lat: 30.0025, lng: 73.2412, division: 'Bahawalpur' },
  Bahawalpur: { lat: 29.3544, lng: 71.6911, division: 'Bahawalpur' },
  'Rahim Yar Khan': { lat: 28.4212, lng: 70.2989, division: 'Bahawalpur' },
};

export const ALL_PUNJAB_DISTRICTS = Object.keys(PUNJAB_DISTRICT_COORDS);

export const ACAG_PHASES = ['Foundation', 'Plinth', 'Roof', 'Finishing'];

export const ACAG_MILESTONES = [
  { no: 1, name: 'Site Preparation / Layout Marking', weight: 2, phase: 'Foundation', urdu: 'سائٹ کی تیاری / لے آؤٹ مارکنگ' },
  { no: 2, name: 'Excavation Completed', weight: 3, phase: 'Foundation', urdu: 'کھدائی مکمل' },
  { no: 3, name: 'Foundation Completed', weight: 8, phase: 'Foundation', urdu: 'بنیاد مکمل' },
  { no: 4, name: 'Foundation Backfilling Completed', weight: 3, phase: 'Foundation', urdu: 'بنیاد کی بھرائی مکمل' },
  { no: 5, name: 'Damp Proof Course (DPC) Completed', weight: 4, phase: 'Plinth', urdu: 'ڈی پی سی مکمل' },
  { no: 6, name: 'Plinth Filling & Compaction Completed', weight: 4, phase: 'Plinth', urdu: 'پلنتھ بھرائی اور کمپیکشن مکمل' },
  { no: 7, name: 'Wall Masonry up to Lintel Level Completed', weight: 15, phase: 'Roof', urdu: 'لنٹل لیول تک دیوار کی چنائی مکمل' },
  { no: 8, name: 'Lintel Completed', weight: 5, phase: 'Roof', urdu: 'لنٹل مکمل' },
  { no: 9, name: 'Roof Slab (RCC) Cast Completed', weight: 15, phase: 'Roof', urdu: 'آر سی سی چھت کی سلیب مکمل' },
  { no: 10, name: 'Plastering Completed', weight: 10, phase: 'Finishing', urdu: 'پلستر مکمل' },
  { no: 11, name: 'Flooring Completed', weight: 8, phase: 'Finishing', urdu: 'فرش مکمل' },
  { no: 12, name: 'Doors & Windows Installed', weight: 8, phase: 'Finishing', urdu: 'دروازے اور کھڑکیاں نصب' },
  { no: 13, name: 'Electrical & Plumbing Completed', weight: 7, phase: 'Finishing', urdu: 'بجلی اور پلمبنگ مکمل' },
  { no: 14, name: 'Paint & Finishing Completed', weight: 6, phase: 'Finishing', urdu: 'رنگ و روغن اور فنشنگ مکمل' },
  { no: 15, name: 'House Construction Completed', weight: 2, phase: 'Finishing', urdu: 'مکان کی تعمیر مکمل' },
];

export const PROJECT_TYPES = [
  { value: 'VACANT_PLOT', label: 'Vacant Plot', urdu: 'خالی پلاٹ' },
  { value: 'UNDER_CONSTRUCTION', label: 'Under Construction', urdu: 'زیر تعمیر' },
  { value: 'COMPLETED_HOME', label: 'Completed Home', urdu: 'مکمل شدہ مکان' },
];

export const ENGINEER_16_YEAR_DEGREES = [
  'Civil Engineering',
  'B.Sc Civil Engineering',
  'BS Civil Technology',
  'Structural Engineering',
  'Construction Engineering & Management',
  'Environmental Engineering',
  'BS Environmental Sciences',
  'Electrical Engineering',
  'Mechanical Engineering',
  'Architecture / Architectural Engineering',
  'Geotechnical Engineering',
  'Transportation / Highway Engineering',
  'Water Resources Engineering',
  'Building & Architectural Engineering',
  'Quantity Surveying & Construction Management',
];

export const ENGINEER_18_YEAR_DEGREES = [
  'M.Sc Civil Engineering',
  'M.Sc Structural Engineering',
  'MS Construction Management',
  'M.Sc Environmental Engineering',
  'MS Electrical Engineering',
  'MS Mechanical Engineering',
  'MS Geotechnical Engineering',
  'M.Sc Water Resource Engineering',
  'MS Architecture & Urban Design',
  'MS Transportation Engineering',
];

export function formatProjectTypeLabel(val) {
  const norm = String(val || 'VACANT_PLOT').toUpperCase();
  if (norm === 'COMPLETED' || norm === 'COMPLETED_HOME' || norm === 'COMPLETED HOME') return 'Completed Home';
  if (norm === 'UNDER_CONSTRUCTION' || norm === 'UNDER CONSTRUCTION') return 'Under Construction';
  return 'Vacant Plot';
}

export function getPhaseForMilestoneNo(no) {
  const n = Number(no) || 1;
  if (n <= 4) return 'Foundation';
  if (n <= 6) return 'Plinth';
  if (n <= 9) return 'Roof';
  return 'Finishing';
}

export function getHousePhase(house) {
  if (!house) return 'Foundation';
  if (house.milestones && house.milestones.length > 0) {
    const active = house.milestones.find((m) => m.status !== 'COMPLETED');
    if (active) return active.phase || getPhaseForMilestoneNo(active.milestone_no);
    return 'Finishing';
  }
  const stageStr = String(house.stage || house.current_stage || '').toLowerCase();
  if (stageStr.includes('plinth') || stageStr.includes('dpc') || stageStr.includes('damp proof')) return 'Plinth';
  if (stageStr.includes('roof') || stageStr.includes('lintel') || stageStr.includes('wall masonry') || stageStr.includes('brick') || stageStr.includes('masonry') || stageStr.includes('superstructure') || stageStr.includes('structure')) return 'Roof';
  if (stageStr.includes('finish') || stageStr.includes('plaster') || stageStr.includes('floor') || stageStr.includes('plumb') || stageStr.includes('electr') || stageStr.includes('door') || stageStr.includes('paint') || stageStr.includes('handover') || stageStr.includes('completed')) return 'Finishing';
  if (house.currentMilestoneNo) return getPhaseForMilestoneNo(house.currentMilestoneNo);
  return 'Foundation';
}

export function computeMilestoneProgress(milestones, fallbackPct = 0) {
  if (!Array.isArray(milestones) || milestones.length === 0) {
    return Math.round(Number(fallbackPct || 0));
  }
  const weightMap = new Map(ACAG_MILESTONES.map((m) => [m.no, m.weight]));
  const total = milestones.reduce((sum, m) => {
    const isDone = String(m.status || '').toUpperCase() === 'COMPLETED';
    if (!isDone) return sum;
    return sum + Number(m.weight !== undefined && m.weight !== null ? m.weight : (weightMap.get(m.milestone_no) || 0));
  }, 0);
  return Math.min(100, Math.round(total));
}

export function isWithinPakistanBounds(lat, lng) {
  return !isNaN(lat) && !isNaN(lng) && lat >= 23.5 && lat <= 37.5 && lng >= 60.5 && lng <= 77.8;
}

export function resolveHouseCoords(house) {
  const rawLat = parseFloat(house?.lat !== undefined ? house.lat : house?.latitude);
  const rawLng = parseFloat(house?.lng !== undefined ? house.lng : house?.longitude);

  if (isWithinPakistanBounds(rawLat, rawLng)) {
    return { lat: rawLat, lng: rawLng, isApproximate: false };
  }
  if (isWithinPakistanBounds(rawLng, rawLat)) {
    return { lat: rawLng, lng: rawLat, isApproximate: false };
  }

  const base = PUNJAB_DISTRICT_COORDS[house?.district] || { lat: 31.5204, lng: 74.3587 };
  const seedStr = String(house?.dbId || house?.id || '1');
  let hash = 0;
  for (let i = 0; i < seedStr.length; i += 1) {
    hash = ((hash << 5) - hash + seedStr.charCodeAt(i)) | 0;
  }
  const latJitter = ((Math.abs(hash) % 15) - 7) * 0.0012;
  const lngJitter = ((Math.abs(hash >> 4) % 15) - 7) * 0.0012;
  return {
    lat: Number((base.lat + latJitter).toFixed(4)),
    lng: Number((base.lng + lngJitter).toFixed(4)),
    isApproximate: true,
  };
}
