export * from './types.js';
export { dataset, clinics, presets, specialties, dataVersion, findClinic, findPreset } from './data.js';
export {
  datasetSchema,
  parseDataset,
  computeDataVersion,
  deriveSpecialties,
  findClinicIn,
  findPresetIn,
} from './dataset.js';
export { haversineKm, EARTH_RADIUS_KM } from './geo.js';
export {
  searchClinics,
  isOpenOnSaturday,
  RADIUS_OPTIONS_KM,
  DEFAULT_RADIUS_KM,
  type RadiusKm,
  type SearchCriteria,
  type SearchHit,
} from './search.js';
export {
  parseSearchQuery,
  toSearchCriteria,
  SEARCH_QUERY_KEYS,
  type SearchQuery,
  type SearchOrigin,
  type ValidationIssue,
  type ParseSearchQueryResult,
  type QueryContext,
} from './query.js';
export * from './format.js';
export { buildMedicalClinicJsonLd } from './jsonld.js';
