// Reset the built-in demo database to a fresh seeded state.
const fs = require("fs");
const path = require("path");
const file = path.join(__dirname, "..", "data", "db.json");
if (fs.existsSync(file)) { fs.unlinkSync(file); console.log("Deleted server/data/db.json — next start re-seeds 180 days of sales history."); }
else console.log("No local database file found (MongoDB mode seeds automatically when empty).");
