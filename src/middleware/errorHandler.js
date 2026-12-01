const AppError = require("../utils/AppError");

function handleCastError(err) {
  return new AppError(`Invalid ${err.path}: ${err.value}`, 400);
}

function handleDuplicateFields(err) {
  const fields = err.keyValue ? Object.keys(err.keyValue).join(", ") : "field";
  return new AppError(`Duplicate value for ${fields}`, 409);
}

function handleValidationError(err) {
  const messages = Object.values(err.errors).map((item) => item.message);
  return new AppError(messages.join(". "), 400);
}

function errorHandler(err, req, res, next) {
  let error = err;

  if (err.name === "CastError") error = handleCastError(err);
  if (err.code === 11000) error = handleDuplicateFields(err);
  if (err.name === "ValidationError") error = handleValidationError(err);
  if (err.name === "JsonWebTokenError") {
    error = new AppError("Invalid token. Please log in again.", 401);
  }
  if (err.name === "TokenExpiredError") {
    error = new AppError("Your token has expired. Please log in again.", 401);
  }

  const statusCode = error.statusCode || 500;
  const status = error.status || "error";

  if (error.isOperational) {
    return res.status(statusCode).json({
      status,
      message: error.message,
      ...(process.env.NODE_ENV === "development" && { stack: err.stack }),
    });
  }

  if (process.env.NODE_ENV !== "test") {
    console.error("Unexpected error:", err);
  }

  return res.status(500).json({
    status: "error",
    message: "Something went wrong",
  });
}

module.exports = errorHandler;
