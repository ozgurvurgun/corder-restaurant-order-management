import { Injectable } from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import { RestaurantEntity } from '../../platform/domain/restaurant.entity';
import { CategoryEntity } from '../domain/category.entity';
import { CompletedOrderEntity } from '../domain/completed-order.entity';
import { OrderEntity } from '../domain/order.entity';
import { OrderItemEntity } from '../domain/order-item.entity';
import { ProductEntity } from '../domain/product.entity';
import { RestaurantStaffEntity } from '../domain/restaurant-staff.entity';
import {
  ProductSalesReportResponseDto,
  StaffSalesCommissionPolicy,
  StaffSalesReportResponseDto,
} from '../domain/services/staff-sales-commission.policy';
import { BossHierarchyService } from './boss-hierarchy.service';

@Injectable()
export class StaffSalesReportService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly hierarchyService: BossHierarchyService,
  ) {}

  async getForRestaurant(
    restaurantId: string,
    params?: { from?: string; to?: string },
  ): Promise<StaffSalesReportResponseDto> {
    const rest = await this.dataSource.manager.findOne(RestaurantEntity, {
      where: { id: restaurantId },
      select: ['id', 'name', 'commissionBasis'],
    });
    const branchNameById = new Map<string, string>(
      rest ? [[rest.id, rest.name]] : [],
    );
    const basisByBranchId = new Map<string, 'net' | 'gross'>(
      rest ? [[rest.id, rest.commissionBasis === 'gross' ? 'gross' : 'net']] : [],
    );
    return this.buildForBranchIds(
      [restaurantId],
      branchNameById,
      basisByBranchId,
      rest?.commissionBasis === 'gross' ? 'gross' : 'net',
      params,
    );
  }

  async getForBoss(
    bossId: string,
    params?: { branchId?: string; from?: string; to?: string },
  ): Promise<StaffSalesReportResponseDto> {
    const ownedBranches = await this.hierarchyService.loadBossOwnedBranches(bossId);
    const targetBranches =
      params?.branchId && params.branchId !== 'ALL'
        ? ownedBranches.filter((b) => b.id === params.branchId)
        : ownedBranches;
    if (targetBranches.length === 0) {
      return StaffSalesCommissionPolicy.buildReport({
        completedOrders: [],
        staffList: [],
        products: [],
        categories: [],
        defaultBasis: 'net',
      });
    }
    const branchIds = targetBranches.map((b) => b.id);
    const branchNameById = new Map(targetBranches.map((b) => [b.id, b.name]));
    const basisByBranchId = new Map<string, 'net' | 'gross'>(
      targetBranches.map((b) => [b.id, b.commissionBasis === 'gross' ? 'gross' : 'net']),
    );
    const primaryBasis =
      targetBranches.length === 1 && targetBranches[0].commissionBasis === 'gross'
        ? 'gross'
        : 'net';
    return this.buildForBranchIds(
      branchIds,
      branchNameById,
      basisByBranchId,
      primaryBasis,
      params,
    );
  }

  async getProductSalesForRestaurant(
    restaurantId: string,
    params?: { from?: string; to?: string },
  ): Promise<ProductSalesReportResponseDto> {
    const loaded = await this.loadBranchSalesData([restaurantId], params, false);
    return StaffSalesCommissionPolicy.buildProductSalesReport(loaded);
  }

  async getProductSalesForBoss(
    bossId: string,
    params?: { branchId?: string; from?: string; to?: string },
  ): Promise<ProductSalesReportResponseDto> {
    const ownedBranches = await this.hierarchyService.loadBossOwnedBranches(bossId);
    const targetBranches =
      params?.branchId && params.branchId !== 'ALL'
        ? ownedBranches.filter((b) => b.id === params.branchId)
        : ownedBranches;
    if (targetBranches.length === 0) {
      return StaffSalesCommissionPolicy.buildProductSalesReport({
        completedOrders: [],
        products: [],
        categories: [],
      });
    }
    const loaded = await this.loadBranchSalesData(
      targetBranches.map((b) => b.id),
      params,
      false,
    );
    return StaffSalesCommissionPolicy.buildProductSalesReport(loaded);
  }

  private async buildForBranchIds(
    branchIds: string[],
    branchNameById: Map<string, string>,
    basisByBranchId: Map<string, 'net' | 'gross'>,
    defaultBasis: 'net' | 'gross',
    params?: { from?: string; to?: string },
  ): Promise<StaffSalesReportResponseDto> {
    const loaded = await this.loadBranchSalesData(branchIds, params, true);
    return StaffSalesCommissionPolicy.buildReport({
      ...loaded,
      branchNameById,
      basisByBranchId,
      defaultBasis,
      includeInactiveOrZeroStaff: true,
    });
  }

  private async loadBranchSalesData(
    branchIds: string[],
    params?: { from?: string; to?: string },
    includeStaff = true,
  ) {
    const em = this.dataSource.manager;
    const fromDate =
      params?.from && !Number.isNaN(new Date(params.from).getTime())
        ? new Date(params.from)
        : null;
    const toDate =
      params?.to && !Number.isNaN(new Date(params.to).getTime())
        ? new Date(params.to)
        : null;

    const coQb = em
      .createQueryBuilder(CompletedOrderEntity, 'co')
      .select([
        'co.id',
        'co.restaurantId',
        'co.tableName',
        'co.waiter',
        'co.closedBy',
        'co.totalAmount',
        'co.discountAmount',
        'co.netAmount',
        'co.closedAt',
        'co.ordersSnapshot',
      ])
      .where('co.restaurant_id IN (:...branchIds)', { branchIds })
      .orderBy('co.closed_at', 'DESC')
      .take(15000);

    if (fromDate) {
      coQb.andWhere('co.closed_at >= :from', { from: fromDate.toISOString() });
    }
    if (toDate) {
      coQb.andWhere('co.closed_at <= :to', { to: toDate.toISOString() });
    }

    const [completedOrders, staffList, categories, activeOrders] = await Promise.all([
      coQb.getMany(),
      includeStaff
        ? em.find(RestaurantStaffEntity, {
            where: { restaurantId: In(branchIds) },
            order: { createdAt: 'ASC' },
          })
        : Promise.resolve([] as RestaurantStaffEntity[]),
      em.find(CategoryEntity, { where: { restaurantId: In(branchIds) } }),
      em.find(OrderEntity, {
        where: { restaurantId: In(branchIds), status: 'active' },
      }),
    ]);

    const categoryIds = categories.map((c) => c.id);
    const products = categoryIds.length
      ? await em.find(ProductEntity, { where: { categoryId: In(categoryIds) } })
      : [];

    const activeOrderIds = activeOrders.map((o) => o.id);
    const activeItems = activeOrderIds.length
      ? await em.find(OrderItemEntity, { where: { orderId: In(activeOrderIds) } })
      : [];
    const activeOrderItemsByOrderId = new Map<string, OrderItemEntity[]>();
    for (const item of activeItems) {
      const list = activeOrderItemsByOrderId.get(item.orderId) ?? [];
      list.push(item);
      activeOrderItemsByOrderId.set(item.orderId, list);
    }

    return {
      completedOrders,
      staffList,
      products,
      categories,
      activeOrders,
      activeOrderItemsByOrderId,
    };
  }
}

