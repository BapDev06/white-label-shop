# White Label Shop

Nền tảng cho nhiều cửa hàng laptop bán hàng trên cùng một hệ thống. Mỗi cửa hàng có địa chỉ `/shop/:slug`, màu thương hiệu, danh mục, đơn hàng và mã giảm giá riêng.

**Công nghệ:** React 19, Vite, React Router, Node.js, Express 5, MySQL 8, Claude API.

## Tính năng

**Khách mua hàng**

- Lọc theo thương hiệu, giá, RAM, card đồ họa, màn hình và ổ cứng. Bộ lọc nằm trong địa chỉ trang nên có thể lưu và chia sẻ.
- Tư vấn chọn máy theo nhu cầu và ngân sách, kèm điểm phù hợp và lý do.
- Trợ lý AI trả lời bằng tiếng Việt và chỉ gợi ý sản phẩm có trong cửa hàng.
- So sánh tối đa ba laptop, thông số tốt nhất được đánh dấu.
- Đặt hàng không cần tài khoản, thanh toán khi nhận hàng hoặc chuyển khoản bằng mã VietQR có sẵn số tiền và nội dung.
- Tra cứu đơn bằng mã đơn và số điện thoại, lưu yêu thích, đánh giá sản phẩm đã nhận.
- Giao diện sáng và tối, dùng được trên điện thoại.

**Chủ cửa hàng**

- Tổng quan doanh thu 7, 30 hoặc 90 ngày, sản phẩm bán chạy và sắp hết hàng.
- Quản lý đơn, xác nhận chuyển khoản, sản phẩm nhiều ảnh, mã giảm giá và thương hiệu.

## Chạy thử nhanh

Cần Node.js 22.22 trở lên và MySQL 8. Tài khoản MySQL phải có quyền tạo database. [Cấu hình kết nối](#cấu-hình) trước, rồi chạy:

```bash
npm ci
npm run build
npm run preview
```

Mở <http://127.0.0.1:3012>. Lệnh `preview` tạo database riêng `white_label_shop_demo` với hai cửa hàng, 14 laptop, đơn hàng trong 60 ngày và đánh giá mẫu. Các lần chạy sau giữ lại dữ liệu đã có. Đặt `PREVIEW_PORT` để đổi cổng.

| Vai trò | Email | Mật khẩu |
| --- | --- | --- |
| Chủ cửa hàng | `demo@nexa.test` | `NexaDemo!2026` |
| Khách hàng | `khach1@demo.test` | `NexaDemo!2026` |

Mã giảm giá để thử: `NEXA10` và `CHAOBAN` ở Nexa, `VOLT500` ở Volt Gaming. Số tài khoản ngân hàng trong dữ liệu mẫu không có thật.

## Cấu hình

Sao chép `.env.example` thành `.env` rồi điền giá trị. Các lệnh npm tự đọc tệp này.

| Biến | Ý nghĩa |
| --- | --- |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | Kết nối MySQL. Có thể dùng tệp `backend/config/db.local.json` thay thế |
| `HOST`, `PORT` | Địa chỉ máy chủ, mặc định `127.0.0.1:3000` |
| `UPLOAD_DIR` | Thư mục chứa ảnh tải lên, mặc định `uploads/` |
| `ANTHROPIC_API_KEY` | Bật trợ lý AI |
| `ADVISOR_MODEL` | Model của trợ lý, mặc định `claude-opus-5-6` |
| `ADVISOR_DAILY_LIMIT` | Số câu hỏi tối đa mỗi ngày cho toàn máy chủ, mặc định 300 |

Tệp `db.local.json` có dạng:

```json
{ "host": "127.0.0.1", "port": 3306, "user": "...", "password": "...", "database": "white_label_shop" }
```

### Trợ lý AI

Khi chưa cấu hình, nút trợ lý không hiện và trang Tư vấn chọn máy vẫn hoạt động bằng thuật toán chấm điểm. Để bật, dùng một trong hai cách:

```bash
ant auth login   # rồi đặt ADVISOR_AI=1; ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
# hoặc đặt ANTHROPIC_API_KEY trong .env
```

Mỗi câu hỏi là một lần gọi Claude API có tính phí. Mỗi địa chỉ IP được hỏi tối đa 8 câu một phút. Claude Opus 5.6 yêu cầu tổ chức cho phép lưu dữ liệu 30 ngày.

## Chạy với dữ liệu thật

```sql
CREATE DATABASE white_label_shop CHARACTER SET utf8mb4;
```

```bash
npm run migrate
npm run build
npm start
```

Sao lưu database đang dùng trước khi chạy migration. Migration có thể chạy lại, và tự chuyển mật khẩu của nguyên mẫu cũ sang bcrypt. Khi đặt `NODE_ENV=production`, trang web phải chạy qua HTTPS để đăng nhập được.

Khi phát triển, mở hai cửa sổ lệnh: `npm run dev` cho API và `npm run dev:client` cho giao diện tại <http://localhost:5173>. Nếu API chạy ở địa chỉ khác, đặt `API_URL` cho lệnh thứ hai.

## Cấu trúc

```text
client/src/pages        các trang React, manage/ là trang quản trị
client/src/components   thành phần dùng chung
client/src/lib          gọi API, phiên đăng nhập, giỏ hàng
backend/routes          khai báo tuyến API
backend/controllers     kiểm tra dữ liệu vào và trả kết quả
backend/models          truy vấn MySQL và giao dịch
backend/lib             chấm điểm tư vấn, trợ lý AI, VietQR, giới hạn tần suất
database                lược đồ, migration và dữ liệu mẫu
```

Một số quyết định thiết kế:

- Giá, giảm giá và tồn kho luôn được tính lại từ MySQL trong một giao dịch. Nếu tổng tiền khác với số khách đã thấy, đơn không được tạo.
- Mỗi lần đặt hàng có `checkout_key`. Gửi lại cùng khóa trả về đơn cũ, nên mất mạng không tạo đơn trùng.
- Hủy đơn trả lại tồn kho và lượt dùng mã giảm giá.
- Đơn hàng lưu tên và giá sản phẩm tại thời điểm mua.
- Mã VietQR được tạo ngay trên hệ thống, thông tin đơn không gửi cho dịch vụ tạo ảnh QR. Chủ cửa hàng tự xác nhận khi tiền về.

## API

Mọi tuyến bắt đầu bằng `/api`. `:slug` là địa chỉ cửa hàng.

| Tuyến | Chức năng |
| --- | --- |
| `POST /register`, `POST /login`, `POST /logout`, `GET /me` | Tài khoản và phiên |
| `GET /config` | Danh sách ngân hàng và trạng thái trợ lý AI |
| `GET /shops`, `GET /shops/:slug`, `POST /shops`, `PATCH /shops/:slug` | Cửa hàng |
| `GET /manage/shops`, `GET /shops/:slug/stats?days=30` | Cửa hàng của tài khoản và thống kê |
| `GET`, `POST /shops/:slug/products` | Danh mục có bộ lọc, thêm sản phẩm |
| `GET`, `PUT`, `DELETE /shops/:slug/products/:id`, `POST .../restore` | Chi tiết, sửa, ẩn và hiện lại |
| `GET .../products/:id/reviews`, `PUT .../products/:id/review` | Đánh giá |
| `PUT`, `DELETE .../products/:id/favorite` | Yêu thích |
| `GET /shops/:slug/advisor`, `POST /shops/:slug/advisor/chat` | Tư vấn theo nhu cầu, trợ lý AI (trả về NDJSON) |
| `GET`, `POST /shops/:slug/coupons`, `PATCH .../coupons/:id`, `POST .../coupons/check` | Mã giảm giá |
| `GET`, `POST /shops/:slug/orders`, `PATCH .../orders/:id`, `PATCH .../orders/:id/payment` | Đơn hàng và thanh toán |
| `POST /shops/:slug/orders/lookup` | Tra cứu đơn |
| `POST /shops/:slug/uploads` | Tải ảnh JPG, PNG hoặc WebP, tối đa 5 MB |
| `GET /account/orders`, `POST /account/orders/:id/cancel`, `GET /account/favorites` | Tài khoản khách |

## Kiểm thử

```bash
npm run build
npm test
npm run test:integration
```

`npm test` kiểm tra máy chủ web, thuật toán tư vấn, VietQR, mã giảm giá và trợ lý AI giả lập. `npm run test:integration` cần MySQL: mỗi tệp tạo một database tạm có tên ngẫu nhiên rồi xóa chính database đó.

## Ảnh mẫu

`hero.jpg` và `catalog.jpg` trong `client/public/assets/laptops` được tạo bằng ImageGen, không phải ảnh sản phẩm thật.

## Giấy phép

[ISC](LICENSE)
