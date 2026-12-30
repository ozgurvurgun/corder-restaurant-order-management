import { useState, useMemo, useEffect } from "react"
import { usePanelStore } from "@/lib/panel-store"
import { BarChart, Bar, PieChart, Pie, Cell, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts"
import { TrendingUp, ShoppingCart, Ban, Percent, Clock, Receipt, Download, Printer, Filter, ArrowRight } from "lucide-react"
import { HistoryTab } from "./reports/completed-orders-tab"
import { HourlyDensityTab, PeriodComparisonTab, ProductTrendsTab, useReportAnalyticsData } from "./reports/analytics-tabs"
import { ProductSalesTab } from "./reports/product-sales-tab"
import { StaffSalesCommissionTab } from "./reports/staff-sales-commission-tab"
import { ISTANBUL_TZ, computeDateFilterBounds, formatCurrency, formatIstanbulDateTime, fromMinorUnits, getIstanbulYmd, toMinorUnits } from "@/lib/format"
import { escapeHtml } from "@/lib/qr-svg"
import {
  aggregateSoldProductsFromClosedTables,
  computeReportForClosedTables,
} from "@/lib/store/panel-local-storage"
import { CustomDatePicker, CustomSelect } from "@/components/ui/custom-inputs"

const PIE_COLORS = ["#e63462", "#34c759", "#007aff", "#ff9500", "#af52de"]
type ReportTab =
  | "daily"
  | "products"
  | "period"
  | "trends"
  | "density"
  | "waiters"
  | "history"

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  cash: "Nakit",
  "credit-card": "Kredi Kartı",
  "meal-card": "Yemek Kartı",
  multinet: "Multinet",
  split: "Çoklu Ödeme",
  ledger: "Cari",
}

export default function ReportsView() {
  const { closedTables, cancelledItems, ledgerCustomers, products, categories, settings, currentUser, hasPermission } = usePanelStore()
  const [activeTab, setActiveTab] = useState<ReportTab>("daily")
  const [filterDate, setFilterDate] = useState("today")
  const [customStartDate, setCustomStartDate] = useState("")
  const [customEndDate, setCustomEndDate] = useState("")

  const isBoss = currentUser?.role === "root"
  const canViewFinancial = isBoss || hasPermission("reports.view_financial")
  const canViewOperational =
    isBoss || hasPermission("reports.view_operational", "reports.view_financial")
  const canViewStaffPerf =
    isBoss || hasPermission("reports.view_staff_performance")
  const canManageSettings = isBoss || hasPermission("system.manage_settings")

  const { allPeriodReports, productTrends, hourlyDensity } =
    useReportAnalyticsData(closedTables, cancelledItems)

  const dateBounds = useMemo(
    () =>
      computeDateFilterBounds(
        filterDate,
        customStartDate,
        customEndDate,
        settings.autoCloseShiftTime,
        settings.autoCloseShiftEnabled !== false,
      ),
    [
      filterDate,
      customStartDate,
      customEndDate,
      settings.autoCloseShiftTime,
      settings.autoCloseShiftEnabled,
    ],
  )

  const filteredClosedTables = useMemo(() => {
    let list = [...closedTables]
    if (dateBounds) {
      list = list.filter((ct) => {
        const d = new Date(ct.closedAt)
        return d >= dateBounds.from && d <= dateBounds.to
      })
    }
    return list.sort(
      (a, b) => new Date(b.closedAt).getTime() - new Date(a.closedAt).getTime(),
    )
  }, [closedTables, dateBounds])

  const filteredCancelledItems = useMemo(() => {
    let list = [...cancelledItems]
    if (dateBounds) {
      list = list.filter((ci) => {
        const d = new Date(ci.cancelledAt)
        return d >= dateBounds.from && d <= dateBounds.to
      })
    }
    return list.sort(
      (a, b) =>
        new Date(b.cancelledAt).getTime() - new Date(a.cancelledAt).getTime(),
    )
  }, [cancelledItems, dateBounds])

  const filteredReport = useMemo(
    () =>
      computeReportForClosedTables(
        filteredClosedTables,
        filteredCancelledItems,
      ),
    [filteredClosedTables, filteredCancelledItems],
  )

  const allSoldProducts = useMemo(
    () =>
      aggregateSoldProductsFromClosedTables(filteredClosedTables, {
        products,
        categories,
      }).filter((p) => p.quantity > 0),
    [filteredClosedTables, products, categories],
  )

  const dateLabel =
    filterDate === "today"
      ? "Bugün"
      : filterDate === "yesterday"
        ? "Dün"
        : filterDate === "week"
          ? "Son 7 Gün"
          : filterDate === "month"
            ? "Son 30 Gün"
            : filterDate === "custom"
              ? `${customStartDate || "-"} / ${customEndDate || "-"}`
              : "Tümü"

  const paymentPieData = useMemo(
    () =>
      filteredReport.paymentBreakdown.map((p) => ({
        ...p,
        label: PAYMENT_METHOD_LABELS[p.method] || p.method,
      })),
    [filteredReport.paymentBreakdown],
  )

  const availableTabs = useMemo(() => {
    const list: { id: ReportTab; label: string }[] = []
    if (canViewFinancial || canViewOperational) {
      list.push({ id: "daily", label: "Günlük Rapor" })
      list.push({ id: "products", label: "Satılan Ürünler" })
    }
    if (canViewFinancial) {
      list.push({ id: "period", label: "Dönem Karşılaştırma" })
    }
    if (canViewOperational) {
      list.push({ id: "trends", label: "Ürün Trendleri" })
      list.push({ id: "density", label: "Yoğunluk Analizi" })
    }
    if (canViewStaffPerf) {
      list.push({ id: "waiters", label: "Personel Satış & Prim" })
    }
    if (canViewOperational || canViewFinancial) {
      list.push({ id: "history", label: "Geçmiş Kayıtlar" })
    }
    return list
  }, [canViewFinancial, canViewOperational, canViewStaffPerf])

  useEffect(() => {
    if (
      availableTabs.length > 0 &&
      !availableTabs.some((t) => t.id === activeTab)
    ) {
      setActiveTab(availableTabs[0].id)
    }
  }, [availableTabs, activeTab])

  const summaryCards = [
    ...(canViewFinancial
      ? [
          {
            label: "Toplam Ciro",
            value: `\u20BA${formatCurrency(filteredReport.totalRevenue)}`,
            icon: TrendingUp,
            color: "#34c759",
          },
        ]
      : []),
    {
      label: "Sipariş Sayısı",
      value: filteredReport.totalOrders.toString(),
      icon: ShoppingCart,
      color: "#007aff",
    },
    {
      label: "Kapanan Masa",
      value: filteredReport.totalTables.toString(),
      icon: Receipt,
      color: "#e63462",
    },
    {
      label: "İptal Tutarı",
      value: `\u20BA${formatCurrency(filteredReport.cancelledAmount)}`,
      icon: Ban,
      color: "#ff3b30",
    },
    ...(canViewFinancial
      ? [
          {
            label: "İndirim Tutarı",
            value: `\u20BA${formatCurrency(filteredReport.discountAmount)}`,
            icon: Percent,
            color: "#ff9500",
          },
        ]
      : []),
  ]

  const escapeCsvCell = (val: string | number) => {
    const str = String(val ?? "")
    if (str.includes(";") || str.includes('"') || str.includes("\n")) {
      return `"${str.replace(/"/g, '""')}"`
    }
    return str
  }

  const handleExportCsv = () => {
    const rows: string[][] = [
      ["Rapor Özeti", settings.name || "Restoran"],
      ["Tarih", getIstanbulYmd(new Date())],
      ...(canViewFinancial
        ? [["Toplam Ciro (TL)", formatCurrency(filteredReport.totalRevenue)]]
        : []),
      ["Toplam Sipariş", String(filteredReport.totalOrders)],
      ["Kapanan Masa", String(filteredReport.totalTables)],
      ["İptal Tutarı (TL)", formatCurrency(filteredReport.cancelledAmount)],
      ...(canViewFinancial
        ? [["İndirim Tutarı (TL)", formatCurrency(filteredReport.discountAmount)]]
        : []),
      [],
      [
        "Satılan Ürün",
        "Kategori",
        "Adet",
        ...(canViewFinancial ? ["Brüt Satış (TL)", "Net Satış (TL)"] : []),
      ],
      ...allSoldProducts.map((p) => [
        p.name,
        p.categoryName,
        String(p.quantity),
        ...(canViewFinancial
          ? [formatCurrency(p.grossRevenue), formatCurrency(p.netRevenue)]
          : []),
      ]),
      [],
      [
        "Masa",
        "Bölüm",
        "Garson",
        "Ara Toplam (TL)",
        "İndirim (TL)",
        "Net Tutar (TL)",
        "Ödeme Yöntemi",
        "Kapanış Zamanı",
      ],
      ...filteredClosedTables.map((ct) => [
        ct.tableName,
        ct.section,
        ct.waiter,
        formatCurrency(ct.totalAmount),
        formatCurrency(ct.discountAmount),
        formatCurrency(ct.netAmount),
        PAYMENT_METHOD_LABELS[ct.payment.method] || ct.payment.method,
        formatIstanbulDateTime(ct.closedAt),
      ]),
      [],
      ["İptal Edilen Ürün", "Adet", "Masa", "Sebep", "İptal Eden", "Tutar (TL)"],
      ...filteredCancelledItems.map((ci) => [
        ci.orderItem.productName,
        String(ci.orderItem.quantity),
        ci.tableName,
        ci.reason,
        ci.cancelledBy,
        formatCurrency(
          fromMinorUnits(toMinorUnits(ci.orderItem.price) * ci.orderItem.quantity),
        ),
      ]),
    ]
    const csvContent =
      "\uFEFF" +
      rows.map((r) => r.map((c) => escapeCsvCell(c)).join(";")).join("\r\n")
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `rapor-${getIstanbulYmd(new Date())}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handlePrintPdf = () => {
    const printWindow = window.open("", "_blank")
    if (!printWindow) return
    const safeTitleName = escapeHtml(settings.name || "Corder POS")
    const safeHeaderName = escapeHtml(settings.name || "Restoran")
    const safeGeneratedAt = escapeHtml(formatIstanbulDateTime(new Date()))
    const rowsHtml = filteredClosedTables
      .map(
        (ct) => `
        <tr>
          <td>${escapeHtml(ct.tableName)}</td>
          <td>${escapeHtml(ct.waiter)}</td>
          <td style="text-align:right">₺${escapeHtml(formatCurrency(ct.totalAmount))}</td>
          <td style="text-align:right">₺${escapeHtml(formatCurrency(ct.discountAmount))}</td>
          <td style="text-align:right;font-weight:bold">₺${escapeHtml(formatCurrency(ct.netAmount))}</td>
          <td>${escapeHtml(PAYMENT_METHOD_LABELS[ct.payment.method] || ct.payment.method)}</td>
          <td>${escapeHtml(formatIstanbulDateTime(ct.closedAt))}</td>
        </tr>`,
      )
      .join("")
    const topProductsHtml = allSoldProducts
      .map(
        (p) =>
          `<tr><td>${escapeHtml(p.name)}</td><td>${escapeHtml(p.categoryName)}</td><td style="text-align:right">${escapeHtml(p.quantity)}</td>${canViewFinancial ? `<td style="text-align:right">₺${escapeHtml(formatCurrency(p.netRevenue))}</td>` : ""}</tr>`,
      )
      .join("")
    const paymentMethodsHtml = filteredReport.paymentBreakdown
      .map(
        (p) =>
          `<tr><td>${escapeHtml(PAYMENT_METHOD_LABELS[p.method] || p.method)}</td><td style="text-align:right">${escapeHtml(p.count)}</td><td style="text-align:right">₺${escapeHtml(formatCurrency(p.total))}</td></tr>`,
      )
      .join("")
    printWindow.document.write(`
      <!DOCTYPE html>
      <html lang="tr">
        <head>
          <meta charset="utf-8" />
          <title>Rapor - ${safeTitleName}</title>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; padding: 24px; color: #1d1d1f; }
            h1 { font-size: 18px; margin: 0 0 4px; }
            h2 { font-size: 14px; margin: 18px 0 8px; }
            p.sub { font-size: 12px; color: #666; margin: 0 0 16px; }
            .cards { display: flex; gap: 12px; margin-bottom: 20px; flex-wrap: wrap; }
            .card { border: 1px solid #ddd; border-radius: 8px; padding: 10px 14px; min-width: 120px; }
            .card .lbl { font-size: 11px; color: #666; }
            .card .val { font-size: 16px; font-weight: bold; margin-top: 4px; }
            table { width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 16px; }
            th, td { border-bottom: 1px solid #eee; padding: 6px 8px; text-align: left; }
            th { background: #f5f5f7; font-weight: 600; }
          </style>
        </head>
        <body>
          <h1>${safeHeaderName} - Satış Raporu</h1>
          <p class="sub">Oluşturulma: ${safeGeneratedAt}</p>
          <div class="cards">
            <div class="card"><div class="lbl">Toplam Ciro</div><div class="val">₺${escapeHtml(formatCurrency(filteredReport.totalRevenue))}</div></div>
            <div class="card"><div class="lbl">Sipariş Sayısı</div><div class="val">${escapeHtml(filteredReport.totalOrders)}</div></div>
            <div class="card"><div class="lbl">Kapanan Masa</div><div class="val">${escapeHtml(filteredReport.totalTables)}</div></div>
            <div class="card"><div class="lbl">İptal Tutarı</div><div class="val">₺${escapeHtml(formatCurrency(filteredReport.cancelledAmount))}</div></div>
            <div class="card"><div class="lbl">İndirim Tutarı</div><div class="val">₺${escapeHtml(formatCurrency(filteredReport.discountAmount))}</div></div>
          </div>
          ${paymentMethodsHtml ? `<h2>Ödeme Yöntemi Dağılımı</h2><table><thead><tr><th>Ödeme Yöntemi</th><th style="text-align:right">İşlem</th><th style="text-align:right">Toplam</th></tr></thead><tbody>${paymentMethodsHtml}</tbody></table>` : ""}
          ${topProductsHtml ? `<h2>Satılan Tüm Ürünler (${allSoldProducts.length} çeşit)</h2><table><thead><tr><th>Ürün</th><th>Kategori</th><th style="text-align:right">Adet</th>${canViewFinancial ? '<th style="text-align:right">Net Satış</th>' : ""}</tr></thead><tbody>${topProductsHtml}</tbody></table>` : ""}
          <h2>Kapanan Masalar</h2>
          <table>
            <thead>
              <tr>
                <th>Masa</th><th>Garson</th><th style="text-align:right">Tutar</th><th style="text-align:right">İndirim</th><th style="text-align:right">Net</th><th>Ödeme</th><th>Tarih/Saat</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </body>
      </html>
    `)
    printWindow.document.close()
    printWindow.print()
  }

  return (
    <div className="h-full flex flex-col">
      <div className="flex-shrink-0 border-b border-[#d1d1d6]/60 bg-white/70 backdrop-blur-xl px-3.5 sm:px-5 py-2.5 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3 flex-wrap">
          <Filter className="w-3.5 h-3.5 text-[#86868b]" />
          <CustomSelect
            value={filterDate}
            onChange={(e) => setFilterDate(e.target.value)}
            className="h-[30px] px-2.5 text-[12px] bg-[#f5f5f7] rounded-lg border border-[#d1d1d6]/60 focus:outline-none focus:border-[#e63462]/50 cursor-pointer"
          >
            <option value="today">Bugün</option>
            <option value="yesterday">Dün</option>
            <option value="week">Son 7 Gün</option>
            <option value="month">Son 30 Gün</option>
            <option value="custom">Özel Tarih</option>
            <option value="all">Tümü</option>
          </CustomSelect>
          {filterDate === "custom" && (
            <>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] text-[#86868b]">Başlangıç:</span>
                <CustomDatePicker value={customStartDate.slice(0, 10)} onChange={(e) => setCustomStartDate(e.target.value)} className="h-[30px] px-2.5 text-[11px] bg-[#f5f5f7] rounded-lg border border-[#d1d1d6]/60 focus:outline-none focus:border-[#e63462]/50" />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] text-[#86868b]">Bitiş:</span>
                <CustomDatePicker value={customEndDate.slice(0, 10)} onChange={(e) => setCustomEndDate(e.target.value)} className="h-[30px] px-2.5 text-[11px] bg-[#f5f5f7] rounded-lg border border-[#d1d1d6]/60 focus:outline-none focus:border-[#e63462]/50" />
              </div>
            </>
          )}
          <span className="text-[11px] text-[#86868b] ml-2">
            {filteredClosedTables.length} kapanan masa · {filteredReport.totalOrders} mutfak fişi
            {canViewFinancial
              ? ` | \u20BA${formatCurrency(filteredReport.totalRevenue)}`
              : ""}
          </span>
        </div>
        <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
          <div className="hidden sm:flex items-center gap-2 text-[12px] text-[#86868b]">
            <Clock className="w-3.5 h-3.5" />
            {new Date().toLocaleDateString("tr-TR", {
              timeZone: ISTANBUL_TZ,
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
          </div>
          <div className="hidden sm:block h-4 w-px bg-[#d1d1d6]/60" />
          <button onClick={handleExportCsv} className="h-[28px] px-2.5 flex items-center gap-1.5 text-[11px] font-medium text-[#86868b] hover:bg-black/[0.04] rounded-md transition-colors">
            <Download className="w-3 h-3" /> CSV (Excel)
          </button>
          <button onClick={handlePrintPdf} className="h-[28px] px-2.5 flex items-center gap-1.5 text-[11px] font-medium text-[#86868b] hover:bg-black/[0.04] rounded-md transition-colors">
            <Printer className="w-3 h-3" /> Yazdır / PDF
          </button>
        </div>
      </div>

      <div className="flex-shrink-0 bg-white/50 border-b border-[#d1d1d6]/40 px-3.5 sm:px-5 py-2.5 flex gap-1.5 overflow-x-auto">
        {availableTabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-3.5 py-[5px] rounded-lg text-[12px] font-medium transition-colors flex-shrink-0 ${activeTab === tab.id ? "bg-[#e63462] text-white" : "text-[#86868b] hover:bg-black/[0.04]"}`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-auto p-3.5 sm:p-5">
        <div className="w-full flex flex-col gap-5">
          {activeTab === "daily" && (
            <>
              <div className={`grid grid-cols-1 sm:grid-cols-2 gap-3 ${summaryCards.length === 5 ? "lg:grid-cols-5" : "lg:grid-cols-3"}`}>
                {summaryCards.map((card) => {
                  const Icon = card.icon
                  return (
                    <div key={card.label} className="bg-white rounded-xl border border-[#d1d1d6]/60 p-4">
                      <div className="flex items-center gap-2 mb-2">
                        <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ backgroundColor: `${card.color}15` }}>
                          <Icon className="w-3.5 h-3.5" style={{ color: card.color }} />
                        </div>
                        <span className="text-[11px] text-[#86868b] font-medium">
                          {card.label}
                        </span>
                      </div>
                      <p className="text-[20px] font-bold text-[#1d1d1f]">
                        {card.value}
                      </p>
                    </div>
                  )
                })}
              </div>

              {canViewFinancial && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="bg-white rounded-xl border border-[#d1d1d6]/60 p-4">
                    <h3 className="text-[13px] font-semibold text-[#1d1d1f] mb-3">Saatlik Ciro</h3>
                    <ResponsiveContainer width="100%" height={220}>
                      <AreaChart data={filteredReport.hourlyRevenue}>
                        <defs>
                          <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#e63462" stopOpacity={0.15} />
                            <stop offset="95%" stopColor="#e63462" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                        <XAxis dataKey="hour" tick={{ fontSize: 10, fill: "#86868b" }} />
                        <YAxis tick={{ fontSize: 10, fill: "#86868b" }} />
                        <Tooltip formatter={(v: number) => [ `\u20BA${formatCurrency(v)}`, "Ciro", ]} contentStyle={{ fontSize: 12, borderRadius: 8, border: "1px solid #f0f0f0", }} />
                        <Area type="monotone" dataKey="revenue" stroke="#e63462" strokeWidth={2} fill="url(#areaGrad)" />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="bg-white rounded-xl border border-[#d1d1d6]/60 p-4">
                    <h3 className="text-[13px] font-semibold text-[#1d1d1f] mb-3">Ödeme Yöntemi Dağılımı</h3>
                    <ResponsiveContainer width="100%" height={220}>
                      <PieChart>
                        <Pie data={paymentPieData} dataKey="total" nameKey="label" cx="50%" cy="50%" outerRadius={75} innerRadius={40} label={({ label, percent }) => `${label} ${(percent * 100).toFixed(0)}%` } labelLine={false} fontSize={10}>
                          {paymentPieData.map((_, i) => (
                            <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip formatter={(v: number) => [ `\u20BA${formatCurrency(v)}`, ]} contentStyle={{ fontSize: 12, borderRadius: 8, border: "1px solid #f0f0f0", }} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}

              <div className="bg-white rounded-xl border border-[#d1d1d6]/60 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div>
                    <h3 className="text-[13px] font-semibold text-[#1d1d1f]">En Çok Satan İlk 10 Ürün</h3>
                    <p className="text-[11px] text-[#86868b]">
                      Toplam {allSoldProducts.length} çeşit ürün satıldı
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab("products")}
                    className="h-[28px] px-2.5 inline-flex items-center gap-1 rounded-lg bg-[#e63462]/10 text-[#e63462] text-[11.5px] font-semibold hover:bg-[#e63462]/15 transition-colors"
                  >
                    Tüm Satılan Ürünleri Gör ({allSoldProducts.length})
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={filteredReport.topProducts} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                    <XAxis type="number" tick={{ fontSize: 10, fill: "#86868b" }} />
                    <YAxis dataKey="name" type="category" tick={{ fontSize: 11, fill: "#1d1d1f" }} width={120} />
                    <Tooltip formatter={(v: number) => [ canViewFinancial ? `\u20BA${formatCurrency(v)}` : `${v}`, canViewFinancial ? "Ciro" : "Adet", ]} contentStyle={{ fontSize: 12, borderRadius: 8, border: "1px solid #f0f0f0", }} />
                    <Bar dataKey={canViewFinancial ? "revenue" : "quantity"} fill="#e63462" radius={[0, 4, 4, 0]} barSize={18} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </>
          )}

          {activeTab === "products" && (canViewOperational || canViewFinancial) && (
            <ProductSalesTab
              dateBounds={dateBounds}
              dateLabel={dateLabel}
              canViewFinancial={canViewFinancial}
              restaurantName={settings.name || "Restoran"}
            />
          )}

          {activeTab === "period" && canViewFinancial && (
            <PeriodComparisonTab allPeriodReports={allPeriodReports} />
          )}
          {activeTab === "trends" && (
            <ProductTrendsTab productTrends={productTrends} />
          )}
          {activeTab === "density" && (
            <HourlyDensityTab hourlyDensity={hourlyDensity} />
          )}
          {activeTab === "waiters" && canViewStaffPerf && (
            <StaffSalesCommissionTab
              dateBounds={dateBounds}
              dateLabel={dateLabel}
              canViewFinancial={canViewFinancial}
              canManageSettings={canManageSettings}
              restaurantName={settings.name || "Restoran"}
            />
          )}
          {activeTab === "history" && (
            <HistoryTab closedTables={filteredClosedTables} cancelledItems={filteredCancelledItems} ledgerCustomers={ledgerCustomers} />
          )}
        </div>
      </div>
    </div>
  )
}
