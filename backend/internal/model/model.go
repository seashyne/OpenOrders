package model

import (
	"encoding/json"
	"time"
)

// Money is a fixed-precision monetary amount rendered with 2 decimals.
type Money float64

// Address is a customer shipping address.
type Address struct {
	Line1      string `json:"line1"`
	Line2      string `json:"line2"`
	City       string `json:"city"`
	State      string `json:"state"`
	PostalCode string `json:"postalCode"`
	Country    string `json:"country"`
}

// Channel is a sales channel / marketplace.
type Channel struct {
	ID             string     `json:"id"`
	Code           string     `json:"code"`
	Name           string     `json:"name"`
	Platform       string     `json:"platform"`
	Status         string     `json:"status"`
	Currency       string     `json:"currency"`
	AutoSync       bool       `json:"autoSync"`
	ExternalShopID string     `json:"externalShopId"`
	LastSyncAt     *time.Time `json:"lastSyncAt"`
	CreatedAt      time.Time  `json:"createdAt"`
	UpdatedAt      time.Time  `json:"updatedAt"`
}

// Product is a catalog item.
type Product struct {
	ID          string          `json:"id"`
	SKU         string          `json:"sku"`
	Name        string          `json:"name"`
	Description string          `json:"description"`
	Category    string          `json:"category"`
	Brand       string          `json:"brand"`
	Price       Money           `json:"price"`
	Cost        Money           `json:"cost"`
	Status      string          `json:"status"`
	Images      []string        `json:"images"`
	Attributes  json.RawMessage `json:"attributes"`
	CreatedAt   time.Time       `json:"createdAt"`
	UpdatedAt   time.Time       `json:"updatedAt"`
}

// Listing links a product to a channel with channel-specific data.
type Listing struct {
	ID                string     `json:"id"`
	ChannelID         string     `json:"channelId"`
	ChannelCode       string     `json:"channelCode"`
	ProductID         string     `json:"productId"`
	ExternalProductID string     `json:"externalProductId"`
	ExternalSKU       string     `json:"externalSku"`
	Price             Money      `json:"price"`
	Status            string     `json:"status"`
	LastSyncedAt      *time.Time `json:"lastSyncedAt"`
}

// OrderItem is a single line on an order.
type OrderItem struct {
	ID        string `json:"id"`
	ProductID string `json:"productId"`
	SKU       string `json:"sku"`
	Name      string `json:"name"`
	Quantity  int    `json:"quantity"`
	UnitPrice Money  `json:"unitPrice"`
	Discount  Money  `json:"discount"`
	Total     Money  `json:"total"`
}

// Order is a customer order sourced from a channel.
type Order struct {
	ID                string          `json:"id"`
	OrderNo           string          `json:"orderNo"`
	ChannelID         string          `json:"channelId"`
	ChannelCode       string          `json:"channelCode"`
	ChannelName       string          `json:"channelName"`
	ExternalOrderID   string          `json:"externalOrderId"`
	Status            string          `json:"status"`
	PaymentStatus     string          `json:"paymentStatus"`
	FulfillmentStatus string          `json:"fulfillmentStatus"`
	CustomerName      string          `json:"customerName"`
	CustomerEmail     string          `json:"customerEmail"`
	CustomerPhone     string          `json:"customerPhone"`
	ShippingAddress   json.RawMessage `json:"shippingAddress"`
	Subtotal          Money           `json:"subtotal"`
	ShippingFee       Money           `json:"shippingFee"`
	Discount          Money           `json:"discount"`
	GrandTotal        Money           `json:"grandTotal"`
	Currency          string          `json:"currency"`
	Note              string          `json:"note"`
	ExternalURL       string          `json:"externalUrl"`
	OrderedAt         time.Time       `json:"orderedAt"`
	CreatedAt         time.Time       `json:"createdAt"`
	UpdatedAt         time.Time       `json:"updatedAt"`
	Items             []OrderItem     `json:"items"`
}

// OrderEvent is an audit entry for an order field change.
type OrderEvent struct {
	ID        string    `json:"id"`
	Field     string    `json:"field"`
	FromValue string    `json:"fromValue"`
	ToValue   string    `json:"toValue"`
	Note      string    `json:"note"`
	CreatedAt time.Time `json:"createdAt"`
}

// Inventory tracks stock for a product.
type Inventory struct {
	ID                string    `json:"id"`
	ProductID         string    `json:"productId"`
	SKU               string    `json:"sku"`
	ProductName       string    `json:"productName"`
	OnHand            int       `json:"onHand"`
	Reserved          int       `json:"reserved"`
	Available         int       `json:"available"`
	LowStockThreshold int       `json:"lowStockThreshold"`
	IsLowStock        bool      `json:"isLowStock"`
	Location          string    `json:"location"`
	UpdatedAt         time.Time `json:"updatedAt"`
}

// Movement is a stock movement ledger entry.
type Movement struct {
	ID           string    `json:"id"`
	ProductID    string    `json:"productId"`
	SKU          string    `json:"sku"`
	Delta        int       `json:"delta"`
	BalanceAfter int       `json:"balanceAfter"`
	Reason       string    `json:"reason"`
	Note         string    `json:"note"`
	OrderID      *string   `json:"orderId"`
	CreatedAt    time.Time `json:"createdAt"`
}

// SyncLog records a channel sync attempt.
type SyncLog struct {
	ID             string     `json:"id"`
	ChannelID      string     `json:"channelId"`
	ChannelCode    string     `json:"channelCode"`
	Status         string     `json:"status"`
	ImportedOrders int        `json:"importedOrders"`
	SyncedProducts int        `json:"syncedProducts"`
	Message        string     `json:"message"`
	StartedAt      time.Time  `json:"startedAt"`
	FinishedAt     *time.Time `json:"finishedAt"`
}

// DashboardStats is the aggregated KPI payload for the overview screen.
type DashboardStats struct {
	TotalOrders          int            `json:"totalOrders"`
	OpenOrders           int            `json:"openOrders"`
	RevenueTotal         Money          `json:"revenueTotal"`
	RevenueToday         Money          `json:"revenueToday"`
	OrdersToday          int            `json:"ordersToday"`
	PendingFulfillment   int            `json:"pendingFulfillment"`
	LowStockItems        int            `json:"lowStockItems"`
	ActiveChannels       int            `json:"activeChannels"`
	TotalProducts        int            `json:"totalProducts"`
	OrderStatusBreakdown map[string]int `json:"orderStatusBreakdown"`
	ChannelBreakdown     []ChannelStat  `json:"channelBreakdown"`
	RecentOrders         []Order        `json:"recentOrders"`
	TopProducts          []ProductStat  `json:"topProducts"`
	DailyRevenue         []DailyRevenue `json:"dailyRevenue"`
}

// ChannelStat is per-channel order/revenue aggregation.
type ChannelStat struct {
	ChannelID   string `json:"channelId"`
	ChannelCode string `json:"channelCode"`
	ChannelName string `json:"channelName"`
	OrderCount  int    `json:"orderCount"`
	Revenue     Money  `json:"revenue"`
}

// ProductStat is a per-product sales aggregation.
type ProductStat struct {
	ProductID string `json:"productId"`
	SKU       string `json:"sku"`
	Name      string `json:"name"`
	UnitsSold int    `json:"unitsSold"`
	Revenue   Money  `json:"revenue"`
}

// DailyRevenue is one day of the revenue trend.
type DailyRevenue struct {
	Date    string `json:"date"`
	Orders  int    `json:"orders"`
	Revenue Money  `json:"revenue"`
}

// Page is a paginated list envelope.
type Page[T any] struct {
	Items    []T `json:"items"`
	Total    int `json:"total"`
	Page     int `json:"page"`
	PageSize int `json:"pageSize"`
}

// Channel status values.
const (
	ChannelActive       = "active"
	ChannelPaused       = "paused"
	ChannelError        = "error"
	ChannelDisconnected = "disconnected"
)

// Product status values.
const (
	ProductActive   = "active"
	ProductDraft    = "draft"
	ProductArchived = "archived"
)

// Order status values.
const (
	StatusPending    = "pending"
	StatusPaid       = "paid"
	StatusProcessing = "processing"
	StatusShipped    = "shipped"
	StatusDelivered  = "delivered"
	StatusCancelled  = "cancelled"
	StatusRefunded   = "refunded"
)

// Payment status values.
const (
	PaymentUnpaid   = "unpaid"
	PaymentPaid     = "paid"
	PaymentRefunded = "refunded"
	PaymentFailed   = "failed"
)

// Fulfillment status values.
const (
	FulfillUnfulfilled = "unfulfilled"
	FulfillPicking     = "picking"
	FulfillPacked      = "packed"
	FulfillShipped     = "shipped"
	FulfillDelivered   = "delivered"
)

// statusTransitions defines the allowed order status moves.
var statusTransitions = map[string][]string{
	StatusPending:    {StatusPaid, StatusProcessing, StatusCancelled},
	StatusPaid:       {StatusProcessing, StatusShipped, StatusCancelled, StatusRefunded},
	StatusProcessing: {StatusShipped, StatusCancelled, StatusRefunded},
	StatusShipped:    {StatusDelivered, StatusRefunded},
	StatusDelivered:  {StatusRefunded},
	StatusCancelled:  {},
	StatusRefunded:   {},
}

// CanTransition reports whether from -> to is an allowed order status move.
func CanTransition(from, to string) bool {
	if from == to {
		return true
	}
	for _, allowed := range statusTransitions[from] {
		if allowed == to {
			return true
		}
	}
	return false
}

// AllowedTransitions lists the permitted next states for a status.
func AllowedTransitions(from string) []string {
	return statusTransitions[from]
}
