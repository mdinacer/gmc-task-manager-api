const Task = require("../models/Task");
const AppError = require("../utils/AppError");
const catchAsync = require("../utils/catchAsync");

async function findOwnedTask(taskId, userId, action) {
  const task = await Task.findById(taskId);

  if (!task) {
    throw new AppError("Task not found", 404);
  }

  if (!task.owner.equals(userId)) {
    throw new AppError(
      `You do not have permission to ${action} this task`,
      403
    );
  }

  return task;
}

const createTask = catchAsync(async (req, res, next) => {
  const { title, description, completed } = req.body;

  if (typeof title !== "string" || !title.trim()) {
    return next(new AppError("Task title is required", 400));
  }

  const task = await Task.create({
    title,
    description: typeof description === "string" ? description : "",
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

const getTaskById = catchAsync(async (req, res) => {
  const task = await findOwnedTask(req.params.id, req.user._id, "access");

  return res.status(200).json({
    status: "success",
    task,
  });
});

const deleteTask = catchAsync(async (req, res) => {
  const task = await findOwnedTask(req.params.id, req.user._id, "delete");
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
