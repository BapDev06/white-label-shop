/**
 * Reads what a customer wants out of a Vietnamese chat message, with or without diacritics.
 * Everything here is pattern matching on our own word lists, so it runs offline and is easy to test.
 */

/** Lowercase text without diacritics. Sentence ends become " . " so patterns do not match across them. */
function plain(text) {
  return ` ${text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d")
    .replace(/(\d)\s*(?:"|″|'')/g, "$1 inch ")
    .replace(/[?!;:\n]+|\.(?!\d)/g, " . ")
    .replace(/["'()[\]]/g, " ")
    .replace(/\b(?:ko|k|hok|hong)\b/g, "khong")
    .replace(/\b(?:dc|dk|duoc)\b/g, "duoc")
    .replace(/\s+/g, " ").trim()} `;
}

const negation = /\b(?:khong|khoi|chang)(?:\s+(?:can|phai|dung|de|choi|co|mua|thich|lam|hay|bao gio|thiet))*\s*$/;

/** True when the text mentions the pattern outside a negation such as "không chơi game". */
function mentions(text, pattern) {
  for (const match of text.matchAll(new RegExp(pattern, "g"))) {
    if (!negation.test(text.slice(0, match.index))) return true;
  }
  return false;
}

const purposeWords = {
  gaming: /\b(?:game|gaming|gamer|lien minh|lol|valorant|pubg|genshin|gta|csgo|cs2|dota|fifa|fc online|steam|esports?|minecraft|wukong)\b/,
  creative: /\b(?:do hoa|thiet ke|photoshop|illustrator|premiere|after effects|dung phim|dung video|lam phim|lam video|(?:edit|chinh sua|chinh) (?:video|anh)|render|autocad|cad|blender|3d|3ds max|sketchup|revit|kien truc|figma)\b/,
  programming: /\b(?:lap trinh|code|coding|coder|dev|developer|cntt|cong nghe thong tin|phan mem|java|python|javascript|docker|may ao|android studio|visual studio)\b/,
  office: /\b(?:van phong|hoc|hoc tap|di hoc|hoc online|hoc truc tuyen|sinh vien|hoc sinh|word|excel|powerpoint|ke toan|van ban|tai lieu|luot web|xem phim|zoom|giao vien|day hoc|kinh doanh)\b/
};

function readPurposes(text, original) {
  const found = Object.keys(purposeWords).filter((id) => mentions(text, purposeWords[id]));
  // "IT" is the industry, while "it" is how "ít" looks without its accent.
  if (/\bIT\b/.test(original) && !found.includes("programming")) found.push("programming");
  // "Sinh viên thiết kế" is about design; studying is only the setting.
  return found.length > 1 ? found.filter((id) => id !== "office") : found;
}

const number = (value) => Number(value.replace(",", "."));
const million = 1_000_000;

/** Returns { min, max, about } in đồng, or null. A bare number counts as millions only next to a money word. */
function readBudget(text, { expected = false } = {}) {
  if (/\b(?:khong gioi han|khong quan trong gia|bao nhieu cung duoc|gia nao cung duoc|thoai mai)\b/.test(text)) return { unlimited: true };
  const range = /(\d+(?:[.,]\d+)?)\s*(?:trieu|tr|cu)?\s*(?:-|–|~|den|toi)\s*(\d+(?:[.,]\d+)?)\s*(?:trieu|tr|cu)\b/.exec(text);
  if (range) return { min: number(range[1]) * million, max: number(range[2]) * million };

  let amount;
  let index;
  const short = /(\d+(?:[.,]\d+)?)\s*(?:trieu|tr|cu|m)(?:\s*(ruoi)\b|(\d)(?!\d))?(?![a-z])/.exec(text);
  const full = /(?<!\d)(\d{1,3}(?:[.,]\d{3}){2}|\d{7,9})(?!\d)/.exec(text);
  const bare = /\b(?:duoi|tren|khoang|tam|toi da|ngan sach|gia|hon)\s+(?:la\s+)?(\d{1,3})(?![\d.,]*\s*(?:\d|inch|gb|g\b|tb|kg|ky|hz|wh|gam|nam|may|cai|nguoi|%))/.exec(text);
  const alone = expected && /^\s*(\d{1,3})\s*$/.exec(text);
  if (short) {
    amount = (number(short[1]) + (short[2] ? 0.5 : short[3] ? Number(short[3]) / 10 : 0)) * million;
    index = short.index;
  } else if (full) {
    amount = Number(full[1].replace(/\D/g, ""));
    index = full.index;
  } else if (bare || alone) {
    amount = Number((bare ?? alone)[1]) * million;
    index = bare ? bare.index + bare[0].length : 0;
  }
  if (!amount || amount < 2 * million) return null;

  const before = text.slice(Math.max(0, index - 22), index);
  const after = text.slice(index, index + 34);
  if (/\b(?:duoi|toi da|khong qua|max|it hon|re hon)\b[^.]*$/.test(before) || /\b(?:tro xuong|tro lai|do lai|do xuong)\b/.test(after)) return { max: amount };
  if (/\b(?:tren|hon|toi thieu|it nhat|tu)\b[^.]*$/.test(before) || /\btro len\b/.test(after)) return { min: amount };
  // "Khoảng 20 triệu" leaves a little room above the number.
  return { max: Math.round(amount * 1.1), about: amount };
}

function readFilters(text) {
  const filters = {};
  const ram = /\bram\s*(?:tu\s*|toi thieu\s*|it nhat\s*)?(\d{1,3})(?!\d)|(\d{1,3})\s*(?:gb|g)?\s*ram\b/.exec(text);
  if (ram) filters.ram = Number(ram[1] ?? ram[2]);
  const terabytes = /(\d)\s*(?:tb|tera)\b/.exec(text);
  const gigabytes = /\b(?:ssd|o cung|bo nho)\s*(?:tu\s*)?(\d{3,4})(?!\d)|\b(128|256|512)\s*(?:gb|g)\b/.exec(text);
  if (terabytes) filters.storage = Number(terabytes[1]) * 1024;
  else if (gigabytes) filters.storage = Number(gigabytes[1] ?? gigabytes[2]);
  const refresh = /(\d{2,3})\s*hz\b/.exec(text);
  if (refresh) filters.refresh = Number(refresh[1]);
  const screen = /(duoi|nho hon|tren|lon hon|tu)?\s*(\d{2}(?:[.,]\d)?)\s*inch\b/.exec(text);
  if (screen) {
    const size = number(screen[2]);
    filters.screen = /duoi|nho/.test(screen[1] ?? "") ? [0, size - 0.01] : screen[1] ? [size, 99] : [size - 0.5, size + 0.5];
  }
  const weight = /(\d(?:[.,]\d+)?)\s*(?:kg|ky|ki)\b/.exec(text);
  if (weight) filters.weight = number(weight[1]);
  const model = /\b(rtx|gtx)\s*(\d{4})\b/.exec(text);
  if (model) filters.gpuModel = `${model[1].toUpperCase()} ${model[2]}`;
  else if (mentions(text, /\b(?:card (?:do hoa )?roi|card man hinh roi|do hoa roi|vga roi|rtx|gtx)\b/)) filters.gpu = true;
  return filters;
}

function readPriorities(text, original) {
  // Without accents "nhẹ" and "nhé" look the same, so a lone "nhe" is only trusted in accented text.
  const accented = /[\p{M}đ]/iu.test(original.normalize("NFD"));
  const light = accented ? /(?<!không )(?<!không cần )nhẹ|mỏng/iu.test(original.normalize("NFC")) : /\b(?:gon|mong|may|sieu) nhe\b|\bnhe (?:nhat|hon|nhang)\b/.test(text);
  return {
    portable: light || mentions(text, /\b(?:di chuyen|mang theo|mang di|gon gang|nho gon)\b/),
    battery: mentions(text, /\bpin\b/),
    performance: mentions(text, /\b(?:manh(?! me nhat)|hieu nang|cau hinh cao|muot|nhanh)\b/),
    screen: mentions(text, /\bman hinh (?:dep|lon|to|rong|net|sac net|chuan mau)\b/),
    price: mentions(text, /\b(?:re|tiet kiem|gia tot|gia mem|binh dan|sinh vien ngheo|it tien)\b/)
  };
}

const superlatives = [
  ["cheapest", /\b(?:re nhat|gia thap nhat|thap tien nhat)\b/],
  ["priciest", /\b(?:dat nhat|mac nhat|cao cap nhat|xin nhat|gia cao nhat)\b/],
  ["lightest", /\b(?:nhe nhat|mong nhe nhat|gon nhat)\b/],
  ["battery", /\bpin (?:\S+ ){0,3}?nhat\b/],
  ["strongest", /\b(?:manh nhat|manh me nhat|cau hinh cao nhat|khoe nhat|tot nhat)\b/],
  ["rated", /\b(?:danh gia (?:cao|tot) nhat|duoc danh gia cao)\b/],
  ["popular", /\b(?:ban chay|mua nhieu|pho bien nhat|hot nhat|nhieu nguoi mua)\b/]
];
const readSuperlative = (text) => superlatives.find(([, pattern]) => pattern.test(text))?.[0] ?? null;

/** Finds products named in the text and returns the text without those names. Longer names go first, so "Nexa Air 13 SE" is not read as "Nexa Air 13". */
function readProducts(text, products) {
  let rest = text;
  const found = [];
  for (const product of [...products].sort((a, b) => b.name.length - a.name.length)) {
    const name = plain(product.name).trim();
    const index = rest.indexOf(` ${name}`);
    if (index < 0 || /[a-z0-9]/.test(rest[index + name.length + 1] ?? " ")) continue;
    found.push({ product, index: text.indexOf(name) });
    rest = rest.replace(name, " # ".padEnd(name.length));
  }
  return { named: found.sort((a, b) => a.index - b.index).map(({ product }) => product), rest };
}

/** Laptops shown earlier that the customer points at: "máy này", "máy thứ hai", "các máy trên". */
function readReferences(text, shown) {
  if (!shown.length) return [];
  // "máy đồ họa" and "máy trên 20 triệu" describe a wish, not a laptop shown before.
  if (/\b(?:cac|nhung|hai|ba|2|3)\s+(?:may|cai|con|mau|laptop)\s+(?:nay|tren(?! \d)|do(?! hoa)|kia|vua)\b|\bca (?:hai|ba|2|3)\b/.test(text)) return shown.slice(0, 3);
  const ordinal = /\b(?:thu|so)\s+(nhat|mot|hai|ba|[1-3])\b/.exec(text)?.[1];
  if (ordinal) return [shown[{ nhat: 0, mot: 0, 1: 0, hai: 1, 2: 1, ba: 2, 3: 2 }[ordinal]]].filter(Boolean);
  if (/\b(?:dau tien|(?:may|cai|con|mau) (?:nay|do(?! hoa)|kia|tren(?! \d)|vua roi|ay))\b|\bno\b/.test(text)) return [shown[0]];
  return [];
}

function readBrand(text, products, shopName) {
  for (const brand of new Set(products.map((product) => product.brand))) {
    const name = plain(brand).trim();
    if (!name) continue;
    // A shop may share its name with a brand; then only "hãng Nexa" or "laptop Nexa" means the brand.
    const prefix = name === plain(shopName).trim() ? "(?:hang|thuong hieu|laptop|may|dong)\\s+" : "";
    if (mentions(text, new RegExp(`\\b${prefix}${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`))) return brand;
  }
  return null;
}

module.exports = { plain, mentions, readPurposes, readBudget, readFilters, readPriorities, readSuperlative, readProducts, readReferences, readBrand };
