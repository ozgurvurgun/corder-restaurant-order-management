import { useCallback, useEffect, useMemo, useState } from "react"
import { Download, Loader2, Package, Printer, RefreshCw, Search } from "lucide-react"
import { useBossStore } from "@/lib/boss-store"
import { bossApi } from "@/lib/api"
import type { BossProductSalesReportResponseDto } from "@/lib/types"
import { formatIstanbulDateTime, formatMoney } from "@/lib/format"
import { PaginationBar } from "./ui/pagination-bar"

function escapeHtml(raw: string | number): string {
  return String(raw ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

function escapeCsvCell(val: string | number): string {
  const str = String(val ?? "")
  if (str.includes(";") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

export function BossProductSalesSection() {
  const { selectedBranchId, effectiveBranch, branches, dateFilterBounds } = useBossStore()
  const [report, setReport] = useState<BossProductSalesReportResponseDto | null>(null)
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState("")
  const [selectedCategory, setSelectedCategory] = useState("ALL")
  const [page, setPage] = useState(1)
  const pageSize = 20

  const branchLabel =
    selectedBranchId === "ALL"
      ? `Tüm Şubeler (${branches.length})`
      : effectiveBranch?.name || "Şube"

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const res = await bossApi.productSales.get(selectedBranchId, {
        from: dateFilterBounds.from,
        to: dateFilterBounds.to,
      })
      setReport(res)
    } catch {
      setReport(null)
    } finally {
      setLoading(false)
    }
  }, [selectedBranchId, dateFilterBounds.from, dateFilterBounds.to])

  useEffect(() => {
    void loadData()
  }, [loadData])

  useEffect(() => {
    setPage(1)
  }, [search, selectedCategory, selectedBranchId, dateFilterBounds.from, dateFilterBounds.to])

  const filteredProducts = useMemo(() => {
    const base = report?.products ?? []
    const q = search.trim().toLocaleLowerCase("tr-TR")
    return base.filter((p) => {
      if (selectedCategory !== "ALL") {
        const key = p.categoryId || p.categoryName
        if (key !== selectedCategory) return false
      }
      if (!q) return true
      return (
        p.productName.toLocaleLowerCase("tr-TR").includes(q) ||
        p.categoryName.toLocaleLowerCase("tr-TR").includes(q)
      )
    })
  }, [report?.products, search, selectedCategory])

  const pagedProducts = useMemo(() => {
    const start = (page - 1) * pageSize
    return filteredProducts.slice(start, start + pageSize)
  }, [filteredProducts, page])

  const handleExportCsv = () => {
    if (!report) return
    const rows: Array<Array<string | number>> = [
      ["Gün Sonu / Dönem Satılan Ürünler", branchLabel],
      ["Dönem", dateFilterBounds.label],
      ["Oluşturulma", formatIstanbulDateTime(new Date())],
      [],
      [
        "Ürün Adı",
        "Kategori",
        "Satılan Adet",
        "Ort. Fiyat (TL)",
        "Brüt (TL)",
        "İndirim Payı (TL)",
        "Net Satış (TL)",
        "Pay (%)",
        "İptal Adet",
        "Açık Masa Adet",
      ],
      ...filteredProducts.map((p) => [
        p.productName,
        p.categoryName,
        p.quantity,
        formatMoney(p.unitPriceAvg),
        formatMoney(p.grossSales),
        formatMoney(p.discountShare),
        formatMoney(p.netSales),
        `${p.revenueSharePct}%`,
        p.cancelledCount,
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
    a.download = `boss-satilan-urunler.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handlePrintPdf = () => {
    if (!report) return
    const printWin = window.open("", "_blank")
    if (!printWin) return
    const rows = filteredProducts
      .map(
        (p, idx) => `
        <tr>
          <td>${idx + 1}</td>
          <td><strong>${escapeHtml(p.productName)}</strong></td>
          <td>${escapeHtml(p.categoryName)}</td>
          <td style="text-align:right">${p.quantity}</td>
          <td style="text-align:right">₺${escapeHtml(formatMoney(p.netSales))}</td>
          <td style="text-align:right">%${escapeHtml(p.revenueSharePct)}</td>
          <td style="text-align:right">${p.cancelledCount > 0 ? p.cancelledCount : "-"}</td>
        </tr>`,
      )
      .join("")
    printWin.document.write(`
      <!DOCTYPE html>
      <html lang="tr">
        <head>
          <meta charset="utf-8" />
          <title>Satılan Ürünler Dökümü - ${escapeHtml(branchLabel)}</title>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; padding: 24px; color: #1d1d1f; }
            h1 { font-size: 18px; margin: 0 0 4px; }
            p.sub { font-size: 12px; color: #666; margin: 0 0 14px; }
            table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
            th, td { border-bottom: 1px solid #eee; padding: 6px 8px; text-align: left; }
            th { background: #f5f5f7; font-weight: 600; }
          </style>
        </head>
        <body>
          <h1>${escapeHtml(branchLabel)} - Satılan Ürünler Dökümü</h1>
          <p class="sub">Dönem: ${escapeHtml(dateFilterBounds.label)} · ${report.summary.productVarietyCount} çeşit · ${report.summary.totalQuantitySold} adet · Net: ₺${escapeHtml(formatMoney(report.summary.totalNetSales))}</p>
          <table>
            <thead>
              <tr><th>#</th><th>Ürün</th><th>Kategori</th><th style="text-align:right">Adet</th><th style="text-align:right">Net Satış</th><th style="text-align:right">Pay</th><th style="text-align:right">İptal</th></tr>
            </thead>
            <tbody>${rows}</tbody>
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
    <div className="rounded-2xl border border-[#d1d1d6]/60 bg-white p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <Package className="h-4 w-4 text-[#e63462]" />
          <div>
            <h3 className="text-[14px] font-semibold text-[#1d1d1f]">
              Satılan Tüm Ürünler Dökümü ({summary?.productVarietyCount ?? 0} çeşit · {summary?.totalQuantitySold ?? 0} adet)
            </h3>
            <p className="text-[11px] text-[#86868b]">
              Seçili dönem ({dateFilterBounds.label}) için kapanan adisyonlardaki tüm ürün satışları ({branchLabel})
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-[#86868b] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Ürün veya kategori ara..."
              className="h-8 w-[190px] rounded-xl border border-[#e5e5ea] bg-[#f5f5f7]/70 pl-8 pr-2.5 text-[11.5px] focus:border-[#e63462] focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-[#f5f5f7] px-2.5 text-[11.5px] font-medium text-[#1d1d1f] hover:bg-[#e5e5ea] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={!report}
            className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-[#f5f5f7] px-3 text-[11.5px] font-medium text-[#1d1d1f] hover:bg-[#e5e5ea] disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" /> CSV
          </button>
          <button
            type="button"
            onClick={handlePrintPdf}
            disabled={!report}
            className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-[#e63462] px-3 text-[11.5px] font-semibold text-white hover:bg-[#d12b56] disabled:opacity-50"
          >
            <Printer className="h-3.5 w-3.5" /> Yazdır / PDF
          </button>
        </div>
      </div>

      {categories.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedCategory("ALL")}
            className={`rounded-xl px-2.5 py-1 text-[11px] font-semibold transition-colors ${
              selectedCategory === "ALL"
                ? "bg-[#e63462] text-white"
                : "bg-[#f5f5f7] text-[#86868b] hover:text-[#1d1d1f]"
            }`}
          >
            Tümü ({summary?.totalQuantitySold ?? 0} ad)
          </button>
          {categories.map((cat) => {
            const key = cat.categoryId || cat.categoryName
            const active = selectedCategory === key
            return (
              <button
                key={key}
                type="button"
                onClick={() => setSelectedCategory(active ? "ALL" : key)}
                className={`rounded-xl px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  active
                    ? "bg-[#e63462] text-white"
                    : "bg-[#f5f5f7] text-[#1d1d1f] hover:bg-[#e5e5ea]"
                }`}
              >
                {cat.categoryName} ({cat.quantity} · ₺{formatMoney(cat.netSales)})
              </button>
            )
          })}
        </div>
      )}

      {loading && !report ? (
        <div className="flex items-center justify-center gap-2 py-8 text-[12px] text-[#86868b]">
          <Loader2 className="h-4 w-4 animate-spin" />
          Ürün dökümü yükleniyor...
        </div>
      ) : filteredProducts.length === 0 ? (
        <p className="py-6 text-center text-[12px] text-[#86868b]">
          Seçili dönemde satılan ürün kaydı bulunamadı.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px]">
            <thead>
              <tr className="border-b border-[#f0f0f0] bg-[#f9f9fb]">
                <th className="px-3 py-2 text-left text-[11px] font-semibold uppercase text-[#86868b]">Ürün</th>
                <th className="px-3 py-2 text-left text-[11px] font-semibold uppercase text-[#86868b]">Kategori</th>
                <th className="px-3 py-2 text-right text-[11px] font-semibold uppercase text-[#86868b]">Adet</th>
                <th className="px-3 py-2 text-right text-[11px] font-semibold uppercase text-[#86868b]">Brüt</th>
                <th className="px-3 py-2 text-right text-[11px] font-semibold uppercase text-[#86868b]">İndirim</th>
                <th className="px-3 py-2 text-right text-[11px] font-semibold uppercase text-[#86868b]">Net Satış</th>
                <th className="px-3 py-2 text-right text-[11px] font-semibold uppercase text-[#86868b]">Pay</th>
                <th className="px-3 py-2 text-right text-[11px] font-semibold uppercase text-[#86868b]">İptal</th>
              </tr>
            </thead>
            <tbody>
              {pagedProducts.map((p, idx) => (
                <tr
                  key={p.productId || p.productName}
                  className={`border-b border-[#f0f0f0] ${idx % 2 === 1 ? "bg-[#fafafa]" : ""}`}
                >
                  <td className="px-3 py-2 text-[12.5px] font-semibold text-[#1d1d1f]">
                    {p.productName}
                  </td>
                  <td className="px-3 py-2 text-[11.5px] text-[#86868b]">
                    {p.categoryName}
                  </td>
                  <td className="px-3 py-2 text-right text-[12.5px] font-bold text-[#e63462] tabular-nums">
                    {p.quantity} ad
                  </td>
                  <td className="px-3 py-2 text-right text-[12px] text-[#86868b] tabular-nums">
                    ₺{formatMoney(p.grossSales)}
                  </td>
                  <td className="px-3 py-2 text-right text-[12px] text-amber-600 tabular-nums">
                    {p.discountShare > 0 ? `-₺${formatMoney(p.discountShare)}` : "-"}
                  </td>
                  <td className="px-3 py-2 text-right text-[12.5px] font-bold text-[#1d1d1f] tabular-nums">
                    ₺{formatMoney(p.netSales)}
                  </td>
                  <td className="px-3 py-2 text-right text-[11.5px] text-[#86868b] tabular-nums">
                    %{p.revenueSharePct}
                  </td>
                  <td className="px-3 py-2 text-right text-[11.5px] tabular-nums">
                    {p.cancelledCount > 0 ? (
                      <span className="font-medium text-red-500">{p.cancelledCount} ad</span>
                    ) : (
                      <span className="text-[#86868b]">-</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {filteredProducts.length > pageSize && (
        <PaginationBar
          currentPage={page}
          totalItems={filteredProducts.length}
          pageSize={pageSize}
          onPageChange={setPage}
          itemLabel="ürün"
        />
      )}
    </div>
  )
}
