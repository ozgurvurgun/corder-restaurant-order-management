import { useCallback, useEffect, useRef, useState } from "react"
import { AlertTriangle, Check, Copy, ExternalLink, Landmark, ShieldAlert, X } from "lucide-react"
import { usePanelAuth } from "@/lib/panel-auth"
import { api } from "@/lib/api"
import { formatCurrency } from "@/lib/format"
import type { MerchantBillingInfoDto } from "@/lib/api/system.api"
import { showPanelToast } from "./panel-toast"

const REAPPEAR_DELAY_MS = 10_000

const TURKISH_MONTHS = [
  "Ocak",
  "Şubat",
  "Mart",
  "Nisan",
  "Mayıs",
  "Haziran",
  "Temmuz",
  "Ağustos",
  "Eylül",
  "Ekim",
  "Kasım",
  "Aralık",
]

function formatPeriodLabel(period?: string | null): string {
  if (!period || !/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) return period || ""
  const [y, m] = period.split("-")
  return `${TURKISH_MONTHS[Number(m) - 1] ?? m} ${y}`
}

export function PaymentWatermarkOverlay(props: {
  onNavigateToBilling?: () => void
  canNavigateToBilling?: boolean
}) {
  const { onNavigateToBilling, canNavigateToBilling } = props
  const { token, currentBusiness } = usePanelAuth()
  const [billingInfo, setBillingInfo] = useState<MerchantBillingInfoDto | null>(null)
  const [reminderActive, setReminderActive] = useState(false)
  const [temporarilyHidden, setTemporarilyHidden] = useState(false)
  const [copiedIban, setCopiedIban] = useState(false)
  const reappearTimerRef = useRef<number | null>(null)

  const clearReappearTimer = useCallback(() => {
    if (reappearTimerRef.current !== null) {
      window.clearTimeout(reappearTimerRef.current)
      reappearTimerRef.current = null
    }
  }, [])

  const fetchBillingState = useCallback(async () => {
    if (!token) return
    try {
      const res = await api.restaurant.getBillingInfo(token)
      setBillingInfo(res)
      const active = Boolean(res.paymentReminderActive)
      setReminderActive((prev) => {
        if (!prev && active) {
          clearReappearTimer()
          setTemporarilyHidden(false)
        } else if (!active) {
          clearReappearTimer()
          setTemporarilyHidden(false)
        }
        return active
      })
    } catch {
      // ignore background fetch errors
    }
  }, [token, clearReappearTimer])

  useEffect(() => {
    clearReappearTimer()
    setTemporarilyHidden(false)
    void fetchBillingState()
    const pollId = window.setInterval(() => {
      void fetchBillingState()
    }, 30_000)
    return () => {
      window.clearInterval(pollId)
      clearReappearTimer()
    }
  }, [token, currentBusiness?.id, fetchBillingState, clearReappearTimer])

  useEffect(() => {
    const handleReminderSocketEvent = (evt: Event) => {
      const detail = (
        evt as CustomEvent<{ paymentReminderActive?: boolean }>
      ).detail
      if (detail && typeof detail.paymentReminderActive === "boolean") {
        const nextActive = detail.paymentReminderActive
        clearReappearTimer()
        setTemporarilyHidden(false)
        setReminderActive(nextActive)
        if (nextActive) {
          void fetchBillingState()
        }
      }
    }
    window.addEventListener(
      "corder:payment-reminder-updated",
      handleReminderSocketEvent,
    )
    return () => {
      window.removeEventListener(
        "corder:payment-reminder-updated",
        handleReminderSocketEvent,
      )
    }
  }, [clearReappearTimer, fetchBillingState])

  const handleDismiss30Seconds = () => {
    clearReappearTimer()
    setTemporarilyHidden(true)
    reappearTimerRef.current = window.setTimeout(() => {
      reappearTimerRef.current = null
      setTemporarilyHidden(false)
    }, REAPPEAR_DELAY_MS)
  }

  if (!token || !reminderActive || temporarilyHidden) {
    return null
  }

  const duePeriods = billingInfo?.duePeriods ?? []
  const dueMultiplier = Math.max(1, duePeriods.length)
  const monthlyFee = Number(billingInfo?.monthlyFee ?? 0)
  const payableAmount = monthlyFee * dueMultiplier
  const targetPeriodLabel =
    duePeriods.length > 1
      ? `${formatPeriodLabel(duePeriods[0])} - ${formatPeriodLabel(duePeriods[duePeriods.length - 1])}`
      : formatPeriodLabel(
          billingInfo?.nextUnpaidPeriod || billingInfo?.currentPeriod,
        )

  const iban =
    billingInfo?.paymentAccount?.iban || "TR33 0006 1005 1978 6457 8413 26"
  const receiverName =
    billingInfo?.paymentAccount?.receiverName ||
    "Corder Yazılım ve Teknoloji A.Ş."
  const bankName = billingInfo?.paymentAccount?.bankName || "Garanti BBVA"

  const handleCopyIban = async () => {
    try {
      await navigator.clipboard.writeText(iban)
      setCopiedIban(true)
      showPanelToast("IBAN numarası panoya kopyalandı", "success")
      window.setTimeout(() => setCopiedIban(false), 2500)
    } catch {
      showPanelToast("IBAN kopyalanamadı", "error")
    }
  }

  return (
    <>
      <style>{`
        @keyframes corderPaymentBlink {
          0%, 100% {
            opacity: 0.68;
            border-color: rgba(251, 191, 36, 0.28);
            box-shadow: 0 20px 40px -12px rgba(0, 0, 0, 0.55), 0 0 0 0 rgba(245, 158, 11, 0);
            transform: scale(1);
          }
          50% {
            opacity: 0.94;
            border-color: rgba(251, 191, 36, 0.85);
            box-shadow: 0 20px 45px -10px rgba(0, 0, 0, 0.7), 0 0 26px 4px rgba(245, 158, 11, 0.38), 0 0 0 1.5px rgba(251, 191, 36, 0.55);
            transform: scale(1.012);
          }
        }
        .corder-payment-watermark-blink {
          animation: corderPaymentBlink 2.1s ease-in-out infinite;
        }
        .corder-payment-watermark-blink:hover {
          animation-play-state: paused;
          opacity: 0.96 !important;
          border-color: rgba(251, 191, 36, 0.75) !important;
          transform: scale(1) !important;
        }
      `}</style>
      <div
        role="status"
        aria-live="polite"
        className="corder-payment-watermark-blink fixed bottom-4 right-4 z-[85] w-[355px] max-w-[calc(100vw-1.5rem)] rounded-2xl border border-amber-400/40 bg-[#161618]/72 hover:bg-[#161618]/92 backdrop-blur-md text-white/95 p-4 transition-colors duration-300 select-none"
      >
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 border border-amber-400/30 text-amber-300">
            <ShieldAlert className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
              <p className="text-[12.5px] font-semibold tracking-tight text-white">
                Corder Lisans &amp; Ödeme Bildirimi
              </p>
            </div>
            <p className="text-[10.5px] text-white/65">
              {currentBusiness?.name || billingInfo?.restaurantName || "İşletme"} • Abonelik Tahsilat Uyarısı
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleDismiss30Seconds}
          title="Kapat (Ödeme onaylanana kadar 10 saniye sonra tekrar görünür)"
          aria-label="Geçici olarak kapat"
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-white/10 text-white/70 hover:bg-white/20 hover:text-white transition-colors"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <p className="mt-2.5 text-[11.5px] leading-relaxed text-white/80">
        Sistem kullanım lisansınızın ve kasa erişiminizin kesintisiz devam etmesi için lütfen dönem abonelik ödemenizi tamamlayınız.
      </p>

      <div className="mt-2.5 rounded-xl border border-white/12 bg-white/[0.07] p-2.5 space-y-1.5 text-[11px]">
        <div className="flex items-center justify-between gap-2">
          <span className="text-white/60">Ödenecek Tutar:</span>
          <span className="font-semibold text-amber-300 tabular-nums">
            ₺{formatCurrency(payableAmount)}
            {targetPeriodLabel ? ` (${targetPeriodLabel})` : ""}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-white/60">Banka / Alıcı:</span>
          <span className="font-medium text-white/90 truncate max-w-[205px]" title={`${bankName} • ${receiverName}`}>
            {bankName} • {receiverName}
          </span>
        </div>
        <div className="pt-1 border-t border-white/10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 min-w-0">
            <Landmark className="h-3 w-3 text-amber-300 shrink-0" />
            <span className="font-mono text-[10.5px] text-white/90 truncate select-all">
              {iban}
            </span>
          </div>
          <button
            type="button"
            onClick={() => void handleCopyIban()}
            className="inline-flex items-center gap-1 rounded-md bg-white/15 hover:bg-white/25 px-2 py-0.5 text-[10px] font-semibold text-white shrink-0 transition-colors"
          >
            {copiedIban ? (
              <>
                <Check className="h-3 w-3 text-emerald-300" />
                Kopyalandı
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" />
                IBAN
              </>
            )}
          </button>
        </div>
      </div>

      <div className="mt-2.5 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 text-[10px] text-white/55">
          <AlertTriangle className="h-3 w-3 text-amber-400/80 shrink-0" />
          Yönetim onayına kadar aktif
        </span>
        {canNavigateToBilling && onNavigateToBilling && (
          <button
            type="button"
            onClick={onNavigateToBilling}
            className="inline-flex items-center gap-1 rounded-lg bg-[#e63462]/85 hover:bg-[#e63462] px-2.5 py-1 text-[11px] font-semibold text-white transition-colors"
          >
            <span>Ödeme Bilgileri</span>
            <ExternalLink className="h-3 w-3" />
          </button>
        )}
      </div>
      </div>
    </>
  )
}
