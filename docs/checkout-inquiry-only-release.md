# Inquiry-only release and rollback

The active owner mode is inquiry-only. Never display a missing catalog price as zero, use a regulator reference as a sale price or send customer contact fields to WhatsApp from this screen. Existing orders and receipts are unaffected.

This application decision stops its own checkout action before the inventory transaction and disables the order form. It is not a database-level guarantee: production still has its existing checkout RPC and authenticated grant, which must be reviewed before a broad release. A separately approved DB change should narrow execution and validate a trusted retail quote in the same transaction that locks/consumes stock. No migration or live access changes are bundled here.

Release acceptance on an isolated environment: no-price product opens a names-only draft without sending. Direct application-server checkout returns the explicit inquiry-only error, with zero orders and movements. Old orders still open. A future retail protocol needs currency, per-line quote snapshot, expiry, idempotency and rollback. Review a rollback commit normally; do not reactivate checkout simply to restore its old screen.


Admin health checks report checkout as not tested instead of calling the stock-writing function. The production permission check must be metadata-only. The public inquiry release has no database migration bundled.
