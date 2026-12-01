# OpenOrders API Contract (v1)

Base URL: `http://localhost:8080/api/v1`
All responses are JSON. Errors: `{ "error": "message" }` with non-2xx status.

Common list response envelope:
```json
{ "items": [...], "total": 42, "page": 1, "pageSize": 20 }
```

Query params for lists: `page` (default 1), `pageSize` (default 20, max 100).

---

## Health

### GET /health
```json
{ "status": "ok", "time": "2026-11-30T08:00:00Z" }
```

---

## Dashboard

### GET /stats/overview
Aggregated KPIs for the dashboard.
```json
{
  "totalOrders": 128,
  "openOrders": 17,
  "revenueTotal": 452190.50,
  "revenueToday": 12340.00,
  "ordersToday": 6,
  "pendingFulfillment": 9,
  "lowStockItems": 4,
  "activeChannels": 3,
  "totalProducts": 42,
  "orderStatusBreakdown": { "pending": 4, "paid": 9, "shipped": 3, "delivered": 1, "cancelled": 1 },
  "channelBreakdown": [
    { "channelId": "...", "channelCode": "shopee", "channelName": "Shopee Thailand", "orderCount": 12, "revenue": 23400.00 }
  ],
  "recentOrders": [ /* newest 8 orders, same shape as order objects */ ],
  "topProducts": [
    { "productId": "...", "sku": "TSH-BLK-M", "name": "T-Shirt Black M", "unitsSold": 12, "revenue": 5400.00 }
  ],
  "dailyRevenue": [
    { "date": "2026-11-24", "orders": 5, "revenue": 8200.00 }
  ]
}
```
`dailyRevenue` covers the last 14 days, ascending by date.

---

## Channels

A channel is a sales channel / marketplace integration (Shopee, Lazada, TikTok Shop, etc.).

Channel object:
```json
{
  "id": "uuid",
  "code": "shopee",
  "name": "Shopee Thailand",
  "platform": "shopee",
  "status": "active",
  "currency": "THB",
  "autoSync": true,
  "externalShopId": "shop-12345",
  "lastSyncAt": "2026-11-30T07:55:00Z",
  "createdAt": "2026-11-01T10:00:00Z",
  "updatedAt": "2026-11-30T07:55:00Z"
}
```

`platform` one of: `shopee` | `lazada` | `tiktok` | `shopify` | `line` | `offline` | `other`
`status` one of: `active` | `paused` | `error` | `disconnected`

### GET /channels
Optional query: `status`, `platform`, `q` (matches name or code).

### POST /channels
```json
{ "code": "shopee", "name": "Shopee Thailand", "platform": "shopee", "currency": "THB", "autoSync": true, "externalShopId": "shop-12345" }
```
`code` required and unique (case-insensitive). Returns 201 with the channel object.

### GET /channels/{id}
Returns the channel object.

### PATCH /channels/{id}
Any subset of the writable fields above (except `code`). Returns the updated channel.

### DELETE /channels/{id}
Deletes the channel and cascades its orders/listings. Returns 204.

### POST /channels/{id}/sync
Triggers a manual sync for the channel. Returns 200 with a sync summary:
```json
{ "channelId": "...", "status": "success", "importedOrders": 4, "syncedProducts": 12, "message": "Synced 4 new orders, 12 products" }
```
`status` one of: `success` | `partial` | `error`.

---

## Products

Product object:
```json
{
  "id": "uuid",
  "sku": "TSH-BLK-M",
  "name": "T-Shirt Black M",
  "description": "Cotton t-shirt",
  "category": "Apparel",
  "brand": "OpenOrders",
  "price": 450.00,
  "cost": 180.00,
  "status": "active",
  "images": ["https://..."],
  "attributes": { "color": "black", "size": "M" },
  "createdAt": "...",
  "updatedAt": "..."
}
```
`status` one of: `active` | `draft` | `archived`

### GET /products
Optional query: `q` (sku/name), `category`, `status`, `page`, `pageSize`.

### POST /products
```json
{ "sku": "TSH-BLK-M", "name": "T-Shirt Black M", "description": "...", "category": "Apparel", "brand": "OpenOrders", "price": 450, "cost": 180, "images": [], "attributes": {} }
```
`sku` required and unique. Returns 201.

### GET /products/{id}
### PATCH /products/{id}
Any subset of writable fields except `sku`.
### DELETE /products/{id}
Returns 204.

### GET /products/{id}/exists
Existence probe. Always `200`, never `404`:

```json
{ "exists": true }
```

One indexed lookup, no payload. The frontend calls it *before* the detail
page starts streaming, so a missing product can be answered with a real
`404` status while the loading skeleton is still shown.

### GET /products/{id}/listings
Channel listings for this product:
```json
{ "items": [ { "id": "uuid", "channelId": "...", "channelCode": "shopee", "externalProductId": "p-1", "externalSku": "TSH-BLK-M", "price": 450, "status": "active", "lastSyncedAt": "..." } ] }
```

---

## Orders

Order object:
```json
{
  "id": "uuid",
  "orderNo": "SO-2026-000123",
  "channelId": "uuid",
  "channelCode": "shopee",
  "channelName": "Shopee Thailand",
  "externalOrderId": "ext-98765",
  "status": "paid",
  "paymentStatus": "paid",
  "fulfillmentStatus": "unfulfilled",
  "customerName": "Somchai Wang",
  "customerEmail": "somchai@example.com",
  "customerPhone": "0812345678",
  "shippingAddress": { "line1": "12 Sukhumvit", "city": "Bangkok", "postalCode": "10110", "country": "TH" },
  "items": [
    { "id": "uuid", "productId": "uuid", "sku": "TSH-BLK-M", "name": "T-Shirt Black M", "quantity": 2, "unitPrice": 450, "discount": 50, "total": 850 }
  ],
  "subtotal": 900,
  "shippingFee": 50,
  "discount": 50,
  "grandTotal": 900,
  "currency": "THB",
  "note": "gift wrap please",
  "externalUrl": "https://shopee.co.th/orders/ext-98765",
  "orderedAt": "2026-11-30T06:00:00Z",
  "createdAt": "...",
  "updatedAt": "..."
}
```

`status` one of: `pending` | `paid` | `processing` | `shipped` | `delivered` | `cancelled` | `refunded`
`paymentStatus` one of: `unpaid` | `paid` | `refunded` | `failed`
`fulfillmentStatus` one of: `unfulfilled` | `picking` | `packed` | `shipped` | `delivered`

### GET /orders
Optional query: `status`, `channelId`, `paymentStatus`, `fulfillmentStatus`, `q` (orderNo / customer / sku), `from` / `to` (RFC3339 date on orderedAt), `page`, `pageSize`.
Default sort: `orderedAt DESC`.

### POST /orders
Creates a manual order.
```json
{
  "channelId": "uuid",
  "externalOrderId": "manual-1",
  "customerName": "...",
  "customerEmail": "...",
  "customerPhone": "...",
  "shippingAddress": { ... },
  "items": [ { "productId": "uuid", "sku": "TSH-BLK-M", "name": "T-Shirt Black M", "quantity": 2, "unitPrice": 450, "discount": 0 } ],
  "shippingFee": 50,
  "discount": 0,
  "note": "",
  "orderedAt": "2026-11-30T06:00:00Z"
}
```
Returns 201 with the created order. `items` must contain at least one entry. Totals are computed server-side from items plus `shippingFee` and `discount`; `grandTotal` is ignored if sent.

### GET /orders/{id}
Returns the order object with items.

### PATCH /orders/{id}
Updates mutable fields: `status`, `paymentStatus`, `fulfillmentStatus`, `customerName`, `customerEmail`, `customerPhone`, `shippingAddress`, `shippingFee`, `discount`, `note`.
Status changes are validated against the transition table below. Returns the updated order.

### GET /orders/{id}/exists
Existence probe. Always `200`, never `404`:

```json
{ "exists": true }
```

One indexed lookup, no payload. The frontend calls it *before* the detail
page starts streaming, so a missing order can be answered with a real `404`
status while the loading skeleton is still shown.

### POST /orders/{id}/cancel
Cancels the order and restores reserved stock. Returns the updated order.

### POST /orders/{id}/items
Appends a line item:
```json
{ "productId": "uuid", "sku": "TSH-BLK-M", "name": "T-Shirt Black M", "quantity": 1, "unitPrice": 450, "discount": 0 }
```
Returns the updated order.

### DELETE /orders/{id}/items/{itemId}
Removes a line item. Returns the updated order.

### GET /orders/{id}/timeline
Audit trail of status/payment changes:
```json
{ "items": [ { "id": "uuid", "field": "status", "fromValue": "paid", "toValue": "shipped", "note": "", "createdAt": "..." } ] }
```

### Status transition rules
```
pending    -> paid, processing, cancelled
paid       -> processing, shipped, cancelled, refunded
processing -> shipped, cancelled, refunded
shipped    -> delivered, refunded
delivered  -> refunded
cancelled  -> (terminal)
refunded   -> (terminal)
```
Any transition not listed above returns `400` with an explanatory message.

---

## Inventory

Inventory is tracked per product (aggregated across all locations for the MVP).

Inventory object:
```json
{
  "id": "uuid",
  "productId": "uuid",
  "sku": "TSH-BLK-M",
  "productName": "T-Shirt Black M",
  "onHand": 100,
  "reserved": 4,
  "available": 96,
  "lowStockThreshold": 10,
  "isLowStock": false,
  "location": "main-warehouse",
  "updatedAt": "..."
}
```

### GET /inventory
Optional query: `q` (sku/name), `lowStock` (`true` to only return low stock items), `page`, `pageSize`.

### GET /inventory/{productId}
Returns the inventory record for one product. Creates a zeroed record if none exists.

### POST /inventory/adjust
Manual stock adjustment:
```json
{ "productId": "uuid", "delta": 25, "reason": "restock", "note": "PO-1234 received" }
```
`delta` may be negative. Returns the updated inventory record.
`reason` one of: `restock` | `correction` | `damage` | `return` | `manual` | `other`

### GET /inventory/movements
Stock movement ledger:
```json
{ "items": [ { "id": "uuid", "productId": "uuid", "sku": "TSH-BLK-M", "delta": 25, "balanceAfter": 125, "reason": "restock", "note": "PO-1234 received", "orderId": null, "createdAt": "..." } ], "total": 12 }
```

---

## Sync log

### GET /sync-log
```json
{ "items": [ { "id": "uuid", "channelId": "...", "channelCode": "shopee", "status": "success", "importedOrders": 4, "syncedProducts": 12, "message": "...", "startedAt": "...", "finishedAt": "..." } ], "total": 20 }
```
Optional query: `channelId`, `page`, `pageSize`.

---

## Conventions

- Timestamps are RFC3339 UTC strings.
- Money values are JSON numbers with 2 decimal places (THB by default).
- IDs are UUIDv4 strings.
- All list endpoints support pagination; `total` is the unpaginated count.
- `404` when an ID does not exist, `409` on unique conflicts (duplicate sku / channel code).
