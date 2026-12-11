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
    findById: vi.fn(),
    findByIdAndUpdate: vi.fn(),
    findOneAndUpdate: vi.fn(),
    cancelBooking: vi.fn(),
    createBooking: vi.fn(),
    findBookings: vi.fn(),
    findBookingById: vi.fn(),
    startSession: vi.fn(),
    withTransaction: vi.fn(),
    endSession: vi.fn()
}));

vi.mock("../../src/models/event.model.js", () => ({
    Event: {
        findById: mocks.findById,
        findByIdAndUpdate: mocks.findByIdAndUpdate,
        findOneAndUpdate: mocks.findOneAndUpdate,
    }
}));

vi.mock("../../src/models/booking.model.js", () => ({
    Booking: {
        create: mocks.createBooking,
        find: mocks.findBookings,
        findById: mocks.findBookingById,
        findOneAndUpdate: mocks.cancelBooking
    }
}));

vi.mock("mongoose", async (importOriginal) => {
    const actual = await importOriginal<typeof import("mongoose")>();

    return {
        ...actual,
        startSession: mocks.startSession,
        default: {
            ...actual.default,
            startSession: mocks.startSession
        }
    };
});

import { addSeats, bookTickets, cancelBooking, getMyBookings } from "../../src/controllers/booking.controller.js";

describe("Booking Controller", () => {

    const now = new Date("2027-01-01T10:00:00Z");

    const userId = "507f1f77bcf86cd799439012";

    const mockEvent = {
        _id: "507f1f77bcf86cd799439011",
        eventCode: "EVT001",
        name: "Music Festival",
        venue: "Hyderabad",
        category: "Concert",
        dateAndTime: new Date("2027-02-01T18:00:00Z"),
        ticketPrice: 500,
        seatsAvailable: 10
    };

    const mockBooking = {
        _id: "507f1f77bcf86cd799439013",
        userId: userId,
        eventId: mockEvent._id,
        tickets: 2,
        totalPrice: 1000,
        status: "confirmed",
        bookingDate: now
    };

    const session = {
        withTransaction: mocks.withTransaction,
        endSession: mocks.endSession
    };

    let req: Request;

    const res = {
        status: vi.fn(),
        json: vi.fn()
    };

    beforeEach(() => {
        vi.resetAllMocks();

        res.status.mockReturnThis();
        res.json.mockReturnThis();

        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(now);

        req = {
            params: {
                id: mockEvent._id
            },
            body: {
                tickets: 2
            },
            user: {
                _id: userId
            }
        } as unknown as Request;

        mocks.startSession.mockResolvedValue(session);

        mocks.withTransaction.mockImplementation(
            async (callback: () => Promise<unknown>) => {
                return await callback();
            }
        );

        mocks.endSession.mockResolvedValue(undefined);

        mocks.findById.mockResolvedValue(mockEvent);

        mocks.findOneAndUpdate.mockResolvedValue({
            ...mockEvent,
            seatsAvailable: 8
        });

        mocks.createBooking.mockResolvedValue([mockBooking]);
    });

    afterEach(() => {
        vi.useRealTimers();
    });


    // ==========================================
    // BOOK TICKETS
    // ==========================================

    describe("Book Tickets", () => {

        it("should book tickets successfully", async () => {

            await bookTickets(req, res as unknown as Response);

            expect(res.status).toHaveBeenCalledWith(201);

            expect(res.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    booking: mockBooking
                })
            );
        });

        it("should reject booking when the user is not authenticated", async () => {
            req = { ...req, user: undefined } as unknown as Request;

            await bookTickets(req, res as unknown as Response);

            expect(res.status).toHaveBeenCalledWith(401);
            expect(mocks.startSession).not.toHaveBeenCalled();
        });


        it("should decrease available seats atomically", async () => {

            await bookTickets(req, res as unknown as Response);

            expect(mocks.findOneAndUpdate).toHaveBeenCalledWith(
                expect.objectContaining({
                    _id: mockEvent._id,
                    seatsAvailable: {
                        $gte: 2
                    },
                    dateAndTime: {
                        $gt: now
                    }
                }),
                expect.objectContaining({
                    $inc: {
                        seatsAvailable: -2
                    }
                }),
                expect.objectContaining({
                    new: true,
                    session: session
                })
            );
        });


        it("should allow booking all remaining seats", async () => {

            req.body = {
                tickets: 10
            };

            mocks.findOneAndUpdate.mockResolvedValue({
                ...mockEvent,
                seatsAvailable: 0
            });

            mocks.createBooking.mockResolvedValue([
                {
                    ...mockBooking,
                    tickets: 10,
                    totalPrice: 5000
                }
            ]);

            await bookTickets(req, res as unknown as Response);

            expect(res.status).toHaveBeenCalledWith(201);

            expect(mocks.findOneAndUpdate).toHaveBeenCalledWith(
                expect.objectContaining({
                    seatsAvailable: {
                        $gte: 10
                    }
                }),
                expect.objectContaining({
                    $inc: {
                        seatsAvailable: -10
                    }
                }),
                expect.any(Object)
            );
        });


        it.each([
            0,
            -1,
            -5,
            2.5,
            "2",
            "abc",
            null,
            undefined,
            NaN,
            Infinity,
            true
        ])("should reject invalid ticket quantity: %s", async (tickets) => {

            req.body = {
                tickets: tickets
            };

            await bookTickets(req, res as unknown as Response);

            expect(res.status).toHaveBeenCalledWith(400);

            expect(mocks.findOneAndUpdate).not.toHaveBeenCalled();

            expect(mocks.createBooking).not.toHaveBeenCalled();
        });


        it("should reject booking when tickets exceed available seats", async () => {

            req.body = {
                tickets: 15
            };

            mocks.findOneAndUpdate.mockResolvedValue(null);

            await bookTickets(req, res as unknown as Response);

            expect(res.status).toHaveBeenCalledWith(409);

            expect(mocks.createBooking).not.toHaveBeenCalled();
        });


        it("should reject booking for a sold-out event", async () => {

            mocks.findById.mockResolvedValue({
                ...mockEvent,
                seatsAvailable: 0
            });

            mocks.findOneAndUpdate.mockResolvedValue(null);

            await bookTickets(req, res as unknown as Response);

            expect(res.status).toHaveBeenCalledWith(409);

            expect(mocks.createBooking).not.toHaveBeenCalled();
        });


        it("should return 404 when the event does not exist", async () => {

            mocks.findById.mockResolvedValue(null);

            mocks.findOneAndUpdate.mockResolvedValue(null);

            await bookTickets(req, res as unknown as Response);

            expect(res.status).toHaveBeenCalledWith(404);

            expect(mocks.createBooking).not.toHaveBeenCalled();
        });


        it.each([
            new Date("2026-12-01T10:00:00Z"),
            now
        ])("should reject booking for an event that has started: %s", async (date) => {

            mocks.findById.mockResolvedValue({
                ...mockEvent,
                dateAndTime: date
            });

            mocks.findOneAndUpdate.mockResolvedValue(null);

            await bookTickets(req, res as unknown as Response);

            expect(res.status).toHaveBeenCalledWith(409);

            expect(mocks.createBooking).not.toHaveBeenCalled();
        });


        it("should calculate the correct total booking price", async () => {

            req.body = {
                tickets: 3
            };

            await bookTickets(req, res as unknown as Response);

            expect(mocks.createBooking).toHaveBeenCalledWith(
                [
                    expect.objectContaining({
                        tickets: 3,
                        totalPrice: 1500
                    })
                ],
                expect.objectContaining({
                    session: session
                })
            );
        });


        it("should store the correct booking details", async () => {

            await bookTickets(req, res as unknown as Response);

            expect(mocks.createBooking).toHaveBeenCalledWith(
                [
                    expect.objectContaining({
                        userId: userId,
                        eventId: mockEvent._id,
                        tickets: 2,
                        totalPrice: 1000,
                        status: "confirmed",
                        bookingDate: now
                    })
                ],
                expect.objectContaining({
                    session: session
                })
            );
        });


        it("should reject booking when seats become unavailable during the operation", async () => {

            // Seats were available when the event was retrieved.
            mocks.findById.mockResolvedValue({
                ...mockEvent,
                seatsAvailable: 10
            });

            // Another request may have booked the remaining seats.
            mocks.findOneAndUpdate.mockResolvedValue(null);

            await bookTickets(req, res as unknown as Response);

            expect(res.status).toHaveBeenCalledWith(409);

            expect(mocks.createBooking).not.toHaveBeenCalled();
        });


        it("should execute booking operations within a transaction", async () => {

            await bookTickets(req, res as unknown as Response);

            expect(mocks.startSession).toHaveBeenCalled();

            expect(mocks.withTransaction).toHaveBeenCalled();

            expect(mocks.findOneAndUpdate).toHaveBeenCalledWith(
                expect.any(Object),
                expect.any(Object),
                expect.objectContaining({
                    session: session
                })
            );

            expect(mocks.createBooking).toHaveBeenCalledWith(
                expect.any(Array),
                expect.objectContaining({
                    session: session
                })
            );

            expect(mocks.endSession).toHaveBeenCalled();
        });


        it("should return 500 when database operation fails", async () => {

            mocks.findById.mockRejectedValue(
                new Error("Database error")
            );

            mocks.findOneAndUpdate.mockRejectedValue(
                new Error("Database error")
            );

            await bookTickets(req, res as unknown as Response);

            expect(res.status).toHaveBeenCalledWith(500);

            expect(mocks.createBooking).not.toHaveBeenCalled();

            expect(mocks.endSession).toHaveBeenCalled();
        });


        it("should return 500 when booking record creation fails", async () => {

            mocks.createBooking.mockRejectedValue(
                new Error("Booking creation failed")
            );

            await bookTickets(req, res as unknown as Response);

            expect(res.status).toHaveBeenCalledWith(500);

            expect(mocks.endSession).toHaveBeenCalled();
        });

    });

    // ==========================================
    // ADD SEATS
    // ==========================================

    describe("Add Seats", () => {
        it("should add seats for an admin", async () => {
            req = {
                ...req,
                body: { seats: 5 },
                user: { userId, role: "admin" }
            } as unknown as Request;
            const updatedEvent = { ...mockEvent, seatsAvailable: 15 };
            mocks.findByIdAndUpdate.mockResolvedValue(updatedEvent);

            await addSeats(req, res as unknown as Response);

            expect(mocks.findByIdAndUpdate).toHaveBeenCalledWith(
                mockEvent._id,
                { $inc: { seatsAvailable: 5 } },
                { new: true, runValidators: true }
            );
            expect(res.status).toHaveBeenCalledWith(200);
            expect(res.json).toHaveBeenCalledWith(
                expect.objectContaining({ event: updatedEvent })
            );
        });

        it("should reject unauthenticated requests", async () => {
            req = { ...req, user: undefined } as unknown as Request;

            await addSeats(req, res as unknown as Response);

            expect(res.status).toHaveBeenCalledWith(401);
            expect(mocks.findByIdAndUpdate).not.toHaveBeenCalled();
        });

        it("should reject non-admin users", async () => {
            req = {
                ...req,
                user: { userId, role: "user" }
            } as unknown as Request;

            await addSeats(req, res as unknown as Response);

            expect(res.status).toHaveBeenCalledWith(403);
            expect(mocks.findByIdAndUpdate).not.toHaveBeenCalled();
        });

        it.each([0, -1, 2.5, "5", null, undefined, NaN, Infinity])(
            "should reject invalid seat quantity: %s",
            async (seats) => {
                req = {
                    ...req,
                    body: { seats },
                    user: { userId, role: "admin" }
                } as unknown as Request;

                await addSeats(req, res as unknown as Response);

                expect(res.status).toHaveBeenCalledWith(400);
                expect(mocks.findByIdAndUpdate).not.toHaveBeenCalled();
            }
        );

        it("should return 404 when the event does not exist", async () => {
            req = {
                ...req,
                body: { seats: 5 },
                user: { userId, role: "admin" }
            } as unknown as Request;
            mocks.findByIdAndUpdate.mockResolvedValue(null);

            await addSeats(req, res as unknown as Response);

            expect(res.status).toHaveBeenCalledWith(404);
        });

        it("should return 500 when the database update fails", async () => {
            req = {
                ...req,
                body: { seats: 5 },
                user: { userId, role: "admin" }
            } as unknown as Request;
            mocks.findByIdAndUpdate.mockRejectedValue(new Error("Database error"));

            await addSeats(req, res as unknown as Response);

            expect(res.status).toHaveBeenCalledWith(500);
        });
    });

    // ==========================================
    // GET MY BOOKINGS
    // ==========================================

    describe("Get My Bookings", () => {
        const userBookings = [mockBooking];

        beforeEach(() => {
            req = {
                ...req,
                user: { _id: userId }
            } as unknown as Request;
        });

        it("should return bookings belonging to the authenticated user", async () => {
            mocks.findBookings.mockResolvedValue(userBookings);

            await getMyBookings(req, res as unknown as Response);

            expect(mocks.findBookings).toHaveBeenCalledWith({ userId });
            expect(res.status).toHaveBeenCalledWith(200);
            expect(res.json).toHaveBeenCalledWith(
                expect.objectContaining({ bookings: userBookings })
            );
        });

        it("should return an empty array when the user has no bookings", async () => {
            mocks.findBookings.mockResolvedValue([]);

            await getMyBookings(req, res as unknown as Response);

            expect(res.status).toHaveBeenCalledWith(200);
            expect(res.json).toHaveBeenCalledWith(
                expect.objectContaining({ bookings: [] })
            );
        });

        it("should reject unauthenticated requests", async () => {
            req = { ...req, user: undefined } as unknown as Request;

            await getMyBookings(req, res as unknown as Response);

            expect(res.status).toHaveBeenCalledWith(401);
            expect(mocks.findBookings).not.toHaveBeenCalled();
        });

        it("should return 500 when retrieving bookings fails", async () => {
            mocks.findBookings.mockRejectedValue(new Error("Database error"));

            await getMyBookings(req, res as unknown as Response);

            expect(res.status).toHaveBeenCalledWith(500);
        });
    });

    // ==========================================
    // CANCEL BOOKING
    // ==========================================

    describe("Cancel Booking", () => {
        beforeEach(() => {
            req = {
                ...req,
                params: { id: mockBooking._id },
                user: { _id: userId }
            } as unknown as Request;
            mocks.findBookingById.mockResolvedValue(mockBooking);
            mocks.findById.mockResolvedValue(mockEvent);
            mocks.cancelBooking.mockResolvedValue({
                ...mockBooking,
                status: "cancelled"
            });
            mocks.findOneAndUpdate.mockResolvedValue({
                ...mockEvent,
                seatsAvailable: 12
            });
        });

        it("should cancel the user's booking and return its seats", async () => {
            await cancelBooking(req, res as unknown as Response);

            expect(mocks.findBookingById).toHaveBeenCalledWith(
                mockBooking._id,
                null,
                { session }
            );
            expect(mocks.cancelBooking).toHaveBeenCalledWith(
                {
                    _id: mockBooking._id,
                    userId,
                    status: "confirmed"
                },
                { $set: { status: "cancelled" } },
                { new: true, session }
            );
            expect(mocks.findOneAndUpdate).toHaveBeenCalledWith(
                {
                    _id: mockEvent._id,
                    dateAndTime: { $gt: now }
                },
                { $inc: { seatsAvailable: mockBooking.tickets } },
                expect.objectContaining({ session })
            );
            expect(res.status).toHaveBeenCalledWith(200);
            expect(res.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    booking: expect.objectContaining({ status: "cancelled" })
                })
            );
            expect(mocks.withTransaction).toHaveBeenCalled();
            expect(mocks.endSession).toHaveBeenCalled();
        });

        it("should reject unauthenticated cancellation requests", async () => {
            req = { ...req, user: undefined } as unknown as Request;

            await cancelBooking(req, res as unknown as Response);

            expect(res.status).toHaveBeenCalledWith(401);
            expect(mocks.cancelBooking).not.toHaveBeenCalled();
        });

        it("should return 404 when the booking is not owned by the user or is not active", async () => {
            mocks.findBookingById.mockResolvedValue(null);

            await cancelBooking(req, res as unknown as Response);

            expect(res.status).toHaveBeenCalledWith(404);
            expect(mocks.cancelBooking).not.toHaveBeenCalled();
            expect(mocks.findOneAndUpdate).not.toHaveBeenCalled();
        });

        it("should reject a request without a booking id", async () => {
            req = { ...req, params: { id: undefined } } as unknown as Request;

            await cancelBooking(req, res as unknown as Response);

            expect(res.status).toHaveBeenCalledWith(400);
            expect(mocks.cancelBooking).not.toHaveBeenCalled();
        });

        it("should return 500 when cancellation fails", async () => {
            mocks.cancelBooking.mockRejectedValue(new Error("Database error"));

            await cancelBooking(req, res as unknown as Response);

            expect(res.status).toHaveBeenCalledWith(500);
            expect(mocks.endSession).toHaveBeenCalled();
        });
    });

});
