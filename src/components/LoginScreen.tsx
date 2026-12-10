import React, { useState } from 'react';
import { User, MASTER_ADMIN_EMAIL } from '../types';
import { KaenGreenLogo } from './KaenGreenLogo';
import { googleSignIn } from '../firebaseAuth';
import { upsertSignedInUserToFirestore } from '../firestoreSync';
import {
  ShieldCheck,
  Mail,
  AlertCircle,
  CheckCircle2,
  Clock,
  Phone,
  MapPin,
  LogIn,
  ArrowRight,
  Leaf
} from 'lucide-react';

interface LoginScreenProps {
  users: User[];
  onAuthenticated: (user: User, accessToken: string | null) => void;
  onRegisterGmailUser: (
    email: string,
    name: string,
    avatarUrl?: string,
    overrideUser?: User
  ) => Promise<{ user: User; syncedToServer: boolean }> | { user: User; syncedToServer: boolean };
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  users = [],
  onAuthenticated,
  onRegisterGmailUser
}) => {
  const [gmailInput, setGmailInput] = useState('');
  const [displayNameInput, setDisplayNameInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [statusType, setStatusType] = useState<'error' | 'pending' | 'success' | null>(null);
  const [statusMessage, setStatusMessage] = useState('');

  const processGmailLogin = async (rawEmail: string, name?: string, avatarUrl?: string, token: string | null = null) => {
    const email = rawEmail.trim().toLowerCase();
    if (!email || !email.includes('@')) {
      setStatusType('error');
      setStatusMessage('กรุณากรอกอีเมล Gmail ให้ถูกต้อง');
      return;
    }

    const existing = users.find(u => u.email.toLowerCase() === email);

    if (email === MASTER_ADMIN_EMAIL.toLowerCase()) {
      const masterUser: User = existing
        ? {
            ...existing,
            role: 'admin',
            isMasterAdmin: true,
            approved: true,
            suspended: false,
            lastLoginAt: new Date().toISOString()
          }
        : (
            await onRegisterGmailUser(
              email,
              name || 'ปณิธาน ศรีบุญเรือง (Master Admin)',
              avatarUrl
            )
          ).user;
      setStatusType('success');
      setStatusMessage(`ยืนยันตัวตน Master Admin (${MASTER_ADMIN_EMAIL}) สำเร็จ กำลังเข้าสู่ระบบ...`);
      setTimeout(() => onAuthenticated(masterUser, token), 350);
      return;
    }

    if (existing) {
      if (existing.suspended) {
        setStatusType('error');
        setStatusMessage(`บัญชี ${email} ถูกระงับการใช้งานชั่วคราว กรุณาติดต่อ Master Admin (${MASTER_ADMIN_EMAIL})`);
        return;
      }
      if (!existing.approved) {
        setStatusType('pending');
        setStatusMessage(`บัญชี ${email} อยู่ในสถานะรออนุมัติสิทธิ์จาก Master Admin (${MASTER_ADMIN_EMAIL})`);
        return;
      }

      const loggedUser: User = {
        ...existing,
        avatarUrl: avatarUrl || existing.avatarUrl,
        lastLoginAt: new Date().toISOString(),
        loginMethod: 'google'
      };
      setStatusType('success');
      setStatusMessage(`ยินดีต้อนรับคุณ ${loggedUser.name}`);
      setTimeout(() => onAuthenticated(loggedUser, token), 350);
      return;
    }

    // New Gmail user -> register as pending approval for Master Admin
    setIsLoading(true);
    try {
      const result = await onRegisterGmailUser(
        email,
        name?.trim() || email.split('@')[0],
        avatarUrl
      );
      if (result.syncedToServer) {
        setStatusType('pending');
        setStatusMessage(
          `ลงทะเบียนบัญชี ${result.user.email} และส่งข้อมูลถึง Master Admin (${MASTER_ADMIN_EMAIL}) เรียบร้อยแล้ว — กรุณารอการอนุมัติสิทธิ์`
        );
      } else {
        setStatusType('error');
        setStatusMessage(
          `กรุณากดปุ่ม "Sign in with Google" ด้านบนเพื่อยืนยันตัวตนและส่งคำขอลงทะเบียนไปยังฐานข้อมูลกลาง Firestore (หรือแจ้ง Master Admin เพิ่มบัญชี ${result.user.email} โดยตรง)`
        );
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleOAuthSignIn = async () => {
    setIsLoading(true);
    setStatusType(null);
    setStatusMessage('');
    try {
      const { user: fbUser, accessToken } = await googleSignIn();
      if (!fbUser.email) {
        setStatusType('error');
        setStatusMessage('ไม่พบอีเมลจากบัญชี Google ที่เลือก');
        return;
      }

      // Persist & fetch canonical profile directly from central Firestore
      const firestoreUser = await upsertSignedInUserToFirestore(fbUser);
      if (firestoreUser) {
        await onRegisterGmailUser(
          firestoreUser.email,
          firestoreUser.name,
          firestoreUser.avatarUrl,
          firestoreUser
        );

        if (firestoreUser.suspended) {
          setStatusType('error');
          setStatusMessage(`บัญชี ${firestoreUser.email} ถูกระงับการใช้งานชั่วคราว กรุณาติดต่อ Master Admin (${MASTER_ADMIN_EMAIL})`);
          return;
        }

        if (!firestoreUser.approved && firestoreUser.email.toLowerCase() !== MASTER_ADMIN_EMAIL.toLowerCase()) {
          setStatusType('pending');
          setStatusMessage(
            `ลงทะเบียนบัญชี ${firestoreUser.email} เข้าระบบฐานข้อมูลกลาง Firestore เรียบร้อยแล้ว — กรุณารอ Master Admin (${MASTER_ADMIN_EMAIL}) อนุมัติสิทธิ์`
          );
          return;
        }

        setStatusType('success');
        setStatusMessage(`ยืนยันตัวตน ${firestoreUser.name} (${firestoreUser.email}) สำเร็จ กำลังเข้าสู่ระบบ...`);
        setTimeout(() => onAuthenticated(firestoreUser, accessToken), 350);
        return;
      }

      await processGmailLogin(
        fbUser.email,
        fbUser.displayName || undefined,
        fbUser.photoURL || undefined,
        accessToken
      );
    } catch (err: any) {
      const code = err?.code || '';
      const host = typeof window !== 'undefined' ? window.location.hostname : '';
      if (code === 'auth/invalid-api-key-format') {
        setStatusType('error');
        setStatusMessage(
          'ค่า VITE_FIREBASE_WEB_API_KEY ไม่ใช่ Firebase Web API Key (ต้องขึ้นต้นด้วย "AIza..." จาก Firebase Console > Project Settings > General > Web API Key ไม่ใช่คีย์ AQ.) กรุณาแก้ไขค่าใน Secrets / Netlify Environment Variables'
        );
      } else if (code === 'auth/configuration-missing') {
        setStatusType('error');
        setStatusMessage(
          'ยังไม่ได้ตั้งค่า Firebase API Key ในหน้านี้ — กรุณาเพิ่มตัวแปร VITE_FIREBASE_WEB_API_KEY ใน Environment Variables บน Netlify แล้วสั่ง Deploy ใหม่'
        );
      } else if (code === 'auth/unauthorized-domain') {
        setStatusType('error');
        setStatusMessage(
          `โดเมน "${host}" ยังไม่ได้รับอนุญาตให้ใช้ Google Sign-In — กรุณาเพิ่ม "${host}" ใน Firebase Console > Authentication > Settings > Authorized domains`
        );
      } else if (code === 'auth/operation-not-allowed') {
        setStatusType('error');
        setStatusMessage(
          'ยังไม่ได้เปิดใช้งาน Google Provider ใน Firebase Authentication — กรุณาเปิดที่ Firebase Console > Authentication > Sign-in method > Google'
        );
      } else if (code === 'auth/popup-blocked') {
        setStatusType('error');
        setStatusMessage('เบราว์เซอร์บล็อกหน้าต่างป๊อปอัป Google Sign-In กรุณาอนุญาต Pop-ups สำหรับเว็บไซต์นี้แล้วลองใหม่อีกครั้ง');
      } else if (code === 'auth/popup-closed-by-user') {
        setStatusType('error');
        setStatusMessage('หน้าต่างเข้าสู่ระบบ Google ถูกปิดก่อนเสร็จสิ้น กรุณากดปุ่มเข้าสู่ระบบใหม่อีกครั้ง');
      } else {
        setStatusType('error');
        setStatusMessage(err?.message || 'ไม่สามารถเชื่อมต่อ Google Sign-In / Firestore ได้ กรุณาลองใหม่อีกครั้ง');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleDirectGmailSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    processGmailLogin(gmailInput, displayNameInput || undefined, undefined, null);
  };

  return (
    <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 h-full overflow-y-auto bg-[#F7F5EF]">
      {/* Left Brand Showcase Column */}
      <div className="lg:col-span-6 bg-[#263E1A] text-white p-6 lg:p-8 flex flex-col justify-between gap-4">
        <div className="flex items-center justify-between">
          <div className="bg-white/95 px-3.5 py-2 rounded-xl inline-flex items-center">
            <KaenGreenLogo size="sm" showSubtitle={false} />
          </div>
          <span className="text-[11px] font-medium text-[#77BF6E] flex items-center gap-1.5">
            <Leaf className="w-3.5 h-3.5" />
            <span>GAP · Q · Organic Thailand</span>
          </span>
        </div>

        <div className="space-y-3 my-auto">
          <div className="rounded-xl overflow-hidden border border-white/15 bg-white aspect-video max-h-[240px] w-full">
            <img
              src="/assets/aistudio/ChatGPT_Image_25__._._2569_17_08_27_d8eb9991.png"
              alt="KAEN GREEN Packaging & Fresh Vegetables"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>

          <div className="space-y-1">
            <h1 className="text-xl lg:text-2xl font-bold tracking-tight text-white">
              ระบบบริหารคลังสินค้า เอกสารการค้า และรายงานยอดขาย KAEN GREEN
            </h1>
            <p className="text-xs text-white/80 leading-relaxed">
              จัดการสต็อคผักปลอดภัย เชื่อมโยงลูกค้า ผู้จัดส่งสินค้า (Supplier)
              ออกใบส่งของ ใบแจ้งหนี้ ใบเสร็จรับเงิน และสรุปรายงานการขายสินค้า
            </p>
          </div>
        </div>

        <div className="pt-3 border-t border-white/15 flex flex-wrap items-center justify-between gap-2 text-[11px] text-white/85">
          <span className="flex items-center gap-1.5 font-mono tabular-nums">
            <Phone className="w-3.5 h-3.5 text-[#F2C94C]" />
            <span>082-369-2868</span>
          </span>
          <span className="flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-[#F2C94C]" />
            <span>ขอนแก่น · ส่งได้ทุกวัน 07:00 - 18:00 น.</span>
          </span>
        </div>
      </div>

      {/* Right Gmail Login Column */}
      <div className="lg:col-span-6 p-6 lg:p-8 flex flex-col justify-center overflow-y-auto">
        <div className="max-w-md w-full mx-auto bg-white rounded-2xl border border-[#E6E2D6] p-6 shadow-sm space-y-5">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#5A8F3E] bg-[#F7F5EF] px-2.5 py-1 rounded-lg border border-[#E6E2D6]">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>เข้าสู่ระบบด้วยบัญชี Gmail</span>
            </div>
            <h2 className="text-xl font-bold text-[#263E1A] pt-1">
              ลงชื่อเข้าใช้งาน KAEN GREEN Workspace
            </h2>
            <p className="text-xs text-[#6B665B]">
              ควบคุมสิทธิ์การเข้าถึงเมนูและข้อมูลโดย Master Admin:{' '}
              <span className="font-mono font-semibold text-[#263E1A]">{MASTER_ADMIN_EMAIL}</span>
            </p>
          </div>

          {statusMessage && (
            <div
              className={`p-3 rounded-xl border text-xs flex items-start gap-2.5 ${
                statusType === 'error'
                  ? 'bg-[#FEF2F2] border-[#FECACA] text-[#DC2626]'
                  : statusType === 'pending'
                  ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
                  : 'bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]'
              }`}
            >
              {statusType === 'error' ? (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              ) : statusType === 'pending' ? (
                <Clock className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span className="leading-relaxed">{statusMessage}</span>
            </div>
          )}

          {/* Official Google OAuth Sign-In Button */}
          <button
            type="button"
            disabled={isLoading}
            onClick={handleGoogleOAuthSignIn}
            className="w-full py-3 px-4 bg-white hover:bg-[#FAF8F3] text-[#23311D] border-2 border-[#5A8F3E] rounded-xl font-semibold text-xs transition-colors flex items-center justify-center gap-3 shadow-xs disabled:opacity-60"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
              />
            </svg>
            <span>{isLoading ? 'กำลังเชื่อมต่อบัญชี Google...' : 'Sign in with Google (เข้าสู่ระบบด้วย Gmail)'}</span>
          </button>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-[#E6E2D6]" />
            <span className="shrink mx-3 text-[11px] text-[#8B5E34] font-medium">
              หรือระบุอีเมล Gmail ผู้ใช้งาน
            </span>
            <div className="flex-grow border-t border-[#E6E2D6]" />
          </div>

          <form onSubmit={handleDirectGmailSubmit} className="space-y-3 text-xs">
            <div>
              <label className="block font-semibold text-[#23311D] mb-1">
                อีเมล Gmail ของผู้เข้าใช้งาน *
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#8B5E34] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  placeholder="example@gmail.com หรือ auzza38@gmail.com"
                  value={gmailInput}
                  onChange={e => setGmailInput(e.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 bg-[#F7F5EF] border border-[#E6E2D6] rounded-xl font-mono text-xs focus:outline-none focus:border-[#5A8F3E]"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-[#23311D] mb-1">
                ชื่อผู้ใช้งาน (กรณีลงทะเบียนขอสิทธิ์ครั้งแรก)
              </label>
              <input
                type="text"
                placeholder="เช่น สมหญิง ฝ่ายจัดซื้อ (ถ้ามีบัญชีแล้วไม่ต้องกรอก)"
                value={displayNameInput}
                onChange={e => setDisplayNameInput(e.target.value)}
                className="w-full px-3 py-2 bg-[#F7F5EF] border border-[#E6E2D6] rounded-xl text-xs focus:outline-none focus:border-[#5A8F3E]"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 bg-[#5A8F3E] hover:bg-[#436E2C] text-white rounded-xl font-semibold text-xs transition-colors flex items-center justify-center gap-2"
            >
              <LogIn className="w-4 h-4" />
              <span>เข้าสู่ระบบด้วย Gmail</span>
            </button>
          </form>

          {/* Master Admin & Approved Member Quick Access Info */}
          <div className="pt-3 border-t border-[#E6E2D6] space-y-2 text-[11px]">
            <div className="flex items-center justify-between text-[#6B665B]">
              <span>บัญชีผู้จัดการสิทธิ์หลัก (Master Admin):</span>
              <button
                type="button"
                onClick={() => processGmailLogin(MASTER_ADMIN_EMAIL)}
                className="font-mono font-semibold text-[#5A8F3E] hover:underline flex items-center gap-1"
              >
                <span>{MASTER_ADMIN_EMAIL}</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
            <p className="text-[#8B5E34]">
              สมาชิกใหม่ที่เข้าสู่ระบบด้วย Gmail ครั้งแรกจะถูกส่งไปยังหน้าจัดการระบบของ Master Admin เพื่ออนุมัติและกำหนดสิทธิ์แต่ละเมนู
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
