'use client';

/** 서버 렌더링 중 API 호출이 실패했을 때 (HTTP 500). */
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="error-page">
      <h1 className="page-title">지점 정보를 불러오지 못했습니다</h1>
      <p className="lede">지점 정보 서버가 일시적으로 응답하지 않습니다. 잠시 후 다시 시도해 주세요.</p>
      <button type="button" className="button" onClick={() => reset()}>
        다시 시도
      </button>
    </div>
  );
}
