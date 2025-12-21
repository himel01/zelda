/**
 * Auth Routes
 * Handles user authentication and user listing
 */
const express = require("express");
const router = express.Router();
const { getRegionalDB } = require("../config/database");
const { asyncHandler, AppError } = require("../middleware/errorHandler");

// Get all users for a region (for login dropdown)
router.get("/users", asyncHandler(async (req, res) => {
  const region = req.query.region || "na";
  const regionalDB = getRegionalDB(region);

  const result = await regionalDB.query(
    `SELECT user_id, email, first_name, last_name, user_type 
     FROM users WHERE is_active = true 
     ORDER BY user_type, first_name`
  );

  res.json({ success: true, users: result.rows, region });
}));

// Login - get user by email or user_id
router.post("/login", asyncHandler(async (req, res) => {
  const { email, user_id, region = "na" } = req.body;

  if (!email && !user_id) {
    throw new AppError("Email or user_id is required", 400);
  }

  const regionalDB = getRegionalDB(region);

  let result;
  if (user_id) {
    result = await regionalDB.query(
      `SELECT user_id, email, first_name, last_name, user_type 
       FROM users WHERE user_id = $1 AND is_active = true`,
      [user_id]
    );
  } else {
    result = await regionalDB.query(
      `SELECT user_id, email, first_name, last_name, user_type 
       FROM users WHERE email = $1 AND is_active = true`,
      [email]
    );
  }

  if (result.rowCount === 0) {
    throw new AppError("User not found", 404);
  }

  res.json({ success: true, user: result.rows[0], region });
}));

module.exports = router;
