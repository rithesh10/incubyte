import { Schema, Types, model } from "mongoose";

export interface BookingDocument {
    userId: Types.ObjectId;
    eventId: Types.ObjectId;
    tickets: number;
    totalPrice: number;
    status: "pending" | "confirmed" | "cancelled";
    bookingDate: Date;
}

const bookingSchema = new Schema<BookingDocument>(
    {
        userId: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        eventId: {
            type: Schema.Types.ObjectId,
            ref: "Event",
            required: true
        },
        tickets: {
            type: Number,
            required: true,
            min: 1,
            validate: {
                validator: Number.isInteger,
                message: "Tickets must be a whole number"
            }
        },
        totalPrice: {
            type: Number,
            required: true,
            min: 0
        },
        status: {
            type: String,
            enum: ["pending", "confirmed", "cancelled"],
            default: "confirmed",
            required: true
        },
        bookingDate: {
            type: Date,
            default: Date.now,
            required: true
        }
    },
    { timestamps: true }
);

export const Booking = model<BookingDocument>("Booking", bookingSchema);
// export default Booking;
