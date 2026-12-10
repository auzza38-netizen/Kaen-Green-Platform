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
    throw err;
  }

  if (!fileDataBase64 && (!rawText || !String(rawText).trim())) {
    const err = new Error('กรุณาอัปโหลดไฟล์ภาพ/PDF ใบสั่งซื้อ (PO) หรือวางข้อความจากใบ PO');
    err.statusCode = 400;
    throw err;
  }

  const ai = new GoogleGenAI({
    apiKey: resolvedApiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build'
      }
    }
  });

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
    const status = Number(error?.statusCode) || 500;
    const message =
      status === 400
        ? error.message
        : `ไม่สามารถอ่านข้อมูลใบ PO ด้วย OCR ได้: ${error?.message || 'โปรดลองใหม่อีกครั้ง'}`;
    return new Response(JSON.stringify({ error: message }), { status, headers });
  }
};
