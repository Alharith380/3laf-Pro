import { Module } from '@nestjs/common';
import { AuditService } from './audit.service';
import { AuditController } from './audit.controller';
import { AuditEventHandlers } from './application/handlers/audit-event.handlers';

@Module({
  providers: [AuditService, AuditEventHandlers],
  controllers: [AuditController],
  exports: [AuditService],
})
export class AuditModule {}
