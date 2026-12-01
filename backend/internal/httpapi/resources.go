package httpapi

import (
	"encoding/json"
	"net/http"
	"strings"

	"openorders/internal/model"
	"openorders/internal/store"
)

// Routes builds the HTTP handler for the whole API.
func (s *Server) Routes() http.Handler {
	mux := http.NewServeMux()

	mux.HandleFunc("GET /api/v1/health", s.healthHandler)
	mux.HandleFunc("GET /api/v1/stats/overview", s.overviewHandler)

	// Channels
	mux.HandleFunc("GET /api/v1/channels", s.listChannelsHandler)
	mux.HandleFunc("POST /api/v1/channels", s.createChannelHandler)
	mux.HandleFunc("GET /api/v1/channels/{id}", s.getChannelHandler)
	mux.HandleFunc("PATCH /api/v1/channels/{id}", s.updateChannelHandler)
	mux.HandleFunc("DELETE /api/v1/channels/{id}", s.deleteChannelHandler)
	mux.HandleFunc("POST /api/v1/channels/{id}/sync", s.syncChannelHandler)

	// Products
	mux.HandleFunc("GET /api/v1/products", s.listProductsHandler)
	mux.HandleFunc("POST /api/v1/products", s.createProductHandler)
	mux.HandleFunc("GET /api/v1/products/{id}", s.getProductHandler)
	mux.HandleFunc("GET /api/v1/products/{id}/exists", s.productExistsHandler)
	mux.HandleFunc("PATCH /api/v1/products/{id}", s.updateProductHandler)
	mux.HandleFunc("DELETE /api/v1/products/{id}", s.deleteProductHandler)
	mux.HandleFunc("GET /api/v1/products/{id}/listings", s.listListingsHandler)

	// Orders
	mux.HandleFunc("GET /api/v1/orders", s.listOrdersHandler)
	mux.HandleFunc("POST /api/v1/orders", s.createOrderHandler)
	mux.HandleFunc("GET /api/v1/orders/{id}", s.getOrderHandler)
	mux.HandleFunc("GET /api/v1/orders/{id}/exists", s.orderExistsHandler)
	mux.HandleFunc("PATCH /api/v1/orders/{id}", s.updateOrderHandler)
	mux.HandleFunc("POST /api/v1/orders/{id}/cancel", s.cancelOrderHandler)
	mux.HandleFunc("POST /api/v1/orders/{id}/items", s.addOrderItemHandler)
	mux.HandleFunc("DELETE /api/v1/orders/{id}/items/{itemId}", s.removeOrderItemHandler)
	mux.HandleFunc("GET /api/v1/orders/{id}/timeline", s.orderTimelineHandler)

	// Inventory
	mux.HandleFunc("GET /api/v1/inventory", s.listInventoryHandler)
	mux.HandleFunc("GET /api/v1/inventory/movements", s.listMovementsHandler)
	mux.HandleFunc("POST /api/v1/inventory/adjust", s.adjustInventoryHandler)
	mux.HandleFunc("GET /api/v1/inventory/{productId}", s.getInventoryHandler)

	// Sync log
	mux.HandleFunc("GET /api/v1/sync-log", s.listSyncLogsHandler)

	return loggingMiddleware(s.log, mux)
}

// overviewHandler serves the dashboard KPI payload.
func (s *Server) overviewHandler(w http.ResponseWriter, r *http.Request) {
	stats, err := s.store.Overview(r.Context())
	if err != nil {
		s.handleStoreError(w, err, "overview")
		return
	}
	writeJSON(w, http.StatusOK, stats)
}

// listChannelsHandler returns a page of channels.
func (s *Server) listChannelsHandler(w http.ResponseWriter, r *http.Request) {
	page, size := pagination(r)
	res, err := s.store.ListChannels(r.Context(), store.ChannelFilter{
		Status:   strQuery(r, "status"),
		Platform: strQuery(r, "platform"),
		Query:    strQuery(r, "q"),
		Page:     page,
		PageSize: size,
	})
	if err != nil {
		s.handleStoreError(w, err, "list channels")
		return
	}
	writeJSON(w, http.StatusOK, res)
}

// channelRequest is the create channel payload.
type channelRequest struct {
	Code           string `json:"code"`
	Name           string `json:"name"`
	Platform       string `json:"platform"`
	Status         string `json:"status"`
	Currency       string `json:"currency"`
	AutoSync       *bool  `json:"autoSync"`
	ExternalShopID string `json:"externalShopId"`
}

// createChannelHandler creates a channel.
func (s *Server) createChannelHandler(w http.ResponseWriter, r *http.Request) {
	var req channelRequest
	if err := decodeJSONBody(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if strings.TrimSpace(req.Code) == "" {
		writeError(w, http.StatusBadRequest, "code is required")
		return
	}
	if strings.TrimSpace(req.Name) == "" {
		writeError(w, http.StatusBadRequest, "name is required")
		return
	}
	autoSync := true
	if req.AutoSync != nil {
		autoSync = *req.AutoSync
	}
	platform := req.Platform
	if platform == "" {
		platform = "other"
	}
	status := req.Status
	if status == "" {
		status = model.ChannelActive
	}
	currency := req.Currency
	if currency == "" {
		currency = "THB"
	}

	ch, err := s.store.CreateChannel(r.Context(), store.CreateChannelInput{
		Code:           strings.TrimSpace(req.Code),
		Name:           strings.TrimSpace(req.Name),
		Platform:       platform,
		Status:         status,
		Currency:       currency,
		AutoSync:       autoSync,
		ExternalShopID: req.ExternalShopID,
	})
	if err != nil {
		s.handleStoreError(w, err, "create channel")
		return
	}
	writeJSON(w, http.StatusCreated, ch)
}

// getChannelHandler returns one channel.
func (s *Server) getChannelHandler(w http.ResponseWriter, r *http.Request) {
	ch, err := s.store.GetChannel(r.Context(), r.PathValue("id"))
	if err != nil {
		s.handleStoreError(w, err, "get channel")
		return
	}
	writeJSON(w, http.StatusOK, ch)
}

// updateChannelHandler applies a partial channel update.
func (s *Server) updateChannelHandler(w http.ResponseWriter, r *http.Request) {
	var req channelRequest
	if err := decodeJSONBody(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	in := store.UpdateChannelInput{}
	if req.Name != "" {
		in.Name = &req.Name
	}
	if req.Platform != "" {
		in.Platform = &req.Platform
	}
	if req.Status != "" {
		in.Status = &req.Status
	}
	if req.Currency != "" {
		in.Currency = &req.Currency
	}
	if req.AutoSync != nil {
		in.AutoSync = req.AutoSync
	}
	if req.ExternalShopID != "" {
		in.ExternalShopID = &req.ExternalShopID
	}

	ch, err := s.store.UpdateChannel(r.Context(), r.PathValue("id"), in)
	if err != nil {
		s.handleStoreError(w, err, "update channel")
		return
	}
	writeJSON(w, http.StatusOK, ch)
}

// deleteChannelHandler removes a channel.
func (s *Server) deleteChannelHandler(w http.ResponseWriter, r *http.Request) {
	if err := s.store.DeleteChannel(r.Context(), r.PathValue("id")); err != nil {
		s.handleStoreError(w, err, "delete channel")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// listProductsHandler returns a page of products.
func (s *Server) listProductsHandler(w http.ResponseWriter, r *http.Request) {
	page, size := pagination(r)
	res, err := s.store.ListProducts(r.Context(), store.ProductFilter{
		Query:    strQuery(r, "q"),
		Category: strQuery(r, "category"),
		Status:   strQuery(r, "status"),
		Page:     page,
		PageSize: size,
	})
	if err != nil {
		s.handleStoreError(w, err, "list products")
		return
	}
	writeJSON(w, http.StatusOK, res)
}

// productRequest is the create/update product payload.
type productRequest struct {
	SKU         string          `json:"sku"`
	Name        string          `json:"name"`
	Description string          `json:"description"`
	Category    string          `json:"category"`
	Brand       string          `json:"brand"`
	Price       *model.Money    `json:"price"`
	Cost        *model.Money    `json:"cost"`
	Status      string          `json:"status"`
	Images      []string        `json:"images"`
	Attributes  json.RawMessage `json:"attributes"`
}

// createProductHandler creates a product.
func (s *Server) createProductHandler(w http.ResponseWriter, r *http.Request) {
	var req productRequest
	if err := decodeJSONBody(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if strings.TrimSpace(req.SKU) == "" {
		writeError(w, http.StatusBadRequest, "sku is required")
		return
	}
	if strings.TrimSpace(req.Name) == "" {
		writeError(w, http.StatusBadRequest, "name is required")
		return
	}
	status := req.Status
	if status == "" {
		status = model.ChannelActive
	}
	var price, cost model.Money
	if req.Price != nil {
		price = *req.Price
	}
	if req.Cost != nil {
		cost = *req.Cost
	}

	p, err := s.store.CreateProduct(r.Context(), store.CreateProductInput{
		SKU:         strings.TrimSpace(req.SKU),
		Name:        strings.TrimSpace(req.Name),
		Description: req.Description,
		Category:    req.Category,
		Brand:       req.Brand,
		Price:       price,
		Cost:        cost,
		Status:      status,
		Images:      req.Images,
		Attributes:  req.Attributes,
	})
	if err != nil {
		s.handleStoreError(w, err, "create product")
		return
	}
	writeJSON(w, http.StatusCreated, p)
}

// getProductHandler returns one product.
func (s *Server) getProductHandler(w http.ResponseWriter, r *http.Request) {
	p, err := s.store.GetProduct(r.Context(), r.PathValue("id"))
	if err != nil {
		s.handleStoreError(w, err, "get product")
		return
	}
	writeJSON(w, http.StatusOK, p)
}

// productExistsHandler reports whether a product exists.
// The answer is always 200 with an `exists` flag, so a client can tell
// "not found" apart from "this endpoint is not available".
func (s *Server) productExistsHandler(w http.ResponseWriter, r *http.Request) {
	exists, err := s.store.ProductExists(r.Context(), r.PathValue("id"))
	if err != nil {
		s.handleStoreError(w, err, "product exists")
		return
	}
	writeJSON(w, http.StatusOK, existsResult{Exists: exists})
}

// updateProductHandler applies a partial product update.
func (s *Server) updateProductHandler(w http.ResponseWriter, r *http.Request) {
	var req productRequest
	if err := decodeJSONBody(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	in := store.UpdateProductInput{}
	if req.Name != "" {
		in.Name = &req.Name
	}
	if req.Description != "" {
		in.Description = &req.Description
	}
	if req.Category != "" {
		in.Category = &req.Category
	}
	if req.Brand != "" {
		in.Brand = &req.Brand
	}
	if req.Price != nil {
		in.Price = req.Price
	}
	if req.Cost != nil {
		in.Cost = req.Cost
	}
	if req.Status != "" {
		in.Status = &req.Status
	}
	if req.Images != nil {
		in.Images = &req.Images
	}
	if len(req.Attributes) > 0 {
		in.Attributes = &req.Attributes
	}

	p, err := s.store.UpdateProduct(r.Context(), r.PathValue("id"), in)
	if err != nil {
		s.handleStoreError(w, err, "update product")
		return
	}
	writeJSON(w, http.StatusOK, p)
}

// deleteProductHandler removes a product.
func (s *Server) deleteProductHandler(w http.ResponseWriter, r *http.Request) {
	if err := s.store.DeleteProduct(r.Context(), r.PathValue("id")); err != nil {
		s.handleStoreError(w, err, "delete product")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// listListingsHandler returns the channel listings of a product.
func (s *Server) listListingsHandler(w http.ResponseWriter, r *http.Request) {
	items, err := s.store.ListListings(r.Context(), r.PathValue("id"))
	if err != nil {
		s.handleStoreError(w, err, "list listings")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": items})
}

// listInventoryHandler returns a page of inventory records.
func (s *Server) listInventoryHandler(w http.ResponseWriter, r *http.Request) {
	page, size := pagination(r)
	res, err := s.store.ListInventory(r.Context(), store.InventoryFilter{
		Query:    strQuery(r, "q"),
		LowStock: boolQuery(r, "lowStock", false),
		Page:     page,
		PageSize: size,
	})
	if err != nil {
		s.handleStoreError(w, err, "list inventory")
		return
	}
	writeJSON(w, http.StatusOK, res)
}

// getInventoryHandler returns the inventory record of one product.
func (s *Server) getInventoryHandler(w http.ResponseWriter, r *http.Request) {
	inv, err := s.store.GetInventory(r.Context(), r.PathValue("productId"))
	if err != nil {
		s.handleStoreError(w, err, "get inventory")
		return
	}
	writeJSON(w, http.StatusOK, inv)
}

// listMovementsHandler returns the stock movement ledger.
func (s *Server) listMovementsHandler(w http.ResponseWriter, r *http.Request) {
	limit := intQuery(r, "limit", 50)
	res, err := s.store.ListMovements(r.Context(), limit)
	if err != nil {
		s.handleStoreError(w, err, "list movements")
		return
	}
	writeJSON(w, http.StatusOK, res)
}

// adjustInventoryRequest is the manual stock adjustment payload.
type adjustInventoryRequest struct {
	ProductID string `json:"productId"`
	Delta     int    `json:"delta"`
	Reason    string `json:"reason"`
	Note      string `json:"note"`
}

// adjustInventoryHandler applies a manual stock adjustment.
func (s *Server) adjustInventoryHandler(w http.ResponseWriter, r *http.Request) {
	var req adjustInventoryRequest
	if err := decodeJSONBody(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if strings.TrimSpace(req.ProductID) == "" {
		writeError(w, http.StatusBadRequest, "productId is required")
		return
	}
	if req.Delta == 0 {
		writeError(w, http.StatusBadRequest, "delta must not be zero")
		return
	}
	inv, err := s.store.AdjustInventory(r.Context(), store.AdjustInventoryInput{
		ProductID: req.ProductID,
		Delta:     req.Delta,
		Reason:    req.Reason,
		Note:      req.Note,
	})
	if err != nil {
		s.handleStoreError(w, err, "adjust inventory")
		return
	}
	writeJSON(w, http.StatusOK, inv)
}

// listSyncLogsHandler returns the sync history.
func (s *Server) listSyncLogsHandler(w http.ResponseWriter, r *http.Request) {
	page, size := pagination(r)
	res, err := s.store.ListSyncLogs(r.Context(), store.SyncLogFilter{
		ChannelID: strQuery(r, "channelId"),
		Page:      page,
		PageSize:  size,
	})
	if err != nil {
		s.handleStoreError(w, err, "list sync logs")
		return
	}
	writeJSON(w, http.StatusOK, res)
}
