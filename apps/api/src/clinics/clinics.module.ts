import { Logger, Module } from '@nestjs/common';
import { ClinicsController } from './clinics.controller.js';
import { ClinicsService } from './clinics.service.js';
import { ClinicRepository } from './repository/clinic.repository.js';
import { JsonClinicRepository } from './repository/json-clinic.repository.js';
import { PostgresClinicRepository } from './repository/postgres-clinic.repository.js';

@Module({
  controllers: [ClinicsController],
  providers: [
    ClinicsService,
    {
      // DATABASE_URL이 있으면 Postgres(운영), 없으면 저장소의 clinics.json(로컬·테스트)
      provide: ClinicRepository,
      useFactory: (): ClinicRepository => {
        const url = process.env.DATABASE_URL;
        const repo = url ? new PostgresClinicRepository(url) : new JsonClinicRepository();
        new Logger('ClinicRepository').log(`데이터 저장소: ${repo.kind}`);
        return repo;
      },
    },
  ],
  exports: [ClinicRepository, ClinicsService],
})
export class ClinicsModule {}
