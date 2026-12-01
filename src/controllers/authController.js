const jwt = require("jsonwebtoken");
const User = require("../models/User");
const AppError = require("../utils/AppError");
const catchAsync = require("../utils/catchAsync");

function signToken(userId) {
  return jwt.sign({ id: userId }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || "7d",
  });
}

function cookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 7 * 24 * 60 * 60 * 1000,
  };
}

function formatUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    provider: user.provider,
  };
}

function sendAuthCookie(user, statusCode, res) {
  const token = signToken(user._id);
  res.cookie("token", token, cookieOptions());

  return res.status(statusCode).json({
    status: "success",
    user: formatUser(user),
  });
}

const signup = catchAsync(async (req, res, next) => {
  const { name, email, password } = req.body;

  if (
    typeof name !== "string" ||
    typeof email !== "string" ||
    typeof password !== "string" ||
    !name.trim() ||
    !email.trim() ||
    !password
  ) {
    return next(
      new AppError("Name, email, and password are required", 400)
    );
  }

  const existing = await User.findOne({ email: email.toLowerCase().trim() });
  if (existing) {
    return next(new AppError("An account with this email already exists", 409));
  }

  const user = await User.create({
    name,
    email,
    password,
    provider: "local",
  });

  return sendAuthCookie(user, 201, res);
});

const login = catchAsync(async (req, res, next) => {
  const { email, password } = req.body;

  if (
    typeof email !== "string" ||
    typeof password !== "string" ||
    !email.trim() ||
    !password
  ) {
    return next(new AppError("Email and password are required", 400));
  }

  const user = await User.findOne({
    email: email.toLowerCase().trim(),
  }).select("+password");

  if (!user || !(await user.comparePassword(password))) {
    return next(new AppError("Invalid email or password", 401));
  }

  return sendAuthCookie(user, 200, res);
});

function logout(req, res) {
  res.clearCookie("token", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
  });

  return res.status(200).json({
    status: "success",
    message: "Logged out",
  });
}

function getMe(req, res) {
  return res.status(200).json({
    status: "success",
    user: formatUser(req.user),
  });
}

function googleCallback(req, res, next) {
  if (!req.user) {
    return next(new AppError("Google authentication failed", 401));
  }

  const token = signToken(req.user._id);
  res.cookie("token", token, cookieOptions());

  if (process.env.GOOGLE_SUCCESS_REDIRECT) {
    return res.redirect(process.env.GOOGLE_SUCCESS_REDIRECT);
  }

  return res.status(200).json({
    status: "success",
    user: formatUser(req.user),
  });
}

module.exports = {
  signup,
  login,
  logout,
  getMe,
  googleCallback,
};
