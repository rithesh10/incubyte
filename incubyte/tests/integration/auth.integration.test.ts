import {
    describe,
    it,
    expect,
    beforeAll,
    beforeEach,
    afterAll,
    vi
} from "vitest";

import "dotenv/config";
import request from "supertest";
import mongoose from "mongoose";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";

import type { Express } from "express";
import { User } from "../../src/models/user.model.js";

let app: Express;

const JWT_SECRET = "integration-test-secret";
const TEST_DATABASE_NAME = "incubyte_auth_test";

const userData = {
    name: "Test User",
    email: "test@example.com",
    password: "Password123"
};


// ==================== APPLICATION SETUP ====================

beforeAll(async () => {
    vi.stubEnv("JWT_SECRET", JWT_SECRET);
    vi.stubEnv("NODE_ENV", "test");

    const databaseUrl = process.env.DATABASE_URL;
    if (!databaseUrl) {
        throw new Error("DATABASE_URL must be set in .env to run auth integration tests");
    }

    // Force a dedicated test database even if the Atlas URI names another DB.
    await mongoose.connect(databaseUrl, { dbName: TEST_DATABASE_NAME });
    await User.init();

    // Import the app after setting the test JWT secret.
    app = (await import("../../src/app.js")).default;
}, 120000);


// Reset the database before every test.
beforeEach(async () => {
    await User.deleteMany({});
});


// Close database connections after completing the tests.
afterAll(async () => {
    try {
        await User.deleteMany({});
        await mongoose.disconnect();
    } finally {
        vi.unstubAllEnvs();
    }
}, 120000);


// ==================== HELPER FUNCTIONS ====================

const registerUser = async () => {
    const response = await request(app)
        .post("/api/auth/register")
        .send(userData);

    expect(response.status).toBe(201);

    return response;
};


const loginUser = async () => {
    const response = await request(app)
        .post("/api/auth/login")
        .send({
            email: userData.email,
            password: userData.password
        });

    expect(response.status).toBe(200);

    return response.body.accessToken as string;
};


const createAuthenticatedUser = async () => {
    await registerUser();
    return await loginUser();
};


// ==================== REGISTER ====================

describe("Register Integration", () => {

    it("should register and persist a user successfully", async () => {

        const response = await request(app)
            .post("/api/auth/register")
            .send(userData);

        expect(response.status).toBe(201);

        expect(response.body.user).toBeDefined();

        expect(response.body.user.email).toBe(userData.email);

        expect(response.body.user.name).toBe(userData.name);

        expect(response.body.user).not.toHaveProperty("passwordHash");

        const user = await User.findOne({
            email: userData.email
        });

        expect(user).not.toBeNull();

        expect(user?.role).toBe("user");
    });


    it("should store a securely hashed password", async () => {

        await registerUser();

        const user = await User.findOne({
            email: userData.email
        }).select("+passwordHash");

        expect(user).not.toBeNull();

        expect(user?.passwordHash).not.toBe(userData.password);

        const isValid = await bcrypt.compare(
            userData.password,
            user!.passwordHash
        );

        expect(isValid).toBe(true);
    });


    it.each([
        "name",
        "email",
        "password"
    ] as const)("should reject registration without %s", async (field) => {

        const body: Partial<typeof userData> = { ...userData };

        delete body[field];

        const response = await request(app)
            .post("/api/auth/register")
            .send(body);

        expect(response.status).toBe(400);

        expect(await User.countDocuments()).toBe(0);
    });


    it("should prevent admin privilege escalation during registration", async () => {

        const response = await request(app)
            .post("/api/auth/register")
            .send({
                ...userData,
                role: "admin"
            });

        expect(response.status).toBe(201);

        expect(response.body.user.role).toBe("user");

        const user = await User.findOne({
            email: userData.email
        });

        expect(user?.role).toBe("user");
    });


    it("should reject duplicate email registration", async () => {

        await registerUser();

        const response = await request(app)
            .post("/api/auth/register")
            .send(userData);

        expect(response.status).toBe(409);

        expect(await User.countDocuments({
            email: userData.email
        })).toBe(1);
    });

});


// ==================== LOGIN ====================

describe("Login Integration", () => {

    it("should login successfully with valid credentials", async () => {

        await registerUser();

        const response = await request(app)
            .post("/api/auth/login")
            .send({
                email: userData.email,
                password: userData.password
            });

        expect(response.status).toBe(200);

        expect(response.body.accessToken).toBeDefined();

        expect(response.body.user.email).toBe(userData.email);

        expect(response.body.user).not.toHaveProperty("passwordHash");
    });


    it("should reject an incorrect password", async () => {

        await registerUser();

        const response = await request(app)
            .post("/api/auth/login")
            .send({
                email: userData.email,
                password: "WrongPassword"
            });

        expect(response.status).toBe(401);

        expect(response.body).not.toHaveProperty("accessToken");
    });


    it("should reject login for an unregistered email", async () => {

        const response = await request(app)
            .post("/api/auth/login")
            .send({
                email: "unknown@example.com",
                password: userData.password
            });

        expect(response.status).toBe(401);

        expect(response.body).not.toHaveProperty("accessToken");
    });


    it("should return the same error for unknown email and incorrect password", async () => {

        await registerUser();

        const wrongPassword = await request(app)
            .post("/api/auth/login")
            .send({
                email: userData.email,
                password: "WrongPassword"
            });

        const unknownEmail = await request(app)
            .post("/api/auth/login")
            .send({
                email: "unknown@example.com",
                password: userData.password
            });

        expect(wrongPassword.status).toBe(401);

        expect(unknownEmail.status).toBe(401);

        expect(wrongPassword.body.message)
            .toBe(unknownEmail.body.message);
    });


    it.each([
        { email: userData.email },
        { password: userData.password },
        {}
    ])("should reject missing login credentials", async (body) => {

        const response = await request(app)
            .post("/api/auth/login")
            .send(body);

        expect(response.status).toBe(400);
    });


    it("should generate a valid signed JWT", async () => {

        await registerUser();

        const accessToken = await loginUser();

        const decoded = jwt.verify(
            accessToken,
            JWT_SECRET
        ) as jwt.JwtPayload;

        const user = await User.findOne({
            email: userData.email
        });

        expect(decoded.sub).toBe(String(user!._id));

        expect(decoded).not.toHaveProperty("passwordHash");

        expect(decoded).not.toHaveProperty("password");
    });


    it("should generate an access token that expires after 30 minutes", async () => {

        const accessToken = await createAuthenticatedUser();

        const decoded = jwt.verify(
            accessToken,
            JWT_SECRET
        ) as jwt.JwtPayload;

        expect(decoded.iat).toBeDefined();

        expect(decoded.exp).toBeDefined();

        expect(decoded.exp! - decoded.iat!).toBe(1800);
    });

});


// ==================== UPDATE PROFILE ====================

describe("Update Profile Integration", () => {

    it("should update the authenticated user's profile", async () => {

        const accessToken = await createAuthenticatedUser();

        const response = await request(app)
            .patch("/api/auth/profile")
            .set("Authorization", `Bearer ${accessToken}`)
            .send({
                name: "Updated User",
                email: "updated@example.com"
            });

        expect(response.status).toBe(200);

        expect(response.body.user.name).toBe("Updated User");

        expect(response.body.user.email).toBe("updated@example.com");

        expect(response.body.user).not.toHaveProperty("passwordHash");

        const updatedUser = await User.findOne({
            email: "updated@example.com"
        });

        expect(updatedUser).not.toBeNull();

        expect(updatedUser?.name).toBe("Updated User");
    });


    it("should support partial profile updates", async () => {

        const accessToken = await createAuthenticatedUser();

        const response = await request(app)
            .patch("/api/auth/profile")
            .set("Authorization", `Bearer ${accessToken}`)
            .send({
                name: "New Name"
            });

        expect(response.status).toBe(200);

        expect(response.body.user.name).toBe("New Name");

        expect(response.body.user.email).toBe(userData.email);
    });


    it("should trim names and normalize email addresses", async () => {

        const accessToken = await createAuthenticatedUser();

        const response = await request(app)
            .patch("/api/auth/profile")
            .set("Authorization", `Bearer ${accessToken}`)
            .send({
                name: "  Updated User  ",
                email: "  UPDATED@EXAMPLE.COM  "
            });

        expect(response.status).toBe(200);

        expect(response.body.user.name).toBe("Updated User");

        expect(response.body.user.email).toBe("updated@example.com");
    });


    it("should prevent unauthorized role modification", async () => {

        const accessToken = await createAuthenticatedUser();

        const response = await request(app)
            .patch("/api/auth/profile")
            .set("Authorization", `Bearer ${accessToken}`)
            .send({
                name: "Updated User",
                role: "admin"
            });

        expect(response.status).toBe(200);

        const user = await User.findOne({
            email: userData.email
        });

        expect(user?.role).toBe("user");
    });


    it("should prevent password modification through the profile endpoint", async () => {

        const accessToken = await createAuthenticatedUser();

        const originalUser = await User.findOne({
            email: userData.email
        }).select("+passwordHash");

        const originalHash = originalUser!.passwordHash;

        const response = await request(app)
            .patch("/api/auth/profile")
            .set("Authorization", `Bearer ${accessToken}`)
            .send({
                name: "Updated User",
                password: "NewPassword123",
                passwordHash: "malicious_hash"
            });

        expect(response.status).toBe(200);

        const updatedUser = await User.findOne({
            email: userData.email
        }).select("+passwordHash");

        expect(updatedUser?.passwordHash).toBe(originalHash);
    });


    it("should reject an empty profile update", async () => {

        const accessToken = await createAuthenticatedUser();

        const response = await request(app)
            .patch("/api/auth/profile")
            .set("Authorization", `Bearer ${accessToken}`)
            .send({});

        expect(response.status).toBe(400);
    });


    it("should update only the authenticated user's profile", async () => {

        const accessToken = await createAuthenticatedUser();

        const anotherUser = await User.create({
            name: "Another User",
            email: "another@example.com",
            passwordHash: await bcrypt.hash("Password123", 12),
            role: "user"
        });

        const response = await request(app)
            .patch("/api/auth/profile")
            .set("Authorization", `Bearer ${accessToken}`)
            .send({
                name: "Changed Name",
                userId: anotherUser._id,
                _id: anotherUser._id
            });

        expect(response.status).toBe(200);

        const unchangedUser = await User.findById(
            anotherUser._id
        );

        expect(unchangedUser?.name).toBe("Another User");

        const authenticatedUser = await User.findOne({
            email: userData.email
        });

        expect(authenticatedUser?.name).toBe("Changed Name");
    });


    it("should reject a duplicate email during profile update", async () => {

        const accessToken = await createAuthenticatedUser();

        await User.create({
            name: "Another User",
            email: "another@example.com",
            passwordHash: await bcrypt.hash("Password123", 12),
            role: "user"
        });

        const response = await request(app)
            .patch("/api/auth/profile")
            .set("Authorization", `Bearer ${accessToken}`)
            .send({
                email: "another@example.com"
            });

        expect(response.status).toBe(409);

        // Verify that the original user's email remains unchanged.
        const user = await User.findOne({
            email: userData.email
        });

        expect(user).not.toBeNull();
    });

});


// ==================== PROTECTED ROUTES ====================

describe.each([
    { method: "patch", endpoint: "/api/auth/profile" },
    { method: "post", endpoint: "/api/auth/logout" }
] as const)("Authentication Middleware: $endpoint", ({ method, endpoint }) => {

    it("should reject requests without an access token", async () => {

        const response = await request(app)[method](endpoint)
            .send({ name: "Unauthorized Update" });

        expect(response.status).toBe(401);
    });


    it("should reject an invalid access token", async () => {

        const response = await request(app)[method](endpoint)
            .set("Authorization", "Bearer invalid-token")
            .send({ name: "Unauthorized Update" });

        expect(response.status).toBe(401);
    });


    it("should reject an expired access token", async () => {

        const registration = await registerUser();

        const expiredToken = jwt.sign(
            { sub: registration.body.user._id },
            JWT_SECRET,
            { expiresIn: -1 }
        );

        const response = await request(app)[method](endpoint)
            .set("Authorization", `Bearer ${expiredToken}`)
            .send({ name: "Unauthorized Update" });

        expect(response.status).toBe(401);
    });


    it("should reject a token signed with an incorrect secret", async () => {

        const registration = await registerUser();

        const invalidToken = jwt.sign(
            { sub: registration.body.user._id },
            "incorrect-secret",
            { expiresIn: "30m" }
        );

        const response = await request(app)[method](endpoint)
            .set("Authorization", `Bearer ${invalidToken}`)
            .send({ name: "Unauthorized Update" });

        expect(response.status).toBe(401);
    });

});


// ==================== LOGOUT ====================

describe("Logout Integration", () => {

    it("should logout an authenticated user successfully", async () => {

        const accessToken = await createAuthenticatedUser();

        const response = await request(app)
            .post("/api/auth/logout")
            .set("Authorization", `Bearer ${accessToken}`);

        expect(response.status).toBe(200);

        expect(response.body.message).toContain("Logged out successfully");

        expect(response.body).not.toHaveProperty("accessToken");
    });

});
