import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { getFirebaseConfigIssue, initializeFirebase, isFirebaseConfigured } from './firebaseAuth';
import './index.css';

void initializeFirebase();

const firebaseIssue = getFirebaseConfigIssue();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      {import.meta.env.PROD && !isFirebaseConfigured() ? (
        <main lang="th" className="grid min-h-screen place-items-center bg-[#F7F5EF] p-6">
          <section className="w-full max-w-md rounded-2xl border border-[#E6E2D6] bg-white p-6 text-[#23311D] shadow-sm space-y-3">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#436E2C]">Kaen Green</p>
            <h1 className="text-xl font-semibold">Google Sign-In ยังไม่พร้อมใช้งาน</h1>
            <p className="text-sm text-[#6B665B] leading-relaxed">
              {firebaseIssue === 'invalid-api-key'
                ? 'ค่า VITE_FIREBASE_WEB_API_KEY ที่ตั้งไว้ไม่ถูกต้อง (Firebase Web API Key ต้องขึ้นต้นด้วย "AIza..." จาก Firebase Console > Project Settings > General > Web API Key ของโปรเจกต์ voltaic-lattice-l6rpq ไม่ใช่คีย์ที่ขึ้นต้นด้วย AQ.) กรุณาแก้ไขแล้วสั่ง Deploy ใหม่'
                : 'ยังไม่พบค่า VITE_FIREBASE_WEB_API_KEY ใน Build ของหน้าเว็บ กรุณาตั้งค่า VITE_FIREBASE_WEB_API_KEY ใน Environment Variables ของ Netlify แล้วกด Trigger deploy (Clear cache and deploy site) ใหม่'}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 bg-[#5A8F3E] hover:bg-[#436E2C] text-white rounded-xl text-xs font-semibold transition-colors"
            >
              โหลดหน้าเว็บใหม่
            </button>
          </section>
        </main>
      ) : (
        <App />
      )}
    </ErrorBoundary>
  </StrictMode>
);
