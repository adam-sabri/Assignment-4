require("dotenv").config();
const express = require("express");
const exphbs = require("express-handlebars");
const path = require("path");
const fs = require("fs");
const business = require("./business");

const app = express();

app.use(express.urlencoded({ extended: false }));

app.engine("handlebars", exphbs.engine());
app.set("view engine", "handlebars");

/**
 * Parse cookies from request headers
 * @param {Object} req
 * @returns {Object}
 */
function parseCookies(req) {
  const result = {};
  const raw = req.headers.cookie;

  if (!raw) {
    return result;
  }

  const parts = raw.split(";");

  for (let i = 0; i < parts.length; i++) {
    const one = parts[i].trim();
    const eq = one.indexOf("=");

    if (eq !== -1) {
      const key = one.substring(0, eq);
      const value = one.substring(eq + 1);
      result[key] = decodeURIComponent(value);
    }
  }

  return result;
}

/**
 * Set session cookie
 * @param {Object} res
 * @param {string} sessionKey
 * @returns {void}
 */
function setSessionCookie(res, sessionKey) {
  res.setHeader(
    "Set-Cookie",
    "sessionKey=" +
      encodeURIComponent(sessionKey) +
      "; Max-Age=300; HttpOnly; Path=/; SameSite=Lax"
  );
}

/**
 * Clear session cookie
 * @param {Object} res
 * @returns {void}
 */
function clearSessionCookie(res) {
  res.setHeader(
    "Set-Cookie",
    "sessionKey=; Max-Age=0; HttpOnly; Path=/; SameSite=Lax"
  );
}

/**
 * Escape text for SVG placeholder
 * @param {string} text
 * @returns {string}
 */
function escapeForSvg(text) {
  if (!text) {
    return "No Photo";
  }

  let result = text;
  result = result.replace(/&/g, "&amp;");
  result = result.replace(/</g, "&lt;");
  result = result.replace(/>/g, "&gt;");
  result = result.replace(/"/g, "&quot;");
  result = result.replace(/'/g, "&apos;");
  return result;
}

/**
 * Build SVG placeholder image
 * @param {string} name
 * @returns {string}
 */
function buildPhotoPlaceholder(name) {
  const safeName = escapeForSvg(name || "No Photo");

  return `
  <svg xmlns="http://www.w3.org/2000/svg" width="260" height="260">
    <rect width="100%" height="100%" fill="#dddddd"/>
    <circle cx="130" cy="90" r="45" fill="#bbbbbb"/>
    <rect x="55" y="150" width="150" height="70" rx="20" fill="#bbbbbb"/>
    <text x="130" y="240" text-anchor="middle" font-size="18" fill="#333333">${safeName}</text>
  </svg>
  `;
}

/**
 * Session middleware
 * - reads cookie
 * - checks session
 * - refreshes expiry by 5 minutes
 */
app.use(async function sessionMiddleware(req, res, next) {
  req.username = null;
  req.sessionKey = null;
  res.locals.username = null;

  const cookies = parseCookies(req);
  const sessionKey = cookies.sessionKey;

  if (!sessionKey) {
    next();
    return;
  }

  const session = await business.getSession(sessionKey);

  if (!session) {
    clearSessionCookie(res);
    next();
    return;
  }

  const now = new Date();

  if (new Date(session.expiry) <= now) {
    await business.logoutSession(sessionKey);
    clearSessionCookie(res);
    next();
    return;
  }

  const newExpiry = new Date(Date.now() + 1000 * 60 * 5);
  await business.extendSession(sessionKey, newExpiry);
  setSessionCookie(res, sessionKey);

  req.username = session.username;
  req.sessionKey = sessionKey;
  res.locals.username = session.username;

  next();
});

/**
 * Security log middleware
 * Logs every request
 */
app.use(async function securityLogMiddleware(req, res, next) {
  let knownUsername = req.username;

  if (!knownUsername && req.path === "/login" && req.method === "POST") {
    if (req.body.username) {
      knownUsername = req.body.username.trim();
    }
  }

  await business.logSecurityAccess(
    knownUsername,
    req.originalUrl,
    req.method
  );

  next();
});

/**
 * Authorization middleware
 * Protect all routes except /login and /logout
 */
app.use(function authMiddleware(req, res, next) {
  if (req.path === "/login" || req.path === "/logout") {
    next();
    return;
  }

  if (!req.username) {
    res.redirect("/login?message=" + encodeURIComponent("Please log in first"));
    return;
  }

  next();
});

/**
 * Login page
 */
app.get("/login", function (req, res) {
  if (req.username) {
    res.redirect("/");
    return;
  }

  const message = req.query.message || "";
  res.render("login", { message });
});

/**
 * Login submit
 */
app.post("/login", async function (req, res) {
  let username = "";
  let password = "";

  if (req.body.username) {
    username = req.body.username.trim();
  }

  if (req.body.password) {
    password = req.body.password.trim();
  }

  const sessionData = await business.attemptLogin(username, password);

  if (!sessionData) {
    res.redirect(
      "/login?message=" +
        encodeURIComponent("Invalid username or password")
    );
    return;
  }

  setSessionCookie(res, sessionData.sessionKey);
  res.redirect("/");
});

/**
 * Logout page
 */
app.get("/logout", async function (req, res) {
  if (req.sessionKey) {
    await business.logoutSession(req.sessionKey);
  }

  clearSessionCookie(res);
  req.username = null;
  res.locals.username = null;

  res.render("logout", {
    message: "You have been logged out."
  });
});

/**
 * Home page
 */
app.get("/", async function (req, res) {
  const employees = await business.getEmployees();
  res.render("home", { employees });
});

/**
 * Employee details
 */
app.get("/employee/:id", async function (req, res) {
  const id = req.params.id;
  const data = await business.getEmployeeDetails(id);
  res.render("details", data);
});

/**
 * Protected employee photo route
 */
app.get("/employee/:id/photo", async function (req, res) {
  const id = req.params.id;
  const employee = await business.getEmployeeById(id);

  if (!employee) {
    res.status(404).type("image/svg+xml").send(buildPhotoPlaceholder("Not Found"));
    return;
  }

  if (employee.photo) {
    const fullPath = path.join(__dirname, "photos", employee.photo);

    if (fs.existsSync(fullPath)) {
      res.sendFile(fullPath);
      return;
    }
  }

  res.type("image/svg+xml").send(buildPhotoPlaceholder(employee.name));
});

/**
 * Edit employee page
 */
app.get("/edit/:id", async function (req, res) {
  const id = req.params.id;
  const employee = await business.getEmployeeById(id);

  if (!employee) {
    res.render("details", { employee: null, shifts: [] });
    return;
  }

  res.render("edit", { employee, message: "" });
});

/**
 * Edit employee submit
 */
app.post("/edit/:id", async function (req, res) {
  const id = req.params.id;
  let name = "";
  let phone = "";

  if (req.body.name) {
    name = req.body.name.trim();
  }

  if (req.body.phone) {
    phone = req.body.phone.trim();
  }

  const ok = await business.updateEmployee(id, name, phone);

  if (!ok) {
    const employee = await business.getEmployeeById(id);

    if (!employee) {
      res.render("details", { employee: null, shifts: [] });
      return;
    }

    employee.name = name;
    employee.phone = phone;

    res.render("edit", {
      employee: employee,
      message: "Validation failed. Phone must match 1234-5678."
    });
    return;
  }

  res.redirect("/");
});

app.listen(8000, function () {
  console.log("Server running on http://localhost:8000");
});