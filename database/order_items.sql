CREATE TABLE IF NOT EXISTS order_items (
    shop_id INT UNSIGNED NOT NULL,
    order_id INT UNSIGNED NOT NULL,
    product_id INT UNSIGNED NOT NULL,
    product_name VARCHAR(150) NOT NULL,
    unit_price INT UNSIGNED NOT NULL,
    quantity INT UNSIGNED NOT NULL,
    PRIMARY KEY (shop_id, order_id, product_id),
    INDEX order_items_product (shop_id, product_id),
    FOREIGN KEY (shop_id, order_id) REFERENCES orders(shop_id, id),
    FOREIGN KEY (shop_id, product_id) REFERENCES products(shop_id, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
