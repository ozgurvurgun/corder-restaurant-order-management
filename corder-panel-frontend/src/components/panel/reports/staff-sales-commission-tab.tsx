import { Fragment, useCallback, useEffect, useMemo, useState } from "react"
import {
  Award,
  ChevronDown,
  ChevronUp,
  Download,
  Loader2,
  Package,
  Printer,
  RefreshCw,
  Search,
  ShoppingBag,
  TrendingUp,
  Users,
} from "lucide-react"
import { usePanelAuth } from "@/lib/panel-auth"
import { usePanelStore } from "@/lib/panel-store"
import { api } from "@/lib/api"
import type {
  CommissionRuleSource,
  StaffSalesReportResponseDto,
  StaffSalesReportRowDto,
} from "@/lib/api/system.api"
import { formatCurrency, formatIstanbulDateTime, getIstanbulYmd } from "@/lib/format"
import { getRoleDisplayName } from "@/lib/permission-labels"
import { escapeHtml } from "@/lib/qr-svg"
import { CustomSelect } from "@/components/ui/custom-inputs"
import { PaginationBar } from "@/components/ui/pagination-bar"

function formatRuleLabel(source: CommissionRuleSource, value: number): string {
  switch (source) {
    case "disabled":
      return "Prim Kapalı"
    case "product_fixed":
      return `Ürün Sabit (₺${formatCurrency(value)}/ad)`
    case "product_rate":
      return `Ürün Özel (%${value})`
    case "category_rate":
      return `Kategori (%${value})`
    case "staff_rate":
      return `Personel (%${value})`
    default:
      return "Oran Yok (%0)"
  }
}

function escapeCsvCell(val: string | number): string {
  const str = String(val ?? "")
  if (str.includes(";") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

export function StaffSalesCommissionTab(props: {
  dateBounds: { from: Date; to: Date } | null
  dateLabel: string
  canViewFinancial: boolean
  canManageSettings: boolean
  restaurantName: string
}) {
  const { dateBounds, dateLabel, canViewFinancial, canManageSettings, restaurantName } = props
  const { token } = usePanelAuth()
  const { settings, updateSettings } = usePanelStore()

  const [report, setReport] = useState<StaffSalesReportResponseDto | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState("")
  const [expandedStaffKey, setExpandedStaffKey] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const pageSize = 10

  const fromIso = dateBounds?.from?.toISOString() ?? ""
  const toIso = dateBounds?.to?.toISOString() ?? ""

  const loadReport = useCallback(async () => {
    if (!token) return
    setLoading(true)
    setError(null)
    try {
      const res = await api.reports.staffSales(
        token,
        fromIso && toIso ? { from: fromIso, to: toIso } : undefined,
      )
      setReport(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Personel satış raporu yüklenemedi")
    } finally {
      setLoading(false)
    }
  }, [token, fromIso, toIso])

  useEffect(() => {
    void loadReport()
  }, [loadReport])

  useEffect(() => {
    setPage(1)
  }, [search, fromIso, toIso])

  const filteredStaff = useMemo(() => {
    const list = report?.staff ?? []
    const q = search.trim().toLocaleLowerCase("tr-TR")
    if (!q) return list
    return list.filter((s) => {
      if (s.staffName.toLocaleLowerCase("tr-TR").includes(q)) return true
      return s.productsSold.some((p) =>
        p.productName.toLocaleLowerCase("tr-TR").includes(q),
      )
    })
  }, [report?.staff, search])

  const pagedStaff = useMemo(() => {
    const start = (page - 1) * pageSize
    return filteredStaff.slice(start, start + pageSize)
  }, [filteredStaff, page])

  const topEarner = useMemo(() => {
    const list = report?.staff ?? []
    if (list.length === 0) return null
    return [...list].sort(
      (a, b) => b.commissionTotal - a.commissionTotal || b.netSales - a.netSales,
    )[0]
  }, [report?.staff])

  const currentBasis: "net" | "gross" =
    report?.commissionBasis ?? (settings.commissionBasis === "gross" ? "gross" : "net")

  const handleBasisChange = async (nextBasis: "net" | "gross") => {
    if (!canManageSettings || nextBasis === currentBasis) return
    updateSettings({ commissionBasis: nextBasis })
    setTimeout(() => {
      void loadReport()
    }, 350)
  }

  const handleExportCsv = () => {
    if (!report) return
    const rows: Array<Array<string | number>> = [
      ["Personel Satis ve Prim Raporu", restaurantName || "Restoran"],
      ["Donem", dateLabel],
      ["Prim Hesaplama Bazi", currentBasis === "gross" ? "Brut Satis" : "Net Satis (Indirim Sonrasi)"],
      ["Olusturma", formatIstanbulDateTime(new Date())],
      [],
      [
        "Personel",
        "Rol",
        "Prim Durumu",
        "Genel Oran (%)",
        "Siparis",
        "Masa/Adisyon",
        "Satilan Adet",
        "Brut Satis (TL)",
        "Indirim Payi (TL)",
        "Net Satis (TL)",
        "Iptal Adet",
        "Iptal Tutari (TL)",
        "Hakedilen Prim (TL)",
      ],
      ...filteredStaff.map((s) => [
        s.staffName,
        s.role ? getRoleDisplayName(s.role) : "-",
        s.commissionEnabled ? "Aktif" : "Kapali",
        s.commissionRate,
        s.ordersCount,
        s.checksCount,
        s.itemsSoldCount,
        formatCurrency(s.grossSales),
        formatCurrency(s.discountShare),
        formatCurrency(s.netSales),
        s.cancelledCount,
        formatCurrency(s.cancelledAmount),
        formatCurrency(s.commissionTotal),
      ]),
      [],
      [
        "Personel",
        "Urun Adi",
        "Kategori",
        "Adet",
        "Ort. Fiyat (TL)",
        "Brut Satis (TL)",
        "Indirim Payi (TL)",
        "Net Satis (TL)",
        "Uygulanan Prim Kurali",
        "Prim Tutari (TL)",
      ],
      ...filteredStaff.flatMap((s) =>
        s.productsSold.map((p) => [
          s.staffName,
          p.productName,
          p.categoryName,
          p.quantity,
          formatCurrency(p.unitPriceAvg),
          formatCurrency(p.grossSales),
          formatCurrency(p.discountShare),
          formatCurrency(p.netSales),
          formatRuleLabel(p.ruleSource, p.ruleValue),
          formatCurrency(p.commissionAmount),
        ]),
      ),
    ]
    const csv =
      "\uFEFF" +
      rows.map((r) => r.map((c) => escapeCsvCell(c)).join(";")).join("\r\n")
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `personel-satis-prim-${getIstanbulYmd(new Date())}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handlePrintPayroll = () => {
    if (!report) return
    const printWin = window.open("", "_blank")
    if (!printWin) return
    const safeName = escapeHtml(restaurantName || "Restoran")
    const safeDate = escapeHtml(dateLabel)
    const safeCreated = escapeHtml(formatIstanbulDateTime(new Date()))
    const summaryRows = filteredStaff
      .map(
        (s) => `
        <tr>
          <td><strong>${escapeHtml(s.staffName)}</strong></td>
          <td>${escapeHtml(s.role ? getRoleDisplayName(s.role) : "-")}</td>
          <td style="text-align:right">${s.itemsSoldCount}</td>
          <td style="text-align:right">₺${escapeHtml(formatCurrency(s.grossSales))}</td>
          <td style="text-align:right">₺${escapeHtml(formatCurrency(s.netSales))}</td>
          <td style="text-align:right;font-weight:bold;color:#15803d">₺${escapeHtml(formatCurrency(s.commissionTotal))}</td>
        </tr>`,
      )
      .join("")
    const detailBlocks = filteredStaff
      .filter((s) => s.productsSold.length > 0)
      .map(
        (s) => `
        <h3>${escapeHtml(s.staffName)} - Satılan Ürünler (Toplam Prim: ₺${escapeHtml(formatCurrency(s.commissionTotal))})</h3>
        <table>
          <thead>
            <tr>
              <th>Ürün</th><th>Kategori</th><th style="text-align:right">Adet</th><th style="text-align:right">Net Satış</th><th>Prim Kuralı</th><th style="text-align:right">Prim</th>
            </tr>
          </thead>
          <tbody>
            ${s.productsSold
              .map(
                (p) => `
              <tr>
                <td>${escapeHtml(p.productName)}</td>
                <td>${escapeHtml(p.categoryName)}</td>
                <td style="text-align:right">${p.quantity}</td>
                <td style="text-align:right">₺${escapeHtml(formatCurrency(p.netSales))}</td>
                <td>${escapeHtml(formatRuleLabel(p.ruleSource, p.ruleValue))}</td>
                <td style="text-align:right;font-weight:600">₺${escapeHtml(formatCurrency(p.commissionAmount))}</td>
              </tr>`,
              )
              .join("")}
          </tbody>
        </table>`,
      )
      .join("")
    printWin.document.write(`
      <!DOCTYPE html>
      <html lang="tr">
        <head>
          <meta charset="utf-8" />
          <title>Personel Satış & Prim Bordrosu - ${safeName}</title>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; padding: 24px; color: #1d1d1f; }
            h1 { font-size: 18px; margin: 0 0 4px; }
            h2 { font-size: 14px; margin: 18px 0 8px; }
            h3 { font-size: 13px; margin: 16px 0 6px; color: #1d1d1f; }
            p.sub { font-size: 12px; color: #666; margin: 0 0 14px; }
            table { width: 100%; border-collapse: collapse; font-size: 11.5px; margin-bottom: 12px; }
            th, td { border-bottom: 1px solid #eee; padding: 6px 8px; text-align: left; }
            th { background: #f5f5f7; font-weight: 600; }
          </style>
        </head>
        <body>
          <h1>${safeName} - Personel Satış & Prim Raporu</h1>
          <p class="sub">Dönem: ${safeDate} · Hesaplama Bazı: ${currentBasis === "gross" ? "Brüt Satış" : "Net Satış"} · Oluşturulma: ${safeCreated}</p>
          <h2>Personel Özet Tablosu</h2>
          <table>
            <thead>
              <tr><th>Personel</th><th>Rol</th><th style="text-align:right">Satılan Adet</th><th style="text-align:right">Brüt Satış</th><th style="text-align:right">Net Satış</th><th style="text-align:right">Hakedilen Prim</th></tr>
            </thead>
            <tbody>${summaryRows}</tbody>
          </table>
          ${detailBlocks}
        </body>
      </html>
    `)
    printWin.document.close()
    printWin.print()
  }

  const summary = report?.summary

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="bg-white rounded-xl border border-[#d1d1d6]/60 p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[220px]">
          <div className="relative flex-1 max-w-[280px]">
            <Search className="w-3.5 h-3.5 text-[#86868b] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Personel veya sattığı ürünü ara..."
              className="w-full h-[32px] pl-8 pr-3 text-[12px] bg-[#f5f5f7] rounded-lg border border-[#d1d1d6]/60 focus:outline-none focus:border-[#e63462]/50"
            />
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-medium text-[#86868b]">Prim Bazı:</span>
            <CustomSelect
              value={currentBasis}
              disabled={!canManageSettings}
              onChange={(e) => void handleBasisChange(e.target.value as "net" | "gross")}
              className="h-[32px] px-2.5 text-[12px] font-medium bg-[#f5f5f7] rounded-lg border border-[#d1d1d6]/60 focus:outline-none focus:border-[#e63462]/50 disabled:opacity-60"
            >
              <option value="net">Net Satış (İndirim Sonrası)</option>
              <option value="gross">Brüt Satış (İndirim Öncesi)</option>
            </CustomSelect>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadReport()}
            disabled={loading}
            className="h-[30px] px-2.5 inline-flex items-center gap-1.5 rounded-lg border border-[#d1d1d6]/60 bg-[#f5f5f7] hover:bg-[#e8e8ed] text-[11px] font-medium text-[#1d1d1f]"
          >
            {loading ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
            Yenile
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={!report || filteredStaff.length === 0}
            className="h-[30px] px-2.5 inline-flex items-center gap-1.5 rounded-lg border border-[#d1d1d6]/60 bg-white hover:bg-[#f5f5f7] text-[11px] font-medium text-[#1d1d1f] disabled:opacity-50"
          >
            <Download className="w-3 h-3" /> Prim CSV (Excel)
          </button>
          <button
            type="button"
            onClick={handlePrintPayroll}
            disabled={!report || filteredStaff.length === 0}
            className="h-[30px] px-2.5 inline-flex items-center gap-1.5 rounded-lg bg-[#e63462] hover:bg-[#d42d56] text-[11px] font-medium text-white disabled:opacity-50"
          >
            <Printer className="w-3 h-3" /> Bordro Yazdır / PDF
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[12px] font-medium text-red-700">
          {error}
        </div>
      )}

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {canViewFinancial && (
          <div className="bg-white rounded-xl border border-[#d1d1d6]/60 p-4">
            <div className="flex items-center gap-2 mb-1.5">
              <div className="w-7 h-7 rounded-lg bg-blue-50 flex items-center justify-center">
                <TrendingUp className="w-3.5 h-3.5 text-blue-600" />
              </div>
              <span className="text-[11px] font-medium text-[#86868b]">Toplam Net Satış</span>
            </div>
            <p className="text-[20px] font-bold text-[#1d1d1f] tabular-nums">
              ₺{formatCurrency(summary?.totalNetSales ?? 0)}
            </p>
            <p className="text-[10.5px] text-[#86868b] mt-0.5">
              Brüt: ₺{formatCurrency(summary?.totalGrossSales ?? 0)} · İndirim: ₺{formatCurrency(summary?.totalDiscount ?? 0)}
            </p>
          </div>
        )}

        <div className="bg-white rounded-xl border border-[#d1d1d6]/60 p-4">
          <div className="flex items-center gap-2 mb-1.5">
            <div className="w-7 h-7 rounded-lg bg-emerald-50 flex items-center justify-center">
              <Award className="w-3.5 h-3.5 text-emerald-600" />
            </div>
            <span className="text-[11px] font-medium text-[#86868b]">Toplam Prim Havuzu</span>
          </div>
          <p className="text-[20px] font-bold text-emerald-600 tabular-nums">
            ₺{formatCurrency(summary?.totalCommission ?? 0)}
          </p>
          <p className="text-[10.5px] text-[#86868b] mt-0.5">
            {currentBasis === "gross" ? "Brüt satış üzerinden" : "Net satış üzerinden"} hesaplandı
          </p>
        </div>

        <div className="bg-white rounded-xl border border-[#d1d1d6]/60 p-4">
          <div className="flex items-center gap-2 mb-1.5">
            <div className="w-7 h-7 rounded-lg bg-[#e63462]/10 flex items-center justify-center">
              <ShoppingBag className="w-3.5 h-3.5 text-[#e63462]" />
            </div>
            <span className="text-[11px] font-medium text-[#86868b]">Satılan Ürün Adedi</span>
          </div>
          <p className="text-[20px] font-bold text-[#1d1d1f] tabular-nums">
            {summary?.itemsSoldCount ?? 0} adet
          </p>
          <p className="text-[10.5px] text-[#86868b] mt-0.5">
            {summary?.ordersCount ?? 0} sipariş · {summary?.checksCount ?? 0} adisyon
          </p>
        </div>

        <div className="bg-white rounded-xl border border-[#d1d1d6]/60 p-4">
          <div className="flex items-center gap-2 mb-1.5">
            <div className="w-7 h-7 rounded-lg bg-amber-50 flex items-center justify-center">
              <Users className="w-3.5 h-3.5 text-amber-600" />
            </div>
            <span className="text-[11px] font-medium text-[#86868b]">En Yüksek Prim / Satış</span>
          </div>
          <p className="text-[16px] font-bold text-[#1d1d1f] truncate">
            {topEarner ? topEarner.staffName : "-"}
          </p>
          <p className="text-[10.5px] text-[#86868b] mt-0.5 tabular-nums">
            {topEarner
              ? `Prim: ₺${formatCurrency(topEarner.commissionTotal)} · Satış: ₺${formatCurrency(topEarner.netSales)}`
              : "Veri bekleniyor"}
          </p>
        </div>
      </div>

      {/* Staff Sales & Commission Table */}
      <div className="bg-white rounded-xl border border-[#d1d1d6]/60 overflow-hidden">
        <div className="px-4 py-3 border-b border-[#f0f0f0] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-[13px] font-semibold text-[#1d1d1f]">
              Personel Satış &amp; Prim Dökümü ({filteredStaff.length})
            </h3>
            <p className="text-[11px] text-[#86868b]">
              Herhangi bir personelin satırına tıklayarak sattığı tüm ürünleri, kategorileri ve ürün bazlı prim dağılımını görebilirsiniz.
            </p>
          </div>
        </div>

        {loading && !report ? (
          <div className="py-12 flex items-center justify-center gap-2 text-[12px] text-[#86868b]">
            <Loader2 className="w-4 h-4 animate-spin text-[#e63462]" />
            Satış ve prim verileri hesaplanıyor...
          </div>
        ) : filteredStaff.length === 0 ? (
          <div className="py-10 text-center text-[12px] text-[#86868b]">
            Seçili dönem veya arama kriterine uygun personel satış kaydı bulunamadı.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px]">
              <thead>
                <tr className="border-b border-[#f0f0f0] bg-[#f9f9f9]">
                  <th className="text-left px-4 py-2.5 text-[11px] font-semibold text-[#86868b] uppercase tracking-wide">Personel</th>
                  <th className="text-center px-3 py-2.5 text-[11px] font-semibold text-[#86868b] uppercase tracking-wide">Genel Oran</th>
                  <th className="text-right px-3 py-2.5 text-[11px] font-semibold text-[#86868b] uppercase tracking-wide">Sipariş / Ürün</th>
                  {canViewFinancial && (
                    <>
                      <th className="text-right px-3 py-2.5 text-[11px] font-semibold text-[#86868b] uppercase tracking-wide">Brüt Satış</th>
                      <th className="text-right px-3 py-2.5 text-[11px] font-semibold text-[#86868b] uppercase tracking-wide">İndirim Payı</th>
                      <th className="text-right px-3 py-2.5 text-[11px] font-semibold text-[#86868b] uppercase tracking-wide">Net Satış</th>
                    </>
                  )}
                  <th className="text-right px-3 py-2.5 text-[11px] font-semibold text-[#86868b] uppercase tracking-wide">İptal</th>
                  <th className="text-right px-4 py-2.5 text-[11px] font-semibold text-[#86868b] uppercase tracking-wide">Hakedilen Prim</th>
                  <th className="w-10 px-2" />
                </tr>
              </thead>
              <tbody>
                {pagedStaff.map((row: StaffSalesReportRowDto) => {
                  const isExpanded = expandedStaffKey === row.staffKey
                  const colCount = canViewFinancial ? 9 : 6
                  return (
                    <Fragment key={row.staffKey}>
                      <tr
                        onClick={() =>
                          setExpandedStaffKey(isExpanded ? null : row.staffKey)
                        }
                        className={`border-b border-[#f0f0f0] cursor-pointer transition-colors ${
                          isExpanded ? "bg-[#fef3f5]/50" : "hover:bg-[#f9f9fb]"
                        }`}
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-full bg-[#e63462]/10 flex items-center justify-center flex-shrink-0">
                              <span className="text-[11px] font-bold text-[#e63462]">
                                {row.staffName.charAt(0).toLocaleUpperCase("tr-TR")}
                              </span>
                            </div>
                            <div>
                              <p className="text-[13px] font-semibold text-[#1d1d1f]">
                                {row.staffName}
                              </p>
                              <p className="text-[10.5px] text-[#86868b]">
                                {row.role ? getRoleDisplayName(row.role) : "Kayıtlı Kullanıcı"}
                                {row.productsSold.length > 0
                                  ? ` · ${row.productsSold.length} çeşit ürün`
                                  : ""}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3 text-center">
                          {row.commissionEnabled ? (
                            <span className="inline-block rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                              %{row.commissionRate}
                            </span>
                          ) : (
                            <span className="inline-block rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-600">
                              Kapalı
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3 text-right text-[12px] text-[#1d1d1f] tabular-nums">
                          <span className="font-semibold">{row.itemsSoldCount} adet</span>
                          <span className="block text-[10.5px] text-[#86868b]">
                            {row.ordersCount} sipariş · {row.checksCount} masa
                          </span>
                        </td>
                        {canViewFinancial && (
                          <>
                            <td className="px-3 py-3 text-right text-[12.5px] text-[#636366] tabular-nums">
                              ₺{formatCurrency(row.grossSales)}
                            </td>
                            <td className="px-3 py-3 text-right text-[12px] text-amber-600 tabular-nums">
                              {row.discountShare > 0
                                ? `-₺${formatCurrency(row.discountShare)}`
                                : "₺0,00"}
                            </td>
                            <td className="px-3 py-3 text-right text-[13px] font-semibold text-[#1d1d1f] tabular-nums">
                              ₺{formatCurrency(row.netSales)}
                            </td>
                          </>
                        )}
                        <td className="px-3 py-3 text-right text-[12px] text-red-600 tabular-nums">
                          {row.cancelledCount > 0
                            ? `${row.cancelledCount} ad (₺${formatCurrency(row.cancelledAmount)})`
                            : "-"}
                        </td>
                        <td className="px-4 py-3 text-right text-[13.5px] font-bold text-emerald-600 tabular-nums">
                          ₺{formatCurrency(row.commissionTotal)}
                        </td>
                        <td className="px-2 py-3 text-center text-[#86868b]">
                          {isExpanded ? (
                            <ChevronUp className="w-4 h-4 mx-auto" />
                          ) : (
                            <ChevronDown className="w-4 h-4 mx-auto" />
                          )}
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr key={`${row.staffKey}-details`} className="bg-[#f9f9fb] border-b border-[#e5e5ea]">
                          <td colSpan={colCount} className="px-4 py-3.5 space-y-3">
                            {row.openOrdersItemsCount > 0 && (
                              <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-900">
                                Açık masalarda henüz tahsil edilmemiş{" "}
                                <strong>{row.openOrdersItemsCount} adet</strong> (₺
                                {formatCurrency(row.openOrdersAmount)}) siparişi bulunuyor. Hesap kapandığında prim tablosuna otomatik eklenir.
                              </div>
                            )}

                            {row.categoriesSold.length > 0 && (
                              <div>
                                <p className="text-[11px] font-semibold text-[#86868b] uppercase tracking-wide mb-1.5">
                                  Kategori Özeti
                                </p>
                                <div className="flex flex-wrap gap-1.5">
                                  {row.categoriesSold.map((cat) => (
                                    <div
                                      key={cat.categoryId || cat.categoryName}
                                      className="rounded-lg border border-[#e5e5ea] bg-white px-2.5 py-1 text-[11px] flex items-center gap-2"
                                    >
                                      <span className="font-semibold text-[#1d1d1f]">
                                        {cat.categoryName}
                                      </span>
                                      <span className="text-[#86868b]">{cat.quantity} ad</span>
                                      {canViewFinancial && (
                                        <span className="font-medium text-[#1d1d1f]">
                                          ₺{formatCurrency(cat.netSales)}
                                        </span>
                                      )}
                                      <span className="font-semibold text-emerald-600">
                                        Prim: ₺{formatCurrency(cat.commissionAmount)}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                            <div>
                              <p className="text-[11px] font-semibold text-[#86868b] uppercase tracking-wide mb-1.5 flex items-center gap-1.5">
                                <Package className="w-3.5 h-3.5 text-[#e63462]" />
                                Satılan Ürünler ({row.productsSold.length})
                              </p>
                              {row.productsSold.length === 0 ? (
                                <p className="rounded-lg bg-white border border-[#e5e5ea] px-3 py-2 text-[11.5px] text-[#86868b]">
                                  Bu personelin seçili dönemde kapanmış ürün satışı bulunmuyor.
                                </p>
                              ) : (
                                <div className="rounded-xl border border-[#e5e5ea] bg-white overflow-x-auto">
                                  <table className="w-full text-[11.5px]">
                                    <thead>
                                      <tr className="border-b border-[#f0f0f0] bg-[#fafafa] text-[#86868b]">
                                        <th className="text-left px-3 py-2 font-semibold">Ürün</th>
                                        <th className="text-left px-3 py-2 font-semibold">Kategori</th>
                                        <th className="text-right px-3 py-2 font-semibold">Adet</th>
                                        {canViewFinancial && (
                                          <>
                                            <th className="text-right px-3 py-2 font-semibold">Brüt</th>
                                            <th className="text-right px-3 py-2 font-semibold">İndirim</th>
                                            <th className="text-right px-3 py-2 font-semibold">Net Satış</th>
                                          </>
                                        )}
                                        <th className="text-left px-3 py-2 font-semibold">Prim Kuralı</th>
                                        <th className="text-right px-3 py-2 font-semibold">Prim</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[#f5f5f7]">
                                      {row.productsSold.map((p) => (
                                        <tr key={p.productId || p.productName}>
                                          <td className="px-3 py-2 font-semibold text-[#1d1d1f]">
                                            {p.productName}
                                          </td>
                                          <td className="px-3 py-2 text-[#636366]">
                                            {p.categoryName}
                                          </td>
                                          <td className="px-3 py-2 text-right font-semibold tabular-nums">
                                            {p.quantity}
                                          </td>
                                          {canViewFinancial && (
                                            <>
                                              <td className="px-3 py-2 text-right text-[#636366] tabular-nums">
                                                ₺{formatCurrency(p.grossSales)}
                                              </td>
                                              <td className="px-3 py-2 text-right text-amber-600 tabular-nums">
                                                {p.discountShare > 0
                                                  ? `-₺${formatCurrency(p.discountShare)}`
                                                  : "-"}
                                              </td>
                                              <td className="px-3 py-2 text-right font-semibold text-[#1d1d1f] tabular-nums">
                                                ₺{formatCurrency(p.netSales)}
                                              </td>
                                            </>
                                          )}
                                          <td className="px-3 py-2">
                                            <span className="rounded bg-[#f5f5f7] px-1.5 py-0.5 text-[10px] font-medium text-[#48484a]">
                                              {formatRuleLabel(p.ruleSource, p.ruleValue)}
                                            </span>
                                          </td>
                                          <td className="px-3 py-2 text-right font-bold text-emerald-600 tabular-nums">
                                            ₺{formatCurrency(p.commissionAmount)}
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="px-4 pb-3">
          <PaginationBar
            currentPage={page}
            totalItems={filteredStaff.length}
            pageSize={pageSize}
            onPageChange={setPage}
            itemLabel="personel"
          />
        </div>
      </div>
    </div>
  )
}
