import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  DocumentInfo,
  Product,
  User,
  DeliveryStatus,
  Customer,
  Supplier,
  ShippingMethod,
  ParsedPoOcrResult,
  normalizeShippingMethod,
  formatShippingMethod
} from '../types';
import { FullScreenDocumentPreviewModal } from './FullScreenDocumentPreviewModal';
import { PoOcrModal } from './PoOcrModal';
import { exportDocumentsToExcel } from '../utils/excelExport';
import { exportDocumentToPdf, exportDocumentToPng } from '../utils/documentExport';
import {
  FileText,
  Plus,
  Search,
  Share2,
  FileSpreadsheet,
  Truck,
  Eye,
  X,
  Image as ImageIcon,
  FileDown,
  Loader2,
  Users,
  UserCheck,
  CopyPlus,
  Building2,
  Factory,
  ScanText,
  Edit3,
  Calendar
} from 'lucide-react';

const toDateInputValue = (iso?: string, fallbackToday = false): string => {
  if (!iso) {
    if (!fallbackToday) return '';
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    if (!fallbackToday) return '';
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const buildIsoFromDateInput = (dateStr: string, preserveTimeFromIso?: string): string => {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(n => !Number.isFinite(n))) {
    return new Date().toISOString();
  }
  const [y, m, d] = parts;
  const base =
    preserveTimeFromIso && !Number.isNaN(new Date(preserveTimeFromIso).getTime())
      ? new Date(preserveTimeFromIso)
      : new Date();
  return new Date(y, m - 1, d, base.getHours(), base.getMinutes(), base.getSeconds()).toISOString();
};

interface DocumentManagerProps {
  documents: DocumentInfo[];
  products: Product[];
  customers?: Customer[];
  suppliers?: Supplier[];
  onCreateDocument: (doc: Partial<DocumentInfo>) => void;
  onUpdateDocument?: (doc: DocumentInfo) => void;
  onAddCustomer?: (customer: Omit<Customer, 'id' | 'createdAt'>) => Customer | void;
  onAddSupplier?: (supplier: Omit<Supplier, 'id' | 'createdAt'>) => Supplier | void;
  onUpdateDeliveryStatus: (docId: string, status: DeliveryStatus, trackingNo?: string, company?: string) => void;
  currentUser: User;
  initialCustomerForDoc?: {
    customer: Customer;
    docType: 'QUOTATION' | 'DELIVERY_NOTE' | 'BILLING_NOTE' | 'RECEIPT';
  } | null;
  onClearInitialCustomerForDoc?: () => void;
  initialFilterCustomerId?: string | null;
  onClearFilterCustomerId?: () => void;
  initialSupplierForDoc?: {
    supplier: Supplier;
    docType: 'QUOTATION' | 'DELIVERY_NOTE' | 'BILLING_NOTE' | 'RECEIPT' | 'PURCHASE_ORDER';
  } | null;
  onClearInitialSupplierForDoc?: () => void;
  initialFilterSupplierId?: string | null;
  onClearFilterSupplierId?: () => void;
  initialDocumentToEdit?: DocumentInfo | null;
  onClearInitialDocumentToEdit?: () => void;
  onNavigateToCustomers?: () => void;
  onNavigateToSuppliers?: () => void;
}

export const DocumentManager: React.FC<DocumentManagerProps> = ({
  documents = [],
  products = [],
  customers = [],
  suppliers = [],
  onCreateDocument,
  onUpdateDocument,
  onAddCustomer,
  onAddSupplier,
  onUpdateDeliveryStatus,
  currentUser,
  initialCustomerForDoc,
  onClearInitialCustomerForDoc,
  initialFilterCustomerId,
  onClearFilterCustomerId,
  initialSupplierForDoc,
  onClearInitialSupplierForDoc,
  initialFilterSupplierId,
  onClearFilterSupplierId,
  initialDocumentToEdit,
  onClearInitialDocumentToEdit,
  onNavigateToCustomers,
  onNavigateToSuppliers
}) => {
  const safeDocs = documents || [];
  const safeProds = products || [];
  const safeCustomers = customers || [];
  const safeSuppliers = suppliers || [];

  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'QUOTATION' | 'DELIVERY_NOTE' | 'BILLING_NOTE' | 'RECEIPT' | 'PURCHASE_ORDER'>('ALL');
  const [customerFilter, setCustomerFilter] = useState<string>('ALL');
  const [supplierFilter, setSupplierFilter] = useState<string>('ALL');

  // Modal States
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editingDoc, setEditingDoc] = useState<DocumentInfo | null>(null);
  const [poOcrModalOpen, setPoOcrModalOpen] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<DocumentInfo | null>(null);
  const [statusUpdateDoc, setStatusUpdateDoc] = useState<DocumentInfo | null>(null);
  const [exportingState, setExportingState] = useState<{ docId: string; format: 'png' | 'pdf' } | null>(null);

  // Status Form state
  const [newStatus, setNewStatus] = useState<DeliveryStatus>('IN_TRANSIT');
  const [trackingNoInput, setTrackingNoInput] = useState('');
  const [deliveryCompanyInput, setDeliveryCompanyInput] = useState('บริษัท ออร์แกนิก เวจจี ฮับ จำกัด');

  // Create / Edit Document Form state
  const [docType, setDocType] = useState<'QUOTATION' | 'DELIVERY_NOTE' | 'BILLING_NOTE' | 'RECEIPT' | 'PURCHASE_ORDER'>('DELIVERY_NOTE');
  const [documentNoInput, setDocumentNoInput] = useState('');
  const [issuedDateInput, setIssuedDateInput] = useState(() => toDateInputValue(undefined, true));
  const [dueDateInput, setDueDateInput] = useState('');
  const [issuedByInput, setIssuedByInput] = useState(() => currentUser.name || '');
  const [paymentMethodInput, setPaymentMethodInput] = useState<'' | NonNullable<DocumentInfo['paymentMethod']>>('TRANSFER');
  const [deliveryStatusInput, setDeliveryStatusInput] = useState<DeliveryStatus>('PREPARING');
  const [deliveryCompanyInputForm, setDeliveryCompanyInputForm] = useState('');
  const [trackingNoInputForm, setTrackingNoInputForm] = useState('');
  const [deliveryRecipientSignedInput, setDeliveryRecipientSignedInput] = useState('');
  const [deliveredDateInput, setDeliveredDateInput] = useState('');
  const [deliveryNoteConfirmInput, setDeliveryNoteConfirmInput] = useState('');
  const [discountInput, setDiscountInput] = useState<number>(0);
  const [includeVat, setIncludeVat] = useState<boolean>(true);
  const [partyType, setPartyType] = useState<'CUSTOMER' | 'SUPPLIER'>('CUSTOMER');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [selectedSupplierId, setSelectedSupplierId] = useState<string>('');
  const [saveNewCustomerToCrm, setSaveNewCustomerToCrm] = useState<boolean>(true);
  const [saveNewSupplierToCrm, setSaveNewSupplierToCrm] = useState<boolean>(true);
  const [custName, setCustName] = useState('');
  const [custAddress, setCustAddress] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [custTaxId, setCustTaxId] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [poReferenceNo, setPoReferenceNo] = useState('');
  const [shippingMethod, setShippingMethod] = useState<ShippingMethod>('แก่นกรีนส่งเอง');
  const [selectedItems, setSelectedItems] = useState<{
    productId: string;
    productCode: string;
    productName: string;
    unit: string;
    quantity: number;
    unitPrice: number;
    amount: number;
  }[]>([]);
  const [notes, setNotes] = useState('');

  const resetFormState = () => {
    setEditingDoc(null);
    setDocumentNoInput('');
    setIssuedDateInput(toDateInputValue(undefined, true));
    setDueDateInput('');
    setIssuedByInput(currentUser.name || '');
    setPaymentMethodInput('TRANSFER');
    setDeliveryStatusInput('PREPARING');
    setDeliveryCompanyInputForm('');
    setTrackingNoInputForm('');
    setDeliveryRecipientSignedInput('');
    setDeliveredDateInput('');
    setDeliveryNoteConfirmInput('');
    setDiscountInput(0);
    setIncludeVat(true);
    setSelectedCustomerId('');
    setSelectedSupplierId('');
    setCustName('');
    setCustAddress('');
    setCustPhone('');
    setCustTaxId('');
    setRecipientName('');
    setPoReferenceNo('');
    setShippingMethod('แก่นกรีนส่งเอง');
    setSelectedItems([]);
    setNotes('');
    setSaveNewCustomerToCrm(true);
    setSaveNewSupplierToCrm(true);
  };

  const canEditDocument = (doc: DocumentInfo) => {
    if (currentUser.role === 'admin' || currentUser.isMasterAdmin) return true;
    return doc.deliveryStatus !== 'CANCELLED';
  };

  const handleOpenEditDoc = (doc: DocumentInfo) => {
    setEditingDoc(doc);
    setDocType(doc.type);
    setDocumentNoInput(doc.documentNo);
    setIssuedDateInput(toDateInputValue(doc.issuedAt, true));
    setDueDateInput(toDateInputValue(doc.dueDate, false));
    setIssuedByInput(doc.issuedBy || currentUser.name || '');
    setPaymentMethodInput(doc.paymentMethod || '');
    setDeliveryStatusInput(doc.deliveryStatus || (doc.type === 'RECEIPT' ? 'DELIVERED' : 'PREPARING'));
    setDeliveryCompanyInputForm(doc.deliveryCompany || '');
    setTrackingNoInputForm(doc.trackingNo || '');
    setDeliveryRecipientSignedInput(doc.deliveryRecipientSigned || '');
    setDeliveredDateInput(toDateInputValue(doc.deliveredAt, false));
    setDeliveryNoteConfirmInput(doc.deliveryNoteConfirm || '');
    setDiscountInput(Math.max(0, Number(doc.discount) || 0));
    setIncludeVat(Number(doc.tax) > 0);

    const isSup = doc.partyType === 'SUPPLIER' || Boolean(doc.supplierId);
    setPartyType(isSup ? 'SUPPLIER' : 'CUSTOMER');
    setSelectedCustomerId(doc.customerId || '');
    setSelectedSupplierId(doc.supplierId || '');
    setCustName(doc.customerName || '');
    setRecipientName(doc.recipientName || doc.customerName || '');
    setCustPhone(doc.customerPhone || '');
    setCustTaxId(doc.customerTaxId || '');
    setCustAddress(doc.customerAddress || '');
    setShippingMethod(normalizeShippingMethod(doc.shippingMethod));
    setPoReferenceNo(doc.poReferenceNo || '');
    setNotes(doc.notes || '');
    setSaveNewCustomerToCrm(false);
    setSaveNewSupplierToCrm(false);

    const mappedItems = (doc.items || []).map(item => {
      const matchedProd = safeProds.find(
        p => item.productCode && p.code === item.productCode
      );
      const qty = Math.max(1, Number(item.quantity) || 1);
      const price = Math.max(0, Number(item.unitPrice) || 0);
      return {
        productId: matchedProd?.id || '',
        productCode: item.productCode || matchedProd?.code || 'ITEM',
        productName: item.productName || matchedProd?.name || 'สินค้า',
        unit: item.unit || matchedProd?.unit || 'หน่วย',
        quantity: qty,
        unitPrice: price,
        amount: Number((qty * price).toFixed(2))
      };
    });
    setSelectedItems(mappedItems);
    setPreviewDoc(null);
    setCreateModalOpen(true);
  };

  // Populate from Customer helper
  const applyCustomerToForm = (customer: Customer) => {
    setPartyType('CUSTOMER');
    setSelectedSupplierId('');
    setSelectedCustomerId(customer.id);
    setCustName(customer.name || '');
    setRecipientName(customer.recipientName || customer.name || '');
    setCustPhone(customer.phone || '');
    setCustTaxId(customer.taxId || '');
    setCustAddress(customer.address || '');
    setShippingMethod(normalizeShippingMethod(customer.defaultShippingMethod));
    setNotes(customer.notes || '');
    setSaveNewCustomerToCrm(false);
  };

  // Populate from Supplier helper
  const applySupplierToForm = (supplier: Supplier) => {
    setPartyType('SUPPLIER');
    setSelectedCustomerId('');
    setSelectedSupplierId(supplier.id);
    setCustName(supplier.name || '');
    setRecipientName(supplier.contactName || supplier.name || '');
    setCustPhone(supplier.phone || '');
    setCustTaxId(supplier.taxId || '');
    setCustAddress(supplier.shippingAddress || '');
    setShippingMethod(normalizeShippingMethod(supplier.defaultShippingMethod));
    setNotes(supplier.notes || '');
    setSaveNewSupplierToCrm(false);
  };

  // Handle incoming customer from "ออกเอกสารการค้า" button in CustomerManager
  useEffect(() => {
    if (initialCustomerForDoc) {
      setDocType(initialCustomerForDoc.docType);
      applyCustomerToForm(initialCustomerForDoc.customer);
      if (selectedItems.length === 0 && safeProds.length > 0) {
        const firstProd = safeProds[0];
        setSelectedItems([
          {
            productId: firstProd.id,
            productCode: firstProd.code,
            productName: firstProd.name,
            unit: firstProd.unit,
            quantity: 1,
            unitPrice: firstProd.sellingPrice,
            amount: firstProd.sellingPrice
          }
        ]);
      }
      setCreateModalOpen(true);
      if (onClearInitialCustomerForDoc) onClearInitialCustomerForDoc();
    }
  }, [initialCustomerForDoc]);

  // Handle incoming supplier from "ออกเอกสารการค้าทันที" button in SupplierManager
  useEffect(() => {
    if (initialSupplierForDoc) {
      setDocType(initialSupplierForDoc.docType);
      applySupplierToForm(initialSupplierForDoc.supplier);
      if (selectedItems.length === 0 && safeProds.length > 0) {
        const firstProd = safeProds[0];
        const unitCost = initialSupplierForDoc.docType === 'PURCHASE_ORDER' ? firstProd.costPrice : firstProd.sellingPrice;
        setSelectedItems([
          {
            productId: firstProd.id,
            productCode: firstProd.code,
            productName: firstProd.name,
            unit: firstProd.unit,
            quantity: 1,
            unitPrice: unitCost,
            amount: unitCost
          }
        ]);
      }
      setCreateModalOpen(true);
      if (onClearInitialSupplierForDoc) onClearInitialSupplierForDoc();
    }
  }, [initialSupplierForDoc]);

  // Handle incoming customer filter from CustomerManager
  useEffect(() => {
    if (initialFilterCustomerId) {
      setSupplierFilter('ALL');
      setCustomerFilter(initialFilterCustomerId);
      if (onClearFilterCustomerId) onClearFilterCustomerId();
    }
  }, [initialFilterCustomerId]);

  // Handle incoming supplier filter from SupplierManager
  useEffect(() => {
    if (initialFilterSupplierId) {
      setCustomerFilter('ALL');
      setSupplierFilter(initialFilterSupplierId);
      if (onClearFilterSupplierId) onClearFilterSupplierId();
    }
  }, [initialFilterSupplierId]);

  // Handle incoming edit request from DeliveryStatusTracker / CustomerManager / SupplierManager
  useEffect(() => {
    if (initialDocumentToEdit) {
      handleOpenEditDoc(initialDocumentToEdit);
      if (onClearInitialDocumentToEdit) onClearInitialDocumentToEdit();
    }
  }, [initialDocumentToEdit]);

  // Close full-screen Create/Edit modal on Escape key
  useEffect(() => {
    if (!createModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCreateModalOpen(false);
        resetFormState();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [createModalOpen]);

  const handleAddItemRow = () => {
    if (safeProds.length === 0) {
      handleAddCustomItemRow();
      return;
    }
    const firstProd = safeProds[0];
    const price = docType === 'PURCHASE_ORDER' ? firstProd.costPrice : firstProd.sellingPrice;
    setSelectedItems(prev => [
      ...prev,
      {
        productId: firstProd.id,
        productCode: firstProd.code,
        productName: firstProd.name,
        unit: firstProd.unit,
        quantity: 1,
        unitPrice: price,
        amount: price
      }
    ]);
  };

  const handleAddCustomItemRow = () => {
    setSelectedItems(prev => [
      ...prev,
      {
        productId: '',
        productCode: `ITEM-${prev.length + 1}`,
        productName: '',
        unit: 'กก.',
        quantity: 1,
        unitPrice: 0,
        amount: 0
      }
    ]);
  };

  const handleItemProductChange = (index: number, prodId: string) => {
    if (!prodId) {
      setSelectedItems(prev => {
        const next = [...prev];
        next[index] = {
          ...next[index],
          productId: ''
        };
        return next;
      });
      return;
    }
    const prod = products.find(p => p.id === prodId);
    if (!prod) return;
    const price = docType === 'PURCHASE_ORDER' ? prod.costPrice : prod.sellingPrice;
    setSelectedItems(prev => {
      const next = [...prev];
      const existingQty = next[index]?.quantity || 1;
      next[index] = {
        productId: prod.id,
        productCode: prod.code,
        productName: prod.name,
        unit: prod.unit,
        quantity: existingQty,
        unitPrice: price,
        amount: Number((existingQty * price).toFixed(2))
      };
      return next;
    });
  };

  const handleItemQtyChange = (index: number, qty: number) => {
    setSelectedItems(prev => {
      const next = [...prev];
      const validQty = Math.max(1, qty);
      next[index] = {
        ...next[index],
        quantity: validQty,
        amount: Number((validQty * next[index].unitPrice).toFixed(2))
      };
      return next;
    });
  };

  const handleItemUnitPriceChange = (index: number, unitPrice: number) => {
    setSelectedItems(prev => {
      const next = [...prev];
      const validPrice = Math.max(0, Number.isFinite(unitPrice) ? unitPrice : 0);
      next[index] = {
        ...next[index],
        unitPrice: validPrice,
        amount: Number((next[index].quantity * validPrice).toFixed(2))
      };
      return next;
    });
  };

  const handleItemNameChange = (index: number, name: string) => {
    setSelectedItems(prev => {
      const next = [...prev];
      next[index] = {
        ...next[index],
        productName: name
      };
      return next;
    });
  };

  const handleItemCodeChange = (index: number, code: string) => {
    setSelectedItems(prev => {
      const next = [...prev];
      next[index] = {
        ...next[index],
        productCode: code
      };
      return next;
    });
  };

  const handleItemUnitChange = (index: number, unit: string) => {
    setSelectedItems(prev => {
      const next = [...prev];
      next[index] = {
        ...next[index],
        unit
      };
      return next;
    });
  };

  const handleRemoveItemRow = (index: number) => {
    setSelectedItems(prev => prev.filter((_, i) => i !== index));
  };

  const handleSelectCustomerDropdown = (custId: string) => {
    if (!custId) {
      setSelectedCustomerId('');
      setCustName('');
      setRecipientName('');
      setCustPhone('');
      setCustTaxId('');
      setCustAddress('');
      setNotes('');
      setSaveNewCustomerToCrm(true);
      return;
    }
    const found = safeCustomers.find(c => c.id === custId);
    if (found) {
      applyCustomerToForm(found);
    }
  };

  const handleSelectSupplierDropdown = (supId: string) => {
    if (!supId) {
      setSelectedSupplierId('');
      setCustName('');
      setRecipientName('');
      setCustPhone('');
      setCustTaxId('');
      setCustAddress('');
      setNotes('');
      setSaveNewSupplierToCrm(true);
      return;
    }
    const found = safeSuppliers.find(s => s.id === supId);
    if (found) {
      applySupplierToForm(found);
    }
  };

  // Duplicate / Convert an existing document to another type
  const handleDuplicateOrConvertDoc = (
    sourceDoc: DocumentInfo,
    targetType: 'QUOTATION' | 'DELIVERY_NOTE' | 'BILLING_NOTE' | 'RECEIPT' | 'PURCHASE_ORDER'
  ) => {
    setEditingDoc(null);
    setDocumentNoInput('');
    setIssuedDateInput(toDateInputValue(undefined, true));
    setDueDateInput(toDateInputValue(sourceDoc.dueDate, false));
    setIssuedByInput(currentUser.name || sourceDoc.issuedBy || '');
    setPaymentMethodInput(sourceDoc.paymentMethod || 'TRANSFER');
    setDeliveryStatusInput(targetType === 'RECEIPT' ? 'DELIVERED' : 'PREPARING');
    setDeliveryCompanyInputForm(sourceDoc.deliveryCompany || '');
    setTrackingNoInputForm(sourceDoc.trackingNo || '');
    setDeliveryRecipientSignedInput('');
    setDeliveredDateInput('');
    setDeliveryNoteConfirmInput('');
    setDiscountInput(Math.max(0, Number(sourceDoc.discount) || 0));
    setIncludeVat(Number(sourceDoc.tax) > 0);
    setDocType(targetType);
    const isSup = sourceDoc.partyType === 'SUPPLIER' || Boolean(sourceDoc.supplierId);
    setPartyType(isSup ? 'SUPPLIER' : 'CUSTOMER');
    setSelectedCustomerId(sourceDoc.customerId || '');
    setSelectedSupplierId(sourceDoc.supplierId || '');
    setCustName(sourceDoc.customerName);
    setRecipientName(sourceDoc.recipientName || sourceDoc.customerName);
    setCustPhone(sourceDoc.customerPhone || '');
    setCustTaxId(sourceDoc.customerTaxId || '');
    setCustAddress(sourceDoc.customerAddress || '');
    setShippingMethod(normalizeShippingMethod(sourceDoc.shippingMethod));
    setPoReferenceNo(sourceDoc.poReferenceNo || '');
    setNotes(sourceDoc.notes ? `อ้างอิงเอกสาร ${sourceDoc.documentNo} · ${sourceDoc.notes}` : `อ้างอิงเอกสาร ${sourceDoc.documentNo}`);
    setSaveNewCustomerToCrm(false);
    setSaveNewSupplierToCrm(false);

    const mappedItems = sourceDoc.items.map(item => {
      const matchedProd = safeProds.find(p => p.code === item.productCode) || safeProds[0];
      return {
        productId: matchedProd?.id || '',
        productCode: item.productCode,
        productName: item.productName,
        unit: item.unit,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        amount: item.amount
      };
    });
    setSelectedItems(mappedItems);
    setCreateModalOpen(true);
  };

  // Link PO OCR extracted data directly into Delivery Note creation form
  const handlePoOcrCreateDelivery = (poData: ParsedPoOcrResult) => {
    setEditingDoc(null);
    setDocumentNoInput('');
    setIssuedDateInput(toDateInputValue(undefined, true));
    setDueDateInput('');
    setIssuedByInput(currentUser.name || '');
    setPaymentMethodInput('TRANSFER');
    setDeliveryStatusInput('PREPARING');
    setDeliveryCompanyInputForm('');
    setTrackingNoInputForm('');
    setDeliveryRecipientSignedInput('');
    setDeliveredDateInput('');
    setDeliveryNoteConfirmInput('');
    setDiscountInput(0);
    setIncludeVat(true);
    setDocType('DELIVERY_NOTE');
    setPartyType('CUSTOMER');
    setSelectedSupplierId('');

    const nameNorm = (poData.customerName || '').trim().toLowerCase();
    const taxNorm = (poData.customerTaxId || '').replace(/\D/g, '');
    const matchedCustomer = safeCustomers.find(c => {
      const cTax = (c.taxId || '').replace(/\D/g, '');
      if (taxNorm && cTax && cTax === taxNorm) return true;
      return nameNorm !== '' && c.name.trim().toLowerCase() === nameNorm;
    });

    if (matchedCustomer) {
      setSelectedCustomerId(matchedCustomer.id);
      setSaveNewCustomerToCrm(false);
    } else {
      setSelectedCustomerId('');
      setSaveNewCustomerToCrm(true);
    }

    setCustName(poData.customerName || matchedCustomer?.name || '');
    setRecipientName(poData.recipientName || matchedCustomer?.recipientName || poData.customerName || '');
    setCustPhone(poData.customerPhone || matchedCustomer?.phone || '');
    setCustTaxId(poData.customerTaxId || matchedCustomer?.taxId || '');
    setCustAddress(poData.customerAddress || matchedCustomer?.address || '');
    setShippingMethod(normalizeShippingMethod(matchedCustomer?.defaultShippingMethod));
    setPoReferenceNo((poData.poNumber || '').trim());

    const poNoteParts: string[] = [];
    if (poData.poNumber) poNoteParts.push(`อ้างอิงใบ PO: ${poData.poNumber}`);
    if (poData.poDate) poNoteParts.push(`วันที่ PO: ${poData.poDate}`);
    if (poData.notes) poNoteParts.push(poData.notes);
    setNotes(poNoteParts.join(' · '));

    const mappedItems = (poData.items || []).map(item => ({
      productId: item.productId || '',
      productCode: item.productCode || 'PO-ITEM',
      productName: item.productName,
      unit: item.unit || 'หน่วย',
      quantity: Math.max(1, Number(item.quantity) || 1),
      unitPrice: Number(item.unitPrice) || 0,
      amount: Number(item.amount) || Math.max(1, Number(item.quantity) || 1) * (Number(item.unitPrice) || 0)
    }));
    setSelectedItems(mappedItems);
    setPoOcrModalOpen(false);
    setCreateModalOpen(true);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!custName.trim() || selectedItems.length === 0) return;

    let linkedCustId = partyType === 'CUSTOMER' ? selectedCustomerId || undefined : undefined;
    let linkedSupId = partyType === 'SUPPLIER' ? selectedSupplierId || undefined : undefined;

    if (partyType === 'CUSTOMER') {
      if (!linkedCustId) {
        const existingByName = safeCustomers.find(
          c => c.name.trim().toLowerCase() === custName.trim().toLowerCase()
        );
        if (existingByName) {
          linkedCustId = existingByName.id;
        } else if (saveNewCustomerToCrm && onAddCustomer) {
          const created = onAddCustomer({
            name: custName.trim(),
            recipientName: recipientName.trim() || custName.trim(),
            customerType: 'B2B_HORECA',
            defaultShippingMethod: shippingMethod,
            phone: custPhone.trim() || undefined,
            taxId: custTaxId.trim() || undefined,
            address: custAddress.trim() || undefined,
            notes: notes.trim() || undefined
          });
          if (created && typeof created === 'object' && 'id' in created) {
            linkedCustId = created.id;
          }
        }
      }
    } else {
      if (!linkedSupId) {
        const existingByName = safeSuppliers.find(
          s => s.name.trim().toLowerCase() === custName.trim().toLowerCase()
        );
        if (existingByName) {
          linkedSupId = existingByName.id;
        } else if (saveNewSupplierToCrm && onAddSupplier) {
          const created = onAddSupplier({
            name: custName.trim(),
            contactName: recipientName.trim() || custName.trim(),
            supplierType: 'FARM_GAP',
            defaultShippingMethod: shippingMethod,
            phone: custPhone.trim() || undefined,
            taxId: custTaxId.trim() || undefined,
            shippingAddress: custAddress.trim() || 'ขอนแก่น',
            notes: notes.trim() || undefined
          });
          if (created && typeof created === 'object' && 'id' in created) {
            linkedSupId = created.id;
          }
        }
      }
    }

    const sanitizedItems = selectedItems.map((item, idx) => {
      const qty = Math.max(1, Number(item.quantity) || 1);
      const price = Math.max(0, Number(item.unitPrice) || 0);
      return {
        productCode: item.productCode.trim() || `ITEM-${idx + 1}`,
        productName: item.productName.trim() || 'รายการสินค้า',
        unit: item.unit.trim() || 'หน่วย',
        quantity: qty,
        unitPrice: price,
        amount: Number((qty * price).toFixed(2))
      };
    });

    const subtotal = Number(sanitizedItems.reduce((acc, i) => acc + i.amount, 0).toFixed(2));
    const discount = Math.max(0, Math.min(subtotal, Number(discountInput) || 0));
    const taxableAmount = Math.max(0, subtotal - discount);
    const tax = includeVat ? Number((taxableAmount * 0.07).toFixed(2)) : 0;
    const totalAmount = Number((taxableAmount + tax).toFixed(2));

    const resolvedIssuedAt = issuedDateInput
      ? buildIsoFromDateInput(issuedDateInput, editingDoc?.issuedAt)
      : new Date().toISOString();

    const resolvedDueDate = dueDateInput ? buildIsoFromDateInput(dueDateInput, editingDoc?.dueDate) : undefined;

    const resolvedDeliveredAt = deliveredDateInput
      ? buildIsoFromDateInput(deliveredDateInput, editingDoc?.deliveredAt)
      : deliveryStatusInput === 'DELIVERED'
      ? editingDoc?.deliveredAt || new Date().toISOString()
      : undefined;

    const resolvedPaymentMethod = paymentMethodInput || undefined;
    const resolvedIssuedBy = issuedByInput.trim() || currentUser.name;

    if (editingDoc && onUpdateDocument) {
      const updatedDocument: DocumentInfo = {
        ...editingDoc,
        documentNo: documentNoInput.trim() || editingDoc.documentNo,
        type: docType,
        partyType,
        customerId: linkedCustId,
        supplierId: linkedSupId,
        customerName: custName.trim(),
        customerAddress: custAddress.trim() || undefined,
        customerPhone: custPhone.trim() || undefined,
        customerTaxId: custTaxId.trim() || undefined,
        recipientName: recipientName.trim() || custName.trim(),
        poReferenceNo: poReferenceNo.trim() || undefined,
        shippingMethod,
        items: sanitizedItems,
        subtotal,
        tax,
        discount,
        totalAmount,
        paymentMethod: resolvedPaymentMethod,
        deliveryStatus: deliveryStatusInput,
        deliveryCompany: deliveryCompanyInputForm.trim() || undefined,
        trackingNo: trackingNoInputForm.trim() || undefined,
        deliveryRecipientSigned: deliveryRecipientSignedInput.trim() || undefined,
        deliveredAt: resolvedDeliveredAt,
        deliveredBy:
          deliveryStatusInput === 'DELIVERED'
            ? editingDoc.deliveredBy || currentUser.name
            : undefined,
        deliveryNoteConfirm: deliveryNoteConfirmInput.trim() || undefined,
        notes: notes.trim() || undefined,
        issuedBy: resolvedIssuedBy,
        issuedAt: resolvedIssuedAt,
        dueDate: resolvedDueDate
      };
      onUpdateDocument(updatedDocument);
      setCreateModalOpen(false);
      resetFormState();
      return;
    }

    const prefix =
      docType === 'QUOTATION'
        ? 'QT'
        : docType === 'DELIVERY_NOTE'
        ? 'DO'
        : docType === 'BILLING_NOTE'
        ? 'INV'
        : docType === 'PURCHASE_ORDER'
        ? 'PO'
        : 'REC';
    const docNo =
      documentNoInput.trim() ||
      `${prefix}-${new Date().toISOString().slice(0, 7).replace('-', '')}-${Math.floor(100 + Math.random() * 900)}`;

    const initialDeliveryStatus = deliveryStatusInput || (docType === 'RECEIPT' ? 'DELIVERED' : 'PREPARING');

    onCreateDocument({
      id: `doc-${Date.now()}`,
      documentNo: docNo,
      type: docType,
      partyType,
      customerId: linkedCustId,
      supplierId: linkedSupId,
      customerName: custName.trim(),
      customerAddress: custAddress.trim() || undefined,
      customerPhone: custPhone.trim() || undefined,
      customerTaxId: custTaxId.trim() || undefined,
      recipientName: recipientName.trim() || custName.trim(),
      poReferenceNo: poReferenceNo.trim() || undefined,
      shippingMethod: shippingMethod,
      items: sanitizedItems,
      subtotal,
      tax,
      discount,
      totalAmount,
      paymentMethod: resolvedPaymentMethod,
      deliveryStatus: initialDeliveryStatus,
      deliveryCompany: deliveryCompanyInputForm.trim() || undefined,
      trackingNo: trackingNoInputForm.trim() || undefined,
      deliveryRecipientSigned: deliveryRecipientSignedInput.trim() || undefined,
      deliveredAt: resolvedDeliveredAt,
      deliveredBy: initialDeliveryStatus === 'DELIVERED' ? currentUser.name : undefined,
      deliveryNoteConfirm: deliveryNoteConfirmInput.trim() || undefined,
      notes: notes.trim() || undefined,
      issuedBy: resolvedIssuedBy,
      issuedAt: resolvedIssuedAt,
      dueDate: resolvedDueDate
    });

    setCreateModalOpen(false);
    resetFormState();
  };

  const handleExportDocument = async (doc: DocumentInfo, format: 'png' | 'pdf') => {
    if (exportingState) return;
    setExportingState({ docId: doc.id, format });
    try {
      const options = {
        ensureMounted: () => {
          setPreviewDoc(doc);
        }
      };
      if (format === 'png') {
        await exportDocumentToPng(doc, options);
      } else {
        await exportDocumentToPdf(doc, options);
      }
    } finally {
      setExportingState(null);
    }
  };

  const handleShareDocument = async (doc: DocumentInfo) => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `เอกสาร ${doc.documentNo} - ${doc.customerName}`,
          text: `เอกสารการค้า เลขที่ ${doc.documentNo} ยอดรวม ฿${doc.totalAmount.toLocaleString()}`,
          url: window.location.href
        });
      } catch (err) {
        // Share cancelled
      }
    }
  };

  const filteredDocs = safeDocs.filter(d => {
    const term = searchTerm.toLowerCase();
    const matchesSearch =
      d.documentNo.toLowerCase().includes(term) ||
      d.customerName.toLowerCase().includes(term) ||
      (d.recipientName && d.recipientName.toLowerCase().includes(term));
    const matchesType = typeFilter === 'ALL' || d.type === typeFilter;

    let matchesCustomer = true;
    if (customerFilter !== 'ALL') {
      const selectedCust = safeCustomers.find(c => c.id === customerFilter);
      matchesCustomer = Boolean(
        d.customerId === customerFilter ||
          (selectedCust &&
            d.customerName.trim().toLowerCase() === selectedCust.name.trim().toLowerCase())
      );
    }

    let matchesSupplier = true;
    if (supplierFilter !== 'ALL') {
      const selectedSup = safeSuppliers.find(s => s.id === supplierFilter);
      matchesSupplier = Boolean(
        d.supplierId === supplierFilter ||
          (selectedSup &&
            d.customerName.trim().toLowerCase() === selectedSup.name.trim().toLowerCase())
      );
    }

    return matchesSearch && matchesType && matchesCustomer && matchesSupplier;
  });

  const getDocTypeLabelTH = (type: DocumentInfo['type']) => {
    switch (type) {
      case 'QUOTATION':
        return 'ใบเสนอราคา';
      case 'DELIVERY_NOTE':
        return 'ใบส่งของ';
      case 'BILLING_NOTE':
        return 'ใบแจ้งหนี้ / ใบวางบิล';
      case 'PURCHASE_ORDER':
        return 'ใบสั่งซื้อ/รับสินค้า (Supplier)';
      case 'RECEIPT':
        return 'ใบเสร็จรับเงิน';
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Controls Header */}
      <div className="bg-white p-4 rounded-2xl border border-[#E6E2D6] space-y-3">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-2.5">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 flex-1 flex-wrap">
            {/* Search Box */}
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search className="w-4 h-4 text-[#8B5E34] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="ค้นหาเลขที่เอกสาร, ลูกค้า, Supplier..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-xs bg-[#F7F5EF] border border-[#E6E2D6] rounded-xl focus:outline-none focus:border-[#5A8F3E] text-[#23311D]"
              />
            </div>

            {/* Filter by Linked Customer */}
            <div className="relative sm:w-52">
              <Users className="w-3.5 h-3.5 text-[#5A8F3E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                value={customerFilter}
                onChange={e => {
                  setCustomerFilter(e.target.value);
                  if (e.target.value !== 'ALL') setSupplierFilter('ALL');
                }}
                className="w-full pl-8 pr-3 py-2 text-xs bg-[#F7F5EF] border border-[#E6E2D6] rounded-xl font-medium text-[#23311D] focus:outline-none focus:border-[#5A8F3E]"
              >
                <option value="ALL">ลูกค้า / ผู้รับสินค้าทั้งหมด ({safeCustomers.length})</option>
                {safeCustomers.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Filter by Linked Supplier */}
            <div className="relative sm:w-52">
              <Factory className="w-3.5 h-3.5 text-[#8B5E34] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                value={supplierFilter}
                onChange={e => {
                  setSupplierFilter(e.target.value);
                  if (e.target.value !== 'ALL') setCustomerFilter('ALL');
                }}
                className="w-full pl-8 pr-3 py-2 text-xs bg-[#F7F5EF] border border-[#E6E2D6] rounded-xl font-medium text-[#23311D] focus:outline-none focus:border-[#5A8F3E]"
              >
                <option value="ALL">ผู้จัดส่งสินค้า Supplier ({safeSuppliers.length})</option>
                {safeSuppliers.map(s => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            {(customerFilter !== 'ALL' || supplierFilter !== 'ALL') && (
              <button
                onClick={() => {
                  setCustomerFilter('ALL');
                  setSupplierFilter('ALL');
                }}
                className="px-2.5 py-2 text-xs text-[#8B5E34] hover:text-[#23311D] bg-[#F7F5EF] rounded-xl border border-[#E6E2D6]"
              >
                ล้างตัวกรอง
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 justify-end">
            {onNavigateToCustomers && (
              <button
                onClick={onNavigateToCustomers}
                className="flex items-center gap-1.5 px-3 py-2 border border-[#E6E2D6] bg-[#F7F5EF] text-[#263E1A] hover:bg-[#EFECE2] rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0"
              >
                <Users className="w-3.5 h-3.5 text-[#5A8F3E]" />
                <span>ลูกค้า ({safeCustomers.length})</span>
              </button>
            )}

            {onNavigateToSuppliers && (
              <button
                onClick={onNavigateToSuppliers}
                className="flex items-center gap-1.5 px-3 py-2 border border-[#E6E2D6] bg-[#F7F5EF] text-[#263E1A] hover:bg-[#EFECE2] rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0"
              >
                <Factory className="w-3.5 h-3.5 text-[#8B5E34]" />
                <span>Supplier ({safeSuppliers.length})</span>
              </button>
            )}

            <button
              onClick={() => exportDocumentsToExcel(documents)}
              className="flex items-center gap-1.5 px-3 py-2 border border-[#E6E2D6] text-[#23311D] hover:bg-[#F7F5EF] rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-[#5A8F3E]" />
              <span>Excel</span>
            </button>

            <button
              onClick={() => setPoOcrModalOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-[#263E1A] hover:bg-[#1a2c11] text-white rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <ScanText className="w-4 h-4 text-[#F2C94C]" />
              <span>อ่านใบ PO (OCR) → ใบส่งของ</span>
            </button>

            <button
              onClick={() => {
                resetFormState();
                setCreateModalOpen(true);
                handleAddItemRow();
              }}
              className="flex items-center gap-1.5 px-4 py-2 bg-[#5A8F3E] hover:bg-[#436E2C] text-white rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>ออกเอกสารการค้าใหม่</span>
            </button>
          </div>
        </div>

        {/* Document Type Segmented Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs border-t border-[#E6E2D6] pt-3">
          <button
            onClick={() => setTypeFilter('ALL')}
            className={`px-3 py-1.5 rounded-lg font-medium whitespace-nowrap shrink-0 transition-colors ${
              typeFilter === 'ALL'
                ? 'bg-[#5A8F3E] text-white'
                : 'bg-[#F7F5EF] text-[#6B665B] hover:text-[#23311D]'
            }`}
          >
            ทั้งหมด ({documents.length})
          </button>
          <button
            onClick={() => setTypeFilter('QUOTATION')}
            className={`px-3 py-1.5 rounded-lg font-medium whitespace-nowrap shrink-0 transition-colors ${
              typeFilter === 'QUOTATION'
                ? 'bg-[#5A8F3E] text-white'
                : 'bg-[#F7F5EF] text-[#6B665B] hover:text-[#23311D]'
            }`}
          >
            ใบเสนอราคา (QT)
          </button>
          <button
            onClick={() => setTypeFilter('DELIVERY_NOTE')}
            className={`px-3 py-1.5 rounded-lg font-medium whitespace-nowrap shrink-0 transition-colors ${
              typeFilter === 'DELIVERY_NOTE'
                ? 'bg-[#5A8F3E] text-white'
                : 'bg-[#F7F5EF] text-[#6B665B] hover:text-[#23311D]'
            }`}
          >
            ใบส่งของ (Delivery)
          </button>
          <button
            onClick={() => setTypeFilter('BILLING_NOTE')}
            className={`px-3 py-1.5 rounded-lg font-medium whitespace-nowrap shrink-0 transition-colors ${
              typeFilter === 'BILLING_NOTE'
                ? 'bg-[#5A8F3E] text-white'
                : 'bg-[#F7F5EF] text-[#6B665B] hover:text-[#23311D]'
            }`}
          >
            ใบแจ้งหนี้ / ใบวางบิล (INV)
          </button>
          <button
            onClick={() => setTypeFilter('RECEIPT')}
            className={`px-3 py-1.5 rounded-lg font-medium whitespace-nowrap shrink-0 transition-colors ${
              typeFilter === 'RECEIPT'
                ? 'bg-[#5A8F3E] text-white'
                : 'bg-[#F7F5EF] text-[#6B665B] hover:text-[#23311D]'
            }`}
          >
            ใบเสร็จรับเงิน (Receipt)
          </button>
          <button
            onClick={() => setTypeFilter('PURCHASE_ORDER')}
            className={`px-3 py-1.5 rounded-lg font-medium whitespace-nowrap shrink-0 transition-colors ${
              typeFilter === 'PURCHASE_ORDER'
                ? 'bg-[#5A8F3E] text-white'
                : 'bg-[#F7F5EF] text-[#6B665B] hover:text-[#23311D]'
            }`}
          >
            ใบสั่งซื้อ/รับสินค้า Supplier (PO)
          </button>
        </div>
      </div>

      {/* Documents List Table */}
      <div className="bg-white rounded-2xl border border-[#E6E2D6] overflow-x-auto">
        {filteredDocs.length === 0 ? (
          <div className="p-10 text-center text-[#8B5E34] space-y-2">
            <FileText className="w-9 h-9 mx-auto text-[#8B5E34]/50" />
            <p className="font-semibold text-[#263E1A] text-sm">ไม่พบเอกสารการค้าในระบบ</p>
            <p className="text-xs text-[#6B665B]">กดปุ่มออกเอกสารการค้าใหม่เพื่อสร้างใบเสนอราคา ใบส่งของ ใบแจ้งหนี้ ใบเสร็จรับเงิน หรือใบสั่งซื้อ Supplier</p>
          </div>
        ) : (
          <table className="w-full text-xs text-left border-collapse">
            <thead className="bg-[#FAF8F3] border-b border-[#E6E2D6]">
              <tr className="text-[#8B5E34] font-semibold">
                <th className="px-4 py-3">เลขที่เอกสาร</th>
                <th className="px-4 py-3">ประเภท</th>
                <th className="px-4 py-3">ลูกค้า / ผู้จัดส่งสินค้า (เชื่อมโยง CRM)</th>
                <th className="px-4 py-3">วันที่ออก</th>
                <th className="px-4 py-3 text-right">ยอดสุทธิ</th>
                <th className="px-4 py-3 text-center">สถานะจัดส่ง</th>
                <th className="px-4 py-3 text-right">จัดการ / ออกบิลต่อเนื่อง</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E2D6]">
              {filteredDocs.map(doc => {
                const isDelivered = doc.deliveryStatus === 'DELIVERED';
                const isInTransit = doc.deliveryStatus === 'IN_TRANSIT';
                const linkedSup = safeSuppliers.find(
                  s =>
                    s.id === doc.supplierId ||
                    (doc.partyType === 'SUPPLIER' &&
                      s.name.trim().toLowerCase() === doc.customerName.trim().toLowerCase())
                );
                const linkedCust = !linkedSup
                  ? safeCustomers.find(
                      c =>
                        c.id === doc.customerId ||
                        c.name.trim().toLowerCase() === doc.customerName.trim().toLowerCase()
                    )
                  : undefined;

                return (
                  <tr key={doc.id} className="hover:bg-[#FAF8F3] transition-colors">
                    <td className="px-4 py-3 font-mono font-semibold text-[#263E1A] tabular-nums whitespace-nowrap">
                      <div>{doc.documentNo}</div>
                      {doc.poReferenceNo && (
                        <div className="text-[10px] font-normal text-[#8B5E34]">
                          PO: {doc.poReferenceNo}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-[#8B5E34] font-medium whitespace-nowrap">
                      {getDocTypeLabelTH(doc.type)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <p className="font-semibold text-[#23311D] text-xs">{doc.customerName}</p>
                        {linkedSup && (
                          <button
                            onClick={() => {
                              setCustomerFilter('ALL');
                              setSupplierFilter(linkedSup.id);
                            }}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FAF8F3] hover:bg-[#EFECE2] text-[#8B5E34] border border-[#E6E2D6] text-[10px] font-medium"
                            title="คลิกเพื่อดูเอกสารทั้งหมดของ Supplier รายนี้"
                          >
                            <Factory className="w-3 h-3" />
                            <span>เชื่อมโยง Supplier</span>
                          </button>
                        )}
                        {linkedCust && (
                          <button
                            onClick={() => {
                              setSupplierFilter('ALL');
                              setCustomerFilter(linkedCust.id);
                            }}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#F7F5EF] hover:bg-[#EFECE2] text-[#5A8F3E] border border-[#E6E2D6] text-[10px] font-medium"
                            title="คลิกเพื่อดูเอกสารทั้งหมดของลูกค้ารายนี้"
                          >
                            <UserCheck className="w-3 h-3" />
                            <span>เชื่อมโยงลูกค้า</span>
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[#6B665B] mt-0.5">
                        {doc.recipientName && (
                          <span>
                            {linkedSup || doc.partyType === 'SUPPLIER' ? 'ผู้ติดต่อ:' : 'ผู้รับสินค้า:'} {doc.recipientName}
                          </span>
                        )}
                        {doc.customerPhone && <span className="font-mono">โทร: {doc.customerPhone}</span>}
                        {doc.shippingMethod && <span className="text-[#8B5E34]">({formatShippingMethod(doc.shippingMethod)})</span>}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[#6B665B] font-mono tabular-nums whitespace-nowrap">
                      {new Date(doc.issuedAt).toLocaleDateString('th-TH')}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-[#5A8F3E] text-xs tabular-nums whitespace-nowrap">
                      ฿{doc.totalAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </td>
                    <td className="px-4 py-3 text-center whitespace-nowrap">
                      <button
                        onClick={() => {
                          setStatusUpdateDoc(doc);
                          setNewStatus(doc.deliveryStatus);
                          setTrackingNoInput(doc.trackingNo || '');
                          setDeliveryCompanyInput(doc.deliveryCompany || 'KAEN GREEN Cold Chain');
                        }}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-[#F7F5EF] hover:bg-[#EFECE2] border border-[#E6E2D6] text-[#263E1A] transition-colors"
                      >
                        <Truck className="w-3.5 h-3.5 text-[#5A8F3E]" />
                        <span>
                          {isDelivered ? 'จัดส่งสำเร็จ' : isInTransit ? 'กำลังจัดส่ง' : 'กำลังเตรียมสินค้า'}
                        </span>
                      </button>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => setPreviewDoc(doc)}
                          className="px-2.5 py-1.5 text-xs font-medium text-[#263E1A] bg-[#F7F5EF] hover:bg-[#EFECE2] rounded-lg inline-flex items-center gap-1 border border-[#E6E2D6]"
                          title="ดูและพิมพ์เอกสาร"
                        >
                          <Eye className="w-3.5 h-3.5 text-[#5A8F3E]" />
                          <span>ดูเอกสาร</span>
                        </button>

                        {onUpdateDocument && canEditDocument(doc) && (
                          <button
                            onClick={() => handleOpenEditDoc(doc)}
                            className="px-2.5 py-1.5 text-xs font-medium text-[#8B5E34] bg-[#FAF8F3] hover:bg-[#EFECE2] rounded-lg inline-flex items-center gap-1 border border-[#E6E2D6]"
                            title="แก้ไขรายละเอียดและรายการสินค้าในเอกสารนี้"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>แก้ไข</span>
                          </button>
                        )}

                        {doc.type !== 'RECEIPT' && (
                          <button
                            onClick={() =>
                              handleDuplicateOrConvertDoc(
                                doc,
                                doc.type === 'QUOTATION'
                                  ? 'DELIVERY_NOTE'
                                  : doc.type === 'DELIVERY_NOTE' || doc.type === 'PURCHASE_ORDER'
                                  ? 'BILLING_NOTE'
                                  : 'RECEIPT'
                              )
                            }
                            className="px-2.5 py-1.5 text-xs font-medium text-[#5A8F3E] bg-[#F7F5EF] hover:bg-[#EFECE2] rounded-lg inline-flex items-center gap-1 border border-[#E6E2D6]"
                          >
                            <CopyPlus className="w-3.5 h-3.5" />
                            <span>
                              {doc.type === 'QUOTATION'
                                ? 'ออกใบส่งของ'
                                : doc.type === 'BILLING_NOTE'
                                ? 'ออกใบเสร็จ'
                                : 'ออกใบแจ้งหนี้'}
                            </span>
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={exportingState !== null}
                          onClick={() => handleExportDocument(doc, 'png')}
                          className="p-1.5 text-[#5A8F3E] hover:text-[#263E1A] hover:bg-[#F7F5EF] disabled:opacity-50 rounded-lg"
                          title="ดาวน์โหลดเอกสาร A4 (PNG)"
                        >
                          {exportingState?.docId === doc.id && exportingState.format === 'png' ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <ImageIcon className="w-4 h-4" />
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={exportingState !== null}
                          onClick={() => handleExportDocument(doc, 'pdf')}
                          className="p-1.5 text-[#8B5E34] hover:text-[#263E1A] hover:bg-[#F7F5EF] disabled:opacity-50 rounded-lg"
                          title="ดาวน์โหลดเอกสาร A4 (PDF)"
                        >
                          {exportingState?.docId === doc.id && exportingState.format === 'pdf' ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <FileDown className="w-4 h-4" />
                          )}
                        </button>
                        <button
                          onClick={() => handleShareDocument(doc)}
                          className="p-1.5 text-[#6B665B] hover:text-[#263E1A] hover:bg-[#F7F5EF] rounded-lg"
                          title="แชร์เอกสาร"
                        >
                          <Share2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Full-Screen Portal Create / Edit Commercial Document Modal (Zero Edge Clipping) */}
      {createModalOpen &&
        (() => {
          const liveSubtotal = Number(selectedItems.reduce((acc, i) => acc + i.amount, 0).toFixed(2));
          const liveDiscount = Math.max(0, Math.min(liveSubtotal, Number(discountInput) || 0));
          const liveTaxable = Math.max(0, liveSubtotal - liveDiscount);
          const liveTax = includeVat ? Number((liveTaxable * 0.07).toFixed(2)) : 0;
          const liveTotal = Number((liveTaxable + liveTax).toFixed(2));

          const editorModal = (
            <div
              className="fixed inset-0 z-[100] w-screen h-[100dvh] bg-[#23311D]/80 backdrop-blur-sm p-0 sm:p-3 flex items-center justify-center overflow-hidden"
              role="dialog"
              aria-modal="true"
              aria-label={editingDoc ? `แก้ไขเอกสาร ${editingDoc.documentNo}` : 'ออกเอกสารการค้าใหม่'}
            >
              <form
                onSubmit={handleCreateSubmit}
                className="bg-white w-full h-full sm:h-[calc(100dvh-1.5rem)] sm:max-w-6xl sm:rounded-2xl border border-[#E6E2D6] shadow-2xl flex flex-col overflow-hidden text-xs"
              >
                {/* Sticky Header */}
                <div className="shrink-0 bg-[#FAF8F3] border-b border-[#E6E2D6] px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {editingDoc ? (
                      <Edit3 className="w-5 h-5 text-[#8B5E34] shrink-0" />
                    ) : (
                      <FileText className="w-5 h-5 text-[#5A8F3E] shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-bold text-[#263E1A] text-sm sm:text-base truncate">
                          {editingDoc
                            ? `แก้ไขเอกสารการค้า (${editingDoc.documentNo})`
                            : 'ออกเอกสารการค้า KAEN GREEN ใหม่'}
                        </h3>
                        <span className="text-[11px] font-semibold text-[#5A8F3E] bg-white border border-[#E6E2D6] px-2 py-0.5 rounded-md">
                          {getDocTypeLabelTH(docType)}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#6B665B] hidden sm:block">
                        แก้ไขได้ครบทุกหมวดหมู่เอกสาร ทั้งวันที่ รายละเอียดลูกค้า/Supplier การชำระเงิน การจัดส่ง รายการสินค้า และ VAT 7%
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setCreateModalOpen(false);
                      resetFormState();
                    }}
                    className="p-2 text-[#8B5E34] hover:text-[#23311D] hover:bg-white rounded-xl border border-transparent hover:border-[#E6E2D6] shrink-0"
                    title="ปิดหน้าต่าง (Esc)"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Scrollable Body */}
                <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-5">
                  {/* Section 1: Category & Document Dates / Core Details */}
                  <div className="bg-[#FAF8F3] p-4 rounded-xl border border-[#E6E2D6] space-y-4">
                    <div>
                      <label className="font-bold text-[#263E1A] flex items-center gap-1.5 mb-2">
                        <Calendar className="w-4 h-4 text-[#5A8F3E]" />
                        <span>1. หมวดหมู่เอกสาร เลขที่เอกสาร และวันที่ทั้งหมด</span>
                      </label>
                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                        <button
                          type="button"
                          onClick={() => setDocType('QUOTATION')}
                          className={`p-2 rounded-xl border font-medium text-center transition-colors ${
                            docType === 'QUOTATION'
                              ? 'bg-[#5A8F3E] text-white border-[#5A8F3E]'
                              : 'bg-white text-[#23311D] border-[#E6E2D6] hover:bg-[#F7F5EF]'
                          }`}
                        >
                          ใบเสนอราคา (QT)
                        </button>
                        <button
                          type="button"
                          onClick={() => setDocType('DELIVERY_NOTE')}
                          className={`p-2 rounded-xl border font-medium text-center transition-colors ${
                            docType === 'DELIVERY_NOTE'
                              ? 'bg-[#5A8F3E] text-white border-[#5A8F3E]'
                              : 'bg-white text-[#23311D] border-[#E6E2D6] hover:bg-[#F7F5EF]'
                          }`}
                        >
                          ใบส่งของ (DO)
                        </button>
                        <button
                          type="button"
                          onClick={() => setDocType('BILLING_NOTE')}
                          className={`p-2 rounded-xl border font-medium text-center transition-colors ${
                            docType === 'BILLING_NOTE'
                              ? 'bg-[#5A8F3E] text-white border-[#5A8F3E]'
                              : 'bg-white text-[#23311D] border-[#E6E2D6] hover:bg-[#F7F5EF]'
                          }`}
                        >
                          ใบแจ้งหนี้ / วางบิล (INV)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDocType('RECEIPT');
                            if (!editingDoc) setDeliveryStatusInput('DELIVERED');
                          }}
                          className={`p-2 rounded-xl border font-medium text-center transition-colors ${
                            docType === 'RECEIPT'
                              ? 'bg-[#5A8F3E] text-white border-[#5A8F3E]'
                              : 'bg-white text-[#23311D] border-[#E6E2D6] hover:bg-[#F7F5EF]'
                          }`}
                        >
                          ใบเสร็จรับเงิน (REC)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDocType('PURCHASE_ORDER');
                            setPartyType('SUPPLIER');
                          }}
                          className={`p-2 rounded-xl border font-medium text-center transition-colors ${
                            docType === 'PURCHASE_ORDER'
                              ? 'bg-[#5A8F3E] text-white border-[#5A8F3E]'
                              : 'bg-white text-[#23311D] border-[#E6E2D6] hover:bg-[#F7F5EF]'
                          }`}
                        >
                          ใบสั่งซื้อ Supplier (PO)
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                      <div>
                        <label className="font-semibold text-[#23311D] block mb-1">
                          เลขที่เอกสาร {editingDoc ? '*' : '(เว้นว่างรันอัตโนมัติ)'}
                        </label>
                        <input
                          type="text"
                          required={Boolean(editingDoc)}
                          placeholder="เช่น DO-202612-101"
                          value={documentNoInput}
                          onChange={e => setDocumentNoInput(e.target.value)}
                          className="w-full p-2 bg-white border border-[#E6E2D6] rounded-lg font-mono focus:outline-none focus:border-[#5A8F3E]"
                        />
                      </div>

                      <div>
                        <label className="font-semibold text-[#23311D] block mb-1">วันที่ออกเอกสาร *</label>
                        <input
                          type="date"
                          required
                          value={issuedDateInput}
                          onChange={e => setIssuedDateInput(e.target.value)}
                          className="w-full p-2 bg-white border border-[#E6E2D6] rounded-lg font-mono focus:outline-none focus:border-[#5A8F3E]"
                        />
                      </div>

                      <div>
                        <label className="font-semibold text-[#23311D] block mb-1">
                          {docType === 'QUOTATION'
                            ? 'วันหมดอายุยืนราคา'
                            : docType === 'PURCHASE_ORDER' || docType === 'DELIVERY_NOTE'
                            ? 'วันกำหนดส่งมอบ'
                            : 'วันครบกำหนดชำระ'}
                        </label>
                        <input
                          type="date"
                          value={dueDateInput}
                          onChange={e => setDueDateInput(e.target.value)}
                          className="w-full p-2 bg-white border border-[#E6E2D6] rounded-lg font-mono focus:outline-none focus:border-[#5A8F3E]"
                        />
                      </div>

                      <div>
                        <label className="font-semibold text-[#23311D] block mb-1">ผู้ออกเอกสาร / ผู้จัดทำ</label>
                        <input
                          type="text"
                          placeholder={currentUser.name}
                          value={issuedByInput}
                          onChange={e => setIssuedByInput(e.target.value)}
                          className="w-full p-2 bg-white border border-[#E6E2D6] rounded-lg focus:outline-none focus:border-[#5A8F3E]"
                        />
                      </div>

                      <div>
                        <label className="font-semibold text-[#23311D] block mb-1">เลขที่ใบ PO อ้างอิง</label>
                        <input
                          type="text"
                          placeholder="เช่น PO-2026-0088"
                          value={poReferenceNo}
                          onChange={e => setPoReferenceNo(e.target.value)}
                          className="w-full p-2 bg-white border border-[#E6E2D6] rounded-lg font-mono focus:outline-none focus:border-[#5A8F3E]"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Section 2: Party Selector (Customer OR Supplier) */}
                  <div className="bg-[#FAF8F3] p-4 rounded-xl border border-[#E6E2D6] space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <label className="font-bold text-[#263E1A] flex items-center gap-1.5">
                        {partyType === 'SUPPLIER' ? (
                          <Factory className="w-4 h-4 text-[#8B5E34]" />
                        ) : (
                          <Building2 className="w-4 h-4 text-[#5A8F3E]" />
                        )}
                        <span>2. ข้อมูลลูกค้า / ผู้รับสินค้า หรือ ผู้จัดส่งสินค้า (Supplier)</span>
                      </label>

                      <div className="flex bg-white p-0.5 rounded-lg border border-[#E6E2D6] self-start sm:self-auto">
                        <button
                          type="button"
                          onClick={() => {
                            setPartyType('CUSTOMER');
                            setSelectedSupplierId('');
                          }}
                          className={`px-3 py-1 rounded-md font-medium transition-colors ${
                            partyType === 'CUSTOMER' ? 'bg-[#5A8F3E] text-white' : 'text-[#6B665B]'
                          }`}
                        >
                          ลูกค้า / ผู้รับสินค้า
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPartyType('SUPPLIER');
                            setSelectedCustomerId('');
                          }}
                          className={`px-3 py-1 rounded-md font-medium transition-colors ${
                            partyType === 'SUPPLIER' ? 'bg-[#8B5E34] text-white' : 'text-[#6B665B]'
                          }`}
                        >
                          ผู้จัดส่งสินค้า (Supplier)
                        </button>
                      </div>
                    </div>

                    {partyType === 'CUSTOMER' ? (
                      <select
                        value={selectedCustomerId}
                        onChange={e => handleSelectCustomerDropdown(e.target.value)}
                        className="w-full p-2.5 bg-white border border-[#5A8F3E] rounded-xl font-medium text-[#23311D] focus:outline-none"
                      >
                        <option value="">-- กรอกข้อมูลลูกค้าเอง หรือ เลือกจากรายชื่อลูกค้าในระบบ ({safeCustomers.length} ราย) --</option>
                        {safeCustomers.map(c => (
                          <option key={c.id} value={c.id}>
                            {c.name} {c.recipientName ? `· ผู้รับสินค้า: ${c.recipientName}` : ''} {c.phone ? `(${c.phone})` : ''}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <select
                        value={selectedSupplierId}
                        onChange={e => handleSelectSupplierDropdown(e.target.value)}
                        className="w-full p-2.5 bg-white border border-[#8B5E34] rounded-xl font-medium text-[#23311D] focus:outline-none"
                      >
                        <option value="">-- กรอกผู้จัดส่งเอง หรือ เลือกจากรายชื่อ Supplier ({safeSuppliers.length} ราย) --</option>
                        {safeSuppliers.map(s => (
                          <option key={s.id} value={s.id}>
                            {s.name} {s.contactName ? `· ผู้ติดต่อ: ${s.contactName}` : ''} {s.phone ? `(${s.phone})` : ''}
                          </option>
                        ))}
                      </select>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
                      <div>
                        <label className="font-semibold text-[#23311D] block mb-1">
                          {partyType === 'SUPPLIER'
                            ? 'ชื่อผู้จัดส่ง / ฟาร์ม / บริษัท (Supplier) *'
                            : 'ชื่อลูกค้า / โรงแรม / ร้านอาหาร *'}
                        </label>
                        <input
                          type="text"
                          required
                          placeholder={
                            partyType === 'SUPPLIER'
                              ? 'เช่น วิสาหกิจชุมชนผักปลอดภัยไทขอนแก่น'
                              : 'เช่น โรงแรม Ad Lib Khon Kaen'
                          }
                          value={custName}
                          onChange={e => setCustName(e.target.value)}
                          className="w-full p-2 bg-white border border-[#E6E2D6] rounded-lg focus:outline-none focus:border-[#5A8F3E]"
                        />
                      </div>

                      <div>
                        <label className="font-semibold text-[#23311D] block mb-1">
                          {partyType === 'SUPPLIER' ? 'ชื่อผู้ติดต่อ / พนักงานจัดส่ง' : 'ชื่อผู้รับสินค้า / ผู้รับมอบ'}
                        </label>
                        <input
                          type="text"
                          placeholder={partyType === 'SUPPLIER' ? 'เช่น คุณสุชาติ แสนดี' : 'เช่น เชฟกิตติ / แผนกจัดซื้อ'}
                          value={recipientName}
                          onChange={e => setRecipientName(e.target.value)}
                          className="w-full p-2 bg-white border border-[#E6E2D6] rounded-lg focus:outline-none focus:border-[#5A8F3E]"
                        />
                      </div>

                      <div>
                        <label className="font-semibold text-[#23311D] block mb-1">เบอร์โทรศัพท์</label>
                        <input
                          type="tel"
                          placeholder="เช่น 082-369-2868"
                          value={custPhone}
                          onChange={e => setCustPhone(e.target.value)}
                          className="w-full p-2 bg-white border border-[#E6E2D6] rounded-lg font-mono focus:outline-none focus:border-[#5A8F3E]"
                        />
                      </div>

                      <div>
                        <label className="font-semibold text-[#23311D] block mb-1">เลขประจำตัวผู้เสียภาษี</label>
                        <input
                          type="text"
                          placeholder="เช่น 0405562001234"
                          value={custTaxId}
                          onChange={e => setCustTaxId(e.target.value)}
                          className="w-full p-2 bg-white border border-[#E6E2D6] rounded-lg font-mono focus:outline-none focus:border-[#5A8F3E]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="font-semibold text-[#23311D] block mb-1">
                        {partyType === 'SUPPLIER' ? 'ที่อยู่จัดส่งสินค้า / สถานที่รับ-ส่ง (Supplier)' : 'ที่อยู่จัดส่ง / ที่อยู่ออกบิล'}
                      </label>
                      <input
                        type="text"
                        placeholder="ถนนศรีจันทร์ ต.ในเมือง อ.เมือง จ.ขอนแก่น 40000"
                        value={custAddress}
                        onChange={e => setCustAddress(e.target.value)}
                        className="w-full p-2 bg-white border border-[#E6E2D6] rounded-lg focus:outline-none focus:border-[#5A8F3E]"
                      />
                    </div>

                    {!editingDoc && partyType === 'CUSTOMER' && !selectedCustomerId && custName.trim() !== '' && (
                      <label className="flex items-center gap-2 pt-1 cursor-pointer text-[#263E1A] font-medium">
                        <input
                          type="checkbox"
                          checked={saveNewCustomerToCrm}
                          onChange={e => setSaveNewCustomerToCrm(e.target.checked)}
                          className="rounded accent-[#5A8F3E]"
                        />
                        <span>บันทึกข้อมูลลูกค้าและผู้รับสินค้ารายนี้เข้าสู่เมนู &ldquo;ลูกค้า / ผู้รับสินค้า&rdquo; อัตโนมัติ</span>
                      </label>
                    )}

                    {!editingDoc && partyType === 'SUPPLIER' && !selectedSupplierId && custName.trim() !== '' && (
                      <label className="flex items-center gap-2 pt-1 cursor-pointer text-[#263E1A] font-medium">
                        <input
                          type="checkbox"
                          checked={saveNewSupplierToCrm}
                          onChange={e => setSaveNewSupplierToCrm(e.target.checked)}
                          className="rounded accent-[#5A8F3E]"
                        />
                        <span>บันทึกข้อมูลผู้จัดส่งและที่อยู่จัดส่งเข้าสู่เมนู &ldquo;ผู้จัดส่งสินค้า (Supplier)&rdquo; อัตโนมัติ</span>
                      </label>
                    )}
                  </div>

                  {/* Section 3: Payment & Delivery Details */}
                  <div className="bg-[#FAF8F3] p-4 rounded-xl border border-[#E6E2D6] space-y-3">
                    <label className="font-bold text-[#263E1A] flex items-center gap-1.5">
                      <Truck className="w-4 h-4 text-[#5A8F3E]" />
                      <span>3. การชำระเงิน สถานะ และรายละเอียดการจัดส่ง</span>
                    </label>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <div>
                        <label className="font-semibold text-[#23311D] block mb-1">วิธีชำระเงิน</label>
                        <select
                          value={paymentMethodInput}
                          onChange={e =>
                            setPaymentMethodInput(
                              e.target.value as '' | NonNullable<DocumentInfo['paymentMethod']>
                            )
                          }
                          className="w-full p-2 bg-white border border-[#E6E2D6] rounded-lg font-medium text-[#23311D]"
                        >
                          <option value="TRANSFER">โอนเงินผ่านธนาคาร</option>
                          <option value="PROMPTPAY">พร้อมเพย์ (PromptPay)</option>
                          <option value="CASH">เงินสด</option>
                          <option value="CREDIT">เครดิต / วางบิล</option>
                          <option value="">ไม่ระบุ</option>
                        </select>
                      </div>

                      <div>
                        <label className="font-semibold text-[#23311D] block mb-1">วิธีการจัดส่ง</label>
                        <select
                          value={shippingMethod}
                          onChange={e => setShippingMethod(e.target.value as ShippingMethod)}
                          className="w-full p-2 bg-white border border-[#E6E2D6] rounded-lg font-medium text-[#23311D]"
                        >
                          <option value="แก่นกรีนส่งเอง">แก่นกรีนส่งเอง</option>
                          <option value="ขนส่งเอกชน">ขนส่งเอกชน</option>
                          <option value="ลูกค้ารับเอง">ลูกค้ารับเอง / รับหน้าฟาร์ม</option>
                        </select>
                      </div>

                      <div>
                        <label className="font-semibold text-[#23311D] block mb-1">สถานะจัดส่ง / สถานะเอกสาร</label>
                        <select
                          value={deliveryStatusInput}
                          onChange={e => setDeliveryStatusInput(e.target.value as DeliveryStatus)}
                          className="w-full p-2 bg-white border border-[#E6E2D6] rounded-lg font-medium text-[#23311D]"
                        >
                          <option value="PREPARING">กำลังเตรียมสินค้า (Preparing)</option>
                          <option value="IN_TRANSIT">กำลังจัดส่ง (In Transit)</option>
                          <option value="DELIVERED">จัดส่งสำเร็จ / เสร็จสมบูรณ์ (Delivered)</option>
                          <option value="CANCELLED">ยกเลิกเอกสาร (Cancelled)</option>
                        </select>
                      </div>

                      <div>
                        <label className="font-semibold text-[#23311D] block mb-1">วันที่ส่งมอบจริง</label>
                        <input
                          type="date"
                          value={deliveredDateInput}
                          onChange={e => setDeliveredDateInput(e.target.value)}
                          className="w-full p-2 bg-white border border-[#E6E2D6] rounded-lg font-mono focus:outline-none focus:border-[#5A8F3E]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <div>
                        <label className="font-semibold text-[#23311D] block mb-1">ผู้ให้บริการขนส่ง</label>
                        <input
                          type="text"
                          placeholder="เช่น รถห้องเย็น KAEN GREEN"
                          value={deliveryCompanyInputForm}
                          onChange={e => setDeliveryCompanyInputForm(e.target.value)}
                          className="w-full p-2 bg-white border border-[#E6E2D6] rounded-lg focus:outline-none focus:border-[#5A8F3E]"
                        />
                      </div>

                      <div>
                        <label className="font-semibold text-[#23311D] block mb-1">เลขพัสดุ / ทะเบียนรถ</label>
                        <input
                          type="text"
                          placeholder="เช่น กข-1234 ขอนแก่น"
                          value={trackingNoInputForm}
                          onChange={e => setTrackingNoInputForm(e.target.value)}
                          className="w-full p-2 bg-white border border-[#E6E2D6] rounded-lg font-mono focus:outline-none focus:border-[#5A8F3E]"
                        />
                      </div>

                      <div>
                        <label className="font-semibold text-[#23311D] block mb-1">ผู้เซ็นรับมอบสินค้า</label>
                        <input
                          type="text"
                          placeholder="ชื่อผู้เซ็นรับสินค้า (ถ้ามี)"
                          value={deliveryRecipientSignedInput}
                          onChange={e => setDeliveryRecipientSignedInput(e.target.value)}
                          className="w-full p-2 bg-white border border-[#E6E2D6] rounded-lg focus:outline-none focus:border-[#5A8F3E]"
                        />
                      </div>

                      <div>
                        <label className="font-semibold text-[#23311D] block mb-1">หมายเหตุการส่งมอบ</label>
                        <input
                          type="text"
                          placeholder="เช่น ส่งครบถ้วน ตรวจรับเรียบร้อย"
                          value={deliveryNoteConfirmInput}
                          onChange={e => setDeliveryNoteConfirmInput(e.target.value)}
                          className="w-full p-2 bg-white border border-[#E6E2D6] rounded-lg focus:outline-none focus:border-[#5A8F3E]"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Section 4: Editable Line Items */}
                  <div className="bg-white rounded-xl border border-[#E6E2D6] p-4 space-y-3">
                    <div className="flex flex-wrap justify-between items-center gap-2">
                      <label className="font-bold text-[#263E1A]">
                        4. รายการสินค้าในเอกสาร ({selectedItems.length} รายการ)
                      </label>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={handleAddItemRow}
                          className="px-3 py-1.5 bg-[#5A8F3E] hover:bg-[#436E2C] text-white rounded-lg font-semibold flex items-center gap-1"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>เพิ่มสินค้าจากคลัง</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleAddCustomItemRow}
                          className="px-3 py-1.5 bg-[#FAF8F3] hover:bg-[#EFECE2] text-[#8B5E34] border border-[#E6E2D6] rounded-lg font-semibold flex items-center gap-1"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>เพิ่มรายการกำหนดเอง</span>
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2">
                      {selectedItems.map((item, idx) => (
                        <div
                          key={idx}
                          className="grid grid-cols-1 lg:grid-cols-12 gap-2 items-end bg-[#F7F5EF] p-3 rounded-xl border border-[#E6E2D6]"
                        >
                          <div className="lg:col-span-2">
                            <span className="text-[10px] text-[#6B665B] block mb-0.5">รหัสสินค้า</span>
                            <input
                              type="text"
                              value={item.productCode}
                              onChange={e => handleItemCodeChange(idx, e.target.value)}
                              placeholder="รหัส"
                              className="w-full p-2 bg-white border border-[#E6E2D6] rounded-lg font-mono text-xs"
                            />
                          </div>

                          <div className="lg:col-span-4 space-y-1">
                            <span className="text-[10px] text-[#6B665B] block">เลือกจากคลัง / แก้ไขชื่อรายการสินค้า</span>
                            <select
                              value={item.productId}
                              onChange={e => handleItemProductChange(idx, e.target.value)}
                              className="w-full p-2 bg-white border border-[#E6E2D6] rounded-lg text-xs font-medium"
                            >
                              <option value="">-- กำหนดชื่อสินค้าเอง --</option>
                              {products.map(p => (
                                <option key={p.id} value={p.id}>
                                  [{p.code}] {p.name} (฿{docType === 'PURCHASE_ORDER' ? p.costPrice : p.sellingPrice})
                                </option>
                              ))}
                            </select>
                            <input
                              type="text"
                              value={item.productName}
                              onChange={e => handleItemNameChange(idx, e.target.value)}
                              placeholder="ระบุหรือแก้ไขชื่อรายการสินค้า..."
                              className="w-full px-2 py-1.5 bg-white border border-[#E6E2D6] rounded-lg text-xs"
                            />
                          </div>

                          <div className="grid grid-cols-3 lg:col-span-4 gap-2">
                            <div>
                              <span className="text-[10px] text-[#6B665B] block mb-0.5">จำนวน</span>
                              <input
                                type="number"
                                min="1"
                                value={item.quantity}
                                onChange={e => handleItemQtyChange(idx, parseInt(e.target.value) || 1)}
                                className="w-full p-2 text-center bg-white border border-[#E6E2D6] rounded-lg font-bold font-mono tabular-nums"
                              />
                            </div>

                            <div>
                              <span className="text-[10px] text-[#6B665B] block mb-0.5">หน่วย</span>
                              <input
                                type="text"
                                value={item.unit}
                                onChange={e => handleItemUnitChange(idx, e.target.value)}
                                placeholder="กก./แพ็ค"
                                className="w-full p-2 text-center bg-white border border-[#E6E2D6] rounded-lg text-xs"
                              />
                            </div>

                            <div>
                              <span className="text-[10px] text-[#6B665B] block mb-0.5">ราคา/หน่วย</span>
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={item.unitPrice}
                                onChange={e => handleItemUnitPriceChange(idx, parseFloat(e.target.value) || 0)}
                                className="w-full p-2 text-right bg-white border border-[#E6E2D6] rounded-lg font-mono tabular-nums"
                              />
                            </div>
                          </div>

                          <div className="lg:col-span-2 flex items-center justify-between lg:justify-end gap-2 pb-1">
                            <div className="text-right">
                              <span className="text-[10px] text-[#6B665B] block">ยอดรวม</span>
                              <span className="font-bold text-[#5A8F3E] font-mono tabular-nums text-sm">
                                ฿{item.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRemoveItemRow(idx)}
                              className="p-2 text-[#8B5E34] hover:text-[#DC2626] hover:bg-white rounded-lg"
                              title="ลบรายการนี้"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Section 5: VAT 7% Mode, Discount & Notes */}
                  <div className="bg-[#FAF8F3] p-4 rounded-xl border border-[#E6E2D6] grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
                    <div className="lg:col-span-4">
                      <label className="font-semibold text-[#23311D] block mb-1.5">ภาษีมูลค่าเพิ่ม (VAT 7%)</label>
                      <div className="inline-flex bg-white p-1 rounded-xl border border-[#E6E2D6] w-full">
                        <button
                          type="button"
                          onClick={() => setIncludeVat(true)}
                          className={`flex-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                            includeVat ? 'bg-[#5A8F3E] text-white' : 'text-[#6B665B] hover:text-[#23311D]'
                          }`}
                        >
                          รวม VAT 7%
                        </button>
                        <button
                          type="button"
                          onClick={() => setIncludeVat(false)}
                          className={`flex-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                            !includeVat ? 'bg-[#8B5E34] text-white' : 'text-[#6B665B] hover:text-[#23311D]'
                          }`}
                        >
                          ไม่รวม VAT
                        </button>
                      </div>
                    </div>

                    <div className="lg:col-span-3">
                      <label className="font-semibold text-[#23311D] block mb-1.5">ส่วนลด (บาท)</label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={discountInput}
                        onChange={e => setDiscountInput(Math.max(0, parseFloat(e.target.value) || 0))}
                        className="w-full p-2 text-right bg-white border border-[#E6E2D6] rounded-lg font-mono tabular-nums"
                      />
                    </div>

                    <div className="lg:col-span-5">
                      <label className="font-semibold text-[#23311D] block mb-1.5">หมายเหตุเพิ่มเติมในเอกสาร</label>
                      <input
                        type="text"
                        placeholder="เช่น ส่งมอบที่จุดรับของคลังเย็นก่อน 08:00 น."
                        value={notes}
                        onChange={e => setNotes(e.target.value)}
                        className="w-full p-2 bg-white border border-[#E6E2D6] rounded-lg focus:outline-none focus:border-[#5A8F3E]"
                      />
                    </div>
                  </div>
                </div>

                {/* Sticky Footer with Live Totals & Action Buttons */}
                <div className="shrink-0 bg-[#FAF8F3] border-t border-[#E6E2D6] px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono tabular-nums text-xs">
                    <span className="text-[#6B665B]">
                      ยอดสินค้า: ฿{liveSubtotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </span>
                    {liveDiscount > 0 && (
                      <span className="text-[#8B5E34]">
                        ส่วนลด: -฿{liveDiscount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </span>
                    )}
                    <span className="text-[#6B665B]">
                      {includeVat
                        ? `VAT 7%: ฿${liveTax.toLocaleString(undefined, { minimumFractionDigits: 2 })}`
                        : 'ไม่รวม VAT (฿0.00)'}
                    </span>
                    <span className="font-bold text-[#263E1A] text-sm sm:text-base">
                      ยอดสุทธิ: ฿{liveTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 ml-auto">
                    <button
                      type="button"
                      onClick={() => {
                        setCreateModalOpen(false);
                        resetFormState();
                      }}
                      className="px-4 py-2 bg-white hover:bg-[#EFECE2] text-[#23311D] border border-[#E6E2D6] rounded-xl font-medium"
                    >
                      ยกเลิก
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 bg-[#5A8F3E] hover:bg-[#436E2C] text-white rounded-xl font-semibold"
                    >
                      {editingDoc ? 'บันทึกการแก้ไขเอกสาร' : 'บันทึกและออกเอกสารการค้า'}
                    </button>
                  </div>
                </div>
              </form>
            </div>
          );

          if (typeof window === 'undefined' || !window.document?.body) {
            return editorModal;
          }
          return createPortal(editorModal, window.document.body);
        })()}

      {/* Full-Screen Auto-Fit A4 Preview & Export Modal */}
      {previewDoc && (
        <FullScreenDocumentPreviewModal
          document={previewDoc}
          onClose={() => setPreviewDoc(null)}
          onEdit={onUpdateDocument && canEditDocument(previewDoc) ? handleOpenEditDoc : undefined}
        />
      )}

      {/* Update Status Modal */}
      {statusUpdateDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#23311D]/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl border border-[#E6E2D6] text-xs">
            <div className="flex justify-between items-center pb-2.5 border-b border-[#E6E2D6]">
              <h3 className="font-bold text-[#263E1A]">อัปเดตสถานะจัดส่ง ({statusUpdateDoc.documentNo})</h3>
              <button onClick={() => setStatusUpdateDoc(null)}>
                <X className="w-4 h-4 text-[#8B5E34]" />
              </button>
            </div>

            <form
              onSubmit={e => {
                e.preventDefault();
                onUpdateDeliveryStatus(statusUpdateDoc.id, newStatus, trackingNoInput, deliveryCompanyInput);
                setStatusUpdateDoc(null);
              }}
              className="space-y-3 mt-3"
            >
              <div>
                <label className="font-semibold text-[#23311D] block mb-1">สถานะการจัดส่ง</label>
                <select
                  value={newStatus}
                  onChange={e => setNewStatus(e.target.value as DeliveryStatus)}
                  className="w-full p-2.5 bg-[#F7F5EF] border border-[#E6E2D6] rounded-xl font-medium text-[#23311D]"
                >
                  <option value="PREPARING">กำลังคัดและบรรจุผักสด (Preparing)</option>
                  <option value="IN_TRANSIT">กำลังจัดส่ง Cold Chain (In Transit)</option>
                  <option value="DELIVERED">จัดส่งสำเร็จแล้ว (Delivered)</option>
                  <option value="CANCELLED">ยกเลิกรายการ (Cancelled)</option>
                </select>
              </div>

              <div>
                <label className="font-semibold text-[#23311D] block mb-1">ผู้ให้บริการขนส่ง</label>
                <input
                  type="text"
                  value={deliveryCompanyInput}
                  onChange={e => setDeliveryCompanyInput(e.target.value)}
                  className="w-full p-2.5 bg-[#F7F5EF] border border-[#E6E2D6] rounded-xl"
                />
              </div>

              <div>
                <label className="font-semibold text-[#23311D] block mb-1">เลขพัสดุ / รอรถจัดส่ง</label>
                <input
                  type="text"
                  value={trackingNoInput}
                  onChange={e => setTrackingNoInput(e.target.value)}
                  className="w-full p-2.5 bg-[#F7F5EF] border border-[#E6E2D6] rounded-xl font-mono"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setStatusUpdateDoc(null)}
                  className="px-3.5 py-2 bg-[#F7F5EF] text-[#23311D] rounded-xl font-medium"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#5A8F3E] text-white rounded-xl font-semibold"
                >
                  บันทึกสถานะ
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* PO OCR Scanner Modal -> Link to Delivery Note */}
      <PoOcrModal
        isOpen={poOcrModalOpen}
        products={safeProds}
        onClose={() => setPoOcrModalOpen(false)}
        onCreateDeliveryFromPo={handlePoOcrCreateDelivery}
      />
    </div>
  );
};
