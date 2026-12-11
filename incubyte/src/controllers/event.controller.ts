import type { Request, Response } from "express";
import { Event } from "../models/event.model.js";
import e from "express";
import { stringify } from "querystring";
const createEvent = async (req: Request, res: Response) => {
  try {
    const {
      eventCode,
      name,
      venue,
      category,
      dateAndTime,
      ticketPrice,
      seatsAvailable,
    } = req.body;

    if (
      !eventCode ||
      !name ||
      !venue ||
      !category ||
      !dateAndTime ||
      ticketPrice == null ||
      seatsAvailable == null
    ) {
      return res.status(400).json({ message: "Missing required event fields" });
    }

    // Validate numeric and date fields before sending data to MongoDB.
    const parsedDate = new Date(dateAndTime);
    if (Number.isNaN(parsedDate.getTime())) {
      return res.status(400).json({ message: "dateAndTime must be a valid date" });
    }
    if (typeof ticketPrice !== "number" || !Number.isFinite(ticketPrice) || ticketPrice < 0) {
      return res.status(400).json({ message: "ticketPrice must be a non-negative number" });
    }
    if (typeof seatsAvailable !== "number" || !Number.isInteger(seatsAvailable) || seatsAvailable < 0) {
      return res.status(400).json({ message: "seatsAvailable must be a non-negative integer" });
    }

    const event = await Event.create({
      eventCode,
      name,
      venue,
      category,
      dateAndTime,
      ticketPrice,
      seatsAvailable,
    });

    return res.status(201).json({
      message: "Event created successfully",
      event: event,
    });
  } catch (error) {
    console.error("Event creation failed:", error);
    if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
      return res.status(409).json({ message: "An event with this event code already exists" });
    }
    if (error instanceof Error && error.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    return res.status(500).json({ message: "Internal server error" });
  }
};

const getEvents = async (req: Request, res: Response) => {
  try {
    // Only show events that have not started yet.
    const events = await Event.find({
      dateAndTime: { $gt: new Date() },
    });

    return res.status(200).json({
      message: "Upcoming events retrieved successfully",
      events,
    });
  } catch (error) {
    console.error("Failed to retrieve events:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

const searchEvents = async (req: Request, res: Response) => {
  try {
    const query = req.query as Record<string, unknown>;
    const filter: Record<string, unknown> = {};
    const textFields = ["name", "venue", "category"] as const;
    const hasFilters = Object.values(query).some((value) => value !== undefined && value !== "");

    // Build case-insensitive literal searches; escape regex metacharacters from input.
    for (const field of textFields) {
      const value = query[field];
      if (typeof value === "string" && value.trim()) {
        const escaped = value.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        filter[field] = new RegExp(escaped, "i");
      }
    }

    const startDate = query.startDate;
    const endDate = query.endDate;
    const dateFilter: { $gte?: Date; $lte?: Date } = {};

    if (startDate !== undefined) {
      if (typeof startDate !== "string" || Number.isNaN(Date.parse(startDate))) {
        return res.status(400).json({ message: "Invalid startDate" });
      }
      dateFilter.$gte = new Date(startDate);
    }
    if (endDate !== undefined) {
      if (typeof endDate !== "string" || Number.isNaN(Date.parse(endDate))) {
        return res.status(400).json({ message: "Invalid endDate" });
      }
      dateFilter.$lte = new Date(endDate);
    }
    if (dateFilter.$gte && dateFilter.$lte && dateFilter.$gte > dateFilter.$lte) {
      return res.status(400).json({ message: "startDate must be before or equal to endDate" });
    }
    if (Object.keys(dateFilter).length > 0) {
      filter.dateAndTime = dateFilter;
    } else if (!hasFilters) {
      filter.dateAndTime = { $gt: new Date() };
    }

    const priceFilter: { $gte?: number; $lte?: number } = {};
    for (const [key, operator] of [["minPrice", "$gte"], ["maxPrice", "$lte"]] as const) {
      const value = query[key];
      if (value !== undefined) {
        if (typeof value !== "string" || value.trim() === "") {
          return res.status(400).json({ message: `Invalid ${key}` });
        }
        const parsed = Number(value);
        if (!Number.isFinite(parsed) || parsed < 0) {
          return res.status(400).json({ message: `Invalid ${key}` });
        }
        priceFilter[operator] = parsed;
      }
    }
    if (priceFilter.$gte !== undefined && priceFilter.$lte !== undefined && priceFilter.$gte > priceFilter.$lte) {
      return res.status(400).json({ message: "minPrice must be less than or equal to maxPrice" });
    }
    if (Object.keys(priceFilter).length > 0) {
      filter.ticketPrice = priceFilter;
    }

    const events = await Event.find(filter);
    return res.status(200).json({ message: "Events retrieved successfully", events });
  } catch (error) {
    console.error("Event search failed:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

const updateEvent = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;

        const {
            eventCode,
            name,
            venue,
            category,
            dateAndTime,
            ticketPrice,
            seatsAvailable
        } = req.body;

        const updates: Record<string, unknown> = {};

        if (eventCode !== undefined)
            updates.eventCode = eventCode;

        if (name !== undefined)
            updates.name = name;

        if (venue !== undefined)
            updates.venue = venue;

        if (category !== undefined)
            updates.category = category;

        if (dateAndTime !== undefined)
            updates.dateAndTime = dateAndTime;

        if (ticketPrice !== undefined)
            updates.ticketPrice = ticketPrice;

        if (seatsAvailable !== undefined)
            updates.seatsAvailable = seatsAvailable;

        if (Object.keys(updates).length === 0) {
            return res.status(400).json({
                message: "No fields provided for update"
            });
        }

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

    } catch (error: any) {

        if (error.code === 11000) {
            return res.status(409).json({
                message: "Event code already exists"
            });
        }

        if (
            error.name === "ValidationError" ||
            error.name === "CastError"
        ) {
            return res.status(400).json({
                message: "Invalid event data"
            });
        }

        return res.status(500).json({
            message: "Internal server error"
        });
    }
};


const deleteEvent = async (req: Request, res: Response) => {
    try {
        const {id}=req.params;
        const deleteEvent=await Event.findByIdAndDelete(id);
        if(deleteEvent)
        {
            return res.status(200).json({message:"deleted event successfylly"});

        }
        else{
            return res.status(404).json({message:"event not found"})
        }
    
    } catch (error:any) {
        return res.status(500).json({message:"deletion failed"+String(e)})
        
    }

};

export {
    createEvent,
    getEvents,
    searchEvents,
    updateEvent,
    deleteEvent
}
