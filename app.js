// ================== CORE ==================
const express = require("express");
const bodyParser = require("body-parser");
const sqlite3 = require("sqlite3").verbose();
const session = require("express-session");
const bcrypt = require("bcrypt");
const OpenAI = require("openai");

const app = express();
const PORT = process.env.PORT || 3000;

// ================== MIDDLEWARE ==================
app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json());

app.use(
  session({
    secret: "CHANGE_THIS_SECRET",
    resave: false,
    saveUninitialized: false,
  })
);

// ================== OPENAI ==================
const openai = new OpenAI({
  apiKey: process.env.OPENAI_KEY
});

// ================== DATABASE ==================
const db = new sqlite3.Database("./database.db");

db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT,
      email TEXT UNIQUE,
      password TEXT,
      role TEXT
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS providers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      skill TEXT,
      base_price INTEGER,
      active INTEGER
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS leads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT,
      email TEXT,
      service TEXT,
      details TEXT,
      ai_summary TEXT,
      price INTEGER,
      provider_id INTEGER,
      status TEXT
    )
  `);

  // Seed providers (Philippines example)
  db.run(INSERT OR IGNORE INTO providers VALUES (1,'website',500,1));
  db.run(INSERT OR IGNORE INTO providers VALUES (2,'design',300,1));
});

// ================== AUTH ==================
function requireAuth(role) {
  return (req, res, next) => {
    if (!req.session.user) return res.send("Login required");
    if (role && req.session.user.role !== role)
      return res.send("Access denied");
    next();
  };
}

// ================== AI ==================
async function analyzeProject(details) {
  const response = await openai.chat.completions.create({
    model: "gpt-4o-mini",
    messages: [
      { role: "system", content: "Create a professional project summary for a business proposal." },
      { role: "user", content: details }
    ]
  });
  return response.choices[0].message.content;
}

// ================== ROUTES ==================

// HOME
app.get("/", (req, res) => {
  res.send(`
    <h1>Professional Digital Services</h1>
    <p>Serving UK & USA businesses</p>
    <a href="/request">Request a Quote</a>
  `);
});

// REQUEST FORM
app.get("/request", (req, res) => {
  res.send(`
    <h2>Request a Service</h2>
    <form method="POST" action="/submit">
      <input name="name" placeholder="Your Name" required><br><br>
      <input name="email" placeholder="Your Email" required><br><br>
      <select name="service">
        <option value="website">Website Development</option>
        <option value="design">Graphic Design</option>
      </select><br><br>
      <textarea name="details" placeholder="Describe your project" required></textarea><br><br>
      <button type="submit">Get Proposal</button>
    </form>
  `);
});

// SUBMIT
app.post("/submit", async (req, res) => {
  const { name, email, service, details } = req.body;

  const aiSummary = await analyzeProject(details);

  db.get(
    SELECT * FROM providers WHERE skill = ? AND active = 1 LIMIT 1,
    [service],
    (err, provider) => {
      if (!provider) return res.send("No provider available");

      const price = provider.base_price * 3; // YOUR PROFIT

      db.run(
        `INSERT INTO leads (name,email,service,details,ai_summary,price,provider_id,status)
         VALUES (?,?,?,?,?,?,?,?)`,
        [name, email, service, details, aiSummary, price, provider.id, "Quoted"]
      );

      res.send(`
        <h2>Your Proposal</h2>
        <p>${aiSummary}</p>
        <h3>Total Price: $${price}</h3>
        <p>Secure payment via PayPal</p>
        <a href="https://paypal.me/YOURPAYPAL">Pay Now</a>
      `);
    }
  );
});

// ADMIN DASHBOARD
app.get("/admin", requireAuth("admin"), (req, res) => {
  db.all(SELECT * FROM leads, (err, leads) => {
    let html = "<h1>Admin Dashboard</h1>";
    leads.forEach(l => {
      html += <div>${l.name} | ${l.service} | $${l.price} | ${l.status}</div>;
    });
    res.send(html);
  });
});

// ================== START ==================
app.listen(PORT, () => {
  console.log("Server running on port " + PORT);
});