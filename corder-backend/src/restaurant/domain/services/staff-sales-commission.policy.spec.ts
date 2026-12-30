import { describe, it } from 'node:test';
import * as assert from 'node:assert/strict';
import { StaffSalesCommissionPolicy } from './staff-sales-commission.policy';
import { CompletedOrderEntity } from '../completed-order.entity';
import { RestaurantStaffEntity } from '../restaurant-staff.entity';
import { ProductEntity } from '../product.entity';
import { CategoryEntity } from '../category.entity';

function makeStaff(overrides: Partial<RestaurantStaffEntity>): RestaurantStaffEntity {
  return Object.assign(new RestaurantStaffEntity(), {
    id: 'staff-1',
    restaurantId: 'rest-1',
    name: 'ahmet yilmaz',
    role: 'waiter',
    isActive: true,
    commissionEnabled: true,
    commissionRate: 5,
    ...overrides,
  });
}

function makeCategory(overrides: Partial<CategoryEntity>): CategoryEntity {
  return Object.assign(new CategoryEntity(), {
    id: 'cat-1',
    restaurantId: 'rest-1',
    name: 'ana yemekler',
    slug: 'ana-yemekler',
    commissionRate: null,
    ...overrides,
  });
}

function makeProduct(overrides: Partial<ProductEntity>): ProductEntity {
  return Object.assign(new ProductEntity(), {
    id: 'prod-1',
    categoryId: 'cat-1',
    name: 'adana kebap',
    price: 300,
    commissionRate: null,
    commissionFixed: null,
    ...overrides,
  });
}

function makeCompletedOrder(overrides: Partial<CompletedOrderEntity>): CompletedOrderEntity {
  return Object.assign(new CompletedOrderEntity(), {
    id: 'co-1',
    restaurantId: 'rest-1',
    tableName: 'm1',
    section: 'salon',
    waiter: 'mehmet',
    totalAmount: 1000,
    discountAmount: 0,
    netAmount: 1000,
    closedBy: 'kasa',
    openedAt: new Date('2026-12-30T10:00:00Z'),
    closedAt: new Date('2026-12-30T11:00:00Z'),
    paymentMethod: 'cash',
    ordersSnapshot: [],
    paymentSnapshot: {},
    ...overrides,
  });
}

describe('StaffSalesCommissionPolicy', () => {
  const catMain = makeCategory({ id: 'cat-main', name: 'ana yemek', commissionRate: null });
  const catDessert = makeCategory({ id: 'cat-des', name: 'tatlilar', commissionRate: 10 });

  const prodKebap = makeProduct({ id: 'p-kebap', categoryId: 'cat-main', name: 'adana kebap', price: 300 });
  const prodCocktail = makeProduct({
    id: 'p-cock',
    categoryId: 'cat-main',
    name: 'ozel kokteyl',
    price: 200,
    commissionFixed: 25,
  });
  const prodKunefe = makeProduct({
    id: 'p-kunefe',
    categoryId: 'cat-des',
    name: 'kunefe',
    price: 200,
  });
  const prodTea = makeProduct({
    id: 'p-tea',
    categoryId: 'cat-main',
    name: 'cay',
    price: 50,
    commissionRate: 0,
  });

  const ahmet = makeStaff({ id: 's-ahmet', name: 'ahmet', commissionEnabled: true, commissionRate: 5 });
  const mehmet = makeStaff({ id: 's-mehmet', name: 'mehmet', commissionEnabled: true, commissionRate: 2 });
  const cashier = makeStaff({ id: 's-cashier', name: 'ayse', role: 'cashier', commissionEnabled: false, commissionRate: 10 });

  const co1 = makeCompletedOrder({
    id: 'co-1',
    waiter: 'mehmet',
    totalAmount: 1000,
    discountAmount: 100,
    netAmount: 900,
    ordersSnapshot: [
      {
        id: 'o-1',
        userId: 's-ahmet',
        userName: 'ahmet',
        items: [
          { id: 'i-1', productId: 'p-kebap', productName: 'adana kebap', price: 300, quantity: 2, status: 'served' },
          { id: 'i-2', productId: 'p-kunefe', productName: 'kunefe', price: 200, quantity: 1, status: 'served' },
        ],
      },
      {
        id: 'o-2',
        userId: 's-mehmet',
        userName: 'mehmet',
        items: [
          { id: 'i-3', productId: 'p-cock', productName: 'ozel kokteyl', price: 200, quantity: 1, status: 'served' },
          { id: 'i-4', productId: 'p-tea', productName: 'cay', price: 50, quantity: 2, status: 'cancelled', cancelledBy: 'mehmet' },
        ],
      },
    ],
  });

  it('attributes multi-waiter order items accurately, distributes discounts proportionally, and applies precedence rules on net basis', () => {
    const reportNet = StaffSalesCommissionPolicy.buildReport({
      completedOrders: [co1],
      staffList: [ahmet, mehmet, cashier],
      products: [prodKebap, prodCocktail, prodKunefe, prodTea],
      categories: [catMain, catDessert],
      defaultBasis: 'net',
    });

    const ahmetRow = reportNet.staff.find((r) => r.staffId === 's-ahmet')!;
    const mehmetRow = reportNet.staff.find((r) => r.staffId === 's-mehmet')!;

    assert.equal(ahmetRow.grossSales, 800);
    assert.equal(ahmetRow.discountShare, 80);
    assert.equal(ahmetRow.netSales, 720);
    assert.equal(ahmetRow.itemsSoldCount, 3);
    // Kebap net=540 * 5% (staff) = 27; Kunefe net=180 * 10% (category) = 18 -> 45 TL
    assert.equal(ahmetRow.commissionTotal, 45);
    assert.equal(ahmetRow.productsSold.length, 2);

    assert.equal(mehmetRow.grossSales, 200);
    assert.equal(mehmetRow.discountShare, 20);
    assert.equal(mehmetRow.netSales, 180);
    assert.equal(mehmetRow.commissionTotal, 25);
    assert.equal(mehmetRow.cancelledCount, 2);
    assert.equal(mehmetRow.cancelledAmount, 100);

    assert.equal(reportNet.summary.totalGrossSales, 1000);
    assert.equal(reportNet.summary.totalDiscount, 100);
    assert.equal(reportNet.summary.totalNetSales, 900);
    assert.equal(reportNet.summary.totalCommission, 70);
  });

  it('calculates percentage commission on gross sales when basis is gross', () => {
    const reportGross = StaffSalesCommissionPolicy.buildReport({
      completedOrders: [co1],
      staffList: [ahmet, mehmet, cashier],
      products: [prodKebap, prodCocktail, prodKunefe, prodTea],
      categories: [catMain, catDessert],
      defaultBasis: 'gross',
    });
    const ahmetGross = reportGross.staff.find((r) => r.staffId === 's-ahmet')!;
    assert.equal(ahmetGross.commissionTotal, 50);
  });

  it('keeps commission at 0 when staff commissionEnabled is false while still tracking sold items', () => {
    const co2 = makeCompletedOrder({
      id: 'co-2',
      waiter: 'ayse',
      totalAmount: 250,
      discountAmount: 0,
      netAmount: 250,
      ordersSnapshot: [
        {
          id: 'o-3',
          userId: 's-cashier',
          userName: 'ayse',
          items: [
            { id: 'i-5', productId: 'p-cock', productName: 'ozel kokteyl', price: 200, quantity: 1, status: 'served' },
            { id: 'i-6', productId: 'p-tea', productName: 'cay', price: 50, quantity: 1, status: 'served' },
          ],
        },
      ],
    });
    const reportCashier = StaffSalesCommissionPolicy.buildReport({
      completedOrders: [co2],
      staffList: [cashier],
      products: [prodCocktail, prodTea],
      categories: [catMain],
      defaultBasis: 'net',
    });
    const cashierRow = reportCashier.staff.find((r) => r.staffId === 's-cashier')!;
    assert.equal(cashierRow.netSales, 250);
    assert.equal(cashierRow.itemsSoldCount, 2);
    assert.equal(cashierRow.commissionTotal, 0);
  });

  it('builds consolidated venue-wide product and category sales breakdown without truncation', () => {
    const prodReport = StaffSalesCommissionPolicy.buildProductSalesReport({
      completedOrders: [co1],
      products: [prodKebap, prodCocktail, prodKunefe, prodTea],
      categories: [catMain, catDessert],
    });

    assert.equal(prodReport.summary.checksCount, 1);
    assert.equal(prodReport.summary.productVarietyCount, 3);
    assert.equal(prodReport.summary.totalQuantitySold, 4);
    assert.equal(prodReport.summary.totalGrossSales, 1000);
    assert.equal(prodReport.summary.totalDiscount, 100);
    assert.equal(prodReport.summary.totalNetSales, 900);
    assert.equal(prodReport.summary.totalCancelledCount, 2);
    assert.equal(prodReport.summary.totalCancelledAmount, 100);

    const kebap = prodReport.products.find((p) => p.productId === 'p-kebap')!;
    assert.equal(kebap.quantity, 2);
    assert.equal(kebap.netSales, 540);
    assert.equal(kebap.categoryName, 'Ana Yemek');

    const tea = prodReport.products.find((p) => p.productId === 'p-tea')!;
    assert.equal(tea.quantity, 0);
    assert.equal(tea.cancelledCount, 2);
    assert.equal(tea.cancelledAmount, 100);

    assert.equal(prodReport.categories.length, 2);
    assert.equal(prodReport.categories[0].categoryName, 'Ana Yemek');
    assert.equal(prodReport.categories[0].netSales, 720);
  });
});
