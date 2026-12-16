import React, { useMemo, useState } from 'react';
import { DocumentInfo, DeliveryStatus, User, formatShippingMethod } from '../types';
import { DocumentTemplate } from './DocumentTemplate';
import { exportDocumentToPdf, exportDocumentToPng } from '../utils/documentExport';
import {
  ClipboardCheck,
  CheckCircle2,
  Clock,
  Truck,
  XCircle,
  Search,
  Eye,
  X,
  FileText,
  UserCheck,
  ArrowLeft,
  Printer,
  Image as ImageIcon,
  FileDown,
  Loader2
} from 'lucide-react';

export interface DeliveryConfirmPayload {
  documentId: string;
  status: DeliveryStatus;
  trackingNo?: string;
  deliveryCompany?: string;
  deliveredAt?: string;
  deliveryRecipientSigned?: string;
  deliveryNoteConfirm?: string;
}

interface DeliveryStatusTrackerProps {
  documents: DocumentInfo[];
  currentUser: User;
  onUpdateDeliveryStatus: (
    docId: string,
    status: DeliveryStatus,
    trackingNo?: string,
    company?: string,
    confirmExtra?: {
      deliveredAt?: string;
      deliveryRecipientSigned?: string;
      deliveryNoteConfirm?: string;
    }
  ) => void;
}

export const DeliveryStatusTracker: React.FC<DeliveryStatusTrackerProps> = ({
  documents = [],
  currentUser,
  onUpdateDeliveryStatus
}) => {
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | DeliveryStatus>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [previewDoc, setPreviewDoc] = useState<DocumentInfo | null>(null);
  const [confirmDoc, setConfirmDoc] = useState<DocumentInfo | null>(null);
  const [exportingFormat, setExportingFormat] = useState<'png' | 'pdf' | null>(null);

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

  // Delivery Confirmation Modal Form State
  const [confirmStatus, setConfirmStatus] = useState<DeliveryStatus>('DELIVERED');
  const [recipientSigned, setRecipientSigned] = useState('');
  const [deliveryNoteConfirm, setDeliveryNoteConfirm] = useState('');
  const [deliveryCompany, setDeliveryCompany] = useState('บริษัท ออร์แกนิก เวจจี ฮับ จำกัด');
  const [trackingNo, setTrackingNo] = useState('');

  // Track strictly Delivery Notes (ใบส่งของ) per request
  const deliveryNotes = useMemo(
    () => (documents || []).filter(d => d.type === 'DELIVERY_NOTE'),
    [documents]
  );

  const stats = useMemo(() => {
    const preparing = deliveryNotes.filter(d => d.deliveryStatus === 'PREPARING').length;
    const inTransit = deliveryNotes.filter(d => d.deliveryStatus === 'IN_TRANSIT').length;
    const delivered = deliveryNotes.filter(d => d.deliveryStatus === 'DELIVERED').length;
    return {
      total: deliveryNotes.length,
      preparing,
      inTransit,
      delivered
    };
  }, [deliveryNotes]);

  const filteredDeliveryNotes = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return deliveryNotes.filter(doc => {
      if (statusFilter === 'PENDING') {
        if (doc.deliveryStatus !== 'PREPARING' && doc.deliveryStatus !== 'IN_TRANSIT') return false;
      } else if (statusFilter !== 'ALL' && doc.deliveryStatus !== statusFilter) {
        return false;
      }

      if (!term) return true;
      return (
        doc.documentNo.toLowerCase().includes(term) ||
        doc.customerName.toLowerCase().includes(term) ||
        (doc.recipientName && doc.recipientName.toLowerCase().includes(term)) ||
        (doc.poReferenceNo && doc.poReferenceNo.toLowerCase().includes(term)) ||
        (doc.customerPhone && doc.customerPhone.toLowerCase().includes(term))
      );
    });
  }, [deliveryNotes, statusFilter, searchTerm]);

  const openConfirmModal = (doc: DocumentInfo, initialStatus: DeliveryStatus = 'DELIVERED') => {
    setConfirmDoc(doc);
    setConfirmStatus(initialStatus);
    setRecipientSigned(doc.deliveryRecipientSigned || doc.recipientName || doc.customerName || '');
    setDeliveryNoteConfirm(doc.deliveryNoteConfirm || '');
    setDeliveryCompany(doc.deliveryCompany || 'บริษัท ออร์แกนิก เวจจี ฮับ จำกัด');
    setTrackingNo(doc.trackingNo || '');
  };

  const handleConfirmSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmDoc) return;
    onUpdateDeliveryStatus(
      confirmDoc.id,
      confirmStatus,
      trackingNo.trim() || undefined,
      deliveryCompany.trim() || undefined,
      confirmStatus === 'DELIVERED'
        ? {
            deliveredAt: new Date().toISOString(),
            deliveryRecipientSigned: recipientSigned.trim() || confirmDoc.recipientName || confirmDoc.customerName,
            deliveryNoteConfirm: deliveryNoteConfirm.trim() || 'ส่งมอบสินค้าครบถ้วนเรียบร้อย'
          }
        : undefined
    );
    setConfirmDoc(null);
  };

  const renderStatusBadge = (status: DeliveryStatus) => {
    switch (status) {
      case 'DELIVERED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F0FDF4] text-[#166534] border border-[#BBF7D0] text-[11px] font-semibold">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#5A8F3E]" />
            <span>ส่งสินค้าเรียบร้อยแล้ว</span>
          </span>
        );
      case 'IN_TRANSIT':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FFFBEB] text-[#92400E] border border-[#FDE68A] text-[11px] font-semibold">
            <Truck className="w-3.5 h-3.5" />
            <span>อยู่ระหว่างจัดส่ง</span>
          </span>
        );
      case 'CANCELLED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA] text-[11px] font-semibold">
            <XCircle className="w-3.5 h-3.5" />
            <span>ยกเลิก</span>
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F7F5EF] text-[#8B5E34] border border-[#E6E2D6] text-[11px] font-semibold">
            <Clock className="w-3.5 h-3.5" />
            <span>กำลังเตรียมสินค้า</span>
          </span>
        );
    }
  };

  return (
    <div className="space-y-5">
      {/* 4-Column Delivery Summary KPI */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-[#E6E2D6] flex items-start justify-between">
          <div>
            <p className="text-xs text-[#8B5E34] font-medium">ใบส่งของทั้งหมด</p>
            <p className="text-2xl font-bold text-[#263E1A] font-mono tabular-nums mt-1">
              {stats.total} <span className="text-xs font-sans font-normal text-[#6B665B]">บิล</span>
            </p>
          </div>
          <div className="w-9 h-9 rounded-xl bg-[#F7F5EF] border border-[#E6E2D6] flex items-center justify-center text-[#263E1A]">
            <FileText className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-[#E6E2D6] flex items-start justify-between">
          <div>
            <p className="text-xs text-[#8B5E34] font-medium">กำลังเตรียมสินค้า</p>
            <p className="text-2xl font-bold text-[#8B5E34] font-mono tabular-nums mt-1">
              {stats.preparing} <span className="text-xs font-sans font-normal text-[#6B665B]">บิล</span>
            </p>
          </div>
          <div className="w-9 h-9 rounded-xl bg-[#F7F5EF] border border-[#E6E2D6] flex items-center justify-center text-[#8B5E34]">
            <Clock className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-[#E6E2D6] flex items-start justify-between">
          <div>
            <p className="text-xs text-[#8B5E34] font-medium">อยู่ระหว่างจัดส่ง</p>
            <p className="text-2xl font-bold text-[#D97706] font-mono tabular-nums mt-1">
              {stats.inTransit} <span className="text-xs font-sans font-normal text-[#6B665B]">บิล</span>
            </p>
          </div>
          <div className="w-9 h-9 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] flex items-center justify-center text-[#D97706]">
            <Truck className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-[#E6E2D6] flex items-start justify-between">
          <div>
            <p className="text-xs text-[#8B5E34] font-medium">ส่งสินค้าเรียบร้อยแล้ว</p>
            <p className="text-2xl font-bold text-[#5A8F3E] font-mono tabular-nums mt-1">
              {stats.delivered} <span className="text-xs font-sans font-normal text-[#6B665B]">บิล</span>
            </p>
          </div>
          <div className="w-9 h-9 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] flex items-center justify-center text-[#5A8F3E]">
            <CheckCircle2 className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* Filters & Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-[#E6E2D6] flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 bg-[#F7F5EF] p-1 rounded-xl border border-[#E6E2D6] text-xs">
          <button
            onClick={() => setStatusFilter('ALL')}
            className={`px-3 py-1.5 rounded-lg font-medium transition-colors whitespace-nowrap shrink-0 ${
              statusFilter === 'ALL' ? 'bg-[#5A8F3E] text-white' : 'text-[#6B665B] hover:text-[#23311D]'
            }`}
          >
            ทั้งหมด ({stats.total})
          </button>
          <button
            onClick={() => setStatusFilter('PENDING')}
            className={`px-3 py-1.5 rounded-lg font-medium transition-colors whitespace-nowrap shrink-0 ${
              statusFilter === 'PENDING' ? 'bg-[#8B5E34] text-white' : 'text-[#6B665B] hover:text-[#23311D]'
            }`}
          >
            รอดำเนินการ ({stats.preparing + stats.inTransit})
          </button>
          <button
            onClick={() => setStatusFilter('PREPARING')}
            className={`px-3 py-1.5 rounded-lg font-medium transition-colors whitespace-nowrap shrink-0 ${
              statusFilter === 'PREPARING' ? 'bg-[#5A8F3E] text-white' : 'text-[#6B665B] hover:text-[#23311D]'
            }`}
          >
            กำลังเตรียม ({stats.preparing})
          </button>
          <button
            onClick={() => setStatusFilter('IN_TRANSIT')}
            className={`px-3 py-1.5 rounded-lg font-medium transition-colors whitespace-nowrap shrink-0 ${
              statusFilter === 'IN_TRANSIT' ? 'bg-[#5A8F3E] text-white' : 'text-[#6B665B] hover:text-[#23311D]'
            }`}
          >
            กำลังจัดส่ง ({stats.inTransit})
          </button>
          <button
            onClick={() => setStatusFilter('DELIVERED')}
            className={`px-3 py-1.5 rounded-lg font-medium transition-colors whitespace-nowrap shrink-0 ${
              statusFilter === 'DELIVERED' ? 'bg-[#263E1A] text-white' : 'text-[#6B665B] hover:text-[#23311D]'
            }`}
          >
            ส่งเรียบร้อยแล้ว ({stats.delivered})
          </button>
        </div>

        <div className="relative lg:w-72">
          <Search className="w-4 h-4 text-[#8B5E34] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="ค้นหาเลขที่ใบส่งของ, PO, ลูกค้า..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-xs bg-[#F7F5EF] border border-[#E6E2D6] rounded-xl focus:outline-none focus:border-[#5A8F3E]"
          />
        </div>
      </div>

      {/* Delivery Notes Tracking Table */}
      <div className="bg-white rounded-2xl border border-[#E6E2D6] overflow-x-auto">
        {filteredDeliveryNotes.length === 0 ? (
          <div className="p-10 text-center space-y-2 text-xs">
            <ClipboardCheck className="w-9 h-9 mx-auto text-[#8B5E34]/50" />
            <p className="font-semibold text-[#263E1A] text-sm">
              ไม่พบรายการใบส่งของในสถานะนี้
            </p>
            <p className="text-[#6B665B]">
              เมื่อออกใบส่งของ (DO) ในเมนูเอกสารการค้า รายการจะมาปรากฏที่นี่เพื่อติดตามและยืนยันการส่งสินค้า
            </p>
          </div>
        ) : (
          <table className="w-full text-xs text-left border-collapse">
            <thead className="bg-[#FAF8F3] border-b border-[#E6E2D6]">
              <tr className="text-[#8B5E34] font-semibold">
                <th className="px-4 py-3.5">เลขที่ใบส่งของ / วันที่</th>
                <th className="px-4 py-3.5">ลูกค้า / ผู้รับสินค้า & ที่อยู่</th>
                <th className="px-4 py-3.5">รายการสินค้าและจำนวน</th>
                <th className="px-4 py-3.5 text-center">สถานะการส่งสินค้า</th>
                <th className="px-4 py-3.5">รายละเอียดการยืนยันส่งมอบ</th>
                <th className="px-4 py-3.5 text-right">ยืนยัน / จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E2D6]">
              {filteredDeliveryNotes.map(doc => {
                const totalQty = (doc.items || []).reduce((acc, i) => acc + (i.quantity || 0), 0);
                const isDelivered = doc.deliveryStatus === 'DELIVERED';
                return (
                  <tr key={doc.id} className="hover:bg-[#FAF8F3] transition-colors">
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <p className="font-mono font-bold text-[#263E1A] tabular-nums">{doc.documentNo}</p>
                      <p className="text-[11px] font-mono text-[#6B665B] tabular-nums">
                        {new Date(doc.issuedAt).toLocaleDateString('th-TH')}
                      </p>
                      {doc.poReferenceNo && (
                        <p className="text-[10px] font-mono text-[#5A8F3E] mt-0.5">
                          อ้างอิง PO: {doc.poReferenceNo}
                        </p>
                      )}
                    </td>

                    <td className="px-4 py-3.5">
                      <p className="font-semibold text-[#23311D]">{doc.customerName}</p>
                      {doc.recipientName && (
                        <p className="text-[11px] text-[#6B665B]">ผู้รับ: {doc.recipientName}</p>
                      )}
                      {doc.customerAddress && (
                        <p className="text-[11px] text-[#6B665B] max-w-xs line-clamp-1">
                          {doc.customerAddress}
                        </p>
                      )}
                      {doc.customerPhone && (
                        <p className="text-[10px] font-mono text-[#8B5E34]">โทร: {doc.customerPhone}</p>
                      )}
                    </td>

                    <td className="px-4 py-3.5">
                      <p className="text-[#23311D] max-w-xs line-clamp-2">
                        {(doc.items || []).map(i => `${i.productName} x${i.quantity}`).join(', ')}
                      </p>
                      <p className="text-[11px] font-mono text-[#5A8F3E] font-semibold mt-0.5 tabular-nums">
                        รวม {totalQty.toLocaleString()} หน่วย · ฿
                        {doc.totalAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </p>
                    </td>

                    <td className="px-4 py-3.5 text-center whitespace-nowrap">
                      {renderStatusBadge(doc.deliveryStatus)}
                    </td>

                    <td className="px-4 py-3.5 text-[11px]">
                      {isDelivered ? (
                        <div className="space-y-0.5 text-[#166534]">
                          <p className="font-semibold flex items-center gap-1">
                            <UserCheck className="w-3.5 h-3.5 text-[#5A8F3E]" />
                            <span>
                              ผู้รับ: {doc.deliveryRecipientSigned || doc.recipientName || doc.customerName}
                            </span>
                          </p>
                          {doc.deliveredAt && (
                            <p className="font-mono text-[10px] text-[#6B665B] tabular-nums">
                              ส่งเมื่อ: {new Date(doc.deliveredAt).toLocaleString('th-TH')}
                            </p>
                          )}
                          {doc.deliveredBy && (
                            <p className="text-[10px] text-[#6B665B]">ผู้ยืนยัน: {doc.deliveredBy}</p>
                          )}
                          {doc.deliveryNoteConfirm && (
                            <p className="text-[10px] text-[#8B5E34]">{doc.deliveryNoteConfirm}</p>
                          )}
                        </div>
                      ) : (
                        <div className="space-y-0.5 text-[#6B665B]">
                          <p>วิธีส่ง: {formatShippingMethod(doc.shippingMethod)}</p>
                          {doc.trackingNo && (
                            <p className="font-mono text-[10px] text-[#263E1A]">
                              อ้างอิงขนส่ง: {doc.trackingNo}
                            </p>
                          )}
                          <p className="text-[10px] text-[#8B5E34]">รอการยืนยันส่งมอบสินค้า</p>
                        </div>
                      )}
                    </td>

                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => setPreviewDoc(doc)}
                          className="px-2.5 py-1.5 bg-[#F7F5EF] hover:bg-[#EFECE2] text-[#263E1A] border border-[#E6E2D6] rounded-lg font-medium inline-flex items-center gap-1"
                        >
                          <Eye className="w-3.5 h-3.5 text-[#5A8F3E]" />
                          <span>ดูบิล</span>
                        </button>

                        {!isDelivered ? (
                          <>
                            {doc.deliveryStatus === 'PREPARING' && (
                              <button
                                onClick={() =>
                                  onUpdateDeliveryStatus(doc.id, 'IN_TRANSIT', doc.trackingNo, doc.deliveryCompany)
                                }
                                className="px-2.5 py-1.5 bg-[#FFFBEB] hover:bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] rounded-lg font-medium"
                              >
                                ออกจัดส่ง
                              </button>
                            )}
                            <button
                              onClick={() => openConfirmModal(doc, 'DELIVERED')}
                              className="px-3 py-1.5 bg-[#5A8F3E] hover:bg-[#436E2C] text-white rounded-lg font-semibold inline-flex items-center gap-1"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>ยืนยันส่งสินค้าเรียบร้อย</span>
                            </button>
                          </>
                        ) : (
                          <button
                            onClick={() => openConfirmModal(doc, doc.deliveryStatus)}
                            className="px-2.5 py-1.5 bg-white hover:bg-[#F7F5EF] text-[#6B665B] border border-[#E6E2D6] rounded-lg font-medium"
                          >
                            แก้ไขบันทึก
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Confirm Delivery Modal */}
      {confirmDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#23311D]/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl border border-[#E6E2D6] text-xs space-y-4">
            <div className="flex items-center justify-between pb-2.5 border-b border-[#E6E2D6]">
              <div>
                <h3 className="font-bold text-[#263E1A] text-sm flex items-center gap-1.5">
                  <ClipboardCheck className="w-4 h-4 text-[#5A8F3E]" />
                  <span>ยืนยันสถานะการจัดส่ง ({confirmDoc.documentNo})</span>
                </h3>
                <p className="text-[11px] text-[#6B665B] mt-0.5">{confirmDoc.customerName}</p>
              </div>
              <button onClick={() => setConfirmDoc(null)}>
                <X className="w-4 h-4 text-[#8B5E34]" />
              </button>
            </div>

            <form onSubmit={handleConfirmSubmit} className="space-y-3">
              <div>
                <label className="font-semibold text-[#23311D] block mb-1">สถานะการจัดส่ง</label>
                <select
                  value={confirmStatus}
                  onChange={e => setConfirmStatus(e.target.value as DeliveryStatus)}
                  className="w-full p-2.5 bg-[#F7F5EF] border border-[#E6E2D6] rounded-xl font-medium text-[#23311D]"
                >
                  <option value="PREPARING">กำลังเตรียมสินค้า</option>
                  <option value="IN_TRANSIT">อยู่ระหว่างจัดส่ง</option>
                  <option value="DELIVERED">ส่งสินค้าเรียบร้อยแล้ว (Delivered)</option>
                  <option value="CANCELLED">ยกเลิกรายการ</option>
                </select>
              </div>

              <div>
                <label className="font-semibold text-[#23311D] block mb-1">
                  ชื่อผู้รับมอบสินค้า (ผู้เซ็นรับตามใบส่งของ)
                </label>
                <input
                  type="text"
                  placeholder="เช่น เชฟกิตติ / แผนกรับสินค้า"
                  value={recipientSigned}
                  onChange={e => setRecipientSigned(e.target.value)}
                  className="w-full p-2.5 bg-[#F7F5EF] border border-[#E6E2D6] rounded-xl"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-[#23311D] block mb-1">ผู้ดำเนินการจัดส่ง</label>
                  <input
                    type="text"
                    value={deliveryCompany}
                    onChange={e => setDeliveryCompany(e.target.value)}
                    className="w-full p-2.5 bg-[#F7F5EF] border border-[#E6E2D6] rounded-xl"
                  />
                </div>
                <div>
                  <label className="font-semibold text-[#23311D] block mb-1">ทะเบียนรถ / เลขพัสดุ</label>
                  <input
                    type="text"
                    placeholder="เช่น กข-1234"
                    value={trackingNo}
                    onChange={e => setTrackingNo(e.target.value)}
                    className="w-full p-2.5 bg-[#F7F5EF] border border-[#E6E2D6] rounded-xl font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-[#23311D] block mb-1">
                  หมายเหตุการส่งมอบ (ผู้ยืนยัน: {currentUser.name})
                </label>
                <input
                  type="text"
                  placeholder="เช่น ส่งมอบครบตามจำนวน ตรวจรับสภาพเรียบร้อย"
                  value={deliveryNoteConfirm}
                  onChange={e => setDeliveryNoteConfirm(e.target.value)}
                  className="w-full p-2.5 bg-[#F7F5EF] border border-[#E6E2D6] rounded-xl"
                />
              </div>

              <div className="pt-2 border-t border-[#E6E2D6] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDoc(null)}
                  className="px-4 py-2 bg-[#F7F5EF] text-[#23311D] rounded-xl font-medium"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#5A8F3E] hover:bg-[#436E2C] text-white rounded-xl font-semibold flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>บันทึกยืนยันสถานะ</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delivery Note Preview Modal (Standard A4) */}
      {previewDoc && (
        <div className="a4-print-portal fixed inset-0 z-50 flex items-start justify-center bg-[#23311D]/75 backdrop-blur-sm p-4 overflow-y-auto print:static print:inset-auto print:bg-white print:p-0 print:overflow-visible">
          <div className="bg-[#F7F5EF] rounded-2xl max-w-[920px] w-full p-4 sm:p-6 shadow-2xl my-4 space-y-4 border border-[#E6E2D6] print:bg-white print:p-0 print:m-0 print:border-none print:shadow-none print:max-w-none">
            <div className="a4-no-print print:hidden flex flex-wrap justify-between items-center gap-2 pb-3 border-b border-[#E6E2D6]">
              <button
                onClick={() => setPreviewDoc(null)}
                className="px-3 py-1.5 bg-white hover:bg-[#EFECE2] text-[#23311D] rounded-xl font-medium text-xs flex items-center gap-1.5 border border-[#E6E2D6]"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>ย้อนกลับ</span>
              </button>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={exportingFormat !== null}
                  onClick={() => handleExportPreview(previewDoc, 'png')}
                  className="px-3.5 py-1.5 bg-[#5A8F3E] hover:bg-[#436E2C] disabled:opacity-60 text-white rounded-xl font-medium text-xs flex items-center gap-1.5"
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
                  onClick={() => handleExportPreview(previewDoc, 'pdf')}
                  className="px-3.5 py-1.5 bg-[#8B5E34] hover:bg-[#6E4927] disabled:opacity-60 text-white rounded-xl font-medium text-xs flex items-center gap-1.5"
                >
                  {exportingFormat === 'pdf' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <FileDown className="w-4 h-4" />
                  )}
                  <span>{exportingFormat === 'pdf' ? 'กำลังสร้าง PDF...' : 'บันทึก PDF'}</span>
                </button>
                <button
                  onClick={() => window.print()}
                  className="px-4 py-1.5 bg-[#263E1A] hover:bg-[#1a2c11] text-white rounded-xl font-medium text-xs flex items-center gap-1.5"
                >
                  <Printer className="w-4 h-4" />
                  <span>พิมพ์ใบส่งของ A4</span>
                </button>
              </div>
            </div>

            <DocumentTemplate
              document={previewDoc}
              onBack={() => setPreviewDoc(null)}
              onGoHome={() => setPreviewDoc(null)}
            />
          </div>
        </div>
      )}
    </div>
  );
};
