import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { DocumentInfo } from '../types';

export interface ExportDocumentOptions {
  /** Optional callback to mount the document preview if not yet in DOM */
  ensureMounted?: () => void | Promise<void>;
}

const A4_WIDTH_MM = 210;
const A4_HEIGHT_MM = 297;

function buildSafeFilename(doc: DocumentInfo, ext: 'png' | 'pdf'): string {
  const safeDocNo = (doc.documentNo || doc.id || 'document')
    .trim()
    .replace(/[^\w\u0E00-\u0E7F-]+/g, '_');
  const safeParty = (doc.customerName || 'KAEN_GREEN')
    .trim()
    .replace(/[^\w\u0E00-\u0E7F-]+/g, '_')
    .slice(0, 48);
  return `${safeDocNo}-A4-${safeParty}.${ext}`;
}

async function waitForElement(elementId: string, timeoutMs = 2000): Promise<HTMLElement | null> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const el = document.getElementById(elementId);
    if (el) return el;
    await new Promise(resolve => setTimeout(resolve, 60));
  }
  return document.getElementById(elementId);
}

async function waitForImages(container: HTMLElement): Promise<void> {
  const images = Array.from(container.querySelectorAll('img'));
  await Promise.all(
    images.map(img => {
      if (img.complete && img.naturalWidth > 0) return Promise.resolve();
      return new Promise<void>(resolve => {
        const done = () => resolve();
        img.addEventListener('load', done, { once: true });
        img.addEventListener('error', done, { once: true });
        setTimeout(done, 1500);
      });
    })
  );
}

async function captureDocumentCanvas(
  doc: DocumentInfo,
  options?: ExportDocumentOptions
): Promise<HTMLCanvasElement | null> {
  const elementId = `document-print-area-${doc.id}`;
  let el = document.getElementById(elementId);

  if (!el && options?.ensureMounted) {
    await options.ensureMounted();
    el = await waitForElement(elementId, 2000);
  }

  if (!el) return null;

  // Ensure Thai web fonts & logo images are fully rendered before rasterization
  if (typeof document !== 'undefined' && 'fonts' in document && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Ignore font readiness errors
    }
  }
  await waitForImages(el);
  await new Promise(resolve => requestAnimationFrame(() => resolve(undefined)));

  const canvas = await html2canvas(el, {
    scale: 2,
    useCORS: true,
    backgroundColor: '#ffffff',
    scrollX: 0,
    scrollY: 0,
    windowWidth: Math.max(el.scrollWidth, 900),
    windowHeight: el.scrollHeight,
    onclone: clonedDoc => {
      clonedDoc.querySelectorAll<HTMLElement>('.a4-scale-inner').forEach(node => {
        node.style.transform = 'none';
      });
      clonedDoc.querySelectorAll<HTMLElement>('.a4-scale-outer').forEach(node => {
        node.style.width = 'auto';
        node.style.height = 'auto';
      });
      const clonedEl = clonedDoc.getElementById(elementId);
      if (clonedEl) {
        clonedEl.style.boxShadow = 'none';
        clonedEl.style.borderRadius = '0px';
        clonedEl.style.margin = '0';
        clonedEl.style.transform = 'none';
      }
    }
  });

  return canvas;
}

export async function exportDocumentToPng(
  doc: DocumentInfo,
  options?: ExportDocumentOptions
): Promise<boolean> {
  try {
    const canvas = await captureDocumentCanvas(doc, options);
    if (!canvas) return false;

    const dataUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = buildSafeFilename(doc, 'png');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return true;
  } catch (err) {
    console.error('Export PNG error:', err);
    return false;
  }
}

export async function exportDocumentToPdf(
  doc: DocumentInfo,
  options?: ExportDocumentOptions
): Promise<boolean> {
  try {
    const canvas = await captureDocumentCanvas(doc, options);
    if (!canvas) return false;

    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true
    });

    const imgData = canvas.toDataURL('image/png');
    const imgWidth = A4_WIDTH_MM;
    const imgHeight = (canvas.height * imgWidth) / canvas.width;

    // Single A4 page (with 1.5mm tolerance so 1px rounding never produces a blank trailing page)
    if (imgHeight <= A4_HEIGHT_MM + 1.5) {
      pdf.addImage(imgData, 'PNG', 0, 0, imgWidth, Math.min(imgHeight, A4_HEIGHT_MM), undefined, 'FAST');
    } else {
      let heightLeft = imgHeight;
      let position = 0;

      pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight, undefined, 'FAST');
      heightLeft -= A4_HEIGHT_MM;

      while (heightLeft > 1.5) {
        position -= A4_HEIGHT_MM;
        pdf.addPage();
        pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight, undefined, 'FAST');
        heightLeft -= A4_HEIGHT_MM;
      }
    }

    pdf.save(buildSafeFilename(doc, 'pdf'));
    return true;
  } catch (err) {
    console.error('Export PDF error:', err);
    return false;
  }
}
