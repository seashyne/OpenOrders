package seed

import (
	"context"
	"encoding/json"
	"fmt"
	"math/rand"
	"time"

	"openorders/internal/model"
	"openorders/internal/store"
)

// Run populates the database with demo channels, products, inventory and orders.
//
// It is a no-op when the database already contains channels.
func Run(ctx context.Context, st *store.Store) error {
	existing, err := st.ListChannels(ctx, store.ChannelFilter{Page: 1, PageSize: 1})
	if err != nil {
		return fmt.Errorf("check existing channels: %w", err)
	}
	if existing.Total > 0 {
		return nil
	}

	channels, err := seedChannels(ctx, st)
	if err != nil {
		return err
	}
	products, err := seedProducts(ctx, st)
	if err != nil {
		return err
	}
	if err := seedInventory(ctx, st, products); err != nil {
		return err
	}
	if err := seedOrders(ctx, st, channels, products); err != nil {
		return err
	}
	return nil
}

// seedChannels creates the demo sales channels.
func seedChannels(ctx context.Context, st *store.Store) ([]string, error) {
	defs := []store.CreateChannelInput{
		{Code: "shopee", Name: "Shopee Thailand", Platform: "shopee", Status: "active", Currency: "THB", AutoSync: true, ExternalShopID: "shop-88231"},
		{Code: "lazada", Name: "Lazada Thailand", Platform: "lazada", Status: "active", Currency: "THB", AutoSync: true, ExternalShopID: "shop-51190"},
		{Code: "tiktok", Name: "TikTok Shop", Platform: "tiktok", Status: "active", Currency: "THB", AutoSync: false},
		{Code: "ownshop", Name: "Own Web Store", Platform: "shopify", Status: "active", Currency: "THB", AutoSync: false},
	}
	ids := []string{}
	for _, d := range defs {
		ch, err := st.CreateChannel(ctx, d)
		if err != nil {
			return nil, fmt.Errorf("seed channel %s: %w", d.Code, err)
		}
		ids = append(ids, ch.ID)
	}
	return ids, nil
}

// seededProduct describes a demo catalog item.
type seededProduct struct {
	sku      string
	name     string
	category string
	brand    string
	price    float64
	cost     float64
	stock    int
	attrs    map[string]string
}

// seedProducts creates the demo catalog.
func seedProducts(ctx context.Context, st *store.Store) ([]string, error) {
	defs := []seededProduct{
		{"TSH-BLK-M", "T-Shirt Black M", "Apparel", "OpenOrders", 450, 180, 120, map[string]string{"color": "black", "size": "M"}},
		{"TSH-WHT-L", "T-Shirt White L", "Apparel", "OpenOrders", 450, 180, 85, map[string]string{"color": "white", "size": "L"}},
		{"CAP-NVY-OS", "Cap Navy One Size", "Accessories", "OpenOrders", 290, 95, 8, map[string]string{"color": "navy"}},
		{"MUG-WHT-1", "Mug White 350ml", "Home", "OpenOrders", 220, 70, 200, map[string]string{"color": "white"}},
		{"STK-NVY-A5", "Sticker Pack Navy A5", "Accessories", "OpenOrders", 120, 25, 6, map[string]string{"color": "navy"}},
		{"TOTE-NAT-L", "Tote Bag Natural L", "Accessories", "OpenOrders", 380, 140, 45, map[string]string{"color": "natural", "size": "L"}},
		{"HOOD-GRY-M", "Hoodie Grey M", "Apparel", "OpenOrders", 890, 320, 22, map[string]string{"color": "grey", "size": "M"}},
		{"SOCK-BLK-OS", "Socks Black One Size", "Apparel", "OpenOrders", 180, 55, 7, map[string]string{"color": "black"}},
	}

	ids := []string{}
	for _, d := range defs {
		attrs, err := json.Marshal(d.attrs)
		if err != nil {
			return nil, fmt.Errorf("marshal attributes: %w", err)
		}
		p, err := st.CreateProduct(ctx, store.CreateProductInput{
			SKU:        d.sku,
			Name:       d.name,
			Category:   d.category,
			Brand:      d.brand,
			Price:      model.Money(d.price),
			Cost:       model.Money(d.cost),
			Status:     "active",
			Attributes: attrs,
		})
		if err != nil {
			return nil, fmt.Errorf("seed product %s: %w", d.sku, err)
		}
		ids = append(ids, p.ID)
	}
	return ids, nil
}

// seedInventory sets starting stock levels for each product.
func seedInventory(ctx context.Context, st *store.Store, productIDs []string) error {
	levels := []int{120, 85, 8, 200, 6, 45, 22, 7}
	for i, id := range productIDs {
		if i >= len(levels) {
			break
		}
		if _, err := st.AdjustInventory(ctx, store.AdjustInventoryInput{
			ProductID: id,
			Delta:     levels[i],
			Reason:    "restock",
			Note:      "Initial stock",
		}); err != nil {
			return fmt.Errorf("seed inventory: %w", err)
		}
	}
	return nil
}

// seedOrders creates a spread of demo orders across channels and statuses.
func seedOrders(ctx context.Context, st *store.Store, channelIDs, productIDs []string) error {
	names := []string{"Somchai Wang", "Nattaporn Srisuk", "Anongchai Ph.", "Siriporn K.", "Preecha T.", "Wanida L.", "Kittisak R.", "Mallika J."}
	cities := []string{"Bangkok", "Chiang Mai", "Phuket", "Khon Kaen", "Hat Yai", "Pattaya"}

	type orderSpec struct {
		status      string
		payment     string
		fulfillment string
		daysAgo     int
	}
	specs := []orderSpec{
		{"delivered", "paid", "delivered", 13},
		{"delivered", "paid", "delivered", 12},
		{"delivered", "paid", "delivered", 11},
		{"delivered", "paid", "delivered", 10},
		{"shipped", "paid", "shipped", 6},
		{"shipped", "paid", "shipped", 4},
		{"shipped", "paid", "shipped", 3},
		{"processing", "paid", "packed", 2},
		{"processing", "paid", "picking", 2},
		{"processing", "paid", "picking", 1},
		{"paid", "paid", "unfulfilled", 1},
		{"paid", "paid", "unfulfilled", 1},
		{"paid", "paid", "unfulfilled", 0},
		{"pending", "unpaid", "unfulfilled", 0},
		{"pending", "unpaid", "unfulfilled", 0},
		{"cancelled", "unpaid", "unfulfilled", 4},
	}

	for i, spec := range specs {
		channelID := channelIDs[i%len(channelIDs)]
		productID := productIDs[(i*3)%len(productIDs)]
		product, err := st.GetProduct(ctx, productID)
		if err != nil {
			return fmt.Errorf("seed order product: %w", err)
		}

		qty := (i % 3) + 1
		orderedAt := time.Now().UTC().Add(-time.Duration(spec.daysAgo) * 24 * time.Hour).
			Add(-time.Duration(rand.Intn(12)) * time.Hour) //nolint:gosec // demo data only

		addr, _ := json.Marshal(map[string]string{
			"line1":      fmt.Sprintf("%d Market Rd", (i*7)%180+1),
			"city":       cities[i%len(cities)],
			"postalCode": fmt.Sprintf("%05d", 10100+i*13),
			"country":    "TH",
		})

		externalID := fmt.Sprintf("seed-%s-%03d", channelID[:8], i)
		o, err := st.CreateOrder(ctx, store.CreateOrderInput{
			ChannelID:       channelID,
			ExternalOrderID: externalID,
			CustomerName:    names[i%len(names)],
			CustomerEmail:   fmt.Sprintf("customer%d@example.com", i+1),
			CustomerPhone:   fmt.Sprintf("08%09d", 100000000+i*7919),
			ShippingAddress: addr,
			Items: []store.OrderItemInput{{
				ProductID: product.ID,
				SKU:       product.SKU,
				Name:      product.Name,
				Quantity:  qty,
				UnitPrice: product.Price,
			}},
			ShippingFee: 50,
			OrderedAt:   &orderedAt,
		})
		if err != nil {
			return fmt.Errorf("seed order: %w", err)
		}

		if spec.status != "pending" {
			if err := applyStatusPath(ctx, st, o.ID, spec.status, spec.payment, spec.fulfillment); err != nil {
				return fmt.Errorf("seed order status: %w", err)
			}
		}
	}
	return nil
}

// statusPath maps a target status to the ordered transitions required to reach it.
var statusPath = map[string][]string{
	model.StatusPaid:       {model.StatusPaid},
	model.StatusProcessing: {model.StatusPaid, model.StatusProcessing},
	model.StatusShipped:    {model.StatusPaid, model.StatusProcessing, model.StatusShipped},
	model.StatusDelivered:  {model.StatusPaid, model.StatusProcessing, model.StatusShipped, model.StatusDelivered},
	model.StatusCancelled:  {model.StatusCancelled},
	model.StatusRefunded:   {model.StatusPaid, model.StatusProcessing, model.StatusRefunded},
}

// applyStatusPath walks an order through the allowed transitions to reach the target status.
func applyStatusPath(ctx context.Context, st *store.Store, orderID, target, payment, fulfillment string) error {
	path, ok := statusPath[target]
	if !ok {
		return fmt.Errorf("unknown target status %q", target)
	}
	for _, step := range path {
		in := store.UpdateOrderInput{Status: &step}
		if step == target {
			// Apply the payment and fulfillment state along with the final step.
			if payment != "" {
				in.PaymentStatus = &payment
			}
			if fulfillment != "" {
				in.FulfillmentStatus = &fulfillment
			}
		}
		if _, err := st.UpdateOrder(ctx, orderID, in); err != nil {
			return err
		}
	}
	return nil
}
