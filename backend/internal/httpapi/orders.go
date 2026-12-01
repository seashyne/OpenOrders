package httpapi

import (
	"encoding/json"
	"net/http"
	"strings"
	"time"

	"openorders/internal/model"
	"openorders/internal/store"
)

// parseFlexibleTime parses an RFC3339 or plain date timestamp.
func parseFlexibleTime(raw string) (time.Time, error) {
	for _, layout := range []string{time.RFC3339, "2006-01-02"} {
		if t, err := time.Parse(layout, raw); err == nil {
			return t.UTC(), nil
		}
	}
	return time.Time{}, errInvalidTime
}

// listOrdersHandler returns a page of orders.
func (s *Server) listOrdersHandler(w http.ResponseWriter, r *http.Request) {
	page, size := pagination(r)
	res, err := s.store.ListOrders(r.Context(), store.OrderFilter{
		Status:            strQuery(r, "status"),
		ChannelID:         strQuery(r, "channelId"),
		PaymentStatus:     strQuery(r, "paymentStatus"),
		FulfillmentStatus: strQuery(r, "fulfillmentStatus"),
		Query:             strQuery(r, "q"),
		From:              timeQuery(r, "from"),
		To:                timeQuery(r, "to"),
		Page:              page,
		PageSize:          size,
	})
	if err != nil {
		s.handleStoreError(w, err, "list orders")
		return
	}
	writeJSON(w, http.StatusOK, res)
}

// orderItemRequest is a requested order line.
type orderItemRequest struct {
	ProductID string      `json:"productId"`
	SKU       string      `json:"sku"`
	Name      string      `json:"name"`
	Quantity  int         `json:"quantity"`
	UnitPrice model.Money `json:"unitPrice"`
	Discount  model.Money `json:"discount"`
}

// orderRequest is the create order payload.
type orderRequest struct {
	ChannelID       string             `json:"channelId"`
	ExternalOrderID string             `json:"externalOrderId"`
	CustomerName    string             `json:"customerName"`
	CustomerEmail   string             `json:"customerEmail"`
	CustomerPhone   string             `json:"customerPhone"`
	ShippingAddress json.RawMessage    `json:"shippingAddress"`
	Items           []orderItemRequest `json:"items"`
	ShippingFee     model.Money        `json:"shippingFee"`
	Discount        model.Money        `json:"discount"`
	Note            string             `json:"note"`
	OrderedAt       *string            `json:"orderedAt"`
}

// createOrderHandler creates a manual order.
func (s *Server) createOrderHandler(w http.ResponseWriter, r *http.Request) {
	var req orderRequest
	if err := decodeJSONBody(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if strings.TrimSpace(req.ChannelID) == "" {
		writeError(w, http.StatusBadRequest, "channelId is required")
		return
	}
	if len(req.Items) == 0 {
		writeError(w, http.StatusBadRequest, "at least one order item is required")
		return
	}
	items := make([]store.OrderItemInput, 0, len(req.Items))
	for _, it := range req.Items {
		qty := it.Quantity
		if qty <= 0 {
			qty = 1
		}
		items = append(items, store.OrderItemInput{
			ProductID: it.ProductID,
			SKU:       it.SKU,
			Name:      it.Name,
			Quantity:  qty,
			UnitPrice: it.UnitPrice,
			Discount:  it.Discount,
		})
	}

	var orderedAt *time.Time
	if req.OrderedAt != nil && *req.OrderedAt != "" {
		t, err := parseFlexibleTime(*req.OrderedAt)
		if err != nil {
			writeError(w, http.StatusBadRequest, "orderedAt must be an RFC3339 timestamp")
			return
		}
		orderedAt = &t
	}

	o, err := s.store.CreateOrder(r.Context(), store.CreateOrderInput{
		ChannelID:       req.ChannelID,
		ExternalOrderID: req.ExternalOrderID,
		CustomerName:    req.CustomerName,
		CustomerEmail:   req.CustomerEmail,
		CustomerPhone:   req.CustomerPhone,
		ShippingAddress: req.ShippingAddress,
		Items:           items,
		ShippingFee:     req.ShippingFee,
		Discount:        req.Discount,
		Note:            req.Note,
		OrderedAt:       orderedAt,
	})
	if err != nil {
		if strings.Contains(err.Error(), "insufficient stock") {
			writeError(w, http.StatusBadRequest, err.Error())
			return
		}
		s.handleStoreError(w, err, "create order")
		return
	}
	writeJSON(w, http.StatusCreated, o)
}

// getOrderHandler returns one order.
func (s *Server) getOrderHandler(w http.ResponseWriter, r *http.Request) {
	o, err := s.store.GetOrder(r.Context(), r.PathValue("id"))
	if err != nil {
		s.handleStoreError(w, err, "get order")
		return
	}
	writeJSON(w, http.StatusOK, o)
}

// orderExistsHandler reports whether an order exists.
// The answer is always 200 with an `exists` flag, so a client can tell
// "not found" apart from "this endpoint is not available".
func (s *Server) orderExistsHandler(w http.ResponseWriter, r *http.Request) {
	exists, err := s.store.OrderExists(r.Context(), r.PathValue("id"))
	if err != nil {
		s.handleStoreError(w, err, "order exists")
		return
	}
	writeJSON(w, http.StatusOK, existsResult{Exists: exists})
}

// updateOrderRequest is the partial order update payload.
type updateOrderRequest struct {
	Status            *string          `json:"status"`
	PaymentStatus     *string          `json:"paymentStatus"`
	FulfillmentStatus *string          `json:"fulfillmentStatus"`
	CustomerName      *string          `json:"customerName"`
	CustomerEmail     *string          `json:"customerEmail"`
	CustomerPhone     *string          `json:"customerPhone"`
	ShippingAddress   *json.RawMessage `json:"shippingAddress"`
	ShippingFee       *model.Money     `json:"shippingFee"`
	Discount          *model.Money     `json:"discount"`
	Note              *string          `json:"note"`
}

// updateOrderHandler applies a partial order update.
func (s *Server) updateOrderHandler(w http.ResponseWriter, r *http.Request) {
	var req updateOrderRequest
	if err := decodeJSONBody(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	in := store.UpdateOrderInput{
		Status:            req.Status,
		PaymentStatus:     req.PaymentStatus,
		FulfillmentStatus: req.FulfillmentStatus,
		CustomerName:      req.CustomerName,
		CustomerEmail:     req.CustomerEmail,
		CustomerPhone:     req.CustomerPhone,
		ShippingAddress:   req.ShippingAddress,
		ShippingFee:       req.ShippingFee,
		Discount:          req.Discount,
		Note:              req.Note,
	}
	o, err := s.store.UpdateOrder(r.Context(), r.PathValue("id"), in)
	if err != nil {
		if strings.Contains(err.Error(), "cannot change status") ||
			strings.Contains(err.Error(), "cannot cancel") {
			writeError(w, http.StatusBadRequest, err.Error())
			return
		}
		s.handleStoreError(w, err, "update order")
		return
	}
	writeJSON(w, http.StatusOK, o)
}

// cancelOrderHandler cancels an order and restores reserved stock.
func (s *Server) cancelOrderHandler(w http.ResponseWriter, r *http.Request) {
	o, err := s.store.CancelOrder(r.Context(), r.PathValue("id"))
	if err != nil {
		if strings.Contains(err.Error(), "cannot cancel") {
			writeError(w, http.StatusBadRequest, err.Error())
			return
		}
		s.handleStoreError(w, err, "cancel order")
		return
	}
	writeJSON(w, http.StatusOK, o)
}

// addOrderItemHandler appends a line item to an order.
func (s *Server) addOrderItemHandler(w http.ResponseWriter, r *http.Request) {
	var req orderItemRequest
	if err := decodeJSONBody(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	qty := req.Quantity
	if qty <= 0 {
		qty = 1
	}
	o, err := s.store.AddOrderItem(r.Context(), r.PathValue("id"), store.OrderItemInput{
		ProductID: req.ProductID,
		SKU:       req.SKU,
		Name:      req.Name,
		Quantity:  qty,
		UnitPrice: req.UnitPrice,
		Discount:  req.Discount,
	})
	if err != nil {
		if strings.Contains(err.Error(), "insufficient stock") {
			writeError(w, http.StatusBadRequest, err.Error())
			return
		}
		s.handleStoreError(w, err, "add order item")
		return
	}
	writeJSON(w, http.StatusOK, o)
}

// removeOrderItemHandler removes a line item from an order.
func (s *Server) removeOrderItemHandler(w http.ResponseWriter, r *http.Request) {
	o, err := s.store.RemoveOrderItem(r.Context(), r.PathValue("id"), r.PathValue("itemId"))
	if err != nil {
		s.handleStoreError(w, err, "remove order item")
		return
	}
	writeJSON(w, http.StatusOK, o)
}

// orderTimelineHandler returns the order audit trail.
func (s *Server) orderTimelineHandler(w http.ResponseWriter, r *http.Request) {
	items, err := s.store.ListOrderEvents(r.Context(), r.PathValue("id"))
	if err != nil {
		s.handleStoreError(w, err, "order timeline")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": items})
}
