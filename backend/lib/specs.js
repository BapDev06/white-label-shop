const patterns = {
  cpu: /\b((?:Intel\s+)?Core\s+(?:Ultra\s+)?i?[3579](?:[-\s]\d{3,5}[A-Z]{0,2})?|(?:AMD\s+)?Ryzen\s+(?:AI\s+)?[3579](?:\s+\d{3,4}[A-Z]{0,2})?|(?:Apple\s+)?M[1-9](?:\s+(?:Pro|Max|Ultra))?|Snapdragon\s+X(?:\s+(?:Elite|Plus))?)(?![\w])/i,
  gpu: /\b((?:GeForce\s+)?(?:RTX|GTX)\s*\d{4}(?:\s*Ti)?|Radeon\s+RX\s*\d{4}[A-Z]{0,2})\b/i,
  ram: /RAM\s*(\d{1,3})\s*GB|(\d{1,3})\s*GB\s*RAM/i,
  storage: /(?:SSD|NVMe)\s*(\d+(?:[.,]\d+)?)\s*(GB|TB)|(\d+(?:[.,]\d+)?)\s*(GB|TB)\s*(?:SSD|NVMe)/i,
  screen: /(\d{2}(?:[.,]\d)?)\s*(?:inch|")/i,
  refresh: /(\d{2,3})\s*Hz/i
};

/** Reads the structured fields out of a free-text line such as "Core 7 · RAM 16 GB · SSD 512 GB". */
function parseSpecifications(source) {
  const match = (name) => patterns[name].exec(source ?? "");
  const number = (value) => value == null ? null : Number(value.replace(",", "."));
  const ram = match("ram");
  const storage = match("storage");
  const size = number(storage?.[1] ?? storage?.[3]);
  const unit = (storage?.[2] ?? storage?.[4])?.toUpperCase();
  return {
    cpu: match("cpu")?.[1].trim() ?? "",
    gpu: match("gpu")?.[1].trim() ?? "",
    ram_gb: number(ram?.[1] ?? ram?.[2]),
    storage_gb: size == null ? null : Math.round(unit === "TB" ? size * 1024 : size),
    screen_inch: number(match("screen")?.[1]),
    refresh_hz: number(match("refresh")?.[1])
  };
}

module.exports = { parseSpecifications };
