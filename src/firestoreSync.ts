import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  Unsubscribe,
  updateDoc,
  where,
  writeBatch
} from 'firebase/firestore';
import type { User as FirebaseUser } from 'firebase/auth';
import { auth, db } from './firebaseAuth';
import {
  AppTabId,
  Customer,
  DeliveryStatus,
  DocumentInfo,
  MASTER_ADMIN_EMAIL,
  normalizeShippingMethod,
  Product,
  StockMovement,
  Supplier,
  User
} from './types';
import { ALL_TABS, DEFAULT_MEMBER_TABS } from './mockData';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write'
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth?.currentUser?.uid,
      email: auth?.currentUser?.email,
      emailVerified: auth?.currentUser?.emailVerified,
      isAnonymous: auth?.currentUser?.isAnonymous,
      tenantId: auth?.currentUser?.tenantId,
      providerInfo:
        auth?.currentUser?.providerData?.map(provider => ({
          providerId: provider.providerId,
          email: provider.email
        })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  if (!db) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
testConnection();

export const toValidDocId = (rawId: string, prefix = 'doc'): string => {
  const cleaned = (rawId || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return cleaned || `${prefix}-${Date.now()}`;
};

export const emailToPreAddedDocId = (email: string): string => {
  return `email_${email.trim().toLowerCase().replace(/[^a-z0-9]/g, '_')}`.slice(0, 128);
};

const clampStr = (val: unknown, maxLen: number): string => {
  if (typeof val !== 'string') return '';
  return val.slice(0, maxLen);
};

const stripUndefined = <T extends Record<string, unknown>>(obj: T): Record<string, unknown> => {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out;
};

const toIsoDateString = (val: unknown): string => {
  if (!val) return new Date().toISOString();
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'object' && val !== null && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
};

const mapDocToUser = (data: Record<string, unknown>, docId: string): User & { uid?: string } => {
  return {
    id: clampStr(data.id || docId, 128),
    uid: typeof data.uid === 'string' ? data.uid : undefined,
    name: clampStr(data.name || 'ผู้ใช้งาน', 200),
    email: clampStr(data.email || '', 200).toLowerCase(),
    role: data.role === 'admin' ? 'admin' : 'member',
    isMasterAdmin: Boolean(data.isMasterAdmin),
    allowedTabs: Array.isArray(data.allowedTabs)
      ? (data.allowedTabs.slice(0, 10) as AppTabId[])
      : undefined,
    phone: typeof data.phone === 'string' ? data.phone : undefined,
    department: typeof data.department === 'string' ? data.department : undefined,
    avatarUrl: typeof data.avatarUrl === 'string' ? data.avatarUrl : undefined,
    approved: Boolean(data.approved),
    suspended: Boolean(data.suspended),
    loginMethod: data.loginMethod === 'email' ? 'email' : 'google',
    createdAt: toIsoDateString(data.createdAt),
    lastLoginAt: typeof data.lastLoginAt === 'string' ? data.lastLoginAt : undefined
  };
};

const upsertUserInFlight = new Map<string, Promise<(User & { uid?: string }) | null>>();

export const upsertSignedInUserToFirestore = (
  fbUser: FirebaseUser
): Promise<(User & { uid?: string }) | null> => {
  if (!db || !fbUser.email) return Promise.resolve(null);
  const existingPromise = upsertUserInFlight.get(fbUser.uid);
  if (existingPromise) return existingPromise;

  const task = upsertSignedInUserToFirestoreImpl(fbUser).finally(() => {
    upsertUserInFlight.delete(fbUser.uid);
  });
  upsertUserInFlight.set(fbUser.uid, task);
  return task;
};

const upsertSignedInUserToFirestoreImpl = async (
  fbUser: FirebaseUser
): Promise<(User & { uid?: string }) | null> => {
  if (!db || !fbUser.email) return null;

  const normalizedEmail = fbUser.email.trim().toLowerCase();
  const isMaster = normalizedEmail === MASTER_ADMIN_EMAIL.toLowerCase();
  const userRef = doc(db, 'users', fbUser.uid);

  let existingSnap;
  try {
    existingSnap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${fbUser.uid}`);
  }

  if (existingSnap.exists()) {
    const existingData = existingSnap.data() as Record<string, unknown>;
    const updates = stripUndefined({
      uid: fbUser.uid,
      name: clampStr(fbUser.displayName || existingData.name || normalizedEmail.split('@')[0], 200),
      avatarUrl: fbUser.photoURL ? clampStr(fbUser.photoURL, 1000) : undefined,
      lastLoginAt: new Date().toISOString()
    });
    try {
      await updateDoc(userRef, updates);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${fbUser.uid}`);
    }
    return mapDocToUser({ ...existingData, ...updates }, fbUser.uid);
  }

  // Check if Master Admin or Admin pre-added an invite doc for this email
  const preDocId = emailToPreAddedDocId(normalizedEmail);
  let preInviteData: Record<string, unknown> | null = null;
  if (!isMaster) {
    try {
      const preSnap = await getDoc(doc(db, 'users', preDocId));
      if (preSnap.exists()) {
        preInviteData = preSnap.data() as Record<string, unknown>;
      }
    } catch {
      // No pre-added doc or permission not applicable
    }
  }

  const hasValidPreInvite = Boolean(
    preInviteData &&
      String(preInviteData.email || '').toLowerCase() === normalizedEmail &&
      preInviteData.approved === true &&
      preInviteData.suspended !== true
  );

  const assignedRole: 'admin' | 'member' = isMaster
    ? 'admin'
    : hasValidPreInvite && preInviteData?.role === 'admin'
    ? 'admin'
    : 'member';

  const assignedTabs: AppTabId[] = isMaster
    ? ALL_TABS
    : hasValidPreInvite && Array.isArray(preInviteData?.allowedTabs)
    ? (preInviteData!.allowedTabs.slice(0, 10) as AppTabId[])
    : DEFAULT_MEMBER_TABS;

  const newProfile = stripUndefined({
    id: fbUser.uid,
    uid: fbUser.uid,
    name: clampStr(
      fbUser.displayName || preInviteData?.name || (isMaster ? 'ปณิธาน ศรีบุญเรือง (Master Admin)' : normalizedEmail.split('@')[0]),
      200
    ),
    email: clampStr(normalizedEmail, 200),
    role: assignedRole,
    isMasterAdmin: isMaster,
    allowedTabs: assignedTabs,
    phone: typeof preInviteData?.phone === 'string' ? clampStr(preInviteData.phone, 50) : undefined,
    department: clampStr(
      preInviteData?.department || (isMaster ? 'Master Admin KAEN GREEN' : 'สมาชิกใหม่ (รออนุมัติ)'),
      200
    ),
    avatarUrl: clampStr(
      fbUser.photoURL ||
        (typeof preInviteData?.avatarUrl === 'string' ? preInviteData.avatarUrl : '') ||
        'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
      1000
    ),
    approved: isMaster || hasValidPreInvite,
    suspended: false,
    loginMethod: 'google',
    createdAt: serverTimestamp(),
    lastLoginAt: new Date().toISOString()
  });

  try {
    await setDoc(userRef, newProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${fbUser.uid}`);
  }

  // Clean up claimed pre-added invite record so Master Admin sees one canonical doc
  if (hasValidPreInvite) {
    try {
      await deleteDoc(doc(db, 'users', preDocId));
    } catch {
      // Non-fatal cleanup
    }
  }

  return mapDocToUser(
    { ...newProfile, createdAt: new Date().toISOString() },
    fbUser.uid
  );
};

export const adminCreateUserInFirestore = async (
  user: User
): Promise<User> => {
  if (!db || !auth?.currentUser) return user;
  const normalizedEmail = user.email.trim().toLowerCase();
  const docId = emailToPreAddedDocId(normalizedEmail);
  const payload = stripUndefined({
    id: docId,
    name: clampStr(user.name || normalizedEmail.split('@')[0], 200),
    email: clampStr(normalizedEmail, 200),
    role: user.role === 'admin' ? 'admin' : 'member',
    isMasterAdmin: false,
    allowedTabs: (user.allowedTabs && user.allowedTabs.length > 0
      ? user.allowedTabs
      : user.role === 'admin'
      ? ALL_TABS
      : DEFAULT_MEMBER_TABS
    ).slice(0, 10),
    phone: user.phone ? clampStr(user.phone, 50) : undefined,
    department: user.department ? clampStr(user.department, 200) : 'แผนกคลังสินค้าและเอกสารการค้า',
    avatarUrl: user.avatarUrl ? clampStr(user.avatarUrl, 1000) : undefined,
    approved: Boolean(user.approved),
    suspended: Boolean(user.suspended),
    loginMethod: 'google',
    createdAt: serverTimestamp()
  });

  try {
    await setDoc(doc(db, 'users', docId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${docId}`);
  }

  return { ...user, id: docId, email: normalizedEmail };
};

export const adminUpdateUserInFirestore = async (
  userId: string,
  updates: Partial<User> & { uid?: string },
  options?: { isMasterActor?: boolean }
): Promise<void> => {
  if (!db || !auth?.currentUser) return;
  const validId = toValidDocId(userId, 'user');
  const patch = stripUndefined({
    name: updates.name !== undefined ? clampStr(updates.name, 200) : undefined,
    role: updates.role !== undefined ? (updates.role === 'admin' ? 'admin' : 'member') : undefined,
    allowedTabs:
      updates.allowedTabs !== undefined ? updates.allowedTabs.slice(0, 10) : undefined,
    phone: updates.phone !== undefined ? clampStr(updates.phone, 50) : undefined,
    department: updates.department !== undefined ? clampStr(updates.department, 200) : undefined,
    approved: updates.approved !== undefined ? Boolean(updates.approved) : undefined,
    suspended: updates.suspended !== undefined ? Boolean(updates.suspended) : undefined
  });

  if (Object.keys(patch).length > 0) {
    try {
      await updateDoc(doc(db, 'users', validId), patch);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${validId}`);
    }
  }

  // Sync delegated /admins/{uid} grant when Master Admin changes role/approval
  const targetUid = updates.uid || (validId.startsWith('email_') || validId.startsWith('usr-') || validId.startsWith('user-') ? undefined : validId);
  if (options?.isMasterActor && targetUid && updates.email?.toLowerCase() !== MASTER_ADMIN_EMAIL.toLowerCase()) {
    const shouldBeAdmin =
      updates.role === 'admin' &&
      updates.approved !== false &&
      updates.suspended !== true;

    const grantRef = doc(db, 'admins', targetUid);
    if (shouldBeAdmin && updates.email) {
      try {
        const snap = await getDoc(grantRef);
        if (!snap.exists()) {
          await setDoc(grantRef, {
            uid: targetUid,
            email: clampStr(updates.email.toLowerCase(), 200),
            grantedBy: clampStr(auth.currentUser.email || MASTER_ADMIN_EMAIL, 200),
            createdAt: serverTimestamp()
          });
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `admins/${targetUid}`);
      }
    } else if (updates.role === 'member' || updates.approved === false || updates.suspended === true) {
      try {
        await deleteDoc(grantRef);
      } catch {
        // Ignore if admin grant doc did not exist
      }
    }
  }
};

export const adminDeleteUserFromFirestore = async (
  userId: string,
  uid?: string,
  isMasterActor?: boolean
): Promise<void> => {
  if (!db || !auth?.currentUser) return;
  const validId = toValidDocId(userId, 'user');
  try {
    await deleteDoc(doc(db, 'users', validId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${validId}`);
  }
  const targetUid = uid || validId;
  if (isMasterActor && targetUid) {
    try {
      await deleteDoc(doc(db, 'admins', targetUid));
    } catch {
      // Ignore if not present
    }
  }
};

export const subscribeUsersForAdmin = (
  onUsers: (users: (User & { uid?: string })[]) => void,
  onFatalError?: (error: Error) => void
): Unsubscribe => {
  if (!db || !auth?.currentUser) return () => {};
  const q = query(collection(db, 'users'), limit(100));
  return onSnapshot(
    q,
    snapshot => {
      const list = snapshot.docs.map(d =>
        mapDocToUser(d.data() as Record<string, unknown>, d.id)
      );
      onUsers(list);
    },
    error => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'users');
      } catch (wrapped) {
        if (onFatalError && wrapped instanceof Error) {
          onFatalError(wrapped);
        }
      }
    }
  );
};

export const subscribeOwnUserProfile = (
  uid: string,
  onUser: (user: (User & { uid?: string }) | null) => void,
  onFatalError?: (error: Error) => void
): Unsubscribe => {
  if (!db || !auth?.currentUser) return () => {};
  const q = query(collection(db, 'users'), where('uid', '==', uid), limit(5));
  return onSnapshot(
    q,
    snapshot => {
      if (snapshot.empty) {
        onUser(null);
        return;
      }
      const firstDoc = snapshot.docs[0];
      onUser(mapDocToUser(firstDoc.data() as Record<string, unknown>, firstDoc.id));
    },
    error => {
      try {
        handleFirestoreError(error, OperationType.LIST, `users(uid=${uid})`);
      } catch (wrapped) {
        if (onFatalError && wrapped instanceof Error) {
          onFatalError(wrapped);
        }
      }
    }
  );
};

export const fetchUsersListOnce = async (): Promise<(User & { uid?: string })[]> => {
  if (!db || !auth?.currentUser) return [];
  try {
    const q = query(collection(db, 'users'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map(d => mapDocToUser(d.data() as Record<string, unknown>, d.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
};

// Generic workspace collection subscribers (bounded with limit)
export const subscribeProductsFromFirestore = (
  onData: (products: Product[]) => void,
  onFatalError?: (error: Error) => void
): Unsubscribe => {
  if (!db || !auth?.currentUser) return () => {};
  const q = query(collection(db, 'products'), limit(300));
  return onSnapshot(
    q,
    snapshot => {
      if (snapshot.empty) {
        onData([]);
        return;
      }
      const items: Product[] = snapshot.docs.map(d => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: clampStr(data.id || d.id, 128),
          code: clampStr(data.code || '', 100),
          qrCode: typeof data.qrCode === 'string' ? data.qrCode : undefined,
          name: clampStr(data.name || '', 250),
          category: clampStr(data.category || '', 120),
          unit: clampStr(data.unit || '', 60),
          costPrice: Number(data.costPrice) || 0,
          sellingPrice: Number(data.sellingPrice) || 0,
          quantity: Number(data.quantity) || 0,
          minQuantity: Number(data.minQuantity) || 0,
          location: clampStr(data.location || '', 150),
          imageUrl: typeof data.imageUrl === 'string' ? data.imageUrl : undefined,
          description: typeof data.description === 'string' ? data.description : undefined,
          updatedAt: toIsoDateString(data.updatedAt)
        };
      });
      onData(items);
    },
    error => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'products');
      } catch (wrapped) {
        if (onFatalError && wrapped instanceof Error) onFatalError(wrapped);
      }
    }
  );
};

export const subscribeCustomersFromFirestore = (
  onData: (customers: Customer[]) => void,
  onFatalError?: (error: Error) => void
): Unsubscribe => {
  if (!db || !auth?.currentUser) return () => {};
  const q = query(collection(db, 'customers'), limit(200));
  return onSnapshot(
    q,
    snapshot => {
      if (snapshot.empty) {
        onData([]);
        return;
      }
      const items: Customer[] = snapshot.docs.map(d => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: clampStr(data.id || d.id, 128),
          name: clampStr(data.name || '', 250),
          recipientName: typeof data.recipientName === 'string' ? data.recipientName : undefined,
          customerType: data.customerType as Customer['customerType'],
          defaultShippingMethod: data.defaultShippingMethod
            ? normalizeShippingMethod(String(data.defaultShippingMethod))
            : undefined,
          taxId: typeof data.taxId === 'string' ? data.taxId : undefined,
          phone: typeof data.phone === 'string' ? data.phone : undefined,
          email: typeof data.email === 'string' ? data.email : undefined,
          address: typeof data.address === 'string' ? data.address : undefined,
          notes: typeof data.notes === 'string' ? data.notes : undefined,
          createdAt: toIsoDateString(data.createdAt)
        };
      });
      onData(items);
    },
    error => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'customers');
      } catch (wrapped) {
        if (onFatalError && wrapped instanceof Error) onFatalError(wrapped);
      }
    }
  );
};

export const subscribeSuppliersFromFirestore = (
  onData: (suppliers: Supplier[]) => void,
  onFatalError?: (error: Error) => void
): Unsubscribe => {
  if (!db || !auth?.currentUser) return () => {};
  const q = query(collection(db, 'suppliers'), limit(200));
  return onSnapshot(
    q,
    snapshot => {
      if (snapshot.empty) {
        onData([]);
        return;
      }
      const items: Supplier[] = snapshot.docs.map(d => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: clampStr(data.id || d.id, 128),
          name: clampStr(data.name || '', 250),
          contactName: typeof data.contactName === 'string' ? data.contactName : undefined,
          supplierType: data.supplierType as Supplier['supplierType'],
          defaultShippingMethod: data.defaultShippingMethod
            ? normalizeShippingMethod(String(data.defaultShippingMethod))
            : undefined,
          taxId: typeof data.taxId === 'string' ? data.taxId : undefined,
          phone: typeof data.phone === 'string' ? data.phone : undefined,
          email: typeof data.email === 'string' ? data.email : undefined,
          shippingAddress: clampStr(data.shippingAddress || '-', 600),
          notes: typeof data.notes === 'string' ? data.notes : undefined,
          createdAt: toIsoDateString(data.createdAt)
        };
      });
      onData(items);
    },
    error => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'suppliers');
      } catch (wrapped) {
        if (onFatalError && wrapped instanceof Error) onFatalError(wrapped);
      }
    }
  );
};

export const subscribeDocumentsFromFirestore = (
  onData: (documents: DocumentInfo[]) => void,
  onFatalError?: (error: Error) => void
): Unsubscribe => {
  if (!db || !auth?.currentUser) return () => {};
  const q = query(collection(db, 'documents'), limit(200));
  return onSnapshot(
    q,
    snapshot => {
      if (snapshot.empty) {
        onData([]);
        return;
      }
      const items: DocumentInfo[] = snapshot.docs
        .map(d => {
          const data = d.data() as Record<string, unknown>;
          return {
            id: clampStr(data.id || d.id, 128),
            documentNo: clampStr(data.documentNo || '', 80),
            type: (data.type as DocumentInfo['type']) || 'DELIVERY_NOTE',
            partyType: data.partyType as DocumentInfo['partyType'],
            customerId: typeof data.customerId === 'string' ? data.customerId : undefined,
            supplierId: typeof data.supplierId === 'string' ? data.supplierId : undefined,
            customerName: clampStr(data.customerName || '', 250),
            recipientName: typeof data.recipientName === 'string' ? data.recipientName : undefined,
            customerAddress: typeof data.customerAddress === 'string' ? data.customerAddress : undefined,
            customerTaxId: typeof data.customerTaxId === 'string' ? data.customerTaxId : undefined,
            customerPhone: typeof data.customerPhone === 'string' ? data.customerPhone : undefined,
            shippingMethod: data.shippingMethod
              ? normalizeShippingMethod(String(data.shippingMethod))
              : undefined,
            items: Array.isArray(data.items)
              ? (data.items as DocumentInfo['items'])
              : [],
            subtotal: Number(data.subtotal) || 0,
            tax: Number(data.tax) || 0,
            discount: Number(data.discount) || 0,
            totalAmount: Number(data.totalAmount) || 0,
            paymentMethod: data.paymentMethod as DocumentInfo['paymentMethod'],
            deliveryStatus: (data.deliveryStatus as DeliveryStatus) || 'PREPARING',
            trackingNo: typeof data.trackingNo === 'string' ? data.trackingNo : undefined,
            deliveryCompany: typeof data.deliveryCompany === 'string' ? data.deliveryCompany : undefined,
            deliveredAt: typeof data.deliveredAt === 'string' ? data.deliveredAt : undefined,
            deliveredBy: typeof data.deliveredBy === 'string' ? data.deliveredBy : undefined,
            deliveryRecipientSigned:
              typeof data.deliveryRecipientSigned === 'string' ? data.deliveryRecipientSigned : undefined,
            deliveryNoteConfirm:
              typeof data.deliveryNoteConfirm === 'string' ? data.deliveryNoteConfirm : undefined,
            poReferenceNo: typeof data.poReferenceNo === 'string' ? data.poReferenceNo : undefined,
            notes: typeof data.notes === 'string' ? data.notes : undefined,
            issuedBy: clampStr(data.issuedBy || 'KAEN GREEN', 200),
            issuedAt: toIsoDateString(data.issuedAt),
            dueDate: typeof data.dueDate === 'string' ? data.dueDate : undefined
          };
        })
        .sort((a, b) => new Date(b.issuedAt).getTime() - new Date(a.issuedAt).getTime());
      onData(items);
    },
    error => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'documents');
      } catch (wrapped) {
        if (onFatalError && wrapped instanceof Error) onFatalError(wrapped);
      }
    }
  );
};

export const subscribeMovementsFromFirestore = (
  onData: (movements: StockMovement[]) => void,
  onFatalError?: (error: Error) => void
): Unsubscribe => {
  if (!db || !auth?.currentUser) return () => {};
  const q = query(collection(db, 'movements'), limit(200));
  return onSnapshot(
    q,
    snapshot => {
      if (snapshot.empty) {
        onData([]);
        return;
      }
      const items: StockMovement[] = snapshot.docs
        .map(d => {
          const data = d.data() as Record<string, unknown>;
          return {
            id: clampStr(data.id || d.id, 128),
            productId: clampStr(data.productId || '', 128),
            productCode: clampStr(data.productCode || '', 100),
            productName: clampStr(data.productName || '', 250),
            type: (data.type as StockMovement['type']) || 'ADJUST',
            quantity: Number(data.quantity) || 0,
            balanceAfter: Number(data.balanceAfter) || 0,
            refDocumentNo: typeof data.refDocumentNo === 'string' ? data.refDocumentNo : undefined,
            note: typeof data.note === 'string' ? data.note : undefined,
            createdBy: clampStr(data.createdBy || 'System', 200),
            createdAt: toIsoDateString(data.createdAt)
          };
        })
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      onData(items);
    },
    error => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'movements');
      } catch (wrapped) {
        if (onFatalError && wrapped instanceof Error) onFatalError(wrapped);
      }
    }
  );
};

// Mutations
export const saveProductToFirestore = async (product: Product): Promise<void> => {
  if (!db || !auth?.currentUser) return;
  const uid = auth.currentUser.uid;
  const docId = toValidDocId(product.id, 'prod');
  const ref = doc(db, 'products', docId);

  const editableFields = stripUndefined({
    code: clampStr(product.code || docId, 100),
    qrCode: product.qrCode ? clampStr(product.qrCode, 120) : undefined,
    name: clampStr(product.name || 'สินค้า', 250),
    category: clampStr(product.category || 'ผักสด', 120),
    unit: clampStr(product.unit || 'แพ็ค', 60),
    costPrice: Math.max(0, Number(product.costPrice) || 0),
    sellingPrice: Math.max(0, Number(product.sellingPrice) || 0),
    quantity: Math.max(0, Number(product.quantity) || 0),
    minQuantity: Math.max(0, Number(product.minQuantity) || 0),
    location: clampStr(product.location || 'ห้องเย็น Cold-A01', 150),
    imageUrl: product.imageUrl ? clampStr(product.imageUrl, 1000) : undefined,
    description: product.description ? clampStr(product.description, 1000) : undefined,
    updatedAt: serverTimestamp()
  });

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, editableFields);
    } else {
      await setDoc(ref, {
        id: docId,
        ...editableFields,
        ownerUid: uid,
        createdAt: serverTimestamp()
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `products/${docId}`);
  }
};

export const deleteProductFromFirestore = async (productId: string): Promise<void> => {
  if (!db || !auth?.currentUser) return;
  const docId = toValidDocId(productId, 'prod');
  try {
    await deleteDoc(doc(db, 'products', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `products/${docId}`);
  }
};

export const batchUpsertProductsToFirestore = async (
  productsToSync: Product[],
  options?: { preserveExistingStock?: boolean }
): Promise<{ syncedCount: number; createdCount: number; updatedCount: number }> => {
  if (!db || !auth?.currentUser) {
    throw new Error('กรุณาเข้าสู่ระบบด้วย Google Sign-In ก่อนซิงค์รายการสินค้าขึ้น Firestore');
  }
  if (productsToSync.length === 0) {
    return { syncedCount: 0, createdCount: 0, updatedCount: 0 };
  }

  const uid = auth.currentUser.uid;
  const preserveStock = options?.preserveExistingStock !== false;

  // Single bounded read to detect existing docs and preserve stock counts / immutable fields
  const existingById = new Map<string, { quantity: number; minQuantity: number }>();
  const existingIdByCode = new Map<string, string>();
  try {
    const existingSnap = await getDocs(query(collection(db, 'products'), limit(500)));
    existingSnap.docs.forEach(d => {
      const data = d.data() as Record<string, unknown>;
      existingById.set(d.id, {
        quantity: Math.max(0, Number(data.quantity) || 0),
        minQuantity: Math.max(0, Number(data.minQuantity) || 0)
      });
      if (typeof data.code === 'string' && data.code.trim()) {
        existingIdByCode.set(data.code.trim(), d.id);
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'products');
  }

  const CHUNK_SIZE = 50;
  let createdCount = 0;
  let updatedCount = 0;

  for (let start = 0; start < productsToSync.length; start += CHUNK_SIZE) {
    const chunk = productsToSync.slice(start, start + CHUNK_SIZE);
    const batch = writeBatch(db);

    for (const product of chunk) {
      const preferredId = toValidDocId(product.id, 'prod');
      const matchedIdByCode =
        product.code && existingIdByCode.has(product.code.trim())
          ? existingIdByCode.get(product.code.trim())!
          : null;
      const docId = existingById.has(preferredId)
        ? preferredId
        : matchedIdByCode || preferredId;

      const existingMeta = existingById.get(docId);
      const isExisting = Boolean(existingMeta);
      const ref = doc(db, 'products', docId);

      const finalQuantity =
        isExisting && preserveStock && existingMeta
          ? existingMeta.quantity
          : Math.max(0, Number(product.quantity) || 0);
      const finalMinQuantity =
        isExisting && preserveStock && existingMeta
          ? existingMeta.minQuantity
          : Math.max(0, Number(product.minQuantity) || 0);

      const editableFields = stripUndefined({
        code: clampStr(product.code || docId, 100),
        qrCode: product.qrCode ? clampStr(product.qrCode, 120) : undefined,
        name: clampStr(product.name || 'สินค้า', 250),
        category: clampStr(product.category || 'ผักสด', 120),
        unit: clampStr(product.unit || 'แพ็ค', 60),
        costPrice: Math.max(0, Number(product.costPrice) || 0),
        sellingPrice: Math.max(0, Number(product.sellingPrice) || 0),
        quantity: finalQuantity,
        minQuantity: finalMinQuantity,
        location: clampStr(product.location || 'ห้องเย็น Cold-A01', 150),
        imageUrl: product.imageUrl ? clampStr(product.imageUrl, 1000) : undefined,
        description: product.description ? clampStr(product.description, 1000) : undefined,
        updatedAt: serverTimestamp()
      });

      if (isExisting) {
        batch.update(ref, editableFields);
        updatedCount++;
      } else {
        batch.set(ref, {
          id: docId,
          ...editableFields,
          ownerUid: uid,
          createdAt: serverTimestamp()
        });
        existingById.set(docId, {
          quantity: finalQuantity,
          minQuantity: finalMinQuantity
        });
        createdCount++;
      }
    }

    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'products (batch)');
    }
  }

  return {
    syncedCount: createdCount + updatedCount,
    createdCount,
    updatedCount
  };
};

export const saveCustomerToFirestore = async (customer: Customer): Promise<void> => {
  if (!db || !auth?.currentUser) return;
  const uid = auth.currentUser.uid;
  const docId = toValidDocId(customer.id, 'cust');
  const ref = doc(db, 'customers', docId);

  const editableFields = stripUndefined({
    name: clampStr(customer.name || 'ลูกค้า', 250),
    recipientName: customer.recipientName ? clampStr(customer.recipientName, 200) : undefined,
    customerType: customer.customerType || undefined,
    defaultShippingMethod: customer.defaultShippingMethod
      ? normalizeShippingMethod(customer.defaultShippingMethod)
      : undefined,
    taxId: customer.taxId ? clampStr(customer.taxId, 40) : undefined,
    phone: customer.phone ? clampStr(customer.phone, 60) : undefined,
    email: customer.email ? clampStr(customer.email, 200) : undefined,
    address: customer.address ? clampStr(customer.address, 600) : undefined,
    notes: customer.notes ? clampStr(customer.notes, 600) : undefined,
    updatedAt: serverTimestamp()
  });

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, editableFields);
    } else {
      await setDoc(ref, {
        id: docId,
        ...editableFields,
        ownerUid: uid,
        createdAt: serverTimestamp()
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `customers/${docId}`);
  }
};

export const deleteCustomerFromFirestore = async (customerId: string): Promise<void> => {
  if (!db || !auth?.currentUser) return;
  const docId = toValidDocId(customerId, 'cust');
  try {
    await deleteDoc(doc(db, 'customers', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `customers/${docId}`);
  }
};

export const saveSupplierToFirestore = async (supplier: Supplier): Promise<void> => {
  if (!db || !auth?.currentUser) return;
  const uid = auth.currentUser.uid;
  const docId = toValidDocId(supplier.id, 'sup');
  const ref = doc(db, 'suppliers', docId);

  const editableFields = stripUndefined({
    name: clampStr(supplier.name || 'ผู้จัดส่งสินค้า', 250),
    contactName: supplier.contactName ? clampStr(supplier.contactName, 200) : undefined,
    supplierType: supplier.supplierType || undefined,
    defaultShippingMethod: supplier.defaultShippingMethod
      ? normalizeShippingMethod(supplier.defaultShippingMethod)
      : undefined,
    taxId: supplier.taxId ? clampStr(supplier.taxId, 40) : undefined,
    phone: supplier.phone ? clampStr(supplier.phone, 60) : undefined,
    email: supplier.email ? clampStr(supplier.email, 200) : undefined,
    shippingAddress: clampStr(supplier.shippingAddress || '-', 600),
    notes: supplier.notes ? clampStr(supplier.notes, 600) : undefined,
    updatedAt: serverTimestamp()
  });

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, editableFields);
    } else {
      await setDoc(ref, {
        id: docId,
        ...editableFields,
        ownerUid: uid,
        createdAt: serverTimestamp()
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `suppliers/${docId}`);
  }
};

export const deleteSupplierFromFirestore = async (supplierId: string): Promise<void> => {
  if (!db || !auth?.currentUser) return;
  const docId = toValidDocId(supplierId, 'sup');
  try {
    await deleteDoc(doc(db, 'suppliers', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `suppliers/${docId}`);
  }
};

export const saveDocumentToFirestore = async (docItem: DocumentInfo): Promise<void> => {
  if (!db || !auth?.currentUser) return;
  const uid = auth.currentUser.uid;
  const docId = toValidDocId(docItem.id || `doc-${Date.now()}`, 'doc');
  const ref = doc(db, 'documents', docId);

  const items =
    Array.isArray(docItem.items) && docItem.items.length > 0
      ? docItem.items.slice(0, 100).map(it =>
          stripUndefined({
            productCode: clampStr(it.productCode || 'ITEM', 100),
            productName: clampStr(it.productName || 'รายการสินค้า', 250),
            unit: clampStr(it.unit || 'หน่วย', 60),
            quantity: Math.max(0, Number(it.quantity) || 0),
            unitPrice: Math.max(0, Number(it.unitPrice) || 0),
            amount: Math.max(0, Number(it.amount) || 0)
          })
        )
      : [
          {
            productCode: 'ITEM',
            productName: 'รายการสินค้า',
            unit: 'หน่วย',
            quantity: 1,
            unitPrice: 0,
            amount: 0
          }
        ];

  const basePayload = {
    documentNo: clampStr(docItem.documentNo || docId, 80),
    type: docItem.type || 'DELIVERY_NOTE',
    partyType: docItem.partyType || undefined,
    customerId: docItem.customerId ? clampStr(docItem.customerId, 128) : undefined,
    supplierId: docItem.supplierId ? clampStr(docItem.supplierId, 128) : undefined,
    customerName: clampStr(docItem.customerName || 'ลูกค้า', 250),
    recipientName: docItem.recipientName ? clampStr(docItem.recipientName, 200) : undefined,
    customerAddress: docItem.customerAddress ? clampStr(docItem.customerAddress, 600) : undefined,
    customerTaxId: docItem.customerTaxId ? clampStr(docItem.customerTaxId, 40) : undefined,
    customerPhone: docItem.customerPhone ? clampStr(docItem.customerPhone, 60) : undefined,
    shippingMethod: docItem.shippingMethod
      ? normalizeShippingMethod(docItem.shippingMethod)
      : undefined,
    items,
    subtotal: Number(docItem.subtotal) || 0,
    tax: Number(docItem.tax) || 0,
    discount: Math.max(0, Number(docItem.discount) || 0),
    totalAmount: Number(docItem.totalAmount) || 0,
    paymentMethod: docItem.paymentMethod || undefined,
    deliveryStatus: docItem.deliveryStatus || 'PREPARING',
    trackingNo: docItem.trackingNo ? clampStr(docItem.trackingNo, 120) : undefined,
    deliveryCompany: docItem.deliveryCompany ? clampStr(docItem.deliveryCompany, 200) : undefined,
    deliveredAt: docItem.deliveredAt ? clampStr(docItem.deliveredAt, 80) : undefined,
    deliveredBy: docItem.deliveredBy ? clampStr(docItem.deliveredBy, 200) : undefined,
    deliveryRecipientSigned: docItem.deliveryRecipientSigned
      ? clampStr(docItem.deliveryRecipientSigned, 200)
      : undefined,
    deliveryNoteConfirm: docItem.deliveryNoteConfirm
      ? clampStr(docItem.deliveryNoteConfirm, 500)
      : undefined,
    poReferenceNo: docItem.poReferenceNo ? clampStr(docItem.poReferenceNo, 120) : undefined,
    notes: docItem.notes ? clampStr(docItem.notes, 600) : undefined,
    issuedBy: clampStr(docItem.issuedBy || auth.currentUser.email || 'KAEN GREEN', 200),
    issuedAt: clampStr(docItem.issuedAt || new Date().toISOString(), 80),
    dueDate: docItem.dueDate ? clampStr(docItem.dueDate, 80) : undefined
  };

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const existingData = snap.data() as Record<string, unknown>;
      const updatePayload: Record<string, unknown> = {
        ...stripUndefined(basePayload),
        updatedAt: serverTimestamp()
      };
      // Remove optional fields that were explicitly cleared during edit
      const clearableOptionalKeys = [
        'customerId',
        'supplierId',
        'recipientName',
        'customerAddress',
        'customerTaxId',
        'customerPhone',
        'paymentMethod',
        'trackingNo',
        'deliveryCompany',
        'deliveredAt',
        'deliveredBy',
        'deliveryRecipientSigned',
        'deliveryNoteConfirm',
        'poReferenceNo',
        'notes',
        'dueDate'
      ] as const;
      for (const key of clearableOptionalKeys) {
        if (basePayload[key] === undefined && key in existingData) {
          updatePayload[key] = deleteField();
        }
      }
      await updateDoc(ref, updatePayload);
    } else {
      await setDoc(ref, {
        id: docId,
        ...stripUndefined(basePayload),
        ownerUid: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `documents/${docId}`);
  }
};

export const updateDeliveryStatusInFirestore = async (
  documentId: string,
  updates: {
    deliveryStatus: DeliveryStatus;
    trackingNo?: string;
    deliveryCompany?: string;
    deliveredAt?: string;
    deliveredBy?: string;
    deliveryRecipientSigned?: string;
    deliveryNoteConfirm?: string;
  }
): Promise<void> => {
  if (!db || !auth?.currentUser) return;
  const docId = toValidDocId(documentId, 'doc');
  const patch = stripUndefined({
    deliveryStatus: updates.deliveryStatus,
    trackingNo: updates.trackingNo ? clampStr(updates.trackingNo, 120) : undefined,
    deliveryCompany: updates.deliveryCompany ? clampStr(updates.deliveryCompany, 200) : undefined,
    deliveredAt: updates.deliveredAt ? clampStr(updates.deliveredAt, 80) : undefined,
    deliveredBy: updates.deliveredBy ? clampStr(updates.deliveredBy, 200) : undefined,
    deliveryRecipientSigned: updates.deliveryRecipientSigned
      ? clampStr(updates.deliveryRecipientSigned, 200)
      : undefined,
    deliveryNoteConfirm: updates.deliveryNoteConfirm
      ? clampStr(updates.deliveryNoteConfirm, 500)
      : undefined,
    updatedAt: serverTimestamp()
  });

  try {
    await updateDoc(doc(db, 'documents', docId), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `documents/${docId}`);
  }
};

export const saveMovementToFirestore = async (movement: StockMovement): Promise<void> => {
  if (!db || !auth?.currentUser) return;
  const uid = auth.currentUser.uid;
  const docId = toValidDocId(movement.id, 'mov');
  const payload = stripUndefined({
    id: docId,
    productId: toValidDocId(movement.productId, 'prod'),
    productCode: clampStr(movement.productCode || 'CODE', 100),
    productName: clampStr(movement.productName || 'สินค้า', 250),
    type: movement.type || 'ADJUST',
    quantity: Number(movement.quantity) || 0,
    balanceAfter: Number(movement.balanceAfter) || 0,
    refDocumentNo: movement.refDocumentNo ? clampStr(movement.refDocumentNo, 100) : undefined,
    note: movement.note ? clampStr(movement.note, 500) : undefined,
    createdBy: clampStr(movement.createdBy || auth.currentUser.email || 'System', 200),
    ownerUid: uid,
    createdAt: serverTimestamp()
  });

  try {
    await setDoc(doc(db, 'movements', docId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `movements/${docId}`);
  }
};

// Explicit admin action to push existing local/initial workspace data into central Firestore
export const pushWorkspaceSnapshotToFirestore = async (data: {
  products: Product[];
  customers: Customer[];
  suppliers: Supplier[];
  documents: DocumentInfo[];
  movements: StockMovement[];
  users: User[];
}): Promise<{ syncedCount: number }> => {
  if (!db || !auth?.currentUser) {
    throw new Error('กรุณาเข้าสู่ระบบด้วย Google Sign-In ก่อนซิงค์ข้อมูลขึ้น Firestore');
  }
  let count = 0;

  if (data.products.length > 0) {
    const prodResult = await batchUpsertProductsToFirestore(data.products, {
      preserveExistingStock: false
    });
    count += prodResult.syncedCount;
  }
  for (const cust of data.customers) {
    await saveCustomerToFirestore(cust);
    count++;
  }
  for (const sup of data.suppliers) {
    await saveSupplierToFirestore(sup);
    count++;
  }
  for (const d of data.documents) {
    const existing = await getDoc(doc(db, 'documents', toValidDocId(d.id, 'doc')));
    if (!existing.exists()) {
      await saveDocumentToFirestore(d);
      count++;
    }
  }
  for (const mov of data.movements) {
    const existing = await getDoc(doc(db, 'movements', toValidDocId(mov.id, 'mov')));
    if (!existing.exists()) {
      await saveMovementToFirestore(mov);
      count++;
    }
  }
  for (const u of data.users) {
    if (u.email.toLowerCase() === MASTER_ADMIN_EMAIL.toLowerCase()) continue;
    const preId = emailToPreAddedDocId(u.email);
    const snap = await getDoc(doc(db, 'users', preId));
    if (!snap.exists()) {
      // Also check if a UID-keyed doc already exists for this email
      const byEmailSnap = await getDocs(
        query(collection(db, 'users'), where('email', '==', u.email.toLowerCase()), limit(1))
      );
      if (byEmailSnap.empty) {
        await adminCreateUserInFirestore(u);
        count++;
      }
    }
  }

  return { syncedCount: count };
};
