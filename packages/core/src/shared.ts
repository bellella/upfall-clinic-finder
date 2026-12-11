/**
 * 데이터를 포함하지 않는 진입점(@upfall/core/shared).
 * 웹은 이것만 import한다. 지점 데이터는 런타임에 API에서 받으므로 웹 번들에 clinics.json이 들어가지 않는다.
 */
export * from './types.js';
export * from './format.js';
export { buildMedicalClinicJsonLd } from './jsonld.js';
export { haversineKm, EARTH_RADIUS_KM } from './geo.js';
export { RADIUS_OPTIONS_KM, DEFAULT_RADIUS_KM, type RadiusKm } from './constants.js';
