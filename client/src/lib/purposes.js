import { BookOpen, CodeXml, Gamepad2, Palette } from "lucide-react";

export const purposes = [
  { id: "office", label: "Học tập và văn phòng", hint: "Nhẹ, pin tốt, đủ nhanh", icon: BookOpen },
  { id: "programming", label: "Lập trình", hint: "CPU mạnh, RAM lớn", icon: CodeXml },
  { id: "creative", label: "Đồ họa và dựng phim", hint: "Card rời, màn hình đẹp", icon: Palette },
  { id: "gaming", label: "Chơi game", hint: "Card mạnh, tần số quét cao", icon: Gamepad2 }
];

export const priorities = [
  ["balanced", "Cân bằng"], ["performance", "Hiệu năng"], ["portable", "Gọn nhẹ"], ["screen", "Màn hình"], ["price", "Giá tốt"]
];
