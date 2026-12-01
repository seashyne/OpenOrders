package httpapi

import (
	"context"
	"errors"
	"fmt"
	"math/rand"
	"net/http"
	"time"

	"openorders/internal/model"
	"openorders/internal/store"
)

// syncResult is the payload returned by a channel sync.
type syncResult struct {
	ChannelID      string `json:"channelId"`
	Status         string `json:"status"`
	ImportedOrders int    `json:"importedOrders"`
	SyncedProducts int    `json:"syncedProducts"`
	Message        string `json:"message"`
}

// syncChannelHandler triggers a channel sync.
//
// Marketplace APIs are not wired up in the MVP; the handler simulates a pull so the
// dashboard, sync log, and order pipeline can be exercised end to end.
func (s *Server) syncChannelHandler(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	channelID := r.PathValue("id")

	ch, err := s.store.GetChannel(ctx, channelID)
	if err != nil {
		s.handleStoreError(w, err, "get channel for sync")
		return
	}

	startedAt := time.Now().UTC()
	result := syncResult{ChannelID: channelID, Status: "success"}

	products, err := s.store.ListProducts(ctx, store.ProductFilter{Page: 1, PageSize: 100})
	if err != nil {
		s.handleStoreError(w, err, "list products for sync")
		return
	}

	// Refresh channel listings for every catalog product.
	for _, p := range products.Items {
		if err := s.store.UpsertListing(ctx, channelID, p.ID,
			fmt.Sprintf("%s-%s", ch.Code, p.SKU), p.SKU, p.Price); err != nil {
			s.log.Error("upsert listing", "error", err)
			result.Status = "partial"
			continue
		}
		result.SyncedProducts++
	}

	// Simulate importing a handful of new orders from the channel.
	imported, err := s.importSimulatedOrders(ctx, ch, products.Items)
	if err != nil {
		result.Status = "error"
		result.Message = err.Error()
	} else {
		result.ImportedOrders = imported
		result.Message = fmt.Sprintf("Synced %d new orders, %d products", imported, result.SyncedProducts)
	}

	if err := s.store.MarkChannelSynced(ctx, channelID, "active"); err != nil {
		s.log.Error("mark channel synced", "error", err)
	}
	if err := s.store.RecordSyncLog(ctx, model.SyncLog{
		ID:             newSyncID(),
		ChannelID:      channelID,
		Status:         result.Status,
		ImportedOrders: result.ImportedOrders,
		SyncedProducts: result.SyncedProducts,
		Message:        result.Message,
		StartedAt:      startedAt,
		FinishedAt:     ptrTime(time.Now().UTC()),
	}); err != nil {
		s.log.Error("record sync log", "error", err)
	}

	writeJSON(w, http.StatusOK, result)
}

// importSimulatedOrders creates a few orders that look like they came from the channel.
func (s *Server) importSimulatedOrders(ctx context.Context, ch model.Channel, products []model.Product) (int, error) {
	if len(products) == 0 {
		return 0, nil
	}
	count := rand.Intn(3) + 1 //nolint:gosec // simulation only, not security relevant
	imported := 0

	names := []string{"Somchai Wang", "Nattaporn Srisuk", "Anongchai P.", "Siriporn K.", "Preecha T."}
	cities := []string{"Bangkok", "Chiang Mai", "Phuket", "Khon Kaen", "Hat Yai"}

	for i := 0; i < count; i++ {
		product := products[rand.Intn(len(products))] //nolint:gosec // simulation only
		qty := rand.Intn(3) + 1                       //nolint:gosec // simulation only
		externalID := fmt.Sprintf("%s-EXT-%d-%d", ch.Code, time.Now().Unix(), i)

		exists, err := s.orderExists(ctx, ch.ID, externalID)
		if err != nil {
			return imported, err
		}
		if exists {
			continue
		}

		addr := fmt.Sprintf(`{"line1":"%d Market Rd","city":"%s","country":"TH"}`, rand.Intn(200)+1, cities[rand.Intn(len(cities))]) //nolint:gosec // simulation only
		_, err = s.store.CreateOrder(ctx, store.CreateOrderInput{
			ChannelID:       ch.ID,
			ExternalOrderID: externalID,
			CustomerName:    names[rand.Intn(len(names))],                //nolint:gosec // simulation only
			CustomerPhone:   fmt.Sprintf("08%09d", rand.Intn(999999999)), //nolint:gosec // simulation only
			ShippingAddress: []byte(addr),
			Items: []store.OrderItemInput{{
				ProductID: product.ID,
				SKU:       product.SKU,
				Name:      product.Name,
				Quantity:  qty,
				UnitPrice: product.Price,
			}},
			ShippingFee: 50,
		})
		if err != nil {
			if errors.Is(err, store.ErrConflict) {
				continue
			}
			return imported, fmt.Errorf("import order: %w", err)
		}
		imported++
	}
	return imported, nil
}

// orderExists reports whether an external order id already exists on a channel.
func (s *Server) orderExists(ctx context.Context, channelID, externalID string) (bool, error) {
	page, err := s.store.ListOrders(ctx, store.OrderFilter{
		ChannelID: channelID,
		Query:     externalID,
		Page:      1,
		PageSize:  1,
	})
	if err != nil {
		return false, err
	}
	return page.Total > 0, nil
}

// ptrTime returns a pointer to the given time.
func ptrTime(t time.Time) *time.Time { return &t }
