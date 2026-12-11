import type { Request, Response } from "express";
import mongoose from "mongoose";
import { Event } from "../models/event.model.js";
import { Booking } from "../models/booking.model.js";

type AuthenticatedRequest = Request & {
    user?: {
        _id?: string;
        role?: "user" | "admin";
    };
};


const bookTickets = async (req: AuthenticatedRequest, res: Response) => {
    const { tickets } = req.body;

    // Require a positive whole-number quantity; do not coerce strings or booleans.
    if (typeof tickets !== "number" || !Number.isSafeInteger(tickets) || tickets <= 0) {
        return res.status(400).json({ message: "tickets must be a positive whole number" });
    }

    const eventId = req.params.id;
    const userId = req.user?._id;
    if (!userId) {
        return res.status(401).json({ message: "Authentication required" });
    }
    if (typeof eventId !== "string" || eventId.length === 0) {
        return res.status(400).json({ message: "Event and authenticated user are required" });
    }

    let session: mongoose.ClientSession | undefined;
    let booking: unknown;
    let failureStatus: number | undefined;
    let failureMessage = "Booking failed";

    try {
        session = await mongoose.startSession();

        try {
            await session.withTransaction(async () => {
                const event = await Event.findById(eventId);
                if (!event) {
                    failureStatus = 404;
                    failureMessage = "Event not found";
                    throw new Error(failureMessage);
                }

                const now = new Date();
                if (new Date(event.dateAndTime).getTime() <= now.getTime()) {
                    failureStatus = 409;
                    failureMessage = "Tickets cannot be booked for an event that has started";
                    throw new Error(failureMessage);
                }

                if (event.seatsAvailable < tickets) {
                    failureStatus = 409;
                    failureMessage = "Not enough seats available";
                    throw new Error(failureMessage);
                }

                // The conditional update prevents concurrent requests from overselling.
                const reservedEvent = await Event.findOneAndUpdate(
                    {
                        _id: eventId,
                        seatsAvailable: { $gte: tickets },
                        dateAndTime: { $gt: now }
                    },
                    { $inc: { seatsAvailable: -tickets } },
                    { new: true, session }
                );

                if (!reservedEvent) {
                    failureStatus = 409;
                    failureMessage = "Seats are no longer available";
                    throw new Error(failureMessage);
                }

                const created = await Booking.create(
                    [{
                        userId,
                        eventId,
                        tickets,
                        totalPrice: event.ticketPrice * tickets,
                        status: "confirmed",
                        bookingDate: now
                    }],
                    { session }
                );
                booking = created[0];
            });
        } finally {
            await session.endSession();
        }

        return res.status(201).json({ message: "Tickets booked successfully", booking });
    } catch (error) {
        console.error("Ticket booking failed:", error);
        if (failureStatus !== undefined) {
            return res.status(failureStatus).json({ message: failureMessage });
        }
        return res.status(500).json({ message: "Internal server error" });
    }
};

const addSeats = async (req: AuthenticatedRequest, res: Response) => {
    try {
        const { id } = req.params;
        const { seats } = req.body;

        // Verify authentication.
        if (!req.user) {
            return res.status(401).json({
                message: "Unauthorized"
            });
        }

        // Only administrators can add seats.
        if (req.user.role !== "admin") {
            return res.status(403).json({
                message: "Admin access required"
            });
        }

        // Validate the number of seats being added.
        if (
            typeof seats !== "number" ||
            !Number.isSafeInteger(seats) ||
            seats <= 0
        ) {
            return res.status(400).json({
                message: "Seats must be a positive integer"
            });
        }

        // Atomically increment available seats to avoid race conditions.
        const updatedEvent = await Event.findByIdAndUpdate(
            id,
            {
                $inc: {
                    seatsAvailable: seats
                }
            },
            {
                new: true,
                runValidators: true
            }
        );

        if (!updatedEvent) {
            return res.status(404).json({
                message: "Event not found"
            });
        }

        return res.status(200).json({
            message: "Seats added successfully",
            event: updatedEvent
        });
    } catch (error) {
        console.error("Failed to add seats:", error);

        return res.status(500).json({
            message: "Internal server error"
        });
    }
};

const getMyBookings = async (
    req: AuthenticatedRequest,
    res: Response
) => {
    try {
        const userId = req.user?._id;

        // Ensure the request belongs to an authenticated user.
        if (!userId) {
            return res.status(401).json({
                message: "Unauthorized"
            });
        }

        // Retrieve only the authenticated user's bookings.
        const bookings = await Booking.find({
            userId: userId
        });

        return res.status(200).json({
            message: "Bookings retrieved successfully",
            bookings
        });

    } catch (error) {
        console.error("Failed to retrieve bookings:", error);

        return res.status(500).json({
            message: "Internal server error"
        });
    }
};

const cancelBooking = async (
    req: AuthenticatedRequest,
    res: Response
) => {
    let session: mongoose.ClientSession | undefined;

    try {
        const { id } = req.params;
        const userId = req.user?._id;

        if (!userId) {
            return res.status(401).json({
                message: "Unauthorized"
            });
        }

        if (!id) {
            return res.status(400).json({
                message: "Booking ID is required"
            });
        }

        session = await mongoose.startSession();

        const cancelledBooking = await session.withTransaction(async () => {

            // Retrieve the booking within the transaction.
            const booking = await Booking.findById(
                id,
                null,
                { session }
            );

            if (!booking) {
                throw Object.assign(
                    new Error("Booking not found"),
                    { statusCode: 404 }
                );
            }

            // Verify booking ownership.
            if (String(booking.userId) !== String(userId)) {
                throw Object.assign(
                    new Error("You cannot cancel another user's booking"),
                    { statusCode: 403 }
                );
            }

            // Prevent duplicate cancellations.
            if (booking.status === "cancelled") {
                throw Object.assign(
                    new Error("Booking is already cancelled"),
                    { statusCode: 409 }
                );
            }

            // Retrieve the associated event.
            const event = await Event.findById(
                booking.eventId,
                null,
                { session }
            );

            if (!event) {
                throw Object.assign(
                    new Error("Event not found"),
                    { statusCode: 404 }
                );
            }

            // Cancellation is allowed only before the event starts.
            if (event.dateAndTime <= new Date()) {
                throw Object.assign(
                    new Error("Event has already started"),
                    { statusCode: 409 }
                );
            }

            // Atomically cancel only a confirmed booking.
            const updatedBooking = await Booking.findOneAndUpdate(
                {
                    _id: booking._id,
                    userId: userId,
                    status: "confirmed"
                },
                {
                    $set: {
                        status: "cancelled"
                    }
                },
                {
                    new: true,
                    session
                }
            );

            if (!updatedBooking) {
                throw Object.assign(
                    new Error("Booking cancellation failed"),
                    { statusCode: 409 }
                );
            }

            // Atomically restore the number of tickets originally booked.
            const updatedEvent = await Event.findOneAndUpdate(
                {
                    _id: booking.eventId,
                    dateAndTime: { $gt: new Date() }
                },
                {
                    $inc: {
                        seatsAvailable: booking.tickets
                    }
                },
                {
                    new: true,
                    session
                }
            );

            // If seat restoration fails, the booking update is rolled back.
            if (!updatedEvent) {
                throw Object.assign(
                    new Error("Unable to restore available seats"),
                    { statusCode: 409 }
                );
            }

            return updatedBooking;
        });

        // Send the response only after the transaction commits.
        return res.status(200).json({
            message: "Booking cancelled successfully",
            booking: cancelledBooking
        });

    } catch (error: unknown) {

        if (
            error instanceof Error &&
            "statusCode" in error &&
            typeof error.statusCode === "number" &&
            [403, 404, 409].includes(error.statusCode)
        ) {
            return res.status(error.statusCode).json({
                message: error.message
            });
        }

        console.error("Booking cancellation failed:", error);

        return res.status(500).json({
            message: "Internal server error"
        });

    } finally {
        if (session) {
            await session.endSession();
        }
    }
};
export {
    bookTickets,
    addSeats,
    getMyBookings,
    cancelBooking
};
