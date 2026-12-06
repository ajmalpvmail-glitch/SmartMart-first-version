-- Run once on an existing database to allow the Staff and Delivery roles (safe to run again)
USE smartmart;
ALTER TABLE users MODIFY role ENUM('Admin','Manager','Cashier','Inventory','Staff','Delivery') NOT NULL;
