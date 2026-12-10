const { Router } = require("express");
const auth = require("../controllers/auth.controller");
const { limitAuthAttempts, requireAuth } = require("../middleware/auth");

const router = Router();
router.post("/register", limitAuthAttempts, auth.register);
router.post("/login", limitAuthAttempts, auth.login);
router.post("/logout", auth.logout);
router.get("/me", requireAuth, auth.currentUser);

module.exports = router;
