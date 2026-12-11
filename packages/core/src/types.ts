export interface TimeRange {
  /** "HH:MM" (Asia/Seoul) */
  opens: string;
  closes: string;
}

export interface OpeningHours {
  /** 월요일~금요일 공통 시간. null이면 평일 휴무 */
  weekdays: TimeRange | null;
  saturday: TimeRange | null;
  sunday: TimeRange | null;
}

export interface ClinicAddress {
  country: string;
  city: string;
  district: string;
  display: string;
}

export interface Faq {
  question: string;
  answer: string;
}

export interface Clinic {
  id: string;
  slug: string;
  name: string;
  address: ClinicAddress;
  latitude: number;
  longitude: number;
  specialty: string;
  openingHours: OpeningHours;
  parking: boolean;
  source: string;
  updatedAt: string;
  faq: Faq[];
}

export interface Preset {
  id: string;
  label: string;
  latitude: number;
  longitude: number;
}

export interface ClinicDataset {
  version: string;
  notice: string;
  timezone: string;
  presets: Preset[];
  clinics: Clinic[];
}

export interface Coordinates {
  latitude: number;
  longitude: number;
}
