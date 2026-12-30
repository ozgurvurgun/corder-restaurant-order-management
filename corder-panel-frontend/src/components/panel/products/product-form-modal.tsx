import { useEffect, useState } from "react"
import { AlertTriangle, Flame, Plus, X } from "lucide-react"
import type { PanelCategory, PanelProduct } from "@/lib/panel-types"
import { orderedCategoryList } from "@/lib/mappers/catalog-inventory.mapper"
import { categoryDepth } from "./category-modals"
import ImageUpload from "../image-upload"
import { CustomSelect } from "@/components/ui/custom-inputs"
import { formatTitleCase } from "@/lib/format"

export const STANDARD_ALLERGEN_OPTIONS: readonly string[] = [
  "Gluten", "Süt Ürünleri", "Yumurta", "Sert Kabuklu Yemişler", "Yer Fıstığı", "Soya",
  "Susam", "Balık", "Kabuklu Deniz Ürünleri", "Hardal", "Kereviz", "Sülfit",
]

function ProductNutritionAllergensFields(props: {
  calories: string; setCalories: (v: string) => void; allergens: string[]; setAllergens: (v: string[]) => void; compact?: boolean
}) {
  const { calories, setCalories, allergens, setAllergens, compact = false } = props
  const [customAllergen, setCustomAllergen] = useState("")
  const hasAllergen = (candidate: string) => {
    const key = candidate.trim().toLocaleLowerCase("tr-TR")
    return allergens.some((a) => a.trim().toLocaleLowerCase("tr-TR") === key)
  }
  const toggleAllergen = (label: string) => {
    const formatted = formatTitleCase(label)
    if (!formatted) return
    const key = formatted.toLocaleLowerCase("tr-TR")
    if (allergens.some((a) => a.trim().toLocaleLowerCase("tr-TR") === key)) {
      setAllergens(allergens.filter((a) => a.trim().toLocaleLowerCase("tr-TR") !== key))
    } else setAllergens([...allergens, formatted])
  }
  const addCustomAllergen = () => {
    const formatted = formatTitleCase(customAllergen)
    if (!formatted) return
    if (!hasAllergen(formatted)) setAllergens([...allergens, formatted])
    setCustomAllergen("")
  }

  return (
    <div className={compact ? "mt-2.5 space-y-2.5" : "space-y-3"}>
      <div>
        <label className="block text-[11px] font-medium text-[#86868b] mb-1">
          Kalori (kcal, opsiyonel - girilmezse QR menüde görünmez)
        </label>
        <div className="relative">
          <Flame className="w-3.5 h-3.5 text-orange-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="number"
            min={0}
            max={50000}
            step={1}
            value={calories}
            onChange={(e) => setCalories(e.target.value)}
            placeholder="Örn: 420"
            className="w-full h-[36px] pl-8 pr-12 text-[13px] bg-[#f5f5f7] rounded-xl border border-[#d1d1d6]/60 focus:border-[#e63462]/50 focus:outline-none"
          />
          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-medium text-[#86868b] pointer-events-none">
            kcal
          </span>
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="block text-[11px] font-medium text-[#86868b]">
            Alerjen Bilgileri (opsiyonel - seçilmezse QR menüde görünmez)
          </label>
          {allergens.length > 0 && (
            <button
              type="button"
              onClick={() => setAllergens([])}
              className="text-[10px] font-medium text-[#e63462] hover:underline"
            >
              Temizle ({allergens.length})
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {STANDARD_ALLERGEN_OPTIONS.map((opt) => {
            const active = hasAllergen(opt)
            return (
              <button
                key={opt}
                type="button"
                onClick={() => toggleAllergen(opt)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors ${
                  active
                    ? "bg-[#e63462] text-white border-[#e63462]"
                    : "bg-[#f5f5f7] text-[#48484a] border-[#d1d1d6]/60 hover:bg-[#ebebf0]"
                }`}
              >
                {opt}
              </button>
            )
          })}
        </div>
        {allergens.some((a) => !STANDARD_ALLERGEN_OPTIONS.some((s) => s.toLocaleLowerCase("tr-TR") === a.toLocaleLowerCase("tr-TR"))) && (
          <div className="flex flex-wrap gap-1.5 mt-1.5">
            {allergens
              .filter((a) => !STANDARD_ALLERGEN_OPTIONS.some((s) => s.toLocaleLowerCase("tr-TR") === a.toLocaleLowerCase("tr-TR")))
              .map((custom) => (
                <span
                  key={custom}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-medium bg-[#1d1d1f] text-white"
                >
                  {custom}
                  <button type="button" onClick={() => toggleAllergen(custom)} className="hover:opacity-75">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
          </div>
        )}
        <div className="flex gap-1.5 mt-2">
          <input
            type="text"
            value={customAllergen}
            onChange={(e) => setCustomAllergen(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault()
                addCustomAllergen()
              }
            }}
            placeholder="Özel alerjen ekle (örn: Acı Biber, Sarımsak)..."
            className="flex-1 h-[32px] px-2.5 text-[12px] bg-[#f5f5f7] rounded-lg border border-[#d1d1d6]/60 focus:border-[#e63462]/50 focus:outline-none"
          />
          <button
            type="button"
            onClick={addCustomAllergen}
            className="h-[32px] px-2.5 rounded-lg bg-[#f5f5f7] hover:bg-[#e8e8ed] border border-[#d1d1d6]/60 text-[11px] font-medium text-[#1d1d1f] inline-flex items-center gap-1"
          >
            <Plus className="w-3 h-3" /> Ekle
          </button>
        </div>
      </div>
    </div>
  )
}

function ProductCommissionFields(props: {
  commissionRate: string
  setCommissionRate: (v: string) => void
  commissionFixed: string
  setCommissionFixed: (v: string) => void
  compact?: boolean
}) {
  const { commissionRate, setCommissionRate, commissionFixed, setCommissionFixed, compact } = props
  const mode: "default" | "rate" | "fixed" =
    commissionFixed.trim() !== ""
      ? "fixed"
      : commissionRate.trim() !== ""
        ? "rate"
        : "default"

  return (
    <div className={compact ? "mt-2.5 rounded-xl border border-[#d1d1d6]/60 bg-[#f9f9fb] p-2.5" : "rounded-xl border border-[#d1d1d6]/60 bg-[#f9f9fb] p-3"}>
      <label className="block text-[11px] font-semibold text-[#1d1d1f] mb-1.5">
        Ürün Satış Primi Kuralı (opsiyonel)
      </label>
      <div className="grid grid-cols-3 gap-1.5 mb-2">
        <button
          type="button"
          onClick={() => {
            setCommissionRate("")
            setCommissionFixed("")
          }}
          className={`h-[30px] rounded-lg text-[11px] font-medium border transition-colors ${
            mode === "default"
              ? "bg-[#e63462] text-white border-[#e63462]"
              : "bg-white text-[#636366] border-[#d1d1d6]/70 hover:bg-[#f5f5f7]"
          }`}
        >
          Varsayılan
        </button>
        <button
          type="button"
          onClick={() => {
            setCommissionFixed("")
            if (commissionRate.trim() === "") setCommissionRate("5")
          }}
          className={`h-[30px] rounded-lg text-[11px] font-medium border transition-colors ${
            mode === "rate"
              ? "bg-[#e63462] text-white border-[#e63462]"
              : "bg-white text-[#636366] border-[#d1d1d6]/70 hover:bg-[#f5f5f7]"
          }`}
        >
          Özel Yüzde (%)
        </button>
        <button
          type="button"
          onClick={() => {
            setCommissionRate("")
            if (commissionFixed.trim() === "") setCommissionFixed("10")
          }}
          className={`h-[30px] rounded-lg text-[11px] font-medium border transition-colors ${
            mode === "fixed"
              ? "bg-[#e63462] text-white border-[#e63462]"
              : "bg-white text-[#636366] border-[#d1d1d6]/70 hover:bg-[#f5f5f7]"
          }`}
        >
          Adet Başı (₺)
        </button>
      </div>
      {mode === "rate" && (
        <div className="flex items-center gap-2">
          <input
            type="number"
            min={0}
            max={100}
            step="0.5"
            value={commissionRate}
            onChange={(e) => setCommissionRate(e.target.value)}
            placeholder="Örn: 10"
            className="w-28 h-[32px] px-2.5 text-[12px] bg-white rounded-lg border border-[#d1d1d6]/70 focus:outline-none focus:border-[#e63462]"
          />
          <span className="text-[11px] text-[#86868b]">% prim (kategori ve personel oranını ezer)</span>
        </div>
      )}
      {mode === "fixed" && (
        <div className="flex items-center gap-2">
          <input
            type="number"
            min={0}
            max={100000}
            step="0.5"
            value={commissionFixed}
            onChange={(e) => setCommissionFixed(e.target.value)}
            placeholder="Örn: 25"
            className="w-28 h-[32px] px-2.5 text-[12px] bg-white rounded-lg border border-[#d1d1d6]/70 focus:outline-none focus:border-[#e63462]"
          />
          <span className="text-[11px] text-[#86868b]">₺ sabit prim / satılan adet</span>
        </div>
      )}
      {mode === "default" && (
        <p className="text-[10.5px] text-[#86868b]">
          Kategori prim oranı varsa o, yoksa personelin kendi genel prim oranı uygulanır.
        </p>
      )}
    </div>
  )
}

export function AddProductInlineForm(props: {
  productName: string
  setProductName: (v: string) => void
  productPrice: string
  setProductPrice: (v: string) => void
  productDesc: string
  setProductDesc: (v: string) => void
  productCalories: string
  setProductCalories: (v: string) => void
  productAllergens: string[]
  setProductAllergens: (v: string[]) => void
  productImage: string
  setProductImage: (v: string) => void
  productCommissionRate?: string
  setProductCommissionRate?: (v: string) => void
  productCommissionFixed?: string
  setProductCommissionFixed?: (v: string) => void
  productShowInMenu?: boolean
  setProductShowInMenu?: (v: boolean) => void
  onUpload?: (file: File) => Promise<string>
  onClose: () => void
  onSubmit: () => void
}) {
  const {
    productName, setProductName, productPrice, setProductPrice,
    productDesc, setProductDesc, productCalories, setProductCalories,
    productAllergens, setProductAllergens, productImage, setProductImage,
    productCommissionRate = "", setProductCommissionRate,
    productCommissionFixed = "", setProductCommissionFixed,
    productShowInMenu = true, setProductShowInMenu,
    onUpload, onClose, onSubmit,
  } = props

  return (
    <div className="bg-white rounded-xl border border-[#d1d1d6]/60 p-4 mb-4">
      <div className="flex items-center justify-between mb-3">
        <h4 className="text-[13px] font-semibold text-[#1d1d1f]">Yeni Ürün</h4>
        <button
          type="button"
          onClick={onClose}
          className="w-6 h-6 rounded-full bg-[#f5f5f7] flex items-center justify-center hover:bg-[#e8e8ed]"
        >
          <X className="w-3 h-3 text-[#86868b]" />
        </button>
      </div>
      <div className="flex flex-col sm:flex-row gap-2 sm:gap-3">
        <input
          type="text"
          value={productName}
          onChange={(e) => setProductName(e.target.value)}
          placeholder="Ürün adı"
          className="flex-1 h-[36px] px-3 text-[13px] bg-[#f5f5f7] rounded-lg border border-[#d1d1d6]/60 focus:outline-none focus:border-[#e63462]/50"
        />
        <input
          type="number"
          min={0}
          step="0.01"
          value={productPrice}
          onChange={(e) => setProductPrice(e.target.value)}
          placeholder="Fiyat"
          className="w-full sm:w-[120px] h-[36px] px-3 text-[13px] bg-[#f5f5f7] rounded-lg border border-[#d1d1d6]/60 focus:outline-none focus:border-[#e63462]/50"
        />
      </div>
      <input
        type="text"
        value={productDesc}
        onChange={(e) => setProductDesc(e.target.value)}
        placeholder="Açıklama (opsiyonel)"
        className="w-full mt-2 h-[36px] px-3 text-[13px] bg-[#f5f5f7] rounded-lg border border-[#d1d1d6]/60 focus:outline-none focus:border-[#e63462]/50"
      />
      <ProductNutritionAllergensFields
        calories={productCalories}
        setCalories={setProductCalories}
        allergens={productAllergens}
        setAllergens={setProductAllergens}
        compact
      />
      {setProductCommissionRate && setProductCommissionFixed && (
        <ProductCommissionFields
          commissionRate={productCommissionRate}
          setCommissionRate={setProductCommissionRate}
          commissionFixed={productCommissionFixed}
          setCommissionFixed={setProductCommissionFixed}
          compact
        />
      )}
      <div className="mt-3">
        <ImageUpload
          value={productImage}
          onChange={setProductImage}
          label="Ürün Fotoğrafı (opsiyonel)"
          onUpload={onUpload}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 mt-3">
        {setProductShowInMenu ? (
          <label className="inline-flex items-center gap-2 cursor-pointer select-none text-[12px] font-medium text-[#1d1d1f]">
            <input
              type="checkbox"
              checked={productShowInMenu}
              onChange={(e) => setProductShowInMenu(e.target.checked)}
              className="w-4 h-4 rounded accent-[#e63462]"
            />
            QR Menüde Göster
          </label>
        ) : (
          <span />
        )}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-[34px] px-4 text-[12px] font-medium text-[#86868b] rounded-lg border border-[#d1d1d6]/60 hover:bg-[#f5f5f7]"
          >
            İptal
          </button>
          <button
            type="button"
            onClick={onSubmit}
            className="h-[34px] px-4 text-[12px] font-medium text-white bg-[#e63462] rounded-lg hover:bg-[#d42d56]"
          >
            Kaydet
          </button>
        </div>
      </div>
    </div>
  )
}

export function EditProductModal(props: {
  categories: PanelCategory[]
  editName: string
  setEditName: (v: string) => void
  editCategoryId: string
  setEditCategoryId: (v: string) => void
  editPrice: string
  setEditPrice: (v: string) => void
  editCostPrice: string
  setEditCostPrice: (v: string) => void
  editDesc: string
  setEditDesc: (v: string) => void
  editCalories: string
  setEditCalories: (v: string) => void
  editAllergens: string[]
  setEditAllergens: (v: string[]) => void
  editImage: string
  setEditImage: (v: string) => void
  editCommissionRate?: string
  setEditCommissionRate?: (v: string) => void
  editCommissionFixed?: string
  setEditCommissionFixed?: (v: string) => void
  editShowInMenu?: boolean
  setEditShowInMenu?: (v: boolean) => void
  canEditDetails?: boolean
  canChangePrice?: boolean
  onUpload?: (file: File) => Promise<string>
  onClose: () => void
  onSave: () => void
}) {
  const {
    categories, editName, setEditName, editCategoryId, setEditCategoryId,
    editPrice, setEditPrice, editCostPrice, setEditCostPrice,
    editDesc, setEditDesc, editCalories, setEditCalories,
    editAllergens, setEditAllergens, editImage, setEditImage,
    editCommissionRate = "", setEditCommissionRate,
    editCommissionFixed = "", setEditCommissionFixed,
    editShowInMenu = true, setEditShowInMenu,
    canEditDetails = true, canChangePrice = true, onUpload, onClose, onSave,
  } = props

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/40 backdrop-blur-sm p-3">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-[480px] max-h-[90vh] overflow-auto">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#e8e8ed]">
          <h3 className="text-[15px] font-semibold text-[#1d1d1f]">Ürün Düzenle</h3>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-[#f5f5f7] flex items-center justify-center hover:bg-[#e8e8ed]"
          >
            <X className="w-4 h-4 text-[#86868b]" />
          </button>
        </div>
        <div className="p-5 space-y-4">
          {canEditDetails && (
            <>
              <div>
                <label className="block text-[11px] font-medium text-[#86868b] mb-1.5">Ürün Adı</label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full h-[40px] px-3 text-[14px] bg-[#f5f5f7] rounded-xl border border-transparent focus:border-[#e63462]/50 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#86868b] mb-1.5">Kategori</label>
                <CustomSelect
                  value={editCategoryId}
                  onChange={(e) => setEditCategoryId(e.target.value)}
                  className="w-full h-[40px] px-3 text-[13px] bg-[#f5f5f7] rounded-xl border border-transparent focus:border-[#e63462]/50 focus:outline-none"
                >
                  {orderedCategoryList(categories).map((c) => (
                    <option key={c.id} value={c.id}>
                      {"\u00A0".repeat(categoryDepth(categories, c.id) * 2)}
                      {c.name}
                    </option>
                  ))}
                </CustomSelect>
              </div>
            </>
          )}
          <div className={canEditDetails ? "grid grid-cols-2 gap-3" : ""}>
            {canChangePrice && (
              <div>
                <label className="block text-[11px] font-medium text-[#86868b] mb-1.5">Satış Fiyatı (TL)</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={editPrice}
                  onChange={(e) => setEditPrice(e.target.value)}
                  className="w-full h-[40px] px-3 text-[14px] bg-[#f5f5f7] rounded-xl border border-transparent focus:border-[#e63462]/50 focus:outline-none"
                />
              </div>
            )}
            {canEditDetails && (
              <div>
                <label className="block text-[11px] font-medium text-[#86868b] mb-1.5">Maliyet Fiyatı (TL, opsiyonel)</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={editCostPrice}
                  onChange={(e) => setEditCostPrice(e.target.value)}
                  placeholder="0.00"
                  className="w-full h-[40px] px-3 text-[14px] bg-[#f5f5f7] rounded-xl border border-transparent focus:border-[#e63462]/50 focus:outline-none"
                />
              </div>
            )}
          </div>
          {canEditDetails && (
            <>
              <div>
                <label className="block text-[11px] font-medium text-[#86868b] mb-1.5">Açıklama (opsiyonel)</label>
                <textarea
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  rows={2}
                  className="w-full px-3 py-2 text-[14px] bg-[#f5f5f7] rounded-xl border border-transparent focus:border-[#e63462]/50 focus:outline-none resize-none"
                />
              </div>
              <ProductNutritionAllergensFields
                calories={editCalories}
                setCalories={setEditCalories}
                allergens={editAllergens}
                setAllergens={setEditAllergens}
              />
              {setEditCommissionRate && setEditCommissionFixed && (
                <ProductCommissionFields
                  commissionRate={editCommissionRate}
                  setCommissionRate={setEditCommissionRate}
                  commissionFixed={editCommissionFixed}
                  setCommissionFixed={setEditCommissionFixed}
                />
              )}
              {setEditShowInMenu && (
                <label className="flex items-center justify-between rounded-xl border border-[#d1d1d6]/60 bg-[#f5f5f7] px-3.5 py-2.5 cursor-pointer select-none">
                  <div>
                    <p className="text-[12px] font-semibold text-[#1d1d1f]">QR Menüde Göster</p>
                    <p className="text-[11px] text-[#86868b]">Kapatıldığında ürün terminal ve kasada kalır, müşteri QR menüsünde gizlenir</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={editShowInMenu}
                    onChange={(e) => setEditShowInMenu(e.target.checked)}
                    className="w-4 h-4 rounded accent-[#e63462]"
                  />
                </label>
              )}
              <div>
                <label className="block text-[11px] font-medium text-[#86868b] mb-1.5">Fotoğraf</label>
                <ImageUpload value={editImage} onChange={setEditImage} onUpload={onUpload} />
              </div>
            </>
          )}
        </div>
        <div className="px-5 py-4 border-t border-[#e8e8ed] flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-[38px] px-5 text-[13px] font-medium text-[#86868b] rounded-xl border border-[#d1d1d6]/60 hover:bg-[#f5f5f7]"
          >
            İptal
          </button>
          <button
            type="button"
            onClick={onSave}
            className="h-[38px] px-5 text-[13px] font-medium text-white bg-[#e63462] rounded-xl hover:bg-[#d42d56]"
          >
            Kaydet
          </button>
        </div>
      </div>
    </div>
  )
}

export function DeleteProductConfirmModal(props: {
  product: PanelProduct
  onCancel: () => void
  onConfirm: () => void
}) {
  const { product, onCancel, onConfirm } = props

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel()
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [onCancel])

  return (
    <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-[400px]">
        <div className="flex items-start gap-3 px-5 pt-5">
          <div className="w-10 h-10 rounded-full bg-red-50 flex items-center justify-center flex-shrink-0">
            <AlertTriangle className="w-5 h-5 text-red-500" />
          </div>
          <div>
            <h3 className="text-[15px] font-semibold text-[#1d1d1f]">Ürünü Sil</h3>
            <p className="text-[12px] text-[#86868b] mt-1 leading-relaxed">
              <span className="font-semibold text-[#1d1d1f]">{product.name}</span> ürünü menüden kalıcı olarak silinecek.
            </p>
          </div>
        </div>
        <div className="flex justify-end gap-2 px-5 py-4 mt-2">
          <button
            type="button"
            onClick={onCancel}
            className="h-[34px] px-4 text-[12px] font-medium text-[#636366] bg-[#f5f5f7] rounded-lg hover:bg-[#e8e8ed]"
          >
            İptal
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="h-[34px] px-4 text-[12px] font-semibold text-white bg-red-500 rounded-lg hover:bg-red-600"
          >
            Sil
          </button>
        </div>
      </div>
    </div>
  )
}
