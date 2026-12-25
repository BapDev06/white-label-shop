const { randomUUID } = require("node:crypto");
const { mkdir, writeFile } = require("node:fs/promises");
const path = require("node:path");
const express = require("express");
const { HttpError } = require("../lib/validation");

const uploadDirectory = path.resolve(process.env.UPLOAD_DIR ?? path.join(__dirname, "../../uploads"));

/** The type comes from the file's leading bytes, because the Content-Type header is chosen by the client. */
function imageExtension(data) {
  if (data.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return "jpg";
  if (data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (data.toString("latin1", 0, 4) === "RIFF" && data.toString("latin1", 8, 12) === "WEBP") return "webp";
  return null;
}

const readImage = express.raw({ type: ["image/jpeg", "image/png", "image/webp"], limit: "5mb" });

async function upload(req, res) {
  const extension = Buffer.isBuffer(req.body) ? imageExtension(req.body) : null;
  if (!extension) throw new HttpError(400, "Hãy chọn ảnh JPG, PNG hoặc WebP, tối đa 5 MB.");
  await mkdir(uploadDirectory, { recursive: true });
  const name = `${randomUUID()}.${extension}`;
  await writeFile(path.join(uploadDirectory, name), req.body, { flag: "wx" });
  res.status(201).json({ url: `/uploads/${name}` });
}

module.exports = { uploadDirectory, readImage, upload };
