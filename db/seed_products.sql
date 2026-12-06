USE smartmart;

INSERT INTO products (sku,name,category,price,expiry_date,reorder_level) VALUES
('MLK-1L','Toned Milk 1L','Dairy',28.00,DATE_ADD(CURDATE(), INTERVAL 4 DAY),20),
('RIC-5K','Matta Rice 5kg','Grocery',320.00,NULL,10),
('OIL-1L','Coconut Oil 1L','Grocery',210.00,NULL,10),
('BRD-400','Sandwich Bread 400g','Bakery',45.00,DATE_ADD(CURDATE(), INTERVAL 3 DAY),15),
('TEA-250','Tea Powder 250g','Grocery',95.00,NULL,12);

INSERT INTO inventory (product_id, branch_id, quantity)
SELECT id, 1, CASE sku WHEN 'MLK-1L' THEN 18 WHEN 'RIC-5K' THEN 40 WHEN 'OIL-1L' THEN 8 WHEN 'BRD-400' THEN 30 ELSE 25 END FROM products;