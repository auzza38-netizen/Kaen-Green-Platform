import React, { useState, useEffect } from 'react';
import { User, BackupRecord, AppTabId, MASTER_ADMIN_EMAIL } from '../types';
import { ALL_TABS, DEFAULT_MEMBER_TABS } from '../mockData';
import { googleSignIn } from '../firebaseAuth';
import { upsertSignedInUserToFirestore } from '../firestoreSync';
import {
  Users,
  Database,
  History,
  CheckCircle2,
  XCircle,
  Upload,
  Clock,
  HardDrive,
  X,
  ShieldCheck,
  SlidersHorizontal,
  RefreshCw,
  UserPlus,
  Cloud
} from 'lucide-react';

interface AdminBackofficeProps {
  users: User[];
  onApproveUser: (userId: string, approved: boolean, role?: 'admin' | 'member') => void;
  onToggleSuspendUser?: (userId: string, suspended: boolean) => void;
  onAddUser?: (user: Omit<User, 'id' | 'createdAt'>) => void;
  onDeleteUser?: (userId: string) => void;
  onUpdateUserPermissions?: (userId: string, allowedTabs: AppTabId[]) => void;
  onRefreshUsers?: () => Promise<void> | void;
  isRefreshingUsers?: boolean;
  onSyncToFirestore?: () => Promise<void>;
  isSyncingFirestore?: boolean;
  firebaseAuthEmail?: string | null;
  currentUser: User;
  logs: { id: string; action: string; user: string; details: string; timestamp: string }[];
  onTriggerBackup: () => void;
  onRestoreBackup: (filename?: string, backupData?: any) => void;
}

const TAB_LABELS: { id: AppTabId; label: string; group: string }[] = [
  { id: 'inventory', label: 'เช็คสต็อคสินค้า', group: 'คลังสินค้า' },
  { id: 'customers', label: 'ลูกค้า / ผู้รับสินค้า', group: 'ลูกค้าและ Supplier' },
  { id: 'suppliers', label: 'ผู้จัดส่งสินค้า (Supplier)', group: 'ลูกค้าและ Supplier' },
  { id: 'documents', label: 'เอกสารการค้า (QT/DO/INV/REC/PO)', group: 'ลูกค้าและ Supplier' },
  { id: 'delivery_status', label: 'ติดตามส่งสินค้า (ใบส่งของ)', group: 'ลูกค้าและ Supplier' },
  { id: 'reports', label: 'รายงานการขายและเคลื่อนไหวสต็อค', group: 'รายงานและคลาวด์' },
  { id: 'workspace', label: 'Google Sheets Sync', group: 'รายงานและคลาวด์' },
  { id: 'admin', label: 'ตั้งค่าระบบและผู้ใช้งาน', group: 'รายงานและคลาวด์' }
];

export const AdminBackoffice: React.FC<AdminBackofficeProps> = ({
  users = [],
  onApproveUser,
  onToggleSuspendUser,
  onAddUser,
  onDeleteUser,
  onUpdateUserPermissions,
  onRefreshUsers,
  isRefreshingUsers = false,
  onSyncToFirestore,
  isSyncingFirestore = false,
  firebaseAuthEmail = null,
  currentUser,
  logs = [],
  onTriggerBackup,
  onRestoreBackup
}) => {
  const safeUsers = users || [];
  const safeLogs = logs || [];
  const pendingUsers = safeUsers.filter(
    u => !u.approved && !u.suspended && u.email.toLowerCase() !== MASTER_ADMIN_EMAIL
  );
  const [activeSubTab, setActiveSubTab] = useState<'users' | 'backup' | 'logs'>('users');
  const [backupsList, setBackupsList] = useState<BackupRecord[]>([]);

  const [permissionUser, setPermissionUser] = useState<User | null>(null);
  const [editingTabs, setEditingTabs] = useState<AppTabId[]>([]);

  const [showAddUserModal, setShowAddUserModal] = useState(false);
  const [newUserForm, setNewUserForm] = useState({
    name: '',
    email: '',
    role: 'member' as 'admin' | 'member',
    phone: '',
    department: 'แผนกคลังสินค้าและเอกสารการค้า',
    approved: true,
    allowedTabs: DEFAULT_MEMBER_TABS as AppTabId[]
  });

  const isCurrentMasterAdmin =
    currentUser.isMasterAdmin || currentUser.email.toLowerCase() === MASTER_ADMIN_EMAIL;

  const fetchBackups = async () => {
    try {
      const res = await fetch('/api/backups');
      const data = await res.json();
      if (Array.isArray(data)) {
        setBackupsList(data);
      }
    } catch (e) {
      // ignore
    }
  };

  useEffect(() => {
    fetchBackups();
  }, [activeSubTab]);

  const handleFileUploadRestore = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = event => {
      try {
        const json = JSON.parse(event.target?.result as string);
        if (json && json.products) {
          onRestoreBackup(file.name, json);
        }
      } catch (err) {
        console.error(err);
      }
    };
    reader.readAsText(file);
  };

  const openPermissionEditor = (u: User) => {
    setPermissionUser(u);
    setEditingTabs(
      u.allowedTabs && u.allowedTabs.length > 0
        ? u.allowedTabs
        : u.role === 'admin'
        ? ALL_TABS
        : DEFAULT_MEMBER_TABS
    );
  };

  const toggleTabPermission = (tabId: AppTabId) => {
    setEditingTabs(prev =>
      prev.includes(tabId) ? prev.filter(t => t !== tabId) : [...prev, tabId]
    );
  };

  return (
    <div className="space-y-4">
      {/* Master Admin Banner */}
      <div className="bg-[#FAF8F3] px-4 py-3 rounded-2xl border border-[#E6E2D6] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 text-[#263E1A]">
          <ShieldCheck className="w-4 h-4 text-[#5A8F3E] shrink-0" />
          <span>
            <span className="font-semibold">ผู้จัดการสิทธิ์ระบบสูงสุด (Master Admin):</span>{' '}
            <span className="font-mono font-bold text-[#5A8F3E]">{MASTER_ADMIN_EMAIL}</span>
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {firebaseAuthEmail ? (
            <>
              <span className="text-[11px] text-[#5A8F3E] font-medium flex items-center gap-1">
                <Cloud className="w-3.5 h-3.5" />
                <span>ซิงค์ฐานข้อมูลกลาง Firestore แล้ว ({firebaseAuthEmail})</span>
              </span>
              {isCurrentMasterAdmin && onSyncToFirestore && (
                <button
                  type="button"
                  disabled={isSyncingFirestore}
                  onClick={() => onSyncToFirestore()}
                  className="px-2.5 py-1 bg-white hover:bg-[#EFECE2] border border-[#5A8F3E] text-[#263E1A] rounded-lg text-[11px] font-semibold transition-colors disabled:opacity-60"
                >
                  {isSyncingFirestore ? 'กำลังซิงค์...' : 'ซิงค์ข้อมูลปัจจุบันขึ้น Firestore'}
                </button>
              )}
            </>
          ) : (
            <button
              type="button"
              onClick={async () => {
                try {
                  const { user } = await googleSignIn();
                  await upsertSignedInUserToFirestore(user);
                  if (onRefreshUsers) await onRefreshUsers();
                } catch {
                  // Ignore cancelled popup
                }
              }}
              className="px-3 py-1 bg-[#5A8F3E] hover:bg-[#436E2C] text-white rounded-lg text-[11px] font-semibold transition-colors flex items-center gap-1.5"
            >
              <Cloud className="w-3.5 h-3.5" />
              <span>ยืนยันสิทธิ์ Google เพื่อซิงค์ฐานข้อมูลกลาง Firestore</span>
            </button>
          )}
        </div>
      </div>

      {/* Pending User Approvals Alert */}
      {pendingUsers.length > 0 && (
        <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-[#92400E]">
            <UserPlus className="w-4 h-4 shrink-0" />
            <span>
              มีผู้ใช้งานใหม่ลงทะเบียนรออนุมัติ{' '}
              <span className="font-bold underline">{pendingUsers.length} บัญชี</span>:{' '}
              {pendingUsers.map(u => u.email).join(', ')}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setActiveSubTab('users')}
            className="px-3 py-1 bg-[#92400E] text-white rounded-lg font-semibold shrink-0 self-start sm:self-auto"
          >
            ตรวจสอบและอนุมัติ
          </button>
        </div>
      )}

      {/* Sub-navigation & Quick Add */}
      <div className="bg-white p-4 rounded-2xl border border-[#E6E2D6] flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 text-xs font-medium bg-[#F7F5EF] p-1 rounded-xl border border-[#E6E2D6]">
          <button
            onClick={() => setActiveSubTab('users')}
            className={`px-3.5 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              activeSubTab === 'users'
                ? 'bg-[#5A8F3E] text-white'
                : 'text-[#6B665B] hover:text-[#23311D]'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>จัดการสิทธิ์ Gmail ({users.length})</span>
            {pendingUsers.length > 0 && (
              <span className="px-1.5 py-0.5 bg-[#D97706] text-white text-[10px] font-bold rounded-full tabular-nums">
                {pendingUsers.length}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveSubTab('backup')}
            className={`px-3.5 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              activeSubTab === 'backup'
                ? 'bg-[#5A8F3E] text-white'
                : 'text-[#6B665B] hover:text-[#23311D]'
            }`}
          >
            <Database className="w-3.5 h-3.5" />
            <span>สำรองข้อมูลคลาวด์</span>
          </button>

          <button
            onClick={() => setActiveSubTab('logs')}
            className={`px-3.5 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              activeSubTab === 'logs'
                ? 'bg-[#5A8F3E] text-white'
                : 'text-[#6B665B] hover:text-[#23311D]'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>ประวัติระบบ (Audit Logs)</span>
          </button>
        </div>

        {activeSubTab === 'users' && (
          <div className="flex items-center gap-2 shrink-0">
            {onRefreshUsers && (
              <button
                type="button"
                onClick={() => onRefreshUsers()}
                disabled={isRefreshingUsers}
                className="px-3 py-2 bg-[#F7F5EF] hover:bg-[#EFECE2] text-[#263E1A] border border-[#E6E2D6] font-medium rounded-xl text-xs transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-[#5A8F3E] ${isRefreshingUsers ? 'animate-spin' : ''}`} />
                <span>{isRefreshingUsers ? 'กำลังโหลด...' : 'รีเฟรชรายชื่อ'}</span>
              </button>
            )}
            <button
              onClick={() => setShowAddUserModal(true)}
              className="px-4 py-2 bg-[#5A8F3E] hover:bg-[#436E2C] text-white font-medium rounded-xl text-xs transition-colors whitespace-nowrap shrink-0"
            >
              + เพิ่มบัญชี Gmail ใหม่
            </button>
          </div>
        )}
      </div>

      {/* Subtab 1: Manage Users & Granular Permissions */}
      {activeSubTab === 'users' && (
        <div className="bg-white rounded-2xl border border-[#E6E2D6] overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead className="bg-[#FAF8F3] border-b border-[#E6E2D6]">
              <tr className="text-[#8B5E34] font-semibold">
                <th className="px-4 py-3">ชื่อผู้ใช้งาน</th>
                <th className="px-4 py-3">อีเมล Gmail</th>
                <th className="px-4 py-3">บทบาท</th>
                <th className="px-4 py-3">สิทธิ์เมนูที่อนุญาต</th>
                <th className="px-4 py-3">สถานะบัญชี</th>
                <th className="px-4 py-3 text-right">จัดการสิทธิ์ (Master Admin)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E2D6]">
              {safeUsers.map(u => {
                const isMaster = u.isMasterAdmin || u.email.toLowerCase() === MASTER_ADMIN_EMAIL;
                const grantedCount = isMaster
                  ? ALL_TABS.length
                  : u.allowedTabs?.length ?? (u.role === 'admin' ? ALL_TABS.length : DEFAULT_MEMBER_TABS.length);

                return (
                  <tr key={u.id} className="hover:bg-[#FAF8F3] transition-colors">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <img
                          src={u.avatarUrl || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150'}
                          alt={u.name}
                          referrerPolicy="no-referrer"
                          className="w-8 h-8 rounded-lg object-cover border border-[#E6E2D6]"
                        />
                        <div>
                          <div className="flex items-center gap-1.5">
                            <p className="font-semibold text-[#263E1A] text-xs">{u.name}</p>
                            {isMaster && (
                              <span className="px-1.5 py-0.5 bg-[#263E1A] text-[#F2C94C] text-[10px] font-semibold rounded">
                                Master Admin
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-[#6B665B]">{u.department || 'ทั่วไป'}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[#23311D] font-mono whitespace-nowrap">{u.email}</td>
                    <td className="px-4 py-3 font-medium text-[#263E1A] whitespace-nowrap">
                      {isMaster ? 'Master Admin' : u.role === 'admin' ? 'Admin' : 'Member'}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {isMaster ? (
                        <span className="text-[#5A8F3E] font-medium">เข้าถึงได้ทุกเมนู ({ALL_TABS.length}/{ALL_TABS.length})</span>
                      ) : (
                        <button
                          onClick={() => openPermissionEditor(u)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#F7F5EF] hover:bg-[#EFECE2] border border-[#E6E2D6] rounded-lg text-[#263E1A] font-medium"
                        >
                          <SlidersHorizontal className="w-3 h-3 text-[#5A8F3E]" />
                          <span className="tabular-nums">กำหนดเมนู ({grantedCount}/{ALL_TABS.length})</span>
                        </button>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {u.suspended ? (
                        <span className="text-[#DC2626] font-medium inline-flex items-center gap-1">
                          <XCircle className="w-3.5 h-3.5" />
                          <span>ระงับใช้งาน</span>
                        </span>
                      ) : u.approved ? (
                        <span className="text-[#5A8F3E] font-medium inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>อนุมัติแล้ว</span>
                        </span>
                      ) : (
                        <span className="text-[#D97706] font-medium inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" />
                          <span>รออนุมัติ</span>
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {isMaster ? (
                        <span className="text-[11px] text-[#8B5E34] font-medium">
                          บัญชีหลัก (ล็อคสิทธิ์สูงสุด)
                        </span>
                      ) : (
                        <div className="flex items-center justify-end gap-1.5">
                          {!u.approved ? (
                            <button
                              onClick={() => onApproveUser(u.id, true)}
                              className="px-2.5 py-1 bg-[#5A8F3E] text-white rounded-lg font-medium text-xs"
                            >
                              อนุมัติ
                            </button>
                          ) : (
                            <button
                              onClick={() => onApproveUser(u.id, false)}
                              className="px-2.5 py-1 bg-[#F7F5EF] text-[#6B665B] hover:text-[#23311D] border border-[#E6E2D6] rounded-lg text-xs"
                            >
                              ยกเลิกอนุมัติ
                            </button>
                          )}

                          <button
                            onClick={() => onApproveUser(u.id, u.approved, u.role === 'admin' ? 'member' : 'admin')}
                            className="px-2.5 py-1 bg-[#F7F5EF] text-[#23311D] hover:bg-[#EFECE2] border border-[#E6E2D6] rounded-lg text-xs"
                          >
                            เป็น {u.role === 'admin' ? 'Member' : 'Admin'}
                          </button>

                          {u.id !== currentUser.id && (
                            <>
                              <button
                                onClick={() => onToggleSuspendUser && onToggleSuspendUser(u.id, !u.suspended)}
                                className="px-2.5 py-1 bg-[#F7F5EF] text-[#8B5E34] border border-[#E6E2D6] rounded-lg text-xs"
                              >
                                {u.suspended ? 'ปลดระงับ' : 'ระงับ'}
                              </button>
                              <button
                                onClick={() => onDeleteUser && onDeleteUser(u.id)}
                                className="px-2.5 py-1 text-[#DC2626] hover:bg-[#F7F5EF] rounded-lg text-xs"
                              >
                                ลบ
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Granular Tab Permissions Modal */}
      {permissionUser && (
        <div className="fixed inset-0 z-50 bg-[#23311D]/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-[#E6E2D6] space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-[#E6E2D6] pb-3">
              <div>
                <h3 className="font-bold text-[#263E1A] text-base flex items-center gap-2">
                  <SlidersHorizontal className="w-4 h-4 text-[#5A8F3E]" />
                  <span>กำหนดสิทธิ์เข้าใช้งานเมนู: {permissionUser.name}</span>
                </h3>
                <p className="text-[11px] font-mono text-[#8B5E34] mt-0.5">{permissionUser.email}</p>
              </div>
              <button onClick={() => setPermissionUser(null)} className="text-[#8B5E34]">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 bg-[#F7F5EF] p-2.5 rounded-xl border border-[#E6E2D6]">
              <span className="font-semibold text-[#263E1A]">ทางลัดเลือกสิทธิ์:</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditingTabs(ALL_TABS)}
                  className="px-2.5 py-1 bg-white border border-[#E6E2D6] rounded-lg font-medium hover:bg-[#EFECE2]"
                >
                  เลือกทุกเมนู
                </button>
                <button
                  type="button"
                  onClick={() => setEditingTabs(DEFAULT_MEMBER_TABS)}
                  className="px-2.5 py-1 bg-white border border-[#E6E2D6] rounded-lg font-medium hover:bg-[#EFECE2]"
                >
                  สิทธิ์พนักงานทั่วไป
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-72 overflow-y-auto pr-1">
              {TAB_LABELS.map(tab => {
                const checked = editingTabs.includes(tab.id);
                return (
                  <label
                    key={tab.id}
                    className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-colors ${
                      checked
                        ? 'bg-[#FAF8F3] border-[#5A8F3E] text-[#263E1A]'
                        : 'bg-white border-[#E6E2D6] text-[#6B665B]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleTabPermission(tab.id)}
                      className="mt-0.5 rounded accent-[#5A8F3E]"
                    />
                    <div>
                      <p className="font-semibold">{tab.label}</p>
                      <p className="text-[10px] text-[#8B5E34]">{tab.group}</p>
                    </div>
                  </label>
                );
              })}
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[#E6E2D6]">
              <button
                type="button"
                onClick={() => setPermissionUser(null)}
                className="px-4 py-2 bg-[#F7F5EF] text-[#23311D] rounded-xl font-medium"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={() => {
                  if (onUpdateUserPermissions) {
                    onUpdateUserPermissions(permissionUser.id, editingTabs);
                  }
                  setPermissionUser(null);
                }}
                className="px-5 py-2 bg-[#5A8F3E] hover:bg-[#436E2C] text-white rounded-xl font-semibold"
              >
                บันทึกสิทธิ์เมนู ({editingTabs.length} เมนู)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add User Modal */}
      {showAddUserModal && (
        <div className="fixed inset-0 z-50 bg-[#23311D]/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-[#E6E2D6] space-y-4">
            <div className="flex justify-between items-center border-b border-[#E6E2D6] pb-3">
              <h3 className="font-bold text-[#263E1A] text-base">เพิ่มบัญชี Gmail ผู้ใช้งานใหม่</h3>
              <button onClick={() => setShowAddUserModal(false)} className="text-[#8B5E34]">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={e => {
                e.preventDefault();
                if (!newUserForm.name || !newUserForm.email) return;
                if (onAddUser) {
                  onAddUser({
                    ...newUserForm,
                    email: newUserForm.email.trim().toLowerCase(),
                    allowedTabs: newUserForm.role === 'admin' ? ALL_TABS : newUserForm.allowedTabs,
                    loginMethod: 'google',
                    avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80'
                  });
                }
                setShowAddUserModal(false);
                setNewUserForm({
                  name: '',
                  email: '',
                  role: 'member',
                  phone: '',
                  department: 'แผนกคลังสินค้าและเอกสารการค้า',
                  approved: true,
                  allowedTabs: DEFAULT_MEMBER_TABS
                });
              }}
              className="space-y-3.5 text-xs"
            >
              <div>
                <label className="block font-semibold text-[#23311D] mb-1">ชื่อ-นามสกุล *</label>
                <input
                  type="text"
                  required
                  placeholder="เช่น สมชาย ใจดี"
                  value={newUserForm.name}
                  onChange={e => setNewUserForm({ ...newUserForm, name: e.target.value })}
                  className="w-full p-2.5 bg-[#F7F5EF] border border-[#E6E2D6] rounded-xl focus:outline-none focus:border-[#5A8F3E]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#23311D] mb-1">อีเมล Gmail (Email Address) *</label>
                <input
                  type="email"
                  required
                  placeholder="เช่น somchai.kaengreen@gmail.com"
                  value={newUserForm.email}
                  onChange={e => setNewUserForm({ ...newUserForm, email: e.target.value })}
                  className="w-full p-2.5 bg-[#F7F5EF] border border-[#E6E2D6] rounded-xl font-mono focus:outline-none focus:border-[#5A8F3E]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#23311D] mb-1">บทบาทสิทธิ์</label>
                  <select
                    value={newUserForm.role}
                    onChange={e => setNewUserForm({ ...newUserForm, role: e.target.value as 'admin' | 'member' })}
                    className="w-full p-2.5 bg-[#F7F5EF] border border-[#E6E2D6] rounded-xl font-medium"
                  >
                    <option value="member">Member (พนักงาน)</option>
                    <option value="admin">Admin (ผู้ดูแลระบบ)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#23311D] mb-1">เบอร์โทรศัพท์</label>
                  <input
                    type="text"
                    placeholder="081-xxx-xxxx"
                    value={newUserForm.phone}
                    onChange={e => setNewUserForm({ ...newUserForm, phone: e.target.value })}
                    className="w-full p-2.5 bg-[#F7F5EF] border border-[#E6E2D6] rounded-xl font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#23311D] mb-1">แผนก / ตำแหน่ง</label>
                <input
                  type="text"
                  value={newUserForm.department}
                  onChange={e => setNewUserForm({ ...newUserForm, department: e.target.value })}
                  className="w-full p-2.5 bg-[#F7F5EF] border border-[#E6E2D6] rounded-xl"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#E6E2D6]">
                <button
                  type="button"
                  onClick={() => setShowAddUserModal(false)}
                  className="px-4 py-2 bg-[#F7F5EF] text-[#23311D] rounded-xl font-medium"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#5A8F3E] hover:bg-[#436E2C] text-white rounded-xl font-semibold"
                >
                  บันทึกเพิ่มสมาชิก Gmail
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Subtab 2: Cloud Backup */}
      {activeSubTab === 'backup' && (
        <div className="bg-white rounded-2xl border border-[#E6E2D6] p-6 space-y-4 text-xs">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-4 border-b border-[#E6E2D6]">
            <div>
              <h3 className="font-bold text-[#263E1A] text-sm">ระบบสำรองข้อมูลคลังสินค้า (Cloud Snapshot)</h3>
              <p className="text-[#6B665B] mt-0.5">บันทึกข้อมูลสินค้า เอกสาร และประวัติทั้งหมดเก็บไว้เป็นไฟล์ JSON</p>
            </div>

            <div className="flex items-center gap-2">
              <label className="px-3.5 py-2 border border-[#E6E2D6] hover:bg-[#F7F5EF] text-[#23311D] font-medium rounded-xl cursor-pointer transition-colors flex items-center gap-1.5">
                <Upload className="w-3.5 h-3.5 text-[#5A8F3E]" />
                <span>คืนค่าจากไฟล์ JSON</span>
                <input
                  type="file"
                  accept=".json"
                  onChange={handleFileUploadRestore}
                  className="hidden"
                />
              </label>

              <button
                onClick={async () => {
                  await onTriggerBackup();
                  fetchBackups();
                }}
                className="px-4 py-2 bg-[#5A8F3E] hover:bg-[#436E2C] text-white font-medium rounded-xl transition-colors flex items-center gap-1.5"
              >
                <HardDrive className="w-3.5 h-3.5" />
                <span>สร้าง Snapshot ทันที</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-[#FAF8F3] border-b border-[#E6E2D6]">
                <tr className="text-[#8B5E34] font-semibold">
                  <th className="px-5 py-3.5">ชื่อไฟล์สำรอง</th>
                  <th className="px-5 py-3.5">ประเภท</th>
                  <th className="px-5 py-3.5">ขนาด</th>
                  <th className="px-5 py-3.5">วัน-เวลา</th>
                  <th className="px-5 py-3.5 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E2D6]">
                {backupsList.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="text-center py-8 text-[#6B665B]">
                      ยังไม่มีประวัติไฟล์สำรอง
                    </td>
                  </tr>
                ) : (
                  backupsList.map(b => (
                    <tr key={b.id} className="hover:bg-[#FAF8F3]">
                      <td className="px-5 py-3.5 font-mono font-semibold text-[#263E1A]">{b.filename}</td>
                      <td className="px-5 py-3.5 text-[#6B665B]">
                        {b.auto ? 'สำรองอัตโนมัติ' : 'สร้างด้วยตนเอง'}
                      </td>
                      <td className="px-5 py-3.5 font-mono text-[#6B665B] tabular-nums">{b.size}</td>
                      <td className="px-5 py-3.5 font-mono text-[#6B665B] tabular-nums">
                        {new Date(b.createdAt).toLocaleString('th-TH')}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          onClick={() => onRestoreBackup(b.filename)}
                          className="px-3 py-1.5 bg-[#5A8F3E] hover:bg-[#436E2C] text-white rounded-lg font-medium text-xs"
                        >
                          คืนค่าข้อมูล
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Subtab 3: System Audit Logs */}
      {activeSubTab === 'logs' && (
        <div className="bg-white rounded-2xl border border-[#E6E2D6] overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead className="bg-[#FAF8F3] border-b border-[#E6E2D6]">
              <tr className="text-[#8B5E34] font-semibold">
                <th className="px-5 py-3.5">วันและเวลา</th>
                <th className="px-5 py-3.5">กิจกรรม</th>
                <th className="px-5 py-3.5">ผู้ทำรายการ</th>
                <th className="px-5 py-3.5">รายละเอียด</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E2D6]">
              {safeLogs.map(log => (
                <tr key={log.id} className="hover:bg-[#FAF8F3]">
                  <td className="px-5 py-3.5 font-mono text-[#6B665B] tabular-nums whitespace-nowrap">
                    {new Date(log.timestamp).toLocaleString('th-TH')}
                  </td>
                  <td className="px-5 py-3.5 font-mono font-semibold text-[#263E1A]">{log.action}</td>
                  <td className="px-5 py-3.5 text-[#23311D] font-medium">{log.user}</td>
                  <td className="px-5 py-3.5 text-[#6B665B]">{log.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
