export const INDIAN_STATES_AND_UTS: readonly string[] = [
  'Andaman and Nicobar Islands',
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chandigarh',
  'Chhattisgarh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jammu and Kashmir',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Ladakh',
  'Lakshadweep',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Puducherry',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
];

const STATE_ABBR_MAP: Record<string, string> = {
  ap: 'Andhra Pradesh',
  ar: 'Arunachal Pradesh',
  as: 'Assam',
  br: 'Bihar',
  cg: 'Chhattisgarh',
  ct: 'Chhattisgarh',
  dl: 'Delhi',
  ga: 'Goa',
  gj: 'Gujarat',
  hr: 'Haryana',
  hp: 'Himachal Pradesh',
  jh: 'Jharkhand',
  jk: 'Jammu and Kashmir',
  ka: 'Karnataka',
  kl: 'Kerala',
  la: 'Ladakh',
  ld: 'Lakshadweep',
  mh: 'Maharashtra',
  ml: 'Meghalaya',
  mn: 'Manipur',
  mp: 'Madhya Pradesh',
  mz: 'Mizoram',
  nl: 'Nagaland',
  od: 'Odisha',
  or: 'Odisha',
  pb: 'Punjab',
  py: 'Puducherry',
  rj: 'Rajasthan',
  sk: 'Sikkim',
  tn: 'Tamil Nadu',
  tamilnadu: 'Tamil Nadu',
  ts: 'Telangana',
  tg: 'Telangana',
  tr: 'Tripura',
  uk: 'Uttarakhand',
  ut: 'Uttarakhand',
  up: 'Uttar Pradesh',
  wb: 'West Bengal',
  an: 'Andaman and Nicobar Islands',
  ch: 'Chandigarh',
};

export function getIndianStateFromPincode(pincode?: string | null): string | null {
  const clean = String(pincode || '').replace(/\D/g, '');
  if (clean.length !== 6) return null;
  const p2 = Number(clean.slice(0, 2));
  const p3 = Number(clean.slice(0, 3));
  if (p2 === 11) return 'Delhi';
  if (p2 === 12 || p2 === 13) return 'Haryana';
  if (p2 === 14 || p2 === 15) return 'Punjab';
  if (p2 === 16) return p3 === 160 ? 'Chandigarh' : 'Punjab';
  if (p2 === 17) return 'Himachal Pradesh';
  if (p2 === 18) return 'Jammu and Kashmir';
  if (p2 === 19) return clean.startsWith('194') ? 'Ladakh' : 'Jammu and Kashmir';
  if (p2 >= 20 && p2 <= 28) {
    if (p3 >= 244 && p3 <= 263 && (clean.startsWith('246') || clean.startsWith('247') || clean.startsWith('248') || clean.startsWith('249') || clean.startsWith('262') || clean.startsWith('263'))) {
      return 'Uttarakhand';
    }
    return 'Uttar Pradesh';
  }
  if (p2 >= 30 && p2 <= 34) return 'Rajasthan';
  if (p2 >= 36 && p2 <= 39) return 'Gujarat';
  if (p2 === 40) return clean.startsWith('403') ? 'Goa' : 'Maharashtra';
  if (p2 >= 41 && p2 <= 44) return 'Maharashtra';
  if (p2 >= 45 && p2 <= 48) return 'Madhya Pradesh';
  if (p2 === 49) return 'Chhattisgarh';
  if (p2 === 50) return 'Telangana';
  if (p2 >= 51 && p2 <= 53) return 'Andhra Pradesh';
  if (p2 >= 56 && p2 <= 59) return 'Karnataka';
  if (p2 >= 60 && p2 <= 64) {
    if (clean.startsWith('605')) return 'Puducherry';
    return 'Tamil Nadu';
  }
  if (p2 >= 67 && p2 <= 69) return 'Kerala';
  if (p2 >= 70 && p2 <= 74) {
    if (clean.startsWith('737')) return 'Sikkim';
    if (clean.startsWith('744')) return 'Andaman and Nicobar Islands';
    return 'West Bengal';
  }
  if (p2 >= 75 && p2 <= 77) return 'Odisha';
  if (p2 === 78) return 'Assam';
  if (p2 === 79) return 'Meghalaya';
  if (p2 >= 80 && p2 <= 85) {
    if (p3 >= 814 && p3 <= 835) return 'Jharkhand';
    return 'Bihar';
  }
  return null;
}

/**
 * Normalizes Indian state inputs and repairs obvious two-letter code / US-autofill collisions
 * (such as "TN" expanding to "Tennessee" on a Tamil Nadu PIN code) for display & storage.
 */
export function normalizeIndianState(rawState?: string | null, pincode?: string | null): string {
  const trimmed = String(rawState || '').trim();
  const compact = trimmed.toLowerCase().replace(/[^a-z]/g, '');
  if (compact && STATE_ABBR_MAP[compact]) {
    return STATE_ABBR_MAP[compact];
  }
  const pinState = getIndianStateFromPincode(pincode);
  if (compact === 'tennessee' && pinState === 'Tamil Nadu') {
    return 'Tamil Nadu';
  }
  const exactMatch = INDIAN_STATES_AND_UTS.find((s) => s.toLowerCase() === trimmed.toLowerCase());
  return exactMatch || trimmed;
}

export function maskPhoneNumber(phone?: string | null): string {
  const raw = String(phone || '').trim();
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 6) return raw;
  const last4 = digits.slice(-4);
  const first2 = digits.length >= 10 ? digits.slice(-10, -8) : digits.slice(0, 2);
  return `+91 ${first2}••••${last4}`;
}
