const { describe, it, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const request = require("supertest");
const { MongoMemoryServer } = require("mongodb-memory-server");

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test_secret_key_for_ci_only";
process.env.JWT_EXPIRES_IN = "1d";

const app = require("../src/app");
const User = require("../src/models/User");
const Task = require("../src/models/Task");

let mongoServer;

before(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
});

after(async () => {
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

beforeEach(async () => {
  await User.deleteMany({});
  await Task.deleteMany({});
});

describe("Task Manager API", () => {
  it("sets security headers via helmet on health check", async () => {
    const res = await request(app).get("/health");
    assert.equal(res.status, 200);
    assert.equal(res.body.status, "ok");
    assert.equal(res.headers["x-content-type-options"], "nosniff");
  });

  it("signs up a user, sets an HTTP-only JWT cookie, and prevents duplicate emails", async () => {
    const res = await request(app).post("/auth/signup").send({
      name: "Yasmine",
      email: "yasmine@example.com",
      password: "password123",
    });

    assert.equal(res.status, 201);
    assert.equal(res.body.user.email, "yasmine@example.com");
    assert.equal(res.body.user.password, undefined);

    const cookies = res.headers["set-cookie"];
    assert.ok(cookies && cookies.some((c) => c.startsWith("token=") && c.includes("HttpOnly")));

    const dup = await request(app).post("/auth/signup").send({
      name: "Yasmine",
      email: "yasmine@example.com",
      password: "password123",
    });
    assert.equal(dup.status, 409);
  });

  it("logs in with valid credentials and rejects invalid ones", async () => {
    await request(app).post("/auth/signup").send({
      name: "Karim",
      email: "karim@example.com",
      password: "secret123",
    });

    const bad = await request(app).post("/auth/login").send({
      email: "karim@example.com",
      password: "wrongpassword",
    });
    assert.equal(bad.status, 401);

    const ok = await request(app).post("/auth/login").send({
      email: "karim@example.com",
      password: "secret123",
    });
    assert.equal(ok.status, 200);
    assert.ok(ok.headers["set-cookie"].some((c) => c.startsWith("token=") && c.includes("HttpOnly")));
  });

  it("protects /tasks routes and enforces task ownership", async () => {
    const unauth = await request(app).get("/tasks");
    assert.equal(unauth.status, 401);

    const agentA = request.agent(app);
    await agentA.post("/auth/signup").send({
      name: "Alice",
      email: "alice@example.com",
      password: "password123",
    });

    const agentB = request.agent(app);
    await agentB.post("/auth/signup").send({
      name: "Bob",
      email: "bob@example.com",
      password: "password123",
    });

    const created = await agentA.post("/tasks").send({
      title: "Finish checkpoint",
      description: "Write tests and push repo",
    });
    assert.equal(created.status, 201);
    const taskId = created.body.task._id;

    // Owner sees their task
    const listA = await agentA.get("/tasks");
    assert.equal(listA.status, 200);
    assert.equal(listA.body.results, 1);

    // Other user does not see Alice's task in their list
    const listB = await agentB.get("/tasks");
    assert.equal(listB.status, 200);
    assert.equal(listB.body.results, 0);

    // Other user cannot access or delete Alice's task
    const accessB = await agentB.get(`/tasks/${taskId}`);
    assert.equal(accessB.status, 403);

    const deleteB = await agentB.delete(`/tasks/${taskId}`);
    assert.equal(deleteB.status, 403);

    // Owner can delete their task
    const deleteA = await agentA.delete(`/tasks/${taskId}`);
    assert.equal(deleteA.status, 200);

    const afterDelete = await agentA.get(`/tasks/${taskId}`);
    assert.equal(afterDelete.status, 404);
  });

  it("handles invalid task IDs cleanly via centralized error middleware", async () => {
    const agent = request.agent(app);
    await agent.post("/auth/signup").send({
      name: "Nabil",
      email: "nabil@example.com",
      password: "password123",
    });

    const res = await agent.get("/tasks/not-a-valid-object-id");
    assert.equal(res.status, 400);
    assert.equal(res.body.status, "fail");
  });

  it("sanitizes XSS payloads and strips MongoDB operator injection", async () => {
    const agent = request.agent(app);
    await agent.post("/auth/signup").send({
      name: "Sara",
      email: "sara@example.com",
      password: "password123",
    });

    const res = await agent.post("/tasks").send({
      title: '<script>alert("xss")</script>Clean task',
      description: "Normal description",
    });
    assert.equal(res.status, 201);
    assert.ok(!res.body.task.title.includes("<script>"));

    // $gt operator should be stripped by express-mongo-sanitize before reaching login
    const injection = await request(app).post("/auth/login").send({
      email: { $gt: "" },
      password: "password123",
    });
    assert.equal(injection.status, 400);
  });

  it("clears the JWT cookie on logout and returns 404 for unknown routes", async () => {
    const res = await request(app).post("/auth/logout");
    assert.equal(res.status, 200);
    assert.ok(res.headers["set-cookie"].some((c) => c.startsWith("token=;")));

    const missing = await request(app).get("/non-existent");
    assert.equal(missing.status, 404);
  });

  it("returns current user on /auth/me and handles Google OAuth strategy initialization", async () => {
    const agent = request.agent(app);
    await agent.post("/auth/signup").send({
      name: "Lina",
      email: "lina@example.com",
      password: "password123",
    });

    const me = await agent.get("/auth/me");
    assert.equal(me.status, 200);
    assert.equal(me.body.user.email, "lina@example.com");

    const googleUnconfigured = await request(app).get("/auth/google");
    assert.equal(googleUnconfigured.status, 503);

    process.env.GOOGLE_CLIENT_ID = "dummy-client-id";
    process.env.GOOGLE_CLIENT_SECRET = "dummy-client-secret";
    const { configurePassport } = require("../src/config/passport");
    assert.doesNotThrow(() => configurePassport());
    delete process.env.GOOGLE_CLIENT_ID;
    delete process.env.GOOGLE_CLIENT_SECRET;
  });

  it("rate-limits repeated login attempts", async () => {
    let lastStatus = 200;
    for (let i = 0; i < 11; i += 1) {
      const res = await request(app).post("/auth/login").send({
        email: "nobody@example.com",
        password: "wrong",
      });
      lastStatus = res.status;
    }
    assert.equal(lastStatus, 429);
  });
});
