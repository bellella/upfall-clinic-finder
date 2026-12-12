'use client';

import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import type { Map as LeafletMap, LayerGroup } from 'leaflet';

/**
 * 검색 결과 지도 (선택 기능). 목록이 주 정보이고 지도는 보조다.
 * - 지도는 브라우저에서만 그린다. 서버 HTML(검색엔진·AI가 읽는 내용)에는 영향이 없다.
 * - 번호는 목록 순서(가까운 순)와 같다.
 * - 타일은 OpenStreetMap(키 불필요). 흑백 디자인에 맞춰 회색조로 표시한다.
 */

export interface MapPoint {
  id: string;
  slug: string;
  name: string;
  latitude: number;
  longitude: number;
  distanceKm?: number;
}

interface Props {
  points: MapPoint[];
  origin: { label: string; latitude: number; longitude: number } | null;
  radiusKm: number | null;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function ResultsMap({ points, origin, radiusKm }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const layer = useRef<LayerGroup | null>(null);
  const leaflet = useRef<typeof import('leaflet') | null>(null);
  const latest = useRef<Props>({ points, origin, radiusKm });
  latest.current = { points, origin, radiusKm };

  function draw() {
    const L = leaflet.current;
    const m = map.current;
    const g = layer.current;
    if (!L || !m || !g) return;
    const { points, origin, radiusKm } = latest.current;
    g.clearLayers();
    const bounds = L.latLngBounds([]);

    if (origin) {
      const center = L.latLng(origin.latitude, origin.longitude);
      L.marker(center, {
        icon: L.divIcon({ className: 'map-origin', html: '<span></span>', iconSize: [18, 18] }),
        title: `기준 위치: ${origin.label}`,
        alt: `기준 위치: ${origin.label}`,
        keyboard: false,
      }).addTo(g);
      bounds.extend(center);
      if (radiusKm) {
        L.circle(center, {
          radius: radiusKm * 1000,
          color: '#000',
          weight: 1.5,
          dashArray: '6 6',
          fillColor: '#000',
          fillOpacity: 0.04,
          interactive: false,
        }).addTo(g);
        // circle.getBounds()는 지도에 화면 위치가 정해진 뒤에만 동작한다. 첫 그리기에서도 되도록 좌표로 계산한다.
        bounds.extend(center.toBounds(radiusKm * 2000));
      }
    }

    points.forEach((p, i) => {
      const pos = L.latLng(p.latitude, p.longitude);
      const distance = p.distanceKm !== undefined ? ` · ${p.distanceKm.toFixed(2)}km` : '';
      L.marker(pos, {
        icon: L.divIcon({ className: 'map-pin', html: `<span>${i + 1}</span>`, iconSize: [26, 26] }),
        title: `${i + 1}. ${p.name}${distance}`,
        alt: `${i + 1}. ${p.name}`,
        // 같은 링크가 아래 목록에 있으므로 마커는 키보드 초점 대상에서 뺀다.
        // (전체 보기에서 마커가 겹쳐 터치 영역이 겹치는 문제도 함께 피한다)
        keyboard: false,
        zIndexOffset: (points.length - i) * 100, // 겹치면 가까운 지점이 위로
      })
        .bindPopup(`<a href="/clinics/${esc(p.slug)}">${esc(p.name)}</a>${esc(distance)}`)
        .addTo(g);
      bounds.extend(pos);
    });

    if (bounds.isValid()) m.fitBounds(bounds, { padding: [24, 24], maxZoom: 15, animate: false });
  }

  // 지도는 한 번만 만든다. leaflet은 window가 필요해서 브라우저에서 불러온다.
  useEffect(() => {
    let cancelled = false;
    void import('leaflet').then((L) => {
      if (cancelled || !el.current || map.current) return;
      leaflet.current = L;
      const m = L.map(el.current, { scrollWheelZoom: false, attributionControl: true });
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).addTo(m);
      map.current = m;
      layer.current = L.layerGroup().addTo(m);
      draw();
    });
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 결과가 바뀌면 표시만 다시 그린다
  useEffect(() => {
    draw();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [points, origin, radiusKm]);

  return (
    <figure className="results-map">
      <div ref={el} className="results-map-canvas" role="region" aria-label="검색 결과 지도" />
      <figcaption className="muted">
        지도의 번호는 아래 목록 순서와 같습니다.{origin ? ' 점선 원은 검색 반경입니다.' : ''}
      </figcaption>
    </figure>
  );
}
