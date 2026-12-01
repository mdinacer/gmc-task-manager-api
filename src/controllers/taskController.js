const Task = require("../models/Task");
const AppError = require("../utils/AppError");
const catchAsync = require("../utils/catchAsync");

const createTask = catchAsync(async (req, res, next) => {
  const { title, description, completed } = req.body;

  if (!title || !String(title).trim()) {
    return next(new AppError("Task title is required", 400));
  }

  const task = await Task.create({
    title,
    description,
    completed: Boolean(completed),
    owner: req.user._id,
  });

  return res.status(201).json({
    status: "success",
    task,
  });
});

const getTasks = catchAsync(async (req, res) => {
  const tasks = await Task.find({ owner: req.user._id }).sort("-createdAt");

  return res.status(200).json({
    status: "success",
    results: tasks.length,
    tasks,
  });
});

const getTaskById = catchAsync(async (req, res, next) => {
  const task = await Task.findById(req.params.id);

  if (!task) {
    return next(new AppError("Task not found", 404));
  }

  if (!task.owner.equals(req.user._id)) {
    return next(
      new AppError("You do not have permission to access this task", 403)
    );
  }

  return res.status(200).json({
    status: "success",
    task,
  });
});

const deleteTask = catchAsync(async (req, res, next) => {
  const task = await Task.findById(req.params.id);

  if (!task) {
    return next(new AppError("Task not found", 404));
  }

  if (!task.owner.equals(req.user._id)) {
    return next(
      new AppError("You do not have permission to delete this task", 403)
    );
  }

  await task.deleteOne();

  return res.status(200).json({
    status: "success",
    message: "Task deleted",
  });
});

module.exports = {
  createTask,
  getTasks,
  getTaskById,
  deleteTask,
};
