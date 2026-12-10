export type Role = 'admin' | 'member';

export const MASTER_ADMIN_EMAIL = 'auzza38@gmail.com';

export type AppTabId =
  | 'inventory'
  | 'customers'
  | 'suppliers'
  | 'documents'
  | 'delivery_status'
  | 'reports'
  | 'workspace'
  | 'admin';

export type ShippingMethod = 'แก่นกรีนส่งเอง' | 'ส่งเอง' | 'ขนส่งเอกชน' | 'ลูกค้ารับเอง';

export const normalizeShippingMethod = (method?: ShippingMethod | string): ShippingMethod => {
  if (!method || method === 'ส่งเอง') return 'แก่นกรีนส่งเอง';
  if (method === 'ขนส่งเอกชน' || method === 'ลูกค้ารับเอง' || method === 'แก่นกรีนส่งเอง') {
    return method;
  }
  return 'แก่นกรีนส่งเอง';
};

export const formatShippingMethod = (method?: ShippingMethod | string): string => {
  if (!method || method === 'ส่งเอง') return 'แก่นกรีนส่งเอง';
  return method;
};

export type CustomerType =
  | 'B2B_HORECA'
  | 'SUPERMARKET'
  | 'CORPORATE'
  | 'SCHOOL_HOSPITAL'
  | 'WHOLESALE_MARKET'
  | 'ONLINE_SUBSCRIPTION'
  | 'GENERAL';

export const CUSTOMER_TYPE_OPTIONS: { value: CustomerType; label: string; shortLabel: string }[] = [
  { value: 'B2B_HORECA', label: 'โรงแรม & ร้านอาหาร (HoReCa)', shortLabel: 'HoReCa (โรงแรม & ร้านอาหาร)' },
  { value: 'SUPERMARKET', label: 'ห้าง / มาร์ท (Supermarket / Modern Trade)', shortLabel: 'ห้าง / มาร์ท' },
  { value: 'CORPORATE', label: 'นิติบุคคล / บริษัท / สำนักงาน', shortLabel: 'นิติบุคคล / บริษัท' },
  { value: 'SCHOOL_HOSPITAL', label: 'โรงเรียน / โรงพยาบาล / หน่วยงาน', shortLabel: 'โรงเรียน / รพ. / หน่วยงาน' },
  { value: 'WHOLESALE_MARKET', label: 'ตลาดค้าส่ง / ร้านค้าปลีกผักสด', shortLabel: 'ค้าส่ง / ร้านค้าปลีก' },
  { value: 'ONLINE_SUBSCRIPTION', label: 'ลูกค้าออนไลน์ / สมาชิกรายสัปดาห์', shortLabel: 'ออนไลน์ / สมาชิกรายสัปดาห์' },
  { value: 'GENERAL', label: 'ลูกค้าทั่วไป / ครอบครัว', shortLabel: 'ลูกค้าทั่วไป / ครอบครัว' }
];

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  isMasterAdmin?: boolean;
  allowedTabs?: AppTabId[];
  phone?: string;
  department?: string;
  avatarUrl?: string;
  approved: boolean;
  suspended?: boolean;
  createdAt: string;
  lastLoginAt?: string;
  password?: string;
  loginMethod?: 'email' | 'google';
}

export interface Customer {
  id: string;
  name: string; // ชื่อลูกค้า / บริษัท / ผู้รับสินค้า
  recipientName?: string; // ชื่อผู้รับสินค้า (กรณีแตกต่างจากชื่อสั่งซื้อ)
  customerType?: CustomerType;
  defaultShippingMethod?: ShippingMethod;
  taxId?: string;
  phone?: string;
  email?: string;
  address?: string;
  notes?: string;
  createdAt: string;
}

export interface Supplier {
  id: string;
  name: string; // ชื่อผู้จัดส่งสินค้า / ฟาร์ม / บริษัทคู่ค้า (Supplier)
  contactName?: string; // ชื่อผู้ติดต่อ / หัวหน้าฟาร์ม / พนักงานจัดส่ง
  supplierType?: 'FARM_GAP' | 'ORGANIC_GROUP' | 'LOGISTICS' | 'WHOLESALE';
  defaultShippingMethod?: ShippingMethod;
  taxId?: string;
  phone?: string;
  email?: string;
  shippingAddress: string; // ที่อยู่จัดส่ง / สถานที่รับ-ส่งสินค้า
  notes?: string;
  createdAt: string;
}

export interface Product {
  id: string;
  code: string; // Barcode or SKU
  qrCode?: string;
  name: string;
  category: string;
  unit: string; // e.g. ชิ้น, กล่อง, กก., ถุง
  costPrice: number;
  sellingPrice: number;
  quantity: number;
  minQuantity: number; // Alert threshold
  location: string; // e.g. A-01, คลัง 1
  imageUrl?: string;
  description?: string;
  updatedAt: string;
}

export interface StockMovement {
  id: string;
  productId: string;
  productCode: string;
  productName: string;
  type: 'IN' | 'OUT' | 'ADJUST' | 'SALE' | 'RETURN';
  quantity: number;
  balanceAfter: number;
  refDocumentNo?: string;
  note?: string;
  createdBy: string;
  createdAt: string; // ISO String
}

export type DeliveryStatus = 'PREPARING' | 'IN_TRANSIT' | 'DELIVERED' | 'CANCELLED';

export interface CartItem {
  product: Product;
  quantity: number;
  discount: number;
  total: number;
}

export interface DocumentInfo {
  id: string;
  documentNo: string; // e.g. INV-202607001, DO-202607001, REC-202607001, PO-202607001
  type: 'QUOTATION' | 'DELIVERY_NOTE' | 'BILLING_NOTE' | 'RECEIPT' | 'PURCHASE_ORDER'; // ใบเสนอราคา, ใบส่งของ, ใบแจ้งหนี้/ใบวางบิล, ใบเสร็จรับเงิน, ใบสั่งซื้อ/รับสินค้า (Supplier)
  partyType?: 'CUSTOMER' | 'SUPPLIER';
  customerId?: string; // รหัสอ้างอิงเชื่อมโยงฐานข้อมูลลูกค้า/ผู้รับสินค้า
  supplierId?: string; // รหัสอ้างอิงเชื่อมโยงฐานข้อมูลผู้จัดส่งสินค้า (Supplier)
  customerName: string;
  recipientName?: string; // ผู้รับสินค้า / ผู้ติดต่อ Supplier
  customerAddress?: string;
  customerTaxId?: string;
  customerPhone?: string;
  shippingMethod?: ShippingMethod; // ส่งเอง, ขนส่งเอกชน, ลูกค้ารับเอง
  items: {
    productCode: string;
    productName: string;
    unit: string;
    quantity: number;
    unitPrice: number;
    amount: number;
  }[];
  subtotal: number;
  tax: number; // VAT 7%
  discount: number;
  totalAmount: number;
  paymentMethod?: 'CASH' | 'PROMPTPAY' | 'TRANSFER' | 'CREDIT';
  deliveryStatus: DeliveryStatus;
  trackingNo?: string;
  deliveryCompany?: string;
  deliveredAt?: string;
  deliveredBy?: string;
  deliveryRecipientSigned?: string;
  deliveryNoteConfirm?: string;
  poReferenceNo?: string;
  notes?: string;
  issuedBy: string;
  issuedAt: string; // ISO date
  dueDate?: string;
}

export interface ParsedPoOcrItem {
  productId?: string;
  productCode: string;
  productName: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  amount: number;
}

export interface ParsedPoOcrResult {
  poNumber: string;
  poDate?: string;
  customerName: string;
  recipientName?: string;
  customerPhone?: string;
  customerTaxId?: string;
  customerAddress?: string;
  notes?: string;
  items: ParsedPoOcrItem[];
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  type: 'warning' | 'info' | 'success' | 'error';
  timestamp: string;
  read: boolean;
  link?: string;
}

export interface BackupRecord {
  id: string;
  filename: string;
  size: string;
  itemCount: number;
  movementCount: number;
  docCount: number;
  createdAt: string;
  auto: boolean;
}

export interface SystemLog {
  id: string;
  action: string;
  user: string;
  details: string;
  timestamp: string;
}
