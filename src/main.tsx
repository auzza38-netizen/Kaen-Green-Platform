import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { initializeFirebase, isFirebaseConfigured } from './firebaseAuth';
import './index.css';

void initializeFirebase().then(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <ErrorBoundary>
        {import.meta.env.PROD && !isFirebaseConfigured() ? (
          <main lang="th" className="grid min-h-screen place-items-center bg-[#F7F5EF] p-6">
            <section className="w-full max-w-md rounded-xl border border-[#E6E2D6] bg-white p-6 text-[#23311D]">
              <p className="text-xs font-semibold uppercase tracking-widest text-[#436E2C]">Kaen Green</p>
              <h1 className="mt-2 text-xl font-semibold">Google Sign-In ยังไม่พร้อมใช้งาน</h1>
              <p className="mt-2 text-sm">ระบบไม่สามารถเชื่อมต่อ Firebase ได้ในขณะนี้ กรุณาลองใหม่หรือติดต่อผู้ดูแลระบบ</p>
            </section>
          </main>
        ) : <App />}
      </ErrorBoundary>
    </StrictMode>
  );
});
