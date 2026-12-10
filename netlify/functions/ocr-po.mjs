import { GoogleGenAI, Type } from '@google/genai';

const cleanEnv = (value) =>
  typeof value === 'string' ? value.trim().replace(/^["']|["']$/g, '') : '';

const readServerEnv = (key) => {
  if (typeof globalThis !== 'undefined' && globalThis.Netlify?.env?.get) {
    const val = cleanEnv(globalThis.Netlify.env.get(key));
    if (val) return val;
  }
  return typeof process !== 'undefined' ? cleanEnv(process.env?.[key]) : '';
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const extractGeminiErrorInfo = (error) => {
  const rawMessage = error instanceof Error ? error.message : String(error || '');
  let code = Number(error?.status || error?.statusCode || 0);
  let statusText = '';
  let message = rawMessage;

  try {
    const parsed = JSON.parse(rawMessage);
    if (parsed?.error) {
      code = Number(parsed.error.code || code);
      statusText = String(parsed.error.status || '');
      message = String(parsed.error.message || rawMessage);
    }
  } catch {
    // Raw message is plain text
  }

  const combined = `${code} ${statusText} ${message} ${rawMessage}`.toUpperCase();
  return { code, statusText, message, rawMessage, combined };
};

export const formatGeminiOcrError = (error) => {
  if (error?.statusCode === 400 && error?.isUserError) {
    return { status: 400, message: error.message };
  }

  const info = extractGeminiErrorInfo(error);

  if (info.code === 403 || info.combined.includes('PERMISSION_DENIED') || info.combined.includes('ACCESS_DENIED')) {
    return {
      status: 403,
      message:
        'API Key ในตัวแปร GEMINI_API_KEY ไม่มีสิทธิ์ใช้งานบริการ Gemini API (403 PERMISSION_DENIED) — กรุณาสร้างคีย์ใหม่จาก Google AI Studio (aistudio.google.com/apikey) โดยไม่ตั้งค่า HTTP Referrer restriction และเปิดสิทธิ์ Generative Language API แล้วนำไปอัปเดตใน Netlify Environment Variables > GEMINI_API_KEY (เปิดสิทธิ์ Functions) จากนั้นสั่ง Deploy ใหม่'
    };
  }

  if (info.code === 400 && (info.combined.includes('API_KEY_INVALID') || info.combined.includes('API KEY NOT VALID'))) {
    return {
      status: 400,
      message:
        'ค่า GEMINI_API_KEY ไม่ถูกต้อง (API_KEY_INVALID) — กรุณาตรวจสอบคีย์จาก Google AI Studio (aistudio.google.com/apikey) ใน Settings > Secrets หรือ Netlify Environment Variables'
    };
  }

  if (info.code === 429 || info.combined.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message:
        'โควต้าการใช้งาน Gemini API เต็มชั่วคราว (429 RESOURCE_EXHAUSTED) — กรุณารอสักครู่แล้วลองใหม่ หรือตรวจสอบโควต้า/Billing ของ API Key'
    };
  }

  if (info.code === 404 || info.combined.includes('NOT_FOUND')) {
    return {
      status: 404,
      message:
        'ไม่พบโมเดล Gemini ที่ระบุสำหรับ API Key นี้ (404 NOT_FOUND) — กรุณาตรวจสอบค่า GEMINI_API_KEY หรือกำหนดตัวแปร GEMINI_MODEL ให้ตรงกับโมเดลที่บัญชีรองรับ'
    };
  }

  return {
    status: info.code >= 400 && info.code < 600 ? info.code : 500,
    message: `ไม่สามารถอ่านข้อมูลใบ PO ด้วย OCR ได้: ${info.message || 'โปรดลองใหม่อีกครั้ง'}`
  };
};

export async function parsePoWithGemini({
  fileDataBase64,
  mimeType,
  rawText,
  catalog = [],
  apiKey
}) {
  const resolvedApiKey = cleanEnv(apiKey) || readServerEnv('GEMINI_API_KEY');
  if (!resolvedApiKey) {
    const err = new Error(
      'ยังไม่ได้ตั้งค่า GEMINI_API_KEY ในระบบ กรุณาเพิ่มตัวแปร GEMINI_API_KEY ใน Netlify Environment Variables (เปิดสิทธิ์ Functions) หรือ AI Studio Settings > Secrets แล้วลองใหม่อีกครั้ง'
    );
    err.statusCode = 400;
    err.isUserError = true;
    throw err;
  }

  if (!fileDataBase64 && (!rawText || !String(rawText).trim())) {
    const err = new Error('กรุณาอัปโหลดไฟล์ภาพ/PDF ใบสั่งซื้อ (PO) หรือวางข้อความจากใบ PO');
    err.statusCode = 400;
    err.isUserError = true;
    throw err;
  }

  const useVertexAi =
    resolvedApiKey.startsWith('AQ.') ||
    readServerEnv('GOOGLE_GENAI_USE_VERTEXAI').toLowerCase() === 'true';

  const ai = new GoogleGenAI({
    apiKey: resolvedApiKey,
    ...(useVertexAi ? { vertexai: true } : {}),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build'
      }
    }
  });

  const modelName = readServerEnv('GEMINI_MODEL') || 'gemini-4-hydrogen';

  const safeCatalog = Array.isArray(catalog) ? catalog : [];
  const catalogHint =
    safeCatalog.length > 0
      ? `\nรายการสินค้าที่มีในคลังปัจจุบัน (ให้จับคู่ productCode และ productName ให้ตรงที่สุดถ้าเป็นสินค้าเดียวกัน):\n${safeCatalog
          .slice(0, 80)
          .map((p) => `- [${p.code}] ${p.name} (หน่วย: ${p.unit}, ราคาขาย: ${p.sellingPrice})`)
          .join('\n')}`
      : '';

  const promptText = `อ่านข้อมูลจากใบสั่งซื้อ (Purchase Order / PO) นี้ด้วย OCR และแยกข้อมูลสำคัญออกมาเป็น JSON ตามสคีมาที่กำหนดให้ครบถ้วนและแม่นยำที่สุด:
- แยกเลขที่ใบ PO (poNumber), วันที่ (poDate), ชื่อบริษัท/ลูกค้าผู้สั่งซื้อ (customerName), ชื่อผู้ติดต่อ/ผู้รับสินค้า (recipientName), เบอร์โทร (customerPhone), เลขประจำตัวผู้เสียภาษี (customerTaxId), ที่อยู่จัดส่ง (customerAddress), หมายเหตุ (notes)
- แยกรายการสินค้าทั้งหมด (items): รหัสสินค้า (productCode), ชื่อสินค้า (productName), หน่วยนับ (unit), จำนวน (quantity เป็นตัวเลข), ราคาต่อหน่วย (unitPrice เป็นตัวเลข), ยอดรวมรายการ (amount เป็นตัวเลข)
- หากไฟล์ไม่มีรหัสสินค้า ให้ใช้ค่าว่าง "" หรือจับคู่จากคลังสินค้าด้านล่าง${catalogHint}`;

  const parts = [];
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

  const requestPayload = {
    model: modelName,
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
  };

  let response;
  let lastError;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      response = await ai.models.generateContent(requestPayload);
      break;
    } catch (err) {
      lastError = err;
      const info = extractGeminiErrorInfo(err);
      const isTransient = info.code === 503 || info.combined.includes('UNAVAILABLE');
      if (isTransient && attempt === 0) {
        await sleep(800);
        continue;
      }
      throw err;
    }
  }

  if (!response) {
    throw lastError || new Error('ไม่ได้รับการตอบกลับจาก Gemini API');
  }

  const parsed = JSON.parse((response.text ?? '{}').trim());
  const rawItems = Array.isArray(parsed.items) ? parsed.items : [];

  const matchedItems = rawItems.map((item) => {
    const code = String(item.productCode || '').trim().toLowerCase();
    const name = String(item.productName || '').trim().toLowerCase();
    const foundProd = safeCatalog.find((p) => {
      const pCode = String(p.code || '').trim().toLowerCase();
      const pName = String(p.name || '').trim().toLowerCase();
      return (
        (code && pCode === code) ||
        (name && (pName === name || pName.includes(name) || name.includes(pName)))
      );
    });

    const qty = Math.max(1, Number(item.quantity) || 1);
    const unitPrice = Number(item.unitPrice) || foundProd?.sellingPrice || 0;
    const amount = Number(item.amount) || Number((qty * unitPrice).toFixed(2));

    return {
      productId: foundProd?.id || '',
      productCode:
        foundProd?.code ||
        String(item.productCode || `OCR-${Math.floor(100 + Math.random() * 900)}`),
      productName: foundProd?.name || String(item.productName || 'สินค้าจากใบ PO'),
      unit: String(item.unit || foundProd?.unit || 'หน่วย'),
      quantity: qty,
      unitPrice,
      amount
    };
  });

  return {
    poNumber: String(parsed.poNumber || ''),
    poDate: String(parsed.poDate || ''),
    customerName: String(parsed.customerName || ''),
    recipientName: String(parsed.recipientName || ''),
    customerPhone: String(parsed.customerPhone || ''),
    customerTaxId: String(parsed.customerTaxId || ''),
    customerAddress: String(parsed.customerAddress || ''),
    notes: String(parsed.notes || ''),
    items: matchedItems
  };
}

export default async (request) => {
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  };

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers });
  }

  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method Not Allowed' }), {
      status: 405,
      headers: { ...headers, Allow: 'POST, OPTIONS' }
    });
  }

  try {
    let body;
    try {
      body = await request.json();
    } catch {
      return new Response(
        JSON.stringify({ error: 'รูปแบบข้อมูลที่ส่งมาไม่ถูกต้อง หรือไฟล์มีขนาดใหญ่เกินไป (แนะนำไม่เกิน 4 MB)' }),
        { status: 400, headers }
      );
    }

    const { fileDataBase64, mimeType, rawText, products } = body || {};
    const poData = await parsePoWithGemini({
      fileDataBase64,
      mimeType,
      rawText,
      catalog: products
    });

    return new Response(JSON.stringify({ success: true, poData }), {
      status: 200,
      headers
    });
  } catch (error) {
    console.error('Netlify PO OCR Error:', error);
    const formatted = formatGeminiOcrError(error);
    return new Response(JSON.stringify({ error: formatted.message }), {
      status: formatted.status,
      headers
    });
  }
};
