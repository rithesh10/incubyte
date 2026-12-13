import type { Request, Response } from "express";
import { Event } from "../models/event.model.js";

// Only these fields are permitted during event creation and updates.
const EVENT_FIELDS = [
    "eventCode",
    "name",
    "venue",
    "category",
    "dateAndTime",
    "ticketPrice",
    "seatsAvailable"
] as const;

const SEARCH_FIELDS = ["name", "venue", "category"] as const;

function validateFutureEventDate(value: unknown): string | null {
    const parsedDate = value instanceof Date
        ? new Date(value.getTime())
        : new Date(value as string | number);

    if (Number.isNaN(parsedDate.getTime())) {
        return "dateAndTime must be a valid date";
    }

    if (parsedDate.getTime() <= Date.now()) {
        return "dateAndTime must be in the future";
    }

    return null;
}


// ==================== HELPER FUNCTIONS ====================

// Extract permitted fields to prevent unintended database updates.
function extractEventFields(
    body: Record<string, unknown>
): Record<string, unknown> {

    const fields: Record<string, unknown> = {};

    for (const field of EVENT_FIELDS) {
        if (body[field] !== undefined) {
            fields[field] = body[field];
        }
    }

    return fields;
}

// Validate mandatory fields and business constraints during creation.
function validateEventCreation(
    data: Record<string, unknown>
): string | null {

    const {
        eventCode,
        name,
        venue,
        category,
        dateAndTime,
        ticketPrice,
        seatsAvailable
    } = data;

    if (
        !eventCode ||
        !name ||
        !venue ||
        !category ||
        !dateAndTime ||
        ticketPrice == null ||
        seatsAvailable == null
    ) {
        return "Missing required event fields";
    }

    const dateError = validateFutureEventDate(dateAndTime);
    if (dateError) return dateError;

    // Free events are permitted, but negative prices are not.
    if (
        typeof ticketPrice !== "number" ||
        !Number.isFinite(ticketPrice) ||
        ticketPrice < 0
    ) {
        return "ticketPrice must be a non-negative number";
    }

    // Available seats must always be non-negative whole numbers.
    if (
        typeof seatsAvailable !== "number" ||
        !Number.isInteger(seatsAvailable) ||
        seatsAvailable < 0
    ) {
        return "seatsAvailable must be a non-negative integer";
    }

    return null;
}

// MongoDB returns error code 11000 when a unique index is violated.
function isDuplicateKeyError(error: unknown): boolean {
    return (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === 11000
    );
}

// Identify database validation and type-casting errors.
function isValidationError(error: unknown): boolean {
    return (
        typeof error === "object" &&
        error !== null &&
        "name" in error &&
        (
            error.name === "ValidationError" ||
            error.name === "CastError"
        )
    );
}

// Escape regex characters so user input is treated as literal text.
function escapeRegex(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}


// ==================== CREATE EVENT ====================

/**
 * Creates a new event after validating the request.
 * Duplicate event codes are rejected using MongoDB's unique index.
 */
const createEvent = async (req: Request, res: Response) => {
    try {
        const eventData = extractEventFields(req.body);

        const validationError = validateEventCreation(eventData);

        if (validationError) {
            return res.status(400).json({
                message: validationError
            });
        }

        const event = await Event.create(eventData);

        return res.status(201).json({
            message: "Event created successfully",
            event
        });

    } catch (error) {
        console.error("Event creation failed:", error);

        if (isDuplicateKeyError(error)) {
            return res.status(409).json({
                message: "An event with this event code already exists"
            });
        }

        if (
            error instanceof Error &&
            error.name === "ValidationError"
        ) {
            return res.status(400).json({
                message: error.message
            });
        }

        return res.status(500).json({
            message: "Internal server error"
        });
    }
};


// ==================== GET EVENTS ====================

/**
 * Retrieves events that have not started yet.
 * Returns an empty array when no upcoming events are available.
 */
const getEvents = async (req: Request, res: Response) => {
    try {
        const events = await Event.find({
            dateAndTime: { $gt: new Date() }
        });

        return res.status(200).json({
            message: "Upcoming events retrieved successfully",
            events
        });

    } catch (error) {
        console.error("Failed to retrieve events:", error);

        return res.status(500).json({
            message: "Internal server error"
        });
    }
};


// ==================== SEARCH EVENTS ====================

/**
 * Searches events using optional text, date and price filters.
 * Multiple filters are combined using MongoDB's implicit AND operation.
 */
const searchEvents = async (req: Request, res: Response) => {
    try {
        const query = req.query as Record<string, unknown>;

        const filter: Record<string, unknown> = {};

        const hasFilters = Object.values(query).some(
            value => value !== undefined && value !== ""
        );

        // Apply case-insensitive text filters.
        for (const field of SEARCH_FIELDS) {
            const value = query[field];

            if (typeof value === "string" && value.trim()) {
                filter[field] = new RegExp(
                    escapeRegex(value.trim()),
                    "i"
                );
            }
        }

        // Build and validate the optional date range.
        const dateFilter: {
            $gte?: Date;
            $lte?: Date;
        } = {};

        const { startDate, endDate } = query;

        if (startDate !== undefined) {
            if (
                typeof startDate !== "string" ||
                Number.isNaN(Date.parse(startDate))
            ) {
                return res.status(400).json({
                    message: "Invalid startDate"
                });
            }

            dateFilter.$gte = new Date(startDate);
        }

        if (endDate !== undefined) {
            if (
                typeof endDate !== "string" ||
                Number.isNaN(Date.parse(endDate))
            ) {
                return res.status(400).json({
                    message: "Invalid endDate"
                });
            }

            dateFilter.$lte = new Date(endDate);
        }

        // The beginning of the range cannot exceed its end.
        if (
            dateFilter.$gte &&
            dateFilter.$lte &&
            dateFilter.$gte > dateFilter.$lte
        ) {
            return res.status(400).json({
                message: "startDate must be before or equal to endDate"
            });
        }

        if (Object.keys(dateFilter).length > 0) {
            filter.dateAndTime = dateFilter;
        } else if (!hasFilters) {
            // Without search filters, return upcoming events.
            filter.dateAndTime = { $gt: new Date() };
        }

        // Build and validate the optional price range.
        const priceFilter: {
            $gte?: number;
            $lte?: number;
        } = {};

        const priceFields = [
            ["minPrice", "$gte"],
            ["maxPrice", "$lte"]
        ] as const;

        for (const [key, operator] of priceFields) {
            const value = query[key];

            if (value === undefined) {
                continue;
            }

            if (
                typeof value !== "string" ||
                value.trim() === ""
            ) {
                return res.status(400).json({
                    message: `Invalid ${key}`
                });
            }

            const price = Number(value);

            if (!Number.isFinite(price) || price < 0) {
                return res.status(400).json({
                    message: `Invalid ${key}`
                });
            }

            priceFilter[operator] = price;
        }

        // Explicit undefined checks allow zero-price searches.
        if (
            priceFilter.$gte !== undefined &&
            priceFilter.$lte !== undefined &&
            priceFilter.$gte > priceFilter.$lte
        ) {
            return res.status(400).json({
                message: "minPrice must be less than or equal to maxPrice"
            });
        }

        if (Object.keys(priceFilter).length > 0) {
            filter.ticketPrice = priceFilter;
        }

        const events = await Event.find(filter);

        return res.status(200).json({
            message: "Events retrieved successfully",
            events
        });

    } catch (error) {
        console.error("Event search failed:", error);

        return res.status(500).json({
            message: "Internal server error"
        });
    }
};


// ==================== UPDATE EVENT ====================

/**
 * Updates the supplied fields of an existing event.
 * Schema validators remain enabled during database updates.
 */
const updateEvent = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;

        const updates = extractEventFields(req.body);

        if (updates.dateAndTime !== undefined) {
            const dateError = validateFutureEventDate(updates.dateAndTime);
            if (dateError) {
                return res.status(400).json({ message: dateError });
            }
        }

        if (Object.keys(updates).length === 0) {
            return res.status(400).json({
                message: "No fields provided for update"
            });
        }

        // Return the updated document and enforce schema constraints.
        const event = await Event.findByIdAndUpdate(
            id,
            updates,
            {
                new: true,
                runValidators: true
            }
        );

        if (!event) {
            return res.status(404).json({
                message: "Event not found"
            });
        }

        return res.status(200).json({
            message: "Event updated successfully",
            event
        });

    } catch (error) {
        console.error("Event update failed:", error);

        if (isDuplicateKeyError(error)) {
            return res.status(409).json({
                message: "Event code already exists"
            });
        }

        if (isValidationError(error)) {
            return res.status(400).json({
                message: "Invalid event data"
            });
        }

        return res.status(500).json({
            message: "Internal server error"
        });
    }
};


// ==================== DELETE EVENT ====================

/**
 * Deletes an event using its unique database ID.
 * Returns 404 when the requested event does not exist.
 */
const deleteEvent = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;

        const deletedEvent = await Event.findByIdAndDelete(id);

        if (!deletedEvent) {
            return res.status(404).json({
                message: "event not found"
            });
        }

        return res.status(200).json({
            message: "deleted event successfylly"
        });

    } catch (error) {
        console.error("Event deletion failed:", error);

        return res.status(500).json({
            message: "Internal server error"
        });
    }
};


export {
    createEvent,
    getEvents,
    searchEvents,
    updateEvent,
    deleteEvent
};
