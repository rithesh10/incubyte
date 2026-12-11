import type { Request, Response } from "express";
import { Event } from "../models/event.model.js";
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

};

const updateEvent = async (req: Request, res: Response) => {

};

const deleteEvent = async (req: Request, res: Response) => {

};

export {
    createEvent,
    getEvents,
    searchEvents,
    updateEvent,
    deleteEvent
};
