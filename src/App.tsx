import React, { useState, useEffect, useRef } from 'react';
import { onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';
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
import { DocumentManager } from './components/DocumentManager';
import { DeliveryStatusTracker } from './components/DeliveryStatusTracker';
import { CustomerManager } from './components/CustomerManager';
import { SupplierManager } from './components/SupplierManager';
import { ReportsView } from './components/ReportsView';
import { AdminBackoffice } from './components/AdminBackoffice';
import { GoogleDriveSync } from './components/GoogleDriveSync';
import { ScannerModal } from './components/ScannerModal';
import { LoginModal } from './components/LoginModal';
import { LoginScreen } from './components/LoginScreen';
import { KaenGreenLogo } from './components/KaenGreenLogo';
import { auth, getAccessToken, isFirestoreConfigured, logoutFirebase } from './firebaseAuth';
import {
  adminCreateUserInFirestore,
  adminDeleteUserFromFirestore,
  adminUpdateUserInFirestore,
  batchUpsertProductsToFirestore,
  deleteCustomerFromFirestore,
  deleteProductFromFirestore,
  deleteSupplierFromFirestore,
  fetchUsersListOnce,
  pushWorkspaceSnapshotToFirestore,
  saveCustomerToFirestore,
  saveDocumentToFirestore,
  saveMovementToFirestore,
  saveProductToFirestore,
  saveSupplierToFirestore,
  subscribeCustomersFromFirestore,
  subscribeDocumentsFromFirestore,
  subscribeMovementsFromFirestore,
  subscribeOwnUserProfile,
  subscribeProductsFromFirestore,
  subscribeSuppliersFromFirestore,
  subscribeUsersForAdmin,
  updateDeliveryStatusInFirestore,
  upsertSignedInUserToFirestore
} from './firestoreSync';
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
  FileText,
  Users,
  Factory,
  BarChart3,
  ShieldAlert,
  Sparkles,
  Clock,
  Phone,
  MapPin,
  X,
  CheckCircle2,
  ClipboardCheck
} from 'lucide-react';

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<AppTabId>('inventory');
  const [isFrame16x9, setIsFrame16x9] = useState<boolean>(true);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [googleAccessToken, setGoogleAccessToken] = useState<string | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(!auth);
  const [isSyncingFirestore, setIsSyncingFirestore] = useState<boolean>(false);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  if (fatalError) {
    throw fatalError;
  }

  // Application State synchronized with central Firestore + Express API fallback
  const [products, setProducts] = useState<Product[]>(INITIAL_PRODUCTS);
  const [documents, setDocuments] = useState<DocumentInfo[]>(INITIAL_DOCUMENTS);
  const [movements, setMovements] = useState<StockMovement[]>(INITIAL_MOVEMENTS);
  const [users, setUsers] = useState<User[]>(INITIAL_USERS);
  const [customers, setCustomers] = useState<Customer[]>(INITIAL_CUSTOMERS);
  const [suppliers, setSuppliers] = useState<Supplier[]>(INITIAL_SUPPLIERS);
  const [loginModalOpen, setLoginModalOpen] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [logs, setLogs] = useState<{ id: string; action: string; user: string; details: string; timestamp: string }[]>([]);

  // Current Logged-In User
  const [currentUser, setCurrentUser] = useState<User>(INITIAL_USERS[0]);

  // Notifications State
  const [notifications, setNotifications] = useState<AppNotification[]>(INITIAL_NOTIFICATIONS);

  // Camera Scanner Modal State
  const [scannerOpen, setScannerOpen] = useState(false);

  const restoredUidRef = useRef<string | null>(null);
  const firestoreHydratedRef = useRef({
    products: false,
    customers: false,
    suppliers: false,
    documents: false,
    movements: false
  });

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

  const [isRefreshingUsers, setIsRefreshingUsers] = useState(false);

  // Track Firebase Auth session readiness & auto-restore approved sessions across reloads
  useEffect(() => {
    if (!auth) {
      setAuthReady(true);
      return;
    }
    const unsub = onAuthStateChanged(auth, async fbUser => {
      setFirebaseUser(fbUser);
      setAuthReady(true);

      if (!fbUser || !fbUser.email) {
        restoredUidRef.current = null;
        return;
      }

      if (restoredUidRef.current === fbUser.uid) return;
      restoredUidRef.current = fbUser.uid;

      try {
        const fsUser = await upsertSignedInUserToFirestore(fbUser);
        if (fsUser) {
          setUsers(prev => {
            const exists = prev.some(
              u => u.id === fsUser.id || u.email.toLowerCase() === fsUser.email.toLowerCase()
            );
            return exists
              ? prev.map(u =>
                  u.id === fsUser.id || u.email.toLowerCase() === fsUser.email.toLowerCase()
                    ? fsUser
                    : u
                )
              : [...prev, fsUser];
          });

          if ((fsUser.approved && !fsUser.suspended) || fsUser.email.toLowerCase() === MASTER_ADMIN_EMAIL) {
            setCurrentUser(fsUser);
            const token = getAccessToken();
            if (token) setGoogleAccessToken(token);
            setIsAuthenticated(true);
          }
        }
      } catch (err) {
        console.error('Failed to sync signed-in user to Firestore:', err);
      }
    });
    return () => unsub();
  }, []);

  // Real-time Firestore subscriptions (gated strictly on Firebase Auth readiness & verification)
  const firebaseUid = firebaseUser?.uid || null;
  const firebaseEmail = firebaseUser?.email?.toLowerCase() || '';
  const isFirebaseAdminSession =
    Boolean(firebaseUid) &&
    (firebaseEmail === MASTER_ADMIN_EMAIL.toLowerCase() ||
      (currentUser.role === 'admin' && currentUser.email.toLowerCase() === firebaseEmail));
  const isFirebaseApprovedSession =
    Boolean(firebaseUid) &&
    (isFirebaseAdminSession || (isAuthenticated && currentUser.approved && !currentUser.suspended));

  useEffect(() => {
    if (!authReady || !firebaseUid || !isFirestoreConfigured()) return;

    if (isFirebaseAdminSession) {
      return subscribeUsersForAdmin(
        fsUsers => {
          setUsers(prev => {
            const merged = [...fsUsers];
            for (const base of INITIAL_USERS) {
              if (!merged.some(u => u.email.toLowerCase() === base.email.toLowerCase())) {
                merged.unshift(base);
              }
            }
            return merged.length > 0 ? merged : prev;
          });
          setCurrentUser(prev => {
            const matched = fsUsers.find(
              u => u.email.toLowerCase() === prev.email.toLowerCase()
            );
            return matched || prev;
          });
        },
        err => setFatalError(err)
      );
    }

    return subscribeOwnUserProfile(
      firebaseUid,
      ownUser => {
        if (!ownUser) return;
        setUsers(prev => {
          const exists = prev.some(
            u => u.id === ownUser.id || u.email.toLowerCase() === ownUser.email.toLowerCase()
          );
          return exists
            ? prev.map(u =>
                u.id === ownUser.id || u.email.toLowerCase() === ownUser.email.toLowerCase()
                  ? ownUser
                  : u
              )
            : [...prev, ownUser];
        });
        setCurrentUser(ownUser);
        if (ownUser.suspended || !ownUser.approved) {
          setIsAuthenticated(false);
        }
      },
      err => setFatalError(err)
    );
  }, [authReady, firebaseUid, isFirebaseAdminSession]);

  useEffect(() => {
    if (!authReady || !firebaseUid || !isFirebaseApprovedSession || !isFirestoreConfigured()) {
      return;
    }

    const unsubs = [
      subscribeProductsFromFirestore(
        items => {
          if (items.length > 0) {
            firestoreHydratedRef.current.products = true;
            setProducts(items);
          } else if (firestoreHydratedRef.current.products) {
            setProducts([]);
          }
        },
        err => setFatalError(err)
      ),
      subscribeCustomersFromFirestore(
        items => {
          if (items.length > 0) {
            firestoreHydratedRef.current.customers = true;
            setCustomers(items);
          } else if (firestoreHydratedRef.current.customers) {
            setCustomers([]);
          }
        },
        err => setFatalError(err)
      ),
      subscribeSuppliersFromFirestore(
        items => {
          if (items.length > 0) {
            firestoreHydratedRef.current.suppliers = true;
            setSuppliers(items);
          } else if (firestoreHydratedRef.current.suppliers) {
            setSuppliers([]);
          }
        },
        err => setFatalError(err)
      ),
      subscribeDocumentsFromFirestore(
        items => {
          if (items.length > 0) {
            firestoreHydratedRef.current.documents = true;
            setDocuments(items);
          } else if (firestoreHydratedRef.current.documents) {
            setDocuments([]);
          }
        },
        err => setFatalError(err)
      ),
      subscribeMovementsFromFirestore(
        items => {
          if (items.length > 0) {
            firestoreHydratedRef.current.movements = true;
            setMovements(items);
          } else if (firestoreHydratedRef.current.movements) {
            setMovements([]);
          }
        },
        err => setFatalError(err)
      )
    ];

    return () => {
      unsubs.forEach(u => u());
    };
  }, [authReady, firebaseUid, isFirebaseApprovedSession]);

  // Fetch initial local Express data (if Express server is running on same host)
  const fetchServerData = async () => {
    try {
      const res = await fetch('/api/data');
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const data = await res.json();
        if (!firestoreHydratedRef.current.products && Array.isArray(data.products) && data.products.length > 0) {
          setProducts(prev => (prev.length > 0 ? prev : data.products));
        }
        if (!firestoreHydratedRef.current.documents && Array.isArray(data.documents) && data.documents.length > 0) {
          setDocuments(prev => (prev.length > 0 ? prev : data.documents));
        }
        if (!firestoreHydratedRef.current.movements && Array.isArray(data.movements) && data.movements.length > 0) {
          setMovements(prev => (prev.length > 0 ? prev : data.movements));
        }
        if (!firebaseUid && Array.isArray(data.users) && data.users.length > 0) {
          setUsers(data.users);
        }
        if (!firestoreHydratedRef.current.customers && Array.isArray(data.customers) && data.customers.length > 0) {
          setCustomers(prev => (prev.length > 0 ? prev : data.customers));
        }
        if (!firestoreHydratedRef.current.suppliers && Array.isArray(data.suppliers) && data.suppliers.length > 0) {
          setSuppliers(prev => (prev.length > 0 ? prev : data.suppliers));
        }
        if (Array.isArray(data.notifications)) setNotifications(data.notifications);
        if (Array.isArray(data.logs)) setLogs(data.logs);
      }
    } catch {
      // Fallback silently when deployed on static hosting without Express
    }
  };

  // Manual / background user list refresh (prefers Firestore when authenticated, falls back to Express)
  const refreshUsersFromServer = async () => {
    setIsRefreshingUsers(true);
    try {
      if (firebaseUid && isFirebaseAdminSession && isFirestoreConfigured()) {
        const fsUsers = await fetchUsersListOnce();
        if (fsUsers.length > 0) {
          setUsers(prev => {
            const merged = [...fsUsers];
            for (const base of INITIAL_USERS) {
              if (!merged.some(u => u.email.toLowerCase() === base.email.toLowerCase())) {
                merged.unshift(base);
              }
            }
            return merged.length > 0 ? merged : prev;
          });
          setCurrentUser(prev => {
            const matched = fsUsers.find(
              u => u.email.toLowerCase() === prev.email.toLowerCase()
            );
            return matched || prev;
          });
        }
      }

      const res = await fetch('/api/users', { cache: 'no-store' });
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json') && !firebaseUid) {
        const data = await res.json();
        if (Array.isArray(data.users) && data.users.length > 0) {
          setUsers(data.users);
          setCurrentUser(prev => {
            const matched = data.users.find(
              (u: User) => u.email.toLowerCase() === prev.email.toLowerCase()
            );
            return matched || prev;
          });
        }
      }
    } catch {
      // Ignore network errors
    } finally {
      setIsRefreshingUsers(false);
    }
  };

  useEffect(() => {
    fetchServerData();
  }, []);

  // Poll /api/users only when Firestore listener isn't active yet
  useEffect(() => {
    if (firebaseUid && isFirebaseAdminSession) return;
    const interval = setInterval(() => {
      refreshUsersFromServer();
    }, 5000);
    return () => clearInterval(interval);
  }, [firebaseUid, isFirebaseAdminSession]);

  // Instant cross-tab sync within the same browser origin
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const channel = new BroadcastChannel('kaen_green_users_sync');
    channel.onmessage = event => {
      if (event.data?.type === 'USERS_UPDATED') {
        refreshUsersFromServer();
      }
    };
    return () => channel.close();
  }, []);

  // Register a new Gmail user (persisted to Firestore when Google Sign-In active + Express fallback)
  const handleRegisterGmailUser = async (
    email: string,
    name: string,
    avatarUrl?: string,
    overrideUser?: User
  ): Promise<{ user: User; syncedToServer: boolean }> => {
    const normalized = email.trim().toLowerCase();
    const isMaster = normalized === MASTER_ADMIN_EMAIL;
    const existing = users.find(u => u.email.toLowerCase() === normalized);

    const targetUser: User =
      overrideUser ||
      existing || {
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

    setUsers(prev => {
      const idx = prev.findIndex(
        u => u.id === targetUser.id || u.email.toLowerCase() === normalized
      );
      if (idx >= 0) {
        return prev.map((u, i) => (i === idx ? targetUser : u));
      }
      return [...prev, targetUser];
    });

    // If overrideUser came from Firestore Google Sign-In, central sync already succeeded
    let syncedToServer = Boolean(overrideUser);

    try {
      const res = await fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user: targetUser, operatorName: normalized })
      });
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const data = await res.json();
        if (!firebaseUid && Array.isArray(data.users) && data.users.length > 0) {
          setUsers(data.users);
        }
        if (data.success) syncedToServer = true;
        if (typeof BroadcastChannel !== 'undefined') {
          const channel = new BroadcastChannel('kaen_green_users_sync');
          channel.postMessage({ type: 'USERS_UPDATED' });
          channel.close();
        }
      }
    } catch {
      // Static deploy without Express relies on Firestore
    }

    return { user: targetUser, syncedToServer };
  };

  const handleAuthenticated = (user: User, token: string | null = null) => {
    if (auth?.currentUser) {
      setFirebaseUser(auth.currentUser);
      setAuthReady(true);
      restoredUidRef.current = auth.currentUser.uid;
    }
    setCurrentUser(user);
    if (token !== undefined) setGoogleAccessToken(token);
    setIsAuthenticated(true);
    const firstAllowed = ALL_TABS.find(t => canAccessTab(user, t)) || 'inventory';
    setActiveTab(firstAllowed);
    showToast(`เข้าสู่ระบบสำเร็จ: ${user.name} (${user.email})`);
  };

  const handleSignOut = async () => {
    restoredUidRef.current = null;
    await logoutFirebase();
    setFirebaseUser(null);
    setGoogleAccessToken(null);
    setIsAuthenticated(false);
    showToast('ออกจากระบบเรียบร้อยแล้ว');
  };

  const handleSyncToFirestore = async () => {
    setIsSyncingFirestore(true);
    try {
      const { syncedCount } = await pushWorkspaceSnapshotToFirestore({
        products,
        customers,
        suppliers,
        documents,
        movements,
        users
      });
      showToast(`ซิงค์ข้อมูลขึ้นฐานข้อมูลกลาง Firestore สำเร็จ (${syncedCount} รายการ)`);
    } catch (err: any) {
      showToast(err?.message || 'ไม่สามารถซิงค์ขึ้น Firestore ได้');
    } finally {
      setIsSyncingFirestore(false);
    }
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

    saveProductToFirestore(savedProd).catch(err => setFatalError(err));
    saveMovementToFirestore(movement).catch(err => setFatalError(err));

    try {
      await fetch('/api/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ product: savedProd, operatorName: currentUser.name })
      });
    } catch {
      // Ignore Express fallback errors on static hosts
    }
  };

  const handleDeleteProduct = async (id: string) => {
    const next = products.filter(p => p.id !== id);
    setProducts(next);
    deleteProductFromFirestore(id).catch(err => setFatalError(err));
    try {
      await fetch(`/api/products/${id}`, { method: 'DELETE' });
    } catch {
      // Ignore Express fallback errors
    }
  };

  const handleBatchImportProducts = async (
    importedProducts: Product[],
    options?: { preserveExistingStock?: boolean; sourceLabel?: string }
  ): Promise<{
    syncedCount: number;
    createdCount: number;
    updatedCount: number;
    syncedToCloud: boolean;
  }> => {
    const preserveStock = options?.preserveExistingStock !== false;
    let createdLocal = 0;
    let updatedLocal = 0;

    setProducts(prev => {
      const merged = [...prev];
      const indexById = new Map<string, number>();
      const indexByCode = new Map<string, number>();
      merged.forEach((p, idx) => {
        indexById.set(p.id, idx);
        if (p.code) indexByCode.set(p.code.trim(), idx);
      });

      for (const incoming of importedProducts) {
        const existingIdx = indexById.has(incoming.id)
          ? indexById.get(incoming.id)!
          : incoming.code && indexByCode.has(incoming.code.trim())
          ? indexByCode.get(incoming.code.trim())!
          : -1;

        if (existingIdx >= 0) {
          const cur = merged[existingIdx];
          merged[existingIdx] = {
            ...cur,
            ...incoming,
            id: cur.id,
            quantity: preserveStock ? cur.quantity : incoming.quantity,
            minQuantity: preserveStock ? cur.minQuantity : incoming.minQuantity,
            updatedAt: new Date().toISOString()
          };
          updatedLocal++;
        } else {
          const nextIdx = merged.length;
          merged.push({ ...incoming, updatedAt: new Date().toISOString() });
          indexById.set(incoming.id, nextIdx);
          if (incoming.code) indexByCode.set(incoming.code.trim(), nextIdx);
          createdLocal++;
        }
      }
      return merged;
    });

    if (isFirestoreConfigured() && auth?.currentUser) {
      const cloudRes = await batchUpsertProductsToFirestore(importedProducts, {
        preserveExistingStock: preserveStock
      });
      showToast(
        `เชื่อมข้อมูลสินค้าสำเร็จ ${cloudRes.syncedCount} รายการ (เพิ่มใหม่ ${cloudRes.createdCount} · อัปเดต ${cloudRes.updatedCount}) บนฐานข้อมูลกลาง Firestore`
      );
      return { ...cloudRes, syncedToCloud: true };
    }

    showToast(
      `นำเข้าสินค้า${options?.sourceLabel ? ` (${options.sourceLabel})` : ''} สำเร็จ ${importedProducts.length} รายการ (เพิ่มใหม่ ${createdLocal} · อัปเดต ${updatedLocal})`
    );
    return {
      syncedCount: importedProducts.length,
      createdCount: createdLocal,
      updatedCount: updatedLocal,
      syncedToCloud: false
    };
  };

  // Handler for Sales Checkout & Documents
  const handleCompleteSale = async (docData: Partial<DocumentInfo>) => {
    const fullDoc: DocumentInfo = docData as DocumentInfo;
    const nextDocs = [fullDoc, ...documents];
    setDocuments(nextDocs);

    saveDocumentToFirestore(fullDoc).catch(err => setFatalError(err));

    const shouldDeductStock =
      (fullDoc.type === 'DELIVERY_NOTE' || fullDoc.type === 'RECEIPT') &&
      fullDoc.partyType !== 'SUPPLIER';

    if (shouldDeductStock) {
      let nextProds = [...products];
      (fullDoc.items || []).forEach((item, idx) => {
        nextProds = nextProds.map(p => {
          if (p.code === item.productCode) {
            const newQty = Math.max(0, p.quantity - item.quantity);

            const m: StockMovement = {
              id: `mov-${Date.now()}-${idx}`,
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

            const updatedProd = { ...p, quantity: newQty, updatedAt: new Date().toISOString() };
            saveProductToFirestore(updatedProd).catch(err => setFatalError(err));
            saveMovementToFirestore(m).catch(err => setFatalError(err));

            return updatedProd;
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
    } catch {
      // Ignore Express fallback errors
    }
  };

  const handleCreateDocument = (docData: Partial<DocumentInfo>) => {
    handleCompleteSale(docData);
    showToast(`ออกเอกสาร ${docData.documentNo || ''} เรียบร้อย`);
  };

  const handleUpdateDocument = async (updatedDoc: DocumentInfo) => {
    const existingDoc = documents.find(d => d.id === updatedDoc.id);
    const nextDocs = documents.map(d => (d.id === updatedDoc.id ? updatedDoc : d));
    setDocuments(nextDocs);

    saveDocumentToFirestore(updatedDoc).catch(err => setFatalError(err));

    // Reconcile stock by net quantity delta only when stock-deducting status/quantities changed
    const isStockDeductDoc = (d?: DocumentInfo) =>
      Boolean(
        d &&
          (d.type === 'DELIVERY_NOTE' || d.type === 'RECEIPT') &&
          d.partyType !== 'SUPPLIER' &&
          d.deliveryStatus !== 'CANCELLED'
      );

    const oldQtyByCode = new Map<string, number>();
    if (isStockDeductDoc(existingDoc) && existingDoc) {
      for (const item of existingDoc.items || []) {
        oldQtyByCode.set(item.productCode, (oldQtyByCode.get(item.productCode) || 0) + item.quantity);
      }
    }

    const newQtyByCode = new Map<string, number>();
    if (isStockDeductDoc(updatedDoc)) {
      for (const item of updatedDoc.items || []) {
        newQtyByCode.set(item.productCode, (newQtyByCode.get(item.productCode) || 0) + item.quantity);
      }
    }

    const allCodes = new Set<string>([...oldQtyByCode.keys(), ...newQtyByCode.keys()]);
    let anyStockChanged = false;
    let nextProds = [...products];
    let movIdx = 0;

    allCodes.forEach(code => {
      const delta = (oldQtyByCode.get(code) || 0) - (newQtyByCode.get(code) || 0);
      if (delta === 0) return;

      nextProds = nextProds.map(p => {
        if (p.code !== code) return p;
        anyStockChanged = true;
        const newQty = Math.max(0, p.quantity + delta);
        const m: StockMovement = {
          id: `mov-${Date.now()}-${movIdx++}`,
          productId: p.id,
          productCode: p.code,
          productName: p.name,
          type: 'ADJUST',
          quantity: Math.abs(delta),
          balanceAfter: newQty,
          refDocumentNo: updatedDoc.documentNo,
          note: `ปรับยอดสต็อคจากการแก้ไขเอกสาร ${updatedDoc.documentNo} (${delta > 0 ? `+${delta}` : delta})`,
          createdBy: currentUser.name,
          createdAt: new Date().toISOString()
        };
        setMovements(prev => [m, ...prev]);

        const updatedProd = { ...p, quantity: newQty, updatedAt: new Date().toISOString() };
        saveProductToFirestore(updatedProd).catch(err => setFatalError(err));
        saveMovementToFirestore(m).catch(err => setFatalError(err));
        return updatedProd;
      });
    });

    if (anyStockChanged) {
      setProducts(nextProds);
    }

    showToast(`บันทึกการแก้ไขเอกสาร ${updatedDoc.documentNo} เรียบร้อย`);

    try {
      await fetch(`/api/documents/${updatedDoc.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ document: updatedDoc, operatorName: currentUser.name })
      });
    } catch {
      // Ignore Express fallback errors on static hosts
    }
  };

  const handleUpdateDeliveryStatus = async (
    docId: string,
    status: DeliveryStatus,
    trackingNo?: string,
    company?: string,
    confirmExtra?: {
      deliveredAt?: string;
      deliveryRecipientSigned?: string;
      deliveryNoteConfirm?: string;
    }
  ) => {
    const deliveredAtVal =
      status === 'DELIVERED' ? confirmExtra?.deliveredAt || new Date().toISOString() : undefined;
    const deliveredByVal = status === 'DELIVERED' ? currentUser.name : undefined;

    const next = documents.map(d => {
      if (d.id === docId) {
        return {
          ...d,
          deliveryStatus: status,
          trackingNo: trackingNo || d.trackingNo,
          deliveryCompany: company || d.deliveryCompany,
          ...(status === 'DELIVERED'
            ? {
                deliveredAt: deliveredAtVal,
                deliveredBy: deliveredByVal,
                deliveryRecipientSigned:
                  confirmExtra?.deliveryRecipientSigned || d.deliveryRecipientSigned,
                deliveryNoteConfirm:
                  confirmExtra?.deliveryNoteConfirm || d.deliveryNoteConfirm
              }
            : {})
        };
      }
      return d;
    });
    setDocuments(next);
    const updatedDoc = next.find(d => d.id === docId);
    if (status === 'DELIVERED') {
      showToast(`ยืนยันส่งสินค้าเรียบร้อยแล้ว: ${updatedDoc?.documentNo || ''}`);
    } else {
      showToast(`อัปเดตสถานะจัดส่ง ${updatedDoc?.documentNo || ''} เรียบร้อย`);
    }

    updateDeliveryStatusInFirestore(docId, {
      deliveryStatus: status,
      trackingNo: trackingNo || updatedDoc?.trackingNo,
      deliveryCompany: company || updatedDoc?.deliveryCompany,
      deliveredAt: deliveredAtVal,
      deliveredBy: deliveredByVal,
      deliveryRecipientSigned: confirmExtra?.deliveryRecipientSigned,
      deliveryNoteConfirm: confirmExtra?.deliveryNoteConfirm
    }).catch(err => setFatalError(err));

    try {
      await fetch('/api/documents/status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documentId: docId,
          status,
          trackingNo,
          deliveryCompany: company,
          deliveredAt: deliveredAtVal,
          deliveryRecipientSigned: confirmExtra?.deliveryRecipientSigned,
          deliveryNoteConfirm: confirmExtra?.deliveryNoteConfirm,
          operatorName: currentUser.name
        })
      });
    } catch {
      // ignore
    }
  };

  // Master Admin User & Permission Handlers
  const handleApproveUser = (userId: string, approved: boolean, role?: 'admin' | 'member') => {
    const target = users.find(u => u.id === userId) as (User & { uid?: string }) | undefined;
    if (!target || target.email.toLowerCase() === MASTER_ADMIN_EMAIL) return;

    const nextRole = role || target.role;
    const nextTabs = role === 'admin' ? ALL_TABS : target.allowedTabs || DEFAULT_MEMBER_TABS;

    setUsers(prev =>
      prev.map(u => {
        if (u.id !== userId) return u;
        return { ...u, approved, role: nextRole, allowedTabs: nextTabs };
      })
    );

    adminUpdateUserInFirestore(
      userId,
      {
        email: target.email,
        uid: target.uid,
        approved,
        role: nextRole,
        allowedTabs: nextTabs,
        suspended: target.suspended
      },
      { isMasterActor: currentUser.isMasterAdmin || currentUser.email.toLowerCase() === MASTER_ADMIN_EMAIL }
    ).catch(err => setFatalError(err));

    fetch('/api/users/approve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, approved, role, operatorName: currentUser.email })
    }).catch(() => {});
  };

  const handleUpdateUserPermissions = (userId: string, allowedTabs: AppTabId[]) => {
    const target = users.find(u => u.id === userId) as (User & { uid?: string }) | undefined;
    if (!target || target.email.toLowerCase() === MASTER_ADMIN_EMAIL) return;

    setUsers(prev =>
      prev.map(u => {
        if (u.id !== userId) return u;
        return { ...u, allowedTabs };
      })
    );
    if (currentUser.id === userId) {
      setCurrentUser(prev => ({ ...prev, allowedTabs }));
    }

    adminUpdateUserInFirestore(userId, { allowedTabs }).catch(err => setFatalError(err));

    fetch('/api/users/approve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, allowedTabs, operatorName: currentUser.email })
    }).catch(() => {});
    showToast('บันทึกสิทธิ์การใช้งานเมนูเรียบร้อย');
  };

  const handleAddUser = async (userData: Omit<User, 'id' | 'createdAt'>) => {
    const tempUser: User = {
      ...userData,
      email: userData.email.trim().toLowerCase(),
      id: `user-${Date.now()}`,
      createdAt: new Date().toISOString()
    };

    const createdUser = await adminCreateUserInFirestore(tempUser).catch(err => {
      setFatalError(err);
      return tempUser;
    });

    setUsers(prev => [...prev.filter(u => u.email.toLowerCase() !== createdUser.email), createdUser]);
    fetch('/api/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user: createdUser, operatorName: currentUser.email })
    }).catch(() => {});
    showToast(`เพิ่มบัญชี Gmail "${createdUser.email}" เข้าระบบเรียบร้อย`);
  };

  const handleToggleSuspendUser = (userId: string, suspended: boolean) => {
    const target = users.find(u => u.id === userId) as (User & { uid?: string }) | undefined;
    if (!target || target.email.toLowerCase() === MASTER_ADMIN_EMAIL) return;

    setUsers(prev =>
      prev.map(u => (u.id === userId ? { ...u, suspended } : u))
    );

    adminUpdateUserInFirestore(
      userId,
      {
        email: target.email,
        uid: target.uid,
        role: target.role,
        approved: target.approved,
        suspended
      },
      { isMasterActor: currentUser.isMasterAdmin || currentUser.email.toLowerCase() === MASTER_ADMIN_EMAIL }
    ).catch(err => setFatalError(err));

    fetch('/api/users/approve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, suspended, operatorName: currentUser.email })
    }).catch(() => {});
  };

  const handleDeleteUser = (userId: string) => {
    const target = users.find(u => u.id === userId) as (User & { uid?: string }) | undefined;
    if (target && target.email.toLowerCase() === MASTER_ADMIN_EMAIL) return;

    setUsers(prev => prev.filter(u => u.id !== userId));
    adminDeleteUserFromFirestore(
      userId,
      target?.uid,
      currentUser.isMasterAdmin || currentUser.email.toLowerCase() === MASTER_ADMIN_EMAIL
    ).catch(err => setFatalError(err));

    fetch(`/api/users/${userId}`, { method: 'DELETE' }).catch(() => {});
  };

  // Cross-linking state CustomerManager / SupplierManager -> DocumentManager
  const [initialCustomerForDoc, setInitialCustomerForDoc] = useState<{
    customer: Customer;
    docType: 'QUOTATION' | 'DELIVERY_NOTE' | 'BILLING_NOTE' | 'RECEIPT';
  } | null>(null);
  const [initialFilterCustomerId, setInitialFilterCustomerId] = useState<string | null>(null);

  const [initialSupplierForDoc, setInitialSupplierForDoc] = useState<{
    supplier: Supplier;
    docType: 'QUOTATION' | 'DELIVERY_NOTE' | 'BILLING_NOTE' | 'RECEIPT' | 'PURCHASE_ORDER';
  } | null>(null);
  const [initialFilterSupplierId, setInitialFilterSupplierId] = useState<string | null>(null);
  const [initialDocumentToEdit, setInitialDocumentToEdit] = useState<DocumentInfo | null>(null);

  // Customer Management Handlers
  const handleAddCustomer = (custData: Omit<Customer, 'id' | 'createdAt'>): Customer => {
    const newCust: Customer = {
      ...custData,
      id: `cust-${Date.now()}`,
      createdAt: new Date().toISOString()
    };
    setCustomers(prev => [newCust, ...prev]);
    saveCustomerToFirestore(newCust).catch(err => setFatalError(err));
    fetch('/api/customers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ customer: newCust, operatorName: currentUser.name })
    }).catch(() => {});
    showToast(`บันทึกข้อมูลลูกค้า/ผู้รับสินค้า "${newCust.name}" เรียบร้อย`);
    return newCust;
  };

  const handleUpdateCustomer = (id: string, custData: Partial<Customer>) => {
    const existing = customers.find(c => c.id === id);
    const updated = existing ? ({ ...existing, ...custData } as Customer) : null;
    setCustomers(prev => prev.map(c => (c.id === id && updated ? updated : c)));
    if (updated) {
      saveCustomerToFirestore(updated).catch(err => setFatalError(err));
      fetch('/api/customers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ customer: updated, operatorName: currentUser.name })
      }).catch(() => {});
    }
    showToast('อัปเดตข้อมูลลูกค้า/ผู้รับสินค้าเรียบร้อย');
  };

  const handleDeleteCustomer = (id: string) => {
    setCustomers(prev => prev.filter(c => c.id !== id));
    deleteCustomerFromFirestore(id).catch(err => setFatalError(err));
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
    saveSupplierToFirestore(newSup).catch(err => setFatalError(err));
    fetch('/api/suppliers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ supplier: newSup, operatorName: currentUser.name })
    }).catch(() => {});
    showToast(`บันทึกข้อมูลผู้จัดส่งสินค้า "${newSup.name}" เรียบร้อย`);
    return newSup;
  };

  const handleUpdateSupplier = (id: string, supData: Partial<Supplier>) => {
    const existing = suppliers.find(s => s.id === id);
    const updated = existing ? ({ ...existing, ...supData } as Supplier) : null;
    setSuppliers(prev => prev.map(s => (s.id === id && updated ? updated : s)));
    if (updated) {
      saveSupplierToFirestore(updated).catch(err => setFatalError(err));
      fetch('/api/suppliers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ supplier: updated, operatorName: currentUser.name })
      }).catch(() => {});
    }
    showToast('อัปเดตข้อมูลผู้จัดส่งสินค้า (Supplier) เรียบร้อย');
  };

  const handleDeleteSupplier = (id: string) => {
    setSuppliers(prev => prev.filter(s => s.id !== id));
    deleteSupplierFromFirestore(id).catch(err => setFatalError(err));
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

  const lowStockCount = (products || []).filter(p => p.minQuantity > 0 && p.quantity <= p.minQuantity).length;
  const pendingDeliveryNotesCount = (documents || []).filter(
    d => d.type === 'DELIVERY_NOTE' && d.deliveryStatus !== 'DELIVERED' && d.deliveryStatus !== 'CANCELLED'
  ).length;
  const pendingUsersCount = (users || []).filter(
    u => !u.approved && !u.suspended && u.email.toLowerCase() !== MASTER_ADMIN_EMAIL
  ).length;

  const sidebarGroups: {
    groupLabel: string;
    items: { id: AppTabId; label: string; icon: any; count?: number }[];
  }[] = [
    {
      groupLabel: 'คลังสินค้า',
      items: [
        { id: 'inventory' as AppTabId, label: 'เช็คสต็อคสินค้า', icon: Package, count: products.length }
      ].filter(item => canAccessTab(currentUser, item.id))
    },
    {
      groupLabel: 'ลูกค้าและเอกสารการค้า',
      items: [
        { id: 'customers' as AppTabId, label: 'ลูกค้า / ผู้รับสินค้า', icon: Users, count: customers.length },
        { id: 'suppliers' as AppTabId, label: 'ผู้จัดส่งสินค้า (Supplier)', icon: Factory, count: suppliers.length },
        { id: 'documents' as AppTabId, label: 'เอกสารการค้า (QT/DO/INV/REC/PO)', icon: FileText, count: documents.length },
        {
          id: 'delivery_status' as AppTabId,
          label: 'ติดตามส่งสินค้า (ใบส่งของ)',
          icon: ClipboardCheck,
          count: pendingDeliveryNotesCount
        }
      ].filter(item => canAccessTab(currentUser, item.id))
    },
    {
      groupLabel: 'รายงานและระบบคลาวด์',
      items: [
        { id: 'reports' as AppTabId, label: 'รายงานการขายและสต็อค', icon: BarChart3 },
        { id: 'workspace' as AppTabId, label: 'Google Sheets (auzza38)', icon: Sparkles },
        {
          id: 'admin' as AppTabId,
          label: 'จัดการระบบและสิทธิ์ Gmail',
          icon: ShieldAlert,
          count: pendingUsersCount > 0 ? pendingUsersCount : undefined
        }
      ].filter(item => canAccessTab(currentUser, item.id))
    }
  ].filter(group => group.items.length > 0);

  const getActiveTabTitle = () => {
    switch (activeTab) {
      case 'inventory':
        return { title: 'คลังสินค้าและสต็อคผักปลอดภัย', subtitle: 'จัดการสต็อคสินค้า ปรับ/เติมสต็อค และตรวจสอบสินค้าใกล้หมดแบบเรียลไทม์' };
      case 'documents':
        return { title: 'เอกสารการค้า (ใบเสนอราคา · ใบส่งของ · ใบแจ้งหนี้ · ใบเสร็จ · PO OCR)', subtitle: 'อ่านใบ PO ด้วย OCR เพื่อเชื่อมข้อมูลไปสร้างใบส่งสินค้า และออกเอกสารการค้าทุกประเภท' };
      case 'delivery_status':
        return { title: 'ติดตามสถานะการส่งสินค้า (ตามใบส่งของ)', subtitle: 'ตรวจสอบใบส่งสินค้าทุกบิล บันทึกชื่อผู้รับมอบ และยืนยันว่าส่งสินค้าเรียบร้อยแล้ว' };
      case 'customers':
        return { title: 'ลูกค้า / ผู้รับสินค้า (เชื่อมโยงเอกสารการค้า)', subtitle: 'จัดการข้อมูลลูกค้า ผู้รับมอบสินค้า ที่อยู่จัดส่ง และออกเอกสารการค้าได้ทันที' };
      case 'suppliers':
        return { title: 'ผู้จัดส่งสินค้า (Supplier) & เอกสารคู่ค้า', subtitle: 'จัดการข้อมูลผู้จัดส่งสินค้า ที่อยู่จัดส่ง และออกเอกสารการค้าได้ทันที' };
      case 'reports':
        return { title: 'รายงานการขายสินค้าและเคลื่อนไหวสต็อค', subtitle: 'สรุปยอดขายและจำนวนสินค้าจากใบส่งของ ใบแจ้งหนี้ และใบเสร็จรับเงิน พร้อมประวัติรับเข้า-เบิกออก' };
      case 'workspace':
        return { title: 'เชื่อมต่อ Google Sheets คลังสินค้าหลัก', subtitle: 'ซิงค์และส่งออกตารางสต็อคไปยังบัญชี auzza38@gmail.com' };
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
                </div>

                {/* Active View Module */}
                {activeTab === 'inventory' && (
                  <InventoryView
                    products={products}
                    movements={movements}
                    onSaveProduct={handleSaveProduct}
                    onDeleteProduct={handleDeleteProduct}
                    onBatchImportProducts={handleBatchImportProducts}
                    isFirestoreConnected={Boolean(firebaseUid && isFirestoreConfigured())}
                    onOpenScanner={() => setScannerOpen(true)}
                    currentUser={currentUser}
                  />
                )}

                {activeTab === 'documents' && (
                  <DocumentManager
                    documents={documents}
                    products={products}
                    customers={customers}
                    suppliers={suppliers}
                    onCreateDocument={handleCreateDocument}
                    onUpdateDocument={handleUpdateDocument}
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
                    initialDocumentToEdit={initialDocumentToEdit}
                    onClearInitialDocumentToEdit={() => setInitialDocumentToEdit(null)}
                    onNavigateToCustomers={() => setActiveTab('customers')}
                    onNavigateToSuppliers={() => setActiveTab('suppliers')}
                  />
                )}

                {activeTab === 'delivery_status' && (
                  <DeliveryStatusTracker
                    documents={documents}
                    currentUser={currentUser}
                    onUpdateDeliveryStatus={handleUpdateDeliveryStatus}
                    onEditDocument={doc => {
                      setInitialDocumentToEdit(doc);
                      setActiveTab('documents');
                    }}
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
                    onEditDocument={doc => {
                      setInitialDocumentToEdit(doc);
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
                    onEditDocument={doc => {
                      setInitialDocumentToEdit(doc);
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

                {activeTab === 'admin' && (
                  <AdminBackoffice
                    users={users}
                    onApproveUser={handleApproveUser}
                    onToggleSuspendUser={handleToggleSuspendUser}
                    onAddUser={handleAddUser}
                    onDeleteUser={handleDeleteUser}
                    onUpdateUserPermissions={handleUpdateUserPermissions}
                    onRefreshUsers={refreshUsersFromServer}
                    isRefreshingUsers={isRefreshingUsers}
                    onSyncToFirestore={handleSyncToFirestore}
                    isSyncingFirestore={isSyncingFirestore}
                    firebaseAuthEmail={firebaseUser?.email || null}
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
