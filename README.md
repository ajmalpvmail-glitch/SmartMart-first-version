# SmartMart

React + Node.js/Express + MySQL hypermarket system (billing, stock, alerts, roles).

## Run locally
    docker compose up --build
Two separate websites:
- Customer shop: http://localhost:8080 (no staff pages or staff API on this site)
- Staff site: http://localhost:8081 (login required)

Sign in on the staff site:

| Role      | Email                     | Password     |
|-----------|---------------------------|--------------|
| Admin     | admin@smartmart.local     | ChangeMe@123 |
| Manager   | manager@smartmart.local   | ChangeMe@123 |
| Cashier   | cashier@smartmart.local   | ChangeMe@123 |
| Inventory | inventory@smartmart.local | ChangeMe@123 |

(Local demo only. In AWS: do not set SEED_DEMO_USERS, use a strong ADMIN_PASSWORD, and keep secrets in Secrets Manager.)

## Customer online shop
Open http://localhost:8080 (no sign in needed): this is the customer shop.
- Anyone can browse products with the picture and live stock ("12 in stock", "Only 3 left", "Out of stock").
- Customers register/sign in (separate from staff), fill a cart, enter delivery address and phone, and place an order (cash or UPI on delivery). Delivery fee: Rs 40, free above Rs 500 (env DELIVERY_FEE, FREE_DELIVERY_ABOVE).
- "My orders" shows progress: Placed, Packed, Out for delivery, Delivered. A customer can cancel until it is packed.
- Staff (Admin, Manager, Inventory) use **Online orders** to pack, send and deliver, or cancel with a reason.
- Stock is reduced in the same transaction as the order, and goes back if the order is cancelled.
- Add a picture: Staff > Products > "Picture link" (any https image link; in AWS use the S3 object URL).
- Staff sign in on the separate staff site (port 8081), not on the shop.

Already have an old database? Run `db/migration_001_online_shop.sql` on it, or reset with `docker compose down -v`.

## Layout
- `backend/`  Express API (`src/routes/sales.js` holds the transactional checkout)
- `frontend/` React (Vite) app served by Nginx, which proxies `/api` to the backend
- `db/`       MySQL schema and sample products
- `lambda/alerts/`  EventBridge -> Lambda -> SNS email; calls `/api/internal/check-alerts`

## Backend environment variables
DB_HOST, DB_USER, DB_PASSWORD, DB_NAME (or DB_SECRET_ID to read from Secrets Manager), JWT_SECRET,
ADMIN_PASSWORD (first start only), INTERNAL_TOKEN, EXPIRY_ALERT_DAYS (default 7), CORS_ORIGIN (optional).
Lambda: APP_URL, INTERNAL_TOKEN, SNS_TOPIC_ARN.

## Quick test of the key rule
1. Sign in as Cashier, sell 1 Toned Milk: stock drops by 1.
2. Try to sell more than is in stock: the sale is refused and stock does not change.
3. Sign in as Manager, Sales > Void: stock goes back up.
mm