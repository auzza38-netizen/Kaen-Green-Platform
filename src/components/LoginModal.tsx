import React, { useState } from 'react';
import { User, MASTER_ADMIN_EMAIL } from '../types';
import { KaenGreenLogo } from './KaenGreenLogo';
import { googleSignIn } from '../firebaseAuth';
import { upsertSignedInUserToFirestore } from '../firestoreSync';
import { Mail, LogIn, CheckCircle2, User as UserIcon, AlertCircle, X, ShieldCheck } from 'lucide-react';

interface LoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  users: User[];
  currentUser: User;
  onLogin: (user: User, accessToken?: string | null) => void;
  onRegisterNewMember?: (
    email: string,
    name: string,
    avatarUrl?: string,
    overrideUser?: User
  ) => Promise<{ user: User; syncedToServer: boolean }> | { user: User; syncedToServer: boolean } | void;
}

export const LoginModal: React.FC<LoginModalProps> = ({
  isOpen,
  onClose,
  users = [],
  currentUser,
  onLogin,
  onRegisterNewMember
}) => {
  const [activeTab, setActiveTab] = useState<'gmail' | 'email' | 'members'>('gmail');
  const [emailInput, setEmailInput] = useState('');
  const [registerMode, setRegisterMode] = useState(false);
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);

  if (!isOpen) return null;

  const adminUser =
    users.find(u => u.email.toLowerCase() === MASTER_ADMIN_EMAIL || u.isMasterAdmin) || {
      id: 'usr-admin-1',
      name: 'ปณิธาน ศรีบุญเรือง',
      email: MASTER_ADMIN_EMAIL,
      role: 'admin' as const,
      isMasterAdmin: true,
      phone: '082-369-2868',
      department: 'Master Admin (ผู้จัดการสิทธิ์ระบบ) KAEN GREEN',
      avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
      approved: true,
      createdAt: new Date().toISOString(),
      loginMethod: 'google' as const
    };

  const handleRealGoogleSwitch = async () => {
    setErrorMsg('');
    setSuccessMsg('');
    setIsGoogleLoading(true);
    try {
      const { user: fbUser, accessToken } = await googleSignIn();
      const email = (fbUser.email || '').toLowerCase();
      if (!email) {
        setErrorMsg('ไม่พบอีเมลจากบัญชี Google ที่เลือก');
        return;
      }

      const firestoreUser = await upsertSignedInUserToFirestore(fbUser);
      if (firestoreUser) {
        if (onRegisterNewMember) {
          await onRegisterNewMember(
            firestoreUser.email,
            firestoreUser.name,
            firestoreUser.avatarUrl,
            firestoreUser
          );
        }
        if (firestoreUser.suspended) {
          setErrorMsg(`บัญชี ${email} ถูกระงับการใช้งานชั่วคราว`);
          return;
        }
        if (!firestoreUser.approved && email !== MASTER_ADMIN_EMAIL.toLowerCase()) {
          setSuccessMsg(`ลงทะเบียนบัญชี ${email} บนฐานข้อมูลกลาง Firestore สำเร็จ กรุณารอ Master Admin (${MASTER_ADMIN_EMAIL}) อนุมัติสิทธิ์`);
          return;
        }
        setSuccessMsg(`สลับบัญชีเป็น ${firestoreUser.name} (${email}) สำเร็จ`);
        setTimeout(() => {
          onLogin(firestoreUser, accessToken);
          onClose();
        }, 350);
        return;
      }

      const matched = users.find(u => u.email.toLowerCase() === email);
      if (email === MASTER_ADMIN_EMAIL) {
        const master = matched ? { ...matched, role: 'admin' as const, isMasterAdmin: true, approved: true } : adminUser;
        setSuccessMsg(`สลับบัญชีเป็น Master Admin (${email}) สำเร็จ`);
        setTimeout(() => {
          onLogin(master, accessToken);
          onClose();
        }, 350);
        return;
      }

      if (matched) {
        if (matched.suspended) {
          setErrorMsg(`บัญชี ${email} ถูกระงับการใช้งานชั่วคราว`);
          return;
        }
        if (!matched.approved) {
          setErrorMsg(`บัญชี ${email} รอการอนุมัติจาก Master Admin (${MASTER_ADMIN_EMAIL})`);
          return;
        }
        setSuccessMsg(`สลับบัญชีเป็น ${matched.name} (${email}) สำเร็จ`);
        setTimeout(() => {
          onLogin({ ...matched, avatarUrl: fbUser.photoURL || matched.avatarUrl }, accessToken);
          onClose();
        }, 350);
      } else if (onRegisterNewMember) {
        const regResult = await onRegisterNewMember(
          email,
          fbUser.displayName || email.split('@')[0],
          fbUser.photoURL || undefined
        );
        if (regResult && !regResult.syncedToServer) {
          setErrorMsg(`ไม่สามารถบันทึกคำขอของ ${email} ลงเซิร์ฟเวอร์กลางได้ กรุณาให้ Master Admin เพิ่มบัญชีโดยตรง`);
        } else {
          setSuccessMsg(`ลงทะเบียนบัญชี ${email} สำเร็จ กรุณารอ Master Admin (${MASTER_ADMIN_EMAIL}) อนุมัติสิทธิ์`);
        }
      } else {
        setErrorMsg(`ไม่พบบัญชี ${email} ในระบบ`);
      }
    } catch (err: any) {
      const code = err?.code || '';
      const host = typeof window !== 'undefined' ? window.location.hostname : '';
      if (code === 'auth/unauthorized-domain') {
        setErrorMsg(
          `โดเมน "${host}" ยังไม่ได้รับอนุญาตใน Firebase Authentication — กรุณาเพิ่ม "${host}" ใน Firebase Console > Authentication > Settings > Authorized domains`
        );
      } else if (code === 'auth/invalid-api-key-format') {
        setErrorMsg(
          'ค่า VITE_FIREBASE_WEB_API_KEY ไม่ถูกต้อง (Firebase Web API Key ต้องขึ้นต้นด้วย "AIza..." จาก Firebase Console ไม่ใช่คีย์ AQ.) กรุณาเปลี่ยนค่าแล้วลองใหม่'
        );
      } else if (code === 'auth/configuration-missing') {
        setErrorMsg(
          'ยังไม่ได้ตั้งค่า Firebase API Key ใน Build นี้ — กรุณากำหนด VITE_FIREBASE_WEB_API_KEY ใน Netlify แล้ว Deploy ใหม่'
        );
      } else if (code === 'auth/popup-blocked') {
        setErrorMsg('เบราว์เซอร์บล็อกป๊อปอัป Google Sign-In กรุณาอนุญาต Pop-ups แล้วลองใหม่อีกครั้ง');
      } else {
        setErrorMsg('ไม่สามารถเปิดป๊อปอัป Google Sign-In ได้ กรุณาเลือกบัญชีจากแท็บ "อีเมล Gmail" หรือ "รายชื่อผู้ใช้"');
      }
    } finally {
      setIsGoogleLoading(false);
    }
  };

  const handleEmailLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!emailInput.trim()) return;

    const email = emailInput.trim().toLowerCase();
    const matchedUser = users.find(u => u.email.toLowerCase() === email);

    if (matchedUser) {
      if (matchedUser.suspended) {
        setErrorMsg(`บัญชีนี้ถูกระงับการใช้งานชั่วคราว โปรดติดต่อ Master Admin (${MASTER_ADMIN_EMAIL})`);
        return;
      }
      if (!matchedUser.approved) {
        setErrorMsg(`บัญชีนี้ยังรอการอนุมัติจาก Master Admin (${MASTER_ADMIN_EMAIL})`);
        return;
      }
      setSuccessMsg(`ยินดีต้อนรับคุณ ${matchedUser.name}`);
      setTimeout(() => {
        onLogin(matchedUser, null);
        setSuccessMsg('');
        onClose();
      }, 350);
    } else {
      setErrorMsg('ไม่พบบัญชีอีเมลนี้ในระบบ');
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regEmail || !regName) return;

    if (onRegisterNewMember) {
      const regResult = await onRegisterNewMember(regEmail.trim().toLowerCase(), regName.trim());
      if (regResult && !regResult.syncedToServer) {
        setErrorMsg('ไม่สามารถส่งคำขอลงทะเบียนไปยังเซิร์ฟเวอร์กลางได้ กรุณาให้ Master Admin เพิ่มบัญชีโดยตรง');
      } else {
        setSuccessMsg(`ส่งคำขอบัญชี Gmail ให้ Master Admin (${MASTER_ADMIN_EMAIL}) อนุมัติเรียบร้อยแล้ว`);
      }
      setRegisterMode(false);
      setRegEmail('');
      setRegName('');
    }
  };

  const isCurrentMaster =
    currentUser.isMasterAdmin || currentUser.email.toLowerCase() === MASTER_ADMIN_EMAIL;

  return (
    <div className="fixed inset-0 z-50 bg-[#23311D]/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-[#E6E2D6] space-y-4 relative">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-[#8B5E34] hover:text-[#23311D] p-1.5 rounded-lg hover:bg-[#F7F5EF] transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="text-center space-y-1">
          <div className="flex justify-center">
            <KaenGreenLogo size="md" />
          </div>
          <p className="text-xs text-[#6B665B]">
            สลับบัญชีผู้ใช้งาน Gmail · Master Admin: <span className="font-mono">{MASTER_ADMIN_EMAIL}</span>
          </p>
        </div>

        {/* Segmented Tab Bar */}
        <div className="flex bg-[#F7F5EF] p-1 rounded-xl border border-[#E6E2D6] text-xs font-medium">
          <button
            onClick={() => {
              setActiveTab('gmail');
              setRegisterMode(false);
              setErrorMsg('');
            }}
            className={`flex-1 py-2 rounded-lg transition-colors flex items-center justify-center gap-1.5 ${
              activeTab === 'gmail' ? 'bg-[#5A8F3E] text-white' : 'text-[#6B665B] hover:text-[#23311D]'
            }`}
          >
            <span>Google Sign-In</span>
          </button>

          <button
            onClick={() => {
              setActiveTab('email');
              setRegisterMode(false);
              setErrorMsg('');
            }}
            className={`flex-1 py-2 rounded-lg transition-colors flex items-center justify-center gap-1.5 ${
              activeTab === 'email' ? 'bg-[#5A8F3E] text-white' : 'text-[#6B665B] hover:text-[#23311D]'
            }`}
          >
            <Mail className="w-3.5 h-3.5" />
            <span>อีเมล Gmail</span>
          </button>

          <button
            onClick={() => {
              setActiveTab('members');
              setRegisterMode(false);
              setErrorMsg('');
            }}
            className={`flex-1 py-2 rounded-lg transition-colors flex items-center justify-center gap-1.5 ${
              activeTab === 'members' ? 'bg-[#5A8F3E] text-white' : 'text-[#6B665B] hover:text-[#23311D]'
            }`}
          >
            <UserIcon className="w-3.5 h-3.5" />
            <span>รายชื่อผู้ใช้</span>
          </button>
        </div>

        {errorMsg && (
          <div className="p-3 bg-[#F7F5EF] border border-[#DC2626] rounded-xl text-xs text-[#DC2626] flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
        {successMsg && (
          <div className="p-3 bg-[#F7F5EF] border border-[#5A8F3E] rounded-xl text-xs text-[#263E1A] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-[#5A8F3E]" />
            <span>{successMsg}</span>
          </div>
        )}

        {activeTab === 'gmail' && (
          <div className="space-y-3">
            <div className="bg-[#F7F5EF] p-4 rounded-xl border border-[#E6E2D6] space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold text-[#8B5E34] flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#5A8F3E]" />
                  <span>Master Admin (ผู้จัดการสิทธิ์ระบบ)</span>
                </p>
              </div>
              <div className="flex items-center gap-3 pt-1">
                <img
                  src={adminUser.avatarUrl}
                  alt={adminUser.name}
                  referrerPolicy="no-referrer"
                  className="w-10 h-10 rounded-xl object-cover border border-[#5A8F3E]"
                />
                <div className="text-left">
                  <h4 className="font-bold text-[#263E1A] text-sm">{adminUser.name}</h4>
                  <p className="text-xs text-[#5A8F3E] font-mono">{adminUser.email}</p>
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={isGoogleLoading}
              onClick={handleRealGoogleSwitch}
              className="w-full py-2.5 bg-white hover:bg-[#FAF8F3] text-[#23311D] border-2 border-[#5A8F3E] rounded-xl font-semibold text-xs transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <span>{isGoogleLoading ? 'กำลังเชื่อมต่อ Google...' : 'Sign in with Google (เลือกบัญชี Gmail)'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onLogin(adminUser, null);
                onClose();
              }}
              className="w-full py-2.5 bg-[#5A8F3E] hover:bg-[#436E2C] text-white rounded-xl font-semibold text-xs transition-colors"
            >
              สลับเป็น Master Admin ({MASTER_ADMIN_EMAIL})
            </button>
          </div>
        )}

        {activeTab === 'email' && (
          <div>
            {!registerMode ? (
              <form onSubmit={handleEmailLoginSubmit} className="space-y-3 text-xs">
                <div>
                  <label className="block font-semibold text-[#23311D] mb-1">อีเมล Gmail ผู้ใช้งาน</label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#8B5E34] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      placeholder="เช่น suda.kaengreen@gmail.com"
                      value={emailInput}
                      onChange={e => setEmailInput(e.target.value)}
                      className="w-full pl-9 pr-3 py-2.5 bg-[#F7F5EF] border border-[#E6E2D6] rounded-xl text-xs font-mono focus:outline-none focus:border-[#5A8F3E]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 bg-[#5A8F3E] hover:bg-[#436E2C] text-white rounded-xl font-semibold text-xs transition-colors flex items-center justify-center gap-1.5"
                >
                  <LogIn className="w-4 h-4" />
                  <span>เข้าสู่ระบบ</span>
                </button>

                <button
                  type="button"
                  onClick={() => setRegisterMode(true)}
                  className="w-full py-1.5 text-[#5A8F3E] hover:underline font-medium text-xs"
                >
                  + ลงทะเบียนบัญชี Gmail ใหม่ (รออนุมัติจาก Master Admin)
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegisterSubmit} className="space-y-3 text-xs">
                <div>
                  <label className="block font-semibold text-[#23311D] mb-1">ชื่อ-นามสกุล</label>
                  <input
                    type="text"
                    required
                    value={regName}
                    onChange={e => setRegName(e.target.value)}
                    className="w-full p-2.5 bg-[#F7F5EF] border border-[#E6E2D6] rounded-xl text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#23311D] mb-1">อีเมล Gmail</label>
                  <input
                    type="email"
                    required
                    placeholder="example@gmail.com"
                    value={regEmail}
                    onChange={e => setRegEmail(e.target.value)}
                    className="w-full p-2.5 bg-[#F7F5EF] border border-[#E6E2D6] rounded-xl text-xs font-mono"
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setRegisterMode(false)}
                    className="flex-1 py-2.5 bg-[#F7F5EF] text-[#23311D] rounded-xl font-medium text-xs"
                  >
                    ย้อนกลับ
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-2.5 bg-[#5A8F3E] text-white rounded-xl font-semibold text-xs"
                  >
                    ส่งคำขอลงทะเบียน
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {activeTab === 'members' && (
          <div className="space-y-2 max-h-60 overflow-y-auto pr-1 text-xs">
            {users.map(u => {
              const isMaster = u.isMasterAdmin || u.email.toLowerCase() === MASTER_ADMIN_EMAIL;
              const disabled = !isCurrentMaster && u.id !== currentUser.id && !u.approved;
              return (
                <button
                  key={u.id}
                  disabled={disabled || Boolean(u.suspended) || !u.approved}
                  onClick={() => {
                    if (u.suspended || !u.approved) return;
                    onLogin(u, null);
                    onClose();
                  }}
                  className={`w-full p-2.5 rounded-xl border text-left flex items-center justify-between transition-colors disabled:opacity-50 ${
                    currentUser.id === u.id
                      ? 'border-[#5A8F3E] bg-[#F7F5EF] text-[#263E1A] font-semibold'
                      : 'border-[#E6E2D6] hover:bg-[#FAF8F3] text-[#23311D]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src={u.avatarUrl || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150'}
                      alt={u.name}
                      referrerPolicy="no-referrer"
                      className="w-8 h-8 rounded-lg object-cover border border-[#E6E2D6] shrink-0"
                    />
                    <div className="truncate">
                      <p className="font-semibold text-xs truncate">{u.name}</p>
                      <p className="text-[10px] text-[#8B5E34] font-mono truncate">{u.email}</p>
                    </div>
                  </div>
                  <span className="text-[10px] text-[#5A8F3E] font-semibold shrink-0">
                    {isMaster ? 'Master Admin' : u.role === 'admin' ? 'Admin' : 'Member'}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
