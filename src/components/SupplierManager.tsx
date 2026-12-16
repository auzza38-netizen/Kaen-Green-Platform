import React, { useState } from 'react';
import { Supplier, DocumentInfo, ShippingMethod, normalizeShippingMethod, formatShippingMethod } from '../types';
import { DocumentTemplate } from './DocumentTemplate';
import { exportDocumentToPdf, exportDocumentToPng } from '../utils/documentExport';
import {
  Factory,
  Plus,
  Search,
  Edit2,
  Trash2,
  User,
  Phone,
  Mail,
  MapPin,
  FileText,
  X,
  Truck,
  FilePlus2,
  Eye,
  ExternalLink,
  Printer,
  ArrowLeft,
  Receipt,
  Image as ImageIcon,
  FileDown,
  Loader2
} from 'lucide-react';

interface SupplierManagerProps {
  suppliers: Supplier[];
  documents?: DocumentInfo[];
  onAddSupplier: (supplier: Omit<Supplier, 'id' | 'createdAt'>) => Supplier | void;
  onUpdateSupplier: (id: string, supplier: Partial<Supplier>) => void;
  onDeleteSupplier: (id: string) => void;
  onIssueDocumentForSupplier?: (
    supplier: Supplier,
    docType: 'QUOTATION' | 'DELIVERY_NOTE' | 'BILLING_NOTE' | 'RECEIPT' | 'PURCHASE_ORDER'
  ) => void;
  onOpenDocumentsTabForSupplier?: (supplier: Supplier) => void;
}

export const SupplierManager: React.FC<SupplierManagerProps> = ({
  suppliers = [],
  documents = [],
  onAddSupplier,
  onUpdateSupplier,
  onDeleteSupplier,
  onIssueDocumentForSupplier,
  onOpenDocumentsTabForSupplier
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'FARM_GAP' | 'ORGANIC_GROUP' | 'LOGISTICS' | 'WHOLESALE'>('ALL');
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);

  const [historySupplier, setHistorySupplier] = useState<Supplier | null>(null);
  const [previewDoc, setPreviewDoc] = useState<DocumentInfo | null>(null);
  const [exportingFormat, setExportingFormat] = useState<'png' | 'pdf' | null>(null);
  const [issueDocChoiceSupplier, setIssueDocChoiceSupplier] = useState<Supplier | null>(null);

  const handleExportPreview = async (doc: DocumentInfo, format: 'png' | 'pdf') => {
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

  const [formData, setFormData] = useState<{
    name: string;
    contactName: string;
    supplierType: 'FARM_GAP' | 'ORGANIC_GROUP' | 'LOGISTICS' | 'WHOLESALE';
    defaultShippingMethod: ShippingMethod;
    taxId: string;
    phone: string;
    email: string;
    shippingAddress: string;
    notes: string;
  }>({
    name: '',
    contactName: '',
    supplierType: 'FARM_GAP',
    defaultShippingMethod: 'แก่นกรีนส่งเอง',
    taxId: '',
    phone: '',
    email: '',
    shippingAddress: '',
    notes: ''
  });

  const safeSuppliers = suppliers || [];
  const safeDocuments = documents || [];

  const getSupplierDocuments = (supplier: Supplier): DocumentInfo[] => {
    return safeDocuments.filter(
      doc =>
        doc.supplierId === supplier.id ||
        (doc.partyType === 'SUPPLIER' &&
          doc.customerName.trim().toLowerCase() === supplier.name.trim().toLowerCase())
    );
  };

  const filteredSuppliers = safeSuppliers.filter(s => {
    const term = searchTerm.toLowerCase();
    const matchesSearch =
      s.name.toLowerCase().includes(term) ||
      (s.contactName && s.contactName.toLowerCase().includes(term)) ||
      (s.phone && s.phone.includes(term)) ||
      (s.taxId && s.taxId.includes(term)) ||
      (s.shippingAddress && s.shippingAddress.toLowerCase().includes(term));

    const matchesType = typeFilter === 'ALL' || (s.supplierType || 'FARM_GAP') === typeFilter;
    return matchesSearch && matchesType;
  });

  const totalLinkedDocs = safeDocuments.filter(doc =>
    safeSuppliers.some(
      s =>
        doc.supplierId === s.id ||
        (doc.partyType === 'SUPPLIER' &&
          doc.customerName.trim().toLowerCase() === s.name.trim().toLowerCase())
    )
  );
  const totalSupplierAmount = totalLinkedDocs.reduce((sum, d) => sum + d.totalAmount, 0);

  const handleOpenAdd = () => {
    setEditingSupplier(null);
    setFormData({
      name: '',
      contactName: '',
      supplierType: 'FARM_GAP',
      defaultShippingMethod: 'แก่นกรีนส่งเอง',
      taxId: '',
      phone: '',
      email: '',
      shippingAddress: '',
      notes: ''
    });
    setShowAddModal(true);
  };

  const handleOpenEdit = (supplier: Supplier) => {
    setEditingSupplier(supplier);
    setFormData({
      name: supplier.name || '',
      contactName: supplier.contactName || '',
      supplierType: supplier.supplierType || 'FARM_GAP',
      defaultShippingMethod: normalizeShippingMethod(supplier.defaultShippingMethod),
      taxId: supplier.taxId || '',
      phone: supplier.phone || '',
      email: supplier.email || '',
      shippingAddress: supplier.shippingAddress || '',
      notes: supplier.notes || ''
    });
    setShowAddModal(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.shippingAddress.trim()) return;

    if (editingSupplier) {
      onUpdateSupplier(editingSupplier.id, formData);
    } else {
      onAddSupplier(formData);
    }
    setShowAddModal(false);
  };

  const getSupplierTypeLabel = (type?: Supplier['supplierType']) => {
    switch (type) {
      case 'ORGANIC_GROUP':
        return 'เครือข่ายเกษตรอินทรีย์ (Organic)';
      case 'LOGISTICS':
        return 'ผู้ให้บริการขนส่ง (Cold Chain)';
      case 'WHOLESALE':
        return 'คู่ค้าวัตถุดิบ / บรรจุภัณฑ์';
      default:
        return 'กลุ่มเกษตรกรมาตรฐาน GAP';
    }
  };

  const getDocTypeLabel = (type: DocumentInfo['type']) => {
    switch (type) {
      case 'QUOTATION':
        return 'ใบเสนอราคา';
      case 'DELIVERY_NOTE':
        return 'ใบส่งของ';
      case 'BILLING_NOTE':
        return 'ใบแจ้งหนี้ / ใบวางบิล';
      case 'PURCHASE_ORDER':
        return 'ใบสั่งซื้อ/รับสินค้า';
      case 'RECEIPT':
        return 'ใบเสร็จรับเงิน';
    }
  };

  return (
    <div className="space-y-5">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-[#E6E2D6] flex items-center justify-between">
          <div>
            <p className="text-xs text-[#8B5E34] font-medium">ผู้จัดส่งสินค้า (Supplier) ในระบบ</p>
            <p className="text-2xl font-bold text-[#263E1A] font-mono tabular-nums mt-1">
              {safeSuppliers.length} <span className="text-xs font-sans font-normal text-[#6B665B]">ราย</span>
            </p>
            <p className="text-[11px] text-[#6B665B] mt-1">พร้อมที่อยู่จัดส่งและออกเอกสารได้ทันที</p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-[#F7F5EF] border border-[#E6E2D6] flex items-center justify-center text-[#5A8F3E]">
            <Factory className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-[#E6E2D6] flex items-center justify-between">
          <div>
            <p className="text-xs text-[#8B5E34] font-medium">เอกสารการค้าฝั่ง Supplier</p>
            <p className="text-2xl font-bold text-[#5A8F3E] font-mono tabular-nums mt-1">
              {totalLinkedDocs.length} <span className="text-xs font-sans font-normal text-[#6B665B]">ฉบับ</span>
            </p>
            <p className="text-[11px] text-[#6B665B] mt-1">ใบสั่งซื้อ/รับสินค้า · ใบส่งของ · ใบวางบิล</p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-[#F7F5EF] border border-[#E6E2D6] flex items-center justify-center text-[#5A8F3E]">
            <FileText className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-[#E6E2D6] flex items-center justify-between">
          <div>
            <p className="text-xs text-[#8B5E34] font-medium">มูลค่าเอกสารผู้จัดส่งรวม</p>
            <p className="text-2xl font-bold text-[#263E1A] font-mono tabular-nums mt-1">
              ฿{totalSupplierAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </p>
            <p className="text-[11px] text-[#6B665B] mt-1">คำนวณจากเอกสารทั้งหมดที่เชื่อมโยง Supplier</p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-[#F7F5EF] border border-[#E6E2D6] flex items-center justify-center text-[#8B5E34]">
            <Receipt className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Search, Filter & Action Toolbar */}
      <div className="bg-white p-5 rounded-2xl border border-[#E6E2D6] space-y-4">
        <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
          <div className="relative w-full sm:w-96">
            <Search className="w-4 h-4 text-[#8B5E34] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="ค้นหาชื่อผู้จัดส่งสินค้า (Supplier), ผู้ติดต่อ, ที่อยู่จัดส่ง, เบอร์โทร..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-[#F7F5EF] border border-[#E6E2D6] rounded-xl text-xs focus:outline-none focus:border-[#5A8F3E] text-[#23311D]"
            />
          </div>

          <button
            onClick={handleOpenAdd}
            className="w-full sm:w-auto px-4 py-2.5 bg-[#5A8F3E] hover:bg-[#436E2C] text-white font-semibold rounded-xl text-xs transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>เพิ่มผู้จัดส่งสินค้า (Supplier)</span>
          </button>
        </div>

        {/* Supplier Type Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs border-t border-[#E6E2D6] pt-3.5">
          <button
            onClick={() => setTypeFilter('ALL')}
            className={`px-3.5 py-1.5 rounded-lg font-medium whitespace-nowrap shrink-0 transition-colors ${
              typeFilter === 'ALL'
                ? 'bg-[#5A8F3E] text-white'
                : 'bg-[#F7F5EF] text-[#6B665B] hover:text-[#23311D]'
            }`}
          >
            ทั้งหมด ({safeSuppliers.length})
          </button>
          <button
            onClick={() => setTypeFilter('FARM_GAP')}
            className={`px-3.5 py-1.5 rounded-lg font-medium whitespace-nowrap shrink-0 transition-colors ${
              typeFilter === 'FARM_GAP'
                ? 'bg-[#5A8F3E] text-white'
                : 'bg-[#F7F5EF] text-[#6B665B] hover:text-[#23311D]'
            }`}
          >
            กลุ่มเกษตรกร GAP
          </button>
          <button
            onClick={() => setTypeFilter('ORGANIC_GROUP')}
            className={`px-3.5 py-1.5 rounded-lg font-medium whitespace-nowrap shrink-0 transition-colors ${
              typeFilter === 'ORGANIC_GROUP'
                ? 'bg-[#5A8F3E] text-white'
                : 'bg-[#F7F5EF] text-[#6B665B] hover:text-[#23311D]'
            }`}
          >
            เครือข่าย Organic
          </button>
          <button
            onClick={() => setTypeFilter('LOGISTICS')}
            className={`px-3.5 py-1.5 rounded-lg font-medium whitespace-nowrap shrink-0 transition-colors ${
              typeFilter === 'LOGISTICS'
                ? 'bg-[#5A8F3E] text-white'
                : 'bg-[#F7F5EF] text-[#6B665B] hover:text-[#23311D]'
            }`}
          >
            ขนส่ง Cold Chain
          </button>
          <button
            onClick={() => setTypeFilter('WHOLESALE')}
            className={`px-3.5 py-1.5 rounded-lg font-medium whitespace-nowrap shrink-0 transition-colors ${
              typeFilter === 'WHOLESALE'
                ? 'bg-[#5A8F3E] text-white'
                : 'bg-[#F7F5EF] text-[#6B665B] hover:text-[#23311D]'
            }`}
          >
            คู่ค้าวัตถุดิบ / บรรจุภัณฑ์
          </button>
        </div>
      </div>

      {/* Supplier Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filteredSuppliers.length === 0 ? (
          <div className="col-span-full py-12 text-center bg-white rounded-2xl border border-[#E6E2D6] p-6 text-[#8B5E34]">
            <Factory className="w-10 h-10 mx-auto mb-2 text-[#8B5E34]/50" />
            <p className="text-sm font-semibold text-[#263E1A]">ไม่พบข้อมูลผู้จัดส่งสินค้า (Supplier)</p>
            <p className="text-xs mt-1 text-[#6B665B]">กดปุ่มเพิ่มผู้จัดส่งสินค้าเพื่อบันทึกที่อยู่จัดส่งและออกเอกสารการค้าได้ทันที</p>
          </div>
        ) : (
          filteredSuppliers.map(s => {
            const supplierDocs = getSupplierDocuments(s);
            const supplierTotal = supplierDocs.reduce((sum, d) => sum + d.totalAmount, 0);

            return (
              <div
                key={s.id}
                className="bg-white rounded-2xl border border-[#E6E2D6] p-5 hover:border-[#5A8F3E] transition-colors flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  {/* Top Header */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <span className="inline-block text-[10px] font-semibold text-[#8B5E34] bg-[#F7F5EF] border border-[#E6E2D6] px-2 py-0.5 rounded-md">
                        {getSupplierTypeLabel(s.supplierType)}
                      </span>
                      <h3 className="font-bold text-base text-[#263E1A] leading-snug">{s.name}</h3>
                      {s.taxId && (
                        <p className="text-xs text-[#8B5E34] font-mono tabular-nums">
                          เลขผู้เสียภาษี: {s.taxId}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => handleOpenEdit(s)}
                        className="p-1.5 text-[#6B665B] hover:text-[#263E1A] hover:bg-[#F7F5EF] rounded-lg transition-colors"
                        title="แก้ไขข้อมูลผู้จัดส่งสินค้า"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => onDeleteSupplier(s.id)}
                        className="p-1.5 text-[#6B665B] hover:text-[#DC2626] hover:bg-[#F7F5EF] rounded-lg transition-colors"
                        title="ลบข้อมูล"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Contact & Shipping Method Box */}
                  <div className="bg-[#F7F5EF] p-3 rounded-xl text-xs text-[#23311D] border border-[#E6E2D6] space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <User className="w-4 h-4 text-[#5A8F3E] shrink-0" />
                        <div className="truncate">
                          <span className="text-[10px] text-[#8B5E34] block">ผู้ติดต่อ / ผู้จัดส่ง</span>
                          <span className="font-semibold text-[#263E1A] truncate block">
                            {s.contactName || s.name}
                          </span>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="text-[10px] text-[#8B5E34] block">การขนส่ง</span>
                        <span className="font-medium text-[#5A8F3E] flex items-center gap-1 justify-end">
                          <Truck className="w-3 h-3" />
                          <span>{formatShippingMethod(s.defaultShippingMethod)}</span>
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Shipping Address & Contact */}
                  <div className="space-y-1.5 text-xs text-[#6B665B] pt-0.5">
                    {s.shippingAddress && (
                      <div className="bg-[#FAF8F3] p-2.5 rounded-xl border border-[#E6E2D6] flex items-start gap-2">
                        <MapPin className="w-3.5 h-3.5 text-[#5A8F3E] shrink-0 mt-0.5" />
                        <div>
                          <span className="text-[10px] font-semibold text-[#8B5E34] block">ที่อยู่จัดส่งสินค้า</span>
                          <span className="text-[#23311D] leading-relaxed">{s.shippingAddress}</span>
                        </div>
                      </div>
                    )}
                    {s.phone && (
                      <p className="flex items-center gap-2 font-mono tabular-nums text-[#23311D]">
                        <Phone className="w-3.5 h-3.5 text-[#5A8F3E] shrink-0" />
                        <span>{s.phone}</span>
                      </p>
                    )}
                    {s.email && (
                      <p className="flex items-center gap-2 font-mono truncate">
                        <Mail className="w-3.5 h-3.5 text-[#8B5E34] shrink-0" />
                        <span className="truncate">{s.email}</span>
                      </p>
                    )}
                    {s.notes && (
                      <p className="flex items-start gap-2 text-[11px] text-[#8B5E34] pt-2 border-t border-[#E6E2D6]">
                        <FileText className="w-3.5 h-3.5 text-[#5A8F3E] shrink-0 mt-0.5" />
                        <span>{s.notes}</span>
                      </p>
                    )}
                  </div>
                </div>

                {/* Linked Commercial Documents & Instant Issue Buttons */}
                <div className="pt-3 border-t border-[#E6E2D6] space-y-3">
                  <div className="bg-[#FAF8F3] rounded-xl p-3 border border-[#E6E2D6] space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#263E1A] flex items-center gap-1.5">
                        <FileText className="w-3.5 h-3.5 text-[#5A8F3E]" />
                        <span>เอกสารการค้า ({supplierDocs.length} ฉบับ)</span>
                      </span>
                      <span className="font-mono font-bold text-[#5A8F3E] tabular-nums">
                        ฿{supplierTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </span>
                    </div>

                    {supplierDocs.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {supplierDocs.slice(0, 3).map(doc => (
                          <button
                            key={doc.id}
                            onClick={() => setPreviewDoc(doc)}
                            className="px-2 py-1 bg-white hover:bg-[#EFECE2] text-[#263E1A] border border-[#E6E2D6] rounded-lg text-[10px] font-mono font-medium flex items-center gap-1 transition-colors"
                            title={`คลิกเพื่อเปิดดู ${getDocTypeLabel(doc.type)} ${doc.documentNo}`}
                          >
                            <Eye className="w-3 h-3 text-[#5A8F3E]" />
                            <span>{doc.documentNo}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => setIssueDocChoiceSupplier(s)}
                      className="py-2 px-3 bg-[#5A8F3E] hover:bg-[#436E2C] text-white rounded-xl text-xs font-semibold transition-colors flex items-center justify-center gap-1.5"
                    >
                      <FilePlus2 className="w-3.5 h-3.5" />
                      <span>ออกเอกสารการค้าทันที</span>
                    </button>

                    <button
                      onClick={() => setHistorySupplier(s)}
                      className="py-2 px-3 bg-[#F7F5EF] hover:bg-[#EFECE2] text-[#263E1A] border border-[#E6E2D6] rounded-xl text-xs font-semibold transition-colors flex items-center justify-center gap-1.5"
                    >
                      <FileText className="w-3.5 h-3.5 text-[#8B5E34]" />
                      <span>ประวัติ ({supplierDocs.length})</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Quick Issue Commercial Document Type Modal for Supplier */}
      {issueDocChoiceSupplier && (
        <div className="fixed inset-0 z-50 bg-[#23311D]/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-[#E6E2D6] space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-[#E6E2D6] pb-3">
              <div>
                <h3 className="font-bold text-base text-[#263E1A] flex items-center gap-2">
                  <FilePlus2 className="w-5 h-5 text-[#5A8F3E]" />
                  <span>ออกเอกสารการค้า (Supplier)</span>
                </h3>
                <p className="text-[11px] text-[#8B5E34] mt-0.5">
                  ข้อมูลผู้จัดส่งสินค้าและที่อยู่จัดส่งจะถูกดึงเข้าเอกสารอัตโนมัติ
                </p>
              </div>
              <button
                onClick={() => setIssueDocChoiceSupplier(null)}
                className="text-[#8B5E34] hover:text-[#23311D] p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-[#F7F5EF] p-3.5 rounded-xl border border-[#E6E2D6] space-y-1">
              <p className="font-bold text-sm text-[#263E1A]">{issueDocChoiceSupplier.name}</p>
              <p className="text-[#6B665B]">
                ผู้ติดต่อ: <span className="font-semibold text-[#23311D]">{issueDocChoiceSupplier.contactName || issueDocChoiceSupplier.name}</span>
              </p>
              <p className="text-[#6B665B] line-clamp-2">
                ที่อยู่จัดส่ง: {issueDocChoiceSupplier.shippingAddress}
              </p>
            </div>

            <div className="space-y-2">
              <p className="font-semibold text-[#23311D]">เลือกประเภทเอกสารที่ต้องการออกทันที:</p>

              <button
                onClick={() => {
                  const sup = issueDocChoiceSupplier;
                  setIssueDocChoiceSupplier(null);
                  if (onIssueDocumentForSupplier) onIssueDocumentForSupplier(sup, 'PURCHASE_ORDER');
                }}
                className="w-full p-3 rounded-xl border border-[#5A8F3E] bg-[#FAF8F3] hover:bg-[#F7F5EF] flex items-center justify-between transition-colors text-left"
              >
                <div>
                  <p className="font-bold text-[#263E1A] text-sm">1. ใบสั่งซื้อ / ใบรับสินค้า Supplier (PO)</p>
                  <p className="text-[11px] text-[#6B665B]">สำหรับสั่งซื้อผลผลิต/วัตถุดิบ และตรวจรับเข้าคลัง KAEN GREEN</p>
                </div>
                <ExternalLink className="w-4 h-4 text-[#5A8F3E] shrink-0" />
              </button>

              <button
                onClick={() => {
                  const sup = issueDocChoiceSupplier;
                  setIssueDocChoiceSupplier(null);
                  if (onIssueDocumentForSupplier) onIssueDocumentForSupplier(sup, 'DELIVERY_NOTE');
                }}
                className="w-full p-3 rounded-xl border border-[#E6E2D6] hover:border-[#5A8F3E] bg-[#FAF8F3] hover:bg-[#F7F5EF] flex items-center justify-between transition-colors text-left"
              >
                <div>
                  <p className="font-bold text-[#263E1A] text-sm">2. ใบส่งของ / ใบส่งมอบ (Delivery Note)</p>
                  <p className="text-[11px] text-[#6B665B]">บันทึกการขนส่งและระบุที่อยู่จัดส่งกับผู้จัดส่งสินค้า</p>
                </div>
                <ExternalLink className="w-4 h-4 text-[#5A8F3E] shrink-0" />
              </button>

              <button
                onClick={() => {
                  const sup = issueDocChoiceSupplier;
                  setIssueDocChoiceSupplier(null);
                  if (onIssueDocumentForSupplier) onIssueDocumentForSupplier(sup, 'BILLING_NOTE');
                }}
                className="w-full p-3 rounded-xl border border-[#E6E2D6] hover:border-[#5A8F3E] bg-[#FAF8F3] hover:bg-[#F7F5EF] flex items-center justify-between transition-colors text-left"
              >
                <div>
                  <p className="font-bold text-[#263E1A] text-sm">3. ใบวางบิล (Billing Note)</p>
                  <p className="text-[11px] text-[#6B665B]">สรุปยอดวางบิลชำระค่าสินค้าและค่าขนส่งกับ Supplier</p>
                </div>
                <ExternalLink className="w-4 h-4 text-[#5A8F3E] shrink-0" />
              </button>

              <button
                onClick={() => {
                  const sup = issueDocChoiceSupplier;
                  setIssueDocChoiceSupplier(null);
                  if (onIssueDocumentForSupplier) onIssueDocumentForSupplier(sup, 'RECEIPT');
                }}
                className="w-full p-3 rounded-xl border border-[#E6E2D6] hover:border-[#5A8F3E] bg-[#FAF8F3] hover:bg-[#F7F5EF] flex items-center justify-between transition-colors text-left"
              >
                <div>
                  <p className="font-bold text-[#263E1A] text-sm">4. ใบเสร็จรับเงิน / ใบสำคัญรับ (Receipt)</p>
                  <p className="text-[11px] text-[#6B665B]">ออกใบเสร็จรับเงิน/รับมอบเอกสารคู่ค้า KAEN GREEN</p>
                </div>
                <ExternalLink className="w-4 h-4 text-[#5A8F3E] shrink-0" />
              </button>
              <button
                onClick={() => {
                  const sup = issueDocChoiceSupplier;
                  setIssueDocChoiceSupplier(null);
                  if (onIssueDocumentForSupplier) onIssueDocumentForSupplier(sup, 'QUOTATION');
                }}
                className="w-full p-3 rounded-xl border border-[#E6E2D6] hover:border-[#5A8F3E] bg-[#FAF8F3] hover:bg-[#F7F5EF] flex items-center justify-between transition-colors text-left"
              >
                <div>
                  <p className="font-bold text-[#263E1A] text-sm">5. ใบเสนอราคา (Quotation)</p>
                  <p className="text-[11px] text-[#6B665B]">บันทึกใบเสนอราคาคู่ค้าพร้อมหัวเอกสารบริษัท</p>
                </div>
                <ExternalLink className="w-4 h-4 text-[#5A8F3E] shrink-0" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Supplier Document History Modal */}
      {historySupplier && (
        <div className="fixed inset-0 z-50 bg-[#23311D]/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-3xl w-full p-6 shadow-2xl border border-[#E6E2D6] my-8 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-[#E6E2D6] pb-3">
              <div>
                <h3 className="font-bold text-base text-[#263E1A] flex items-center gap-2">
                  <FileText className="w-5 h-5 text-[#5A8F3E]" />
                  <span>เอกสารการค้าของ Supplier: {historySupplier.name}</span>
                </h3>
                <p className="text-[11px] text-[#8B5E34] mt-0.5">
                  ที่อยู่จัดส่ง: {historySupplier.shippingAddress}
                </p>
              </div>
              <button
                onClick={() => setHistorySupplier(null)}
                className="text-[#8B5E34] hover:text-[#23311D] p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {(() => {
              const docs = getSupplierDocuments(historySupplier);
              if (docs.length === 0) {
                return (
                  <div className="py-10 text-center bg-[#F7F5EF] rounded-xl border border-[#E6E2D6] space-y-3">
                    <FileText className="w-8 h-8 mx-auto text-[#8B5E34]/50" />
                    <p className="font-semibold text-[#263E1A]">ยังไม่มีเอกสารการค้าสำหรับผู้จัดส่งสินค้ารายนี้</p>
                    <button
                      onClick={() => {
                        const sup = historySupplier;
                        setHistorySupplier(null);
                        setIssueDocChoiceSupplier(sup);
                      }}
                      className="px-4 py-2 bg-[#5A8F3E] text-white rounded-xl font-semibold inline-flex items-center gap-1.5"
                    >
                      <Plus className="w-4 h-4" />
                      <span>ออกเอกสารฉบับแรกทันที</span>
                    </button>
                  </div>
                );
              }

              return (
                <div className="overflow-x-auto border border-[#E6E2D6] rounded-xl">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-[#FAF8F3] border-b border-[#E6E2D6] text-[#8B5E34] font-semibold">
                      <tr>
                        <th className="p-3">เลขที่เอกสาร</th>
                        <th className="p-3">ประเภท</th>
                        <th className="p-3">ผู้ติดต่อ</th>
                        <th className="p-3">วันที่ออก</th>
                        <th className="p-3 text-right">ยอดสุทธิ</th>
                        <th className="p-3 text-right">เปิดดู / พิมพ์</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E6E2D6]">
                      {docs.map(d => (
                        <tr key={d.id} className="hover:bg-[#FAF8F3]">
                          <td className="p-3 font-mono font-bold text-[#263E1A]">{d.documentNo}</td>
                          <td className="p-3 text-[#8B5E34] font-medium">{getDocTypeLabel(d.type)}</td>
                          <td className="p-3 text-[#23311D]">{d.recipientName || d.customerName}</td>
                          <td className="p-3 font-mono text-[#6B665B]">
                            {new Date(d.issuedAt).toLocaleDateString('th-TH')}
                          </td>
                          <td className="p-3 text-right font-mono font-bold text-[#5A8F3E]">
                            ฿{d.totalAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </td>
                          <td className="p-3 text-right">
                            <button
                              onClick={() => setPreviewDoc(d)}
                              className="px-3 py-1.5 bg-[#5A8F3E] hover:bg-[#436E2C] text-white rounded-lg font-medium inline-flex items-center gap-1"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>ดูเอกสาร</span>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              );
            })()}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#E6E2D6]">
              {onOpenDocumentsTabForSupplier && (
                <button
                  onClick={() => {
                    const sup = historySupplier;
                    setHistorySupplier(null);
                    onOpenDocumentsTabForSupplier(sup);
                  }}
                  className="px-3.5 py-2 bg-[#F7F5EF] hover:bg-[#EFECE2] text-[#263E1A] border border-[#E6E2D6] rounded-xl font-medium flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-[#5A8F3E]" />
                  <span>เปิดในหน้าจัดการเอกสารการค้า</span>
                </button>
              )}

              <div className="flex items-center gap-2 ml-auto">
                <button
                  onClick={() => {
                    const sup = historySupplier;
                    setHistorySupplier(null);
                    setIssueDocChoiceSupplier(sup);
                  }}
                  className="px-4 py-2 bg-[#5A8F3E] hover:bg-[#436E2C] text-white rounded-xl font-semibold flex items-center gap-1.5"
                >
                  <FilePlus2 className="w-4 h-4" />
                  <span>ออกเอกสารใหม่</span>
                </button>
                <button
                  onClick={() => setHistorySupplier(null)}
                  className="px-4 py-2 bg-[#F7F5EF] text-[#23311D] rounded-xl font-medium"
                >
                  ปิดหน้าต่าง
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Preview Document Modal (Standard A4) */}
      {previewDoc && (
        <div className="a4-print-portal fixed inset-0 z-50 flex items-start justify-center bg-[#23311D]/75 backdrop-blur-sm p-4 overflow-y-auto print:static print:inset-auto print:bg-white print:p-0 print:overflow-visible">
          <div className="bg-[#F7F5EF] rounded-2xl max-w-[920px] w-full p-4 sm:p-6 shadow-2xl my-4 space-y-4 border border-[#E6E2D6] print:bg-white print:p-0 print:m-0 print:border-none print:shadow-none print:max-w-none">
            <div className="a4-no-print print:hidden flex justify-between items-center pb-3 border-b border-[#E6E2D6]">
              <div className="flex items-center gap-2.5">
                <button
                  onClick={() => setPreviewDoc(null)}
                  className="px-3 py-1.5 bg-white hover:bg-[#EFECE2] text-[#23311D] rounded-xl font-medium text-xs flex items-center gap-1.5 border border-[#E6E2D6]"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>ย้อนกลับ</span>
                </button>
                <h3 className="font-bold text-[#263E1A] text-sm">
                  เอกสารการค้า A4 · {previewDoc.documentNo} ({previewDoc.customerName})
                </h3>
              </div>
              <button onClick={() => setPreviewDoc(null)} className="p-1 text-[#8B5E34] hover:text-[#23311D]">
                <X className="w-5 h-5" />
              </button>
            </div>

            <DocumentTemplate
              document={previewDoc}
              onBack={() => setPreviewDoc(null)}
              onGoHome={() => setPreviewDoc(null)}
            />

            <div className="a4-no-print print:hidden flex flex-wrap justify-end gap-2 pt-3 border-t border-[#E6E2D6] text-xs">
              <button
                type="button"
                disabled={exportingFormat !== null}
                onClick={() => handleExportPreview(previewDoc, 'png')}
                className="px-4 py-2 bg-[#5A8F3E] hover:bg-[#436E2C] disabled:opacity-60 text-white font-medium rounded-xl flex items-center gap-1.5"
              >
                {exportingFormat === 'png' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ImageIcon className="w-4 h-4" />
                )}
                <span>{exportingFormat === 'png' ? 'กำลังสร้าง PNG...' : 'บันทึกรูป A4 (PNG)'}</span>
              </button>
              <button
                type="button"
                disabled={exportingFormat !== null}
                onClick={() => handleExportPreview(previewDoc, 'pdf')}
                className="px-4 py-2 bg-[#8B5E34] hover:bg-[#6E4927] disabled:opacity-60 text-white font-medium rounded-xl flex items-center gap-1.5"
              >
                {exportingFormat === 'pdf' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <FileDown className="w-4 h-4" />
                )}
                <span>{exportingFormat === 'pdf' ? 'กำลังสร้าง PDF...' : 'บันทึกไฟล์ A4 (PDF)'}</span>
              </button>
              <button
                onClick={() => window.print()}
                className="px-4 py-2 bg-[#263E1A] hover:bg-[#1a2c11] text-white font-medium rounded-xl flex items-center gap-1.5"
              >
                <Printer className="w-4 h-4" />
                <span>พิมพ์เอกสาร A4</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Supplier Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-[#23311D]/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-[#E6E2D6] space-y-5 my-8">
            <div className="flex items-center justify-between border-b border-[#E6E2D6] pb-3">
              <h3 className="font-bold text-base text-[#263E1A] flex items-center gap-2">
                <Factory className="w-5 h-5 text-[#5A8F3E]" />
                <span>{editingSupplier ? 'แก้ไขข้อมูลผู้จัดส่งสินค้า (Supplier)' : 'เพิ่มผู้จัดส่งสินค้า (Supplier) ใหม่'}</span>
              </h3>
              <button
                onClick={() => setShowAddModal(false)}
                className="text-[#8B5E34] hover:text-[#23311D] p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-[#23311D] mb-1">
                  ชื่อผู้จัดส่งสินค้า / ฟาร์ม / บริษัทคู่ค้า (Supplier) *
                </label>
                <input
                  type="text"
                  required
                  placeholder="เช่น วิสาหกิจชุมชนผักปลอดภัยไทขอนแก่น (ฟาร์ม GAP โนนทัน)"
                  value={formData.name}
                  onChange={e => setFormData({ ...formData, name: e.target.value })}
                  className="w-full p-2.5 bg-[#F7F5EF] border border-[#E6E2D6] rounded-xl text-xs focus:outline-none focus:border-[#5A8F3E]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#23311D] mb-1">
                  ชื่อผู้ติดต่อ / หัวหน้าฟาร์ม / พนักงานจัดส่ง
                </label>
                <input
                  type="text"
                  placeholder="เช่น คุณสุชาติ แสนดี"
                  value={formData.contactName}
                  onChange={e => setFormData({ ...formData, contactName: e.target.value })}
                  className="w-full p-2.5 bg-[#F7F5EF] border border-[#E6E2D6] rounded-xl text-xs focus:outline-none focus:border-[#5A8F3E]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#23311D] mb-1">ประเภทผู้จัดส่ง (Supplier)</label>
                  <select
                    value={formData.supplierType}
                    onChange={e => setFormData({ ...formData, supplierType: e.target.value as any })}
                    className="w-full p-2.5 bg-[#F7F5EF] border border-[#E6E2D6] rounded-xl text-xs font-medium text-[#23311D]"
                  >
                    <option value="FARM_GAP">กลุ่มเกษตรกรมาตรฐาน GAP</option>
                    <option value="ORGANIC_GROUP">เครือข่ายเกษตรอินทรีย์ (Organic)</option>
                    <option value="LOGISTICS">ผู้ให้บริการขนส่ง (Cold Chain)</option>
                    <option value="WHOLESALE">คู่ค้าวัตถุดิบ / บรรจุภัณฑ์</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-[#23311D] mb-1">รูปแบบการจัดส่งหลัก</label>
                  <select
                    value={formData.defaultShippingMethod}
                    onChange={e => setFormData({ ...formData, defaultShippingMethod: e.target.value as ShippingMethod })}
                    className="w-full p-2.5 bg-[#F7F5EF] border border-[#E6E2D6] rounded-xl text-xs font-medium text-[#23311D]"
                  >
                    <option value="แก่นกรีนส่งเอง">แก่นกรีนส่งเอง</option>
                    <option value="ขนส่งเอกชน">ขนส่งเอกชน</option>
                    <option value="ลูกค้ารับเอง">รับเองหน้าฟาร์ม / คลัง</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#23311D] mb-1">เบอร์โทรศัพท์ติดต่อ</label>
                  <input
                    type="text"
                    placeholder="เช่น 084-512-3399"
                    value={formData.phone}
                    onChange={e => setFormData({ ...formData, phone: e.target.value })}
                    className="w-full p-2.5 bg-[#F7F5EF] border border-[#E6E2D6] rounded-xl text-xs font-mono focus:outline-none focus:border-[#5A8F3E]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#23311D] mb-1">เลขประจำตัวผู้เสียภาษี</label>
                  <input
                    type="text"
                    placeholder="เช่น 0405560004411"
                    value={formData.taxId}
                    onChange={e => setFormData({ ...formData, taxId: e.target.value })}
                    className="w-full p-2.5 bg-[#F7F5EF] border border-[#E6E2D6] rounded-xl text-xs font-mono focus:outline-none focus:border-[#5A8F3E]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#23311D] mb-1">อีเมลติดต่อ</label>
                <input
                  type="email"
                  placeholder="เช่น nontan.gap@gmail.com"
                  value={formData.email}
                  onChange={e => setFormData({ ...formData, email: e.target.value })}
                  className="w-full p-2.5 bg-[#F7F5EF] border border-[#E6E2D6] rounded-xl text-xs font-mono focus:outline-none focus:border-[#5A8F3E]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#23311D] mb-1">
                  ที่อยู่จัดส่งสินค้า / สถานที่รับ-ส่งสินค้า *
                </label>
                <textarea
                  rows={2}
                  required
                  placeholder="เช่น 88 หมู่ 5 บ้านโนนทัน ต.ในเมือง อ.เมือง จ.ขอนแก่น 40000"
                  value={formData.shippingAddress}
                  onChange={e => setFormData({ ...formData, shippingAddress: e.target.value })}
                  className="w-full p-2.5 bg-[#F7F5EF] border border-[#E6E2D6] rounded-xl text-xs focus:outline-none focus:border-[#5A8F3E]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#23311D] mb-1">หมายเหตุการจัดส่ง / รอบเวลา</label>
                <input
                  type="text"
                  placeholder="เช่น ส่งผักสดรอบเช้า 05:30 น. ควบคุมอุณหภูมิ"
                  value={formData.notes}
                  onChange={e => setFormData({ ...formData, notes: e.target.value })}
                  className="w-full p-2.5 bg-[#F7F5EF] border border-[#E6E2D6] rounded-xl text-xs focus:outline-none focus:border-[#5A8F3E]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E6E2D6]">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 bg-[#F7F5EF] hover:bg-[#EFECE2] text-[#23311D] rounded-xl text-xs font-medium transition-colors"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#5A8F3E] hover:bg-[#436E2C] text-white rounded-xl text-xs font-semibold transition-colors"
                >
                  {editingSupplier ? 'บันทึกการแก้ไข' : 'บันทึกข้อมูลผู้จัดส่ง (Supplier)'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
