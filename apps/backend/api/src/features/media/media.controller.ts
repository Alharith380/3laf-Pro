import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';
import { MediaService } from './media.service';
import { CurrentUser } from '../../shared/presentation/decorators/current-user';
import { AuthUser } from '../../shared/presentation/guards/jwt-auth';
import { JwtAuthGuard } from '../../shared/presentation/guards/jwt-auth';
import { AccountStatusGuard } from '../../shared/presentation/guards/account-status';
import { RolesGuard } from '../../shared/presentation/guards/roles';
import { PartyScopeGuard } from '../../shared/presentation/guards/party-scope';
import { Roles } from '../../shared/presentation/decorators/roles';
import { ValidationPipe } from '../../shared/presentation/pipes/validation';

const ALL = [
  'OWNER',
  'OFFICE_MANAGER',
  'FINANCE_MANAGER',
  'TRADER',
  'CRUSHER',
  'FARMER',
  'MILK_COLLECTOR',
];

const uploadSchema = z.object({
  url: z.string().min(1).max(2048).optional(),
  fileName: z.string().min(1).max(255).optional(),
  contentBase64: z.string().min(1).optional(),
});

@Controller('media')
@UseGuards(JwtAuthGuard, AccountStatusGuard, RolesGuard, PartyScopeGuard)
export class MediaController {
  constructor(private readonly media: MediaService) {}

  @Post()
  @Roles(...ALL)
  upload(
    @CurrentUser() user: AuthUser,
    @Body(new ValidationPipe(uploadSchema)) body: {
      url?: string;
      fileName?: string;
      contentBase64?: string;
    },
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.media.upload(body, user.id, idempotencyKey);
  }

  @Get(':id')
  @Roles(...ALL)
  get(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.media.get(id, user.id, user.role);
  }
}
