import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { StaffSalesReportService } from '../application/staff-sales-report.service';
import { RestaurantJwtGuard } from '../infrastructure/restaurant-jwt.guard';
import {
  PanelRootGuard,
  RequirePermissions,
} from '../infrastructure/panel-root.guard';
import { RestaurantId } from '../infrastructure/restaurant-id.decorator';

@Controller('restaurant/reports')
@UseGuards(RestaurantJwtGuard, PanelRootGuard)
export class ReportsController {
  constructor(private readonly staffSalesReport: StaffSalesReportService) {}

  @Get('staff-sales')
  @RequirePermissions('reports.view_staff_performance', 'reports.view_financial')
  getStaffSales(
    @RestaurantId() restaurantId: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.staffSalesReport.getForRestaurant(restaurantId, { from, to });
  }

  @Get('product-sales')
  @RequirePermissions(
    'reports.view_operational',
    'reports.view_financial',
    'reports.view_staff_performance',
  )
  getProductSales(
    @RestaurantId() restaurantId: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.staffSalesReport.getProductSalesForRestaurant(restaurantId, {
      from,
      to,
    });
  }
}

