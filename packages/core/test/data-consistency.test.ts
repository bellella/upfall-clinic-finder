import { describe, expect, it } from 'vitest';
import { clinics, formatRange } from '../src/index.js';

/**
 * FAQ 답변은 원본 데이터의 문장이라 운영시간·주차 값과 따로 존재한다.
 * 한쪽만 고치면 화면에 서로 다른 정보가 나가므로, 값과 FAQ 문장이 맞는지 검사한다.
 */
describe('원본 데이터 내부 일관성 (운영시간·주차 ↔ FAQ)', () => {
  for (const c of clinics) {
    it(c.id, () => {
      const [weekdayFaq, saturdayFaq, parkingFaq] = c.faq;
      expect(weekdayFaq.answer).toContain(formatRange(c.openingHours.weekdays));
      if (c.openingHours.saturday) {
        expect(saturdayFaq.answer).toContain(formatRange(c.openingHours.saturday));
      } else {
        expect(saturdayFaq.answer).toContain('운영하지 않습니다');
      }
      expect(parkingFaq.answer).toBe(c.parking ? '주차가 가능합니다.' : '전용 주차 공간이 없습니다.');
    });
  }
});
