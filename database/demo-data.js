const image = (shot) => `/assets/laptops/catalog.jpg#${shot}`;

// name, brand, price, compare-at price, stock, photo, cpu, gpu, ram, storage, screen, refresh, weight, battery, description
const nexaCatalog = [
  ["Nexa Studio 15", "Nexa", 28990000, 32990000, 9, "studio", "Core Ultra 7 155H", "RTX 4050", 32, 1024, 15.6, 120, 1.85, 86, "Màn hình 2,8K phủ 100% DCI-P3 cho dựng nội dung. Hai quạt tản nhiệt giữ máy êm khi xuất video dài."],
  ["Orion Pro 14", "Orion", 18990000, 20990000, 12, "pro", "Core Ultra 5 125H", "", 16, 512, 14, 60, 1.45, 65, "Bàn phím hành trình sâu và vỏ nhôm gọn nhẹ cho văn phòng, học tập và làm việc từ xa."],
  ["Nexa Air 13", "Nexa", 16990000, null, 15, "air", "Core Ultra 5 125U", "", 16, 512, 13.3, 60, 1.12, 58, "Mỏng nhẹ cho người di chuyển hằng ngày. Sạc nhanh qua USB-C, một lần sạc dùng trọn buổi học."],
  ["Orion Work 14", "Orion", 14990000, 16490000, 10, "pro", "Core i5 1335U", "", 8, 512, 14, 60, 1.52, 50, "Đủ cổng HDMI, USB-A và USB-C nên không cần mang bộ chuyển. Thiết kế thực dụng cho công việc văn phòng."],
  ["Nexa Creator 16", "Nexa", 45990000, 49990000, 4, "studio", "Core Ultra 9 185H", "RTX 4070", 32, 1024, 16, 120, 2.1, 99, "Dành cho dựng phim 4K và thiết kế 3D. Màn hình 16 inch cân màu sẵn từ nhà máy."],
  ["Nexa Air 13 SE", "Nexa", 12990000, null, 3, "air", "Core i3 1315U", "", 8, 256, 13.3, 60, 1.2, 45, "Máy nhỏ gọn cho lớp học, soạn thảo tài liệu và học trực tuyến."],
  ["Orion Dev 14", "Orion", 24990000, 26990000, 8, "pro", "Ryzen 7 8845HS", "", 32, 1024, 14, 120, 1.42, 73, "RAM 32 GB sẵn sàng cho máy ảo và container. Bàn phím êm, hợp với người gõ nhiều."],
  ["Vanta Edge 15", "Vanta", 25990000, null, 5, "gaming", "Ryzen 5 7535HS", "RTX 4050", 16, 512, 15.6, 144, 2.25, 60, "Chơi tốt game phổ biến ở độ phân giải Full HD, đồng thời đủ sức dựng video ngắn."]
];

const voltCatalog = [
  ["Vanta Gaming 16", "Vanta", 34990000, 38990000, 7, "gaming", "Ryzen 7 7840HS", "RTX 4060", 16, 1024, 16, 165, 2.4, 90, "Màn hình 165 Hz và tản nhiệt buồng hơi cho những trận đấu dài."],
  ["Vanta Titan 17", "Vanta", 62990000, null, 2, "gaming", "Core i9 14900HX", "RTX 4080", 32, 2048, 17.3, 240, 2.95, 99, "Cấu hình đầu bảng cho game AAA ở thiết lập cao nhất."],
  ["Vanta Lite 15", "Vanta", 19990000, 22490000, 14, "gaming", "Core i5 12450H", "RTX 3050", 16, 512, 15.6, 144, 2.1, 56, "Laptop gaming đầu tiên với mức giá dễ tiếp cận."],
  ["Bolt Stealth 14", "Bolt", 39990000, 42990000, 6, "pro", "Ryzen 9 8945HS", "RTX 4060", 32, 1024, 14, 165, 1.65, 73, "Sức mạnh của máy chơi game trong thân máy 14 inch nặng 1,65 kg."],
  ["Bolt Stream 16", "Bolt", 47990000, null, 5, "studio", "Core Ultra 9 185H", "RTX 4070", 32, 1024, 16, 240, 2.2, 95, "Vừa chơi vừa phát trực tiếp mượt mà nhờ card RTX 4070 và RAM 32 GB."],
  ["Bolt Go 13", "Bolt", 21990000, null, 9, "air", "Ryzen 7 8840U", "", 16, 512, 13.3, 120, 1.2, 60, "Máy phụ nhẹ nhàng cho việc học và những tựa game nhẹ."]
];

function specifications([, , , , , , cpu, gpu, ram, storage]) {
  return [cpu, gpu, `RAM ${ram} GB`, `SSD ${storage >= 1024 ? `${storage / 1024} TB` : `${storage} GB`}`].filter(Boolean).join(" · ");
}

function product(row) {
  const [name, brand, price, compareAtPrice, stock, shot, cpu, gpu, ramGb, storageGb, screenInch, refreshHz, weightKg, batteryWh, description] = row;
  return { name, brand, price, compareAtPrice, stock, cpu, gpu, ramGb, storageGb, screenInch, refreshHz, weightKg, batteryWh, description, specifications: specifications(row), imageUrl: image(shot) };
}

const demoAccount = { bank_bin: "970436", account_number: "0000000000", account_name: "TAI KHOAN THU NGHIEM" };

const shops = [
  {
    slug: "nexa", name: "Nexa", accent: "#4f46e5",
    description: "Laptop cho công việc, học tập và sáng tạo. Tìm cấu hình phù hợp với ngân sách của bạn.",
    publicDetails: { header_message: "Cửa hàng thử nghiệm · Nhập mã NEXA10 để giảm 10%", contact_email: "care@nexa.test", opening_hours: "8:00–21:00 hằng ngày" },
    paymentDetails: demoAccount, products: nexaCatalog.map(product), orders: 64,
    coupons: [["NEXA10", "percent", 10, 10000000, 2000000, 200], ["CHAOBAN", "fixed", 200000, 0, null, null]]
  },
  {
    slug: "volt", name: "Volt Gaming", accent: "#e11d48",
    description: "Laptop gaming hiệu năng cao, màn hình tần số quét lớn và tản nhiệt mạnh.",
    publicDetails: { header_message: "Cửa hàng thử nghiệm · Nhập mã VOLT500 giảm 500.000 ₫", contact_email: "hello@volt.test" },
    paymentDetails: demoAccount, products: voltCatalog.map(product), orders: 28,
    coupons: [["VOLT500", "fixed", 500000, 15000000, null, 100]]
  }
];

const customers = ["Khách thử Minh An", "Khách thử Bảo Châu", "Khách thử Gia Huy", "Khách thử Thu Hà", "Khách thử Quốc Khánh", "Khách thử Ngọc Lan"]
  .map((name, index) => ({ name, email: `khach${index + 1}@demo.test` }));

const comments = [
  [5, "Máy đúng mô tả, bàn phím gõ êm. Giao hàng nhanh."],
  [5, "Dùng một tháng vẫn rất ổn, pin đủ cho cả buổi làm việc."],
  [4, "Hiệu năng tốt trong tầm giá. Loa hơi nhỏ."],
  [4, "Màn hình đẹp, máy chạy mát. Sạc hơi to."],
  [5, "Tư vấn đúng nhu cầu, máy chạy mượt."],
  [3, "Máy ổn nhưng quạt kêu khi chạy nặng."],
  [5, "Mở nhiều tab và máy ảo cùng lúc vẫn mượt."],
  [4, "Vỏ máy chắc chắn, bản lề êm. Webcam ở mức tạm được."]
];

module.exports = { shops, customers, comments };
