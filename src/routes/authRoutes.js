const express = require("express");
const passport = require("passport");
const authController = require("../controllers/authController");
const verifyToken = require("../middleware/verifyToken");
const { loginLimiter } = require("../middleware/rateLimiter");
const { isGoogleConfigured } = require("../config/passport");
const AppError = require("../utils/AppError");

const router = express.Router();

function requireGoogleConfig(req, res, next) {
  if (!isGoogleConfigured()) {
    return next(new AppError("Google OAuth is not configured on the server", 503));
  }
  return next();
}

router.post("/signup", authController.signup);
router.post("/login", loginLimiter, authController.login);
router.post("/logout", authController.logout);
router.get("/me", verifyToken, authController.getMe);

router.get(
  "/google",
  requireGoogleConfig,
  passport.authenticate("google", {
    scope: ["profile", "email"],
    session: false,
  })
);

router.get(
  "/google/callback",
  requireGoogleConfig,
  passport.authenticate("google", {
    session: false,
    failureRedirect: "/auth/google/failure",
  }),
  authController.googleCallback
);

router.get("/google/failure", (req, res, next) => {
  next(new AppError("Google authentication failed", 401));
});

module.exports = router;
