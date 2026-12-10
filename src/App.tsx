import React, { useState, useEffect } from 'react';
import {
  Product,
  DocumentInfo,
  StockMovement,
  User,
  DeliveryStatus,
  AppNotification,
  Customer,
  Supplier,
  AppTabId,
  MASTER_ADMIN_EMAIL
} from './types';
import { Header } from './components/Header';
import { InventoryView } from './components/InventoryView';
import { PosView } from './components/PosView';
import { DocumentManager } from './components/DocumentManager';
import { CustomerManager } from './components/CustomerManager';
import { SupplierManager } from './components/SupplierManager';
import { ReportsView } from './components/ReportsView';
import { DeliveryTracker } from './components/DeliveryTracker';
import { AdminBackoffice } from './components/AdminBackoffice';
import { GoogleDriveSync } from './components/GoogleDriveSync';
import { GeminiAssistant } from './components/GeminiAssistant';
import { ScannerModal } from './components/ScannerModal';
import { LoginModal } from './components/LoginModal';
import { LoginScreen } from './components/LoginScreen';
import { KaenGreenLogo } from './components/KaenGreenLogo';
import { logoutFirebase } from './firebaseAuth';
import {
  INITIAL_PRODUCTS,
  INITIAL_USERS,
  INITIAL_MOVEMENTS,
  INITIAL_DOCUMENTS,
  INITIAL_CUSTOMERS,
  INITIAL_SUPPLIERS,
  INITIAL_NOTIFICATIONS,
  ALL_TABS,
  DEFAULT_MEMBER_TABS
} from './mockData';
import {
  Package,
  ShoppingCart,
  FileText,
  Users,
  Factory,
  Truck,
  BarChart3,
  ShieldAlert,
  Sparkles,
  Bot,
  Clock,
  Phone,
  MapPin,
  Eye,
  X,
  CheckCircle2,
  Leaf
} from 'lucide-react';

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<AppTabId>('inventory');
  const [isFrame16x9, setIsFrame16x9] = useState<boolean>(true);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [googleAccessToken, setGoogleAccessToken] = useState<string | null>(null);

  // Application State initialized with mockData, synced with backend REST API
  const [products, setProducts] = useState<Product[]>(INITIAL_PRODUCTS);
  const [documents, setDocuments] = useState<DocumentInfo[]>(INITIAL_DOCUMENTS);
  const [movements, setMovements] = useState<StockMovement[]>(INITIAL_MOVEMENTS);
  const [users, setUsers] = useState<User[]>(INITIAL_USERS);
  const [customers, setCustomers] = useState<Customer[]>(INITIAL_CUSTOMERS);
  const [suppliers, setSuppliers] = useState<Supplier[]>(INITIAL_SUPPLIERS);
  const [loginModalOpen, setLoginModalOpen] = useState<boolean>(false);
  const [brandBoardModalOpen, setBrandBoardModalOpen] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [logs, setLogs] = useState<{ id: string; action: string; user: string; details: string; timestamp: string }[]>([
    {
      id: 'log-1',
      action: 'SYSTEM_START',
      user: 'ปณิธาน ศรีบุญเรือง (Master Admin)',
      details: 'เข้าสู่ระบบ KAEN GREEN POS & Cloud Inventory',
      timestamp: new Date().toISOString()
    }
  ]);

  // Current Logged-In User
  const [currentUser, setCurrentUser] = useState<User>(INITIAL_USERS[0]);

  // Notifications State
  const [notifications] = useState<AppNotification[]>(INITIAL_NOTIFICATIONS);

  // Camera Scanner Modal State
  const [scannerOpen, setScannerOpen] = useState(false);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  // Permission helper: Master Admin (auzza38@gmail.com) always has full access
  const canAccessTab = (user: User, tabId: AppTabId): boolean => {
    if (user.isMasterAdmin || user.email.toLowerCase() === MASTER_ADMIN_EMAIL) return true;
    if (user.allowedTabs && user.allowedTabs.length > 0) {
      return user.allowedTabs.includes(tabId);
    }
    if (tabId === 'admin') return user.role === 'admin';
    return true;
  };

  // Keep activeTab valid when currentUser or permissions change
  useEffect(() => {
    if (isAuthenticated && !canAccessTab(currentUser, activeTab)) {
      const firstAllowed = ALL_TABS.find(t => canAccessTab(currentUser, t)) || 'inventory';
      setActiveTab(firstAllowed);
    }
  }, [currentUser, isAuthenticated, activeTab]);

  // Fetch initial data from Express backend server
  const fetchServerData = async () => {
    try {
      const res = await fetch('/api/data');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.products) && data.products.length > 0) setProducts(data.products);
        if (Array.isArray(data.documents) && data.documents.length > 0) setDocuments(data.documents);
        if (Array.isArray(data.movements) && data.movements.length > 0) setMovements(data.movements);
        if (Array.isArray(data.users) && data.users.length > 0) setUsers(data.users);
        if (Array.isArray(data.customers) && data.customers.length > 0) setCustomers(data.customers);
        if (Array.isArray(data.suppliers) && data.suppliers.length > 0) setSuppliers(data.suppliers);
        if (Array.isArray(data.logs) && data.logs.length > 0) setLogs(data.logs);
      }
    } catch (e) {
      // Fallback silently
    }
  };

  useEffect(() => {
    fetchServerData();
  }, []);

  // Register a new Gmail user (Master Admin auzza38@gmail.com auto-approved, others wait for Master Admin approval)
  const handleRegisterGmailUser = (email: string, name: string, avatarUrl?: string): User => {
    const normalized = email.trim().toLowerCase();
    const isMaster = normalized === MASTER_ADMIN_EMAIL;
    const existing = users.find(u => u.email.toLowerCase() === normalized);
    if (existing) return existing;

    const newUser: User = {
      id: `usr-${Date.now()}`,
      name: name || normalized.split('@')[0],
      email: normalized,
      role: isMaster ? 'admin' : 'member',
      isMasterAdmin: isMaster,
      allowedTabs: isMaster ? ALL_TABS : DEFAULT_MEMBER_TABS,
      department: isMaster ? 'Master Admin KAEN GREEN' : 'สมาชิกใหม่ (รออนุมัติ)',
      avatarUrl:
        avatarUrl ||
        'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
      approved: isMaster,
      suspended: false,
      createdAt: new Date().toISOString(),
      loginMethod: 'google'
    };

    setUsers(prev => [...prev, newUser]);

    fetch('/api/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user: newUser, operatorName: normalized })
    }).catch(() => {});

    return newUser;
  };

  const handleAuthenticated = (user: User, token: string | null = null) => {
    setCurrentUser(user);
    if (token !== undefined) setGoogleAccessToken(token);
    setIsAuthenticated(true);
    const firstAllowed = ALL_TABS.find(t => canAccessTab(user, t)) || 'inventory';
    setActiveTab(firstAllowed);
    showToast(`เข้าสู่ระบบสำเร็จ: ${user.name} (${user.email})`);
  };

  const handleSignOut = async () => {
    await logoutFirebase();
    setGoogleAccessToken(null);
    setIsAuthenticated(false);
    showToast('ออกจากระบบเรียบร้อยแล้ว');
  };

  // Handlers for Products
  const handleSaveProduct = async (productData: Partial<Product>, customMovement?: Partial<StockMovement>) => {
    let updatedProducts: Product[];
    let savedProd: Product;
    const isEdit = Boolean(productData.id && products.some(p => p.id === productData.id));

    if (isEdit) {
      updatedProducts = products.map(p => (p.id === productData.id ? ({ ...p, ...productData } as Product) : p));
      savedProd = updatedProducts.find(p => p.id === productData.id)!;
    } else {
      savedProd = {
        id: `prod-${Date.now()}`,
        code: productData.code || `${Math.floor(8850000000000 + Math.random() * 999999999)}`,
        qrCode: productData.qrCode || `KG-${Math.floor(100 + Math.random() * 900)}`,
        name: productData.name || 'สินค้าใหม่',
        category: productData.category || 'Premium Pack',
        unit: productData.unit || 'แพ็ค (200g)',
        costPrice: productData.costPrice || 0,
        sellingPrice: productData.sellingPrice || 0,
        quantity: productData.quantity ?? 0,
        minQuantity: productData.minQuantity ?? 10,
        location: productData.location || 'ห้องเย็น Cold-A01',
        imageUrl:
          productData.imageUrl ||
          'https://images.unsplash.com/photo-1622206151226-18ca2c9ab4a1?w=400&auto=format&fit=crop&q=80',
        description: productData.description || '',
        updatedAt: customMovement?.createdAt || new Date().toISOString()
      };
      updatedProducts = [savedProd, ...products];
    }

    setProducts(updatedProducts);

    const movement: StockMovement = {
      id: `mov-${Date.now()}`,
      productId: savedProd.id,
      productCode: savedProd.code,
      productName: savedProd.name,
      type: customMovement?.type || (isEdit ? 'ADJUST' : 'IN'),
      quantity: customMovement?.quantity ?? savedProd.quantity,
      balanceAfter: savedProd.quantity,
      refDocumentNo: customMovement?.refDocumentNo || (isEdit ? 'MANUAL-ADJUST' : 'NEW-PRODUCT'),
      note: customMovement?.note || '',
      createdBy: customMovement?.createdBy || currentUser.name,
      createdAt: customMovement?.createdAt || new Date().toISOString()
    };
    setMovements(prev => [movement, ...prev]);

    try {
      await fetch('/api/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ product: savedProd, operatorName: currentUser.name })
      });
    } catch (e) {
      console.error(e);
    }
  };

  const handleDeleteProduct = async (id: string) => {
    const next = products.filter(p => p.id !== id);
    setProducts(next);
    try {
      await fetch(`/api/products/${id}`, { method: 'DELETE' });
    } catch (e) {
      console.error(e);
    }
  };

  // Handler for Sales Checkout & Documents
  const handleCompleteSale = async (docData: Partial<DocumentInfo>) => {
    const fullDoc: DocumentInfo = docData as DocumentInfo;
    const nextDocs = [fullDoc, ...documents];
    setDocuments(nextDocs);

    const shouldDeductStock =
      (fullDoc.type === 'DELIVERY_NOTE' || fullDoc.type === 'RECEIPT') &&
      fullDoc.partyType !== 'SUPPLIER';

    if (shouldDeductStock) {
      let nextProds = [...products];
      (fullDoc.items || []).forEach(item => {
        nextProds = nextProds.map(p => {
          if (p.code === item.productCode) {
            const newQty = Math.max(0, p.quantity - item.quantity);

            const m: StockMovement = {
              id: `mov-${Date.now()}-${Math.random()}`,
              productId: p.id,
              productCode: p.code,
              productName: p.name,
              type: fullDoc.type === 'RECEIPT' ? 'SALE' : 'OUT',
              quantity: item.quantity,
              balanceAfter: newQty,
              refDocumentNo: fullDoc.documentNo,
              createdBy: currentUser.name,
              createdAt: new Date().toISOString()
            };
            setMovements(prev => [m, ...prev]);

            return { ...p, quantity: newQty };
          }
          return p;
        });
      });
      setProducts(nextProds);
    }

    try {
      await fetch('/api/documents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ document: fullDoc, operatorName: currentUser.name })
      });
    } catch (e) {
      console.error(e);
    }
  };

  const handleCreateDocument = (docData: Partial<DocumentInfo>) => {
    handleCompleteSale(docData);
    showToast(`ออกเอกสาร ${docData.documentNo || ''} เรียบร้อย`);
  };

  const handleUpdateDeliveryStatus = async (
    docId: string,
    status: DeliveryStatus,
    trackingNo?: string,
    company?: string
  ) => {
    const next = documents.map(d => {
      if (d.id === docId) {
        return {
          ...d,
          deliveryStatus: status,
          trackingNo: trackingNo || d.trackingNo,
          deliveryCompany: company || d.deliveryCompany
        };
      }
      return d;
    });
    setDocuments(next);
    try {
      await fetch('/api/documents/status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documentId: docId,
          status,
          trackingNo,
          deliveryCompany: company,
          operatorName: currentUser.name
        })
      });
    } catch (e) {
      // ignore
    }
  };

  // Master Admin User & Permission Handlers
  const handleApproveUser = (userId: string, approved: boolean, role?: 'admin' | 'member') => {
    setUsers(prev =>
      prev.map(u => {
        if (u.id !== userId || u.email.toLowerCase() === MASTER_ADMIN_EMAIL) return u;
        const nextRole = role || u.role;
        const nextTabs = role === 'admin' ? ALL_TABS : u.allowedTabs || DEFAULT_MEMBER_TABS;
        return { ...u, approved, role: nextRole, allowedTabs: nextTabs };
      })
    );
    fetch('/api/users/approve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, approved, role, operatorName: currentUser.email })
    }).catch(() => {});
  };

  const handleUpdateUserPermissions = (userId: string, allowedTabs: AppTabId[]) => {
    setUsers(prev =>
      prev.map(u => {
        if (u.id !== userId || u.email.toLowerCase() === MASTER_ADMIN_EMAIL) return u;
        return { ...u, allowedTabs };
      })
    );
    if (currentUser.id === userId) {
      setCurrentUser(prev => ({ ...prev, allowedTabs }));
    }
    fetch('/api/users/approve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, allowedTabs, operatorName: currentUser.email })
    }).catch(() => {});
    showToast('บันทึกสิทธิ์การใช้งานเมนูเรียบร้อย');
  };

  const handleAddUser = (userData: Omit<User, 'id' | 'createdAt'>) => {
    const newUser: User = {
      ...userData,
      email: userData.email.trim().toLowerCase(),
      id: `user-${Date.now()}`,
      createdAt: new Date().toISOString()
    };
    setUsers(prev => [...prev, newUser]);
    fetch('/api/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user: newUser, operatorName: currentUser.email })
    }).catch(() => {});
    showToast(`เพิ่มบัญชี Gmail "${newUser.email}" เข้าระบบเรียบร้อย`);
  };

  const handleToggleSuspendUser = (userId: string, suspended: boolean) => {
    setUsers(prev =>
      prev.map(u =>
        u.id === userId && u.email.toLowerCase() !== MASTER_ADMIN_EMAIL ? { ...u, suspended } : u
      )
    );
    fetch('/api/users/approve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, suspended, operatorName: currentUser.email })
    }).catch(() => {});
  };

  const handleDeleteUser = (userId: string) => {
    const target = users.find(u => u.id === userId);
    if (target && target.email.toLowerCase() === MASTER_ADMIN_EMAIL) return;
    setUsers(prev => prev.filter(u => u.id !== userId));
    fetch(`/api/users/${userId}`, { method: 'DELETE' }).catch(() => {});
  };

  // Cross-linking state CustomerManager / SupplierManager -> DocumentManager
  const [initialCustomerForDoc, setInitialCustomerForDoc] = useState<{
    customer: Customer;
    docType: 'DELIVERY_NOTE' | 'BILLING_NOTE' | 'RECEIPT';
  } | null>(null);
  const [initialFilterCustomerId, setInitialFilterCustomerId] = useState<string | null>(null);

  const [initialSupplierForDoc, setInitialSupplierForDoc] = useState<{
    supplier: Supplier;
    docType: 'DELIVERY_NOTE' | 'BILLING_NOTE' | 'RECEIPT' | 'PURCHASE_ORDER';
  } | null>(null);
  const [initialFilterSupplierId, setInitialFilterSupplierId] = useState<string | null>(null);

  // Customer Management Handlers
  const handleAddCustomer = (custData: Omit<Customer, 'id' | 'createdAt'>): Customer => {
    const newCust: Customer = {
      ...custData,
      id: `cust-${Date.now()}`,
      createdAt: new Date().toISOString()
    };
    setCustomers(prev => [newCust, ...prev]);
    fetch('/api/customers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ customer: newCust, operatorName: currentUser.name })
    }).catch(() => {});
    showToast(`บันทึกข้อมูลลูกค้า/ผู้รับสินค้า "${newCust.name}" เรียบร้อย`);
    return newCust;
  };

  const handleUpdateCustomer = (id: string, custData: Partial<Customer>) => {
    setCustomers(prev => prev.map(c => (c.id === id ? ({ ...c, ...custData } as Customer) : c)));
    const existing = customers.find(c => c.id === id);
    if (existing) {
      fetch('/api/customers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ customer: { ...existing, ...custData }, operatorName: currentUser.name })
      }).catch(() => {});
    }
    showToast('อัปเดตข้อมูลลูกค้า/ผู้รับสินค้าเรียบร้อย');
  };

  const handleDeleteCustomer = (id: string) => {
    setCustomers(prev => prev.filter(c => c.id !== id));
    fetch(`/api/customers/${id}`, { method: 'DELETE' }).catch(() => {});
    showToast('ลบข้อมูลลูกค้าเรียบร้อย');
  };

  // Supplier Management Handlers
  const handleAddSupplier = (supData: Omit<Supplier, 'id' | 'createdAt'>): Supplier => {
    const newSup: Supplier = {
      ...supData,
      id: `sup-${Date.now()}`,
      createdAt: new Date().toISOString()
    };
    setSuppliers(prev => [newSup, ...prev]);
    fetch('/api/suppliers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ supplier: newSup, operatorName: currentUser.name })
    }).catch(() => {});
    showToast(`บันทึกข้อมูลผู้จัดส่งสินค้า "${newSup.name}" เรียบร้อย`);
    return newSup;
  };

  const handleUpdateSupplier = (id: string, supData: Partial<Supplier>) => {
    setSuppliers(prev => prev.map(s => (s.id === id ? ({ ...s, ...supData } as Supplier) : s)));
    const existing = suppliers.find(s => s.id === id);
    if (existing) {
      fetch('/api/suppliers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ supplier: { ...existing, ...supData }, operatorName: currentUser.name })
      }).catch(() => {});
    }
    showToast('อัปเดตข้อมูลผู้จัดส่งสินค้า (Supplier) เรียบร้อย');
  };

  const handleDeleteSupplier = (id: string) => {
    setSuppliers(prev => prev.filter(s => s.id !== id));
    fetch(`/api/suppliers/${id}`, { method: 'DELETE' }).catch(() => {});
    showToast('ลบข้อมูลผู้จัดส่งสินค้าเรียบร้อย');
  };

  // Backup Handlers
  const handleTriggerBackup = async () => {
    try {
      const res = await fetch('/api/backups/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ operatorName: currentUser.name })
      });
      const data = await res.json();
      showToast(`สำรองข้อมูลสำเร็จ: ${data.filename || 'backup.json'}`);
    } catch (e) {
      showToast('สร้างไฟล์สำรองข้อมูลเรียบร้อย');
    }
  };

  const handleRestoreBackup = (_filename?: string, backupData?: any) => {
    if (backupData && backupData.products) {
      setProducts(backupData.products);
      if (backupData.documents) setDocuments(backupData.documents);
      showToast('คืนค่าข้อมูลจากไฟล์สำรองเรียบร้อยแล้ว');
    } else {
      showToast('คืนค่าระบบจากไฟล์สำรองเรียบร้อย');
    }
  };

  // Barcode scanned callback
  const handleScanDetected = (code: string) => {
    setScannerOpen(false);
    const matched = products.find(p => p.code === code || p.qrCode === code);
    if (matched) {
      showToast(`พบสินค้า [${matched.code}] ${matched.name} · คงเหลือ ${matched.quantity} ${matched.unit} (฿${matched.sellingPrice})`);
    } else {
      showToast(`สแกนพบรหัส ${code} · ยังไม่มีในระบบ สามารถกดเพิ่มสินค้าใหม่ได้`);
    }
  };

  const lowStockCount = (products || []).filter(p => p.quantity <= p.minQuantity).length;

  const sidebarGroups: {
    groupLabel: string;
    items: { id: AppTabId; label: string; icon: any; count?: number }[];
  }[] = [
    {
      groupLabel: 'คลังสินค้าและงานขาย',
      items: [
        { id: 'inventory' as AppTabId, label: 'เช็คสต็อคสินค้า', icon: Package, count: products.length },
        { id: 'pos' as AppTabId, label: 'ระบบขายหน้าร้าน POS', icon: ShoppingCart }
      ].filter(item => canAccessTab(currentUser, item.id))
    },
    {
      groupLabel: 'ลูกค้าและเอกสารการค้า',
      items: [
        { id: 'customers' as AppTabId, label: 'ลูกค้า / ผู้รับสินค้า', icon: Users, count: customers.length },
        { id: 'suppliers' as AppTabId, label: 'ผู้จัดส่งสินค้า (Supplier)', icon: Factory, count: suppliers.length },
        { id: 'documents' as AppTabId, label: 'เอกสารการค้า (DO/INV/PO)', icon: FileText, count: documents.length },
        { id: 'delivery' as AppTabId, label: 'ติดตามการจัดส่ง Cold Chain', icon: Truck }
      ].filter(item => canAccessTab(currentUser, item.id))
    },
    {
      groupLabel: 'วิเคราะห์และระบบคลาวด์',
      items: [
        { id: 'reports' as AppTabId, label: 'รายงานเคลื่อนไหวและยอดขาย', icon: BarChart3 },
        { id: 'workspace' as AppTabId, label: 'Google Sheets (auzza38)', icon: Sparkles },
        { id: 'ai' as AppTabId, label: 'AI ช่วยวิเคราะห์สต็อค', icon: Bot },
        { id: 'admin' as AppTabId, label: 'จัดการระบบและสิทธิ์ Gmail', icon: ShieldAlert }
      ].filter(item => canAccessTab(currentUser, item.id))
    }
  ].filter(group => group.items.length > 0);

  const getActiveTabTitle = () => {
    switch (activeTab) {
      case 'inventory':
        return { title: 'คลังสินค้าและสต็อคผักปลอดภัย', subtitle: 'จัดการสต็อคสินค้า ปรับ/เติมสต็อค และตรวจสอบสินค้าใกล้หมดแบบเรียลไทม์' };
      case 'pos':
        return { title: 'ระบบขายหน้าร้าน (Point of Sale)', subtitle: 'คิดเงินรวดเร็ว สแกนบาร์โค้ด เชื่อมโยงข้อมูลลูกค้า และพิมพ์ใบเสร็จทันที' };
      case 'documents':
        return { title: 'เอกสารการค้า (ใบส่งของ · ใบวางบิล · ใบเสร็จ · PO)', subtitle: 'ออกเอกสารการค้าโดยดึงข้อมูลลูกค้า/ผู้รับสินค้า และผู้จัดส่งสินค้า (Supplier) อัตโนมัติ' };
      case 'customers':
        return { title: 'ลูกค้า / ผู้รับสินค้า (เชื่อมโยงเอกสารการค้า)', subtitle: 'จัดการข้อมูลลูกค้า ผู้รับมอบสินค้า ที่อยู่จัดส่ง และออกเอกสารการค้าได้ทันที' };
      case 'suppliers':
        return { title: 'ผู้จัดส่งสินค้า (Supplier) & เอกสารคู่ค้า', subtitle: 'จัดการข้อมูลผู้จัดส่งสินค้า ที่อยู่จัดส่ง และออกเอกสารการค้าได้ทันที' };
      case 'delivery':
        return { title: 'ติดตามสถานะการจัดส่ง (Cold Chain Logistics)', subtitle: 'ตรวจสอบสถานะการเตรียมผักสดและการขนส่งควบคุมอุณหภูมิถึงมือลูกค้า' };
      case 'reports':
        return { title: 'รายงานการเคลื่อนไหวและสรุปยอดขาย', subtitle: 'วิเคราะห์ยอดรับเข้า เบิกออก และสินค้าขายดีแยกตามรายสัปดาห์ เดือน และปี' };
      case 'workspace':
        return { title: 'เชื่อมต่อ Google Sheets คลังสินค้าหลัก', subtitle: 'ซิงค์และส่งออกตารางสต็อคไปยังบัญชี auzza38@gmail.com' };
      case 'ai':
        return { title: 'ผู้ช่วย AI วิเคราะห์สต็อคและแผนการสั่งซื้อ', subtitle: 'ถาม-ตอบและวิเคราะห์ข้อมูลคลังสินค้าอัจฉริยะด้วย Gemini' };
      case 'admin':
        return { title: 'ตั้งค่าระบบและจัดการสิทธิ์ Gmail (Master Admin)', subtitle: `จัดการสิทธิ์เข้าใช้งานเมนู อนุมัติ ระงับ และสำรองข้อมูลโดย ${MASTER_ADMIN_EMAIL}` };
    }
  };

  const activeHeaderInfo = getActiveTabTitle();

  // Outer 16:9 Stage Wrapper
  const outerShellClass = isFrame16x9
    ? 'min-h-screen bg-[#E9E4D6] lg:h-screen lg:overflow-hidden lg:flex lg:items-center lg:justify-center lg:p-3 text-[#23311D]'
    : 'min-h-screen bg-[#F7F5EF] text-[#23311D] flex flex-col justify-between';

  const frameClass = isFrame16x9
    ? 'w-full max-w-[1440px] min-h-screen lg:min-h-0 lg:aspect-video lg:max-h-[calc(100vh-24px)] lg:max-w-[calc((100vh-24px)*16/9)] flex flex-col bg-[#F7F5EF] lg:rounded-2xl lg:border lg:border-[#D9D3C2] lg:shadow-xl overflow-hidden'
    : 'flex-1 flex flex-col';

  return (
    <div className={outerShellClass}>
      {/* Toast Notification Banner */}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 bg-[#263E1A] text-white px-4 py-3 rounded-xl shadow-lg border border-[#5A8F3E] text-xs font-medium flex items-center gap-2.5 animate-in fade-in duration-150">
          <CheckCircle2 className="w-4 h-4 text-[#77BF6E] shrink-0" />
          <span>{toastMessage}</span>
          <button onClick={() => setToastMessage(null)} className="text-white/70 hover:text-white ml-2">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className={frameClass}>
        {!isAuthenticated ? (
          <LoginScreen
            users={users}
            onAuthenticated={handleAuthenticated}
            onRegisterGmailUser={handleRegisterGmailUser}
          />
        ) : (
          <>
            {/* Top Minimal Navigation Bar */}
            <Header
              activeTab={activeTab}
              setActiveTab={setActiveTab}
              currentUser={currentUser}
              users={users}
              onSwitchUser={user => {
                setCurrentUser(user);
                showToast(`สลับผู้ใช้งานเป็น ${user.name} (${user.email})`);
              }}
              onOpenLoginModal={() => setLoginModalOpen(true)}
              onSignOut={handleSignOut}
              notifications={notifications}
              onOpenScanner={() => setScannerOpen(true)}
              lowStockCount={lowStockCount}
              onOpenBrandBoard={() => setBrandBoardModalOpen(true)}
              isFrame16x9={isFrame16x9}
              onToggleFrame16x9={() => setIsFrame16x9(prev => !prev)}
            />

            {/* Workspace Container inside 16:9 Frame: Left Scrollable Sidebar + Right Scrollable Content */}
            <div
              className={`flex-1 flex gap-4 p-3 sm:p-4 ${
                isFrame16x9 ? 'min-h-0 overflow-hidden' : 'max-w-[1440px] w-full mx-auto items-start'
              }`}
            >
              {/* Left Categorized Sidebar Navigation (Desktop) */}
              <aside
                className={`hidden lg:flex flex-col w-60 shrink-0 bg-white rounded-2xl border border-[#E6E2D6] p-3.5 space-y-4 ${
                  isFrame16x9 ? 'h-full overflow-y-auto' : 'sticky top-20'
                }`}
              >
                {/* Brand Identity Summary Header */}
                <div className="pb-3 border-b border-[#E6E2D6]">
                  <KaenGreenLogo size="sm" showSubtitle={true} />
                  <p className="text-[11px] text-[#6B665B] mt-1.5 leading-snug">
                    ผักสด ปลอดภัย ใส่ใจทุกครอบครัว ส่งตรงจากเกษตรกรชาวขอนแก่น
                  </p>
                </div>

                {/* Menu Groups */}
                <div className="space-y-4">
                  {sidebarGroups.map((group, gIdx) => (
                    <div key={gIdx} className="space-y-1">
                      <p className="px-2 text-[10px] font-semibold text-[#8B5E34] tracking-wide mb-1">
                        {group.groupLabel}
                      </p>
                      {group.items.map(item => {
                        const Icon = item.icon;
                        const isActive = activeTab === item.id;
                        return (
                          <button
                            key={item.id}
                            onClick={() => setActiveTab(item.id)}
                            className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs font-medium transition-colors text-left ${
                              isActive
                                ? 'bg-[#5A8F3E] text-white font-semibold'
                                : 'text-[#23311D] hover:bg-[#F7F5EF]'
                            }`}
                          >
                            <div className="flex items-center gap-2 truncate">
                              <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-white' : 'text-[#5A8F3E]'}`} />
                              <span className="truncate">{item.label}</span>
                            </div>
                            {item.count !== undefined && (
                              <span
                                className={`text-[10px] font-mono tabular-nums ${
                                  isActive ? 'text-white/90' : 'text-[#8B5E34]'
                                }`}
                              >
                                {item.count}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>

                {/* KAEN GREEN Brand Concept & Packaging Preview Card */}
                <div className="pt-3 border-t border-[#E6E2D6] mt-auto">
                  <div
                    onClick={() => setBrandBoardModalOpen(true)}
                    className="group cursor-pointer rounded-xl bg-[#F7F5EF] border border-[#E6E2D6] p-2 space-y-1.5 hover:border-[#5A8F3E] transition-colors"
                  >
                    <div className="aspect-video rounded-lg overflow-hidden bg-white border border-[#E6E2D6] relative">
                      <img
                        src="/assets/aistudio/ChatGPT_Image_25__._._2569_17_08_27_d8eb9991.png"
                        alt="KAEN GREEN Brand Concept & Packaging"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    </div>
                    <div className="flex items-center justify-between px-0.5">
                      <div>
                        <p className="text-[11px] font-semibold text-[#263E1A]">Brand Identity & Pack</p>
                        <p className="text-[10px] text-[#8B5E34]">ดูบอร์ดแบรนด์และบรรจุภัณฑ์</p>
                      </div>
                      <Eye className="w-3.5 h-3.5 text-[#5A8F3E]" />
                    </div>
                  </div>
                </div>
              </aside>

              {/* Main Content Viewport */}
              <main
                className={`flex-1 min-w-0 space-y-4 ${
                  isFrame16x9 ? 'h-full overflow-y-auto pr-1' : ''
                }`}
              >
                {/* Contextual Page Header Banner */}
                <div className="bg-white rounded-2xl border border-[#E6E2D6] px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-[11px] text-[#8B5E34] font-medium mb-0.5">
                      <span>KAEN GREEN</span>
                      <span aria-hidden="true">·</span>
                      <span>มาตรฐาน GAP / Q / Organic Thailand</span>
                      <span aria-hidden="true">·</span>
                      <span>ขอนแก่น</span>
                    </div>
                    <h1 className="text-base sm:text-lg font-bold text-[#263E1A] tracking-tight">
                      {activeHeaderInfo.title}
                    </h1>
                    <p className="text-xs text-[#6B665B]">
                      {activeHeaderInfo.subtitle}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => setBrandBoardModalOpen(true)}
                      className="px-3 py-1.5 bg-[#F7F5EF] hover:bg-[#EFECE2] text-[#263E1A] border border-[#E6E2D6] rounded-xl text-xs font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <Leaf className="w-3.5 h-3.5 text-[#5A8F3E]" />
                      <span>ข้อมูลแบรนด์ & แพ็กเกจจิ้ง</span>
                    </button>
                  </div>
                </div>

                {/* Active View Module */}
                {activeTab === 'inventory' && (
                  <InventoryView
                    products={products}
                    movements={movements}
                    onSaveProduct={handleSaveProduct}
                    onDeleteProduct={handleDeleteProduct}
                    onOpenScanner={() => setScannerOpen(true)}
                    currentUser={currentUser}
                  />
                )}

                {activeTab === 'pos' && (
                  <PosView
                    products={products}
                    customers={customers}
                    onCompleteSale={handleCompleteSale}
                    onOpenScanner={() => setScannerOpen(true)}
                    currentUser={currentUser}
                    onGoToHome={() => setActiveTab('inventory')}
                  />
                )}

                {activeTab === 'documents' && (
                  <DocumentManager
                    documents={documents}
                    products={products}
                    customers={customers}
                    suppliers={suppliers}
                    onCreateDocument={handleCreateDocument}
                    onAddCustomer={handleAddCustomer}
                    onAddSupplier={handleAddSupplier}
                    onUpdateDeliveryStatus={handleUpdateDeliveryStatus}
                    currentUser={currentUser}
                    initialCustomerForDoc={initialCustomerForDoc}
                    onClearInitialCustomerForDoc={() => setInitialCustomerForDoc(null)}
                    initialFilterCustomerId={initialFilterCustomerId}
                    onClearFilterCustomerId={() => setInitialFilterCustomerId(null)}
                    initialSupplierForDoc={initialSupplierForDoc}
                    onClearInitialSupplierForDoc={() => setInitialSupplierForDoc(null)}
                    initialFilterSupplierId={initialFilterSupplierId}
                    onClearFilterSupplierId={() => setInitialFilterSupplierId(null)}
                    onNavigateToCustomers={() => setActiveTab('customers')}
                    onNavigateToSuppliers={() => setActiveTab('suppliers')}
                  />
                )}

                {activeTab === 'customers' && (
                  <CustomerManager
                    customers={customers}
                    documents={documents}
                    onAddCustomer={handleAddCustomer}
                    onUpdateCustomer={handleUpdateCustomer}
                    onDeleteCustomer={handleDeleteCustomer}
                    onIssueDocumentForCustomer={(customer, docType) => {
                      setInitialCustomerForDoc({ customer, docType });
                      setActiveTab('documents');
                    }}
                    onOpenDocumentsTabForCustomer={customer => {
                      setInitialFilterCustomerId(customer.id);
                      setActiveTab('documents');
                    }}
                  />
                )}

                {activeTab === 'suppliers' && (
                  <SupplierManager
                    suppliers={suppliers}
                    documents={documents}
                    onAddSupplier={handleAddSupplier}
                    onUpdateSupplier={handleUpdateSupplier}
                    onDeleteSupplier={handleDeleteSupplier}
                    onIssueDocumentForSupplier={(supplier, docType) => {
                      setInitialSupplierForDoc({ supplier, docType });
                      setActiveTab('documents');
                    }}
                    onOpenDocumentsTabForSupplier={supplier => {
                      setInitialFilterSupplierId(supplier.id);
                      setActiveTab('documents');
                    }}
                  />
                )}

                {activeTab === 'reports' && (
                  <ReportsView
                    movements={movements}
                    products={products}
                    documents={documents}
                  />
                )}

                {activeTab === 'delivery' && (
                  <DeliveryTracker
                    documents={documents}
                    onUpdateDeliveryStatus={handleUpdateDeliveryStatus}
                  />
                )}

                {activeTab === 'admin' && (
                  <AdminBackoffice
                    users={users}
                    onApproveUser={handleApproveUser}
                    onToggleSuspendUser={handleToggleSuspendUser}
                    onAddUser={handleAddUser}
                    onDeleteUser={handleDeleteUser}
                    onUpdateUserPermissions={handleUpdateUserPermissions}
                    currentUser={currentUser}
                    logs={logs}
                    onTriggerBackup={handleTriggerBackup}
                    onRestoreBackup={handleRestoreBackup}
                  />
                )}

                {activeTab === 'workspace' && (
                  <GoogleDriveSync
                    products={products}
                    documents={documents}
                    googleAccessToken={googleAccessToken}
                    currentUserEmail={currentUser.email}
                  />
                )}

                {activeTab === 'ai' && <GeminiAssistant />}
              </main>
            </div>

            {/* Compact Footer matching KAEN GREEN aesthetic */}
            <footer className="shrink-0 bg-[#5A8F3E] text-white py-2.5 px-4 sm:px-6 border-t border-[#436E2C]">
              <div className="flex flex-col md:flex-row items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-2.5">
                  <span className="font-display font-bold text-xs tracking-wide">KAEN GREEN</span>
                  <span aria-hidden="true" className="text-white/60">·</span>
                  <span className="text-white/90">ผักปลอดภัยจากไทขอนแก่น</span>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-white/95">
                  <span className="flex items-center gap-1">
                    <Clock className="w-3 h-3 text-[#F2C94C]" />
                    <span>ส่งได้ทุกวัน 07:00 - 18:00 น.</span>
                  </span>
                  <span>LINE: @kaengreen</span>
                  <span className="flex items-center gap-1">
                    <Phone className="w-3 h-3 text-[#F2C94C]" />
                    <span className="tabular-nums">082-369-2868</span>
                  </span>
                  <span>FB: Kaen Green</span>
                  <span className="flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-[#F2C94C]" />
                    <span>ปลูกที่ขอนแก่น ส่งความสดถึงคุณ</span>
                  </span>
                </div>
              </div>
            </footer>
          </>
        )}
      </div>

      {/* Brand Concept & Packaging Modal */}
      {brandBoardModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#23311D]/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-[#F7F5EF] rounded-2xl max-w-5xl w-full p-5 sm:p-6 shadow-2xl border border-[#E6E2D6] my-8 space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-[#E6E2D6]">
              <div className="flex items-center gap-3">
                <KaenGreenLogo size="sm" showSubtitle={false} />
                <span className="text-xs text-[#8B5E34]">
                  · บอร์ดอัตลักษณ์แบรนด์ แพ็กเกจจิ้ง และมาตรฐานผักปลอดภัยจากไทขอนแก่น
                </span>
              </div>
              <button
                onClick={() => setBrandBoardModalOpen(false)}
                className="p-1.5 rounded-lg bg-white hover:bg-[#EFECE2] text-[#23311D] border border-[#E6E2D6] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl overflow-hidden border border-[#E6E2D6] bg-white">
              <img
                src="/assets/aistudio/ChatGPT_Image_25__._._2569_17_08_27_d8eb9991.png"
                alt="KAEN GREEN Brand Identity & Packaging Variants"
                referrerPolicy="no-referrer"
                className="w-full h-auto object-contain"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="bg-white p-4 rounded-xl border border-[#E6E2D6] space-y-2">
                <p className="font-semibold text-[#263E1A]">โทนสีประจำแบรนด์ (Brand Palette)</p>
                <div className="flex items-center gap-2 pt-1">
                  <div className="flex-1 text-center">
                    <div className="h-7 rounded-md bg-[#5A8F3E] mb-1" />
                    <span className="font-mono text-[10px] text-[#6B665B]">#5A8F3E</span>
                  </div>
                  <div className="flex-1 text-center">
                    <div className="h-7 rounded-md bg-[#77BF6E] mb-1" />
                    <span className="font-mono text-[10px] text-[#6B665B]">#77BF6E</span>
                  </div>
                  <div className="flex-1 text-center">
                    <div className="h-7 rounded-md bg-[#F2C94C] mb-1" />
                    <span className="font-mono text-[10px] text-[#6B665B]">#F2C94C</span>
                  </div>
                  <div className="flex-1 text-center">
                    <div className="h-7 rounded-md bg-[#8B5E34] mb-1" />
                    <span className="font-mono text-[10px] text-[#6B665B]">#8B5E34</span>
                  </div>
                  <div className="flex-1 text-center">
                    <div className="h-7 rounded-md bg-[#F7F5EF] border border-[#E6E2D6] mb-1" />
                    <span className="font-mono text-[10px] text-[#6B665B]">#F7F5EF</span>
                  </div>
                </div>
              </div>

              <div className="bg-white p-4 rounded-xl border border-[#E6E2D6] space-y-1.5">
                <p className="font-semibold text-[#263E1A]">รูปแบบบรรจุภัณฑ์ (Packaging Variants)</p>
                <p className="text-[#6B665B]">
                  Salad Mix Bag (150 g.) · Premium Pack (100–250 g.) · Herb Cup (50 g.) · Family Box (500 g.) · B2B Solution Box (HoReCa)
                </p>
              </div>

              <div className="bg-white p-4 rounded-xl border border-[#E6E2D6] space-y-1.5">
                <p className="font-semibold text-[#263E1A]">กลุ่มลูกค้าและมาตรฐาน (Certified & Trusted)</p>
                <p className="text-[#6B665B]">
                  โรงแรม & ร้านอาหาร (Ad Lib Khon Kaen / HoReCa) · พนักงานออฟฟิศ · คุณแม่และครอบครัว · มาตรฐาน GAP, Q, Organic Thailand
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Login Switcher Modal */}
      <LoginModal
        isOpen={loginModalOpen}
        users={users}
        currentUser={currentUser}
        onLogin={(user, token) => {
          setCurrentUser(user);
          if (token !== undefined) setGoogleAccessToken(token);
          setLoginModalOpen(false);
          showToast(`สลับบัญชีเป็น ${user.name} (${user.email})`);
        }}
        onRegisterNewMember={handleRegisterGmailUser}
        onClose={() => setLoginModalOpen(false)}
      />

      {/* Barcode/QR Camera Scanner Modal */}
      <ScannerModal
        isOpen={scannerOpen}
        onScanSuccess={handleScanDetected}
        onClose={() => setScannerOpen(false)}
      />
    </div>
  );
};

export default App;
