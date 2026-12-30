import { CategoryEntity } from '../category.entity';
import { CompletedOrderEntity } from '../completed-order.entity';
import { OrderEntity } from '../order.entity';
import { OrderItemEntity } from '../order-item.entity';
import { ProductEntity } from '../product.entity';
import { RestaurantStaffEntity } from '../restaurant-staff.entity';
import { formatTitleCase } from '../../../common/text/text-normalizer';
import { fromMinorUnits, toMinorUnits } from '../../../common/money/minor-units';
import { OrderStatusPolicy } from './order-status.policy';

export type CommissionRuleSource =
  | 'disabled'
  | 'product_fixed'
  | 'product_rate'
  | 'category_rate'
  | 'staff_rate'
  | 'none';

export interface StaffSoldProductBreakdownDto {
  productId: string | null;
  productName: string;
  categoryId: string | null;
  categoryName: string;
  quantity: number;
  unitPriceAvg: number;
  grossSales: number;
  discountShare: number;
  netSales: number;
  commissionAmount: number;
  ruleSource: CommissionRuleSource;
  ruleValue: number;
}

export interface StaffSoldCategoryBreakdownDto {
  categoryId: string | null;
  categoryName: string;
  quantity: number;
  grossSales: number;
  netSales: number;
  commissionAmount: number;
}

export interface StaffSalesReportRowDto {
  staffKey: string;
  staffId: string | null;
  staffName: string;
  role: string | null;
  branchId: string;
  branchName: string;
  commissionEnabled: boolean;
  commissionRate: number;
  ordersCount: number;
  checksCount: number;
  itemsSoldCount: number;
  grossSales: number;
  discountShare: number;
  netSales: number;
  commissionTotal: number;
  cancelledCount: number;
  cancelledAmount: number;
  openOrdersItemsCount: number;
  openOrdersAmount: number;
  productsSold: StaffSoldProductBreakdownDto[];
  categoriesSold: StaffSoldCategoryBreakdownDto[];
}

export interface StaffSalesReportResponseDto {
  commissionBasis: 'net' | 'gross';
  summary: {
    staffCount: number;
    ordersCount: number;
    checksCount: number;
    itemsSoldCount: number;
    totalGrossSales: number;
    totalDiscount: number;
    totalNetSales: number;
    totalCommission: number;
    totalCancelledCount: number;
    totalCancelledAmount: number;
  };
  staff: StaffSalesReportRowDto[];
}

export interface ProductSalesSummaryItemDto {
  productId: string | null;
  productName: string;
  categoryId: string | null;
  categoryName: string;
  quantity: number;
  unitPriceAvg: number;
  grossSales: number;
  discountShare: number;
  netSales: number;
  revenueSharePct: number;
  cancelledCount: number;
  cancelledAmount: number;
  openOrdersCount: number;
  openOrdersAmount: number;
}

export interface CategorySalesSummaryItemDto {
  categoryId: string | null;
  categoryName: string;
  productCount: number;
  quantity: number;
  grossSales: number;
  discountShare: number;
  netSales: number;
  revenueSharePct: number;
  cancelledCount: number;
  cancelledAmount: number;
}

export interface ProductSalesReportResponseDto {
  summary: {
    checksCount: number;
    productVarietyCount: number;
    totalQuantitySold: number;
    totalGrossSales: number;
    totalDiscount: number;
    totalNetSales: number;
    totalCancelledCount: number;
    totalCancelledAmount: number;
    openOrdersItemsCount: number;
    openOrdersAmount: number;
  };
  categories: CategorySalesSummaryItemDto[];
  products: ProductSalesSummaryItemDto[];
}

export interface BuildProductSalesReportInput {
  completedOrders: CompletedOrderEntity[];
  products: ProductEntity[];
  categories: CategoryEntity[];
  activeOrders?: OrderEntity[];
  activeOrderItemsByOrderId?: Map<string, OrderItemEntity[]>;
}

interface SnapshotItemLike {
  id?: string;
  productId?: string;
  productName?: string;
  price?: number;
  quantity?: number;
  status?: string;
  cancelledBy?: string;
}

interface SnapshotOrderLike {
  id?: string;
  userId?: string;
  userName?: string;
  items?: SnapshotItemLike[];
}

interface MutableProductBucket {
  productId: string | null;
  productName: string;
  categoryId: string | null;
  categoryName: string;
  quantity: number;
  grossMinor: number;
  discountMinor: number;
  netMinor: number;
  commissionMinor: number;
  ruleSource: CommissionRuleSource;
  ruleValue: number;
}

interface MutableCategoryBucket {
  categoryId: string | null;
  categoryName: string;
  quantity: number;
  grossMinor: number;
  netMinor: number;
  commissionMinor: number;
}

interface MutableStaffBucket {
  staffKey: string;
  staffId: string | null;
  staffName: string;
  role: string | null;
  branchId: string;
  branchName: string;
  commissionEnabled: boolean;
  commissionRate: number;
  orderIds: Set<string>;
  checkIds: Set<string>;
  itemsSoldCount: number;
  grossMinor: number;
  discountMinor: number;
  netMinor: number;
  commissionMinor: number;
  cancelledCount: number;
  cancelledMinor: number;
  openOrdersItemsCount: number;
  openOrdersMinor: number;
  products: Map<string, MutableProductBucket>;
  categories: Map<string, MutableCategoryBucket>;
}

interface BillableSnapshotLine {
  orderKey: string;
  sellerId: string | null;
  sellerName: string;
  productId: string | null;
  productName: string;
  quantity: number;
  grossMinor: number;
  discountMinor: number;
  netMinor: number;
}

export interface BuildStaffSalesReportInput {
  completedOrders: CompletedOrderEntity[];
  staffList: RestaurantStaffEntity[];
  products: ProductEntity[];
  categories: CategoryEntity[];
  activeOrders?: OrderEntity[];
  activeOrderItemsByOrderId?: Map<string, OrderItemEntity[]>;
  branchNameById?: Map<string, string>;
  basisByBranchId?: Map<string, 'net' | 'gross'>;
  defaultBasis?: 'net' | 'gross';
  includeInactiveOrZeroStaff?: boolean;
}

function normalizeNameKey(raw: string | null | undefined): string {
  return (raw || '').trim().toLocaleLowerCase('tr-TR');
}

function formatDisplayPersonName(raw: string | null | undefined): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return 'Personel';
  return formatTitleCase(trimmed, 'tr') || trimmed;
}

function allocateDiscountProportionally(
  lines: BillableSnapshotLine[],
  totalDiscountMinor: number,
): void {
  if (totalDiscountMinor <= 0 || lines.length === 0) return;
  const totalGrossMinor = lines.reduce((sum, l) => sum + l.grossMinor, 0);
  if (totalGrossMinor <= 0) return;

  const clampedDiscount = Math.min(totalDiscountMinor, totalGrossMinor);
  const remainders: Array<{ index: number; remainder: number }> = [];
  let assigned = 0;

  for (let i = 0; i < lines.length; i++) {
    const gross = lines[i].grossMinor;
    if (gross <= 0) continue;
    const exact = (clampedDiscount * gross) / totalGrossMinor;
    const floorVal = Math.min(gross, Math.floor(exact));
    lines[i].discountMinor = floorVal;
    assigned += floorVal;
    remainders.push({ index: i, remainder: exact - floorVal });
  }

  let left = clampedDiscount - assigned;
  remainders.sort((a, b) => b.remainder - a.remainder);
  for (const r of remainders) {
    if (left <= 0) break;
    const line = lines[r.index];
    if (line.discountMinor < line.grossMinor) {
      line.discountMinor += 1;
      left -= 1;
    }
  }

  for (const line of lines) {
    line.netMinor = Math.max(0, line.grossMinor - line.discountMinor);
  }
}

export class StaffSalesCommissionPolicy {
  static buildReport(input: BuildStaffSalesReportInput): StaffSalesReportResponseDto {
    const defaultBasis = input.defaultBasis === 'gross' ? 'gross' : 'net';
    const branchNameById = input.branchNameById ?? new Map<string, string>();
    const basisByBranchId = input.basisByBranchId ?? new Map<string, 'net' | 'gross'>();

    const categoryById = new Map<string, CategoryEntity>();
    for (const c of input.categories) {
      categoryById.set(c.id, c);
    }

    const productById = new Map<string, ProductEntity>();
    const productByBranchAndName = new Map<string, ProductEntity>();
    for (const p of input.products) {
      productById.set(p.id, p);
      const branchId = p.category?.restaurantId ?? categoryById.get(p.categoryId)?.restaurantId ?? '';
      const nameKey = normalizeNameKey(p.name);
      if (nameKey) {
        productByBranchAndName.set(`${branchId}:${nameKey}`, p);
      }
    }

    const staffById = new Map<string, RestaurantStaffEntity>();
    const staffByBranchAndName = new Map<string, RestaurantStaffEntity>();
    for (const s of input.staffList) {
      staffById.set(s.id, s);
      const nk = normalizeNameKey(s.name);
      if (nk) {
        staffByBranchAndName.set(`${s.restaurantId}:${nk}`, s);
      }
    }

    const buckets = new Map<string, MutableStaffBucket>();

    const ensureStaffBucket = (
      branchId: string,
      sellerId: string | null,
      sellerName: string,
    ): { bucket: MutableStaffBucket; staffEntity: RestaurantStaffEntity | null } => {
      const cleanedId = sellerId?.trim() || null;
      const byId = cleanedId ? staffById.get(cleanedId) ?? null : null;
      const matchedStaff =
        byId && byId.restaurantId === branchId
          ? byId
          : staffByBranchAndName.get(`${branchId}:${normalizeNameKey(sellerName)}`) ?? null;

      const resolvedName = matchedStaff
        ? formatDisplayPersonName(matchedStaff.name)
        : formatDisplayPersonName(sellerName);
      const staffKey = matchedStaff
        ? `staff:${matchedStaff.id}`
        : `actor:${branchId}:${normalizeNameKey(resolvedName) || 'personel'}`;

      let bucket = buckets.get(staffKey);
      if (!bucket) {
        bucket = {
          staffKey,
          staffId: matchedStaff?.id ?? null,
          staffName: resolvedName,
          role: matchedStaff?.role ?? null,
          branchId,
          branchName: branchNameById.get(branchId) ?? '',
          commissionEnabled: matchedStaff ? matchedStaff.commissionEnabled !== false : false,
          commissionRate: matchedStaff ? Number(matchedStaff.commissionRate ?? 0) : 0,
          orderIds: new Set<string>(),
          checkIds: new Set<string>(),
          itemsSoldCount: 0,
          grossMinor: 0,
          discountMinor: 0,
          netMinor: 0,
          commissionMinor: 0,
          cancelledCount: 0,
          cancelledMinor: 0,
          openOrdersItemsCount: 0,
          openOrdersMinor: 0,
          products: new Map<string, MutableProductBucket>(),
          categories: new Map<string, MutableCategoryBucket>(),
        };
        buckets.set(staffKey, bucket);
      }
      return { bucket, staffEntity: matchedStaff };
    };

    if (input.includeInactiveOrZeroStaff !== false) {
      for (const s of input.staffList) {
        if (!s.isActive) continue;
        ensureStaffBucket(s.restaurantId, s.id, s.name);
      }
    }

    const totalCheckIds = new Set<string>();
    const totalOrderIds = new Set<string>();

    for (const co of input.completedOrders) {
      const branchId = co.restaurantId;
      const branchBasis = basisByBranchId.get(branchId) ?? defaultBasis;
      totalCheckIds.add(co.id);

      const snapshotOrders = Array.isArray(co.ordersSnapshot)
        ? (co.ordersSnapshot as SnapshotOrderLike[])
        : [];
      const checkLines: BillableSnapshotLine[] = [];

      snapshotOrders.forEach((ord, ordIdx) => {
        const orderKey = `${co.id}:${typeof ord.id === 'string' && ord.id ? ord.id : ordIdx}`;
        const sellerId =
          typeof ord.userId === 'string' && ord.userId.trim() && ord.userId.trim() !== branchId
            ? ord.userId.trim()
            : null;
        const sellerName =
          (typeof ord.userName === 'string' && ord.userName.trim()) ||
          co.waiter ||
          co.closedBy ||
          'Personel';

        const items = Array.isArray(ord.items) ? ord.items : [];
        for (const item of items) {
          const qty = Math.max(0, Math.floor(Number(item.quantity ?? 1)));
          if (qty <= 0) continue;
          const unitMinor = toMinorUnits(Number(item.price ?? 0));
          const lineGrossMinor = Math.max(0, unitMinor * qty);

          if (item.status === 'cancelled') {
            const cancelActor = item.cancelledBy?.trim() || sellerName;
            const { bucket } = ensureStaffBucket(
              branchId,
              item.cancelledBy?.trim() ? null : sellerId,
              cancelActor,
            );
            bucket.cancelledCount += qty;
            bucket.cancelledMinor += lineGrossMinor;
            continue;
          }

          if (!OrderStatusPolicy.isItemOnActiveBill(item.status || 'served')) {
            continue;
          }

          const pid = typeof item.productId === 'string' && item.productId.trim() ? item.productId.trim() : null;
          const pName = (item.productName || 'Ürün').trim() || 'Ürün';
          checkLines.push({
            orderKey,
            sellerId,
            sellerName,
            productId: pid,
            productName: pName,
            quantity: qty,
            grossMinor: lineGrossMinor,
            discountMinor: 0,
            netMinor: lineGrossMinor,
          });
        }
      });

      if (checkLines.length === 0) {
        const checkNetMinor = Math.max(0, toMinorUnits(co.netAmount ?? 0));
        if (checkNetMinor > 0) {
          const { bucket } = ensureStaffBucket(
            branchId,
            null,
            co.waiter || co.closedBy || 'Personel',
          );
          bucket.checkIds.add(co.id);
          bucket.grossMinor += Math.max(checkNetMinor, toMinorUnits(co.totalAmount ?? 0));
          bucket.discountMinor += Math.max(0, toMinorUnits(co.discountAmount ?? 0));
          bucket.netMinor += checkNetMinor;
        }
        continue;
      }

      const snapshotGrossMinor = checkLines.reduce((s, l) => s + l.grossMinor, 0);
      const checkNetMinor = Math.max(0, toMinorUnits(co.netAmount ?? 0));
      const checkDiscountMinor = Math.max(
        toMinorUnits(co.discountAmount ?? 0),
        Math.max(0, snapshotGrossMinor - checkNetMinor),
      );
      allocateDiscountProportionally(checkLines, checkDiscountMinor);

      for (const line of checkLines) {
        const { bucket, staffEntity } = ensureStaffBucket(
          branchId,
          line.sellerId,
          line.sellerName,
        );
        bucket.checkIds.add(co.id);
        bucket.orderIds.add(line.orderKey);
        totalOrderIds.add(line.orderKey);

        bucket.itemsSoldCount += line.quantity;
        bucket.grossMinor += line.grossMinor;
        bucket.discountMinor += line.discountMinor;
        bucket.netMinor += line.netMinor;

        const prod =
          (line.productId ? productById.get(line.productId) : undefined) ||
          productByBranchAndName.get(`${branchId}:${normalizeNameKey(line.productName)}`);
        const cat = prod ? categoryById.get(prod.categoryId) : undefined;
        const resolvedProdId = prod?.id ?? line.productId;
        const resolvedProdName = formatDisplayPersonName(prod?.name || line.productName);
        const resolvedCatId = cat?.id ?? prod?.categoryId ?? null;
        const resolvedCatName = cat?.name
          ? formatDisplayPersonName(cat.name)
          : 'Diğer';

        const commission = this.computeLineCommission({
          staffEntity,
          product: prod,
          category: cat,
          quantity: line.quantity,
          grossMinor: line.grossMinor,
          netMinor: line.netMinor,
          basis: branchBasis,
        });
        bucket.commissionMinor += commission.commissionMinor;

        const prodKey = resolvedProdId || `name:${normalizeNameKey(resolvedProdName)}`;
        let prodBucket = bucket.products.get(prodKey);
        if (!prodBucket) {
          prodBucket = {
            productId: resolvedProdId,
            productName: resolvedProdName,
            categoryId: resolvedCatId,
            categoryName: resolvedCatName,
            quantity: 0,
            grossMinor: 0,
            discountMinor: 0,
            netMinor: 0,
            commissionMinor: 0,
            ruleSource: commission.ruleSource,
            ruleValue: commission.ruleValue,
          };
          bucket.products.set(prodKey, prodBucket);
        }
        prodBucket.quantity += line.quantity;
        prodBucket.grossMinor += line.grossMinor;
        prodBucket.discountMinor += line.discountMinor;
        prodBucket.netMinor += line.netMinor;
        prodBucket.commissionMinor += commission.commissionMinor;
        prodBucket.ruleSource = commission.ruleSource;
        prodBucket.ruleValue = commission.ruleValue;

        const catKey = resolvedCatId || `cat:${normalizeNameKey(resolvedCatName)}`;
        let catBucket = bucket.categories.get(catKey);
        if (!catBucket) {
          catBucket = {
            categoryId: resolvedCatId,
            categoryName: resolvedCatName,
            quantity: 0,
            grossMinor: 0,
            netMinor: 0,
            commissionMinor: 0,
          };
          bucket.categories.set(catKey, catBucket);
        }
        catBucket.quantity += line.quantity;
        catBucket.grossMinor += line.grossMinor;
        catBucket.netMinor += line.netMinor;
        catBucket.commissionMinor += commission.commissionMinor;
      }
    }

    if (input.activeOrders && input.activeOrderItemsByOrderId) {
      for (const ord of input.activeOrders) {
        const items = input.activeOrderItemsByOrderId.get(ord.id) ?? [];
        const sellerId =
          ord.userId && ord.userId.trim() !== ord.restaurantId
            ? ord.userId.trim()
            : null;
        const sellerName = ord.userDisplayName?.trim() || 'Personel';

        for (const item of items) {
          const qty = Math.max(0, Math.floor(Number(item.quantity ?? 1)));
          if (qty <= 0) continue;
          const lineMinor = Math.max(0, toMinorUnits(Number(item.price ?? 0)) * qty);
          if (item.status === 'cancelled') {
            const { bucket } = ensureStaffBucket(
              ord.restaurantId,
              item.cancelledBy?.trim() ? null : sellerId,
              item.cancelledBy?.trim() || sellerName,
            );
            bucket.cancelledCount += qty;
            bucket.cancelledMinor += lineMinor;
          } else if (OrderStatusPolicy.isItemOnActiveBill(item.status)) {
            const { bucket } = ensureStaffBucket(ord.restaurantId, sellerId, sellerName);
            bucket.openOrdersItemsCount += qty;
            bucket.openOrdersMinor += lineMinor;
          }
        }
      }
    }

    const staffRows: StaffSalesReportRowDto[] = Array.from(buckets.values())
      .map((b) => {
        const productsSold: StaffSoldProductBreakdownDto[] = Array.from(b.products.values())
          .sort((a, bProd) => bProd.netMinor - a.netMinor || bProd.quantity - a.quantity)
          .map((p) => ({
            productId: p.productId,
            productName: p.productName,
            categoryId: p.categoryId,
            categoryName: p.categoryName,
            quantity: p.quantity,
            unitPriceAvg:
              p.quantity > 0 ? fromMinorUnits(Math.round(p.grossMinor / p.quantity)) : 0,
            grossSales: fromMinorUnits(p.grossMinor),
            discountShare: fromMinorUnits(p.discountMinor),
            netSales: fromMinorUnits(p.netMinor),
            commissionAmount: fromMinorUnits(p.commissionMinor),
            ruleSource: p.ruleSource,
            ruleValue: p.ruleValue,
          }));

        const categoriesSold: StaffSoldCategoryBreakdownDto[] = Array.from(
          b.categories.values(),
        )
          .sort((a, bCat) => bCat.netMinor - a.netMinor)
          .map((c) => ({
            categoryId: c.categoryId,
            categoryName: c.categoryName,
            quantity: c.quantity,
            grossSales: fromMinorUnits(c.grossMinor),
            netSales: fromMinorUnits(c.netMinor),
            commissionAmount: fromMinorUnits(c.commissionMinor),
          }));

        return {
          staffKey: b.staffKey,
          staffId: b.staffId,
          staffName: b.staffName,
          role: b.role,
          branchId: b.branchId,
          branchName: b.branchName,
          commissionEnabled: b.commissionEnabled,
          commissionRate: b.commissionRate,
          ordersCount: b.orderIds.size,
          checksCount: b.checkIds.size,
          itemsSoldCount: b.itemsSoldCount,
          grossSales: fromMinorUnits(b.grossMinor),
          discountShare: fromMinorUnits(b.discountMinor),
          netSales: fromMinorUnits(b.netMinor),
          commissionTotal: fromMinorUnits(b.commissionMinor),
          cancelledCount: b.cancelledCount,
          cancelledAmount: fromMinorUnits(b.cancelledMinor),
          openOrdersItemsCount: b.openOrdersItemsCount,
          openOrdersAmount: fromMinorUnits(b.openOrdersMinor),
          productsSold,
          categoriesSold,
        };
      })
      .sort(
        (a, b) =>
          b.netSales - a.netSales ||
          b.commissionTotal - a.commissionTotal ||
          a.staffName.localeCompare(b.staffName, 'tr-TR'),
      );

    let totalGrossMinor = 0;
    let totalDiscountMinor = 0;
    let totalNetMinor = 0;
    let totalCommissionMinor = 0;
    let totalItemsSold = 0;
    let totalCancelledCount = 0;
    let totalCancelledMinor = 0;

    for (const b of buckets.values()) {
      totalGrossMinor += b.grossMinor;
      totalDiscountMinor += b.discountMinor;
      totalNetMinor += b.netMinor;
      totalCommissionMinor += b.commissionMinor;
      totalItemsSold += b.itemsSoldCount;
      totalCancelledCount += b.cancelledCount;
      totalCancelledMinor += b.cancelledMinor;
    }

    return {
      commissionBasis: defaultBasis,
      summary: {
        staffCount: staffRows.filter((r) => r.itemsSoldCount > 0 || r.staffId !== null).length,
        ordersCount: totalOrderIds.size,
        checksCount: totalCheckIds.size,
        itemsSoldCount: totalItemsSold,
        totalGrossSales: fromMinorUnits(totalGrossMinor),
        totalDiscount: fromMinorUnits(totalDiscountMinor),
        totalNetSales: fromMinorUnits(totalNetMinor),
        totalCommission: fromMinorUnits(totalCommissionMinor),
        totalCancelledCount,
        totalCancelledAmount: fromMinorUnits(totalCancelledMinor),
      },
      staff: staffRows,
    };
  }

  /**
   * Builds a consolidated, un-truncated venue-wide breakdown of every product
   * and category sold within the completed orders (plus open/cancelled counts).
   */
  static buildProductSalesReport(
    input: BuildProductSalesReportInput,
  ): ProductSalesReportResponseDto {
    const categoryById = new Map<string, CategoryEntity>();
    for (const c of input.categories) {
      categoryById.set(c.id, c);
    }

    const productById = new Map<string, ProductEntity>();
    const productByBranchAndName = new Map<string, ProductEntity>();
    for (const p of input.products) {
      productById.set(p.id, p);
      const branchId = p.category?.restaurantId ?? categoryById.get(p.categoryId)?.restaurantId ?? '';
      const nameKey = normalizeNameKey(p.name);
      if (nameKey) {
        productByBranchAndName.set(`${branchId}:${nameKey}`, p);
      }
    }

    interface AggProduct {
      key: string;
      productId: string | null;
      productName: string;
      categoryId: string | null;
      categoryName: string;
      quantity: number;
      grossMinor: number;
      discountMinor: number;
      netMinor: number;
      cancelledCount: number;
      cancelledMinor: number;
      openOrdersCount: number;
      openOrdersMinor: number;
    }

    interface AggCategory {
      key: string;
      categoryId: string | null;
      categoryName: string;
      productKeys: Set<string>;
      quantity: number;
      grossMinor: number;
      discountMinor: number;
      netMinor: number;
      cancelledCount: number;
      cancelledMinor: number;
    }

    const prodMap = new Map<string, AggProduct>();
    const catMap = new Map<string, AggCategory>();

    const resolveMeta = (
      branchId: string,
      productId: string | null,
      productName: string,
    ) => {
      const prod =
        (productId ? productById.get(productId) : undefined) ||
        productByBranchAndName.get(`${branchId}:${normalizeNameKey(productName)}`);
      const cat = prod ? categoryById.get(prod.categoryId) : undefined;
      const resolvedProdId = prod?.id ?? productId;
      const resolvedProdName = formatDisplayPersonName(prod?.name || productName);
      const resolvedCatId = cat?.id ?? prod?.categoryId ?? null;
      const resolvedCatName = cat?.name
        ? formatDisplayPersonName(cat.name)
        : 'Diğer';
      const prodKey =
        resolvedProdId || `name:${normalizeNameKey(resolvedProdName) || 'urun'}`;
      const catKey =
        resolvedCatId || `cat:${normalizeNameKey(resolvedCatName) || 'diger'}`;
      return {
        resolvedProdId,
        resolvedProdName,
        resolvedCatId,
        resolvedCatName,
        prodKey,
        catKey,
      };
    };

    const ensureAgg = (
      meta: ReturnType<typeof resolveMeta>,
      countProductInCategory = true,
    ) => {
      let prodBucket = prodMap.get(meta.prodKey);
      if (!prodBucket) {
        prodBucket = {
          key: meta.prodKey,
          productId: meta.resolvedProdId,
          productName: meta.resolvedProdName,
          categoryId: meta.resolvedCatId,
          categoryName: meta.resolvedCatName,
          quantity: 0,
          grossMinor: 0,
          discountMinor: 0,
          netMinor: 0,
          cancelledCount: 0,
          cancelledMinor: 0,
          openOrdersCount: 0,
          openOrdersMinor: 0,
        };
        prodMap.set(meta.prodKey, prodBucket);
      }

      let catBucket = catMap.get(meta.catKey);
      if (!catBucket) {
        catBucket = {
          key: meta.catKey,
          categoryId: meta.resolvedCatId,
          categoryName: meta.resolvedCatName,
          productKeys: new Set<string>(),
          quantity: 0,
          grossMinor: 0,
          discountMinor: 0,
          netMinor: 0,
          cancelledCount: 0,
          cancelledMinor: 0,
        };
        catMap.set(meta.catKey, catBucket);
      }
      if (countProductInCategory) {
        catBucket.productKeys.add(meta.prodKey);
      }
      return { prodBucket, catBucket };
    };

    let checksCount = 0;
    let totalQuantitySold = 0;
    let totalGrossMinor = 0;
    let totalDiscountMinor = 0;
    let totalNetMinor = 0;
    let totalCancelledCount = 0;
    let totalCancelledMinor = 0;
    let openOrdersItemsCount = 0;
    let openOrdersMinor = 0;

    for (const co of input.completedOrders) {
      checksCount += 1;
      const branchId = co.restaurantId;
      const snapshotOrders = Array.isArray(co.ordersSnapshot)
        ? (co.ordersSnapshot as SnapshotOrderLike[])
        : [];
      const checkLines: BillableSnapshotLine[] = [];

      for (let ordIdx = 0; ordIdx < snapshotOrders.length; ordIdx++) {
        const ord = snapshotOrders[ordIdx];
        const items = Array.isArray(ord.items) ? ord.items : [];
        for (const item of items) {
          const qty = Math.max(0, Math.floor(Number(item.quantity ?? 1)));
          if (qty <= 0) continue;
          const unitMinor = toMinorUnits(Number(item.price ?? 0));
          const lineGrossMinor = Math.max(0, unitMinor * qty);
          const pid =
            typeof item.productId === 'string' && item.productId.trim()
              ? item.productId.trim()
              : null;
          const pName = (item.productName || 'Ürün').trim() || 'Ürün';

          if (item.status === 'cancelled') {
            const meta = resolveMeta(branchId, pid, pName);
            const { prodBucket, catBucket } = ensureAgg(meta, false);
            prodBucket.cancelledCount += qty;
            prodBucket.cancelledMinor += lineGrossMinor;
            catBucket.cancelledCount += qty;
            catBucket.cancelledMinor += lineGrossMinor;
            totalCancelledCount += qty;
            totalCancelledMinor += lineGrossMinor;
            continue;
          }

          if (!OrderStatusPolicy.isItemOnActiveBill(item.status || 'served')) {
            continue;
          }

          checkLines.push({
            orderKey: `${co.id}:${ordIdx}`,
            sellerId: null,
            sellerName: '',
            productId: pid,
            productName: pName,
            quantity: qty,
            grossMinor: lineGrossMinor,
            discountMinor: 0,
            netMinor: lineGrossMinor,
          });
        }
      }

      if (checkLines.length === 0) {
        const checkNetMinor = Math.max(0, toMinorUnits(co.netAmount ?? 0));
        if (checkNetMinor > 0) {
          const checkGrossMinor = Math.max(checkNetMinor, toMinorUnits(co.totalAmount ?? 0));
          const checkDiscMinor = Math.max(0, checkGrossMinor - checkNetMinor);
          const meta = {
            resolvedProdId: null,
            resolvedProdName: 'Kalem Detaysız Tahsilat',
            resolvedCatId: null,
            resolvedCatName: 'Diğer',
            prodKey: 'unitemized:check',
            catKey: 'cat:diger',
          };
          const { prodBucket, catBucket } = ensureAgg(meta, true);
          prodBucket.quantity += 1;
          prodBucket.grossMinor += checkGrossMinor;
          prodBucket.discountMinor += checkDiscMinor;
          prodBucket.netMinor += checkNetMinor;
          catBucket.quantity += 1;
          catBucket.grossMinor += checkGrossMinor;
          catBucket.discountMinor += checkDiscMinor;
          catBucket.netMinor += checkNetMinor;
          totalQuantitySold += 1;
          totalGrossMinor += checkGrossMinor;
          totalDiscountMinor += checkDiscMinor;
          totalNetMinor += checkNetMinor;
        }
        continue;
      }

      const snapshotGrossMinor = checkLines.reduce((s, l) => s + l.grossMinor, 0);
      const checkNetMinor = Math.max(0, toMinorUnits(co.netAmount ?? 0));
      const checkDiscountMinor = Math.max(
        toMinorUnits(co.discountAmount ?? 0),
        Math.max(0, snapshotGrossMinor - checkNetMinor),
      );
      allocateDiscountProportionally(checkLines, checkDiscountMinor);

      for (const line of checkLines) {
        const meta = resolveMeta(branchId, line.productId, line.productName);
        const { prodBucket, catBucket } = ensureAgg(meta, true);
        prodBucket.quantity += line.quantity;
        prodBucket.grossMinor += line.grossMinor;
        prodBucket.discountMinor += line.discountMinor;
        prodBucket.netMinor += line.netMinor;

        catBucket.quantity += line.quantity;
        catBucket.grossMinor += line.grossMinor;
        catBucket.discountMinor += line.discountMinor;
        catBucket.netMinor += line.netMinor;

        totalQuantitySold += line.quantity;
        totalGrossMinor += line.grossMinor;
        totalDiscountMinor += line.discountMinor;
        totalNetMinor += line.netMinor;
      }
    }

    if (input.activeOrders && input.activeOrderItemsByOrderId) {
      for (const ord of input.activeOrders) {
        const items = input.activeOrderItemsByOrderId.get(ord.id) ?? [];
        for (const item of items) {
          const qty = Math.max(0, Math.floor(Number(item.quantity ?? 1)));
          if (qty <= 0) continue;
          const lineMinor = Math.max(0, toMinorUnits(Number(item.price ?? 0)) * qty);
          const pid = item.productId?.trim() || null;
          const pName = (item.productName || 'Ürün').trim() || 'Ürün';
          if (item.status === 'cancelled') {
            const meta = resolveMeta(ord.restaurantId, pid, pName);
            const { prodBucket, catBucket } = ensureAgg(meta, false);
            prodBucket.cancelledCount += qty;
            prodBucket.cancelledMinor += lineMinor;
            catBucket.cancelledCount += qty;
            catBucket.cancelledMinor += lineMinor;
            totalCancelledCount += qty;
            totalCancelledMinor += lineMinor;
          } else if (OrderStatusPolicy.isItemOnActiveBill(item.status)) {
            const meta = resolveMeta(ord.restaurantId, pid, pName);
            const { prodBucket } = ensureAgg(meta, false);
            prodBucket.openOrdersCount += qty;
            prodBucket.openOrdersMinor += lineMinor;
            openOrdersItemsCount += qty;
            openOrdersMinor += lineMinor;
          }
        }
      }
    }

    const products: ProductSalesSummaryItemDto[] = Array.from(prodMap.values())
      .filter((p) => p.quantity > 0 || p.cancelledCount > 0 || p.openOrdersCount > 0)
      .sort(
        (a, b) =>
          b.netMinor - a.netMinor ||
          b.quantity - a.quantity ||
          b.openOrdersMinor - a.openOrdersMinor ||
          a.productName.localeCompare(b.productName, 'tr-TR'),
      )
      .map((p) => ({
        productId: p.productId,
        productName: p.productName,
        categoryId: p.categoryId,
        categoryName: p.categoryName,
        quantity: p.quantity,
        unitPriceAvg:
          p.quantity > 0 ? fromMinorUnits(Math.round(p.grossMinor / p.quantity)) : 0,
        grossSales: fromMinorUnits(p.grossMinor),
        discountShare: fromMinorUnits(p.discountMinor),
        netSales: fromMinorUnits(p.netMinor),
        revenueSharePct:
          totalNetMinor > 0 ? Math.round((p.netMinor / totalNetMinor) * 1000) / 10 : 0,
        cancelledCount: p.cancelledCount,
        cancelledAmount: fromMinorUnits(p.cancelledMinor),
        openOrdersCount: p.openOrdersCount,
        openOrdersAmount: fromMinorUnits(p.openOrdersMinor),
      }));

    const categories: CategorySalesSummaryItemDto[] = Array.from(catMap.values())
      .filter((c) => c.quantity > 0 || c.cancelledCount > 0)
      .sort((a, b) => b.netMinor - a.netMinor || b.quantity - a.quantity)
      .map((c) => ({
        categoryId: c.categoryId,
        categoryName: c.categoryName,
        productCount: c.productKeys.size,
        quantity: c.quantity,
        grossSales: fromMinorUnits(c.grossMinor),
        discountShare: fromMinorUnits(c.discountMinor),
        netSales: fromMinorUnits(c.netMinor),
        revenueSharePct:
          totalNetMinor > 0 ? Math.round((c.netMinor / totalNetMinor) * 1000) / 10 : 0,
        cancelledCount: c.cancelledCount,
        cancelledAmount: fromMinorUnits(c.cancelledMinor),
      }));

    return {
      summary: {
        checksCount,
        productVarietyCount: products.filter((p) => p.quantity > 0).length,
        totalQuantitySold,
        totalGrossSales: fromMinorUnits(totalGrossMinor),
        totalDiscount: fromMinorUnits(totalDiscountMinor),
        totalNetSales: fromMinorUnits(totalNetMinor),
        totalCancelledCount,
        totalCancelledAmount: fromMinorUnits(totalCancelledMinor),
        openOrdersItemsCount,
        openOrdersAmount: fromMinorUnits(openOrdersMinor),
      },
      categories,
      products,
    };
  }

  static computeLineCommission(params: {
    staffEntity: RestaurantStaffEntity | null;
    product?: ProductEntity;
    category?: CategoryEntity;
    quantity: number;
    grossMinor: number;
    netMinor: number;
    basis: 'net' | 'gross';
  }): {
    commissionMinor: number;
    ruleSource: CommissionRuleSource;
    ruleValue: number;
  } {
    const { staffEntity, product, category, quantity, grossMinor, netMinor, basis } = params;
    if (staffEntity && staffEntity.commissionEnabled === false) {
      return { commissionMinor: 0, ruleSource: 'disabled', ruleValue: 0 };
    }
    if (!staffEntity) {
      return { commissionMinor: 0, ruleSource: 'none', ruleValue: 0 };
    }

    if (product?.commissionFixed != null && Number(product.commissionFixed) > 0) {
      const fixedPerUnitMinor = toMinorUnits(Number(product.commissionFixed));
      return {
        commissionMinor: Math.max(0, fixedPerUnitMinor * quantity),
        ruleSource: 'product_fixed',
        ruleValue: Number(product.commissionFixed),
      };
    }

    const baseMinor = basis === 'gross' ? grossMinor : netMinor;

    if (product?.commissionRate != null && Number(product.commissionRate) >= 0) {
      const rate = Number(product.commissionRate);
      return {
        commissionMinor: Math.max(0, Math.round((baseMinor * rate) / 100)),
        ruleSource: 'product_rate',
        ruleValue: rate,
      };
    }

    if (category?.commissionRate != null && Number(category.commissionRate) >= 0) {
      const rate = Number(category.commissionRate);
      return {
        commissionMinor: Math.max(0, Math.round((baseMinor * rate) / 100)),
        ruleSource: 'category_rate',
        ruleValue: rate,
      };
    }

    const staffRate = Number(staffEntity.commissionRate ?? 0);
    if (staffRate > 0) {
      return {
        commissionMinor: Math.max(0, Math.round((baseMinor * staffRate) / 100)),
        ruleSource: 'staff_rate',
        ruleValue: staffRate,
      };
    }

    return { commissionMinor: 0, ruleSource: 'none', ruleValue: 0 };
  }
}

