# OpenOrders

ระบบจัดการคำสั่งซื้อหลายช่องทาง (Multi-channel Order Management System) สำหรับร้านค้าออนไลน์ไทย — รวม Shopee, Lazada, TikTok Shop, Shopify

- **Backend** — Go 1.25 + pgx, PostgreSQL (มี embedded Postgres สำหรับ dev ในเครื่อง ไม่ต้องใช้ Docker)
- **Frontend** — Next.js 16 (App Router) + React 19 + TypeScript strict + Tailwind CSS v4

## โครงสร้าง

```
OpenOrders/
├── API.md                  # สัญญา API (authoritative — อ่านก่อนแก้ client)
├── backend/                # Go API server
│   ├── cmd/api/            #   server หลัก (พอร์ต 8080)
│   ├── cmd/devdb/          #   PostgreSQL แบบ embedded สำหรับ dev
│   ├── cmd/dbctl/          #   helper: reset / truncate / stats
│   └── internal/
│       ├── config/         #   อ่าน env vars
│       ├── db/             #   pool + migrations
│       ├── httpapi/        #   handlers และ routing
│       ├── model/          #   domain types
│       ├── seed/           #   ข้อมูลตัวอย่าง
│       └── store/          #   data access ต่อ resource
└── frontend/               # Next.js app (พอร์ต 3000)
    ├── app/                #   route segments (หน้า + loading states) — route group แยกหน้า dashboard
    │                       #   กับหน้ารายการ (orders/products) ออกจาก route ของ detail
    ├── components/         #   UI ประกอบ (filters, forms, shell)
    └── lib/                #   api.ts (typed fetch helpers), types.ts, format.ts
```

## เริ่มใช้งาน

### 1. Backend

```bash
cd backend

# เปิด PostgreSQL แบบ embedded (ครั้งแรกจะดาวน์โหลด binary ~118MB ไว้ใน backend/.devdata)
go run ./cmd/devdb

# เปิดอีกเทอร์มินัล
DATABASE_URL='postgres://openorders:openorders@localhost:5432/openorders?sslmode=disable' \
SEED_ON_START=true \
go run ./cmd/api
```

`SEED_ON_START=true` จะเติมข้อมูลตัวอย่าง (ช่องทาง 4, สินค้า 8, ออเดอร์ ~16) พร้อม inventory และ sync log

ตรวจสอบว่าทำงาน:

```bash
curl http://localhost:8080/api/v1/health
curl http://localhost:8080/api/v1/stats/overview
```

เครื่องมือช่วยดูข้อมูล:

```bash
go run ./cmd/dbctl stats     # จำนวนแถวในแต่ละตาราง
go run ./cmd/dbctl reset     # ล้าง schema (ต้อง seed ใหม่)
go run ./cmd/dbctl truncate  # ล้างข้อมูล เก็บ schema
```

### 2. Frontend

```bash
cd frontend
npm install
cp .env.example .env.local    # NEXT_PUBLIC_API_BASE_URL=http://localhost:8080/api/v1
npm run dev                   # http://localhost:3000
```

สำหรับ production build:

```bash
npm run lint
npm run build
npm run start
```

`next.config.ts` เซ็ต `allowedDevOrigins` เพื่อไม่ให้ dev server block request ไป `localhost:8080` และ rewrite `/api/v1/*` → backend เพื่อให้ mutation จาก browser ไม่ต้องพึ่ง CORS

## ตัวแปร environment

| ตัวแปร | ค่าเริ่มต้น | ใช้ทำอะไร |
|---|---|---|
| `PORT` | `8080` | พอร์ตของ Go API |
| `DATABASE_URL` | `postgres://openorders:openorders@localhost:5432/openorders?sslmode=disable` | connection string ของ PostgreSQL |
| `SEED_ON_START` | `false` | เติมข้อมูลตัวอย่างตอน start |
| `DEV_DB_PORT` | `5432` | พอร์ตของ embedded Postgres |
| `NEXT_PUBLIC_API_BASE_URL` | `http://localhost:8080/api/v1` | base URL ที่ frontend เรียก API |

## API ด่วน

ทุก endpoint คืน JSON และ error เป็น `{"error": "..."}`

| Method | Path | ทำอะไร |
|---|---|---|
| GET | `/api/v1/health` | health check |
| GET | `/api/v1/stats/overview` | KPI + revenue trend + breakdown |
| GET | `/api/v1/channels` | รายการช่องทาง |
| POST | `/api/v1/channels` | สร้างช่องทาง |
| PATCH | `/api/v1/channels/{id}` | แก้ไขช่องทาง |
| DELETE | `/api/v1/channels/{id}` | ลบช่องทาง |
| POST | `/api/v1/channels/{id}/sync` | ซิงก์ออเดอร์ + ลิสต์งสินค้า |
| GET | `/api/v1/products` | รายการสินค้า (filter: `q`, `category`, `status`) |
| POST | `/api/v1/products` | สร้างสินค้า |
| GET | `/api/v1/products/{id}` | รายละเอียดสินค้า |
| GET | `/api/v1/products/{id}/exists` | เช็คว่าสินค้ามีอยู่จริง (คำตอบเดียว ไม่ดึง payload) |
| GET | `/api/v1/products/{id}/listings` | การลงสินค้าในแต่ละช่องทาง |
| GET | `/api/v1/orders` | รายการออเดอร์ (filter + pagination) |
| POST | `/api/v1/orders` | สร้างออเดอร์ |
| GET | `/api/v1/orders/{id}` | รายละเอียดออเดอร์ |
| GET | `/api/v1/orders/{id}/exists` | เช็คว่าออเดอร์มีอยู่จริง (คำตอบเดียว ไม่ดึง payload) |
| PATCH | `/api/v1/orders/{id}` | แก้ status / payment / fulfillment |
| POST | `/api/v1/orders/{id}/cancel` | ยกเลิกออเดอร์ |
| POST | `/api/v1/orders/{id}/items` | เพิ่มรายการสินค้า |
| DELETE | `/api/v1/orders/{id}/items/{itemId}` | ลบรายการสินค้า |
| GET | `/api/v1/orders/{id}/timeline` | ประวัติการเปลี่ยนแปลง |
| GET | `/api/v1/inventory` | คลังสินค้า (filter: `q`, `lowStock`) |
| POST | `/api/v1/inventory/adjust` | ปรับยอด (delta บวก/ลบ) |
| GET | `/api/v1/sync-log` | ประวัติการซิงก์ |

รายละเอียดเต็ม: ดู [API.md](./API.md)

### กฎการเปลี่ยนสถานะออเดอร์

Backend ตรวจ transition ตามตารางนี้ การเปลี่ยนที่ไม่อยู่ในตารางจะได้ `400`

```
pending    -> paid, processing, cancelled
paid       -> processing, shipped, cancelled, refunded
processing -> shipped, cancelled, refunded
shipped    -> delivered, refunded
delivered  -> refunded
cancelled  -> (จบ)
refunded   -> (จบ)
```

## หมายเหตุ

- หน้า detail ของออเดอร์/สินค้าที่ไม่มีอยู่จริง ตอบ HTTP status `404` จริงแล้ว โดยยังคง UX ระหว่างโหลดไว้
  - กลไก: `notFound()` ต้องถูก throw **เหนือ** boundary ของ `loading.tsx` ถ้า throw ข้างใน boundary
    Next.js จะส่ง response head ด้วย `200` ไปแล้ว (soft 404) หน้า detail จึงย้ายการตรวจสอบไปไว้ใน
    `app/orders/[id]/layout.tsx` และ `app/products/[id]/layout.tsx` ซึ่งอยู่เหนือ `loading.tsx` ของ segment นั้น
  - layout ตรวจด้วย `GET /{resource}/{id}/exists` ซึ่งเป็นการ query แค่ PK (ไม่ดึง payload) จึงเร็วพอที่จะ
    ตอบก่อนเริ่ม stream ตัวข้อมูลจริงยังโหลดใต้ `loading.tsx` ตามเดิม → ผู้ใช้เห็น skeleton ทันที
  - `loading.tsx` ของหน้ารายการ (orders/products) ถูกย้ายเข้า route group `(list)` เพื่อไม่ให้ครอบคลุม
    route ของ detail ส่วน `app/loading.tsx` เดิมถูกย้ายไปไว้ที่ `app/(dashboard)/loading.tsx` เพราะถ้ามันอยู่ที่
    root ทุก route จะกลายเป็น soft 404 ทั้งหมด
  - Next.js จะ inject `<meta name="robots" content="noindex">` ให้หน้า 404 ของ detail อัตโนมัติ
- `backend/.devdata/` เก็บ binary ของ PostgreSQL (~118MB) ถูก exclude ใน `.gitignore` แล้ว
- หน้า `/orders/new` ใช้บันทึกออเดอร์ที่รับจากหน้าร้าน โทรศัพท์ หรือช่องทางที่ไม่ได้ซิงก์อัตโนมัติ
  - ปุ่ม "สร้างออเดอร์" อยู่บนหน้ารายการ `/orders` และลิงก์เข้าหน้า form โดยตรง
  - ฟอร์มเลือกสินค้าได้หลายรายการ ค้นหาจาก SKU หรือชื่อ ปรับจำนวน/ราคา/ส่วนลดรายบรรทัดได้
  - ยอดชำระคำนวณฝั่ง client แล้วส่งไปกับ `POST /api/v1/orders` เมื่อสำเร็จจะ redirect ไปหน้า detail
  - ถ้าข้อมูลที่ต้องการยังไม่ครบ (ยังไม่เลือกช่องทาง/สินค้า หรือไม่ได้กรอกชื่อลูกค้า) ฟอร์มจะแจ้งเตือน
    และไม่ยิง request ออกไป
