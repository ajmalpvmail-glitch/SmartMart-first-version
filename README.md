# SmartMart

React + Node.js/Express + MySQL hypermarket system (billing, stock, alerts, roles).

## Run locally
    docker compose up --build
Open http://localhost:8080 and sign in:

| Role      | Email                     | Password     |
|-----------|---------------------------|--------------|
| Admin     | admin@smartmart.local     | ChangeMe@123 |
| Manager   | manager@smartmart.local   | ChangeMe@123 |
| Cashier   | cashier@smartmart.local   | ChangeMe@123 |
| Inventory | inventory@smartmart.local | ChangeMe@123 |

(Local demo only. In AWS: do not set SEED_DEMO_USERS, use a strong ADMIN_PASSWORD, and keep secrets in Secrets Manager.)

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
4. its good
