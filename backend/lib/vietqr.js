const banks = [
  ["970436", "Vietcombank"], ["970415", "VietinBank"], ["970418", "BIDV"], ["970405", "Agribank"],
  ["970407", "Techcombank"], ["970422", "MB Bank"], ["970416", "ACB"], ["970432", "VPBank"],
  ["970423", "TPBank"], ["970403", "Sacombank"], ["970437", "HDBank"], ["970441", "VIB"],
  ["970443", "SHB"], ["970448", "OCB"], ["970426", "MSB"], ["970440", "SeABank"], ["970431", "Eximbank"]
].map(([bin, name]) => ({ bin, name }));

function field(id, value) {
  return `${id}${String(value.length).padStart(2, "0")}${value}`;
}

/** CRC-16/CCITT-FALSE, required as the last field of every EMVCo QR payload. */
function checksum(text) {
  let crc = 0xffff;
  for (const byte of Buffer.from(text, "utf8")) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit += 1) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

/** Builds the payload locally, so neither the order nor the account number is sent to a third-party QR service. */
function vietQr({ bin, account, amount, content }) {
  const beneficiary = field("00", bin) + field("01", account);
  const merchant = field("00", "A000000727") + field("01", beneficiary) + field("02", "QRIBFTTA");
  const payload = field("00", "01") + field("01", "12") + field("38", merchant) + field("53", "704")
    + field("54", String(amount)) + field("58", "VN") + field("62", field("08", content)) + "6304";
  return payload + checksum(payload);
}

/** Everything a customer needs to transfer money for an order, or null when the shop has no bank account. */
function transferDetails(paymentDetails, order) {
  if (!paymentDetails?.account_number) return null;
  const { bank_bin: bin, account_number: account, account_name: accountName } = paymentDetails;
  const content = `DH${order.id}`;
  return {
    bank: banks.find((bank) => bank.bin === bin)?.name ?? bin,
    account_number: account,
    account_name: accountName,
    amount: order.total_price,
    content,
    qr: vietQr({ bin, account, amount: order.total_price, content })
  };
}

module.exports = { banks, checksum, vietQr, transferDetails };
