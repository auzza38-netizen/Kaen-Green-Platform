import React, { useState } from 'react';
import { DocumentInfo, formatShippingMethod } from '../types';
import { thaiBahtText } from '../utils/thaiBaht';
import { exportDocumentToPdf, exportDocumentToPng } from '../utils/documentExport';
import { Truck, Building2, Phone, User, ArrowLeft, Home, Printer, Image as ImageIcon, FileDown, Loader2 } from 'lucide-react';

interface DocumentTemplateProps {
  document: DocumentInfo;
  companyName?: string;
  companyAddress?: string;
  companyTaxId?: string;
  companyPhone?: string;
  onBack?: () => void;
  onGoHome?: () => void;
  hideToolbar?: boolean;
}

const formatPaymentMethodTH = (method?: DocumentInfo['paymentMethod'] | string): string => {
  switch (method) {
    case 'CASH':
      return 'เงินสด (Cash)';
    case 'PROMPTPAY':
      return 'พร้อมเพย์ (PromptPay)';
    case 'TRANSFER':
      return 'โอนเงินผ่านธนาคาร';
    case 'CREDIT':
      return 'เครดิต / วางบิล';
    default:
      return method ? String(method) : 'โอนเงิน / พร้อมเพย์';
  }
};

export const DocumentTemplate: React.FC<DocumentTemplateProps> = ({
  document,
  companyName = 'บริษัท ออร์แกนิก เวจจี ฮับ จำกัด',
  companyAddress = '326 หมู่ที่ 1 (นอกเขต) ตําบลหนองโก อําเภอกระนวน จังหวัดขอนแก่น 40170',
  companyTaxId = '0405567001327',
  companyPhone = '082 369 2868',
  onBack,
  onGoHome,
  hideToolbar = false
}) => {
  const [exportingFormat, setExportingFormat] = useState<'png' | 'pdf' | null>(null);

  const handleExport = async (format: 'png' | 'pdf') => {
    if (exportingFormat) return;
    setExportingFormat(format);
    try {
      if (format === 'png') {
        await exportDocumentToPng(document);
      } else {
        await exportDocumentToPdf(document);
      }
    } finally {
      setExportingFormat(null);
    }
  };

  const getDocTitleTH = () => {
    switch (document.type) {
      case 'QUOTATION':
        return 'ใบเสนอราคา (QUOTATION)';
      case 'DELIVERY_NOTE':
        return 'ใบส่งของ (DELIVERY NOTE)';
      case 'BILLING_NOTE':
        return 'ใบแจ้งหนี้ / ใบวางบิล (INVOICE / BILLING NOTE)';
      case 'RECEIPT':
        return 'ใบเสร็จรับเงิน / ใบกำกับภาษี (RECEIPT)';
      case 'PURCHASE_ORDER':
        return 'ใบสั่งซื้อ / ใบรับสินค้าผู้จัดส่ง (PURCHASE ORDER)';
      default:
        return 'เอกสารการค้า';
    }
  };

  const isSupplierDoc = document.partyType === 'SUPPLIER' || Boolean(document.supplierId);

  return (
    <div className={hideToolbar ? 'inline-block' : 'w-full space-y-3'}>
      {/* Screen-only Navigation & Export Toolbar (Kept outside A4 sheet so Print, PNG & PDF are pure A4) */}
      {!hideToolbar && (
        <div className="a4-no-print print:hidden flex flex-wrap items-center justify-between gap-2.5 bg-white p-3 rounded-xl border border-[#E6E2D6] max-w-[210mm] mx-auto">
          <div className="flex items-center gap-2">
            {onBack && (
              <button
                onClick={onBack}
                className="px-3.5 py-2 bg-[#F7F5EF] hover:bg-[#EFECE2] text-[#23311D] border border-[#E6E2D6] rounded-xl font-medium text-xs transition-colors flex items-center gap-1.5"
              >
                <ArrowLeft className="w-4 h-4 text-[#8B5E34]" />
                <span>ย้อนกลับ</span>
              </button>
            )}
            {onGoHome && (
              <button
                onClick={onGoHome}
                className="px-3.5 py-2 bg-[#F7F5EF] hover:bg-[#EFECE2] text-[#263E1A] border border-[#E6E2D6] rounded-xl font-medium text-xs transition-colors flex items-center gap-1.5"
              >
                <Home className="w-4 h-4 text-[#5A8F3E]" />
                <span>กลับหน้าหลัก</span>
              </button>
            )}
            <span className="hidden sm:inline-block text-[11px] font-medium text-[#8B5E34] bg-[#FAF8F3] px-2.5 py-1 rounded-lg border border-[#E6E2D6]">
              มาตรฐาน A4 (210 × 297 มม.)
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 ml-auto">
            <button
              type="button"
              disabled={exportingFormat !== null}
              onClick={() => handleExport('png')}
              className="px-3.5 py-2 bg-[#5A8F3E] hover:bg-[#436E2C] disabled:opacity-60 text-white rounded-xl font-medium text-xs transition-colors flex items-center gap-1.5"
            >
              {exportingFormat === 'png' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ImageIcon className="w-4 h-4" />
              )}
              <span>{exportingFormat === 'png' ? 'กำลังสร้าง PNG...' : 'บันทึก PNG'}</span>
            </button>

            <button
              type="button"
              disabled={exportingFormat !== null}
              onClick={() => handleExport('pdf')}
              className="px-3.5 py-2 bg-[#8B5E34] hover:bg-[#6E4927] disabled:opacity-60 text-white rounded-xl font-medium text-xs transition-colors flex items-center gap-1.5"
            >
              {exportingFormat === 'pdf' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileDown className="w-4 h-4" />
              )}
              <span>{exportingFormat === 'pdf' ? 'กำลังสร้าง PDF...' : 'บันทึก PDF'}</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="px-3.5 py-2 bg-[#263E1A] hover:bg-[#1a2c11] text-white rounded-xl font-medium text-xs transition-colors flex items-center gap-1.5"
            >
              <Printer className="w-4 h-4" />
              <span>พิมพ์ A4</span>
            </button>
          </div>
        </div>
      )}

      {/* Horizontal scroll container on small screens so the A4 paper never distorts */}
      <div className={hideToolbar ? 'print:overflow-visible' : 'w-full overflow-x-auto pb-2 print:overflow-visible print:pb-0'}>
        {/* True A4 Portrait Sheet (210mm x 297mm) */}
        <div
          id={`document-print-area-${document.id}`}
          className="a4-document-sheet bg-white w-[210mm] min-h-[297mm] p-[12mm] sm:p-[14mm] border border-[#E6E2D6] rounded-xl shadow-md mx-auto text-[#23311D] flex flex-col justify-between box-border"
        >
          {/* Top & Middle Content */}
          <div>
            {/* Header section */}
            <div className="flex justify-between items-start border-b-2 border-[#5A8F3E] pb-5 mb-5 gap-4">
              <div className="flex items-start gap-3.5 max-w-[60%]">
                <div className="w-18 h-18 shrink-0 rounded-xl overflow-hidden bg-white border border-[#E6E2D6] p-1 flex items-center justify-center">
                  <img
                    src="/assets/aistudio/______KAEN_GREEN_Official_b72d4a35.png"
                    alt="KAEN GREEN Official Logo"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="space-y-0.5">
                  <h2 className="text-base font-bold text-[#263E1A] tracking-tight leading-snug">
                    {companyName}
                  </h2>
                  <p className="text-[11px] text-[#23311D] leading-relaxed">
                    {companyAddress}
                  </p>
                  <p className="text-[11px] text-[#8B5E34] font-mono tabular-nums">
                    เลขประจำตัวผู้เสียภาษี {companyTaxId}
                  </p>
                  <p className="text-[11px] text-[#8B5E34] font-mono tabular-nums">
                    โทร {companyPhone}
                  </p>
                </div>
              </div>

              <div className="text-right shrink-0 w-[38%]">
                <div className="px-3.5 py-2 border border-[#5A8F3E] bg-[#F7F5EF] text-[#263E1A] rounded-xl font-bold text-xs text-center">
                  {getDocTitleTH()}
                </div>
                <div className="mt-2.5 text-[11px] space-y-1 text-[#6B665B]">
                  <p className="font-semibold text-[#263E1A]">
                    เลขที่เอกสาร:{' '}
                    <span className="font-mono text-xs text-[#5A8F3E] tabular-nums">{document.documentNo}</span>
                  </p>
                  <p>
                    วันที่ออกเอกสาร:{' '}
                    <span className="font-medium text-[#23311D]">
                      {new Date(document.issuedAt).toLocaleDateString('th-TH', {
                        year: 'numeric',
                        month: 'long',
                        day: 'numeric'
                      })}
                    </span>
                  </p>
                  {document.dueDate && (
                    <p>
                      วันครบกำหนด:{' '}
                      <span className="font-medium text-[#8B5E34]">
                        {new Date(document.dueDate).toLocaleDateString('th-TH', {
                          year: 'numeric',
                          month: 'long',
                          day: 'numeric'
                        })}
                      </span>
                    </p>
                  )}
                  <p>
                    ผู้ออกเอกสาร: <span className="font-medium text-[#23311D]">{document.issuedBy}</span>
                  </p>
                </div>
              </div>
            </div>

            {/* Customer / Supplier & Recipient Info Box (Always 2-column A4 grid) */}
            <div className="bg-[#FAF8F3] border border-[#E6E2D6] rounded-xl p-3.5 mb-5 grid grid-cols-2 gap-4 text-[11px] a4-avoid-break">
              <div>
                <h3 className="font-semibold text-[#263E1A] text-xs mb-1 flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-[#5A8F3E] shrink-0" />
                  <span>{isSupplierDoc ? 'ผู้จัดส่งสินค้า (Supplier) & ที่อยู่จัดส่ง' : 'ลูกค้า / ผู้รับสินค้า'}</span>
                </h3>
                <p className="font-semibold text-[#23311D] text-xs">{document.customerName}</p>
                {document.recipientName && (
                  <p className="text-[#6B665B] mt-1 flex items-center gap-1">
                    <User className="w-3 h-3 text-[#5A8F3E] shrink-0" />
                    <span>{isSupplierDoc ? 'ผู้ติดต่อ / ผู้จัดส่ง:' : 'ผู้รับมอบสินค้า:'}</span>
                    <span className="font-semibold text-[#23311D]">{document.recipientName}</span>
                  </p>
                )}
                {document.customerTaxId && (
                  <p className="text-[#8B5E34] font-mono tabular-nums mt-0.5">
                    เลขประจำตัวผู้เสียภาษี: {document.customerTaxId}
                  </p>
                )}
                {document.customerAddress && (
                  <p className="text-[#6B665B] mt-1 leading-relaxed">
                    <span className="font-medium text-[#23311D]">ที่อยู่จัดส่ง: </span>
                    {document.customerAddress}
                  </p>
                )}
                {document.customerPhone && (
                  <p className="text-[#8B5E34] font-mono tabular-nums mt-0.5 flex items-center gap-1">
                    <Phone className="w-3 h-3 shrink-0" />
                    <span>โทร: {document.customerPhone}</span>
                  </p>
                )}
              </div>

              <div className="border-l border-[#E6E2D6] pl-4 space-y-1">
                <h3 className="font-semibold text-[#263E1A] text-xs mb-1 flex items-center gap-1.5">
                  <Truck className="w-3.5 h-3.5 text-[#5A8F3E] shrink-0" />
                  <span>การจัดส่งและชำระเงิน</span>
                </h3>
                <p className="flex justify-between gap-2">
                  <span className="text-[#6B665B]">วิธีการจัดส่ง:</span>
                  <span className="font-semibold text-[#263E1A] text-right">{formatShippingMethod(document.shippingMethod)}</span>
                </p>
                <p className="flex justify-between gap-2">
                  <span className="text-[#6B665B]">สถานะจัดส่ง:</span>
                  <span className="font-semibold text-[#5A8F3E] text-right">
                    {document.deliveryStatus === 'DELIVERED'
                      ? 'ส่งสินค้าเรียบร้อยแล้ว'
                      : document.deliveryStatus === 'IN_TRANSIT'
                      ? 'กำลังจัดส่ง'
                      : document.deliveryStatus === 'CANCELLED'
                      ? 'ยกเลิกรายการ'
                      : 'กำลังเตรียมสินค้า'}
                  </span>
                </p>
                {document.deliveryCompany && (
                  <p className="flex justify-between gap-2">
                    <span className="text-[#6B665B]">ผู้ให้บริการขนส่ง:</span>
                    <span className="font-medium text-[#23311D] text-right">{document.deliveryCompany}</span>
                  </p>
                )}
                {document.poReferenceNo && (
                  <p className="flex justify-between gap-2">
                    <span className="text-[#6B665B]">อ้างอิงใบ PO:</span>
                    <span className="font-mono font-semibold text-[#263E1A] tabular-nums text-right">{document.poReferenceNo}</span>
                  </p>
                )}
                {document.trackingNo && (
                  <p className="flex justify-between gap-2">
                    <span className="text-[#6B665B]">รหัสติดตาม:</span>
                    <span className="font-mono font-semibold text-[#263E1A] tabular-nums text-right">{document.trackingNo}</span>
                  </p>
                )}
                {document.deliveryStatus === 'DELIVERED' && document.deliveryRecipientSigned && (
                  <p className="flex justify-between gap-2">
                    <span className="text-[#6B665B]">ผู้รับมอบที่ลงชื่อ:</span>
                    <span className="font-semibold text-[#263E1A] text-right">{document.deliveryRecipientSigned}</span>
                  </p>
                )}
                {document.deliveryStatus === 'DELIVERED' && document.deliveredAt && (
                  <p className="flex justify-between gap-2">
                    <span className="text-[#6B665B]">ยืนยันส่งสำเร็จเมื่อ:</span>
                    <span className="font-mono text-[#23311D] tabular-nums text-right">
                      {new Date(document.deliveredAt).toLocaleString('th-TH')}
                    </span>
                  </p>
                )}
                <p className="flex justify-between gap-2">
                  <span className="text-[#6B665B]">วิธีชำระเงิน:</span>
                  <span className="font-medium text-[#23311D] text-right">{formatPaymentMethodTH(document.paymentMethod)}</span>
                </p>
              </div>
            </div>

            {/* Items Table */}
            <div className="mb-5">
              <table className="w-full text-[11px] text-left border-collapse">
                <thead>
                  <tr className="bg-[#263E1A] text-white font-semibold">
                    <th className="p-2 text-center w-10 border border-[#263E1A]">ลำดับ</th>
                    <th className="p-2 w-32 border border-[#263E1A]">รหัสสินค้า</th>
                    <th className="p-2 border border-[#263E1A]">รายการสินค้า</th>
                    <th className="p-2 text-center w-14 border border-[#263E1A]">จำนวน</th>
                    <th className="p-2 text-center w-20 border border-[#263E1A]">หน่วย</th>
                    <th className="p-2 text-right w-22 border border-[#263E1A]">ราคา/หน่วย</th>
                    <th className="p-2 text-right w-26 border border-[#263E1A]">จำนวนเงิน (บาท)</th>
                  </tr>
                </thead>
                <tbody>
                  {document.items.map((item, index) => (
                    <tr key={index} className={index % 2 === 0 ? 'bg-white' : 'bg-[#FAF8F3]'}>
                      <td className="p-2 text-center border border-[#E6E2D6] font-mono text-[#6B665B] tabular-nums">
                        {index + 1}
                      </td>
                      <td className="p-2 border border-[#E6E2D6] font-mono text-[#6B665B] tabular-nums break-all">
                        {item.productCode}
                      </td>
                      <td className="p-2 border border-[#E6E2D6] font-medium text-[#23311D]">
                        {item.productName}
                      </td>
                      <td className="p-2 text-center border border-[#E6E2D6] font-bold font-mono text-[#263E1A] tabular-nums">
                        {item.quantity}
                      </td>
                      <td className="p-2 text-center border border-[#E6E2D6] text-[#6B665B]">
                        {item.unit}
                      </td>
                      <td className="p-2 text-right border border-[#E6E2D6] font-mono text-[#23311D] tabular-nums">
                        ฿{item.unitPrice.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </td>
                      <td className="p-2 text-right border border-[#E6E2D6] font-mono font-semibold text-[#263E1A] tabular-nums">
                        ฿{item.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Bottom Anchored Summary & Signature Footer (Kept together cleanly on A4) */}
          <div className="mt-auto space-y-6 a4-avoid-break">
            {/* Summary Section */}
            <div className="grid grid-cols-2 gap-5 items-start">
              <div className="bg-[#F7F5EF] border border-[#E6E2D6] rounded-xl p-3.5 text-[11px] text-[#23311D]">
                <p className="font-semibold text-[#8B5E34] mb-1">จำนวนเงินตัวอักษร (THAI BAHT TEXT)</p>
                <p className="text-xs font-bold text-[#263E1A] bg-white p-2.5 rounded-lg border border-[#E6E2D6]">
                  ({thaiBahtText(document.totalAmount)})
                </p>
                {document.notes && (
                  <div className="mt-2.5 pt-2 border-t border-[#E6E2D6] text-[#6B665B]">
                    <span className="font-semibold text-[#23311D]">หมายเหตุ:</span> {document.notes}
                  </div>
                )}
              </div>

              <div className="space-y-1.5 text-[11px] text-[#6B665B] bg-[#FAF8F3] p-3.5 rounded-xl border border-[#E6E2D6]">
                <div className="flex justify-between">
                  <span>{document.tax > 0 ? 'รวมเงินก่อนภาษี (Subtotal)' : 'รวมเป็นเงิน (Subtotal)'}</span>
                  <span className="font-mono font-medium text-[#23311D] tabular-nums">
                    ฿{document.subtotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>
                </div>
                {document.discount > 0 && (
                  <div className="flex justify-between text-[#8B5E34]">
                    <span>หัก ส่วนลด (Discount)</span>
                    <span className="font-mono font-medium tabular-nums">
                      -฿{document.discount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>{document.tax > 0 ? 'ภาษีมูลค่าเพิ่ม VAT 7%' : 'ภาษีมูลค่าเพิ่ม (ไม่รวม VAT)'}</span>
                  <span className="font-mono font-medium text-[#23311D] tabular-nums">
                    ฿{document.tax.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="flex justify-between border-t border-[#E6E2D6] pt-2 text-xs font-bold text-[#263E1A]">
                  <span>จำนวนเงินรวมสุทธิ (NET TOTAL)</span>
                  <span className="font-mono text-sm text-[#5A8F3E] tabular-nums">
                    ฿{document.totalAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </div>
            </div>

            {/* Signature Footer */}
            <div className="grid grid-cols-3 gap-4 pt-5 border-t border-[#E6E2D6] text-center text-[11px] text-[#6B665B]">
              <div>
                <div className="h-14 border-b border-dashed border-[#8B5E34]/40 mb-2"></div>
                <p className="font-medium text-[#263E1A]">ผู้สั่งซื้อ / ผู้รับสินค้า</p>
                <p className="text-[10px] text-[#8B5E34] mt-1">วันที่ ...../...../..........</p>
              </div>
              <div>
                <div className="h-14 border-b border-dashed border-[#8B5E34]/40 mb-2"></div>
                <p className="font-medium text-[#263E1A]">
                  {document.type === 'QUOTATION' ? 'ผู้จัดทำใบเสนอราคา' : 'ผู้จัดส่งสินค้า'}
                </p>
                <p className="text-[10px] text-[#8B5E34] mt-1">วันที่ ...../...../..........</p>
              </div>
              <div>
                <div className="h-14 border-b border-dashed border-[#8B5E34]/40 mb-2"></div>
                <p className="font-medium text-[#263E1A]">ผู้มีอำนาจลงนาม {companyName}</p>
                <p className="text-[10px] text-[#8B5E34] mt-1">วันที่ ...../...../..........</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
