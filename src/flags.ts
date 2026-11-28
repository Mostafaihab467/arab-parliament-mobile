import type { ImageSourcePropType } from 'react-native';

const flags: Record<string, ImageSourcePropType> = {
  AE: require('../assets/flags/ae.png'),
  BH: require('../assets/flags/bh.png'),
  DJ: require('../assets/flags/dj.png'),
  DZ: require('../assets/flags/dz.png'),
  EG: require('../assets/flags/eg.png'),
  IQ: require('../assets/flags/iq.png'),
  JO: require('../assets/flags/jo.png'),
  KM: require('../assets/flags/km.png'),
  KW: require('../assets/flags/kw.png'),
  LB: require('../assets/flags/lb.png'),
  LY: require('../assets/flags/ly.png'),
  MA: require('../assets/flags/ma.png'),
  MR: require('../assets/flags/mr.png'),
  OM: require('../assets/flags/om.png'),
  PS: require('../assets/flags/ps.png'),
  QA: require('../assets/flags/qa.png'),
  SA: require('../assets/flags/sa.png'),
  SD: require('../assets/flags/sd.png'),
  SO: require('../assets/flags/so.png'),
  SY: require('../assets/flags/sy.png'),
  TN: require('../assets/flags/tn.png'),
  YE: require('../assets/flags/ye.png'),
};

export function flagSource(iso2?: string | null): ImageSourcePropType | null {
  const code = (iso2 ?? '').trim().toUpperCase();
  return flags[code] ?? null;
}
