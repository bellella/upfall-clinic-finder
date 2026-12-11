import { dataset, type ClinicDataset } from '@upfall/core';
import { ClinicRepository } from './clinic.repository.js';

export class JsonClinicRepository extends ClinicRepository {
  readonly kind = 'json' as const;

  load(): Promise<ClinicDataset> {
    return Promise.resolve(dataset);
  }
}
