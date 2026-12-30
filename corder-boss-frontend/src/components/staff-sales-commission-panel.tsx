import { Fragment, useCallback, useEffect, useMemo, useState } from "react"
import {
  Award,
  Building2,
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
import { useBossStore } from "@/lib/boss-store"
import { bossApi } from "@/lib/api"
import type {
  CommissionRuleSource,
  StaffSalesReportResponseDto,
  StaffSalesReportRowDto,
} from "@/lib/types"
import { formatIstanbulDateTime, formatMoney } from "@/lib/format"
import { getRoleDisplayName } from "@/lib/permission-labels"
import { CustomSelect } from "./ui/custom-inputs"
import { PaginationBar } from "./ui/pagination-bar"

function formatRuleLabel(source: CommissionRuleSource, value: number): string {
  switch (source) {
    case "disabled":
      return "Prim Kapalı"
    case "product_fixed":
      return `Ürün Sabit (₺${formatMoney(value)}/ad)`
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

function computeBossTodayRangeIso(): { from: string; to: string } {
  const now = new Date()
  const cutoffMs = 4 * 3600 * 1000
  const shifted = new Date(now.getTime() - cutoffMs)
  const y = shifted.getUTCFullYear()
  const m = String(shifted.getUTCMonth() + 1).padStart(2, "0")
  const d = String(shifted.getUTCDate()).padStart(2, "0")
  const startMs = new Date(`${y}-${m}-${d}T00:00:00.000+03:00`).getTime() + cutoffMs
  return {
    from: new Date(startMs).toISOString(),
    to: new Date(startMs + 24 * 3600 * 1000 - 1).toISOString(),
  }
}

export function StaffSalesCommissionPanel() {
  const {
    branches,
    selectedBranchId,
    setSelectedBranchId,
    effectiveBranchId,
    effectiveBranch,
    datePreset,
    dateFilterBounds,
    showToast,
  } = useBossStore()

  const [report, setReport] = useState<StaffSalesReportResponseDto | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState("")
  const [expandedStaffKey, setExpandedStaffKey] = useState<string | null>(null)
  const [allTimeMode, setAllTimeMode] = useState(false)
  const [savingBasis, setSavingBasis] = useState(false)
  const [page, setPage] = useState(1)
  const pageSize = 10

  const effectiveRange = useMemo(() => {
    if (allTimeMode) return undefined
    if (datePreset === "today" && !dateFilterBounds.from) {
      return computeBossTodayRangeIso()
    }
    if (dateFilterBounds.from || dateFilterBounds.to) {
      return { from: dateFilterBounds.from, to: dateFilterBounds.to }
    }
    return undefined
  }, [allTimeMode, datePreset, dateFilterBounds.from, dateFilterBounds.to])

  const loadReport = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await bossApi.staffSales.get(selectedBranchId, effectiveRange)
      setReport(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Personel satış raporu yüklenemedi")
    } finally {
      setLoading(false)
    }
  }, [selectedBranchId, effectiveRange])

  useEffect(() => {
    void loadReport()
  }, [loadReport])

  useEffect(() => {
    setPage(1)
  }, [search, selectedBranchId, effectiveRange])

  const filteredStaff = useMemo(() => {
    const list = report?.staff ?? []
    const q = search.trim().toLocaleLowerCase("tr-TR")
    if (!q) return list
    return list.filter((s) => {
      if (s.staffName.toLocaleLowerCase("tr-TR").includes(q)) return true
      if (s.branchName && s.branchName.toLocaleLowerCase("tr-TR").includes(q)) return true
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

  const currentBasis = report?.commissionBasis ?? "net"
  const periodLabel = allTimeMode ? "Tüm Zamanlar" : dateFilterBounds.label
  const scopeLabel =
    selectedBranchId === "ALL"
      ? `Tüm Şubeler (${branches.length})`
      : effectiveBranch?.name || "Şube"

  const handleBasisChange = async (nextBasis: "net" | "gross") => {
    if (nextBasis === currentBasis || savingBasis) return
    const targetBranchIds =
      selectedBranchId === "ALL"
        ? branches.map((b) => b.id)
        : effectiveBranchId
          ? [effectiveBranchId]
          : []
    if (targetBranchIds.length === 0) return
    setSavingBasis(true)
    try {
      await Promise.all(
        targetBranchIds.map((bid) =>
          bossApi.operations.updateSettings(bid, { commissionBasis: nextBasis }),
        ),
      )
      showToast(
        `Prim hesaplama bazı ${nextBasis === "gross" ? "Brüt Satış" : "Net Satış"} olarak güncellendi`,
      )
      await loadReport()
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Ayar güncellenemedi", "error")
    } finally {
      setSavingBasis(false)
    }
  }

  const handleExportCsv = () => {
    if (!report) return
    const rows: Array<Array<string | number>> = [
      ["Boss Personel Satis ve Prim Raporu", scopeLabel],
      ["Donem", periodLabel],
      ["Prim Hesaplama Bazi", currentBasis === "gross" ? "Brut Satis" : "Net Satis (Indirim Sonrasi)"],
      ["Olusturma", formatIstanbulDateTime(new Date())],
      [],
      [
        "Personel",
        "Sube",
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
        s.branchName || "-",
        s.role ? getRoleDisplayName(s.role) : "-",
        s.commissionEnabled ? "Aktif" : "Kapali",
        s.commissionRate,
        s.ordersCount,
        s.checksCount,
        s.itemsSoldCount,
        formatMoney(s.grossSales),
        formatMoney(s.discountShare),
        formatMoney(s.netSales),
        s.cancelledCount,
        formatMoney(s.cancelledAmount),
        formatMoney(s.commissionTotal),
      ]),
      [],
      [
        "Personel",
        "Sube",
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
          s.branchName || "-",
          p.productName,
          p.categoryName,
          p.quantity,
          formatMoney(p.unitPriceAvg),
          formatMoney(p.grossSales),
          formatMoney(p.discountShare),
          formatMoney(p.netSales),
          formatRuleLabel(p.ruleSource, p.ruleValue),
          formatMoney(p.commissionAmount),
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
    a.download = `boss-personel-satis-prim-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handlePrintPayroll = () => {
    if (!report) return
    const printWin = window.open("", "_blank")
    if (!printWin) return
    const safeScope = escapeHtml(scopeLabel)
    const safePeriod = escapeHtml(periodLabel)
    const safeCreated = escapeHtml(formatIstanbulDateTime(new Date()))
    const summaryRows = filteredStaff
      .map(
        (s) => `
        <tr>
          <td><strong>${escapeHtml(s.staffName)}</strong></td>
          <td>${escapeHtml(s.branchName || "-")}</td>
          <td style="text-align:right">${s.itemsSoldCount}</td>
          <td style="text-align:right">₺${escapeHtml(formatMoney(s.grossSales))}</td>
          <td style="text-align:right">₺${escapeHtml(formatMoney(s.netSales))}</td>
          <td style="text-align:right;font-weight:bold;color:#15803d">₺${escapeHtml(formatMoney(s.commissionTotal))}</td>
        </tr>`,
      )
      .join("")
    const detailBlocks = filteredStaff
      .filter((s) => s.productsSold.length > 0)
      .map(
        (s) => `
        <h3>${escapeHtml(s.staffName)} (${escapeHtml(s.branchName || "-")}) - Satılan Ürünler (Toplam Prim: ₺${escapeHtml(formatMoney(s.commissionTotal))})</h3>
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
                <td style="text-align:right">₺${escapeHtml(formatMoney(p.netSales))}</td>
                <td>${escapeHtml(formatRuleLabel(p.ruleSource, p.ruleValue))}</td>
                <td style="text-align:right;font-weight:600">₺${escapeHtml(formatMoney(p.commissionAmount))}</td>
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
          <title>Personel Satış & Prim Bordrosu - ${safeScope}</title>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; padding: 24px; color: #1d1d1f; }
            h1 { font-size: 18px; margin: 0 0 4px; }
            h2 { font-size: 14px; margin: 18px 0 8px; }
            h3 { font-size: 13px; margin: 16px 0 6px; }
            p.sub { font-size: 12px; color: #666; margin: 0 0 14px; }
            table { width: 100%; border-collapse: collapse; font-size: 11.5px; margin-bottom: 12px; }
            th, td { border-bottom: 1px solid #eee; padding: 6px 8px; text-align: left; }
            th { background: #f5f5f7; font-weight: 600; }
          </style>
        </head>
        <body>
          <h1>${safeScope} - Personel Satış & Prim Bordrosu</h1>
          <p class="sub">Dönem: ${safePeriod} · Hesaplama Bazı: ${currentBasis === "gross" ? "Brüt Satış" : "Net Satış"} · Oluşturulma: ${safeCreated}</p>
          <h2>Personel Özet Tablosu</h2>
          <table>
            <thead>
              <tr><th>Personel</th><th>Şube</th><th style="text-align:right">Satılan Adet</th><th style="text-align:right">Brüt Satış</th><th style="text-align:right">Net Satış</th><th style="text-align:right">Hakedilen Prim</th></tr>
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
      {/* Header & Controls */}
      <div className="rounded-2xl border border-[#d1d1d6]/60 bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Award className="h-5 w-5 text-[#e63462]" />
              <h2 className="text-[15px] font-semibold text-[#1d1d1f]">
                Personel Satış &amp; Prim Takip Sistemi
              </h2>
            </div>
            <p className="mt-0.5 text-[12px] text-[#86868b]">
              Her personelin sattığı ürünleri, adetlerini, net/brüt satış katkısını ve ürün/kategori/personel kurallarına göre hakedeceği primi inceleyin.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {branches.length > 1 && (
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-[#e63462]/30 bg-[#fef3f5] px-2.5 py-1.5">
                <Building2 className="h-3.5 w-3.5 text-[#e63462]" />
                <CustomSelect
                  value={selectedBranchId}
                  onChange={(e) => setSelectedBranchId(e.target.value)}
                  className="bg-transparent text-[12px] font-semibold text-[#1d1d1f]"
                >
                  <option value="ALL">Tüm Şubeler ({branches.length})</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </CustomSelect>
              </div>
            )}
            <button
              type="button"
              onClick={() => setAllTimeMode((v) => !v)}
              className={`h-8 rounded-xl px-3 text-[11.5px] font-semibold border transition-colors ${
                allTimeMode
                  ? "bg-[#e63462] text-white border-[#e63462]"
                  : "bg-[#f5f5f7] text-[#1d1d1f] border-[#e5e5ea] hover:bg-[#ebebf0]"
              }`}
            >
              {allTimeMode ? "Tüm Zamanlar (Aktif)" : `Dönem: ${dateFilterBounds.label}`}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-[#f0f0f0]">
          <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[220px]">
            <div className="relative flex-1 max-w-[300px]">
              <Search className="w-3.5 h-3.5 text-[#86868b] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Personel, şube veya satılan ürün ara..."
                className="w-full h-8 pl-8 pr-3 text-[12px] bg-[#f5f5f7] rounded-xl border border-[#d1d1d6]/70 focus:outline-none focus:border-[#e63462]"
              />
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-medium text-[#86868b]">Prim Bazı:</span>
              <CustomSelect
                value={currentBasis}
                disabled={savingBasis}
                onChange={(e) => void handleBasisChange(e.target.value as "net" | "gross")}
                className="h-8 px-2.5 text-[11.5px] font-semibold bg-[#f5f5f7] rounded-xl border border-[#d1d1d6]/70"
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
              className="h-8 px-3 inline-flex items-center gap-1.5 rounded-xl border border-[#e5e5ea] bg-[#f5f5f7] hover:bg-[#e8e8ed] text-[11.5px] font-semibold text-[#1d1d1f]"
            >
              {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              Yenile
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={!report || filteredStaff.length === 0}
              className="h-8 px-3 inline-flex items-center gap-1.5 rounded-xl border border-[#e5e5ea] bg-white hover:bg-[#f5f5f7] text-[11.5px] font-semibold text-[#1d1d1f] disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" /> CSV (Excel)
            </button>
            <button
              type="button"
              onClick={handlePrintPayroll}
              disabled={!report || filteredStaff.length === 0}
              className="h-8 px-3 inline-flex items-center gap-1.5 rounded-xl bg-[#e63462] hover:bg-[#d42d56] text-[11.5px] font-semibold text-white disabled:opacity-50"
            >
              <Printer className="w-3.5 h-3.5" /> Bordro Yazdır / PDF
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[12px] font-medium text-red-700">
          {error}
        </div>
      )}

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-[#e5e5ea] bg-white p-4">
          <div className="flex items-center gap-2 mb-1.5">
            <div className="w-7 h-7 rounded-lg bg-blue-50 flex items-center justify-center">
              <TrendingUp className="w-3.5 h-3.5 text-blue-600" />
            </div>
            <span className="text-[11px] font-semibold text-[#86868b]">Toplam Net Satış</span>
          </div>
          <p className="text-[20px] font-bold text-[#1d1d1f] tabular-nums">
            ₺{formatMoney(summary?.totalNetSales ?? 0)}
          </p>
          <p className="text-[10.5px] text-[#86868b] mt-0.5">
            Brüt: ₺{formatMoney(summary?.totalGrossSales ?? 0)} · İndirim: ₺{formatMoney(summary?.totalDiscount ?? 0)}
          </p>
        </div>

        <div className="rounded-2xl border border-[#e5e5ea] bg-white p-4">
          <div className="flex items-center gap-2 mb-1.5">
            <div className="w-7 h-7 rounded-lg bg-emerald-50 flex items-center justify-center">
              <Award className="w-3.5 h-3.5 text-emerald-600" />
            </div>
            <span className="text-[11px] font-semibold text-[#86868b]">Toplam Prim Havuzu</span>
          </div>
          <p className="text-[20px] font-bold text-emerald-600 tabular-nums">
            ₺{formatMoney(summary?.totalCommission ?? 0)}
          </p>
          <p className="text-[10.5px] text-[#86868b] mt-0.5">
            {currentBasis === "gross" ? "Brüt satış üzerinden" : "Net satış üzerinden"}
          </p>
        </div>

        <div className="rounded-2xl border border-[#e5e5ea] bg-white p-4">
          <div className="flex items-center gap-2 mb-1.5">
            <div className="w-7 h-7 rounded-lg bg-[#e63462]/10 flex items-center justify-center">
              <ShoppingBag className="w-3.5 h-3.5 text-[#e63462]" />
            </div>
            <span className="text-[11px] font-semibold text-[#86868b]">Satılan Ürün Adedi</span>
          </div>
          <p className="text-[20px] font-bold text-[#1d1d1f] tabular-nums">
            {summary?.itemsSoldCount ?? 0} adet
          </p>
          <p className="text-[10.5px] text-[#86868b] mt-0.5">
            {summary?.ordersCount ?? 0} sipariş · {summary?.checksCount ?? 0} adisyon
          </p>
        </div>

        <div className="rounded-2xl border border-[#e5e5ea] bg-white p-4">
          <div className="flex items-center gap-2 mb-1.5">
            <div className="w-7 h-7 rounded-lg bg-amber-50 flex items-center justify-center">
              <Users className="w-3.5 h-3.5 text-amber-600" />
            </div>
            <span className="text-[11px] font-semibold text-[#86868b]">En Yüksek Prim / Satış</span>
          </div>
          <p className="text-[16px] font-bold text-[#1d1d1f] truncate">
            {topEarner ? topEarner.staffName : "-"}
          </p>
          <p className="text-[10.5px] text-[#86868b] mt-0.5 tabular-nums">
            {topEarner
              ? `Prim: ₺${formatMoney(topEarner.commissionTotal)} · Satış: ₺${formatMoney(topEarner.netSales)}`
              : "Veri bekleniyor"}
          </p>
        </div>
      </div>

      {/* Staff Sales & Commission Table */}
      <div className="rounded-2xl border border-[#e5e5ea] bg-white p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-[14px] font-semibold text-[#1d1d1f]">
              Personel Satış &amp; Prim Tablosu ({filteredStaff.length})
            </h3>
            <p className="text-[11px] text-[#86868b]">
              Satıra tıklayarak personelin sattığı tüm ürünleri, adetlerini ve uygulanan prim kurallarını görüntüleyin.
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
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-left text-[12px]">
                <thead>
                  <tr className="border-b border-[#e5e5ea] text-[11px] font-semibold text-[#86868b]">
                    <th className="pb-2.5 pr-3">Personel</th>
                    {branches.length > 1 && <th className="pb-2.5 px-3">Şube</th>}
                    <th className="pb-2.5 px-3 text-center">Genel Oran</th>
                    <th className="pb-2.5 px-3 text-right">Sipariş / Ürün</th>
                    <th className="pb-2.5 px-3 text-right">Brüt Satış</th>
                    <th className="pb-2.5 px-3 text-right">İndirim Payı</th>
                    <th className="pb-2.5 px-3 text-right">Net Satış</th>
                    <th className="pb-2.5 px-3 text-right">İptal</th>
                    <th className="pb-2.5 pl-3 text-right">Hakedilen Prim</th>
                    <th className="w-8" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f0f0f0]">
                  {pagedStaff.map((row: StaffSalesReportRowDto) => {
                    const isExpanded = expandedStaffKey === row.staffKey
                    const colCount = branches.length > 1 ? 10 : 9
                    return (
                      <Fragment key={row.staffKey}>
                        <tr
                          onClick={() =>
                            setExpandedStaffKey(isExpanded ? null : row.staffKey)
                          }
                          className={`cursor-pointer transition-colors ${
                            isExpanded ? "bg-[#fef3f5]/60" : "hover:bg-[#f9f9fb]"
                          }`}
                        >
                          <td className="py-3 pr-3">
                            <p className="font-semibold text-[#1d1d1f]">{row.staffName}</p>
                            <p className="text-[10.5px] text-[#86868b]">
                              {row.role ? getRoleDisplayName(row.role) : "Kayıtlı Kullanıcı"}
                              {row.productsSold.length > 0
                                ? ` · ${row.productsSold.length} çeşit ürün`
                                : ""}
                            </p>
                          </td>
                          {branches.length > 1 && (
                            <td className="py-3 px-3 text-[11.5px] text-[#636366]">
                              {row.branchName || "-"}
                            </td>
                          )}
                          <td className="py-3 px-3 text-center">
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
                          <td className="py-3 px-3 text-right tabular-nums">
                            <span className="font-semibold text-[#1d1d1f]">{row.itemsSoldCount} adet</span>
                            <span className="block text-[10.5px] text-[#86868b]">
                              {row.ordersCount} sip. · {row.checksCount} masa
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right text-[#636366] tabular-nums">
                            ₺{formatMoney(row.grossSales)}
                          </td>
                          <td className="py-3 px-3 text-right text-amber-600 tabular-nums">
                            {row.discountShare > 0
                              ? `-₺${formatMoney(row.discountShare)}`
                              : "₺0,00"}
                          </td>
                          <td className="py-3 px-3 text-right font-semibold text-[#1d1d1f] tabular-nums">
                            ₺{formatMoney(row.netSales)}
                          </td>
                          <td className="py-3 px-3 text-right text-red-600 tabular-nums">
                            {row.cancelledCount > 0
                              ? `${row.cancelledCount} ad (₺${formatMoney(row.cancelledAmount)})`
                              : "-"}
                          </td>
                          <td className="py-3 pl-3 text-right text-[13px] font-bold text-emerald-600 tabular-nums">
                            ₺{formatMoney(row.commissionTotal)}
                          </td>
                          <td className="py-3 text-center text-[#86868b]">
                            {isExpanded ? (
                              <ChevronUp className="w-4 h-4 mx-auto" />
                            ) : (
                              <ChevronDown className="w-4 h-4 mx-auto" />
                            )}
                          </td>
                        </tr>

                        {isExpanded && (
                          <tr className="bg-[#f9f9fb]">
                            <td colSpan={colCount} className="px-3 py-3 space-y-3">
                              {row.openOrdersItemsCount > 0 && (
                                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-900">
                                  Açık masalarda henüz tahsil edilmemiş{" "}
                                  <strong>{row.openOrdersItemsCount} adet</strong> (₺
                                  {formatMoney(row.openOrdersAmount)}) siparişi bulunuyor. Hesap kapandığında prime otomatik dahil edilir.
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
                                        <span className="font-medium text-[#1d1d1f]">
                                          ₺{formatMoney(cat.netSales)}
                                        </span>
                                        <span className="font-semibold text-emerald-600">
                                          Prim: ₺{formatMoney(cat.commissionAmount)}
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
                                          <th className="text-right px-3 py-2 font-semibold">Brüt</th>
                                          <th className="text-right px-3 py-2 font-semibold">İndirim</th>
                                          <th className="text-right px-3 py-2 font-semibold">Net Satış</th>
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
                                            <td className="px-3 py-2 text-right text-[#636366] tabular-nums">
                                              ₺{formatMoney(p.grossSales)}
                                            </td>
                                            <td className="px-3 py-2 text-right text-amber-600 tabular-nums">
                                              {p.discountShare > 0
                                                ? `-₺${formatMoney(p.discountShare)}`
                                                : "-"}
                                            </td>
                                            <td className="px-3 py-2 text-right font-semibold text-[#1d1d1f] tabular-nums">
                                              ₺{formatMoney(p.netSales)}
                                            </td>
                                            <td className="px-3 py-2">
                                              <span className="rounded bg-[#f5f5f7] px-1.5 py-0.5 text-[10px] font-medium text-[#48484a]">
                                                {formatRuleLabel(p.ruleSource, p.ruleValue)}
                                              </span>
                                            </td>
                                            <td className="px-3 py-2 text-right font-bold text-emerald-600 tabular-nums">
                                              ₺{formatMoney(p.commissionAmount)}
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
            <PaginationBar
              currentPage={page}
              totalItems={filteredStaff.length}
              pageSize={pageSize}
              onPageChange={setPage}
              itemLabel="personel"
            />
          </>
        )}
      </div>
    </div>
  )
}
