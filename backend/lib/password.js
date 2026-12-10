const { createHash } = require("node:crypto");
const bcrypt = require("bcrypt");

const PASSWORD_SCHEME = "bcrypt-sha256";

function passwordDigest(password) {
  // A fixed-size digest keeps bcrypt from truncating long or multibyte passwords.
  return createHash("sha256").update(password).digest("base64");
}

function hashPassword(password) {
  return bcrypt.hash(passwordDigest(password), 12);
}

function comparePassword(password, hash) {
  return bcrypt.compare(passwordDigest(password), hash);
}

module.exports = { PASSWORD_SCHEME, hashPassword, comparePassword };
