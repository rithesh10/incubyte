import { Schema, Types, model } from "mongoose";

interface Booking {
  event: Types.ObjectId;
  customerName: string;
  customerEmail: string;
  quantity: number;
  totalPrice: number;
  status: "pending" | "confirmed" | "cancelled";
}

const bookingSchema = new Schema<Booking>(
  {
    event: {
      type: Schema.Types.ObjectId,
      ref: "Event",
      required: true,
    },
    customerName: { type: String, required: true, trim: true },
    customerEmail: { type: String, required: true, trim: true, lowercase: true },
    quantity: { type: Number, required: true, min: 1 },
    totalPrice: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ["pending", "confirmed", "cancelled"],
      default: "pending",
      required: true,
    },
  },
  { timestamps: true }
);

bookingSchema.index({ event: 1, customerEmail: 1 });

export default model<Booking>("Booking", bookingSchema);