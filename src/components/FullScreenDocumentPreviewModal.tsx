import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { DocumentInfo } from '../types';
import { DocumentTemplate } from './DocumentTemplate';
import { exportDocumentToPdf, exportDocumentToPng } from '../utils/documentExport';
import {
  ArrowLeft,
  Edit3,
  FileDown,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  MoveHorizontal,
  Printer,
  X,
  ZoomIn,
  ZoomOut
} from 'lucide-react';

interface FullScreenDocumentPreviewModalProps {
  document: DocumentInfo;
  onClose: () => void;
  onEdit?: (doc: DocumentInfo) => void;
}

type FitMode = 'fit-page' | 'fit-width' | 'custom';

const getDocCategoryLabelTH = (type: DocumentInfo['type']): string => {
  switch (type) {
    case 'QUOTATION':
      return 'ใบเสนอราคา';
    case 'DELIVERY_NOTE':
      return 'ใบส่งของ';
    case 'BILLING_NOTE':
      return 'ใบแจ้งหนี้ / ใบวางบิล';
    case 'RECEIPT':
      return 'ใบเสร็จรับเงิน';
    case 'PURCHASE_ORDER':
      return 'ใบสั่งซื้อ Supplier';
    default:
      return 'เอกสารการค้า';
  }
};

export const FullScreenDocumentPreviewModal: React.FC<FullScreenDocumentPreviewModalProps> = ({
  document: doc,
  onClose,
  onEdit
}) => {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const sheetWrapperRef = useRef<HTMLDivElement | null>(null);

  const [fitMode, setFitMode] = useState<FitMode>('fit-page');
  const [customScale, setCustomScale] = useState<number>(1);
  const [viewportSize, setViewportSize] = useState<{ w: number; h: number }>({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight - 64 : 800
  });
  // Default 210mm x 297mm at 96dpi ≈ 794 x 1123 px
  const [sheetSize, setSheetSize] = useState<{ w: number; h: number }>({ w: 794, h: 1123 });
  const [exportingFormat, setExportingFormat] = useState<'png' | 'pdf' | null>(null);

  // Close on Escape key
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  // Measure viewport and A4 sheet dimensions continuously so it never clips off screen edges
  useLayoutEffect(() => {
    const updateSizes = () => {
      if (viewportRef.current) {
        const rect = viewportRef.current.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          setViewportSize({ w: rect.width, h: rect.height });
        }
      }
      if (sheetWrapperRef.current) {
        const sheetEl = sheetWrapperRef.current.querySelector<HTMLElement>('.a4-document-sheet');
        if (sheetEl) {
          const w = sheetEl.offsetWidth;
          const h = sheetEl.offsetHeight;
          if (w > 0 && h > 0) {
            setSheetSize(prev => (prev.w === w && prev.h === h ? prev : { w, h }));
          }
        }
      }
    };

    updateSizes();

    const ro = new ResizeObserver(() => {
      updateSizes();
    });
    if (viewportRef.current) ro.observe(viewportRef.current);
    const sheetEl = sheetWrapperRef.current?.querySelector<HTMLElement>('.a4-document-sheet');
    if (sheetEl) ro.observe(sheetEl);

    window.addEventListener('resize', updateSizes);
    const timer = window.setTimeout(updateSizes, 120);

    return () => {
      ro.disconnect();
      window.removeEventListener('resize', updateSizes);
      window.clearTimeout(timer);
    };
  }, [doc]);

  const padX = viewportSize.w < 640 ? 16 : 36;
  const padY = viewportSize.h < 640 ? 16 : 32;
  const availW = Math.max(240, viewportSize.w - padX);
  const availH = Math.max(240, viewportSize.h - padY);

  const fitWidthScale = Math.min(1.25, availW / sheetSize.w);
  const fitPageScale = Math.min(1.15, availW / sheetSize.w, availH / sheetSize.h);

  const activeScale = Math.max(
    0.25,
    Math.min(
      1.6,
      fitMode === 'fit-page' ? fitPageScale : fitMode === 'fit-width' ? fitWidthScale : customScale
    )
  );

  const scaledW = Math.round(sheetSize.w * activeScale);
  const scaledH = Math.round(sheetSize.h * activeScale);

  const handleZoomStep = (delta: number) => {
    const next = Math.max(0.35, Math.min(1.5, Number((activeScale + delta).toFixed(2))));
    setFitMode('custom');
    setCustomScale(next);
  };

  const handleExport = async (format: 'png' | 'pdf') => {
    if (exportingFormat) return;
    setExportingFormat(format);
    try {
      if (format === 'png') {
        await exportDocumentToPng(doc);
      } else {
        await exportDocumentToPdf(doc);
      }
    } finally {
      setExportingFormat(null);
    }
  };

  const modalContent = (
    <div
      className="a4-print-portal fixed inset-0 z-[100] w-screen h-[100dvh] bg-[#23311D]/85 backdrop-blur-sm flex flex-col overflow-hidden print:static print:inset-auto print:w-auto print:h-auto print:bg-white print:overflow-visible"
      role="dialog"
      aria-modal="true"
      aria-label={`ตัวอย่างเอกสาร ${doc.documentNo}`}
    >
      {/* Single Compact Full-Width Top Bar (Always visible, never clipped) */}
      <header className="a4-no-print print:hidden shrink-0 bg-white border-b border-[#E6E2D6] px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 shadow-sm">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 bg-[#F7F5EF] hover:bg-[#EFECE2] text-[#23311D] rounded-xl font-medium text-xs flex items-center gap-1.5 border border-[#E6E2D6] shrink-0"
          >
            <ArrowLeft className="w-4 h-4 text-[#8B5E34]" />
            <span>ย้อนกลับ</span>
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-semibold text-[#5A8F3E] bg-[#F7F5EF] border border-[#E6E2D6] px-2 py-0.5 rounded-md shrink-0">
                {getDocCategoryLabelTH(doc.type)}
              </span>
              <h3 className="font-bold text-[#263E1A] text-xs sm:text-sm font-mono tabular-nums truncate">
                {doc.documentNo}
              </h3>
              <span className="hidden md:inline text-xs text-[#6B665B] truncate max-w-[220px]">
                · {doc.customerName}
              </span>
            </div>
          </div>
        </div>

        {/* Zoom & Fit Controls + Export / Edit Actions */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 ml-auto">
          {/* Fit Mode & Zoom Bar */}
          <div className="inline-flex items-center bg-[#F7F5EF] border border-[#E6E2D6] rounded-xl p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setFitMode('fit-page')}
              className={`px-2 py-1 rounded-lg font-medium flex items-center gap-1 transition-colors ${
                fitMode === 'fit-page'
                  ? 'bg-[#263E1A] text-white'
                  : 'text-[#6B665B] hover:text-[#23311D]'
              }`}
              title="ย่อ/ขยายให้เห็นเต็มหน้า A4 ทั้งแผ่นโดยไม่ตกขอบ"
            >
              <Maximize2 className="w-3 h-3" />
              <span className="hidden sm:inline">เต็มหน้า A4</span>
            </button>
            <button
              type="button"
              onClick={() => setFitMode('fit-width')}
              className={`px-2 py-1 rounded-lg font-medium flex items-center gap-1 transition-colors ${
                fitMode === 'fit-width'
                  ? 'bg-[#263E1A] text-white'
                  : 'text-[#6B665B] hover:text-[#23311D]'
              }`}
              title="ขยายให้พอดีความกว้างหน้าจอเพื่ออ่านชัด"
            >
              <MoveHorizontal className="w-3 h-3" />
              <span className="hidden sm:inline">พอดีความกว้าง</span>
            </button>
            <button
              type="button"
              onClick={() => handleZoomStep(-0.1)}
              className="p-1 text-[#6B665B] hover:text-[#23311D] rounded-lg"
              title="ย่อขนาด"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setFitMode('custom');
                setCustomScale(1);
              }}
              className="px-1.5 py-0.5 font-mono font-semibold text-[#263E1A] tabular-nums hover:bg-white rounded"
              title="ขนาดจริง 100%"
            >
              {Math.round(activeScale * 100)}%
            </button>
            <button
              type="button"
              onClick={() => handleZoomStep(0.1)}
              className="p-1 text-[#6B665B] hover:text-[#23311D] rounded-lg"
              title="ขยายขนาด"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          {onEdit && (
            <button
              type="button"
              onClick={() => onEdit(doc)}
              className="px-3 py-1.5 bg-[#FAF8F3] hover:bg-[#EFECE2] text-[#8B5E34] border border-[#E6E2D6] rounded-xl font-semibold text-xs flex items-center gap-1.5"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>แก้ไข</span>
            </button>
          )}

          <button
            type="button"
            disabled={exportingFormat !== null}
            onClick={() => handleExport('png')}
            className="px-3 py-1.5 bg-[#5A8F3E] hover:bg-[#436E2C] disabled:opacity-60 text-white rounded-xl font-medium text-xs flex items-center gap-1.5"
          >
            {exportingFormat === 'png' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <ImageIcon className="w-3.5 h-3.5" />
            )}
            <span>{exportingFormat === 'png' ? 'กำลังสร้าง...' : 'PNG'}</span>
          </button>

          <button
            type="button"
            disabled={exportingFormat !== null}
            onClick={() => handleExport('pdf')}
            className="px-3 py-1.5 bg-[#8B5E34] hover:bg-[#6E4927] disabled:opacity-60 text-white rounded-xl font-medium text-xs flex items-center gap-1.5"
          >
            {exportingFormat === 'pdf' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <FileDown className="w-3.5 h-3.5" />
            )}
            <span>{exportingFormat === 'pdf' ? 'กำลังสร้าง...' : 'PDF'}</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="px-3 py-1.5 bg-[#263E1A] hover:bg-[#1a2c11] text-white rounded-xl font-medium text-xs flex items-center gap-1.5"
          >
            <Printer className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">พิมพ์ A4</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#8B5E34] hover:text-[#23311D] hover:bg-[#F7F5EF] rounded-xl"
            title="ปิดหน้าต่าง (Esc)"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Auto-Fit Full-Screen A4 Stage (Zero Horizontal/Vertical Edge Clipping) */}
      <div
        ref={viewportRef}
        className="flex-1 min-h-0 w-full overflow-auto bg-[#DFD9C9] p-2 sm:p-4 flex justify-center items-start print:bg-white print:p-0 print:overflow-visible print:block"
      >
        <div
          className="a4-scale-outer shrink-0 relative my-auto"
          style={{
            width: `${scaledW}px`,
            height: `${scaledH}px`
          }}
        >
          <div
            ref={sheetWrapperRef}
            className="a4-scale-inner origin-top-left"
            style={{
              width: `${sheetSize.w}px`,
              transform: `scale(${activeScale})`
            }}
          >
            <DocumentTemplate document={doc} hideToolbar={true} />
          </div>
        </div>
      </div>
    </div>
  );

  if (typeof window === 'undefined' || !window.document?.body) {
    return modalContent;
  }

  return createPortal(modalContent, window.document.body);
};
