import {
  Controller,
  Get,
  Header,
  Param,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Response } from 'express';
import { ReportsService } from './reports.service';
import { JwtAuthGuard } from '../../shared/presentation/guards/jwt-auth';
import { AccountStatusGuard } from '../../shared/presentation/guards/account-status';
import { RolesGuard } from '../../shared/presentation/guards/roles';
import { Roles } from '../../shared/presentation/decorators/roles';

const ADMIN = ['OWNER', 'OFFICE_MANAGER', 'FINANCE_MANAGER'];

interface RangeQuery {
  from?: string;
  to?: string;
  groupBy?: string;
}

@Controller('reports')
@UseGuards(JwtAuthGuard, AccountStatusGuard, RolesGuard)
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('dashboard')
  @Roles(...ADMIN)
  dashboard() {
    return this.reports.dashboard();
  }


  @Get(':name')
  @Roles(...ADMIN)
  financial(@Param('name') name: string, @Query() query: RangeQuery) {
    return this.reports.financial(name, query);
  }

  @Get(':name/export')
  @Roles(...ADMIN)
  @Header('content-type', 'text/csv; charset=utf-8')
  async export(
    @Param('name') name: string,
    @Query() query: RangeQuery,
    @Res() res: Response,
  ): Promise<void> {
    const csv = await this.reports.exportCsv(name, query);
    res.setHeader('content-disposition', `attachment; filename="${name}.csv"`);
    res.send(csv);
  }
}
