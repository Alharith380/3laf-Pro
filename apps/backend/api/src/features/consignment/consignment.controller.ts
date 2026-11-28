import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';
import { ConsignmentService } from './consignment.service';
import { FarmerService } from '../farmer';
import { JwtAuthGuard } from '../../shared/presentation/guards/jwt-auth';
import { AccountStatusGuard } from '../../shared/presentation/guards/account-status';
import { RolesGuard } from '../../shared/presentation/guards/roles';
import { Roles } from '../../shared/presentation/decorators/roles';
import { CurrentUser } from '../../shared/presentation/decorators/current-user';
import { AuthUser } from '../../shared/presentation/guards/jwt-auth';
import { ValidationPipe } from '../../shared/presentation/pipes/validation';

const intakeSchema = z.object({
  materialId: z.string().min(1),
  gradeId: z.string().min(1),
  weightKg: z.number().int().positive(),
  dropPointId: z.string().optional(),
});

const ADMIN = ['OWNER', 'OFFICE_MANAGER', 'FINANCE_MANAGER'];

@Controller('consignments')
@UseGuards(JwtAuthGuard, AccountStatusGuard, RolesGuard)
export class ConsignmentController {
  constructor(
    private readonly consignments: ConsignmentService,
    private readonly farmers: FarmerService,
  ) {}

  @Get()
  @Roles(...ADMIN, 'FARMER')
  list(@Query('status') status?: string) {
    return this.consignments.list({ status });
  }

  @Post()
  @Roles('FARMER')
  async intake(
    @CurrentUser() user: AuthUser,
    @Body(new ValidationPipe(intakeSchema))
    body: {
      materialId: string;
      gradeId: string;
      weightKg: number;
      dropPointId?: string;
    },
  ) {
    const { id: farmerId } = await this.farmers.byUserId(user.id);
    return this.consignments.intake({ ...body, farmerId }, user.id);
  }

  @Post(':id/list')
  @Roles('OFFICE_MANAGER')
  listForSale(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.consignments.listForSale(id, user.id);
  }

  @Get(':id')
  @Roles(...ADMIN, 'FARMER')
  get(@Param('id') id: string) {
    return this.consignments.getById(id);
  }

  @Post(':id/settle')
  @Roles('FINANCE_MANAGER')
  settle(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.consignments.settle(id, user.id);
  }
}
