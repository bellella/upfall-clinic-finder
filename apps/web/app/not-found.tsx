import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="not-found">
      <h1 className="page-title">페이지를 찾을 수 없습니다</h1>
      <p className="lede">주소가 바뀌었거나 없는 지점입니다.</p>
      <p>
        <Link href="/">지점 찾기로 돌아가기</Link>
      </p>
    </div>
  );
}
