import { model, Schema } from "mongoose";

export interface Event {
    eventCode: string;
    name: string;
    venue: string;
    category: string;
    dateAndTime: Date;
    ticketPrice: number;
    seatsAvailable: number;
}

const EventSchema = new Schema<Event>(
    {
        eventCode: {
            type: String,
            required: true,
            unique: true,
            trim: true
        },
        name: {
            type: String,
            required: true,
            trim: true
        },
        venue: {
            type: String,
            required: true,
            trim: true
        },
        category: {
            type: String,
            required: true,
            trim: true
        },
        dateAndTime: {
            type: Date,
            required: true
        },
        ticketPrice: {
            type: Number,
            required: true,
            min: 0
        },
        seatsAvailable: {
            type: Number,
            required: true,
            min: 0,
            validate: {
                validator: Number.isInteger,
                message: "Seats must be a whole number"
            }
        }
    },
    {
        timestamps: true
    }
);

export const EVENT = model<Event>("Event", EventSchema);