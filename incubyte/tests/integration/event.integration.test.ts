import {
    afterAll,
    beforeAll,
    beforeEach,
    describe,
    expect,
    it,
    vi
} from "vitest";

import "dotenv/config";
import request from "supertest";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import type { Express } from "express";
import { Event } from "../../src/models/event.model.js";
import { User } from "../../src/models/user.model.js";

const JWT_SECRET = "event-integration-test-secret";
const TEST_DATABASE_NAME = "incubyte_event_test";

let app: Express;

const eventData = {
    eventCode: "EVT-INTEGRATION-001",
    name: "Integration Music Festival",
    venue: "Bengaluru",
    category: "Concert",
    dateAndTime: new Date("2030-06-15T18:00:00.000Z"),
    ticketPrice: 750,
    seatsAvailable: 120
};

beforeAll(async () => {
    vi.stubEnv("JWT_SECRET", JWT_SECRET);
    vi.stubEnv("NODE_ENV", "test");

    const databaseUrl = process.env.DATABASE_URL;
    if (!databaseUrl) {
        throw new Error("DATABASE_URL must be set in .env to run event integration tests");
    }

    // Keep event test data separate from both the app DB and auth test DB.
    await mongoose.connect(databaseUrl, { dbName: TEST_DATABASE_NAME });
    await Promise.all([Event.init(), User.init()]);
    app = (await import("../../src/app.js")).default;
}, 120000);

beforeEach(async () => {
    await Promise.all([
        Event.deleteMany({}),
        User.deleteMany({})
    ]);
});

afterAll(async () => {
    try {
        await Promise.all([
            Event.deleteMany({}),
            User.deleteMany({})
        ]);
        await mongoose.disconnect();
    } finally {
        vi.unstubAllEnvs();
    }
}, 120000);

const tokenForRole = async (role: "user" | "admin") => {
    const user = await User.create({
        name: `${role} test account`,
        email: `${role}@event-integration.example`,
        passwordHash: "integration-test-hash",
        role
    });

    return jwt.sign({ sub: String(user._id) }, JWT_SECRET, { expiresIn: "30m" });
};

describe("Event API integration", () => {
    describe("POST /api/events", () => {
        it("allows an admin to create and persist an event", async () => {
            const token = await tokenForRole("admin");

            const response = await request(app)
                .post("/api/events")
                .set("Authorization", `Bearer ${token}`)
                .send(eventData);

            expect(response.status).toBe(201);
            expect(response.body.event.eventCode).toBe(eventData.eventCode);
            expect(await Event.countDocuments({ eventCode: eventData.eventCode })).toBe(1);
        });

        it("rejects requests without authentication", async () => {
            const response = await request(app).post("/api/events").send(eventData);
            expect(response.status).toBe(401);
        });

        it("rejects non-admin users", async () => {
            const token = await tokenForRole("user");
            const response = await request(app)
                .post("/api/events")
                .set("Authorization", `Bearer ${token}`)
                .send(eventData);

            expect(response.status).toBe(403);
            expect(await Event.countDocuments()).toBe(0);
        });

        it.each([
            "eventCode",
            "name",
            "venue",
            "category",
            "dateAndTime",
            "ticketPrice",
            "seatsAvailable"
        ])("rejects creation when %s is missing", async (field) => {
            const token = await tokenForRole("admin");
            const body = { ...eventData } as Record<string, unknown>;
            delete body[field];

            const response = await request(app)
                .post("/api/events")
                .set("Authorization", `Bearer ${token}`)
                .send(body);

            expect(response.status).toBe(400);
        });

        it.each([
            { ticketPrice: -1 },
            { ticketPrice: "750" },
            { seatsAvailable: -1 },
            { seatsAvailable: 2.5 },
            { dateAndTime: "not-a-date" }
        ])("rejects invalid event data: %o", async (overrides) => {
            const token = await tokenForRole("admin");
            const response = await request(app)
                .post("/api/events")
                .set("Authorization", `Bearer ${token}`)
                .send({ ...eventData, ...overrides });

            expect(response.status).toBe(400);
        });

        it("rejects duplicate event codes", async () => {
            const token = await tokenForRole("admin");
            await Event.create(eventData);

            const response = await request(app)
                .post("/api/events")
                .set("Authorization", `Bearer ${token}`)
                .send(eventData);

            expect(response.status).toBe(409);
            expect(await Event.countDocuments({ eventCode: eventData.eventCode })).toBe(1);
        });
    });

    describe("GET /api/events", () => {
        it("returns persisted upcoming events and omits events that have started", async () => {
            await Event.create(eventData);
            await Event.create({
                ...eventData,
                eventCode: "EVT-PAST-001",
                name: "Past Event",
                dateAndTime: new Date("2020-01-01T00:00:00.000Z")
            });

            const response = await request(app).get("/api/events");

            expect(response.status).toBe(200);
            expect(response.body.events).toHaveLength(1);
            expect(response.body.events[0].eventCode).toBe(eventData.eventCode);
        });

        it("returns an empty list when no upcoming events exist", async () => {
            const response = await request(app).get("/api/events");
            expect(response.status).toBe(200);
            expect(response.body.events).toEqual([]);
        });
    });

    describe("GET /api/events/search", () => {
        beforeEach(async () => {
            await Event.create(eventData);
        });

        it("searches text fields without case sensitivity", async () => {
            const response = await request(app)
                .get("/api/events/search")
                .query({ name: "integration music", venue: "bengaluru" });

            expect(response.status).toBe(200);
            expect(response.body.events).toHaveLength(1);
        });

        it("filters by date and ticket-price ranges", async () => {
            const response = await request(app)
                .get("/api/events/search")
                .query({
                    startDate: "2030-06-01",
                    endDate: "2030-07-01",
                    minPrice: "500",
                    maxPrice: "1000"
                });

            expect(response.status).toBe(200);
            expect(response.body.events).toHaveLength(1);
        });

        it.each([
            { minPrice: "abc" },
            { minPrice: "1000", maxPrice: "100" },
            { startDate: "not-a-date" },
            { startDate: "2030-07-01", endDate: "2030-06-01" }
        ])("rejects invalid search filters: %o", async (query) => {
            const response = await request(app).get("/api/events/search").query(query);
            expect(response.status).toBe(400);
        });
    });

    describe("PUT /api/events/:id", () => {
        it("allows an admin to update and persist event fields", async () => {
            const token = await tokenForRole("admin");
            const event = await Event.create(eventData);

            const response = await request(app)
                .put(`/api/events/${event._id}`)
                .set("Authorization", `Bearer ${token}`)
                .send({ name: "Updated Festival", ticketPrice: 900 });

            expect(response.status).toBe(200);
            expect(response.body.event.name).toBe("Updated Festival");
            expect((await Event.findById(event._id))?.ticketPrice).toBe(900);
        });

        it("rejects non-admin updates", async () => {
            const token = await tokenForRole("user");
            const event = await Event.create(eventData);
            const response = await request(app)
                .put(`/api/events/${event._id}`)
                .set("Authorization", `Bearer ${token}`)
                .send({ name: "Unauthorized Change" });

            expect(response.status).toBe(403);
        });

        it("returns 404 for an event that does not exist", async () => {
            const token = await tokenForRole("admin");
            const response = await request(app)
                .put("/api/events/507f1f77bcf86cd799439011")
                .set("Authorization", `Bearer ${token}`)
                .send({ name: "Missing Event" });

            expect(response.status).toBe(404);
        });
    });

    describe("DELETE /api/events/:id", () => {
        it("allows an admin to delete an event", async () => {
            const token = await tokenForRole("admin");
            const event = await Event.create(eventData);

            const response = await request(app)
                .delete(`/api/events/${event._id}`)
                .set("Authorization", `Bearer ${token}`);

            expect(response.status).toBe(200);
            expect(await Event.findById(event._id)).toBeNull();
        });

        it("rejects non-admin deletion", async () => {
            const token = await tokenForRole("user");
            const event = await Event.create(eventData);
            const response = await request(app)
                .delete(`/api/events/${event._id}`)
                .set("Authorization", `Bearer ${token}`);

            expect(response.status).toBe(403);
            expect(await Event.findById(event._id)).not.toBeNull();
        });

        it("returns 404 when the event does not exist", async () => {
            const token = await tokenForRole("admin");
            const response = await request(app)
                .delete("/api/events/507f1f77bcf86cd799439011")
                .set("Authorization", `Bearer ${token}`);

            expect(response.status).toBe(404);
        });
    });
});
