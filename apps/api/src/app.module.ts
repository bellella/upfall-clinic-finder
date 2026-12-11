import { Module } from '@nestjs/common';
import { ClinicsModule } from './clinics/clinics.module.js';
import { HealthController } from './health/health.controller.js';

@Module({
  imports: [ClinicsModule],
  controllers: [HealthController],
})
export class AppModule {}
