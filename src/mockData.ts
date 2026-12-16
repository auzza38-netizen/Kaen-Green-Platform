import { Product, StockMovement, DocumentInfo, User, AppNotification, Customer, Supplier, AppTabId } from './types';
import { KAEN_GREEN_CATALOG_PRODUCTS } from './data/kaenGreenCatalog';

export const ALL_TABS: AppTabId[] = [
  'inventory',
  'customers',
  'suppliers',
  'documents',
  'delivery_status',
  'reports',
  'workspace',
  'admin'
];

export const DEFAULT_MEMBER_TABS: AppTabId[] = [
  'inventory',
  'customers',
  'suppliers',
  'documents',
  'delivery_status',
  'reports'
];

// Retain only the Master Admin account required for Gmail login & permission management
export const INITIAL_USERS: User[] = [
  {
    id: 'usr-admin-1',
    name: 'ปณิธาน ศรีบุญเรือง',
    email: 'auzza38@gmail.com',
    role: 'admin',
    isMasterAdmin: true,
    allowedTabs: ALL_TABS,
    phone: '082-369-2868',
    department: 'Master Admin (ผู้จัดการสิทธิ์ระบบ) KAEN GREEN',
    avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
    approved: true,
    createdAt: '2026-01-01T08:00:00Z',
    loginMethod: 'google'
  }
];

export const INITIAL_CUSTOMERS: Customer[] = [];

export const INITIAL_SUPPLIERS: Supplier[] = [];

export const INITIAL_PRODUCTS: Product[] = KAEN_GREEN_CATALOG_PRODUCTS;

export const INITIAL_MOVEMENTS: StockMovement[] = [];

export const INITIAL_DOCUMENTS: DocumentInfo[] = [];

export const INITIAL_NOTIFICATIONS: AppNotification[] = [];
