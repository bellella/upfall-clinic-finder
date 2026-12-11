import { clinicSummary } from './format.js';
import type { Clinic } from './types.js';

/**
 * schema.org MedicalSpecialty 열거값과 정확히 대응하는 진료과만 매핑한다.
 * 대응값이 없는 진료과(예: 내과)는 억지로 다른 값에 끼워 맞추지 않고 텍스트로 둔다.
 */
const SPECIALTY_ENUM: Record<string, string> = {
  피부과: 'https://schema.org/Dermatology',
  치과: 'https://schema.org/Dentistry',
};

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

/** 화면에 표시하는 필드(이름·설명·주소·좌표·운영시간·진료과·주차·URL)만 넣는다. */
export function buildMedicalClinicJsonLd(clinic: Clinic, pageUrl: string) {
  const h = clinic.openingHours;
  const hours = [
    h.weekdays && {
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: WEEKDAYS,
      opens: h.weekdays.opens,
      closes: h.weekdays.closes,
    },
    h.saturday && {
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: 'Saturday',
      opens: h.saturday.opens,
      closes: h.saturday.closes,
    },
    h.sunday && {
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: 'Sunday',
      opens: h.sunday.opens,
      closes: h.sunday.closes,
    },
  ].filter(Boolean);

  return {
    '@context': 'https://schema.org',
    '@type': 'MedicalClinic',
    '@id': `${pageUrl}#clinic`,
    identifier: clinic.id,
    name: clinic.name,
    description: clinicSummary(clinic),
    url: pageUrl,
    address: {
      '@type': 'PostalAddress',
      addressCountry: clinic.address.country,
      addressRegion: clinic.address.city,
      addressLocality: clinic.address.district,
      streetAddress: clinic.address.display,
    },
    geo: {
      '@type': 'GeoCoordinates',
      latitude: clinic.latitude,
      longitude: clinic.longitude,
    },
    openingHoursSpecification: hours,
    medicalSpecialty: SPECIALTY_ENUM[clinic.specialty] ?? clinic.specialty,
    amenityFeature: [
      {
        '@type': 'LocationFeatureSpecification',
        name: '주차',
        value: clinic.parking,
      },
    ],
  };
}
