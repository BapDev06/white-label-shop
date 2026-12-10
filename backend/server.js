const express = require("express");
const path = require("path");
const db = require("./config/db");

// Tạo bảng users nếu chưa có
db.query(`CREATE TABLE IF NOT EXISTS users (
    id INT PRIMARY KEY AUTO_INCREMENT,
    name VARCHAR(100),
    email VARCHAR(100) UNIQUE,
    password VARCHAR(255),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
)`, (err) => {
    if (err) console.error("Error creating users table:", err);
    else console.log("Users table ready");
});

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, "../frontend")));

// Trang welcome
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "../frontend/html/welcome.html"));
});

// Trang login
app.get("/login", (req, res) => {
  res.sendFile(path.join(__dirname, "../frontend/html/login.html"));
});

// Trang register
app.get("/register", (req, res) => {
  res.sendFile(path.join(__dirname, "../frontend/html/register.html"));
});


// ================= REGISTER =================
app.post("/register", (req, res) => {
  const { name, email, password } = req.body;

  const sql = "INSERT INTO users (name, email, password) VALUES (?, ?, ?)";
  db.query(sql, [name, email, password], (err) => {
    if (err) return res.send("Email already exists!");
    res.redirect("/login");
  });
});

// API LOGIN
app.post("/api/login", (req, res) => {
  const { email, password } = req.body;

  const sql = "SELECT * FROM users WHERE email = ?";
  db.query(sql, [email], (err, results) => {
    if (err) return res.json({ success:false, message:"Server error" });

    if (results.length === 0) {
      return res.json({
        success:false,
        message:"Account does not exist. Please register."
      });
    }

    const user = results[0];

    if (user.password !== password) {
      return res.json({
        success:false,
        message:"Incorrect password."
      });
    }

    res.json({ success:true });
  });
});

// Trang chủ laptop
app.get("/home", (req, res) => {
  res.sendFile(path.join(__dirname, "../frontend/html/index.html"));
});

app.listen(3000, () => {
  console.log("Server running at http://localhost:3000");
});