import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';
import { MaterialsService } from './materials.service';
import { JwtAuthGuard } from '../../shared/presentation/guards/jwt-auth';
import { AccountStatusGuard } from '../../shared/presentation/guards/account-status';
import { RolesGuard } from '../../shared/presentation/guards/roles';
import { Roles } from '../../shared/presentation/decorators/roles';
import { ValidationPipe } from '../../shared/presentation/pipes/validation';

const ADMIN = ['OWNER', 'OFFICE_MANAGER', 'FINANCE_MANAGER'];
const ALL = [...ADMIN, 'TRADER', 'CRUSHER', 'FARMER', 'MILK_COLLECTOR'];

const materialSchema = z.object({
  name: z.string().min(1),
  unit: z.string().min(1).optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
});
const gradeSchema = z.object({
  name: z.enum(['FIRST', 'SECOND', 'THIRD']),
  cleanliness: z.enum(['NONE', 'CLEAN', 'ACCEPTABLE']).optional(),
});

@Controller('materials')
@UseGuards(JwtAuthGuard, AccountStatusGuard, RolesGuard)
export class MaterialsController {
  constructor(private readonly materials: MaterialsService) {}

  @Get()
  @Roles(...ALL)
  list(@Query('status') status?: string) {
    return this.materials.list(status);
  }


  @Post()
  @Roles('OWNER')
  create(
    @Body(new ValidationPipe(materialSchema)) body: {
      name: string;
      unit?: string;
      status?: 'ACTIVE' | 'INACTIVE';
    },
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.materials.create(body, idempotencyKey);
  }

  @Patch(':id')
  @Roles('OWNER')
  patch(
    @Param('id') id: string,
    @Body(new ValidationPipe(materialSchema.partial())) body: {
      name?: string;
      status?: 'ACTIVE' | 'INACTIVE';
    },
  ) {
    return this.materials.patch(id, body);
  }

  @Post(':id/grades')
  @Roles('OWNER')
  addGrade(
    @Param('id') id: string,
    @Body(new ValidationPipe(gradeSchema)) body: {
      name: 'FIRST' | 'SECOND' | 'THIRD';
      cleanliness?: 'NONE' | 'CLEAN' | 'ACCEPTABLE';
    },
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.materials.addGrade(id, body, idempotencyKey);
  }

  @Patch(':id/grades/:gradeId')
  @Roles('OWNER')
  patchGrade(
    @Param('id') id: string,
    @Param('gradeId') gradeId: string,
    @Body(new ValidationPipe(gradeSchema.partial())) body: {
      name?: 'FIRST' | 'SECOND' | 'THIRD';
      cleanliness?: 'NONE' | 'CLEAN' | 'ACCEPTABLE';
    },
  ) {
    return this.materials.patchGrade(id, gradeId, body);
  }
}
