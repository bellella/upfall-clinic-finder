import { describe, expect, it } from 'vitest';
import { buildMedicalClinicJsonLd, clinics, formatRange } from '../src/index.js';

describe('MedicalClinic JSON-LD는 원본 데이터와 일치', () => {
  for (const c of clinics) {
    it(c.id, () => {
      const url = `https://example.com/clinics/${c.slug}`;
      const ld = buildMedicalClinicJsonLd(c, url);
      expect(ld['@type']).toBe('MedicalClinic');
      expect(ld.name).toBe(c.name);
      expect(ld.url).toBe(url);
      expect(ld.address.streetAddress).toBe(c.address.display);
      expect(ld.geo).toMatchObject({
        latitude: c.latitude,
        longitude: c.longitude,
      });
      const weekday = ld.openingHoursSpecification.find((s) => Array.isArray(s && s.dayOfWeek));
      expect(weekday && `${weekday.opens}-${weekday.closes}`).toBe(formatRange(c.openingHours.weekdays));
      const sat = ld.openingHoursSpecification.find((s) => s && s.dayOfWeek === 'Saturday');
      expect(Boolean(sat)).toBe(c.openingHours.saturday !== null);
      expect(ld.knowsAbout).toBe(c.specialty);
      // 내과는 schema.org 열거값이 없으므로 medicalSpecialty를 넣지 않는다
      if (c.specialty === '내과') expect(ld).not.toHaveProperty('medicalSpecialty');
    });
  }
});
