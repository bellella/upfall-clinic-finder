import { describe, expect, it } from 'vitest';
import { dataset } from '../src/index.js';
import { parseDataset } from '../src/dataset.js';

/**
 * 과제는 상세에 안내 FAQ 3개를 요구한다. API는 DB에서 읽은 데이터도 parseDataset으로 검사하므로,
 * FAQ가 3개가 아닌 지점이 하나라도 있으면 검사 실패로 모든 응답이 500이 된다.
 * 그래서 운영 DB 변경(db:change)은 같은 트랜잭션에서 FAQ 개수를 검사해 이런 변경을 막는다.
 */
describe('FAQ 개수 규칙 (지점마다 3개)', () => {
  const withFaqCount = (n: number) => {
    const copy = structuredClone(dataset);
    const base = copy.clinics[1].faq;
    copy.clinics[1].faq = Array.from({ length: n }, (_, i) => base[i % base.length]);
    return copy;
  };

  it('원본 데이터는 모든 지점이 3개라 통과한다', () => {
    expect(() => parseDataset(structuredClone(dataset))).not.toThrow();
  });

  it.each([0, 2, 4])('FAQ가 %i개인 지점이 있으면 거부한다', (n) => {
    expect(() => parseDataset(withFaqCount(n))).toThrow();
  });
});
