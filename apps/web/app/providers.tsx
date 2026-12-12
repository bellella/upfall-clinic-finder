'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';

/**
 * 브라우저 쪽 서버 데이터 캐시(TanStack Query).
 * 루트 레이아웃에 두어 페이지를 옮겨 다녀도 캐시가 유지된다. 상세에 갔다가 뒤로 오면
 * 검색 화면이 새로 만들어져도 같은 조건의 결과를 첫 렌더링부터 캐시에서 보여 준다.
 */
export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 5 * 60 * 1000, // 5분 안에는 다시 받지 않는다 (지점 정보는 자주 바뀌지 않음)
            gcTime: 30 * 60 * 1000,
            retry: false, // 실패하면 바로 오류와 "다시 시도"를 보여 준다 (S8)
            refetchOnWindowFocus: false,
          },
        },
      }),
  );
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
