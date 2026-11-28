import { Controller, Get } from '@nestjs/common';
import { Public } from './shared/presentation/decorators/public';

@Controller('health')
export class HealthController {
  @Public()
  @Get()
  check() {
    return { status: 'ok' };
  }
}
