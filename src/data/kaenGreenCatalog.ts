import { Product } from '../types';

export const KAEN_GREEN_CATALOG_SOURCE_LABEL = 'Kaen Green - รายการสินค้า Slide 1 (127 รายการ)';
export const KAEN_GREEN_CATALOG_PUBLIC_CSV =
  '/assets/aistudio/Kaen_Green_-______________Slide_1_bc66938b';

export interface ParsedCatalogResult {
  products: Product[];
  stats: {
    total: number;
    active: number;
    inactive: number;
    withBarcode: number;
    missingBarcode: number;
  };
}

// Raw official KAEN GREEN 127-item product catalog CSV
export const KAEN_GREEN_CATALOG_CSV = `ลำดับ,Product,ขายขาด,แบบชั่งกิโลกรัม,แบบแพ็ค,น้ำหนักต่อหน่วย,ต้นทุน (บาท),ราคาส่งห้าง (ต้นทุน +10%),ราคาขายปลีก (บาท),ราคาป้ายเหลือง,ราคาขาย-ราคาส่ง (บาท),%ส่วนต่าง,เลขบาร์โค้ด,ภาพบาร์โค้ด
1,Green Oak Lettuce,TRUE,FALSE,TRUE,200 g,30.00,33.00,49.00,39.00,16.00,32.65%,88598824319363,
2,Red Oak Lettuce,TRUE,FALSE,TRUE,200 g,30.00,33.00,49.00,39.00,16.00,32.65%,88598824319364,
3,Cos Lettuce,TRUE,FALSE,TRUE,200 g,30.00,33.00,49.00,39.00,16.00,32.65%,88598824319366,
4,Baby Cos Lettuce,TRUE,FALSE,TRUE,200 g,30.00,33.00,49.00,39.00,16.00,32.65%,88598824319367,
5,Butterhead Lettuce,TRUE,FALSE,TRUE,200 g,30.00,33.00,49.00,39.00,16.00,32.65%,88598824319368,
6,Frillice Iceberg Lettuce,TRUE,FALSE,TRUE,200 g,30.00,33.00,49.00,39.00,16.00,32.65%,88598824319369,
7,Red Coral Lettuce,TRUE,FALSE,TRUE,200 g,30.00,33.00,49.00,39.00,16.00,32.65%,88598824319370,
8,Iceberg Lettuce,FALSE,FALSE,FALSE,200 g,-,#VALUE!,,,#VALUE!,,88598824319371,
9,Green Batavia,TRUE,FALSE,TRUE,200 g,30.00,33.00,49.00,39.00,16.00,32.65%,88598824319372,
10,Spinach,FALSE,FALSE,FALSE,300 g,-,#VALUE!,-,,#VALUE!,,88598824319373,
11,Red Spinach,FALSE,FALSE,FALSE,300 g,-,#VALUE!,-,,#VALUE!,,88598824319374,
12,Kale,TRUE,FALSE,TRUE,150 g,35.00,38.50,49.00,39.00,10.50,21.43%,88598824319375,
13,Dinosaur Kale,TRUE,FALSE,TRUE,150 g,35.00,38.50,49.00,39.00,10.50,21.43%,88598824319376,
14,Kale Purple,TRUE,FALSE,TRUE,150 g,35.00,38.50,49.00,39.00,10.50,21.43%,88598824319377,
15,Swiss Chard,TRUE,FALSE,TRUE,200 g,35.00,38.50,49.00,39.00,10.50,21.43%,88598824319378,
16,Baby Bok Choy,TRUE,FALSE,TRUE,300 g,25.00,27.50,39.00,29.00,11.50,29.49%,88598824319379,
17,Chinese Broccoli,TRUE,FALSE,TRUE,300 g,20.00,22.00,29.00,19.00,7.00,24.14%,88598824319380,
18,Thomas Tomato,TRUE,FALSE,TRUE,300 g,30.00,33.00,49.00,39.00,16.00,32.65%,88598824319381,
19,Plum Tomato,TRUE,FALSE,TRUE,300 g,20.00,22.00,29.00,19.00,7.00,24.14%,88598824319382,
20,Cherry Tomato ราชินี,TRUE,FALSE,TRUE,250 g,30.00,33.00,45.00,35.00,12.00,26.67%,88598824319383,
21,Solarino,TRUE,FALSE,TRUE,250 g,55.00,60.50,79.00,69.00,18.50,23.42%,88598824319384,
22,Mix Cherry Tomato,TRUE,FALSE,TRUE,250 g,55.00,60.50,79.00,69.00,18.50,23.42%,88598824319385,
23,White Asparagus,TRUE,FALSE,TRUE,250 g,65.00,71.50,89.00,79.00,17.50,19.66%,88598824319386,
24,Asparagus,TRUE,FALSE,TRUE,250 g,55.00,60.50,69.00,59.00,8.50,12.32%,88598824319387,
25,Zucchini,FALSE,FALSE,FALSE,2 piecs,-,#VALUE!,-,,#VALUE!,,88598824319388,
26,Japanese Cucumber,TRUE,FALSE,TRUE,2 pieces,30.00,33.00,45.00,35.00,12.00,26.67%,88598824319389,
27,Mini Japanese  Cucumber,TRUE,FALSE,TRUE,300g,20.00,22.00,35.00,25.00,13.00,37.14%,88598824319390,
28,Dutch Gherkin cucumber,TRUE,FALSE,TRUE,300g,30.00,33.00,45.00,35.00,12.00,26.67%,88598824319391,
29,Butternut Squash,TRUE,TRUE,FALSE,Kg,50.00,55.00,69.00,,14.00,20.29%,88598824319392,
30,Baby Carrot,TRUE,FALSE,TRUE,300 g,40.00,44.00,59.00,,15.00,25.42%,88598824319393,
31,Red Radish,TRUE,FALSE,TRUE,250 g,30.00,33.00,45.00,,12.00,26.67%,88598824319394,
32,Beetroot,TRUE,FALSE,TRUE,300 g,35.00,38.50,49.00,,10.50,21.43%,88598824319395,
33,Broccolini,TRUE,FALSE,FALSE,300 g,-,#VALUE!,,,#VALUE!,,88598824319396,
34,Yellow Habanero Pepper,FALSE,FALSE,FALSE,-,-,#VALUE!,,,#VALUE!,,88598824319397,
35,Red Habanero Pepper,FALSE,FALSE,FALSE,-,-,#VALUE!,,,#VALUE!,,88598824319398,
36,Capsicum Annuum,TRUE,FALSE,TRUE,200 g,15.00,16.50,29.00,19.00,12.50,43.10%,88598824319399,
37,Purple Korean Chili,TRUE,FALSE,TRUE,200 g,25.00,27.50,39.00,29.00,11.50,29.49%,88598824319400,
38,Shishito Peppers,TRUE,FALSE,TRUE,100 g,25.00,27.50,39.00,29.00,11.50,29.49%,88598824319401,
39,Bird’s Eye Chili,TRUE,FALSE,TRUE,100 g,20.00,22.00,35.00,25.00,13.00,37.14%,88598824319402,
40,Sweet Corn,TRUE,FALSE,TRUE,2 piece,20.00,22.00,35.00,25.00,13.00,37.14%,88598824319403,
41,Baby Corn,TRUE,FALSE,TRUE,300 g,20.00,22.00,35.00,25.00,13.00,37.14%,88598824319404,
42,Purple Corn,TRUE,FALSE,TRUE,2 piece,30.00,33.00,45.00,35.00,12.00,26.67%,88598824319405,
43,Hokido,TRUE,FALSE,TRUE,2 piece,35.00,38.50,59.00,49.00,20.50,34.75%,88598824319406,
44,ข้าวโพดหวานสองสี,TRUE,FALSE,TRUE,2 piece,30.00,33.00,45.00,35.00,12.00,26.67%,88598824319407,
45,White Mugwort,TRUE,FALSE,TRUE,200 g,30.00,33.00,49.00,,16.00,32.65%,88598824319408,
46,Kaffir Lime Leaves,TRUE,FALSE,TRUE,แพ็คละ,8.00,8.80,15.00,10.00,6.20,41.33%,88598824319409,
47,Acacia ชะอม,TRUE,FALSE,TRUE,กำละ,8.00,8.80,15.00,10.00,6.20,41.33%,88598824319410,
48,Holy Basil,TRUE,FALSE,TRUE,กำละ,8.00,8.80,15.00,10.00,6.20,41.33%,88598824319411,
49,Italian Basil,TRUE,FALSE,TRUE,กำละ,25.00,27.50,39.00,29.00,11.50,29.49%,88598824319412,
50,Dark purple Basil,TRUE,FALSE,TRUE,กำละ,25.00,27.50,-,-,#VALUE!,,88598824319413,
51,Shiso,TRUE,FALSE,TRUE,10 leaf/pack,15.00,16.50,29.00,19.00,12.50,43.10%,88598824319414,
52,Korean Perilla,TRUE,FALSE,TRUE,10 leaf/pack,15.00,16.50,29.00,19.00,12.50,43.10%,88598824319415,
53,Rosemary,TRUE,FALSE,TRUE,30g,30.00,33.00,49.00,39.00,16.00,32.65%,88598824319416,
54,Red Sorrel,TRUE,FALSE,TRUE,30g,30.00,33.00,49.00,39.00,16.00,32.65%,88598824319417,
55,Micro Green,TRUE,FALSE,TRUE,Pack,50.00,55.00,79.00,69.00,24.00,30.38%,88598824319418,
56,Watercrase,TRUE,FALSE,TRUE,100 g,20.00,22.00,39.00,29.00,17.00,43.59%,88598824319419,
57,Brazillian spinach,FALSE,FALSE,FALSE,-,,0.00,,,0.00,,88598824319420,
58,Sunflower sprouts,TRUE,FALSE,TRUE,100 g,15.00,16.50,29.00,19.00,12.50,43.10%,88598824319421,
59,Mini Kabocha ฟักทองญี่ปุ่น,TRUE,FALSE,TRUE,1000 g,50.00,55.00,69.00,59.00,14.00,20.29%,88598824319422,
60,โต๊วเหมี่ยว(ถัวลันเตางอก),TRUE,FALSE,TRUE,70 g,25.00,27.50,39.00,29.00,11.50,29.49%,88598824319423,
61,ผักชีฝรั่ง,TRUE,FALSE,TRUE,กำละ,8.00,8.80,15.00,10.00,6.20,41.33%,88598824319424,
62,ข้าวโพดอ่อนปอกเปลือก,TRUE,FALSE,TRUE,300 g,30.00,33.00,45.00,35.00,12.00,26.67%,88598824319425,
63,ขึ้นฉ่าย,TRUE,FALSE,TRUE,กำละ,12.00,13.20,20.00,15.00,6.80,34.00%,88598824319426,
64,ต้นหอม,TRUE,FALSE,TRUE,กำละ,10.00,11.00,15.00,10.00,4.00,26.67%,88598824319427,
65,มะเขือเปราะ,TRUE,FALSE,TRUE,300 g,10.00,11.00,29.00,19.00,18.00,62.07%,88598824319428,
66,มะเขือยาว,TRUE,FALSE,TRUE,300 กรัม,20.00,22.00,39.00,29.00,17.00,43.59%,88598824319429,
67,ผักบุ้ง,TRUE,FALSE,TRUE,300 g,10.00,11.00,19.00,10.00,8.00,42.11%,88598824319430,
68,ผักบุ้งไทย,TRUE,FALSE,TRUE,300 g,10.00,11.00,25.00,15.00,14.00,56.00%,88598824319431,
69,หน่อไม้บงหวานเพชรน้ำหวาน,TRUE,FALSE,TRUE,500 g,25.00,27.50,45.00,35.00,17.50,38.89%,88598824319432,
70,โหระพา,TRUE,FALSE,TRUE,กำละ,8.00,8.80,15.00,10.00,6.20,41.33%,88598824319433,
71,มะเขือพวง,TRUE,FALSE,TRUE,100 g,10.00,11.00,25.00,15.00,14.00,56.00%,88598824319434,
72,ผักปลัง,TRUE,FALSE,TRUE,กำละ,10.00,11.00,29.00,19.00,18.00,62.07%,88598824319435,
73,ผักก้านจอง,TRUE,FALSE,TRUE,กำละ,8.00,8.80,15.00,10.00,6.20,41.33%,88598824319436,
74,ผักชีจีน,TRUE,FALSE,TRUE,กำละ,8.00,8.80,15.00,10.00,6.20,41.33%,88598824319437,
75,สะระแหน่,TRUE,FALSE,TRUE,กำละ,8.00,8.80,15.00,10.00,6.20,41.33%,88598824319438,
76,ผักแขยง,TRUE,FALSE,TRUE,กำละ,8.00,8.80,15.00,10.00,6.20,41.33%,88598824319439,
77,ผักแพรว,TRUE,FALSE,TRUE,กำละ,8.00,8.80,15.00,10.00,6.20,41.33%,88598824319440,
78,ผักชีลาว,TRUE,FALSE,TRUE,กำละ,8.00,8.80,15.00,10.00,6.20,41.33%,88598824319441,
79,กระชาย,TRUE,FALSE,FALSE,แพ็คละ,-,#VALUE!,-,-,#VALUE!,,88598824319442,
80,กวางตุ้งใบ,TRUE,FALSE,TRUE,300 g,10.00,11.00,25.00,15.00,14.00,56.00%,88598824319443,
81,กระเทียมจีน,TRUE,FALSE,TRUE,แพ็คละ,15.00,16.50,,,-16.50,,88598824319444,
82,หอมแดง,TRUE,FALSE,TRUE,แพ็คละ,15.00,16.50,,,-16.50,,88598824319445,
83,หอมแขก,TRUE,FALSE,TRUE,แพ็คละ,15.00,16.50,,,-16.50,,88598824319446,
84,หอมหัวใหญ่,TRUE,FALSE,TRUE,แพ็คละ,15.00,16.50,,,-16.50,,88598824319447,
85,ตะไคร้,TRUE,FALSE,TRUE,กำละ,8.00,8.80,15.00,,6.20,41.33%,88598824319448,
86,ข่า,TRUE,FALSE,TRUE,แพ็คละ,8.00,8.80,15.00,,6.20,41.33%,88598824319449,
87,พริกชี้ฟ้าแดง,TRUE,FALSE,TRUE,แพ็คละ,15.00,16.50,29.00,19.00,12.50,43.10%,88598824319450,
88,พริกหนุ่มเขียว,TRUE,FALSE,TRUE,แพ็คละ,15.00,16.50,29.00,19.00,12.50,43.10%,88598824319451,
89,เห็ดชิเมจิดำ,TRUE,FALSE,TRUE,แพ็คละ,15.00,16.50,19.00,,2.50,13.16%,88598824319452,
90,เห็ดชิเมจิขาว,TRUE,FALSE,TRUE,แพ็คละ,15.00,16.50,19.00,,2.50,13.16%,88598824319453,
91,เห็ดออริจิ,TRUE,FALSE,TRUE,แพ็คละ,20.00,22.00,29.00,,7.00,24.14%,88598824319454,
92,เห็ดหอม,TRUE,FALSE,TRUE,แพ็คละ,35.00,38.50,45.00,,6.50,14.44%,88598824319455,
93,เห็ดนางฟ้าภูฎาน,TRUE,FALSE,TRUE,แพ็คละ,25.00,27.50,39.00,,11.50,29.49%,88598824319456,
94,เห็ดเข็มทอง,TRUE,FALSE,TRUE,แพ็คละ,15.00,16.50,19.00,,2.50,13.16%,88598824319457,
95,ขิง,TRUE,FALSE,TRUE,100g,10.00,11.00,19.00,,8.00,42.11%,88598824319458,
96,ผำ,TRUE,FALSE,TRUE,200 กรัม,35.00,38.50,49.00,,10.50,21.43%,88598824319459,
97,มะระจีน,FALSE,FALSE,FALSE,,,0.00,,,0.00,,88598824319460,
98,มะระขึันก,FALSE,FALSE,FALSE,,,0.00,,,0.00,,88598824319461,
99,ใบชะพูล,TRUE,FALSE,TRUE,กำละ,8.00,8.80,15.00,10.00,6.20,41.33%,88598824319462,
100,ผักกาดหิ่น,TRUE,FALSE,TRUE,กำละ,8.00,8.80,15.00,10.00,6.20,41.33%,88598824319463,
101,ชะอม,FALSE,FALSE,FALSE,,,0.00,,,0.00,,88598824319464,
102,บวบหอม,FALSE,FALSE,FALSE,,,0.00,,,0.00,,88598824319465,
103,บวบงู,FALSE,FALSE,FALSE,,,0.00,,,0.00,,88598824319466,
104,ฟัก,TRUE,TRUE,FALSE,กกละ,15.00,16.50,29.00,,12.50,43.10%,88598824319467,
105,มะละกอดิบ,TRUE,TRUE,FALSE,กกละ,25.00,27.50,39.00,,11.50,29.49%,88598824319468,
106,ถั่วพู,TRUE,FALSE,TRUE,100g,15.00,16.50,29.00,19.00,12.50,43.10%,88598824319469,
107,ถั่วฝักยาว,TRUE,FALSE,TRUE,กำละ,15.00,16.50,25.00,19.00,8.50,34.00%,88598824319470,
108,มะเขือตอแหล,FALSE,TRUE,FALSE,,,0.00,,,0.00,,88598824319471,
109,กระเจี๊ยบฝัก,FALSE,TRUE,FALSE,,,0.00,,,0.00,,88598824319472,
110,ถั่วลันเตา,FALSE,FALSE,FALSE,,,0.00,,,0.00,,88598824319473,
111,เซอลารี่,FALSE,FALSE,FALSE,,-,#VALUE!,,,#VALUE!,,88598824319474,
112,ต้นหอมญี่ปุ่น,FALSE,FALSE,FALSE,,-,#VALUE!,,,#VALUE!,,88598824319475,
113,ยอดมะระหวาน,FALSE,FALSE,FALSE,,-,#VALUE!,,,#VALUE!,,88598824319476,
114,บ็อคฉ่อย,FALSE,FALSE,FALSE,,-,#VALUE!,,,#VALUE!,,88598824319477,
115,หัวไชเท้า,TRUE,TRUE,FALSE,กกละ,25.00,27.50,35.00,,7.50,21.43%,88598824319478,
116,แครอท,TRUE,TRUE,FALSE,กกละ,16.00,17.60,25.00,,7.40,29.60%,88598824319479,
117,พริกหวาน,FALSE,FALSE,FALSE,แพ็คละ,,0.00,,,0.00,,88598824319480,
118,เลม่อน,FALSE,FALSE,FALSE,แพ็คละ,,0.00,,,0.00,,88598824319481,
119,มะนาว,TRUE,FALSE,TRUE,แพ็คละ,10.00,11.00,19.00,,8.00,42.11%,,
120,กะหล่ำม่วง,FALSE,FALSE,FALSE,กกละ,,0.00,,,0.00,,88598824319482,
121,แตงกวา,TRUE,FALSE,TRUE,300g,15.00,16.50,25.00,19.00,8.50,34.00%,88598824319483,
122,แตงล้าน,TRUE,FALSE,TRUE,300g,15.00,16.50,25.00,19.00,8.50,34.00%,88598824319484,
123,ฟักทอง,TRUE,TRUE,FALSE,กกละ,20.00,22.00,30.00,,8.00,26.67%,,
124,ดอกไม้กินได้,TRUE,FALSE,TRUE,กล่องละ,45.00,49.50,69.00,,19.50,28.26%,,
125,Time ใบทาม,FALSE,FALSE,FALSE,30 g,,0.00,,,0.00,,,
126,ผักหวานป่า,FALSE,FALSE,FALSE,,,0.00,,,0.00,,,
127,มะเขือเทศสีดา,TRUE,FALSE,TRUE,300g,15.00,16.50,25.00,19.00,8.50,34.00%,,`;

const CATEGORY_META: Record<string, { location: string; imageUrl: string }> = {
  'ผักสลัด / ผักใบยุโรป': {
    location: 'ห้องเย็น Cold-A01',
    imageUrl:
      'https://images.unsplash.com/photo-1622206151226-18ca2c9ab4a1?w=400&auto=format&fit=crop&q=80'
  },
  'มะเขือเทศ & หน่อไม้ฝรั่ง': {
    location: 'ห้องเย็น Cold-A02',
    imageUrl:
      'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?w=400&auto=format&fit=crop&q=80'
  },
  'แตง ฟัก & ผักหัว': {
    location: 'ห้องเย็น Cold-B01',
    imageUrl:
      'https://images.unsplash.com/photo-1598170845058-32b9d6a5da37?w=400&auto=format&fit=crop&q=80'
  },
  'พริก & ข้าวโพด': {
    location: 'ห้องเย็น Cold-B02',
    imageUrl:
      'https://images.unsplash.com/photo-1551754655-cd27e38d2076?w=400&auto=format&fit=crop&q=80'
  },
  'สมุนไพร & ไมโครกรีน': {
    location: 'ห้องเย็น Cold-C01',
    imageUrl:
      'https://images.unsplash.com/photo-1618375569909-3c8616cf7733?w=400&auto=format&fit=crop&q=80'
  },
  'เห็ดสด': {
    location: 'ห้องเย็น Cold-C02',
    imageUrl:
      'https://images.unsplash.com/photo-1504545102780-2dd7ebe4c2bb?w=400&auto=format&fit=crop&q=80'
  },
  'ผักพื้นบ้าน & ผักไทย': {
    location: 'ห้องเย็น Cold-D01',
    imageUrl:
      'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=400&auto=format&fit=crop&q=80'
  }
};

export function inferKaenGreenCategory(name: string): string {
  const n = name.toLowerCase();

  if (n.includes('เห็ด') || n.includes('mushroom')) {
    return 'เห็ดสด';
  }
  if (
    n.includes('tomato') ||
    n.includes('มะเขือเทศ') ||
    n.includes('solarino') ||
    n.includes('asparagus') ||
    n.includes('หน่อไม้')
  ) {
    return 'มะเขือเทศ & หน่อไม้ฝรั่ง';
  }
  if (
    n.includes('lettuce') ||
    n.includes('batavia') ||
    n.includes('spinach') ||
    n.includes('kale') ||
    n.includes('swiss chard') ||
    n.includes('bok choy') ||
    n.includes('บ็อคฉ่อย') ||
    n.includes('chinese broccoli') ||
    n.includes('broccolini') ||
    n.includes('watercrase') ||
    n.includes('sunflower sprouts') ||
    n.includes('โต๊วเหมี่ยว') ||
    n.includes('เซอลารี่') ||
    n.includes('กะหล่ำ') ||
    n.includes('กวางตุ้ง')
  ) {
    return 'ผักสลัด / ผักใบยุโรป';
  }
  if (
    n.includes('pepper') ||
    n.includes('capsicum') ||
    n.includes('chili') ||
    n.includes('พริก') ||
    n.includes('corn') ||
    n.includes('hokido') ||
    n.includes('ข้าวโพด')
  ) {
    return 'พริก & ข้าวโพด';
  }
  if (
    n.includes('zucchini') ||
    n.includes('cucumber') ||
    n.includes('แตง') ||
    n.includes('squash') ||
    n.includes('kabocha') ||
    n.includes('ฟัก') ||
    n.includes('carrot') ||
    n.includes('แครอท') ||
    n.includes('radish') ||
    n.includes('หัวไชเท้า') ||
    n.includes('beetroot') ||
    n.includes('มะระ') ||
    n.includes('บวบ') ||
    n.includes('มะละกอ')
  ) {
    return 'แตง ฟัก & ผักหัว';
  }
  if (
    n.includes('basil') ||
    n.includes('โหระพา') ||
    n.includes('shiso') ||
    n.includes('perilla') ||
    n.includes('rosemary') ||
    n.includes('sorrel') ||
    n.includes('micro green') ||
    n.includes('mugwort') ||
    n.includes('kaffir') ||
    n.includes('time') ||
    n.includes('ดอกไม้กินได้') ||
    n.includes('กระชาย') ||
    n.includes('กระเทียม') ||
    n.includes('หอม') ||
    n.includes('ตะไคร้') ||
    n.includes('ข่า') ||
    n.includes('ขิง') ||
    n.includes('ผักชี') ||
    n.includes('ขึ้นฉ่าย') ||
    n.includes('สะระแหน่') ||
    n.includes('ใบชะพูล') ||
    n.includes('มะนาว') ||
    n.includes('เลม่อน')
  ) {
    return 'สมุนไพร & ไมโครกรีน';
  }

  return 'ผักพื้นบ้าน & ผักไทย';
}

export function normalizeUnitLabel(rawUnit: string, isByWeight: boolean): string {
  const cleaned = rawUnit.replace(/\s+/g, ' ').trim();
  if (!cleaned || cleaned === '-') {
    return isByWeight ? 'กก.' : 'แพ็ค';
  }

  const lower = cleaned.toLowerCase();
  if (lower === 'kg' || cleaned === 'กกละ' || lower === 'กิโลกรัม') {
    return 'กก.';
  }
  if (cleaned === 'แพ็คละ' || lower === 'pack') {
    return 'แพ็ค';
  }
  if (cleaned === 'กำละ' || cleaned === 'กำ') {
    return 'กำ';
  }
  if (cleaned === 'กล่องละ' || cleaned === 'กล่อง') {
    return 'กล่อง';
  }

  const gramMatch = cleaned.match(/^(\d+(?:\.\d+)?)\s*(g|กรัม)$/i);
  if (gramMatch) {
    return `แพ็ค (${gramMatch[1]}g)`;
  }

  const pieceMatch = cleaned.match(/^(\d+)\s*(piece|pieces|piecs|ชิ้น)$/i);
  if (pieceMatch) {
    return `แพ็ค (${pieceMatch[1]} ชิ้น)`;
  }

  const leafMatch = cleaned.match(/^(\d+)\s*leaf\/pack$/i);
  if (leafMatch) {
    return `แพ็ค (${leafMatch[1]} ใบ)`;
  }

  return cleaned.slice(0, 60);
}

function parseBool(value: string | undefined): boolean {
  return String(value || '').trim().toUpperCase() === 'TRUE';
}

function parseMoney(value: string | undefined): number | null {
  const raw = String(value || '').trim();
  if (!raw || raw === '-' || raw.startsWith('#')) return null;
  const normalized = raw.replace(/[฿,\s]/g, '');
  const num = Number(normalized);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.round(num * 100) / 100;
}

export function parseCsvRows(csvText: string): string[][] {
  const cleaned = csvText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    const next = cleaned[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field.trim());
        field = '';
      } else if (ch === '\r' && next === '\n') {
        row.push(field.trim());
        rows.push(row);
        row = [];
        field = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        row.push(field.trim());
        rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    rows.push(row);
  }

  return rows.filter(r => r.some(cell => cell.trim() !== ''));
}

export function normalizeGoogleSheetCsvUrl(inputUrl: string): string {
  const trimmed = inputUrl.trim();
  if (!trimmed) return '';

  // Already a relative path or direct CSV download link
  if (trimmed.startsWith('/') || trimmed.includes('format=csv') || trimmed.includes('output=csv')) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);

    // Handle published Google Sheets URLs: .../d/e/{PUB_ID}/pubhtml
    if (parsed.hostname.includes('docs.google.com') && parsed.pathname.includes('/pubhtml')) {
      const gid = parsed.searchParams.get('gid') || parsed.hash.replace(/^#gid=/, '');
      const csvUrl = new URL(trimmed.replace('/pubhtml', '/pub'));
      csvUrl.searchParams.set('output', 'csv');
      if (gid && /^\d+$/.test(gid)) {
        csvUrl.searchParams.set('gid', gid);
        csvUrl.searchParams.set('single', 'true');
      }
      csvUrl.hash = '';
      return csvUrl.toString();
    }

    // Handle standard Google Sheets URLs: .../spreadsheets/d/{ID}/edit#gid={GID}
    const sheetMatch = parsed.pathname.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
    if (parsed.hostname.includes('docs.google.com') && sheetMatch) {
      const sheetId = sheetMatch[1];
      const gidFromQuery = parsed.searchParams.get('gid');
      const gidFromHash = parsed.hash.match(/gid=(\d+)/)?.[1];
      const gid = gidFromQuery || gidFromHash;
      return `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv${
        gid ? `&gid=${gid}` : ''
      }`;
    }
  } catch {
    return trimmed;
  }

  return trimmed;
}

export function parseKaenGreenCsv(csvText: string): ParsedCatalogResult {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) {
    return {
      products: [],
      stats: { total: 0, active: 0, inactive: 0, withBarcode: 0, missingBarcode: 0 }
    };
  }

  const header = rows[0].map(h => h.toLowerCase());
  const findCol = (patterns: string[], fallbackIdx: number): number => {
    const idx = header.findIndex(col => patterns.some(p => col.includes(p)));
    return idx >= 0 ? idx : fallbackIdx;
  };

  const colSeq = findCol(['ลำดับ', 'no', 'index'], 0);
  const colName = findCol(['product', 'ชื่อสินค้า', 'รายการสินค้า', 'name'], 1);
  const colOutright = findCol(['ขายขาด'], 2);
  const colByWeight = findCol(['ชั่งกิโล', 'กิโลกรัม'], 3);
  const colByPack = findCol(['แบบแพ็ค'], 4);
  const colUnitWeight = findCol(['น้ำหนักต่อหน่วย', 'หน่วย', 'unit'], 5);
  const colCost = findCol(['ต้นทุน', 'cost'], 6);
  const colWholesale = findCol(['ราคาส่งห้าง', 'ราคาส่ง', 'wholesale'], 7);
  const colRetail = findCol(['ราคาขายปลีก', 'ราคาขาย', 'selling', 'price'], 8);
  const colYellowTag = findCol(['ป้ายเหลือง', 'yellow'], 9);
  const colMarginBaht = findCol(['ราคาขาย-ราคาส่ง'], 10);
  const colMarginPct = findCol(['%ส่วนต่าง', 'ส่วนต่าง'], 11);
  const colBarcode = findCol(['บาร์โค้ด', 'barcode', 'sku', 'รหัสสินค้า'], 12);
  const colCategory = header.findIndex(col => col.includes('หมวดหมู่') || col.includes('category'));

  const nowIso = new Date().toISOString();
  const products: Product[] = [];
  const usedIds = new Set<string>();
  let activeCount = 0;
  let inactiveCount = 0;
  let withBarcodeCount = 0;
  let missingBarcodeCount = 0;

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    const rawName = (row[colName] || '').replace(/\s+/g, ' ').trim();
    if (!rawName) {
      // Skip empty or summary footer rows (e.g. ",,,,,,,,,,,33.44%,,")
      continue;
    }

    const seqNum = Number.parseInt((row[colSeq] || '').trim(), 10);
    const seq = Number.isFinite(seqNum) && seqNum > 0 ? seqNum : products.length + 1;
    const seqPadded3 = String(seq).padStart(3, '0');
    const seqPadded4 = String(seq).padStart(4, '0');

    let docId = `kg-prod-${seqPadded3}`;
    while (usedIds.has(docId)) {
      docId = `kg-prod-${seqPadded3}-${usedIds.size + 1}`;
    }
    usedIds.add(docId);

    const isOutright = parseBool(row[colOutright]);
    const isByWeight = parseBool(row[colByWeight]);
    const isByPack = parseBool(row[colByPack]);
    const rawUnitWeight = (row[colUnitWeight] || '').trim();
    const costParsed = parseMoney(row[colCost]);
    const wholesaleParsed = parseMoney(row[colWholesale]);
    const retailParsed = parseMoney(row[colRetail]);
    const yellowParsed = parseMoney(row[colYellowTag]);
    const marginBahtRaw = (row[colMarginBaht] || '').trim();
    const marginPctRaw = (row[colMarginPct] || '').trim();
    const rawBarcode = (row[colBarcode] || '').replace(/\s+/g, '').trim();

    const hasRealBarcode = rawBarcode.length >= 4 && !rawBarcode.startsWith('#');
    if (hasRealBarcode) {
      withBarcodeCount++;
    } else {
      missingBarcodeCount++;
    }

    const costPrice = costParsed ?? 0;
    const wholesalePrice =
      wholesaleParsed !== null && wholesaleParsed > 0
        ? wholesaleParsed
        : costPrice > 0
        ? Math.round(costPrice * 1.1 * 100) / 100
        : 0;
    const retailPrice = retailParsed ?? 0;
    const sellingPrice =
      retailPrice > 0 ? retailPrice : wholesalePrice > 0 ? wholesalePrice : costPrice;

    const isActive = isOutright || costPrice > 0 || sellingPrice > 0;
    if (isActive) {
      activeCount++;
    } else {
      inactiveCount++;
    }

    const explicitCategory = colCategory >= 0 ? (row[colCategory] || '').trim() : '';
    const category = explicitCategory || inferKaenGreenCategory(rawName);
    const meta = CATEGORY_META[category] || CATEGORY_META['ผักพื้นบ้าน & ผักไทย'];
    const unit = normalizeUnitLabel(rawUnitWeight, isByWeight);

    const salesModes: string[] = [];
    if (isOutright) salesModes.push('ขายขาด');
    if (isByWeight) salesModes.push('ชั่งกิโลกรัม');
    if (isByPack) salesModes.push('แบบแพ็ค');

    const descParts: string[] = [`รายการ #${seq}`];
    if (!isActive) {
      descParts.push('สถานะ: ยังไม่เปิดจำหน่าย / รอกำหนดราคา');
    } else if (salesModes.length > 0) {
      descParts.push(`รูปแบบ: ${salesModes.join(', ')}`);
    }

    if (rawUnitWeight && rawUnitWeight !== '-') {
      descParts.push(`ขนาด: ${rawUnitWeight}`);
    }
    if (wholesalePrice > 0) {
      descParts.push(`ราคาส่งห้าง(+10%): ฿${wholesalePrice.toFixed(2)}`);
    }
    if (retailPrice === 0 && wholesalePrice > 0) {
      descParts.push('ราคาปลีก: รอกำหนด (อ้างอิงราคาส่งห้าง)');
    }
    if (yellowParsed !== null && yellowParsed > 0) {
      descParts.push(`ป้ายเหลือง: ฿${yellowParsed.toFixed(2)}`);
    }
    if (marginPctRaw && !marginPctRaw.startsWith('#')) {
      const marginBahtNum = parseMoney(marginBahtRaw);
      if (marginBahtNum !== null) {
        descParts.push(`ส่วนต่าง: ฿${marginBahtNum.toFixed(2)} (${marginPctRaw})`);
      } else {
        descParts.push(`ส่วนต่าง: ${marginPctRaw}`);
      }
    }
    if (!hasRealBarcode) {
      descParts.push('รอลงทะเบียนบาร์โค้ด');
    }

    products.push({
      id: docId,
      code: hasRealBarcode ? rawBarcode : `KG-${seqPadded4}`,
      qrCode: `KG-${seqPadded3}`,
      name: rawName,
      category,
      unit,
      costPrice,
      sellingPrice,
      quantity: isActive ? 20 : 0,
      minQuantity: isActive ? 5 : 0,
      location: meta.location,
      imageUrl: meta.imageUrl,
      description: descParts.join(' | ').slice(0, 1000),
      updatedAt: nowIso
    });
  }

  return {
    products,
    stats: {
      total: products.length,
      active: activeCount,
      inactive: inactiveCount,
      withBarcode: withBarcodeCount,
      missingBarcode: missingBarcodeCount
    }
  };
}

export const KAEN_GREEN_CATALOG_PARSED = parseKaenGreenCsv(KAEN_GREEN_CATALOG_CSV);
export const KAEN_GREEN_CATALOG_PRODUCTS: Product[] = KAEN_GREEN_CATALOG_PARSED.products;
