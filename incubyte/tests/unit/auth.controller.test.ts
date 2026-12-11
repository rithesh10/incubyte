import {
    describe,
    it,
    expect,
    vi,
    beforeEach,
    afterEach
} from "vitest";

import type { Request, Response } from "express";

const mocks = vi.hoisted(() => ({
    create: vi.fn(),
    findOne: vi.fn(),
    hash: vi.fn(),
    compare: vi.fn(),
    sign: vi.fn()
}));

vi.mock("../../src/models/user.model.js", () => ({
    User: {
        create: mocks.create,
        findOne: mocks.findOne
    }
}));

vi.mock("bcrypt", () => ({
    default: {
        hash: mocks.hash,
        compare: mocks.compare
    }
}));

vi.mock("jsonwebtoken", () => ({
    default: {
        sign: mocks.sign
    }
}));

import {
    register,
    login
} from "../../src/controllers/auth.controller.js";


describe("Auth Controller", () => {

    const userData = {
        _id: "user123",
        name: "Rithesh",
        email: "user@example.com",
        passwordHash: "hashed_password",
        role: "USER"
    };

    const mockUser = {
        ...userData,
        toObject: () => ({ ...userData })
    };

    let req: Request;

    const res = {
        status: vi.fn().mockReturnThis(),
        json: vi.fn().mockReturnThis()
    };

    beforeEach(() => {
        vi.resetAllMocks();

        res.status.mockReturnThis();
        res.json.mockReturnThis();

        vi.stubEnv("JWT_SECRET", "test-secret");

        req = {
            body: {
                name: "Rithesh",
                email: "user@example.com",
                password: "password123"
            }
        } as Request;
    });

    afterEach(() => {
        vi.unstubAllEnvs();
    });


    describe("Register", () => {

        it("should register a user successfully", async () => {

            mocks.hash.mockResolvedValue("hashed_password");

            mocks.create.mockResolvedValue(mockUser);

            await register(req, res as unknown as Response);

            expect(res.status).toHaveBeenCalledWith(201);

            expect(res.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    message: "User created successfully"
                })
            );
        });


        it("should hash the password before storing it", async () => {

            mocks.hash.mockResolvedValue("hashed_password");

            mocks.create.mockResolvedValue(mockUser);

            await register(req, res as unknown as Response);

            expect(mocks.hash).toHaveBeenCalledWith(
                "password123",
                12
            );

            expect(mocks.create).toHaveBeenCalledWith(
                expect.objectContaining({
                    passwordHash: "hashed_password"
                })
            );
        });


        it("should not expose password hash after registration", async () => {

            mocks.hash.mockResolvedValue("hashed_password");

            mocks.create.mockResolvedValue(mockUser);

            await register(req, res as unknown as Response);

            const response = res.json.mock.calls[0][0];

            expect(response.user).toBeDefined();

            expect(response.user).not.toHaveProperty(
                "passwordHash"
            );
        });


        it("should return 500 when database operation fails", async () => {

            mocks.hash.mockResolvedValue("hashed_password");

            mocks.create.mockRejectedValue(
                new Error("Database error")
            );

            await register(req, res as unknown as Response);

            expect(res.status).toHaveBeenCalledWith(500);
        });

    });


    describe("Login", () => {

        it("should login successfully with valid credentials", async () => {

            mocks.findOne.mockResolvedValue(mockUser);

            mocks.compare.mockResolvedValue(true);

            mocks.sign.mockReturnValue("mock_access_token");

            await login(req, res as unknown as Response);

            expect(res.status).toHaveBeenCalledWith(200);

            expect(res.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    accessToken: "mock_access_token"
                })
            );
        });


        it("should compare plaintext password with stored hash", async () => {

            mocks.findOne.mockResolvedValue(mockUser);

            mocks.compare.mockResolvedValue(true);

            mocks.sign.mockReturnValue("mock_access_token");

            await login(req, res as unknown as Response);

            expect(mocks.compare).toHaveBeenCalledWith(
                "password123",
                "hashed_password"
            );
        });


        it("should reject incorrect passwords", async () => {

            mocks.findOne.mockResolvedValue(mockUser);

            mocks.compare.mockResolvedValue(false);

            await login(req, res as unknown as Response);

            expect(res.status).toHaveBeenCalledWith(401);

            expect(mocks.sign).not.toHaveBeenCalled();
        });


        it("should reject login when user does not exist", async () => {

            mocks.findOne.mockResolvedValue(null);

            await login(req, res as unknown as Response);

            expect(res.status).toHaveBeenCalledWith(401);

            expect(mocks.compare).not.toHaveBeenCalled();

            expect(mocks.sign).not.toHaveBeenCalled();
        });


        it("should generate JWT with 30 minute expiration", async () => {

            mocks.findOne.mockResolvedValue(mockUser);

            mocks.compare.mockResolvedValue(true);

            mocks.sign.mockReturnValue("mock_access_token");

            await login(req, res as unknown as Response);

            expect(mocks.sign).toHaveBeenCalledWith(
                expect.any(Object),
                "test-secret",
                { expiresIn: "30m" }
            );
        });


        it("should not include password hash in JWT payload", async () => {

            mocks.findOne.mockResolvedValue(mockUser);

            mocks.compare.mockResolvedValue(true);

            mocks.sign.mockReturnValue("mock_access_token");

            await login(req, res as unknown as Response);

            const payload = mocks.sign.mock.calls[0][0];

            expect(payload).not.toHaveProperty("passwordHash");
        });


        it("should not expose password hash in login response", async () => {

            mocks.findOne.mockResolvedValue(mockUser);

            mocks.compare.mockResolvedValue(true);

            mocks.sign.mockReturnValue("mock_access_token");

            await login(req, res as unknown as Response);

            const response = res.json.mock.calls[0][0];

            expect(response.user).toBeDefined();

            expect(response.user).not.toHaveProperty(
                "passwordHash"
            );
        });


        it("should return 500 if token generation fails", async () => {

            mocks.findOne.mockResolvedValue(mockUser);

            mocks.compare.mockResolvedValue(true);

            mocks.sign.mockImplementation(() => {
                throw new Error("JWT generation failed");
            });

            await login(req, res as unknown as Response);

            expect(res.status).toHaveBeenCalledWith(500);
        });


        it("should return 500 when database operation fails", async () => {

            mocks.findOne.mockRejectedValue(
                new Error("Database error")
            );

            await login(req, res as unknown as Response);

            expect(res.status).toHaveBeenCalledWith(500);
        });

    });

});