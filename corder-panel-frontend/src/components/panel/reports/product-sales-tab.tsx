import { useCallback, useEffect, useMemo, useState } from "react"
import {
  Ban,
  Clock,
  Download,
  Layers,
  Loader2,
  Package,
  Printer,
  RefreshCw,
  Search,
  ShoppingBag,
  TrendingUp,
} from "lucide-react"
import { usePanelAuth } from "@/lib/panel-auth"
import { api } from "@/lib/api"
import type { ProductSalesReportResponseDto } from "@/lib/api/system.api"
import { formatCurrency, formatIstanbulDateTime, getIstanbulYmd } from "@/lib/format"
import { escapeHtml } from "@/lib/qr-svg"
import { CustomSelect } from "@/components/ui/custom-inputs"
import { PaginationBar } from "@/components/ui/pagination-bar"

type ProductSortKey = "net_desc" | "qty_desc" | "name_asc" | "cancel_desc"

function escapeCsvCell(val: string | number): string {
  const str = String(val ?? "")
  if (str.includes(";") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

export function ProductSalesTab(props: {
  dateBounds: { from: Date; to: Date } | null
  dateLabel: string
  canViewFinancial: boolean
  restaurantName: string
}) {
  const { dateBounds, dateLabel, canViewFinancial, restaurantName } = props
  const { token } = usePanelAuth()

  const [report, setReport] = useState<ProductSalesReportResponseDto | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState("")
  const [selectedCategory, setSelectedCategory] = useState("ALL")
  const [sortBy, setSortBy] = useState<ProductSortKey>(
    canViewFinancial ? "net_desc" : "qty_desc",
  )
  const [page, setPage] = useState(1)
  const pageSize = 25

  const fromIso = dateBounds?.from?.toISOString() ?? ""
  const toIso = dateBounds?.to?.toISOString() ?? ""

  const loadReport = useCallback(async () => {
    if (!token) return
    setLoading(true)
    setError(null)
    try {
      const res = await api.reports.productSales(
        token,
        fromIso && toIso ? { from: fromIso, to: toIso } : undefined,
      )
      setReport(res)
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Satılan ürünler raporu yüklenemedi",
      )
    } finally {
      setLoading(false)
    }
  }, [token, fromIso, toIso])

  useEffect(() => {
    void loadReport()
  }, [loadReport])

  useEffect(() => {
    setPage(1)
  }, [search, selectedCategory, sortBy, fromIso, toIso])

  const filteredProducts = useMemo(() => {
    const base = report?.products ?? []
    const q = search.trim().toLocaleLowerCase("tr-TR")
    const list = base.filter((p) => {
      if (selectedCategory !== "ALL") {
        const catKey = p.categoryId || p.categoryName
        if (catKey !== selectedCategory) return false
      }
      if (!q) return true
      return (
        p.productName.toLocaleLowerCase("tr-TR").includes(q) ||
        p.categoryName.toLocaleLowerCase("tr-TR").includes(q)
      )
    })

    return [...list].sort((a, b) => {
      if (sortBy === "qty_desc") {
        return (
          b.quantity - a.quantity ||
          b.netSales - a.netSales ||
          a.productName.localeCompare(b.productName, "tr-TR")
        )
      }
      if (sortBy === "name_asc") {
        return a.productName.localeCompare(b.productName, "tr-TR")
      }
      if (sortBy === "cancel_desc") {
        return (
          b.cancelledCount - a.cancelledCount ||
          b.cancelledAmount - a.cancelledAmount ||
          b.quantity - a.quantity
        )
      }
      return (
        b.netSales - a.netSales ||
        b.quantity - a.quantity ||
        a.productName.localeCompare(b.productName, "tr-TR")
      )
    })
  }, [report?.products, search, selectedCategory, sortBy])

  const pagedProducts = useMemo(() => {
    const start = (page - 1) * pageSize
    return filteredProducts.slice(start, start + pageSize)
  }, [filteredProducts, page])

  const topProduct = useMemo(() => {
    const sold = (report?.products ?? []).filter((p) => p.quantity > 0)
    if (sold.length === 0) return null
    return [...sold].sort(
      (a, b) => b.quantity - a.quantity || b.netSales - a.netSales,
    )[0]
  }, [report?.products])

  const handleExportCsv = () => {
    if (!report) return
    const rows: Array<Array<string | number>> = [
      ["Gün Sonu Satılan Ürünler Raporu", restaurantName || "Restoran"],
      ["Dönem", dateLabel],
      ["Oluşturulma", formatIstanbulDateTime(new Date())],
      ["Kapanan Adisyon", report.summary.checksCount],
      ["Ürün Çeşidi", report.summary.productVarietyCount],
      ["Toplam Satılan Adet", report.summary.totalQuantitySold],
      ...(canViewFinancial
        ? [
            ["Brüt Satış (TL)", formatCurrency(report.summary.totalGrossSales)],
            ["İndirim (TL)", formatCurrency(report.summary.totalDiscount)],
            ["Net Satış (TL)", formatCurrency(report.summary.totalNetSales)],
          ]
        : []),
      [],
      [
        "Kategori",
        "Çeşit Sayısı",
        "Satılan Adet",
        ...(canViewFinancial ? ["Brüt Satış (TL)", "Net Satış (TL)", "Pay (%)"] : []),
        "İptal Adet",
      ],
      ...report.categories.map((c) => [
        c.categoryName,
        c.productCount,
        c.quantity,
        ...(canViewFinancial
          ? [
              formatCurrency(c.grossSales),
              formatCurrency(c.netSales),
              `${c.revenueSharePct}%`,
            ]
          : []),
        c.cancelledCount,
      ]),
      [],
      [
        "Ürün Adı",
        "Kategori",
        "Satılan Adet",
        ...(canViewFinancial
          ? [
              "Ort. Birim Fiyat (TL)",
              "Brüt Satış (TL)",
              "İndirim Payı (TL)",
              "Net Satış (TL)",
              "Ciro Payı (%)",
            ]
          : []),
        "İptal Adet",
        ...(canViewFinancial ? ["İptal Tutarı (TL)"] : []),
        "Açık Masada Bekleyen Adet",
      ],
      ...filteredProducts.map((p) => [
        p.productName,
        p.categoryName,
        p.quantity,
        ...(canViewFinancial
          ? [
              formatCurrency(p.unitPriceAvg),
              formatCurrency(p.grossSales),
              formatCurrency(p.discountShare),
              formatCurrency(p.netSales),
              `${p.revenueSharePct}%`,
            ]
          : []),
        p.cancelledCount,
        ...(canViewFinancial ? [formatCurrency(p.cancelledAmount)] : []),
        p.openOrdersCount,
      ]),
    ]

    const csv =
      "\uFEFF" +
      rows.map((r) => r.map((c) => escapeCsvCell(c)).join(";")).join("\r\n")
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `satilan-urunler-${getIstanbulYmd(new Date())}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handlePrintPdf = () => {
    if (!report) return
    const printWin = window.open("", "_blank")
    if (!printWin) return
    const safeName = escapeHtml(restaurantName || "Restoran")
    const safeDate = escapeHtml(dateLabel)
    const safeCreated = escapeHtml(formatIstanbulDateTime(new Date()))
    const categoryRows = report.categories
      .map(
        (c) => `
        <tr>
          <td><strong>${escapeHtml(c.categoryName)}</strong></td>
          <td style="text-align:right">${c.productCount}</td>
          <td style="text-align:right">${c.quantity}</td>
          ${
            canViewFinancial
              ? `<td style="text-align:right">₺${escapeHtml(formatCurrency(c.netSales))}</td>
                 <td style="text-align:right">%${escapeHtml(c.revenueSharePct)}</td>`
              : ""
          }
          <td style="text-align:right">${c.cancelledCount}</td>
        </tr>`,
      )
      .join("")
    const productRows = filteredProducts
      .map(
        (p, idx) => `
        <tr>
          <td>${idx + 1}</td>
          <td><strong>${escapeHtml(p.productName)}</strong></td>
          <td>${escapeHtml(p.categoryName)}</td>
          <td style="text-align:right;font-weight:600">${p.quantity}</td>
          ${
            canViewFinancial
              ? `<td style="text-align:right">₺${escapeHtml(formatCurrency(p.unitPriceAvg))}</td>
                 <td style="text-align:right">₺${escapeHtml(formatCurrency(p.grossSales))}</td>
                 <td style="text-align:right">₺${escapeHtml(formatCurrency(p.discountShare))}</td>
                 <td style="text-align:right;font-weight:bold">₺${escapeHtml(formatCurrency(p.netSales))}</td>
                 <td style="text-align:right">%${escapeHtml(p.revenueSharePct)}</td>`
              : ""
          }
          <td style="text-align:right">${p.cancelledCount > 0 ? p.cancelledCount : "-"}</td>
          <td style="text-align:right">${p.openOrdersCount > 0 ? p.openOrdersCount : "-"}</td>
        </tr>`,
      )
      .join("")

    printWin.document.write(`
      <!DOCTYPE html>
      <html lang="tr">
        <head>
          <meta charset="utf-8" />
          <title>Satılan Ürünler Raporu - ${safeName}</title>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; padding: 24px; color: #1d1d1f; }
            h1 { font-size: 18px; margin: 0 0 4px; }
            h2 { font-size: 14px; margin: 18px 0 8px; }
            p.sub { font-size: 12px; color: #666; margin: 0 0 14px; }
            .cards { display: flex; gap: 10px; margin-bottom: 16px; flex-wrap: wrap; }
            .card { border: 1px solid #ddd; border-radius: 8px; padding: 8px 12px; min-width: 130px; }
            .card .lbl { font-size: 11px; color: #666; }
            .card .val { font-size: 15px; font-weight: bold; margin-top: 2px; }
            table { width: 100%; border-collapse: collapse; font-size: 11.5px; margin-bottom: 16px; }
            th, td { border-bottom: 1px solid #eee; padding: 6px 8px; text-align: left; }
            th { background: #f5f5f7; font-weight: 600; }
          </style>
        </head>
        <body>
          <h1>${safeName} - Gün Sonu Satılan Ürünler Dökümü</h1>
          <p class="sub">Dönem: ${safeDate} · Kapanan Adisyon: ${report.summary.checksCount} · Oluşturulma: ${safeCreated}</p>
          <div class="cards">
            <div class="card"><div class="lbl">Satılan Toplam Adet</div><div class="val">${report.summary.totalQuantitySold} adet (${report.summary.productVarietyCount} çeşit)</div></div>
            ${
              canViewFinancial
                ? `<div class="card"><div class="lbl">Net Ürün Satışı</div><div class="val">₺${escapeHtml(formatCurrency(report.summary.totalNetSales))}</div></div>`
                : ""
            }
            <div class="card"><div class="lbl">İptal Edilen</div><div class="val">${report.summary.totalCancelledCount} adet</div></div>
          </div>
          ${
            categoryRows
              ? `<h2>Kategori Özeti</h2>
                 <table>
                   <thead>
                     <tr>
                       <th>Kategori</th>
                       <th style="text-align:right">Çeşit</th>
                       <th style="text-align:right">Satılan Adet</th>
                       ${canViewFinancial ? '<th style="text-align:right">Net Satış</th><th style="text-align:right">Pay</th>' : ""}
                       <th style="text-align:right">İptal Adet</th>
                     </tr>
                   </thead>
                   <tbody>${categoryRows}</tbody>
                 </table>`
              : ""
          }
          <h2>Tüm Satılan Ürünler (${filteredProducts.length})</h2>
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Ürün</th>
                <th>Kategori</th>
                <th style="text-align:right">Adet</th>
                ${
                  canViewFinancial
                    ? '<th style="text-align:right">Ort. Fiyat</th><th style="text-align:right">Brüt</th><th style="text-align:right">İndirim</th><th style="text-align:right">Net Satış</th><th style="text-align:right">Pay</th>'
                    : ""
                }
                <th style="text-align:right">İptal</th>
                <th style="text-align:right">Açık Masa</th>
              </tr>
            </thead>
            <tbody>${productRows}</tbody>
          </table>
        </body>
      </html>
    `)
    printWin.document.close()
    printWin.print()
  }

  const summary = report?.summary
  const categories = report?.categories ?? []

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="bg-white rounded-xl border border-[#d1d1d6]/60 p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[240px]">
          <div className="relative flex-1 max-w-[280px] min-w-[180px]">
            <Search className="w-3.5 h-3.5 text-[#86868b] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Ürün veya kategori ara..."
              className="w-full h-[32px] pl-8 pr-3 text-[12px] bg-[#f5f5f7] rounded-lg border border-[#d1d1d6]/60 focus:outline-none focus:border-[#e63462]/50"
            />
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-medium text-[#86868b]">Sırala:</span>
            <CustomSelect
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as ProductSortKey)}
              className="h-[32px] px-2.5 text-[12px] bg-[#f5f5f7] rounded-lg border border-[#d1d1d6]/60 focus:outline-none focus:border-[#e63462]/50"
            >
              {canViewFinancial && (
                <option value="net_desc">Net Satış (Azalan)</option>
              )}
              <option value="qty_desc">Satış Adedi (Azalan)</option>
              <option value="name_asc">Ürün Adı (A-Z)</option>
              <option value="cancel_desc">İptal Adedi (Azalan)</option>
            </CustomSelect>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => void loadReport()}
            disabled={loading}
            className="h-[32px] px-3 flex items-center gap-1.5 text-[12px] font-medium text-[#1d1d1f] bg-[#f5f5f7] hover:bg-[#e5e5ea] rounded-lg transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Yenile
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={!report}
            className="h-[32px] px-3 flex items-center gap-1.5 text-[12px] font-medium text-[#1d1d1f] bg-[#f5f5f7] hover:bg-[#e5e5ea] rounded-lg transition-colors disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" /> Ürün CSV (Excel)
          </button>
          <button
            type="button"
            onClick={handlePrintPdf}
            disabled={!report}
            className="h-[32px] px-3 flex items-center gap-1.5 text-[12px] font-semibold text-white bg-[#e63462] hover:bg-[#d12b56] rounded-lg transition-colors disabled:opacity-50"
          >
            <Printer className="w-3.5 h-3.5" /> Ürün Dökümü Yazdır / PDF
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-white rounded-xl border border-[#d1d1d6]/60 p-4">
          <div className="flex items-center gap-2 mb-1.5">
            <div className="w-7 h-7 rounded-lg bg-[#e63462]/10 flex items-center justify-center">
              <ShoppingBag className="w-3.5 h-3.5 text-[#e63462]" />
            </div>
            <span className="text-[11px] font-medium text-[#86868b]">
              Satılan Ürün Adedi
            </span>
          </div>
          <p className="text-[20px] font-bold text-[#1d1d1f] tabular-nums">
            {summary?.totalQuantitySold ?? 0} adet
          </p>
          <p className="text-[11px] text-[#86868b] mt-0.5">
            {summary?.productVarietyCount ?? 0} farklı ürün ·{" "}
            {summary?.checksCount ?? 0} adisyon
          </p>
        </div>

        {canViewFinancial && (
          <div className="bg-white rounded-xl border border-[#d1d1d6]/60 p-4">
            <div className="flex items-center gap-2 mb-1.5">
              <div className="w-7 h-7 rounded-lg bg-[#007aff]/10 flex items-center justify-center">
                <TrendingUp className="w-3.5 h-3.5 text-[#007aff]" />
              </div>
              <span className="text-[11px] font-medium text-[#86868b]">
                Toplam Net Ürün Satışı
              </span>
            </div>
            <p className="text-[20px] font-bold text-[#1d1d1f] tabular-nums">
              {"\u20BA"}
              {formatCurrency(summary?.totalNetSales ?? 0)}
            </p>
            <p className="text-[11px] text-[#86868b] mt-0.5">
              Brüt: {"\u20BA"}
              {formatCurrency(summary?.totalGrossSales ?? 0)} · İndirim: {"\u20BA"}
              {formatCurrency(summary?.totalDiscount ?? 0)}
            </p>
          </div>
        )}

        <div className="bg-white rounded-xl border border-[#d1d1d6]/60 p-4">
          <div className="flex items-center gap-2 mb-1.5">
            <div className="w-7 h-7 rounded-lg bg-[#34c759]/10 flex items-center justify-center">
              <Package className="w-3.5 h-3.5 text-[#34c759]" />
            </div>
            <span className="text-[11px] font-medium text-[#86868b]">
              En Çok Satan Ürün
            </span>
          </div>
          <p className="text-[15px] font-bold text-[#1d1d1f] truncate">
            {topProduct ? topProduct.productName : "-"}
          </p>
          <p className="text-[11px] text-[#86868b] mt-0.5 tabular-nums">
            {topProduct
              ? `${topProduct.quantity} adet${
                  canViewFinancial
                    ? ` · \u20BA${formatCurrency(topProduct.netSales)}`
                    : ""
                }`
              : "Henüz satış yok"}
          </p>
        </div>

        <div className="bg-white rounded-xl border border-[#d1d1d6]/60 p-4">
          <div className="flex items-center gap-2 mb-1.5">
            <div className="w-7 h-7 rounded-lg bg-red-50 flex items-center justify-center">
              <Ban className="w-3.5 h-3.5 text-red-500" />
            </div>
            <span className="text-[11px] font-medium text-[#86868b]">
              İptal Edilen Ürün
            </span>
          </div>
          <p className="text-[20px] font-bold text-[#1d1d1f] tabular-nums">
            {summary?.totalCancelledCount ?? 0} adet
          </p>
          {canViewFinancial && (
            <p className="text-[11px] text-[#86868b] mt-0.5 tabular-nums">
              Tutar: {"\u20BA"}
              {formatCurrency(summary?.totalCancelledAmount ?? 0)}
            </p>
          )}
        </div>

        <div className="bg-white rounded-xl border border-[#d1d1d6]/60 p-4">
          <div className="flex items-center gap-2 mb-1.5">
            <div className="w-7 h-7 rounded-lg bg-amber-50 flex items-center justify-center">
              <Clock className="w-3.5 h-3.5 text-amber-600" />
            </div>
            <span className="text-[11px] font-medium text-[#86868b]">
              Açık Masalarda Bekleyen
            </span>
          </div>
          <p className="text-[20px] font-bold text-[#1d1d1f] tabular-nums">
            {summary?.openOrdersItemsCount ?? 0} adet
          </p>
          {canViewFinancial && (
            <p className="text-[11px] text-[#86868b] mt-0.5 tabular-nums">
              Açık Tutar: {"\u20BA"}
              {formatCurrency(summary?.openOrdersAmount ?? 0)}
            </p>
          )}
        </div>
      </div>

      {/* Category Filter Strip */}
      {categories.length > 0 && (
        <div className="bg-white rounded-xl border border-[#d1d1d6]/60 p-3.5">
          <div className="flex items-center gap-2 mb-2.5">
            <Layers className="w-3.5 h-3.5 text-[#e63462]" />
            <span className="text-[12px] font-semibold text-[#1d1d1f]">
              Kategori Bazlı Satışlar ({categories.length} kategori)
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSelectedCategory("ALL")}
              className={`px-3 py-1.5 rounded-lg text-[11.5px] font-medium border transition-colors ${
                selectedCategory === "ALL"
                  ? "bg-[#e63462] text-white border-[#e63462]"
                  : "bg-[#f9f9fb] text-[#1d1d1f] border-[#e5e5ea] hover:bg-[#f0f0f5]"
              }`}
            >
              Tümü ({summary?.totalQuantitySold ?? 0} adet)
            </button>
            {categories.map((cat) => {
              const key = cat.categoryId || cat.categoryName
              const active = selectedCategory === key
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() =>
                    setSelectedCategory(active ? "ALL" : key)
                  }
                  className={`px-3 py-1.5 rounded-lg text-[11.5px] font-medium border transition-colors ${
                    active
                      ? "bg-[#e63462] text-white border-[#e63462]"
                      : "bg-[#f9f9fb] text-[#1d1d1f] border-[#e5e5ea] hover:bg-[#f0f0f5]"
                  }`}
                >
                  <span>{cat.categoryName}</span>
                  <span
                    className={`ml-1.5 text-[11px] ${
                      active ? "text-white/90" : "text-[#86868b]"
                    }`}
                  >
                    {cat.quantity} adet
                    {canViewFinancial
                      ? ` · \u20BA${formatCurrency(cat.netSales)}`
                      : ""}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 text-[12px] rounded-xl px-4 py-3">
          {error}
        </div>
      )}

      {/* Full Products Table */}
      <div className="bg-white rounded-xl border border-[#d1d1d6]/60 overflow-hidden">
        <div className="px-4 py-3 bg-[#f9f9f9] border-b border-[#f0f0f0] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-[13px] font-semibold text-[#1d1d1f]">
              Satılan Tüm Ürünler ({filteredProducts.length} çeşit)
            </h3>
            <p className="text-[11px] text-[#86868b]">
              Seçili tarih aralığındaki ({dateLabel}) kapanan adisyonlarda satılan tüm ürünlerin eksiksiz dökümü
            </p>
          </div>
        </div>

        {loading && !report ? (
          <div className="py-12 flex items-center justify-center gap-2 text-[13px] text-[#86868b]">
            <Loader2 className="w-4 h-4 animate-spin" />
            Satılan ürünler hesaplanıyor...
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="py-10 text-center text-[13px] text-[#86868b]">
            Seçilen kriterlere uygun satılan ürün bulunamadı.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px]">
              <thead>
                <tr className="border-b border-[#f0f0f0] bg-[#fcfcfd]">
                  <th className="text-left px-4 py-2.5 text-[11px] font-semibold text-[#86868b] uppercase tracking-wide w-10">
                    #
                  </th>
                  <th className="text-left px-4 py-2.5 text-[11px] font-semibold text-[#86868b] uppercase tracking-wide">
                    Ürün Adı
                  </th>
                  <th className="text-left px-4 py-2.5 text-[11px] font-semibold text-[#86868b] uppercase tracking-wide">
                    Kategori
                  </th>
                  <th className="text-right px-4 py-2.5 text-[11px] font-semibold text-[#86868b] uppercase tracking-wide">
                    Satılan Adet
                  </th>
                  {canViewFinancial && (
                    <>
                      <th className="text-right px-4 py-2.5 text-[11px] font-semibold text-[#86868b] uppercase tracking-wide">
                        Ort. Fiyat
                      </th>
                      <th className="text-right px-4 py-2.5 text-[11px] font-semibold text-[#86868b] uppercase tracking-wide">
                        Brüt Satış
                      </th>
                      <th className="text-right px-4 py-2.5 text-[11px] font-semibold text-[#86868b] uppercase tracking-wide">
                        İndirim Payı
                      </th>
                      <th className="text-right px-4 py-2.5 text-[11px] font-semibold text-[#86868b] uppercase tracking-wide">
                        Net Satış
                      </th>
                      <th className="text-right px-4 py-2.5 text-[11px] font-semibold text-[#86868b] uppercase tracking-wide">
                        Ciro Payı
                      </th>
                    </>
                  )}
                  <th className="text-right px-4 py-2.5 text-[11px] font-semibold text-[#86868b] uppercase tracking-wide">
                    İptal
                  </th>
                  <th className="text-right px-4 py-2.5 text-[11px] font-semibold text-[#86868b] uppercase tracking-wide">
                    Açık Masa
                  </th>
                </tr>
              </thead>
              <tbody>
                {pagedProducts.map((p, idx) => {
                  const rowIndex = (page - 1) * pageSize + idx + 1
                  return (
                    <tr
                      key={p.productId || p.productName}
                      className={`border-b border-[#f0f0f0] ${
                        idx % 2 === 1 ? "bg-[#fafafa]" : ""
                      }`}
                    >
                      <td className="px-4 py-2.5 text-[12px] text-[#86868b] tabular-nums">
                        {rowIndex}
                      </td>
                      <td className="px-4 py-2.5 text-[13px] font-semibold text-[#1d1d1f]">
                        {p.productName}
                      </td>
                      <td className="px-4 py-2.5 text-[12px]">
                        <span className="inline-block px-2 py-0.5 rounded bg-[#f5f5f7] text-[#1d1d1f] text-[11px] font-medium">
                          {p.categoryName}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-[13px] text-right font-bold text-[#e63462] tabular-nums">
                        {p.quantity} adet
                      </td>
                      {canViewFinancial && (
                        <>
                          <td className="px-4 py-2.5 text-[12px] text-right text-[#86868b] tabular-nums">
                            {"\u20BA"}
                            {formatCurrency(p.unitPriceAvg)}
                          </td>
                          <td className="px-4 py-2.5 text-[12px] text-right text-[#1d1d1f] tabular-nums">
                            {"\u20BA"}
                            {formatCurrency(p.grossSales)}
                          </td>
                          <td className="px-4 py-2.5 text-[12px] text-right text-amber-600 tabular-nums">
                            {p.discountShare > 0
                              ? `-\u20BA${formatCurrency(p.discountShare)}`
                              : "-"}
                          </td>
                          <td className="px-4 py-2.5 text-[13px] text-right font-bold text-[#1d1d1f] tabular-nums">
                            {"\u20BA"}
                            {formatCurrency(p.netSales)}
                          </td>
                          <td className="px-4 py-2.5 text-[12px] text-right text-[#86868b] tabular-nums">
                            %{p.revenueSharePct}
                          </td>
                        </>
                      )}
                      <td className="px-4 py-2.5 text-[12px] text-right tabular-nums">
                        {p.cancelledCount > 0 ? (
                          <span className="text-red-500 font-medium">
                            {p.cancelledCount} ad
                            {canViewFinancial
                              ? ` (\u20BA${formatCurrency(p.cancelledAmount)})`
                              : ""}
                          </span>
                        ) : (
                          <span className="text-[#86868b]">-</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-[12px] text-right tabular-nums">
                        {p.openOrdersCount > 0 ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded bg-amber-50 text-amber-700 text-[11px] font-medium">
                            {p.openOrdersCount} ad
                          </span>
                        ) : (
                          <span className="text-[#86868b]">-</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        {filteredProducts.length > pageSize && (
          <div className="px-4 pb-3">
            <PaginationBar
              currentPage={page}
              totalItems={filteredProducts.length}
              pageSize={pageSize}
              onPageChange={setPage}
              itemLabel="ürün"
            />
          </div>
        )}
      </div>
    </div>
  )
}
