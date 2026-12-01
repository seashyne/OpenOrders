package httpapi

import "github.com/google/uuid"

// newSyncID returns a fresh identifier for a sync log record.
func newSyncID() string { return uuid.NewString() }
