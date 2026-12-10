# 💻 Laptop Store – White Label E-commerce Platform

## 📌 Overview

Laptop Store là hệ thống website bán laptop cho phép nhiều cửa hàng công nghệ tạo website bán hàng riêng trên cùng một nền tảng backend.

Phiên bản hiện tại có trang chào mừng, đăng ký, đăng nhập và danh mục laptop mẫu. API sản phẩm, đơn hàng và phân tách dữ liệu theo cửa hàng đang được lên kế hoạch.

Nền tảng hỗ trợ các cửa hàng quản lý sản phẩm laptop, đơn hàng và khách hàng thông qua một hệ thống quản trị chung.

Mỗi cửa hàng có thể:

- quản lý sản phẩm laptop
- quản lý đơn hàng
- quản lý khách hàng
- tùy chỉnh giao diện cửa hàng

Hệ thống được thiết kế theo mô hình **multi-tenant**, nghĩa là nhiều cửa hàng sử dụng chung hệ thống backend nhưng dữ liệu được phân tách bằng `shop_id`.

---

# 🏗 System Architecture

Hệ thống sử dụng kiến trúc **Client - Server Architecture**.

Frontend website giao tiếp với backend thông qua REST API.

```
Client (Laptop Store Website)
        ↓
Express API Server
        ↓
MySQL Database
```

Backend chịu trách nhiệm:

- xử lý logic nghiệp vụ
- xác thực người dùng
- quản lý sản phẩm laptop
- quản lý đơn hàng

---

# ⚙️ Tech Stack

### Backend

- Node.js
- Express.js
- JWT Authentication
- REST API

### Database

- MySQL

### Frontend

- HTML
- TailwindCSS
- JavaScript

---

# 📂 Project Structure

```
project
│
├ backend
│   ├ controllers
│   ├ routes
│   ├ services
│   ├ middleware
│   ├ models
│   └ app.js
│
├ frontend
│   ├ pages
│   ├ components
│   └ assets
│
└ README.md
```

---

# 🛍 Tính năng dự kiến

### Product Catalog

Hiển thị danh sách laptop với các thông tin:

- tên laptop
- giá
- hình ảnh
- mô tả
- thương hiệu
- cấu hình

---

### Product Management

Shop owner có thể:

- thêm laptop mới
- chỉnh sửa thông tin laptop
- xóa sản phẩm

API:

```
GET /api/products
POST /api/products
PUT /api/products/:id
DELETE /api/products/:id
```

---

### Order Management

Khách hàng có thể đặt hàng laptop trên website.

Trạng thái đơn hàng:

```
pending
processing
shipping
completed
cancelled
```

API:

```
POST /api/orders
GET /api/orders
```

---

# 🔄 Purchase Workflow

Quy trình mua laptop trên website:

```
Customer
   ↓
Browse Laptop Products
   ↓
View Product Detail
   ↓
Add To Cart
   ↓
Checkout
   ↓
Create Order
```

---

# 🗄 Database Design

### products

```
id
shop_id
name
brand
price
description
image
specifications
```

### orders

```
id
customer_id
shop_id
total_price
status
created_at
```

### customers

```
id
name
email
phone
address
```

---

# 🚀 Installation

Yêu cầu Node.js, npm và một máy chủ MySQL đang chạy. Tài khoản MySQL cần quyền tạo bảng và đọc, ghi dữ liệu trong database đã chọn.

```bash
git clone https://github.com/BapDev06/white-label-shop.git
cd white-label-shop
npm ci
```

Tạo database `white_label_shop` và thiết lập các biến môi trường `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD` và `DB_NAME` theo cấu hình MySQL của bạn. Bạn cũng có thể tạo `backend/config/db.local.json` với các khóa `host`, `port`, `user`, `password` và `database`. Tệp này được Git bỏ qua.

Khởi động Express. Server sẽ tạo bảng `users` nếu bảng chưa tồn tại.

```bash
node backend/server.js
```

Server chạy tại:

```
http://localhost:3000
```

---

# 🔮 Future Improvements

- Laptop comparison feature
- Product review system
- Online payment integration
- Admin dashboard
- Inventory management

## Giấy phép

Dự án sử dụng giấy phép [ISC](LICENSE).
