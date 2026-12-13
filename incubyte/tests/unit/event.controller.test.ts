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
    find: vi.fn(),
    findOne: vi.fn(),
    findById: vi.fn(),
    findByIdAndUpdate: vi.fn(),
    findByIdAndDelete: vi.fn()
}));

vi.mock("../../src/models/event.model.js", () => ({
    Event: {
        create: mocks.create,
        find: mocks.find,
        findOne: mocks.findOne,
        findById: mocks.findById,
        findByIdAndUpdate: mocks.findByIdAndUpdate,
        findByIdAndDelete: mocks.findByIdAndDelete
    }
}));

import {
    createEvent,
    getEvents,
    searchEvents,
    updateEvent,
    deleteEvent
} from "../../src/controllers/event.controller.js";

describe("Event Controller", () => {

    const now = new Date("2027-01-01T10:00:00Z");

    const eventData = {
        eventCode: "EVT001",
        name: "Music Festival",
        venue: "Hyderabad",
        category: "Concert",
        dateAndTime: new Date("2027-02-01T18:00:00Z"),
        ticketPrice: 500,
        seatsAvailable: 100
    };

    const mockEvent = {
        _id: "507f1f77bcf86cd799439011",
        ...eventData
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

        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(now);

        req = {
            body: {},
            params: {},
            query: {}
        } as Request;
    });

    afterEach(() => {
        vi.useRealTimers();
    });


    // ==========================================
    // CREATE EVENT
    // ==========================================

    describe("Create Event", () => {

        it("should create an event successfully", async () => {

            req.body = { ...eventData };

            mocks.create.mockResolvedValue(mockEvent);

            await createEvent(req, res as unknown as Response);

            expect(mocks.create).toHaveBeenCalledWith(
                expect.objectContaining(eventData)
            );

            expect(res.status).toHaveBeenCalledWith(201);

            expect(res.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    event: mockEvent
                })
            );
        });

        it("should reject an event date in the past", async () => {
            req.body = {
                ...eventData,
                dateAndTime: new Date("2027-01-01T09:59:00Z")
            };

            await createEvent(req, res as unknown as Response);

            expect(res.status).toHaveBeenCalledWith(400);
            expect(mocks.create).not.toHaveBeenCalled();
        });


        it("should reject duplicate event codes", async () => {

            req.body = { ...eventData };

            mocks.create.mockRejectedValue(
                Object.assign(
                    new Error("Duplicate event code"),
                    { code: 11000 }
                )
            );

            await createEvent(req, res as unknown as Response);

            expect(res.status).toHaveBeenCalledWith(409);
        });


        it.each([
            "eventCode",
            "name",
            "venue",
            "category",
            "dateAndTime",
            "ticketPrice",
            "seatsAvailable"
        ])("should reject missing %s", async (field) => {

            req.body = { ...eventData };

            delete req.body[field];

            mocks.create.mockRejectedValue(
                Object.assign(
                    new Error(`${field} is required`),
                    { name: "ValidationError" }
                )
            );

            await createEvent(req, res as unknown as Response);

            expect(res.status).toHaveBeenCalledWith(400);
        });


        it("should reject negative ticket price", async () => {

            req.body = {
                ...eventData,
                ticketPrice: -500
            };

            mocks.create.mockRejectedValue(
                Object.assign(
                    new Error("Invalid ticket price"),
                    { name: "ValidationError" }
                )
            );

            await createEvent(req, res as unknown as Response);

            expect(res.status).toHaveBeenCalledWith(400);
        });


        it("should reject negative available seats", async () => {

            req.body = {
                ...eventData,
                seatsAvailable: -10
            };

            mocks.create.mockRejectedValue(
                Object.assign(
                    new Error("Invalid seats"),
                    { name: "ValidationError" }
                )
            );

            await createEvent(req, res as unknown as Response);

            expect(res.status).toHaveBeenCalledWith(400);
        });


        it("should reject fractional available seats", async () => {

            req.body = {
                ...eventData,
                seatsAvailable: 10.5
            };

            mocks.create.mockRejectedValue(
                Object.assign(
                    new Error("Seats must be integers"),
                    { name: "ValidationError" }
                )
            );

            await createEvent(req, res as unknown as Response);

            expect(res.status).toHaveBeenCalledWith(400);
        });


        it("should return 500 when database operation fails", async () => {

            req.body = { ...eventData };

            mocks.create.mockRejectedValue(
                new Error("Database error")
            );

            await createEvent(req, res as unknown as Response);

            expect(res.status).toHaveBeenCalledWith(500);
        });

    });


    // ==========================================
    // GET EVENTS
    // ==========================================

    describe("Get Events", () => {

        it("should return all upcoming events", async () => {

            mocks.find.mockResolvedValue([mockEvent]);

            await getEvents(req, res as unknown as Response);

            expect(res.status).toHaveBeenCalledWith(200);

            expect(res.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    events: [mockEvent]
                })
            );
        });


        it("should query only upcoming events", async () => {

            mocks.find.mockResolvedValue([mockEvent]);

            await getEvents(req, res as unknown as Response);

            expect(mocks.find).toHaveBeenCalledWith(
                expect.objectContaining({
                    dateAndTime: {
                        $gt: now
                    }
                })
            );
        });


        it("should return an empty array when no events exist", async () => {

            mocks.find.mockResolvedValue([]);

            await getEvents(req, res as unknown as Response);

            expect(res.status).toHaveBeenCalledWith(200);

            expect(res.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    events: []
                })
            );
        });


        it("should return 500 when database operation fails", async () => {

            mocks.find.mockRejectedValue(
                new Error("Database error")
            );

            await getEvents(req, res as unknown as Response);

            expect(res.status).toHaveBeenCalledWith(500);
        });

    });


    // ==========================================
    // SEARCH EVENTS
    // ==========================================

    describe("Search Events", () => {

        it.each([
            { field: "name", value: "Music" },
            { field: "venue", value: "Hyderabad" },
            { field: "category", value: "Concert" }
        ])("should search events by $field", async ({ field, value }) => {

            req.query = {
                [field]: value
            };

            mocks.find.mockResolvedValue([mockEvent]);

            await searchEvents(req, res as unknown as Response);

            expect(mocks.find).toHaveBeenCalledWith(
                expect.objectContaining({
                    [field]: expect.any(RegExp)
                })
            );

            const filter = mocks.find.mock.calls[0][0];

            expect(filter[field].test(value)).toBe(true);
            expect(filter[field].test(value.toLowerCase())).toBe(true);

            expect(res.status).toHaveBeenCalledWith(200);

            expect(res.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    events: [mockEvent]
                })
            );
        });


        it("should search events within a date range", async () => {

            req.query = {
                startDate: "2027-01-15",
                endDate: "2027-03-01"
            };

            mocks.find.mockResolvedValue([mockEvent]);

            await searchEvents(req, res as unknown as Response);

            expect(mocks.find).toHaveBeenCalledWith(
                expect.objectContaining({
                    dateAndTime: expect.objectContaining({
                        $gte: new Date("2027-01-15"),
                        $lte: new Date("2027-03-01")
                    })
                })
            );

            expect(res.status).toHaveBeenCalledWith(200);
        });


        it("should search events within a price range", async () => {

            req.query = {
                minPrice: "100",
                maxPrice: "1000"
            };

            mocks.find.mockResolvedValue([mockEvent]);

            await searchEvents(req, res as unknown as Response);

            expect(mocks.find).toHaveBeenCalledWith(
                expect.objectContaining({
                    ticketPrice: {
                        $gte: 100,
                        $lte: 1000
                    }
                })
            );

            expect(res.status).toHaveBeenCalledWith(200);
        });


        it("should support minimum price without maximum price", async () => {

            req.query = {
                minPrice: "100"
            };

            mocks.find.mockResolvedValue([mockEvent]);

            await searchEvents(req, res as unknown as Response);

            expect(mocks.find).toHaveBeenCalledWith(
                expect.objectContaining({
                    ticketPrice: {
                        $gte: 100
                    }
                })
            );

            expect(res.status).toHaveBeenCalledWith(200);
        });


        it("should support maximum price without minimum price", async () => {

            req.query = {
                maxPrice: "1000"
            };

            mocks.find.mockResolvedValue([mockEvent]);

            await searchEvents(req, res as unknown as Response);

            expect(mocks.find).toHaveBeenCalledWith(
                expect.objectContaining({
                    ticketPrice: {
                        $lte: 1000
                    }
                })
            );

            expect(res.status).toHaveBeenCalledWith(200);
        });


        it("should support zero as minimum price", async () => {

            req.query = {
                minPrice: "0"
            };

            mocks.find.mockResolvedValue([mockEvent]);

            await searchEvents(req, res as unknown as Response);

            expect(mocks.find).toHaveBeenCalledWith(
                expect.objectContaining({
                    ticketPrice: {
                        $gte: 0
                    }
                })
            );
        });


        it("should support multiple search filters", async () => {

            req.query = {
                name: "Music",
                venue: "Hyderabad",
                category: "Concert",
                minPrice: "100",
                maxPrice: "1000"
            };

            mocks.find.mockResolvedValue([mockEvent]);

            await searchEvents(req, res as unknown as Response);

            expect(mocks.find).toHaveBeenCalledWith(
                expect.objectContaining({
                    name: expect.any(RegExp),
                    venue: expect.any(RegExp),
                    category: expect.any(RegExp),
                    ticketPrice: {
                        $gte: 100,
                        $lte: 1000
                    }
                })
            );

            expect(res.status).toHaveBeenCalledWith(200);
        });


        it("should return upcoming events when no filters are provided", async () => {

            req.query = {};

            mocks.find.mockResolvedValue([mockEvent]);

            await searchEvents(req, res as unknown as Response);

            expect(mocks.find).toHaveBeenCalledWith(
                expect.objectContaining({
                    dateAndTime: {
                        $gt: now
                    }
                })
            );

            expect(res.status).toHaveBeenCalledWith(200);
        });


        it("should reject an invalid date range", async () => {

            req.query = {
                startDate: "2027-03-01",
                endDate: "2027-02-01"
            };

            await searchEvents(req, res as unknown as Response);

            expect(res.status).toHaveBeenCalledWith(400);

            expect(mocks.find).not.toHaveBeenCalled();
        });


        it("should reject an invalid price range", async () => {

            req.query = {
                minPrice: "1000",
                maxPrice: "100"
            };

            await searchEvents(req, res as unknown as Response);

            expect(res.status).toHaveBeenCalledWith(400);

            expect(mocks.find).not.toHaveBeenCalled();
        });


        it("should reject non-numeric price filters", async () => {

            req.query = {
                minPrice: "abc"
            };

            await searchEvents(req, res as unknown as Response);

            expect(res.status).toHaveBeenCalledWith(400);

            expect(mocks.find).not.toHaveBeenCalled();
        });


        it("should reject invalid date filters", async () => {

            req.query = {
                startDate: "invalid-date"
            };

            await searchEvents(req, res as unknown as Response);

            expect(res.status).toHaveBeenCalledWith(400);

            expect(mocks.find).not.toHaveBeenCalled();
        });


        it("should return an empty array when no events match", async () => {

            req.query = {
                name: "Unknown Event"
            };

            mocks.find.mockResolvedValue([]);

            await searchEvents(req, res as unknown as Response);

            expect(res.status).toHaveBeenCalledWith(200);

            expect(res.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    events: []
                })
            );
        });


        it("should return 500 when database operation fails", async () => {

            mocks.find.mockRejectedValue(
                new Error("Database error")
            );

            await searchEvents(req, res as unknown as Response);

            expect(res.status).toHaveBeenCalledWith(500);
        });

    });


    // ==========================================
    // UPDATE EVENT
    // ==========================================

    describe("Update Event", () => {

        it("should update an event successfully", async () => {

            req.params = {
                id: mockEvent._id
            };

            req.body = {
                name: "Updated Music Festival",
                ticketPrice: 750
            };

            const updatedEvent = {
                ...mockEvent,
                ...req.body
            };

            mocks.findByIdAndUpdate.mockResolvedValue(updatedEvent);

            await updateEvent(req, res as unknown as Response);

            expect(mocks.findByIdAndUpdate).toHaveBeenCalledWith(
                mockEvent._id,
                expect.objectContaining(req.body),
                expect.objectContaining({
                    new: true,
                    runValidators: true
                })
            );

            expect(res.status).toHaveBeenCalledWith(200);

            expect(res.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    event: updatedEvent
                })
            );
        });

        it("should reject updating an event to a date in the past", async () => {
            req.params = { id: mockEvent._id };
            req.body = { dateAndTime: new Date("2027-01-01T09:59:00Z") };

            await updateEvent(req, res as unknown as Response);

            expect(res.status).toHaveBeenCalledWith(400);
            expect(mocks.findByIdAndUpdate).not.toHaveBeenCalled();
        });


        it("should return 404 when event does not exist", async () => {

            req.params = {
                id: mockEvent._id
            };

            req.body = {
                name: "Updated Event"
            };

            mocks.findByIdAndUpdate.mockResolvedValue(null);

            await updateEvent(req, res as unknown as Response);

            expect(res.status).toHaveBeenCalledWith(404);
        });


        it("should reject duplicate event code during update", async () => {

            req.params = {
                id: mockEvent._id
            };

            req.body = {
                eventCode: "EVT002"
            };

            mocks.findByIdAndUpdate.mockRejectedValue(
                Object.assign(
                    new Error("Duplicate event code"),
                    { code: 11000 }
                )
            );

            await updateEvent(req, res as unknown as Response);

            expect(res.status).toHaveBeenCalledWith(409);
        });


        it.each([
            { ticketPrice: -500 },
            { seatsAvailable: -10 },
            { seatsAvailable: 2.5 }
        ])("should reject invalid update data %o", async (body) => {

            req.params = {
                id: mockEvent._id
            };

            req.body = body;

            mocks.findByIdAndUpdate.mockRejectedValue(
                Object.assign(
                    new Error("Invalid event data"),
                    { name: "ValidationError" }
                )
            );

            await updateEvent(req, res as unknown as Response);

            expect(res.status).toHaveBeenCalledWith(400);
        });


        it("should return 500 when database operation fails", async () => {

            req.params = {
                id: mockEvent._id
            };

            req.body = {
                name: "Updated Event"
            };

            mocks.findByIdAndUpdate.mockRejectedValue(
                new Error("Database error")
            );

            await updateEvent(req, res as unknown as Response);

            expect(res.status).toHaveBeenCalledWith(500);
        });

    });


    // ==========================================
    // DELETE EVENT
    // ==========================================

    describe("Delete Event", () => {

        it("should delete an event successfully", async () => {

            req.params = {
                id: mockEvent._id
            };

            mocks.findByIdAndDelete.mockResolvedValue(mockEvent);

            await deleteEvent(req, res as unknown as Response);

            expect(mocks.findByIdAndDelete).toHaveBeenCalledWith(
                mockEvent._id
            );

            expect(res.status).toHaveBeenCalledWith(200);
        });


        it("should return 404 when event does not exist", async () => {

            req.params = {
                id: mockEvent._id
            };

            mocks.findByIdAndDelete.mockResolvedValue(null);

            await deleteEvent(req, res as unknown as Response);

            expect(res.status).toHaveBeenCalledWith(404);
        });


        it("should return 500 when database operation fails", async () => {

            req.params = {
                id: mockEvent._id
            };

            mocks.findByIdAndDelete.mockRejectedValue(
                new Error("Database error")
            );

            await deleteEvent(req, res as unknown as Response);

            expect(res.status).toHaveBeenCalledWith(500);
        });

    });

});
