# White Label Shop

Ứng dụng bán laptop nhiều cửa hàng, xây dựng với Node.js, Express, MySQL và HTML/CSS/JavaScript. Mỗi cửa hàng có đường dẫn `/shop/:slug`, danh mục, đơn hàng và giao diện thương hiệu riêng.

## Chạy bản thử Nexa

Với MySQL đang chạy và cấu hình `backend/config/db.local.json` đã tạo, dùng `npm run preview` rồi mở <http://127.0.0.1:3012>. Lệnh khởi tạo cửa hàng mẫu và sản phẩm trong database riêng `white_label_shop_preview`. Nếu bản thử đang chạy, lệnh in lại địa chỉ để mở. Lần chạy sau giữ lại dữ liệu thử đã tạo. Có thể đặt `PREVIEW_PORT` nếu cần đổi cổng.

Đăng nhập `/manage` bằng `demo@nexa.test` và mật khẩu `NexaDemo!2026` để chỉnh sản phẩm và xử lý đơn thử. Bản này phục vụ trên `127.0.0.1`. MySQL cần quyền tạo database mẫu.

### Ảnh cửa hàng mẫu

Hai ảnh được tạo bằng ImageGen tích hợp, sau đó nén sang JPEG để hiển thị trên web.

| Tệp | Prompt |
| --- | --- |
| [`hero.jpg`](frontend/assets/laptops/hero.jpg) | Photoreal widescreen campaign photo of a graphite ultrabook floating over a low black plinth, right-weighted three-quarter view, luminous cobalt folded glass on screen, deep navy architectural studio, crisp blue edge lighting, clean product styling. |
| [`catalog.jpg`](frontend/assets/laptops/catalog.jpg) | Photoreal four-panel ecommerce contact sheet with centered laptop shots against pale ice blue. Silver notebook with amber wallpaper, black gaming laptop with violet and cobalt, graphite business laptop with blue geometry and silver creator laptop with chartreuse and cyan. |

## Chạy dự án

Yêu cầu Node.js 20 trở lên và MySQL 8. Tạo một database dành riêng cho dự án, ví dụ `white_label_shop`.

```sql
CREATE DATABASE white_label_shop CHARACTER SET utf8mb4;
```

Thiết lập `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` hoặc tạo tệp `backend/config/db.local.json` được Git bỏ qua.

```json
{
  "host": "127.0.0.1",
  "port": 3306,
  "user": "your_mysql_user",
  "password": "your_mysql_password",
  "database": "white_label_shop"
}
```

Các biến môi trường `DB_*` có ưu tiên cao hơn tệp cục bộ. Xác nhận `DB_NAME` trỏ đến đúng database của dự án trước khi chạy migration. Tài khoản MySQL cần quyền tạo và sửa bảng để chạy migration. Khi chạy ứng dụng, tài khoản cần quyền đọc và ghi dữ liệu.

```bash
git clone https://github.com/BapDev06/white-label-shop.git
cd white-label-shop
npm ci
npm run migrate
npm start
```

Ứng dụng chạy tại <http://127.0.0.1:3000>. Có thể đặt `HOST` và `PORT` để đổi địa chỉ. Dùng `npm run dev` để tự khởi động lại khi mã nguồn thay đổi. Khi chạy với `NODE_ENV=production`, cookie phiên yêu cầu HTTPS ở địa chỉ trình duyệt truy cập.

Migration tạo các bảng theo thứ tự phụ thuộc và có thể chạy lại. Với database của nguyên mẫu cũ, migration băm mật khẩu đã lưu bằng bcrypt với đầu vào SHA-256 để giữ nguyên mật khẩu dài. Tài khoản hiện có tiếp tục dùng cùng mật khẩu sau khi chuyển đổi. Sao lưu database đang sử dụng trước khi chạy migration lần đầu.

## Luồng sử dụng

1. Tạo tài khoản tại `/register` và đăng nhập.
2. Mở `/manage`, tạo cửa hàng và thêm ít nhất một laptop có tồn kho.
3. Mở `/shop/:slug`. Khách có thể tìm, lọc, sắp xếp, xem chi tiết, thêm vào giỏ và gửi thông tin giao hàng. Giá được tính từ MySQL và hệ thống cập nhật tồn kho trong cùng giao dịch tạo đơn.
4. Trong **Quản trị → Đơn hàng**, chuyển đơn từ **Chờ xử lý** đến **Đang xử lý**, **Đang giao** và **Hoàn tất**. Có thể hủy đơn trước khi giao để trả số lượng về tồn kho.
5. Trong **Quản trị → Giao diện**, lưu tên, mô tả, URL logo và màu chủ đạo.

Đơn hàng ghi nhận thông tin giao hàng để cửa hàng xử lý. Thanh toán trực tuyến chưa được tích hợp.

## API

| Tuyến | Chức năng |
| --- | --- |
| `POST /api/register`, `POST /api/login`, `POST /api/logout`, `GET /api/me` | Tài khoản và phiên đăng nhập |
| `GET /api/shops`, `GET /api/shops/:slug` | Danh bạ và thông tin công khai của cửa hàng |
| `GET /api/manage/shops`, `POST /api/shops`, `PATCH /api/shops/:slug` | Liệt kê cửa hàng của tài khoản, tạo cửa hàng và chỉnh thương hiệu |
| `GET /api/shops/:slug/products`, `GET /api/shops/:slug/products/:id` | Danh mục và chi tiết sản phẩm |
| `POST /api/shops/:slug/products`, `PUT /api/shops/:slug/products/:id`, `DELETE /api/shops/:slug/products/:id` | Thêm, sửa và ẩn sản phẩm của cửa hàng |
| `POST /api/shops/:slug/orders` | Tạo đơn. Gửi lại cùng `checkout_key` và nội dung để nhận kết quả của đơn đã tạo |
| `GET /api/shops/:slug/orders`, `PATCH /api/shops/:slug/orders/:id` | Xem và cập nhật đơn của cửa hàng |

Chủ cửa hàng chỉ quản lý được cửa hàng gắn với tài khoản của mình. Đơn hàng lưu tên, giá và số lượng sản phẩm tại thời điểm mua, kể cả khi sản phẩm được sửa hoặc ẩn sau đó.

## Kiểm thử

```bash
npm test
npm run test:integration
```

Bộ kiểm thử tích hợp dùng cấu hình kết nối MySQL ở trên và cần quyền tạo database kiểm thử. Nó tạo một database tạm có tên ngẫu nhiên, chạy luồng nâng cấp tài khoản, phân quyền, danh mục và đặt hàng, rồi xóa chính database tạm đó.

## Giấy phép

Dự án sử dụng giấy phép [ISC](LICENSE).
