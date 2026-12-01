-- OpenOrders schema
CREATE TABLE IF NOT EXISTS channels (
    id              UUID PRIMARY KEY,
    code            TEXT NOT NULL,
    name            TEXT NOT NULL,
    platform        TEXT NOT NULL DEFAULT 'other',
    status          TEXT NOT NULL DEFAULT 'active',
    currency        TEXT NOT NULL DEFAULT 'THB',
    auto_sync       BOOLEAN NOT NULL DEFAULT TRUE,
    external_shop_id TEXT,
    last_sync_at    TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_channels_code ON channels (lower(code));

CREATE TABLE IF NOT EXISTS products (
    id           UUID PRIMARY KEY,
    sku          TEXT NOT NULL,
    name         TEXT NOT NULL,
    description  TEXT NOT NULL DEFAULT '',
    category     TEXT NOT NULL DEFAULT '',
    brand        TEXT NOT NULL DEFAULT '',
    price        NUMERIC(14,2) NOT NULL DEFAULT 0,
    cost         NUMERIC(14,2) NOT NULL DEFAULT 0,
    status       TEXT NOT NULL DEFAULT 'active',
    images       JSONB NOT NULL DEFAULT '[]'::jsonb,
    attributes   JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_products_sku ON products (lower(sku));
CREATE INDEX IF NOT EXISTS idx_products_category ON products (category);

CREATE TABLE IF NOT EXISTS channel_listings (
    id                 UUID PRIMARY KEY,
    channel_id         UUID NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
    product_id         UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    external_product_id TEXT,
    external_sku       TEXT,
    price              NUMERIC(14,2) NOT NULL DEFAULT 0,
    status             TEXT NOT NULL DEFAULT 'active',
    last_synced_at     TIMESTAMPTZ,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (channel_id, product_id)
);

CREATE TABLE IF NOT EXISTS customers (
    id          UUID PRIMARY KEY,
    channel_id  UUID REFERENCES channels(id) ON DELETE SET NULL,
    external_id TEXT,
    name        TEXT NOT NULL DEFAULT '',
    email       TEXT NOT NULL DEFAULT '',
    phone       TEXT NOT NULL DEFAULT '',
    address     JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_customers_channel ON customers (channel_id);

CREATE TABLE IF NOT EXISTS orders (
    id                UUID PRIMARY KEY,
    order_no          TEXT NOT NULL,
    channel_id        UUID NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
    customer_id       UUID REFERENCES customers(id) ON DELETE SET NULL,
    external_order_id TEXT,
    status            TEXT NOT NULL DEFAULT 'pending',
    payment_status    TEXT NOT NULL DEFAULT 'unpaid',
    fulfillment_status TEXT NOT NULL DEFAULT 'unfulfilled',
    customer_name     TEXT NOT NULL DEFAULT '',
    customer_email    TEXT NOT NULL DEFAULT '',
    customer_phone    TEXT NOT NULL DEFAULT '',
    shipping_address  JSONB NOT NULL DEFAULT '{}'::jsonb,
    subtotal          NUMERIC(14,2) NOT NULL DEFAULT 0,
    shipping_fee      NUMERIC(14,2) NOT NULL DEFAULT 0,
    discount          NUMERIC(14,2) NOT NULL DEFAULT 0,
    grand_total       NUMERIC(14,2) NOT NULL DEFAULT 0,
    currency          TEXT NOT NULL DEFAULT 'THB',
    note              TEXT NOT NULL DEFAULT '',
    external_url      TEXT NOT NULL DEFAULT '',
    ordered_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (channel_id, external_order_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_order_no ON orders (order_no);
CREATE INDEX IF NOT EXISTS idx_orders_channel ON orders (channel_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders (status);
CREATE INDEX IF NOT EXISTS idx_orders_ordered_at ON orders (ordered_at DESC);

CREATE TABLE IF NOT EXISTS order_items (
    id          UUID PRIMARY KEY,
    order_id    UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id  UUID REFERENCES products(id) ON DELETE SET NULL,
    sku         TEXT NOT NULL DEFAULT '',
    name        TEXT NOT NULL DEFAULT '',
    quantity    INT NOT NULL DEFAULT 1,
    unit_price  NUMERIC(14,2) NOT NULL DEFAULT 0,
    discount    NUMERIC(14,2) NOT NULL DEFAULT 0,
    total       NUMERIC(14,2) NOT NULL DEFAULT 0,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items (order_id);
CREATE INDEX IF NOT EXISTS idx_order_items_product ON order_items (product_id);

CREATE TABLE IF NOT EXISTS inventories (
    id                 UUID PRIMARY KEY,
    product_id         UUID NOT NULL UNIQUE REFERENCES products(id) ON DELETE CASCADE,
    on_hand            INT NOT NULL DEFAULT 0,
    reserved           INT NOT NULL DEFAULT 0,
    low_stock_threshold INT NOT NULL DEFAULT 10,
    location           TEXT NOT NULL DEFAULT 'main-warehouse',
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS stock_movements (
    id            UUID PRIMARY KEY,
    product_id    UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    delta         INT NOT NULL,
    balance_after INT NOT NULL,
    reason        TEXT NOT NULL DEFAULT 'manual',
    note          TEXT NOT NULL DEFAULT '',
    order_id      UUID REFERENCES orders(id) ON DELETE SET NULL,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_stock_movements_product ON stock_movements (product_id, created_at DESC);

CREATE TABLE IF NOT EXISTS order_events (
    id         UUID PRIMARY KEY,
    order_id   UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    field      TEXT NOT NULL,
    from_value TEXT NOT NULL DEFAULT '',
    to_value   TEXT NOT NULL DEFAULT '',
    note       TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_order_events_order ON order_events (order_id, created_at DESC);

CREATE TABLE IF NOT EXISTS sync_logs (
    id             UUID PRIMARY KEY,
    channel_id     UUID NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
    status         TEXT NOT NULL DEFAULT 'success',
    imported_orders INT NOT NULL DEFAULT 0,
    synced_products INT NOT NULL DEFAULT 0,
    message        TEXT NOT NULL DEFAULT '',
    started_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    finished_at    TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_sync_logs_channel ON sync_logs (channel_id, started_at DESC);

CREATE TABLE IF NOT EXISTS order_counters (
    day   DATE PRIMARY KEY,
    count INT NOT NULL DEFAULT 0
);
