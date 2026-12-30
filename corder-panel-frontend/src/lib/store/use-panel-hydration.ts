import { useEffect } from "react"
import type {
  AuditLog,
  MenuTemplateId,
  PanelOrder,
  PanelTable,
  PanelUser,
  PrinterConfig,
  RestaurantSettings,
} from "../panel-types"
import {
  api,
  getSessionUser,
  type AuditLogDto,
  type PrinterConfigDto,
} from "../api"
import { resolveStaffNameForTable } from "../mappers/orders-tables.mapper"
import { formatTitleCase } from "../format"
import { DEFAULT_SETTINGS } from "./panel-local-storage"

export { usePanelApiSync } from "./use-panel-api-sync"

export function usePanelHydration(params: {
  token: string | null
  restaurantId?: string | null
  orders: PanelOrder[]
  users: PanelUser[]
  setCurrentUser: (u: PanelUser | null) => void
  setSettings: (
    v: RestaurantSettings | ((prev: RestaurantSettings) => RestaurantSettings),
  ) => void
  setTables: (v: PanelTable[] | ((prev: PanelTable[]) => PanelTable[])) => void
  setAuditLogs: (v: AuditLog[]) => void
  setPrinters: (v: PrinterConfig[]) => void
}) {
  const {
    token,
    restaurantId,
    orders,
    users,
    setCurrentUser,
    setSettings,
    setTables,
    setAuditLogs,
    setPrinters,
  } = params

  useEffect(() => {
    if (!token) {
      setCurrentUser(null)
      return
    }
    const su = getSessionUser()
    if (su) {
      setCurrentUser({
        id: su.id,
        name: su.name,
        email: su.email,
        role: su.role as PanelUser["role"],
        active: true,
        createdAt: new Date(0),
      })
    }
  }, [token, restaurantId, setCurrentUser])

  useEffect(() => {
    if (!token) return
    const activeOrdersByTable = new Map<string, PanelOrder[]>()
    for (const o of orders) {
      if (o.status !== "active") continue
      const bucket = activeOrdersByTable.get(o.tableId)
      if (bucket) bucket.push(o)
      else activeOrdersByTable.set(o.tableId, [o])
    }
    const staffNameById = new Map<string, string>()
    for (const u of users) {
      const trimmed = u.name?.trim()
      if (trimmed) staffNameById.set(u.id, trimmed)
    }
    setTables((prev) => {
      let changed = false
      const next = prev.map((t) => {
        const tableOrders = activeOrdersByTable.get(t.id) ?? []
        const nextWaiter =
          resolveStaffNameForTable(tableOrders, staffNameById) ||
          (t.orderCount > 0 ? t.lockedByStaffName : undefined)
        if (t.waiter === nextWaiter) return t
        changed = true
        return { ...t, waiter: nextWaiter }
      })
      return changed ? next : prev
    })
  }, [token, orders, users, setTables])

  useEffect(() => {
    if (!token) {
      setSettings(DEFAULT_SETTINGS)
      return
    }
    api.restaurant
      .getSettings(token)
      .then((s) => {
        setSettings((prev) => ({
          ...prev,
          name: s.name ? formatTitleCase(s.name) : prev.name,
          logoUrl: s.logoUrl !== undefined ? s.logoUrl : prev.logoUrl,
          address: s.address ?? undefined,
          phone: s.phone ?? undefined,
          taxId: s.taxId ?? undefined,
          whatsapp: s.whatsapp ?? undefined,
          instagram: s.instagram ?? undefined,
          facebook: s.facebook ?? undefined,
          website: s.website ?? undefined,
          workingHours: s.workingHours ?? undefined,
          menuTemplate: (s.menuTemplate as MenuTemplateId) || "classic",
          terminalLocationRestrictionEnabled: Boolean(s.terminalLocationRestrictionEnabled),
          locationLatitude: s.locationLatitude ?? null,
          locationLongitude: s.locationLongitude ?? null,
          locationRadiusMeters: Number(s.locationRadiusMeters || 150),
          autoCloseShiftEnabled: s.autoCloseShiftEnabled !== false,
          autoCloseShiftTime: s.autoCloseShiftTime || "04:00",
          voiceAnnouncementEnabled: s.voiceAnnouncementEnabled !== false,
          commissionBasis: s.commissionBasis === "gross" ? "gross" : "net",
        }))
      })
      .catch(console.error)

    const handleVoiceSettingsEvent = (evt: Event) => {
      const detail = (evt as CustomEvent<{ voiceAnnouncementEnabled?: boolean }>).detail
      if (detail && typeof detail.voiceAnnouncementEnabled === "boolean") {
        setSettings((prev) => ({
          ...prev,
          voiceAnnouncementEnabled: detail.voiceAnnouncementEnabled,
        }))
      }
    }
    window.addEventListener("corder:voice-settings-updated", handleVoiceSettingsEvent)
    return () => {
      window.removeEventListener("corder:voice-settings-updated", handleVoiceSettingsEvent)
    }
  }, [token, restaurantId, setSettings])

  useEffect(() => {
    if (!token) return
    const syncPrintersOnly = () => {
      api.technical
        .listPrinters(token)
        .then((prs) => {
          setPrinters(
            prs.map((p) => ({
              id: p.id,
              name: formatTitleCase(p.name),
              type: p.type,
              connection: p.connection,
              ipAddress: p.ipAddress ?? undefined,
              port: p.port ?? undefined,
              department: p.department ? formatTitleCase(p.department) : undefined,
              status: p.status,
              paperWidth: p.paperWidth === 58 ? 58 : 80,
              autoCut: p.autoCut,
            })),
          )
        })
        .catch(() => undefined)
    }

    void Promise.all([
      api.technical
        .listAuditLogs(token, { limit: 1000 })
        .catch(() => [] as AuditLogDto[]),
      api.technical.listPrinters(token).catch(() => [] as PrinterConfigDto[]),
    ])
      .then(([logs, prs]) => {
        setAuditLogs(
          logs.map((l) => ({
            id: l.id,
            userId: l.userId,
            userName: formatTitleCase(l.userName),
            action: l.action,
            category: l.category as AuditLog["category"],
            details: l.details,
            metadata: l.metadata ?? undefined,
            createdAt: new Date(l.createdAt),
          })),
        )
        setPrinters(
          prs.map((p) => ({
            id: p.id,
            name: formatTitleCase(p.name),
            type: p.type,
            connection: p.connection,
            ipAddress: p.ipAddress ?? undefined,
            port: p.port ?? undefined,
            department: p.department ? formatTitleCase(p.department) : undefined,
            status: p.status,
            paperWidth: p.paperWidth === 58 ? 58 : 80,
            autoCut: p.autoCut,
          })),
        )
      })
      .catch(console.error)

    window.addEventListener("corder:printers-updated", syncPrintersOnly)
    return () => {
      window.removeEventListener("corder:printers-updated", syncPrintersOnly)
    }
  }, [token, restaurantId, setAuditLogs, setPrinters])
}
