const mongodb = require("mongodb");

const MongoClient = mongodb.MongoClient;
const ObjectId = mongodb.ObjectId;

const url = process.env.MONGO_URL;
const client = new MongoClient(url);

let db;

/**
 * Connect to MongoDB
 * @returns {Promise<Object>}
 */
async function connect() {
  if (!db) {
    await client.connect();
    db = client.db("infs3201_winter2026");
  }

  return db;
}

/**
 * Get all employees
 * @returns {Promise<Array>}
 */
async function getEmployees() {
  const database = await connect();
  return await database.collection("employees").find().sort({ name: 1 }).toArray();
}

/**
 * Get one employee by _id
 * @param {string} id
 * @returns {Promise<Object|null>}
 */
async function getEmployeeById(id) {
  if (!ObjectId.isValid(id)) {
    return null;
  }

  const database = await connect();
  return await database.collection("employees").findOne({
    _id: new ObjectId(id)
  });
}

/**
 * Update one employee
 * @param {string} id
 * @param {string} name
 * @param {string} phone
 * @returns {Promise<boolean>}
 */
async function updateEmployee(id, name, phone) {
  if (!ObjectId.isValid(id)) {
    return false;
  }

  const database = await connect();

  const result = await database.collection("employees").updateOne(
    { _id: new ObjectId(id) },
    { $set: { name: name, phone: phone } }
  );

  return result.modifiedCount === 1 || result.matchedCount === 1;
}

/**
 * Get employee shifts by embedded employee ObjectId
 * @param {string} id
 * @returns {Promise<Array>}
 */
async function getEmployeeShifts(id) {
  if (!ObjectId.isValid(id)) {
    return [];
  }

  const database = await connect();

  const shifts = await database.collection("shifts").find({
    employees: new ObjectId(id)
  }).toArray();

  shifts.sort(function (a, b) {
    if (a.date < b.date) return -1;
    if (a.date > b.date) return 1;
    if (a.startTime < b.startTime) return -1;
    if (a.startTime > b.startTime) return 1;
    return 0;
  });

  return shifts;
}

/**
 * Get one user by username
 * @param {string} username
 * @returns {Promise<Object|null>}
 */
async function getUserByUsername(username) {
  const database = await connect();
  return await database.collection("users").findOne({ username: username });
}

/**
 * Create a new session
 * @param {Object} sessionData
 * @returns {Promise<void>}
 */
async function createSession(sessionData) {
  const database = await connect();
  await database.collection("sessions").insertOne(sessionData);
}

/**
 * Get session by key
 * @param {string} sessionKey
 * @returns {Promise<Object|null>}
 */
async function getSessionByKey(sessionKey) {
  const database = await connect();
  return await database.collection("sessions").findOne({ sessionKey: sessionKey });
}

/**
 * Update session expiry
 * @param {string} sessionKey
 * @param {Date} newExpiry
 * @returns {Promise<void>}
 */
async function updateSessionExpiry(sessionKey, newExpiry) {
  const database = await connect();

  await database.collection("sessions").updateOne(
    { sessionKey: sessionKey },
    { $set: { expiry: newExpiry } }
  );
}

/**
 * Delete a session
 * @param {string} sessionKey
 * @returns {Promise<void>}
 */
async function deleteSession(sessionKey) {
  const database = await connect();
  await database.collection("sessions").deleteOne({ sessionKey: sessionKey });
}

/**
 * Insert one security log entry
 * @param {Object} entry
 * @returns {Promise<void>}
 */
async function insertSecurityLog(entry) {
  const database = await connect();
  await database.collection("security_log").insertOne(entry);
}

module.exports = {
  getEmployees,
  getEmployeeById,
  updateEmployee,
  getEmployeeShifts,
  getUserByUsername,
  createSession,
  getSessionByKey,
  updateSessionExpiry,
  deleteSession,
  insertSecurityLog
};