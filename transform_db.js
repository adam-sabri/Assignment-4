require("dotenv").config();
const mongodb = require("mongodb");

const MongoClient = mongodb.MongoClient;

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
 * Step 1:
 * Add empty employees array to each shift
 * @returns {Promise<void>}
 */
async function createEmptyEmployeesArray() {
  const database = await connect();

  await database.collection("shifts").updateMany(
    {},
    { $set: { employees: [] } }
  );

  console.log("Step 1 complete: empty employees arrays added to shifts");
}

/**
 * Step 2:
 * Read assignments and embed employee ObjectIds into shifts.employees
 * @returns {Promise<void>}
 */
async function embedEmployeesInShifts() {
  const database = await connect();

  const assignments = await database.collection("assignments").find().toArray();

  for (let i = 0; i < assignments.length; i++) {
    const oneAssignment = assignments[i];

    const employee = await database.collection("employees").findOne({
      employeeId: oneAssignment.employeeId
    });

    const shift = await database.collection("shifts").findOne({
      shiftId: oneAssignment.shiftId
    });

    if (employee && shift) {
      await database.collection("shifts").updateOne(
        { _id: shift._id },
        { $addToSet: { employees: employee._id } }
      );
    }
  }

  console.log("Step 2 complete: employee ObjectIds embedded in shifts");
}

/**
 * Step 3:
 * Remove old relational-style data
 * @returns {Promise<void>}
 */
async function removeOldItems() {
  const database = await connect();

  await database.collection("employees").updateMany(
    {},
    { $unset: { employeeId: "" } }
  );

  await database.collection("shifts").updateMany(
    {},
    { $unset: { shiftId: "" } }
  );

  const exists = await database.listCollections({ name: "assignments" }).toArray();

  if (exists.length > 0) {
    await database.collection("assignments").drop();
  }

  console.log("Step 3 complete: old fields removed and assignments dropped");
}

/**
 * Optional helper:
 * Print all collections after transform
 * @returns {Promise<void>}
 */
async function showCounts() {
  const database = await connect();

  const employeeCount = await database.collection("employees").countDocuments();
  const shiftCount = await database.collection("shifts").countDocuments();

  console.log("Employees:", employeeCount);
  console.log("Shifts:", shiftCount);
}

/**
 * Run all steps in order
 * @returns {Promise<void>}
 */
async function run() {
  try {
    await createEmptyEmployeesArray();
    await embedEmployeesInShifts();
    await removeOldItems();
    await showCounts();
    console.log("Database transformation finished");
  } catch (err) {
    console.log(err);
  } finally {
    await client.close();
  }
}

run();

