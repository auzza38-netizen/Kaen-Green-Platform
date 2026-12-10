import React, { useState } from 'react';
import { ParsedPoOcrResult, ParsedPoOcrItem, Product } from '../types';
import {
  ScanText,
  Upload,
  X,
  FileText,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Plus,
  Trash2,
  ArrowRight
} from 'lucide-react';

interface PoOcrModalProps {
  isOpen: boolean;
  products: Product[];
  onClose: () => void;
  onCreateDeliveryFromPo: (poData: ParsedPoOcrResult) => void;
}

export const PoOcrModal: React.FC<PoOcrModalProps> = ({
  isOpen,
  products = [],
  onClose,
  onCreateDeliveryFromPo
}) => {
  const [filePreview, setFilePreview] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [fileBase64, setFileBase64] = useState<string>('');
  const [mimeType, setMimeType] = useState<string>('');
  const [rawText, setRawText] = useState<string>('');
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [parsedPo, setParsedPo] = useState<ParsedPoOcrResult | null>(null);

  if (!isOpen) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4.5 * 1024 * 1024) {
      setErrorMsg('ไฟล์มีขนาดใหญ่เกิน 4.5 MB กรุณาย่อขนาดไฟล์ภาพหรือ PDF ก่อนอัปโหลด');
      return;
    }
    setErrorMsg('');
    setFileName(file.name);
    setMimeType(file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/png'));

    const reader = new FileReader();
    reader.onload = ev => {
      const result = String(ev.target?.result || '');
      setFileBase64(result);
      if (file.type.startsWith('image/')) {
        setFilePreview(result);
      } else {
        setFilePreview(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRunOcr = async () => {
    if (!fileBase64 && !rawText.trim()) {
      setErrorMsg('กรุณาอัปโหลดรูปภาพ/PDF ใบสั่งซื้อ (PO) หรือวางข้อความจากใบ PO ก่อนกดอ่านข้อมูล');
      return;
    }

    setIsScanning(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/ocr/po', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileDataBase64: fileBase64 || undefined,
          mimeType: mimeType || undefined,
          rawText: rawText.trim() || undefined,
          products: products.map(p => ({
            id: p.id,
            code: p.code,
            name: p.name,
            unit: p.unit,
            sellingPrice: p.sellingPrice
          }))
        })
      });

      if (res.status === 413) {
        setErrorMsg('ไฟล์ใบ PO มีขนาดใหญ่เกินที่เซิร์ฟเวอร์รองรับ กรุณาย่อขนาดไฟล์ให้ไม่เกิน 4 MB แล้วลองใหม่');
        return;
      }

      const rawBody = await res.text();
      let data: any = null;
      try {
        data = rawBody ? JSON.parse(rawBody) : null;
      } catch {
        const trimmed = rawBody.trim().toLowerCase();
        if (trimmed.startsWith('<!doctype') || trimmed.startsWith('<html')) {
          setErrorMsg(
            'ปลายทาง OCR (/api/ocr/po) ยังไม่เปิดทำงานบนเซิร์ฟเวอร์นี้ — กรุณา Deploy โค้ดล่าสุดขึ้น Netlify และตั้งค่าตัวแปร GEMINI_API_KEY ใน Netlify Environment Variables (เปิดสิทธิ์ Functions)'
          );
          return;
        }
        setErrorMsg(`ระบบ OCR ตอบกลับในรูปแบบที่ไม่ถูกต้อง (HTTP ${res.status})`);
        return;
      }

      if (!res.ok || !data?.poData) {
        setErrorMsg(data?.error || 'ไม่สามารถอ่านข้อมูลใบ PO ได้ กรุณาตรวจสอบไฟล์และลองใหม่อีกครั้ง');
        return;
      }

      setParsedPo(data.poData as ParsedPoOcrResult);
    } catch (err: any) {
      setErrorMsg(err?.message || 'เกิดข้อผิดพลาดในการเชื่อมต่อระบบ OCR');
    } finally {
      setIsScanning(false);
    }
  };

  const updateItemField = (index: number, patch: Partial<ParsedPoOcrItem>) => {
    if (!parsedPo) return;
    const nextItems = parsedPo.items.map((item, i) => {
      if (i !== index) return item;
      const merged = { ...item, ...patch };
      merged.amount = Number((merged.quantity * merged.unitPrice).toFixed(2));
      return merged;
    });
    setParsedPo({ ...parsedPo, items: nextItems });
  };

  const handleMapCatalogProduct = (index: number, prodId: string) => {
    if (!parsedPo) return;
    if (!prodId) {
      updateItemField(index, { productId: '' });
      return;
    }
    const found = products.find(p => p.id === prodId);
    if (!found) return;
    updateItemField(index, {
      productId: found.id,
      productCode: found.code,
      productName: found.name,
      unit: found.unit,
      unitPrice: found.sellingPrice
    });
  };

  const handleAddBlankRow = () => {
    if (!parsedPo) return;
    const firstProd = products[0];
    setParsedPo({
      ...parsedPo,
      items: [
        ...parsedPo.items,
        {
          productId: firstProd?.id || '',
          productCode: firstProd?.code || `PO-ITEM-${parsedPo.items.length + 1}`,
          productName: firstProd?.name || 'สินค้าใหม่',
          unit: firstProd?.unit || 'หน่วย',
          quantity: 1,
          unitPrice: firstProd?.sellingPrice || 0,
          amount: firstProd?.sellingPrice || 0
        }
      ]
    });
  };

  const handleRemoveRow = (index: number) => {
    if (!parsedPo) return;
    setParsedPo({
      ...parsedPo,
      items: parsedPo.items.filter((_, i) => i !== index)
    });
  };

  const handleConfirmLinkToDelivery = () => {
    if (!parsedPo || parsedPo.items.length === 0) return;
    onCreateDeliveryFromPo(parsedPo);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#23311D]/65 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-4xl w-full p-6 shadow-2xl border border-[#E6E2D6] my-8 space-y-5 text-xs">
        <div className="flex items-center justify-between pb-3 border-b border-[#E6E2D6]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#F7F5EF] border border-[#E6E2D6] flex items-center justify-center text-[#5A8F3E]">
              <ScanText className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-[#263E1A] text-base">
                อ่านใบ PO ด้วย OCR และเชื่อมข้อมูลสร้างใบส่งสินค้า (DO)
              </h3>
              <p className="text-[11px] text-[#6B665B]">
                อัปโหลดภาพหรือไฟล์ PDF ใบสั่งซื้อ (PO) ระบบจะดึงชื่อลูกค้า ที่อยู่ และรายการสินค้าเพื่อนำไปออกใบส่งของทันที
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#8B5E34] hover:text-[#23311D] hover:bg-[#F7F5EF]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {errorMsg && (
          <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] rounded-xl flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Step 1: Upload PO Image/PDF or Paste Text */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-[#FAF8F3] border border-[#E6E2D6] rounded-xl p-4 space-y-3">
            <p className="font-semibold text-[#263E1A]">1. อัปโหลดไฟล์ใบสั่งซื้อ (ภาพ / PDF)</p>
            <label className="flex flex-col items-center justify-center border-2 border-dashed border-[#5A8F3E]/40 hover:border-[#5A8F3E] rounded-xl p-5 cursor-pointer bg-white transition-colors text-center">
              <Upload className="w-7 h-7 text-[#5A8F3E] mb-2" />
              <span className="font-semibold text-[#263E1A]">
                {fileName ? `ไฟล์ที่เลือก: ${fileName}` : 'คลิกเพื่อเลือกไฟล์ใบ PO (PNG, JPG, WebP, PDF)'}
              </span>
              <span className="text-[11px] text-[#6B665B] mt-1">
                รองรับเอกสารสั่งซื้อภาษาไทยและภาษาอังกฤษ
              </span>
              <input
                type="file"
                accept="image/*,application/pdf"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>

            {filePreview && (
              <div className="rounded-xl overflow-hidden border border-[#E6E2D6] bg-white max-h-48 flex items-center justify-center">
                <img
                  src={filePreview}
                  alt="ตัวอย่างใบ PO"
                  className="max-h-48 w-auto object-contain"
                />
              </div>
            )}
            {!filePreview && fileName && (
              <div className="p-2.5 bg-white rounded-xl border border-[#E6E2D6] flex items-center gap-2 text-[#263E1A]">
                <FileText className="w-4 h-4 text-[#5A8F3E]" />
                <span className="truncate font-medium">{fileName}</span>
              </div>
            )}
          </div>

          <div className="bg-[#FAF8F3] border border-[#E6E2D6] rounded-xl p-4 flex flex-col justify-between space-y-3">
            <div className="space-y-2 flex-1 flex flex-col">
              <p className="font-semibold text-[#263E1A]">หรือวางข้อความจากใบ PO (กรณีไม่มีไฟล์ภาพ)</p>
              <textarea
                rows={6}
                placeholder="วางรายละเอียดจากอีเมลหรือข้อความ PO เช่น เลขที่ PO, ชื่อบริษัทลูกค้า, ที่อยู่ และรายการสินค้า + จำนวน..."
                value={rawText}
                onChange={e => setRawText(e.target.value)}
                className="w-full flex-1 p-3 bg-white border border-[#E6E2D6] rounded-xl text-xs focus:outline-none focus:border-[#5A8F3E] resize-none"
              />
            </div>

            <button
              type="button"
              disabled={isScanning}
              onClick={handleRunOcr}
              className="w-full py-2.5 px-4 bg-[#5A8F3E] hover:bg-[#436E2C] text-white rounded-xl font-semibold transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {isScanning ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>กำลังอ่านข้อมูลใบ PO ด้วย OCR...</span>
                </>
              ) : (
                <>
                  <ScanText className="w-4 h-4" />
                  <span>อ่านข้อมูลใบ PO ด้วย OCR</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Step 2: Review Extracted PO Data before creating Delivery Note */}
        {parsedPo && (
          <div className="bg-[#FAF8F3] border border-[#5A8F3E] rounded-2xl p-4 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-[#E6E2D6]">
              <div className="flex items-center gap-2 text-[#263E1A] font-bold text-sm">
                <CheckCircle2 className="w-4 h-4 text-[#5A8F3E]" />
                <span>ตรวจสอบและแก้ไขข้อมูลที่อ่านได้จากใบ PO ก่อนสร้างใบส่งของ</span>
              </div>
              <span className="text-[11px] font-mono text-[#8B5E34]">
                พบสินค้า {parsedPo.items.length} รายการ
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="font-semibold text-[#23311D] block mb-1">เลขที่ใบ PO อ้างอิง</label>
                <input
                  type="text"
                  value={parsedPo.poNumber}
                  onChange={e => setParsedPo({ ...parsedPo, poNumber: e.target.value })}
                  placeholder="เช่น PO-2026-001"
                  className="w-full p-2 bg-white border border-[#E6E2D6] rounded-xl font-mono"
                />
              </div>
              <div>
                <label className="font-semibold text-[#23311D] block mb-1">ชื่อลูกค้า / บริษัทผู้สั่งซื้อ *</label>
                <input
                  type="text"
                  value={parsedPo.customerName}
                  onChange={e => setParsedPo({ ...parsedPo, customerName: e.target.value })}
                  className="w-full p-2 bg-white border border-[#E6E2D6] rounded-xl"
                />
              </div>
              <div>
                <label className="font-semibold text-[#23311D] block mb-1">ชื่อผู้ติดต่อ / ผู้รับสินค้า</label>
                <input
                  type="text"
                  value={parsedPo.recipientName || ''}
                  onChange={e => setParsedPo({ ...parsedPo, recipientName: e.target.value })}
                  className="w-full p-2 bg-white border border-[#E6E2D6] rounded-xl"
                />
              </div>
              <div>
                <label className="font-semibold text-[#23311D] block mb-1">เบอร์โทรศัพท์</label>
                <input
                  type="text"
                  value={parsedPo.customerPhone || ''}
                  onChange={e => setParsedPo({ ...parsedPo, customerPhone: e.target.value })}
                  className="w-full p-2 bg-white border border-[#E6E2D6] rounded-xl font-mono"
                />
              </div>
              <div>
                <label className="font-semibold text-[#23311D] block mb-1">เลขประจำตัวผู้เสียภาษี</label>
                <input
                  type="text"
                  value={parsedPo.customerTaxId || ''}
                  onChange={e => setParsedPo({ ...parsedPo, customerTaxId: e.target.value })}
                  className="w-full p-2 bg-white border border-[#E6E2D6] rounded-xl font-mono"
                />
              </div>
              <div>
                <label className="font-semibold text-[#23311D] block mb-1">หมายเหตุจาก PO</label>
                <input
                  type="text"
                  value={parsedPo.notes || ''}
                  onChange={e => setParsedPo({ ...parsedPo, notes: e.target.value })}
                  className="w-full p-2 bg-white border border-[#E6E2D6] rounded-xl"
                />
              </div>
            </div>

            <div>
              <label className="font-semibold text-[#23311D] block mb-1">ที่อยู่จัดส่ง</label>
              <input
                type="text"
                value={parsedPo.customerAddress || ''}
                onChange={e => setParsedPo({ ...parsedPo, customerAddress: e.target.value })}
                className="w-full p-2 bg-white border border-[#E6E2D6] rounded-xl"
              />
            </div>

            {/* Extracted Items Table */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#263E1A]">รายการสินค้าจากใบ PO</span>
                <button
                  type="button"
                  onClick={handleAddBlankRow}
                  className="text-[#5A8F3E] font-semibold hover:underline flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>เพิ่มรายการสินค้า</span>
                </button>
              </div>

              <div className="overflow-x-auto bg-white rounded-xl border border-[#E6E2D6]">
                <table className="w-full text-xs text-left border-collapse">
                  <thead className="bg-[#FAF8F3] border-b border-[#E6E2D6] text-[#8B5E34]">
                    <tr>
                      <th className="p-2.5">จับคู่สินค้าในคลัง (ถ้ามี)</th>
                      <th className="p-2.5">ชื่อสินค้าในใบส่งของ</th>
                      <th className="p-2.5 w-20">หน่วย</th>
                      <th className="p-2.5 w-20 text-center">จำนวน</th>
                      <th className="p-2.5 w-24 text-right">ราคา/หน่วย</th>
                      <th className="p-2.5 w-24 text-right">รวม (บาท)</th>
                      <th className="p-2.5 w-10"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6E2D6]">
                    {parsedPo.items.map((item, idx) => (
                      <tr key={idx}>
                        <td className="p-2">
                          <select
                            value={item.productId || ''}
                            onChange={e => handleMapCatalogProduct(idx, e.target.value)}
                            className="w-full p-1.5 bg-[#F7F5EF] border border-[#E6E2D6] rounded-lg text-[11px]"
                          >
                            <option value="">-- ใช้รายการจาก PO --</option>
                            {products.map(p => (
                              <option key={p.id} value={p.id}>
                                [{p.code}] {p.name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="p-2">
                          <input
                            type="text"
                            value={item.productName}
                            onChange={e => updateItemField(idx, { productName: e.target.value })}
                            className="w-full p-1.5 bg-[#F7F5EF] border border-[#E6E2D6] rounded-lg"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="text"
                            value={item.unit}
                            onChange={e => updateItemField(idx, { unit: e.target.value })}
                            className="w-full p-1.5 bg-[#F7F5EF] border border-[#E6E2D6] rounded-lg"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="number"
                            min="1"
                            value={item.quantity}
                            onChange={e =>
                              updateItemField(idx, { quantity: Math.max(1, Number(e.target.value) || 1) })
                            }
                            className="w-full p-1.5 bg-[#F7F5EF] border border-[#E6E2D6] rounded-lg text-center font-mono font-bold"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={item.unitPrice}
                            onChange={e =>
                              updateItemField(idx, { unitPrice: Math.max(0, Number(e.target.value) || 0) })
                            }
                            className="w-full p-1.5 bg-[#F7F5EF] border border-[#E6E2D6] rounded-lg text-right font-mono"
                          />
                        </td>
                        <td className="p-2 text-right font-mono font-semibold text-[#5A8F3E] tabular-nums">
                          ฿{item.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </td>
                        <td className="p-2 text-center">
                          <button
                            type="button"
                            onClick={() => handleRemoveRow(idx)}
                            className="p-1 text-[#8B5E34] hover:text-[#DC2626]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-end gap-2 pt-2 border-t border-[#E6E2D6]">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-white border border-[#E6E2D6] text-[#23311D] rounded-xl font-medium"
              >
                ปิดหน้าต่าง
              </button>
              <button
                type="button"
                disabled={parsedPo.items.length === 0 || !parsedPo.customerName.trim()}
                onClick={handleConfirmLinkToDelivery}
                className="px-5 py-2.5 bg-[#5A8F3E] hover:bg-[#436E2C] text-white rounded-xl font-semibold flex items-center gap-2 disabled:opacity-50"
              >
                <span>เชื่อมข้อมูลไปสร้างใบส่งสินค้า (DO)</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
