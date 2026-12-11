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
  ArrowRight,
  ShieldCheck,
  ChevronDown,
  ChevronUp
} from 'lucide-react';

interface OcrDiagnostics {
  httpStatus?: number;
  googleStatus?: string;
  reason?: string;
  service?: string;
  keyType?: 'google-aq' | 'vertex-aq' | 'aistudio-aiza' | 'unknown' | 'missing';
  mode?: string;
  endpoint?: string;
  attemptedModels?: string[];
  rawMessage?: string;
}

interface OcrDiagnosticResult {
  ok: boolean;
  keyConfigured: boolean;
  keyType?: 'google-aq' | 'vertex-aq' | 'aistudio-aiza' | 'unknown' | 'missing';
  mode?: string;
  endpoint?: string;
  model?: string | null;
  message: string;
  diagnostics?: OcrDiagnostics;
}

const formatKeyTypeLabel = (keyType?: string): string => {
  switch (keyType) {
    case 'google-aq':
      return 'Google AI Studio Auth Key (AQ.)';
    case 'vertex-aq':
      return 'Vertex AI Express Key (AQ.)';
    case 'aistudio-aiza':
      return 'Gemini Developer API Key (AIza)';
    case 'missing':
      return 'ยังไม่พบคีย์ GEMINI_API_KEY';
    default:
      return 'ไม่ทราบรูปแบบคีย์';
  }
};

const MAX_PDF_BYTES = 4.2 * 1024 * 1024;
const IMAGE_COMPRESS_THRESHOLD_BYTES = 1.5 * 1024 * 1024;
const MAX_IMAGE_INPUT_BYTES = 20 * 1024 * 1024;

const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const readFileAsDataUrl = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = ev => resolve(String(ev.target?.result || ''));
    reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์ที่เลือกได้'));
    reader.readAsDataURL(file);
  });

const optimizePoImageDataUrl = (
  dataUrl: string,
  maxDimension = 2200,
  quality = 0.88
): Promise<{ dataUrl: string; mimeType: string; approxBytes: number }> =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
      const targetW = Math.max(1, Math.round(img.width * scale));
      const targetH = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('ไม่สามารถประมวลผลภาพในเบราว์เซอร์ได้'));
        return;
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.drawImage(img, 0, 0, targetW, targetH);
      const outDataUrl = canvas.toDataURL('image/jpeg', quality);
      const base64Part = outDataUrl.split(',')[1] || '';
      const approxBytes = Math.round((base64Part.length * 3) / 4);
      resolve({ dataUrl: outDataUrl, mimeType: 'image/jpeg', approxBytes });
    };
    img.onerror = () => reject(new Error('ไม่สามารถโหลดไฟล์รูปภาพเพื่อปรับขนาดได้'));
    img.src = dataUrl;
  });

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
  const [fileSizeLabel, setFileSizeLabel] = useState<string>('');
  const [wasCompressed, setWasCompressed] = useState<boolean>(false);
  const [isPreparingFile, setIsPreparingFile] = useState<boolean>(false);
  const [fileBase64, setFileBase64] = useState<string>('');
  const [mimeType, setMimeType] = useState<string>('');
  const [rawText, setRawText] = useState<string>('');
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [isCheckingConnection, setIsCheckingConnection] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [errorDiagnostics, setErrorDiagnostics] = useState<OcrDiagnostics | null>(null);
  const [diagnosticResult, setDiagnosticResult] = useState<OcrDiagnosticResult | null>(null);
  const [showTechDetails, setShowTechDetails] = useState<boolean>(false);
  const [ocrModelUsed, setOcrModelUsed] = useState<string>('');
  const [parsedPo, setParsedPo] = useState<ParsedPoOcrResult | null>(null);

  if (!isOpen) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const lowerName = file.name.toLowerCase();
    const isPdf = file.type === 'application/pdf' || lowerName.endsWith('.pdf');
    const isImage = file.type.startsWith('image/') || /\.(png|jpe?g|webp|bmp)$/.test(lowerName);

    if (!isPdf && !isImage) {
      setErrorMsg('รองรับเฉพาะไฟล์รูปภาพ (PNG, JPG, WebP) หรือไฟล์ PDF เท่านั้น');
      return;
    }

    if (isPdf && file.size > MAX_PDF_BYTES) {
      setErrorMsg(
        `ไฟล์ PDF มีขนาด ${formatFileSize(file.size)} เกินขีดจำกัด 4.2 MB ของเซิร์ฟเวอร์ กรุณาย่อขนาด PDF หรือแปลงเป็นภาพแล้วอัปโหลดใหม่`
      );
      return;
    }

    if (isImage && file.size > MAX_IMAGE_INPUT_BYTES) {
      setErrorMsg('ไฟล์ภาพมีขนาดใหญ่เกิน 20 MB กรุณาเลือกไฟล์ขนาดเล็กลง');
      return;
    }

    setIsPreparingFile(true);
    setErrorMsg('');
    setErrorDiagnostics(null);
    setWasCompressed(false);

    try {
      const rawDataUrl = await readFileAsDataUrl(file);
      if (isImage && file.size > IMAGE_COMPRESS_THRESHOLD_BYTES) {
        const optimized = await optimizePoImageDataUrl(rawDataUrl, 2200, 0.88);
        setFileName(file.name);
        setFileSizeLabel(`${formatFileSize(file.size)} -> ${formatFileSize(optimized.approxBytes)}`);
        setWasCompressed(true);
        setMimeType(optimized.mimeType);
        setFileBase64(optimized.dataUrl);
        setFilePreview(optimized.dataUrl);
      } else {
        setFileName(file.name);
        setFileSizeLabel(formatFileSize(file.size));
        setMimeType(isPdf ? 'application/pdf' : file.type || 'image/png');
        setFileBase64(rawDataUrl);
        setFilePreview(isImage ? rawDataUrl : null);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'ไม่สามารถเตรียมไฟล์ใบ PO ได้ กรุณาลองเลือกไฟล์ใหม่');
    } finally {
      setIsPreparingFile(false);
    }
  };

  const handleVerifyConnection = async () => {
    setIsCheckingConnection(true);
    setDiagnosticResult(null);
    setErrorMsg('');
    setErrorDiagnostics(null);
    setShowTechDetails(false);

    try {
      const res = await fetch('/api/ocr/po?verify=1', {
        method: 'GET',
        cache: 'no-store'
      });
      const rawBody = await res.text();
      let data: OcrDiagnosticResult | null = null;
      try {
        data = rawBody ? (JSON.parse(rawBody) as OcrDiagnosticResult) : null;
      } catch {
        const trimmed = rawBody.trim().toLowerCase();
        setDiagnosticResult({
          ok: false,
          keyConfigured: false,
          keyType: 'missing',
          message:
            trimmed.startsWith('<!doctype') || trimmed.startsWith('<html')
              ? 'ปลายทางตรวจสอบ OCR (/api/ocr/po) ยังไม่พร้อมใช้งานบนเซิร์ฟเวอร์นี้ — กรุณา Deploy โค้ดล่าสุดขึ้น Netlify'
              : `ไม่สามารถอ่านผลตรวจสอบการเชื่อมต่อได้ (HTTP ${res.status})`
        });
        return;
      }

      if (data) {
        setDiagnosticResult(data);
        if (!data.ok && data.diagnostics) {
          setShowTechDetails(true);
        }
      }
    } catch (err: any) {
      setDiagnosticResult({
        ok: false,
        keyConfigured: false,
        message: err?.message || 'ไม่สามารถเชื่อมต่อปลายทางตรวจสอบ OCR ได้'
      });
    } finally {
      setIsCheckingConnection(false);
    }
  };

  const handleRunOcr = async () => {
    if (!fileBase64 && !rawText.trim()) {
      setErrorMsg('กรุณาอัปโหลดรูปภาพ/PDF ใบสั่งซื้อ (PO) หรือวางข้อความจากใบ PO ก่อนกดอ่านข้อมูล');
      setErrorDiagnostics(null);
      return;
    }

    setIsScanning(true);
    setErrorMsg('');
    setErrorDiagnostics(null);
    setDiagnosticResult(null);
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
        setErrorDiagnostics(data?.diagnostics || null);
        if (data?.diagnostics?.reason === 'API_KEY_SERVICE_BLOCKED') {
          setShowTechDetails(true);
        }
        return;
      }

      setOcrModelUsed(data?.meta?.model || '');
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
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={isCheckingConnection || isScanning}
              onClick={handleVerifyConnection}
              className="px-3 py-1.5 rounded-xl bg-[#FAF8F3] hover:bg-[#F0ECE0] border border-[#E6E2D6] text-[#263E1A] font-medium flex items-center gap-1.5 transition-colors disabled:opacity-60"
            >
              {isCheckingConnection ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#5A8F3E]" />
              ) : (
                <ShieldCheck className="w-3.5 h-3.5 text-[#5A8F3E]" />
              )}
              <span>{isCheckingConnection ? 'กำลังตรวจสอบ...' : 'ตรวจสอบการเชื่อมต่อ OCR'}</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-[#8B5E34] hover:text-[#23311D] hover:bg-[#F7F5EF]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {diagnosticResult && (
          <div
            className={`p-3 rounded-xl border space-y-2 ${
              diagnosticResult.ok
                ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]'
                : 'bg-[#FEF2F2] border-[#FECACA] text-[#DC2626]'
            }`}
          >
            <div className="flex items-start gap-2">
              {diagnosticResult.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#16A34A]" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <div className="flex-1 space-y-1">
                <p className="font-medium leading-relaxed">{diagnosticResult.message}</p>
                {diagnosticResult.ok && (
                  <p className="text-[11px] opacity-90">
                    ประเภทคีย์: {formatKeyTypeLabel(diagnosticResult.keyType)} • Endpoint: {diagnosticResult.endpoint} • โมเดล: {diagnosticResult.model}
                  </p>
                )}
              </div>
            </div>

            {!diagnosticResult.ok && diagnosticResult.diagnostics && (
              <div className="pl-6">
                <button
                  type="button"
                  onClick={() => setShowTechDetails(prev => !prev)}
                  className="text-[11px] font-semibold underline flex items-center gap-1"
                >
                  {showTechDetails ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  <span>{showTechDetails ? 'ซ่อนรายละเอียดทางเทคนิค' : 'ดูรายละเอียดทางเทคนิค'}</span>
                </button>
                {showTechDetails && (
                  <div className="mt-2 p-2.5 rounded-lg bg-white/80 border border-[#FECACA] text-[11px] text-[#7F1D1D] space-y-1 font-mono break-words">
                    <div>Key Type: {formatKeyTypeLabel(diagnosticResult.diagnostics.keyType)}</div>
                    {diagnosticResult.diagnostics.endpoint && (
                      <div>Endpoint: {diagnosticResult.diagnostics.endpoint}</div>
                    )}
                    {diagnosticResult.diagnostics.attemptedModels &&
                      diagnosticResult.diagnostics.attemptedModels.length > 0 && (
                        <div>Models: {diagnosticResult.diagnostics.attemptedModels.join(' -> ')}</div>
                      )}
                    <div>
                      Status: HTTP {diagnosticResult.diagnostics.httpStatus || '-'}
                      {diagnosticResult.diagnostics.googleStatus ? ` (${diagnosticResult.diagnostics.googleStatus})` : ''}
                      {diagnosticResult.diagnostics.reason ? ` • ${diagnosticResult.diagnostics.reason}` : ''}
                    </div>
                    {diagnosticResult.diagnostics.service && (
                      <div>Service: {diagnosticResult.diagnostics.service}</div>
                    )}
                    {diagnosticResult.diagnostics.rawMessage && (
                      <div>Detail: {diagnosticResult.diagnostics.rawMessage}</div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {errorMsg && (
          <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] rounded-xl space-y-2">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="leading-relaxed">{errorMsg}</span>
            </div>
            {errorDiagnostics && (
              <div className="pl-6">
                <button
                  type="button"
                  onClick={() => setShowTechDetails(prev => !prev)}
                  className="text-[11px] font-semibold underline flex items-center gap-1"
                >
                  {showTechDetails ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  <span>{showTechDetails ? 'ซ่อนรายละเอียดทางเทคนิค' : 'ดูรายละเอียดทางเทคนิค (Endpoint / โมเดล / รหัสจาก Google)'}</span>
                </button>
                {showTechDetails && (
                  <div className="mt-2 p-2.5 rounded-lg bg-white/80 border border-[#FECACA] text-[11px] text-[#7F1D1D] space-y-1 font-mono break-words">
                    <div>Key Type: {formatKeyTypeLabel(errorDiagnostics.keyType)}</div>
                    {errorDiagnostics.endpoint && <div>Endpoint: {errorDiagnostics.endpoint}</div>}
                    {errorDiagnostics.attemptedModels && errorDiagnostics.attemptedModels.length > 0 && (
                      <div>Models: {errorDiagnostics.attemptedModels.join(' -> ')}</div>
                    )}
                    <div>
                      Status: HTTP {errorDiagnostics.httpStatus || '-'}
                      {errorDiagnostics.googleStatus ? ` (${errorDiagnostics.googleStatus})` : ''}
                      {errorDiagnostics.reason ? ` • ${errorDiagnostics.reason}` : ''}
                    </div>
                    {errorDiagnostics.service && <div>Service: {errorDiagnostics.service}</div>}
                    {errorDiagnostics.rawMessage && <div>Detail: {errorDiagnostics.rawMessage}</div>}
                  </div>
                )}
              </div>
            )}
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
                {isPreparingFile
                  ? 'กำลังเตรียมไฟล์และปรับความคมชัด...'
                  : 'รองรับเอกสารสั่งซื้อภาษาไทยและภาษาอังกฤษ (ภาพปรับขนาดอัตโนมัติ / PDF สูงสุด 4.2 MB)'}
              </span>
              <input
                type="file"
                accept="image/*,application/pdf"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>

            {fileName && (
              <div className="p-2.5 bg-white rounded-xl border border-[#E6E2D6] flex items-center justify-between gap-2 text-[#263E1A]">
                <div className="flex items-center gap-2 min-w-0">
                  <FileText className="w-4 h-4 text-[#5A8F3E] shrink-0" />
                  <span className="truncate font-medium">{fileName}</span>
                </div>
                {fileSizeLabel && (
                  <span className="text-[11px] font-mono text-[#6B665B] shrink-0">
                    {fileSizeLabel}
                    {wasCompressed ? ' • ปรับขนาดอัตโนมัติ' : ''}
                  </span>
                )}
              </div>
            )}

            {filePreview && (
              <div className="rounded-xl overflow-hidden border border-[#E6E2D6] bg-white max-h-48 flex items-center justify-center">
                <img
                  src={filePreview}
                  alt="ตัวอย่างใบ PO"
                  className="max-h-48 w-auto object-contain"
                />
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
              disabled={isScanning || isPreparingFile}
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
                พบสินค้า {parsedPo.items.length} รายการ{ocrModelUsed ? ` • ${ocrModelUsed}` : ''}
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
