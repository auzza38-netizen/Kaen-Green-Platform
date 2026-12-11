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

export const detectGeminiKeyType = (apiKey) => {
  const cleaned = cleanEnv(apiKey);
  if (!cleaned) return 'missing';
  if (cleaned.startsWith('AQ.')) return 'google-aq';
  if (cleaned.startsWith('AIza')) return 'aistudio-aiza';
  return 'unknown';
};

export const resolveGeminiRuntimeContext = (overrideApiKey, forceVertexAi = false) => {
  const apiKey = cleanEnv(overrideApiKey) || readServerEnv('GEMINI_API_KEY');
  const keyType = detectGeminiKeyType(apiKey);
  const explicitVertex =
    forceVertexAi || readServerEnv('GOOGLE_GENAI_USE_VERTEXAI').toLowerCase() === 'true';

  // Google AI Studio now issues AQ. auth keys for generativelanguage.googleapis.com by default.
  // Only route to Vertex AI (aiplatform.googleapis.com) if explicitly configured or as fallback
  // when an AQ. key is service-blocked on generativelanguage.googleapis.com.
  const useVertexAi = explicitVertex;
  const mode = useVertexAi ? 'vertexai' : 'gemini-developer-api';
  const endpoint = useVertexAi
    ? 'aiplatform.googleapis.com (Vertex AI Express)'
    : 'generativelanguage.googleapis.com (Gemini Developer API)';

  const customModel = readServerEnv('GEMINI_MODEL');
  const defaultModels = useVertexAi
    ? ['gemini-2.5-flash', 'gemini-2.5-flash-lite']
    : ['gemini-4-hydrogen', 'gemini-2.5-flash', 'gemini-2.5-flash-lite'];

  const candidateModels = Array.from(
    new Set([customModel, ...defaultModels].filter(Boolean))
  );

  return {
    apiKey,
    keyType,
    useVertexAi,
    mode,
    endpoint,
    candidateModels
  };
};

const createGeminiClient = ({ apiKey, useVertexAi }) =>
  new GoogleGenAI({
    apiKey,
    ...(useVertexAi ? { vertexai: true } : {}),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build'
      }
    }
  });

const extractGeminiErrorInfo = (error) => {
  const rawMessage = error instanceof Error ? error.message : String(error || '');
  let code = Number(error?.status || error?.statusCode || 0);
  let statusText = '';
  let message = rawMessage;
  let reason = '';
  let service = '';

  const parsePayload = (str) => {
    const parsed = JSON.parse(str);
    if (parsed?.error) {
      code = Number(parsed.error.code || code);
      statusText = String(parsed.error.status || statusText);
      message = String(parsed.error.message || message);
      const details = Array.isArray(parsed.error.details) ? parsed.error.details : [];
      for (const detail of details) {
        if (detail?.reason && !reason) reason = String(detail.reason);
        if (detail?.metadata?.service && !service) service = String(detail.metadata.service);
      }
    }
  };

  try {
    parsePayload(rawMessage);
  } catch {
    const jsonStart = rawMessage.indexOf('{');
    if (jsonStart >= 0) {
      try {
        parsePayload(rawMessage.slice(jsonStart));
      } catch {
        // Keep raw message as plain text
      }
    }
  }

  const combined = `${code} ${statusText} ${reason} ${service} ${message} ${rawMessage}`.toUpperCase();
  return { code, statusText, reason, service, message, rawMessage, combined };
};

const isKeyLevelBlock = (info) =>
  info.combined.includes('API_KEY_SERVICE_BLOCKED') ||
  info.combined.includes('API_KEY_HTTP_REFERRER_BLOCKED') ||
  info.combined.includes('API_KEY_INVALID') ||
  info.combined.includes('API KEY NOT VALID');

export const formatGeminiOcrError = (error, context = {}) => {
  const diagnostics = {
    httpStatus: Number(error?.statusCode || error?.status || 0) || undefined,
    googleStatus: undefined,
    reason: undefined,
    service: undefined,
    keyType: context.keyType || error?.ocrContext?.keyType || 'unknown',
    mode: context.mode || error?.ocrContext?.mode || 'gemini-developer-api',
    endpoint: context.endpoint || error?.ocrContext?.endpoint || '',
    attemptedModels: context.attemptedModels || error?.ocrContext?.attemptedModels || [],
    rawMessage: ''
  };

  if (error?.statusCode === 400 && error?.isUserError) {
    return { status: 400, message: error.message, diagnostics };
  }

  const info = extractGeminiErrorInfo(error);
  diagnostics.httpStatus = info.code || diagnostics.httpStatus || 500;
  diagnostics.googleStatus = info.statusText || undefined;
  diagnostics.reason = info.reason || undefined;
  diagnostics.service = info.service || undefined;
  diagnostics.rawMessage = info.message || info.rawMessage;

  if (info.combined.includes('API_KEY_SERVICE_BLOCKED')) {
    return {
      status: 403,
      message:
        'คีย์ใน GEMINI_API_KEY ถูกบล็อกสิทธิ์เรียกใช้บริการที่ฝั่ง Google Cloud (API_KEY_SERVICE_BLOCKED) — กรุณาสร้างคีย์ใหม่จาก Google AI Studio (aistudio.google.com/api-keys) โดยไม่จำกัดบริการ แล้วนำไปใส่ใน Netlify > Environment variables > GEMINI_API_KEY (เปิดสิทธิ์ Functions) และสั่ง Clear cache and deploy site',
      diagnostics
    };
  }

  if (info.combined.includes('API_KEY_HTTP_REFERRER_BLOCKED')) {
    return {
      status: 403,
      message:
        'คีย์ GEMINI_API_KEY ติดข้อจำกัด Website / HTTP Referrer ซึ่งจะบล็อกการเรียกจาก Netlify Functions — กรุณาปิด HTTP Referrer restriction บนคีย์นี้ หรือสร้างคีย์ใหม่จาก aistudio.google.com/api-keys แล้วอัปเดตบน Netlify และสั่ง Deploy ใหม่',
      diagnostics
    };
  }

  const isPermissionDenied =
    info.code === 403 ||
    info.combined.includes('PERMISSION_DENIED') ||
    info.combined.includes('ACCESS_DENIED');

  if (isPermissionDenied) {
    return {
      status: 403,
      message:
        'API Key ในตัวแปร GEMINI_API_KEY ไม่มีสิทธิ์เรียกใช้โมเดลหรือบริการ Gemini API (403 PERMISSION_DENIED) — กรุณาตรวจสอบว่า Generative Language API เปิดใช้งานอยู่บนโปรเจกต์ของคีย์นี้ หรือสร้างคีย์ใหม่จาก Google AI Studio (aistudio.google.com/api-keys) แล้วอัปเดตใน Netlify > Environment variables > GEMINI_API_KEY (เปิดสิทธิ์ Functions)',
      diagnostics
    };
  }

  if (
    info.code === 400 &&
    (info.combined.includes('API_KEY_INVALID') || info.combined.includes('API KEY NOT VALID'))
  ) {
    return {
      status: 400,
      message:
        'ค่า GEMINI_API_KEY ไม่ถูกต้อง (API_KEY_INVALID) — กรุณาตรวจสอบคีย์ใน Netlify Environment Variables หรือ AI Studio Settings > Secrets ว่าคัดลอกมาครบถ้วนไม่มีช่องว่างเกิน',
      diagnostics
    };
  }

  if (info.code === 429 || info.combined.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message:
        'โควต้าการใช้งาน Gemini API เต็มชั่วคราว (429 RESOURCE_EXHAUSTED) — กรุณารอสักครู่แล้วลองใหม่ หรือตรวจสอบโควต้า/Billing ของ API Key',
      diagnostics
    };
  }

  if (info.code === 404 || info.combined.includes('NOT_FOUND')) {
    return {
      status: 404,
      message:
        'ไม่พบโมเดลที่ระบุสำหรับบัญชี/คีย์นี้ (404 NOT_FOUND) — กรุณาตรวจสอบรายละเอียดโมเดลด้านล่าง หรือกำหนดตัวแปร GEMINI_MODEL ใน Netlify ให้ตรงกับโมเดลที่บัญชีรองรับ',
      diagnostics
    };
  }

  return {
    status: info.code >= 400 && info.code < 600 ? info.code : 500,
    message: `ไม่สามารถอ่านข้อมูลใบ PO ด้วย OCR ได้: ${info.message || 'โปรดลองใหม่อีกครั้ง'}`,
    diagnostics
  };
};

async function runModelsOnContext(ctx, buildRequest) {
  const ai = createGeminiClient(ctx);
  const attemptedModels = [];
  let lastError = null;

  for (let i = 0; i < ctx.candidateModels.length; i += 1) {
    const modelName = ctx.candidateModels[i];
    attemptedModels.push(modelName);
    const hasMoreModels = i < ctx.candidateModels.length - 1;

    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const response = await ai.models.generateContent(buildRequest(modelName));
        return { response, modelName, attemptedModels, activeCtx: ctx };
      } catch (err) {
        lastError = err;
        const info = extractGeminiErrorInfo(err);
        const isTransient = info.code === 503 || info.combined.includes('UNAVAILABLE');
        if (isTransient && attempt === 0) {
          await sleep(800);
          continue;
        }
        const canFallbackModel =
          hasMoreModels &&
          !isKeyLevelBlock(info) &&
          (info.code === 403 ||
            info.code === 404 ||
            info.combined.includes('NOT_FOUND') ||
            info.combined.includes('PERMISSION_DENIED'));
        if (canFallbackModel) {
          break;
        }
        err.ocrContext = {
          keyType: ctx.keyType,
          mode: ctx.mode,
          endpoint: ctx.endpoint,
          attemptedModels
        };
        throw err;
      }
    }
  }

  const finalErr = lastError || new Error('ไม่ได้รับการตอบกลับจาก Gemini API');
  finalErr.ocrContext = {
    keyType: ctx.keyType,
    mode: ctx.mode,
    endpoint: ctx.endpoint,
    attemptedModels
  };
  throw finalErr;
}

async function runWithModelFallback(ctx, buildRequest) {
  try {
    return await runModelsOnContext(ctx, buildRequest);
  } catch (err) {
    const info = extractGeminiErrorInfo(err);
    // If an AQ. key is explicitly blocked on generativelanguage.googleapis.com,
    // automatically try Vertex AI Express (aiplatform.googleapis.com) as a secondary route.
    if (
      ctx.keyType === 'google-aq' &&
      !ctx.useVertexAi &&
      info.combined.includes('API_KEY_SERVICE_BLOCKED')
    ) {
      const vertexCtx = resolveGeminiRuntimeContext(ctx.apiKey, true);
      try {
        return await runModelsOnContext(vertexCtx, buildRequest);
      } catch (vertexErr) {
        // Combine attempted models for full transparency if both endpoints reject the key
        const firstModels = err?.ocrContext?.attemptedModels || [];
        const secondModels = vertexErr?.ocrContext?.attemptedModels || [];
        vertexErr.ocrContext = {
          keyType: vertexCtx.keyType,
          mode: vertexCtx.mode,
          endpoint: `${ctx.endpoint} -> ${vertexCtx.endpoint}`,
          attemptedModels: Array.from(new Set([...firstModels, ...secondModels]))
        };
        throw vertexErr;
      }
    }
    throw err;
  }
}

export async function verifyGeminiOcrConnection({ apiKey } = {}) {
  const ctx = resolveGeminiRuntimeContext(apiKey);
  if (!ctx.apiKey) {
    return {
      ok: false,
      keyConfigured: false,
      keyType: 'missing',
      mode: ctx.mode,
      endpoint: ctx.endpoint,
      model: null,
      message:
        'ยังไม่พบตัวแปร GEMINI_API_KEY บนเซิร์ฟเวอร์ — กรุณาเพิ่ม GEMINI_API_KEY ใน Netlify Environment Variables (เปิดสิทธิ์ Functions) แล้วสั่ง Deploy ใหม่',
      diagnostics: {
        httpStatus: 400,
        keyType: 'missing',
        mode: ctx.mode,
        endpoint: ctx.endpoint,
        attemptedModels: []
      }
    };
  }

  try {
    const { modelName, attemptedModels, activeCtx } = await runWithModelFallback(ctx, (model) => ({
      model,
      contents: 'Reply with OK'
    }));

    return {
      ok: true,
      keyConfigured: true,
      keyType: activeCtx.keyType,
      mode: activeCtx.mode,
      endpoint: activeCtx.endpoint,
      model: modelName,
      attemptedModels,
      message: `เชื่อมต่อระบบ OCR สำเร็จ พร้อมใช้งาน (${activeCtx.mode === 'vertexai' ? 'Vertex AI Express' : 'Gemini API'} • ${modelName})`
    };
  } catch (error) {
    const formatted = formatGeminiOcrError(error, {
      keyType: error?.ocrContext?.keyType || ctx.keyType,
      mode: error?.ocrContext?.mode || ctx.mode,
      endpoint: error?.ocrContext?.endpoint || ctx.endpoint,
      attemptedModels: error?.ocrContext?.attemptedModels || ctx.candidateModels
    });

    return {
      ok: false,
      keyConfigured: true,
      keyType: formatted.diagnostics.keyType,
      mode: formatted.diagnostics.mode,
      endpoint: formatted.diagnostics.endpoint,
      model: null,
      message: formatted.message,
      diagnostics: formatted.diagnostics
    };
  }
}

export async function parsePoWithGemini({
  fileDataBase64,
  mimeType,
  rawText,
  catalog = [],
  apiKey
}) {
  const ctx = resolveGeminiRuntimeContext(apiKey);
  if (!ctx.apiKey) {
    const err = new Error(
      'ยังไม่ได้ตั้งค่า GEMINI_API_KEY ในระบบ กรุณาเพิ่มตัวแปร GEMINI_API_KEY ใน Netlify Environment Variables (เปิดสิทธิ์ Functions) หรือ AI Studio Settings > Secrets แล้วลองใหม่อีกครั้ง'
    );
    err.statusCode = 400;
    err.isUserError = true;
    err.ocrContext = {
      keyType: 'missing',
      mode: ctx.mode,
      endpoint: ctx.endpoint,
      attemptedModels: []
    };
    throw err;
  }

  if (!fileDataBase64 && (!rawText || !String(rawText).trim())) {
    const err = new Error('กรุณาอัปโหลดไฟล์ภาพ/PDF ใบสั่งซื้อ (PO) หรือวางข้อความจากใบ PO');
    err.statusCode = 400;
    err.isUserError = true;
    err.ocrContext = {
      keyType: ctx.keyType,
      mode: ctx.mode,
      endpoint: ctx.endpoint,
      attemptedModels: []
    };
    throw err;
  }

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

  const { response, modelName, activeCtx } = await runWithModelFallback(ctx, (model) => ({
    model,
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
  }));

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
    },
    meta: {
      keyType: activeCtx.keyType,
      mode: activeCtx.mode,
      endpoint: activeCtx.endpoint,
      model: modelName
    }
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

  if (request.method === 'GET') {
    const result = await verifyGeminiOcrConnection();
    return new Response(JSON.stringify(result), {
      status: 200,
      headers
    });
  }

  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method Not Allowed' }), {
      status: 405,
      headers: { ...headers, Allow: 'GET, POST, OPTIONS' }
    });
  }

  try {
    let body;
    try {
      body = await request.json();
    } catch {
      return new Response(
        JSON.stringify({
          error: 'รูปแบบข้อมูลที่ส่งมาไม่ถูกต้อง หรือไฟล์มีขนาดใหญ่เกินไป (แนะนำไม่เกิน 4 MB)'
        }),
        { status: 400, headers }
      );
    }

    const { fileDataBase64, mimeType, rawText, products } = body || {};
    const { poData, meta } = await parsePoWithGemini({
      fileDataBase64,
      mimeType,
      rawText,
      catalog: products
    });

    return new Response(JSON.stringify({ success: true, poData, meta }), {
      status: 200,
      headers
    });
  } catch (error) {
    console.error('Netlify PO OCR Error:', error);
    const formatted = formatGeminiOcrError(error);
    return new Response(
      JSON.stringify({
        error: formatted.message,
        diagnostics: formatted.diagnostics
      }),
      {
        status: formatted.status,
        headers
      }
    );
  }
};
