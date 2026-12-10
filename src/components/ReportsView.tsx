import React, { useMemo, useState } from 'react';
import { StockMovement, Product, DocumentInfo } from '../types';
import {
  exportMovementsToExcel,
  exportProductsToExcel,
  exportDocumentsToExcel,
  exportProductSalesToExcel,
  ProductSalesExportRow
} from '../utils/excelExport';
import {
  BarChart3,
  TrendingUp,
  TrendingDown,
  FileSpreadsheet,
  Filter,
  FileText,
  Package,
  Search,
  CheckSquare,
  Square
} from 'lucide-react';

interface ReportsViewProps {
  movements: StockMovement[];
  products: Product[];
  documents: DocumentInfo[];
}

type TimeframeOption = 'week' | 'month' | 'year' | 'all';
type ReportSubTab = 'sales' | 'movements';
type SalesDocSource = 'DELIVERY_NOTE' | 'BILLING_NOTE' | 'RECEIPT';

const SALES_DOC_SOURCES: { id: SalesDocSource; label: string; shortCode: string }[] = [
  { id: 'DELIVERY_NOTE', label: 'ใบส่งของ', shortCode: 'DO' },
  { id: 'BILLING_NOTE', label: 'ใบแจ้งหนี้ / ใบวางบิล', shortCode: 'INV' },
  { id: 'RECEIPT', label: 'ใบเสร็จรับเงิน', shortCode: 'REC' }
];

const normalizeSalesDocType = (type: string): SalesDocSource | null => {
  if (type === 'DELIVERY_NOTE') return 'DELIVERY_NOTE';
  if (type === 'BILLING_NOTE' || type === 'INVOICE') return 'BILLING_NOTE';
  if (type === 'RECEIPT') return 'RECEIPT';
  return null;
};

export const ReportsView: React.FC<ReportsViewProps> = ({
  movements = [],
  products = [],
  documents = []
}) => {
  const [subTab, setSubTab] = useState<ReportSubTab>('sales');
  const [timeframe, setTimeframe] = useState<TimeframeOption>('month');
  const [selectedSources, setSelectedSources] = useState<SalesDocSource[]>([
    'DELIVERY_NOTE',
    'BILLING_NOTE',
    'RECEIPT'
  ]);
  const [salesSearch, setSalesSearch] = useState('');
  const [filterType, setFilterType] = useState<string>('ALL');

  const safeMovements = movements || [];
  const safeDocs = documents || [];
  const safeProducts = products || [];

  const getTimeframeCutoff = (tf: TimeframeOption): number => {
    const d = new Date();
    if (tf === 'week') {
      d.setDate(d.getDate() - 7);
      d.setHours(0, 0, 0, 0);
      return d.getTime();
    }
    if (tf === 'month') {
      d.setDate(d.getDate() - 30);
      d.setHours(0, 0, 0, 0);
      return d.getTime();
    }
    if (tf === 'year') {
      d.setDate(d.getDate() - 365);
      d.setHours(0, 0, 0, 0);
      return d.getTime();
    }
    return 0;
  };

  const cutoffTime = getTimeframeCutoff(timeframe);

  // All valid sales documents in timeframe (only Delivery Note, Invoice/Billing Note, Receipt; exclude Purchase Orders and Cancelled)
  const validSalesDocsInTimeframe = useMemo(() => {
    return safeDocs.filter(d => {
      const normalized = normalizeSalesDocType(d.type);
      if (!normalized) return false;
      if (d.deliveryStatus === 'CANCELLED') return false;
      const t = new Date(d.issuedAt).getTime();
      return t >= cutoffTime;
    });
  }, [safeDocs, cutoffTime]);

  // Filtered by selected document source toggles & search
  const activeSalesDocs = useMemo(() => {
    const term = salesSearch.trim().toLowerCase();
    return validSalesDocsInTimeframe.filter(doc => {
      const normalized = normalizeSalesDocType(doc.type);
      if (!normalized || !selectedSources.includes(normalized)) return false;
      if (!term) return true;
      const matchesDoc =
        doc.documentNo.toLowerCase().includes(term) ||
        doc.customerName.toLowerCase().includes(term);
      const matchesItem = (doc.items || []).some(
        i =>
          i.productName.toLowerCase().includes(term) ||
          i.productCode.toLowerCase().includes(term)
      );
      return matchesDoc || matchesItem;
    });
  }, [validSalesDocsInTimeframe, selectedSources, salesSearch]);

  // Document-type summary stats in timeframe
  const sourceStats = useMemo(() => {
    const stats: Record<SalesDocSource, { docCount: number; itemQty: number; revenue: number }> = {
      DELIVERY_NOTE: { docCount: 0, itemQty: 0, revenue: 0 },
      BILLING_NOTE: { docCount: 0, itemQty: 0, revenue: 0 },
      RECEIPT: { docCount: 0, itemQty: 0, revenue: 0 }
    };
    validSalesDocsInTimeframe.forEach(doc => {
      const normalized = normalizeSalesDocType(doc.type);
      if (!normalized) return;
      stats[normalized].docCount += 1;
      stats[normalized].revenue += doc.totalAmount || 0;
      stats[normalized].itemQty += (doc.items || []).reduce((sum, i) => sum + (i.quantity || 0), 0);
    });
    return stats;
  }, [validSalesDocsInTimeframe]);

  // Aggregate product sales quantities & revenue across selected sales documents
  const productSalesRows = useMemo<ProductSalesExportRow[]>(() => {
    const term = salesSearch.trim().toLowerCase();
    const map = new Map<
      string,
      ProductSalesExportRow & { docIds: Set<string> }
    >();

    activeSalesDocs.forEach(doc => {
      const normalized = normalizeSalesDocType(doc.type);
      if (!normalized) return;

      (doc.items || []).forEach(item => {
        if (
          term &&
          !item.productName.toLowerCase().includes(term) &&
          !item.productCode.toLowerCase().includes(term) &&
          !doc.documentNo.toLowerCase().includes(term) &&
          !doc.customerName.toLowerCase().includes(term)
        ) {
          return;
        }

        const key = item.productCode || item.productName;
        const matchedProd = safeProducts.find(
          p => p.code === item.productCode || p.name === item.productName
        );

        if (!map.has(key)) {
          map.set(key, {
            productCode: item.productCode || '-',
            productName: item.productName,
            category: matchedProd?.category || '-',
            unit: item.unit || matchedProd?.unit || 'หน่วย',
            deliveryNoteQty: 0,
            invoiceQty: 0,
            receiptQty: 0,
            totalQty: 0,
            docCount: 0,
            totalRevenue: 0,
            docIds: new Set<string>()
          });
        }

        const row = map.get(key)!;
        const qty = Number(item.quantity) || 0;
        const amt = Number(item.amount) || qty * (Number(item.unitPrice) || 0);

        if (normalized === 'DELIVERY_NOTE') row.deliveryNoteQty += qty;
        if (normalized === 'BILLING_NOTE') row.invoiceQty += qty;
        if (normalized === 'RECEIPT') row.receiptQty += qty;

        row.totalQty += qty;
        row.totalRevenue += amt;
        row.docIds.add(doc.id);
      });
    });

    return Array.from(map.values())
      .map(({ docIds, ...rest }) => ({
        ...rest,
        docCount: docIds.size
      }))
      .sort((a, b) => b.totalQty - a.totalQty || b.totalRevenue - a.totalRevenue);
  }, [activeSalesDocs, safeProducts, salesSearch]);

  const productTotals = useMemo(() => {
    return productSalesRows.reduce(
      (acc, r) => ({
        deliveryNoteQty: acc.deliveryNoteQty + r.deliveryNoteQty,
        invoiceQty: acc.invoiceQty + r.invoiceQty,
        receiptQty: acc.receiptQty + r.receiptQty,
        totalQty: acc.totalQty + r.totalQty,
        totalRevenue: acc.totalRevenue + r.totalRevenue
      }),
      {
        deliveryNoteQty: 0,
        invoiceQty: 0,
        receiptQty: 0,
        totalQty: 0,
        totalRevenue: 0
      }
    );
  }, [productSalesRows]);

  const totalSalesDocRevenue = useMemo(
    () => activeSalesDocs.reduce((sum, d) => sum + (d.totalAmount || 0), 0),
    [activeSalesDocs]
  );

  // Movements calculations for Stock Movement sub-tab
  const timeframeMovements = safeMovements.filter(m => {
    const t = new Date(m.createdAt).getTime();
    return t >= cutoffTime;
  });

  const totalInQty = timeframeMovements
    .filter(m => m.type === 'IN')
    .reduce((acc, m) => acc + m.quantity, 0);

  const totalOutQty = timeframeMovements
    .filter(m => m.type === 'OUT' || m.type === 'SALE')
    .reduce((acc, m) => acc + m.quantity, 0);

  const filteredMovements = timeframeMovements.filter(m => {
    if (filterType === 'ALL') return true;
    return m.type === filterType;
  });

  const toggleSource = (sourceId: SalesDocSource) => {
    setSelectedSources(prev => {
      if (prev.includes(sourceId)) {
        // Keep at least one selected or allow toggling freely
        return prev.length > 1 ? prev.filter(s => s !== sourceId) : prev;
      }
      return [...prev, sourceId];
    });
  };

  const getTimeframeLabel = () => {
    switch (timeframe) {
      case 'week':
        return '7 วันล่าสุด';
      case 'month':
        return '30 วันล่าสุด';
      case 'year':
        return '365 วันล่าสุด';
      case 'all':
        return 'ทั้งหมด';
    }
  };

  const getDocTypeLabel = (type: string) => {
    const normalized = normalizeSalesDocType(type);
    if (normalized === 'DELIVERY_NOTE') return 'ใบส่งของ (DO)';
    if (normalized === 'BILLING_NOTE') return 'ใบแจ้งหนี้ / ใบวางบิล (INV)';
    if (normalized === 'RECEIPT') return 'ใบเสร็จรับเงิน (REC)';
    return type;
  };

  return (
    <div className="space-y-5">
      {/* Top Sub-tab Switcher & Timeframe + Excel Bar */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-[#E6E2D6] space-y-4">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          {/* Sub-tabs */}
          <div className="flex flex-wrap items-center gap-1.5 bg-[#F7F5EF] p-1 rounded-xl border border-[#E6E2D6]">
            <button
              onClick={() => setSubTab('sales')}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                subTab === 'sales'
                  ? 'bg-[#5A8F3E] text-white'
                  : 'text-[#6B665B] hover:text-[#23311D]'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>รายงานการขายสินค้า (ใบส่งของ · ใบแจ้งหนี้ · ใบเสร็จ)</span>
            </button>
            <button
              onClick={() => setSubTab('movements')}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                subTab === 'movements'
                  ? 'bg-[#5A8F3E] text-white'
                  : 'text-[#6B665B] hover:text-[#23311D]'
              }`}
            >
              <Package className="w-3.5 h-3.5" />
              <span>รายงานเคลื่อนไหวสต็อค ({timeframeMovements.length})</span>
            </button>
          </div>

          {/* Timeframe Selector */}
          <div className="flex flex-wrap items-center gap-1.5 bg-[#F7F5EF] p-1 rounded-xl border border-[#E6E2D6]">
            <button
              onClick={() => setTimeframe('week')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                timeframe === 'week'
                  ? 'bg-[#263E1A] text-white'
                  : 'text-[#6B665B] hover:text-[#23311D]'
              }`}
            >
              7 วัน
            </button>
            <button
              onClick={() => setTimeframe('month')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                timeframe === 'month'
                  ? 'bg-[#263E1A] text-white'
                  : 'text-[#6B665B] hover:text-[#23311D]'
              }`}
            >
              30 วัน
            </button>
            <button
              onClick={() => setTimeframe('year')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                timeframe === 'year'
                  ? 'bg-[#263E1A] text-white'
                  : 'text-[#6B665B] hover:text-[#23311D]'
              }`}
            >
              365 วัน
            </button>
            <button
              onClick={() => setTimeframe('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                timeframe === 'all'
                  ? 'bg-[#263E1A] text-white'
                  : 'text-[#6B665B] hover:text-[#23311D]'
              }`}
            >
              ทั้งหมด
            </button>
          </div>
        </div>

        {/* Document Source Filters & Exports for Sales Report */}
        {subTab === 'sales' ? (
          <div className="pt-3 border-t border-[#E6E2D6] flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-[#8B5E34] mr-1">
                แหล่งข้อมูลเอกสาร:
              </span>
              {SALES_DOC_SOURCES.map(src => {
                const isSelected = selectedSources.includes(src.id);
                const count = sourceStats[src.id].docCount;
                return (
                  <button
                    key={src.id}
                    type="button"
                    onClick={() => toggleSource(src.id)}
                    className={`px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                      isSelected
                        ? 'bg-[#FAF8F3] border-[#5A8F3E] text-[#263E1A]'
                        : 'bg-white border-[#E6E2D6] text-[#6B665B]'
                    }`}
                  >
                    {isSelected ? (
                      <CheckSquare className="w-3.5 h-3.5 text-[#5A8F3E]" />
                    ) : (
                      <Square className="w-3.5 h-3.5 text-[#8B5E34]/60" />
                    )}
                    <span>
                      {src.label} ({src.shortCode})
                    </span>
                    <span className="font-mono text-[11px] text-[#8B5E34] tabular-nums">
                      [{count}]
                    </span>
                  </button>
                );
              })}

              {selectedSources.length < 3 && (
                <button
                  type="button"
                  onClick={() => setSelectedSources(['DELIVERY_NOTE', 'BILLING_NOTE', 'RECEIPT'])}
                  className="px-2.5 py-1.5 text-[11px] font-medium text-[#5A8F3E] hover:underline"
                >
                  เลือกครบทั้ง 3 ประเภท
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:w-56">
                <Search className="w-3.5 h-3.5 text-[#8B5E34] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="ค้นหาสินค้า, ลูกค้า, เลขที่เอกสาร..."
                  value={salesSearch}
                  onChange={e => setSalesSearch(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#F7F5EF] border border-[#E6E2D6] rounded-xl focus:outline-none focus:border-[#5A8F3E]"
                />
              </div>

              <button
                onClick={() => exportProductSalesToExcel(productSalesRows, activeSalesDocs)}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-[#5A8F3E] hover:bg-[#436E2C] text-white rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>ส่งออก Excel รายงานการขายสินค้า</span>
              </button>

              <button
                onClick={() => exportDocumentsToExcel(activeSalesDocs)}
                className="flex items-center gap-1.5 px-3.5 py-2 border border-[#E6E2D6] text-[#23311D] hover:bg-[#F7F5EF] rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-[#8B5E34]" />
                <span>Excel เอกสาร ({activeSalesDocs.length})</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="pt-3 border-t border-[#E6E2D6] flex flex-wrap items-center justify-end gap-2">
            <button
              onClick={() => exportMovementsToExcel(timeframeMovements)}
              className="flex items-center gap-1.5 px-3.5 py-2 border border-[#E6E2D6] text-[#23311D] hover:bg-[#F7F5EF] rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-[#5A8F3E]" />
              <span>Excel เคลื่อนไหวสต็อค ({timeframeMovements.length})</span>
            </button>

            <button
              onClick={() => exportProductsToExcel(safeProducts)}
              className="flex items-center gap-1.5 px-4 py-2 bg-[#5A8F3E] hover:bg-[#436E2C] text-white rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Excel สต็อคคงเหลือ</span>
            </button>
          </div>
        )}
      </div>

      {/* SUB-TAB 1: PRODUCT SALES REPORT */}
      {subTab === 'sales' && (
        <div className="space-y-5">
          {/* 3-Column KPI Summary */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white p-5 rounded-2xl border border-[#E6E2D6] flex items-start justify-between">
              <div>
                <p className="text-xs font-medium text-[#8B5E34]">
                  จำนวนสินค้าที่ขายรวม ({getTimeframeLabel()})
                </p>
                <p className="text-2xl font-bold text-[#5A8F3E] mt-1 font-mono tabular-nums">
                  {productTotals.totalQty.toLocaleString()}{' '}
                  <span className="text-xs font-sans font-normal text-[#6B665B]">หน่วย</span>
                </p>
                <p className="text-[11px] text-[#6B665B] mt-1 font-mono tabular-nums">
                  ส่งของ {productTotals.deliveryNoteQty.toLocaleString()} · แจ้งหนี้{' '}
                  {productTotals.invoiceQty.toLocaleString()} · ใบเสร็จ{' '}
                  {productTotals.receiptQty.toLocaleString()}
                </p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-[#F7F5EF] text-[#5A8F3E] flex items-center justify-center border border-[#E6E2D6]">
                <Package className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-[#E6E2D6] flex items-start justify-between">
              <div>
                <p className="text-xs font-medium text-[#8B5E34]">
                  ยอดขายรวมสุทธิตามเอกสาร ({getTimeframeLabel()})
                </p>
                <p className="text-2xl font-bold text-[#263E1A] mt-1 font-mono tabular-nums">
                  ฿{totalSalesDocRevenue.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </p>
                <p className="text-[11px] text-[#5A8F3E] mt-1 tabular-nums">
                  มูลค่าสินค้าก่อนภาษี ฿{productTotals.totalRevenue.toLocaleString()} · {activeSalesDocs.length} เอกสาร
                </p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-[#F7F5EF] text-[#263E1A] flex items-center justify-center border border-[#E6E2D6]">
                <BarChart3 className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-[#E6E2D6] flex items-start justify-between">
              <div>
                <p className="text-xs font-medium text-[#8B5E34]">
                  จำนวนเอกสารขายแยกตามประเภท
                </p>
                <p className="text-2xl font-bold text-[#8B5E34] mt-1 font-mono tabular-nums">
                  {activeSalesDocs.length}{' '}
                  <span className="text-xs font-sans font-normal text-[#6B665B]">ฉบับ</span>
                </p>
                <p className="text-[11px] text-[#6B665B] mt-1 tabular-nums">
                  ใบส่งของ {sourceStats.DELIVERY_NOTE.docCount} · ใบแจ้งหนี้{' '}
                  {sourceStats.BILLING_NOTE.docCount} · ใบเสร็จ {sourceStats.RECEIPT.docCount}
                </p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-[#F7F5EF] text-[#8B5E34] flex items-center justify-center border border-[#E6E2D6]">
                <FileText className="w-5 h-5" />
              </div>
            </div>
          </div>

          {/* Product Sales Breakdown Table */}
          <div className="bg-white rounded-2xl border border-[#E6E2D6] overflow-hidden">
            <div className="p-5 border-b border-[#E6E2D6] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="font-bold text-[#263E1A] text-sm">
                  ตารางรายงานการขายสินค้ารายตัว (ยึดข้อมูลจากใบส่งของ ใบแจ้งหนี้ และใบเสร็จรับเงิน)
                </h3>
                <p className="text-xs text-[#6B665B] mt-0.5">
                  แสดงจำนวนสินค้าและยอดขายแยกตามแหล่งเอกสาร · ไม่รวมใบสั่งซื้อจาก Supplier (PO) และเอกสารที่ยกเลิก
                </p>
              </div>
              <span className="text-xs font-mono text-[#8B5E34] tabular-nums shrink-0">
                พบ {productSalesRows.length} รายการสินค้า
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead className="bg-[#FAF8F3] border-b border-[#E6E2D6]">
                  <tr className="text-[#8B5E34] font-semibold">
                    <th className="px-4 py-3.5 w-10">#</th>
                    <th className="px-4 py-3.5">สินค้า / รหัส</th>
                    <th className="px-4 py-3.5 text-right">ใบส่งของ (DO)</th>
                    <th className="px-4 py-3.5 text-right">ใบแจ้งหนี้ (INV)</th>
                    <th className="px-4 py-3.5 text-right">ใบเสร็จรับเงิน (REC)</th>
                    <th className="px-4 py-3.5 text-right">รวมจำนวนขาย</th>
                    <th className="px-4 py-3.5 text-center">อ้างอิง (บิล)</th>
                    <th className="px-4 py-3.5 text-right">ยอดขายรวม (บาท)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E2D6]">
                  {productSalesRows.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="text-center py-10 text-[#6B665B]">
                        ยังไม่มีข้อมูลการขายสินค้าจากใบส่งของ ใบแจ้งหนี้ หรือใบเสร็จรับเงินในช่วงเวลานี้
                      </td>
                    </tr>
                  ) : (
                    productSalesRows.map((row, idx) => (
                      <tr key={`${row.productCode}-${idx}`} className="hover:bg-[#FAF8F3] transition-colors">
                        <td className="px-4 py-3 font-mono text-[#8B5E34] tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-[#23311D]">{row.productName}</p>
                          <p className="text-[10px] font-mono text-[#8B5E34] tabular-nums">
                            {row.productCode} · {row.category} · หน่วย: {row.unit}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-[#23311D]">
                          {row.deliveryNoteQty > 0 ? row.deliveryNoteQty.toLocaleString() : '-'}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-[#23311D]">
                          {row.invoiceQty > 0 ? row.invoiceQty.toLocaleString() : '-'}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-[#23311D]">
                          {row.receiptQty > 0 ? row.receiptQty.toLocaleString() : '-'}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-[#5A8F3E] tabular-nums whitespace-nowrap">
                          {row.totalQty.toLocaleString()} {row.unit}
                        </td>
                        <td className="px-4 py-3 text-center font-mono text-[#6B665B] tabular-nums">
                          {row.docCount}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-[#263E1A] tabular-nums whitespace-nowrap">
                          ฿{row.totalRevenue.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                {productSalesRows.length > 0 && (
                  <tfoot className="bg-[#FAF8F3] border-t-2 border-[#E6E2D6] font-bold text-[#263E1A]">
                    <tr>
                      <td colSpan={2} className="px-4 py-3">
                        รวมทั้งหมด ({productSalesRows.length} รายการ)
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {productTotals.deliveryNoteQty.toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {productTotals.invoiceQty.toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {productTotals.receiptQty.toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-[#5A8F3E] tabular-nums">
                        {productTotals.totalQty.toLocaleString()} หน่วย
                      </td>
                      <td className="px-4 py-3 text-center font-mono tabular-nums">
                        {activeSalesDocs.length}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-[#263E1A] tabular-nums">
                        ฿{productTotals.totalRevenue.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>

          {/* Top 5 Products Chart */}
          <div className="bg-white p-6 rounded-2xl border border-[#E6E2D6] space-y-4">
            <div className="flex items-center justify-between border-b border-[#E6E2D6] pb-3">
              <h3 className="font-bold text-[#263E1A] text-sm">
                อันดับสินค้าที่มียอดขายสูงสุด ({getTimeframeLabel()})
              </h3>
              <span className="text-xs text-[#8B5E34] font-mono tabular-nums">
                อ้างอิง {activeSalesDocs.length} เอกสาร
              </span>
            </div>

            {productSalesRows.length === 0 ? (
              <p className="text-xs text-[#6B665B] text-center py-6">
                ไม่มีข้อมูลสินค้าที่ขายในช่วงเวลานี้
              </p>
            ) : (
              <div className="space-y-3">
                {productSalesRows.slice(0, 5).map((item, idx) => {
                  const maxQty = productSalesRows[0].totalQty || 1;
                  const pct = Math.round((item.totalQty / maxQty) * 100);
                  return (
                    <div key={`${item.productCode}-top-${idx}`} className="space-y-1.5 text-xs">
                      <div className="flex justify-between font-medium text-[#23311D]">
                        <span>
                          0{idx + 1}. {item.productName}
                        </span>
                        <span className="font-mono font-semibold text-[#5A8F3E] tabular-nums">
                          {item.totalQty.toLocaleString()} {item.unit} · ฿
                          {item.totalRevenue.toLocaleString()}
                        </span>
                      </div>
                      <div className="w-full h-2 bg-[#F7F5EF] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#5A8F3E] rounded-full"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Source Documents Audit List */}
          <div className="bg-white rounded-2xl border border-[#E6E2D6] overflow-hidden">
            <div className="p-5 border-b border-[#E6E2D6] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="font-bold text-[#263E1A] text-sm">
                  รายละเอียดเอกสารการค้าที่นำมาคำนวณยอดขาย
                </h3>
                <p className="text-xs text-[#6B665B] mt-0.5">
                  ตรวจสอบรายการสินค้าและจำนวนในแต่ละใบส่งของ ใบแจ้งหนี้ และใบเสร็จรับเงิน
                </p>
              </div>
              <span className="text-xs font-mono text-[#8B5E34] tabular-nums">
                {activeSalesDocs.length} ฉบับ
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead className="bg-[#FAF8F3] border-b border-[#E6E2D6]">
                  <tr className="text-[#8B5E34] font-semibold">
                    <th className="px-4 py-3">เลขที่เอกสาร</th>
                    <th className="px-4 py-3">ประเภทเอกสาร</th>
                    <th className="px-4 py-3">วันที่ออก</th>
                    <th className="px-4 py-3">ลูกค้า / ผู้รับสินค้า</th>
                    <th className="px-4 py-3">รายการสินค้าและจำนวน</th>
                    <th className="px-4 py-3 text-right">จำนวนรวม</th>
                    <th className="px-4 py-3 text-right">ยอดสุทธิ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E2D6]">
                  {activeSalesDocs.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center py-8 text-[#6B665B]">
                        ไม่พบเอกสารใบส่งของ ใบแจ้งหนี้ หรือใบเสร็จรับเงินในช่วงเวลาที่เลือก
                      </td>
                    </tr>
                  ) : (
                    activeSalesDocs.map(doc => {
                      const docQty = (doc.items || []).reduce((acc, i) => acc + (i.quantity || 0), 0);
                      return (
                        <tr key={doc.id} className="hover:bg-[#FAF8F3] transition-colors">
                          <td className="px-4 py-3 font-mono font-semibold text-[#263E1A] tabular-nums whitespace-nowrap">
                            {doc.documentNo}
                          </td>
                          <td className="px-4 py-3 font-medium text-[#8B5E34] whitespace-nowrap">
                            {getDocTypeLabel(doc.type)}
                          </td>
                          <td className="px-4 py-3 font-mono text-[#6B665B] tabular-nums whitespace-nowrap">
                            {new Date(doc.issuedAt).toLocaleDateString('th-TH')}
                          </td>
                          <td className="px-4 py-3 text-[#23311D] font-medium">
                            {doc.customerName}
                          </td>
                          <td className="px-4 py-3 text-[#6B665B]">
                            {(doc.items || [])
                              .map(i => `${i.productName} (${i.quantity} ${i.unit})`)
                              .join(', ')}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-semibold text-[#5A8F3E] tabular-nums whitespace-nowrap">
                            {docQty.toLocaleString()}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-bold text-[#263E1A] tabular-nums whitespace-nowrap">
                            ฿{doc.totalAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: STOCK MOVEMENT AUDIT */}
      {subTab === 'movements' && (
        <div className="space-y-5">
          {/* 3-Column KPI Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white p-5 rounded-2xl border border-[#E6E2D6] flex items-start justify-between">
              <div>
                <p className="text-xs font-medium text-[#8B5E34]">
                  รับผักสดเข้าคลัง ({getTimeframeLabel()})
                </p>
                <p className="text-2xl font-bold text-[#5A8F3E] mt-1 font-mono tabular-nums">
                  +{totalInQty.toLocaleString()}{' '}
                  <span className="text-xs font-sans font-normal text-[#6B665B]">หน่วย</span>
                </p>
                <p className="text-xs text-[#6B665B] mt-1 tabular-nums">
                  จากรายการรับเข้า {timeframeMovements.filter(m => m.type === 'IN').length} รอบ
                </p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-[#F7F5EF] text-[#5A8F3E] flex items-center justify-center border border-[#E6E2D6]">
                <TrendingUp className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-[#E6E2D6] flex items-start justify-between">
              <div>
                <p className="text-xs font-medium text-[#8B5E34]">
                  ตัดสต็อคจำหน่าย / เบิกออก ({getTimeframeLabel()})
                </p>
                <p className="text-2xl font-bold text-[#8B5E34] mt-1 font-mono tabular-nums">
                  -{totalOutQty.toLocaleString()}{' '}
                  <span className="text-xs font-sans font-normal text-[#6B665B]">หน่วย</span>
                </p>
                <p className="text-xs text-[#6B665B] mt-1">
                  รวมการตัดสต็อคจากใบส่งของและใบเสร็จรับเงิน
                </p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-[#F7F5EF] text-[#8B5E34] flex items-center justify-center border border-[#E6E2D6]">
                <TrendingDown className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-[#E6E2D6] flex items-start justify-between">
              <div>
                <p className="text-xs font-medium text-[#8B5E34]">
                  รายการเคลื่อนไหวทั้งหมด ({getTimeframeLabel()})
                </p>
                <p className="text-2xl font-bold text-[#263E1A] mt-1 font-mono tabular-nums">
                  {timeframeMovements.length.toLocaleString()}
                </p>
                <p className="text-xs text-[#5A8F3E] mt-1 tabular-nums">
                  สินค้าคงคลังปัจจุบัน {safeProducts.length} รายการ
                </p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-[#F7F5EF] text-[#263E1A] flex items-center justify-center border border-[#E6E2D6]">
                <BarChart3 className="w-5 h-5" />
              </div>
            </div>
          </div>

          {/* Stock Movement Audit Table */}
          <div className="bg-white rounded-2xl border border-[#E6E2D6] overflow-hidden">
            <div className="p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-[#E6E2D6]">
              <div>
                <h3 className="font-bold text-[#263E1A] text-sm">ตารางประวัติการเคลื่อนไหวสต็อค</h3>
                <p className="text-xs text-[#6B665B] mt-0.5">
                  ช่วงเวลา: {getTimeframeLabel()}
                </p>
              </div>

              <div className="flex items-center gap-2 text-xs">
                <Filter className="w-3.5 h-3.5 text-[#8B5E34]" />
                <select
                  value={filterType}
                  onChange={e => setFilterType(e.target.value)}
                  className="px-3 py-1.5 bg-[#F7F5EF] border border-[#E6E2D6] rounded-xl font-medium text-[#23311D] focus:outline-none focus:border-[#5A8F3E]"
                >
                  <option value="ALL">ทุกประเภท</option>
                  <option value="IN">รับเข้า (+)</option>
                  <option value="OUT">เบิกออก (-)</option>
                  <option value="SALE">ขาย / ใบเสร็จ (-)</option>
                  <option value="ADJUST">ปรับยอดสุทธิ</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead className="bg-[#FAF8F3] border-b border-[#E6E2D6]">
                  <tr className="text-[#8B5E34] font-semibold">
                    <th className="px-5 py-3.5">วันและเวลา</th>
                    <th className="px-5 py-3.5">รายการสินค้า</th>
                    <th className="px-5 py-3.5">ประเภท</th>
                    <th className="px-5 py-3.5 text-right">จำนวน</th>
                    <th className="px-5 py-3.5 text-right">คงเหลือหลังรายการ</th>
                    <th className="px-5 py-3.5">อ้างอิง</th>
                    <th className="px-5 py-3.5">ผู้บันทึก</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E2D6]">
                  {filteredMovements.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center py-10 text-[#6B665B]">
                        ไม่พบประวัติการเคลื่อนไหวสินค้าในช่วงเวลานี้
                      </td>
                    </tr>
                  ) : (
                    filteredMovements.map(m => (
                      <tr key={m.id} className="hover:bg-[#FAF8F3] transition-colors">
                        <td className="px-5 py-3.5 font-mono text-[#6B665B] tabular-nums whitespace-nowrap">
                          {new Date(m.createdAt).toLocaleString('th-TH')}
                        </td>
                        <td className="px-5 py-3.5">
                          <span className="font-semibold text-[#23311D]">{m.productName}</span>
                          <span className="block font-mono text-[10px] text-[#8B5E34] tabular-nums">
                            {m.productCode}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <span
                            className={`font-medium ${
                              m.type === 'IN' ? 'text-[#5A8F3E]' : 'text-[#8B5E34]'
                            }`}
                          >
                            {m.type === 'IN'
                              ? 'รับเข้าคลัง (+)'
                              : m.type === 'SALE'
                              ? 'จำหน่าย (-)'
                              : 'เบิกออก (-)'}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-right font-mono font-bold tabular-nums whitespace-nowrap">
                          <span className={m.type === 'IN' ? 'text-[#5A8F3E]' : 'text-[#8B5E34]'}>
                            {m.type === 'IN' ? '+' : '-'}{m.quantity}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-right font-mono font-semibold text-[#263E1A] tabular-nums whitespace-nowrap">
                          {m.balanceAfter}
                        </td>
                        <td className="px-5 py-3.5 font-mono text-[#6B665B] whitespace-nowrap">
                          {m.refDocumentNo || '-'}
                        </td>
                        <td className="px-5 py-3.5 text-[#6B665B] whitespace-nowrap">{m.createdBy}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
