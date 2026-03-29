const crypto = require("crypto");
const p = require("./persistence");

/**
 * Hash a password with SHA-256
 * @param {string} text
 * @returns {string}
 */
function sha256(text) {
  return crypto.createHash("sha256").update(text).digest("hex");
}

/**
 * Get all employees
 * @returns {Promise<Array>}
 */
async function getEmployees() {
  const employees = await p.getEmployees();

  for (let i = 0; i < employees.length; i++) {
    employees[i].idString = String(employees[i]._id);
  }

  return employees;
}

/**
 * Get employee by ObjectId string
 * @param {string} id
 * @returns {Promise<Object|null>}
 */
async function getEmployeeById(id) {
  const employee = await p.getEmployeeById(id);

  if (!employee) {
    return null;
  }

  employee.idString = String(employee._id);
  return employee;
}

/**
 * Get employee details with shifts
 * @param {string} id
 * @returns {Promise<Object>}
 */
async function getEmployeeDetails(id) {
  const employee = await getEmployeeById(id);

  if (!employee) {
    return { employee: null, shifts: [] };
  }

  const shifts = await p.getEmployeeShifts(id);

  for (let i = 0; i < shifts.length; i++) {
    const hour = Number(shifts[i].startTime.substring(0, 2));

    if (hour < 12) {
      shifts[i].morning = true;
    }

    shifts[i].idString = String(shifts[i]._id);
  }

  return { employee, shifts };
}

/**
 * Update employee with validation
 * @param {string} id
 * @param {string} name
 * @param {string} phone
 * @returns {Promise<boolean>}
 */
async function updateEmployee(id, name, phone) {
  if (!name) {
    return false;
  }

  const regex = /^\d{4}-\d{4}$/;

  if (!regex.test(phone)) {
    return false;
  }

  const ok = await p.updateEmployee(id, name, phone);
  return ok;
}

/**
 * Attempt login
 * @param {string} username
 * @param {string} password
 * @returns {Promise<Object|null>}
 */
async function attemptLogin(username, password) {
  if (!username || !password) {
    return null;
  }

  const user = await p.getUserByUsername(username);

  if (!user) {
    return null;
  }

  const hashed = sha256(password);

  if (hashed !== user.password) {
    return null;
  }

  const sessionData = {
    sessionKey: crypto.randomUUID(),
    username: user.username,
    expiry: new Date(Date.now() + 1000 * 60 * 5)
  };

  await p.createSession(sessionData);
  return sessionData;
}

/**
 * Get session
 * @param {string} sessionKey
 * @returns {Promise<Object|null>}
 */
async function getSession(sessionKey) {
  if (!sessionKey) {
    return null;
  }

  return await p.getSessionByKey(sessionKey);
}

/**
 * Extend session expiry
 * @param {string} sessionKey
 * @param {Date} newExpiry
 * @returns {Promise<void>}
 */
async function extendSession(sessionKey, newExpiry) {
  await p.updateSessionExpiry(sessionKey, newExpiry);
}

/**
 * Logout session
 * @param {string} sessionKey
 * @returns {Promise<void>}
 */
async function logoutSession(sessionKey) {
  await p.deleteSession(sessionKey);
}

/**
 * Insert security access log entry
 * @param {string|null} username
 * @param {string} url
 * @param {string} method
 * @returns {Promise<void>}
 */
async function logSecurityAccess(username, url, method) {
  const entry = {
    timestamp: new Date(),
    username: username || null,
    urlAccessed: url,
    methodUsed: method
  };

  await p.insertSecurityLog(entry);
}

module.exports = {
  getEmployees,
  getEmployeeById,
  getEmployeeDetails,
  updateEmployee,
  attemptLogin,
  getSession,
  extendSession,
  logoutSession,
  logSecurityAccess
};