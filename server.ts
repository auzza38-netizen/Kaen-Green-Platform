import express from 'express';
import path from 'path';
import fs from 'fs';
import { createServer as createViteServer, loadEnv } from 'vite';
import { getFirebaseBrowserConfig } from './netlify/functions/firebase-browser-config.mjs';
import { GoogleGenAI, Type } from '@google/genai';
import {
  INITIAL_PRODUCTS,
  INITIAL_MOVEMENTS,
  INITIAL_DOCUMENTS,
  INITIAL_USERS,
  INITIAL_CUSTOMERS,
  INITIAL_SUPPLIERS,
  INITIAL_NOTIFICATIONS,
  ALL_TABS,
  DEFAULT_MEMBER_TABS
} from './src/mockData.ts';
import { MASTER_ADMIN_EMAIL } from './src/types.ts';

const PORT = 3000;
const DATA_DIR = path.join(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const BACKUPS_DIR = path.join(DATA_DIR, 'backups');

// Ensure data directories exist
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
if (!fs.existsSync(BACKUPS_DIR)) {
  fs.mkdirSync(BACKUPS_DIR, { recursive: true });
}

// In-Memory Database initialized from file or mockData
interface DBState {
  products: typeof INITIAL_PRODUCTS;
  movements: typeof INITIAL_MOVEMENTS;
  documents: typeof INITIAL_DOCUMENTS;
  users: typeof INITIAL_USERS;
  customers: typeof INITIAL_CUSTOMERS;
  suppliers: typeof INITIAL_SUPPLIERS;
  notifications: typeof INITIAL_NOTIFICATIONS;
  logs: { id: string; action: string; user: string; details: string; timestamp: string }[];
}

function loadDB(): DBState {
  try {
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<DBState>;
      const users = (parsed.users && parsed.users.length > 0 ? parsed.users : INITIAL_USERS).map(u =>
        u.email.toLowerCase() === MASTER_ADMIN_EMAIL
          ? {
              ...u,
              role: 'admin' as const,
              isMasterAdmin: true,
              approved: true,
              suspended: false,
              allowedTabs: ALL_TABS
            }
          : {
              ...u,
              allowedTabs: Array.isArray(u.allowedTabs)
                ? u.allowedTabs.filter(t => ALL_TABS.includes(t))
                : DEFAULT_MEMBER_TABS
            }
      );
      return {
        products: parsed.products || INITIAL_PRODUCTS,
        movements: parsed.movements || INITIAL_MOVEMENTS,
        documents: parsed.documents || INITIAL_DOCUMENTS,
        users,
        customers: parsed.customers || INITIAL_CUSTOMERS,
        suppliers: parsed.suppliers || INITIAL_SUPPLIERS,
        notifications: parsed.notifications || INITIAL_NOTIFICATIONS,
        logs: parsed.logs || []
      };
    }
  } catch (err) {
    console.error('Error loading DB file, falling back to initial data:', err);
  }
  const defaultState: DBState = {
    products: INITIAL_PRODUCTS,
    movements: INITIAL_MOVEMENTS,
    documents: INITIAL_DOCUMENTS,
    users: INITIAL_USERS,
    customers: INITIAL_CUSTOMERS,
    suppliers: INITIAL_SUPPLIERS,
    notifications: INITIAL_NOTIFICATIONS,
    logs: []
  };
  saveDB(defaultState);
  return defaultState;
}

function saveDB(state: DBState) {
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(state, null, 2), 'utf-8');
  } catch (err) {
    console.error('Error writing DB file:', err);
  }
}

let db = loadDB();

// Automatic periodic backup every 6 hours or on system boot
function performAutoBackup() {
  try {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupFileName = `auto-backup-${timestamp}.json`;
    const backupPath = path.join(BACKUPS_DIR, backupFileName);
    fs.writeFileSync(backupPath, JSON.stringify(db, null, 2), 'utf-8');
    console.log(`[Auto Backup] Successfully backed up database to ${backupFileName}`);
  } catch (e) {
    console.error('[Auto Backup Error]', e);
  }
}

performAutoBackup();

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  const firebaseEnv = loadEnv(
    process.env.NODE_ENV === 'production' ? 'production' : 'development',
    process.cwd(),
    'FIREBASE_WEB_API_KEY'
  );
  app.get('/api/firebase-browser-config', (_req, res) => {
    const config = getFirebaseBrowserConfig(
      process.env.FIREBASE_WEB_API_KEY || firebaseEnv.FIREBASE_WEB_API_KEY
    );
    res.set('Cache-Control', 'no-store');
    if (!config) {
      res.status(503).end();
      return;
    }
    res.json(config);
  });

  // API Endpoints
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', time: new Date().toISOString() });
  });

  // Get full current application data state
  app.get('/api/data', (req, res) => {
    res.json(db);
  });

  // Save / Add / Update Product
  app.post('/api/products', (req, res) => {
    const { product, operatorName } = req.body;
    if (!product || !product.code || !product.name) {
      return res.status(400).json({ error: 'ข้อมูลสินค้าไม่ครบถ้วน' });
    }

    const existingIndex = db.products.findIndex(p => p.id === product.id || p.code === product.code);
    let updatedProduct;

    if (existingIndex >= 0) {
      const oldProd = db.products[existingIndex];
      const qtyDiff = (product.quantity || 0) - oldProd.quantity;

      updatedProduct = {
        ...oldProd,
        ...product,
        updatedAt: new Date().toISOString()
      };
      db.products[existingIndex] = updatedProduct;

      if (qtyDiff !== 0) {
        db.movements.unshift({
          id: `m-${Date.now()}`,
          productId: updatedProduct.id,
          productCode: updatedProduct.code,
          productName: updatedProduct.name,
          type: qtyDiff > 0 ? 'IN' : 'ADJUST',
          quantity: Math.abs(qtyDiff),
          balanceAfter: updatedProduct.quantity,
          refDocumentNo: 'MANUAL_EDIT',
          note: `ปรับปรุงสต็อคโดยผู้ใช้ (${qtyDiff > 0 ? '+' : ''}${qtyDiff})`,
          createdBy: operatorName || 'System',
          createdAt: new Date().toISOString()
        });
      }
    } else {
      updatedProduct = {
        id: product.id || `p-${Date.now()}`,
        code: product.code,
        qrCode: product.qrCode || `QR-${product.code}`,
        name: product.name,
        category: product.category || 'สินค้าทั่วไป',
        unit: product.unit || 'ชิ้น',
        costPrice: Number(product.costPrice) || 0,
        sellingPrice: Number(product.sellingPrice) || 0,
        quantity: Number(product.quantity) || 0,
        minQuantity: Number(product.minQuantity) || 5,
        location: product.location || 'คลังหลัก',
        imageUrl:
          product.imageUrl ||
          'https://images.unsplash.com/photo-1586201375761-83865001e31c?w=400&auto=format&fit=crop&q=80',
        description: product.description || '',
        updatedAt: new Date().toISOString()
      };
      db.products.push(updatedProduct);

      db.movements.unshift({
        id: `m-${Date.now()}`,
        productId: updatedProduct.id,
        productCode: updatedProduct.code,
        productName: updatedProduct.name,
        type: 'IN',
        quantity: updatedProduct.quantity,
        balanceAfter: updatedProduct.quantity,
        refDocumentNo: 'INIT_ITEM',
        note: 'เพิ่มรายการสินค้าใหม่เข้าสู่ระบบ',
        createdBy: operatorName || 'System',
        createdAt: new Date().toISOString()
      });
    }

    if (updatedProduct.quantity <= updatedProduct.minQuantity) {
      const existsNotif = db.notifications.find(n => n.message.includes(updatedProduct.name) && !n.read);
      if (!existsNotif) {
        db.notifications.unshift({
          id: `n-${Date.now()}`,
          title: 'สินค้าใกล้หมด! (Low Stock Warning)',
          message: `${updatedProduct.name} เหลือเพียง ${updatedProduct.quantity} ${updatedProduct.unit} (จุดเตือน ${updatedProduct.minQuantity})`,
          type: 'warning',
          timestamp: new Date().toISOString(),
          read: false
        });
      }
    }

    db.logs.unshift({
      id: `log-${Date.now()}`,
      action: 'UPDATE_PRODUCT',
      user: operatorName || 'System',
      details: `บันทึก/แก้ไขสินค้า: ${updatedProduct.name} (${updatedProduct.code})`,
      timestamp: new Date().toISOString()
    });

    saveDB(db);
    res.json({ success: true, product: updatedProduct, data: db });
  });

  // Delete product
  app.delete('/api/products/:id', (req, res) => {
    const { id } = req.params;
    const { operatorName } = req.query;
    const prod = db.products.find(p => p.id === id);
    if (!prod) return res.status(404).json({ error: 'ไม่พบสินค้า' });

    db.products = db.products.filter(p => p.id !== id);
    db.logs.unshift({
      id: `log-${Date.now()}`,
      action: 'DELETE_PRODUCT',
      user: (operatorName as string) || 'System',
      details: `ลบสินค้า: ${prod.name} (${prod.code})`,
      timestamp: new Date().toISOString()
    });

    saveDB(db);
    res.json({ success: true, data: db });
  });

  // Customers CRUD
  app.post('/api/customers', (req, res) => {
    const { customer, operatorName } = req.body;
    if (!customer || !customer.name) {
      return res.status(400).json({ error: 'ข้อมูลลูกค้าไม่ครบถ้วน' });
    }
    const idx = db.customers.findIndex(c => c.id === customer.id);
    if (idx >= 0) {
      db.customers[idx] = { ...db.customers[idx], ...customer };
    } else {
      db.customers.unshift({
        ...customer,
        id: customer.id || `cust-${Date.now()}`,
        createdAt: customer.createdAt || new Date().toISOString()
      });
    }
    db.logs.unshift({
      id: `log-${Date.now()}`,
      action: idx >= 0 ? 'UPDATE_CUSTOMER' : 'ADD_CUSTOMER',
      user: operatorName || 'System',
      details: `บันทึกข้อมูลลูกค้า/ผู้รับสินค้า: ${customer.name}`,
      timestamp: new Date().toISOString()
    });
    saveDB(db);
    res.json({ success: true, data: db });
  });

  app.delete('/api/customers/:id', (req, res) => {
    const { id } = req.params;
    db.customers = db.customers.filter(c => c.id !== id);
    saveDB(db);
    res.json({ success: true, data: db });
  });

  // Suppliers CRUD
  app.post('/api/suppliers', (req, res) => {
    const { supplier, operatorName } = req.body;
    if (!supplier || !supplier.name) {
      return res.status(400).json({ error: 'ข้อมูลผู้จัดส่งสินค้า (Supplier) ไม่ครบถ้วน' });
    }
    const idx = db.suppliers.findIndex(s => s.id === supplier.id);
    if (idx >= 0) {
      db.suppliers[idx] = { ...db.suppliers[idx], ...supplier };
    } else {
      db.suppliers.unshift({
        ...supplier,
        id: supplier.id || `sup-${Date.now()}`,
        createdAt: supplier.createdAt || new Date().toISOString()
      });
    }
    db.logs.unshift({
      id: `log-${Date.now()}`,
      action: idx >= 0 ? 'UPDATE_SUPPLIER' : 'ADD_SUPPLIER',
      user: operatorName || 'System',
      details: `บันทึกข้อมูลผู้จัดส่งสินค้า (Supplier): ${supplier.name}`,
      timestamp: new Date().toISOString()
    });
    saveDB(db);
    res.json({ success: true, data: db });
  });

  app.delete('/api/suppliers/:id', (req, res) => {
    const { id } = req.params;
    db.suppliers = db.suppliers.filter(s => s.id !== id);
    saveDB(db);
    res.json({ success: true, data: db });
  });

  // Save / Create Document
  app.post('/api/documents', (req, res) => {
    const { document, operatorName } = req.body;
    if (!document || !document.items || document.items.length === 0) {
      return res.status(400).json({ error: 'เอกสารต้องมีรายการสินค้าอย่างน้อย 1 รายการ' });
    }

    const prefix =
      document.type === 'QUOTATION'
        ? 'QT'
        : document.type === 'DELIVERY_NOTE'
        ? 'DO'
        : document.type === 'BILLING_NOTE'
        ? 'INV'
        : document.type === 'PURCHASE_ORDER'
        ? 'PO'
        : 'REC';

    const docId = document.id || `doc-${Date.now()}`;
    const docNo =
      document.documentNo ||
      `${prefix}-${new Date().toISOString().slice(0, 7).replace('-', '')}-${Math.floor(100 + Math.random() * 900)}`;

    const newDoc = {
      ...document,
      id: docId,
      documentNo: docNo,
      issuedAt: document.issuedAt || new Date().toISOString()
    };

    // Deduct stock only for customer Delivery Note and Receipt
    const shouldDeductStock =
      (document.type === 'DELIVERY_NOTE' || document.type === 'RECEIPT') &&
      document.partyType !== 'SUPPLIER';

    if (shouldDeductStock) {
      for (const item of newDoc.items) {
        const prod = db.products.find(p => p.code === item.productCode || p.id === item.productId);
        if (prod) {
          const deductQty = item.quantity;
          prod.quantity = Math.max(0, prod.quantity - deductQty);
          prod.updatedAt = new Date().toISOString();

          db.movements.unshift({
            id: `m-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
            productId: prod.id,
            productCode: prod.code,
            productName: prod.name,
            type: document.type === 'RECEIPT' ? 'SALE' : 'OUT',
            quantity: deductQty,
            balanceAfter: prod.quantity,
            refDocumentNo: docNo,
            note: `${document.type === 'RECEIPT' ? 'ขายสินค้าตามใบเสร็จรับเงิน' : 'จัดส่งสินค้าตามใบส่งของ'} (${docNo})`,
            createdBy: operatorName || 'System',
            createdAt: new Date().toISOString()
          });

          if (prod.quantity <= prod.minQuantity) {
            db.notifications.unshift({
              id: `n-${Date.now()}`,
              title: 'สินค้าใกล้หมด! (Low Stock Warning)',
              message: `${prod.name} เหลือเพียง ${prod.quantity} ${prod.unit} (จุดเตือน ${prod.minQuantity})`,
              type: 'warning',
              timestamp: new Date().toISOString(),
              read: false
            });
          }
        }
      }
    }

    db.documents.unshift(newDoc);
    db.logs.unshift({
      id: `log-${Date.now()}`,
      action: 'CREATE_DOCUMENT',
      user: operatorName || 'System',
      details: `ออกเอกสาร ${docNo} (${newDoc.type}) คู่ค้า: ${newDoc.customerName} ยอดรวม: ฿${newDoc.totalAmount.toLocaleString()}`,
      timestamp: new Date().toISOString()
    });

    saveDB(db);
    res.json({ success: true, document: newDoc, data: db });
  });

  // Update Delivery Status
  app.post('/api/documents/status', (req, res) => {
    const {
      documentId,
      status,
      trackingNo,
      deliveryCompany,
      deliveredAt,
      deliveryRecipientSigned,
      deliveryNoteConfirm,
      operatorName
    } = req.body;
    const doc = db.documents.find(d => d.id === documentId);
    if (!doc) return res.status(404).json({ error: 'ไม่พบเอกสาร' });

    doc.deliveryStatus = status;
    if (trackingNo !== undefined) doc.trackingNo = trackingNo;
    if (deliveryCompany !== undefined) doc.deliveryCompany = deliveryCompany;
    if (status === 'DELIVERED') {
      doc.deliveredAt = deliveredAt || new Date().toISOString();
      doc.deliveredBy = operatorName || 'System';
      if (deliveryRecipientSigned !== undefined) {
        doc.deliveryRecipientSigned = deliveryRecipientSigned;
      }
      if (deliveryNoteConfirm !== undefined) {
        doc.deliveryNoteConfirm = deliveryNoteConfirm;
      }
    }

    const statusTextTH =
      status === 'DELIVERED'
        ? 'จัดส่งสำเร็จ'
        : status === 'IN_TRANSIT'
        ? 'อยู่ระหว่างจัดส่ง'
        : status === 'PREPARING'
        ? 'กำลังเตรียมสินค้า'
        : 'ยกเลิกรายการ';

    db.notifications.unshift({
      id: `n-${Date.now()}`,
      title: `อัปเดตสถานะการจัดส่ง (${doc.documentNo})`,
      message: `เอกสาร ${doc.documentNo} ถึง ${doc.customerName} สถานะเปลี่ยนเป็น: ${statusTextTH}`,
      type: status === 'DELIVERED' ? 'success' : 'info',
      timestamp: new Date().toISOString(),
      read: false
    });

    db.logs.unshift({
      id: `log-${Date.now()}`,
      action: 'UPDATE_DELIVERY_STATUS',
      user: operatorName || 'System',
      details: `อัปเดตสถานะส่งของ ${doc.documentNo} -> ${statusTextTH}`,
      timestamp: new Date().toISOString()
    });

    saveDB(db);
    res.json({ success: true, data: db });
  });

  // Get latest users list (for live Master Admin sync & login check)
  app.get('/api/users', (req, res) => {
    res.json({ users: db.users });
  });

  // Upsert / Register Gmail User
  app.post('/api/users', (req, res) => {
    const { user, operatorName } = req.body;
    if (!user || !user.email) {
      return res.status(400).json({ error: 'ต้องระบุอีเมลผู้ใช้งาน' });
    }
    const normalizedEmail = String(user.email).trim().toLowerCase();
    const isMaster = normalizedEmail === MASTER_ADMIN_EMAIL;
    const existingIdx = db.users.findIndex(u => u.email.toLowerCase() === normalizedEmail);
    let savedUser;

    if (existingIdx >= 0) {
      savedUser = {
        ...db.users[existingIdx],
        ...user,
        email: normalizedEmail,
        role: isMaster ? 'admin' : user.role || db.users[existingIdx].role,
        isMasterAdmin: isMaster,
        approved: isMaster ? true : user.approved ?? db.users[existingIdx].approved,
        suspended: isMaster ? false : user.suspended ?? db.users[existingIdx].suspended,
        allowedTabs: isMaster
          ? ALL_TABS
          : user.allowedTabs || db.users[existingIdx].allowedTabs || DEFAULT_MEMBER_TABS
      };
      db.users[existingIdx] = savedUser;
    } else {
      savedUser = {
        id: user.id || `usr-${Date.now()}`,
        name: user.name || normalizedEmail.split('@')[0],
        email: normalizedEmail,
        role: isMaster ? 'admin' : user.role || 'member',
        isMasterAdmin: isMaster,
        allowedTabs: isMaster ? ALL_TABS : user.allowedTabs || DEFAULT_MEMBER_TABS,
        phone: user.phone || '',
        department: user.department || 'ผู้ใช้งาน Gmail KAEN GREEN',
        avatarUrl:
          user.avatarUrl ||
          'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
        approved: isMaster ? true : Boolean(user.approved),
        suspended: false,
        createdAt: user.createdAt || new Date().toISOString(),
        loginMethod: 'google' as const
      };
      db.users.push(savedUser);

      if (!savedUser.approved && !isMaster) {
        db.notifications.unshift({
          id: `n-${Date.now()}`,
          title: 'มีผู้สมัครสมาชิกใหม่รออนุมัติ',
          message: `${savedUser.name} (${savedUser.email}) ลงทะเบียนขอสิทธิ์เข้าใช้งานระบบ`,
          type: 'info',
          timestamp: new Date().toISOString(),
          read: false
        });
      }
    }

    db.logs.unshift({
      id: `log-${Date.now()}`,
      action: existingIdx >= 0 ? 'USER_UPDATED' : 'USER_REGISTERED',
      user: operatorName || normalizedEmail,
      details: `${existingIdx >= 0 ? 'อัปเดต' : 'ลงทะเบียน'}บัญชี Gmail: ${normalizedEmail}`,
      timestamp: new Date().toISOString()
    });

    saveDB(db);
    res.json({ success: true, user: savedUser, users: db.users, data: db });
  });

  // User Approval / Role / Permissions Management by Master Admin
  app.post('/api/users/approve', (req, res) => {
    const { userId, approved, role, suspended, allowedTabs, operatorName } = req.body;
    const user = db.users.find(u => u.id === userId);
    if (!user) return res.status(404).json({ error: 'ไม่พบผู้ใช้' });

    if (user.email.toLowerCase() === MASTER_ADMIN_EMAIL) {
      return res.json({ success: true, data: db });
    }

    if (approved !== undefined) user.approved = approved;
    if (role) user.role = role;
    if (suspended !== undefined) user.suspended = suspended;
    if (Array.isArray(allowedTabs)) user.allowedTabs = allowedTabs;

    db.logs.unshift({
      id: `log-${Date.now()}`,
      action: 'USER_PERMISSION_CHANGE',
      user: operatorName || MASTER_ADMIN_EMAIL,
      details: `ปรับสิทธิ์ผู้ใช้ ${user.name} (${user.email}): อนุมัติ=${user.approved}, บทบาท=${user.role}, ระงับ=${Boolean(user.suspended)}`,
      timestamp: new Date().toISOString()
    });

    saveDB(db);
    res.json({ success: true, data: db });
  });

  app.delete('/api/users/:id', (req, res) => {
    const { id } = req.params;
    const target = db.users.find(u => u.id === id);
    if (!target) return res.status(404).json({ error: 'ไม่พบผู้ใช้' });
    if (target.email.toLowerCase() === MASTER_ADMIN_EMAIL) {
      return res.status(403).json({ error: 'ไม่สามารถลบบัญชี Master Admin ได้' });
    }
    db.users = db.users.filter(u => u.id !== id);
    db.logs.unshift({
      id: `log-${Date.now()}`,
      action: 'DELETE_USER',
      user: MASTER_ADMIN_EMAIL,
      details: `ลบบัญชีผู้ใช้ ${target.name} (${target.email})`,
      timestamp: new Date().toISOString()
    });
    saveDB(db);
    res.json({ success: true, data: db });
  });

  // Google Sheets Sync Log Endpoint
  app.post('/api/sheets/sync', (req, res) => {
    const { targetEmail, productsCount, documentsCount } = req.body;
    db.logs.unshift({
      id: `log-${Date.now()}`,
      action: 'GOOGLE_SHEETS_SYNC',
      user: targetEmail || MASTER_ADMIN_EMAIL,
      details: `ซิงค์ข้อมูลสินค้า ${productsCount ?? db.products.length} รายการ และเอกสาร ${documentsCount ?? db.documents.length} ฉบับ`,
      timestamp: new Date().toISOString()
    });
    saveDB(db);
    res.json({ success: true });
  });

  // Backup Endpoints
  app.get('/api/backups', (req, res) => {
    try {
      const files = fs.readdirSync(BACKUPS_DIR);
      const backupList = files
        .map(file => {
          const filePath = path.join(BACKUPS_DIR, file);
          const stats = fs.statSync(filePath);
          return {
            id: file,
            filename: file,
            size: `${(stats.size / 1024).toFixed(1)} KB`,
            createdAt: stats.mtime.toISOString(),
            auto: file.startsWith('auto-')
          };
        })
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

      res.json(backupList);
    } catch (err) {
      res.status(500).json({ error: 'ไม่สามารถดึงข้อมูลรายการสำรองได้' });
    }
  });

  app.post('/api/backups/create', (req, res) => {
    const { operatorName } = req.body;
    try {
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const filename = `manual-backup-${timestamp}.json`;
      const filePath = path.join(BACKUPS_DIR, filename);
      fs.writeFileSync(filePath, JSON.stringify(db, null, 2), 'utf-8');

      db.logs.unshift({
        id: `log-${Date.now()}`,
        action: 'CREATE_BACKUP',
        user: operatorName || 'Admin',
        details: `สร้างไฟล์สำรองข้อมูลแบบ Manual: ${filename}`,
        timestamp: new Date().toISOString()
      });
      saveDB(db);

      res.json({ success: true, filename, data: db });
    } catch (err) {
      res.status(500).json({ error: 'สร้างไฟล์สำรองไม่สำเร็จ' });
    }
  });

  app.post('/api/backups/restore', (req, res) => {
    const { filename, backupData, operatorName } = req.body;
    try {
      let targetState: DBState | null = null;
      if (backupData) {
        targetState = backupData;
      } else if (filename) {
        const filePath = path.join(BACKUPS_DIR, filename);
        if (fs.existsSync(filePath)) {
          const raw = fs.readFileSync(filePath, 'utf-8');
          targetState = JSON.parse(raw);
        }
      }

      if (!targetState || !targetState.products) {
        return res.status(400).json({ error: 'ไฟล์สำรองไม่ถูกต้อง หรือข้อมูลสูญหาย' });
      }

      db = targetState;
      db.logs.unshift({
        id: `log-${Date.now()}`,
        action: 'RESTORE_BACKUP',
        user: operatorName || 'Admin',
        details: `คืนค่าระบบจากไฟล์สำรองข้อมูล (${filename || 'uploaded-file'})`,
        timestamp: new Date().toISOString()
      });
      saveDB(db);

      res.json({ success: true, message: 'คืนค่าสำรองข้อมูลสำเร็จเรียบร้อย', data: db });
    } catch (err) {
      res.status(500).json({ error: 'เกิดข้อผิดพลาดขณะคืนค่าไฟล์สำรอง' });
    }
  });

  // PO OCR Parsing Endpoint (Gemini Multimodal -> Structured PO JSON)
  app.post('/api/ocr/po', async (req, res) => {
    try {
      const { fileDataBase64, mimeType, rawText, products: clientProducts } = req.body;
      const apiKey = process.env.GEMINI_API_KEY;

      if (!apiKey) {
        return res.status(400).json({
          error:
            'ยังไม่ได้ตั้งค่า GEMINI_API_KEY ใน Secrets ของระบบ กรุณาเพิ่มคีย์ใน Settings > Secrets เพื่อใช้งาน OCR อ่านใบ PO'
        });
      }

      if (!fileDataBase64 && (!rawText || !String(rawText).trim())) {
        return res.status(400).json({
          error: 'กรุณาอัปโหลดไฟล์ภาพ/PDF ใบสั่งซื้อ (PO) หรือวางข้อความจากใบ PO'
        });
      }

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build'
          }
        }
      });

      const catalog = Array.isArray(clientProducts) && clientProducts.length > 0 ? clientProducts : db.products;
      const catalogHint =
        catalog.length > 0
          ? `\nรายการสินค้าที่มีในคลังปัจจุบัน (ให้จับคู่ productCode และ productName ให้ตรงที่สุดถ้าเป็นสินค้าเดียวกัน):\n${catalog
              .slice(0, 80)
              .map((p: any) => `- [${p.code}] ${p.name} (หน่วย: ${p.unit}, ราคาขาย: ${p.sellingPrice})`)
              .join('\n')}`
          : '';

      const promptText = `อ่านข้อมูลจากใบสั่งซื้อ (Purchase Order / PO) นี้ด้วย OCR และแยกข้อมูลสำคัญออกมาเป็น JSON ตามสคีมาที่กำหนดให้ครบถ้วนและแม่นยำที่สุด:
- แยกเลขที่ใบ PO (poNumber), วันที่ (poDate), ชื่อบริษัท/ลูกค้าผู้สั่งซื้อ (customerName), ชื่อผู้ติดต่อ/ผู้รับสินค้า (recipientName), เบอร์โทร (customerPhone), เลขประจำตัวผู้เสียภาษี (customerTaxId), ที่อยู่จัดส่ง (customerAddress), หมายเหตุ (notes)
- แยกรายการสินค้าทั้งหมด (items): รหัสสินค้า (productCode), ชื่อสินค้า (productName), หน่วยนับ (unit), จำนวน (quantity เป็นตัวเลข), ราคาต่อหน่วย (unitPrice เป็นตัวเลข), ยอดรวมรายการ (amount เป็นตัวเลข)
- หากไฟล์ไม่มีรหัสสินค้า ให้ใช้ค่าว่าง "" หรือจับคู่จากคลังสินค้าด้านล่าง${catalogHint}`;

      const parts: any[] = [];
      if (fileDataBase64 && mimeType) {
        const cleanBase64 = String(fileDataBase64).replace(/^data:[^;]+;base64,/, '');
        parts.push({
          inlineData: {
            mimeType: String(mimeType),
            data: cleanBase64
          }
        });
      }
      if (rawText && String(rawText).trim()) {
        parts.push({ text: `ข้อความจากใบ PO:\n${String(rawText).trim()}` });
      }
      parts.push({ text: promptText });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: { parts },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              poNumber: { type: Type.STRING, description: 'Purchase Order number (เลขที่ใบ PO)' },
              poDate: { type: Type.STRING, description: 'PO issue date if present' },
              customerName: { type: Type.STRING, description: 'Buyer / customer company name' },
              recipientName: { type: Type.STRING, description: 'Recipient or contact person name' },
              customerPhone: { type: Type.STRING, description: 'Phone number' },
              customerTaxId: { type: Type.STRING, description: 'Tax ID number' },
              customerAddress: { type: Type.STRING, description: 'Delivery or billing address' },
              notes: { type: Type.STRING, description: 'Notes or delivery instructions' },
              items: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    productCode: { type: Type.STRING, description: 'Product code / SKU / Barcode' },
                    productName: { type: Type.STRING, description: 'Product name' },
                    unit: { type: Type.STRING, description: 'Unit of measurement' },
                    quantity: { type: Type.NUMBER, description: 'Ordered quantity' },
                    unitPrice: { type: Type.NUMBER, description: 'Price per unit' },
                    amount: { type: Type.NUMBER, description: 'Line total amount' }
                  }
                }
              }
            }
          }
        }
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      const rawItems = Array.isArray(parsed.items) ? parsed.items : [];

      const matchedItems = rawItems.map((item: any) => {
        const code = String(item.productCode || '').trim().toLowerCase();
        const name = String(item.productName || '').trim().toLowerCase();
        const foundProd = catalog.find((p: any) => {
          const pCode = String(p.code || '').trim().toLowerCase();
          const pName = String(p.name || '').trim().toLowerCase();
          return (code && pCode === code) || (name && (pName === name || pName.includes(name) || name.includes(pName)));
        });

        const qty = Math.max(1, Number(item.quantity) || 1);
        const unitPrice = Number(item.unitPrice) || foundProd?.sellingPrice || 0;
        const amount = Number(item.amount) || Number((qty * unitPrice).toFixed(2));

        return {
          productId: foundProd?.id || '',
          productCode: foundProd?.code || String(item.productCode || `OCR-${Math.floor(100 + Math.random() * 900)}`),
          productName: foundProd?.name || String(item.productName || 'สินค้าจากใบ PO'),
          unit: String(item.unit || foundProd?.unit || 'หน่วย'),
          quantity: qty,
          unitPrice,
          amount
        };
      });

      res.json({
        success: true,
        poData: {
          poNumber: String(parsed.poNumber || ''),
          poDate: String(parsed.poDate || ''),
          customerName: String(parsed.customerName || ''),
          recipientName: String(parsed.recipientName || ''),
          customerPhone: String(parsed.customerPhone || ''),
          customerTaxId: String(parsed.customerTaxId || ''),
          customerAddress: String(parsed.customerAddress || ''),
          notes: String(parsed.notes || ''),
          items: matchedItems
        }
      });
    } catch (error: any) {
      console.error('PO OCR Error:', error);
      res.status(500).json({
        error: `ไม่สามารถอ่านข้อมูลใบ PO ด้วย OCR ได้: ${error?.message || 'โปรดลองใหม่อีกครั้ง'}`
      });
    }
  });

  // Vite development middleware or static production serving
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening at http://0.0.0.0:${PORT}`);
  });
}

startServer();
