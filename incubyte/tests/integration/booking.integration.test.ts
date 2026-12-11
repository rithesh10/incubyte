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
import { Booking } from "../../src/models/booking.model.js";
import { Event } from "../../src/models/event.model.js";
import { User } from "../../src/models/user.model.js";

const JWT_SECRET = "booking-integration-test-secret";
const TEST_DATABASE_NAME = "incubyte_booking_test";
let app: Express;

const eventData = {
    eventCode: "EVT-BOOKING-001",
    name: "Booking Integration Concert",
    venue: "Bengaluru",
    category: "Concert",
    dateAndTime: new Date("2030-06-15T18:00:00.000Z"),
    ticketPrice: 750,
    seatsAvailable: 20
};

beforeAll(async () => {
    vi.stubEnv("JWT_SECRET", JWT_SECRET);
    vi.stubEnv("NODE_ENV", "test");

    const databaseUrl = process.env.DATABASE_URL;
    if (!databaseUrl) {
        throw new Error("DATABASE_URL must be set in .env to run booking integration tests");
    }

    // Booking tests use their own Atlas database and never touch application data.
    await mongoose.connect(databaseUrl, { dbName: TEST_DATABASE_NAME });
    await Promise.all([Booking.init(), Event.init(), User.init()]);
    app = (await import("../../src/app.js")).default;
}, 120000);

beforeEach(async () => {
    await Promise.all([
        Booking.deleteMany({}),
        Event.deleteMany({}),
        User.deleteMany({})
    ]);
});

afterAll(async () => {
    try {
        await Promise.all([
            Booking.deleteMany({}),
            Event.deleteMany({}),
            User.deleteMany({})
        ]);
        await mongoose.disconnect();
    } finally {
        vi.unstubAllEnvs();
    }
}, 120000);

const createUserAndToken = async (role: "user" | "admin" = "user") => {
    const user = await User.create({
        name: `${role} booking test account`,
        email: `${role}-${new mongoose.Types.ObjectId()}@booking-integration.example`,
        passwordHash: "integration-test-hash",
        role
    });
    const token = jwt.sign({ sub: String(user._id) }, JWT_SECRET, { expiresIn: "30m" });
    return { user, token };
};

const createEvent = () => Event.create(eventData);

describe("Booking API integration", () => {
    describe("POST /api/bookings/events/:id/bookings", () => {
        it("creates a booking, charges the expected total, and reserves seats", async () => {
            const { user, token } = await createUserAndToken();
            const event = await createEvent();

            const response = await request(app)
                .post(`/api/bookings/events/${event._id}/bookings`)
                .set("Authorization", `Bearer ${token}`)
                .send({ tickets: 3 });

            expect(response.status).toBe(201);
            expect(response.body.booking).toMatchObject({
                userId: String(user._id),
                eventId: String(event._id),
                tickets: 3,
                totalPrice: 2250,
                status: "confirmed"
            });
            expect((await Event.findById(event._id))?.seatsAvailable).toBe(17);
            expect(await Booking.countDocuments({ userId: user._id })).toBe(1);
        });

        it("requires authentication", async () => {
            const event = await createEvent();
            const response = await request(app)
                .post(`/api/bookings/events/${event._id}/bookings`)
                .send({ tickets: 1 });

            expect(response.status).toBe(401);
            expect(await Booking.countDocuments()).toBe(0);
        });

        it.each([0, -1, 1.5, "2"]) ("rejects invalid ticket quantity %s", async (tickets) => {
            const { token } = await createUserAndToken();
            const event = await createEvent();
            const response = await request(app)
                .post(`/api/bookings/events/${event._id}/bookings`)
                .set("Authorization", `Bearer ${token}`)
                .send({ tickets });

            expect(response.status).toBe(400);
            expect((await Event.findById(event._id))?.seatsAvailable).toBe(eventData.seatsAvailable);
        });

        it("rejects a booking when there are not enough seats", async () => {
            const { token } = await createUserAndToken();
            const event = await createEvent();
            const response = await request(app)
                .post(`/api/bookings/events/${event._id}/bookings`)
                .set("Authorization", `Bearer ${token}`)
                .send({ tickets: eventData.seatsAvailable + 1 });

            expect(response.status).toBe(409);
            expect(await Booking.countDocuments()).toBe(0);
            expect((await Event.findById(event._id))?.seatsAvailable).toBe(eventData.seatsAvailable);
        });

        it("returns 404 for a missing event", async () => {
            const { token } = await createUserAndToken();
            const response = await request(app)
                .post("/api/bookings/events/507f1f77bcf86cd799439011/bookings")
                .set("Authorization", `Bearer ${token}`)
                .send({ tickets: 1 });

            expect(response.status).toBe(404);
        });
    });

    describe("POST /api/bookings/events/:id/seats", () => {
        it("allows an admin to add and persist available seats", async () => {
            const { token } = await createUserAndToken("admin");
            const event = await createEvent();
            const response = await request(app)
                .post(`/api/bookings/events/${event._id}/seats`)
                .set("Authorization", `Bearer ${token}`)
                .send({ seats: 5 });

            expect(response.status).toBe(200);
            expect(response.body.event.seatsAvailable).toBe(25);
            expect((await Event.findById(event._id))?.seatsAvailable).toBe(25);
        });

        it("rejects a regular user", async () => {
            const { token } = await createUserAndToken();
            const event = await createEvent();
            const response = await request(app)
                .post(`/api/bookings/events/${event._id}/seats`)
                .set("Authorization", `Bearer ${token}`)
                .send({ seats: 5 });

            expect(response.status).toBe(403);
            expect((await Event.findById(event._id))?.seatsAvailable).toBe(eventData.seatsAvailable);
        });

        it.each([0, -1, 1.5, "5"]) ("rejects invalid seat amount %s", async (seats) => {
            const { token } = await createUserAndToken("admin");
            const event = await createEvent();
            const response = await request(app)
                .post(`/api/bookings/events/${event._id}/seats`)
                .set("Authorization", `Bearer ${token}`)
                .send({ seats });

            expect(response.status).toBe(400);
            expect((await Event.findById(event._id))?.seatsAvailable).toBe(eventData.seatsAvailable);
        });

        it("returns 404 when the event does not exist", async () => {
            const { token } = await createUserAndToken("admin");
            const response = await request(app)
                .post("/api/bookings/events/507f1f77bcf86cd799439011/seats")
                .set("Authorization", `Bearer ${token}`)
                .send({ seats: 5 });

            expect(response.status).toBe(404);
        });
    });

    describe("GET /api/bookings/my", () => {
        it("returns only the authenticated user's bookings", async () => {
            const { user, token } = await createUserAndToken();
            const anotherUser = await User.create({
                name: "Another user",
                email: "another@booking-integration.example",
                passwordHash: "integration-test-hash",
                role: "user"
            });
            const event = await createEvent();
            const ownBooking = await Booking.create({
                userId: user._id,
                eventId: event._id,
                tickets: 2,
                totalPrice: 1500,
                status: "confirmed"
            });
            await Booking.create({
                userId: anotherUser._id,
                eventId: event._id,
                tickets: 1,
                totalPrice: 750,
                status: "confirmed"
            });

            const response = await request(app)
                .get("/api/bookings/my")
                .set("Authorization", `Bearer ${token}`);

            expect(response.status).toBe(200);
            expect(response.body.bookings).toHaveLength(1);
            expect(response.body.bookings[0]._id).toBe(String(ownBooking._id));
        });

        it("requires authentication", async () => {
            const response = await request(app).get("/api/bookings/my");
            expect(response.status).toBe(401);
        });
    });

    describe("PATCH /api/bookings/:id/cancel", () => {
        it("cancels an owned booking and returns its seats", async () => {
            const { user, token } = await createUserAndToken();
            const event = await createEvent();
            const booking = await Booking.create({
                userId: user._id,
                eventId: event._id,
                tickets: 4,
                totalPrice: 3000,
                status: "confirmed"
            });
            await Event.updateOne({ _id: event._id }, { $inc: { seatsAvailable: -4 } });

            const response = await request(app)
                .patch(`/api/bookings/${booking._id}/cancel`)
                .set("Authorization", `Bearer ${token}`);

            expect(response.status).toBe(200);
            expect(response.body.booking.status).toBe("cancelled");
            expect((await Booking.findById(booking._id))?.status).toBe("cancelled");
            expect((await Event.findById(event._id))?.seatsAvailable).toBe(eventData.seatsAvailable);
        });

        it("rejects cancellation by another user", async () => {
            const owner = await createUserAndToken();
            const other = await createUserAndToken();
            const event = await createEvent();
            const booking = await Booking.create({
                userId: owner.user._id,
                eventId: event._id,
                tickets: 2,
                totalPrice: 1500,
                status: "confirmed"
            });

            const response = await request(app)
                .patch(`/api/bookings/${booking._id}/cancel`)
                .set("Authorization", `Bearer ${other.token}`);

            expect(response.status).toBe(403);
            expect((await Booking.findById(booking._id))?.status).toBe("confirmed");
        });

        it("returns 404 when the booking does not exist", async () => {
            const { token } = await createUserAndToken();
            const response = await request(app)
                .patch("/api/bookings/507f1f77bcf86cd799439011/cancel")
                .set("Authorization", `Bearer ${token}`);

            expect(response.status).toBe(404);
        });

        it("rejects a second cancellation", async () => {
            const { user, token } = await createUserAndToken();
            const event = await createEvent();
            const booking = await Booking.create({
                userId: user._id,
                eventId: event._id,
                tickets: 1,
                totalPrice: 750,
                status: "cancelled"
            });

            const response = await request(app)
                .patch(`/api/bookings/${booking._id}/cancel`)
                .set("Authorization", `Bearer ${token}`);

            expect(response.status).toBe(409);
        });

        it("requires authentication", async () => {
            const response = await request(app)
                .patch("/api/bookings/507f1f77bcf86cd799439011/cancel");
            expect(response.status).toBe(401);
        });
    });
});
