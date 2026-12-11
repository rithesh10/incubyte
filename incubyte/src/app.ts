import express from "express";
import cors from "cors";
import userRoutes from "./routes/user.routes.js";
import eventRoutes from "./routes/event.route.js";
import bookingRoutes from "./routes/booking.routes.js";

const app = express();

app.use(cors());
app.use(express.json());

// Keep /api/auth for the auth API while retaining the existing /api/users path.
app.use("/api/auth", userRoutes);
app.use("/api/users", userRoutes);
app.use("/api/events", eventRoutes);
app.use("/api/bookings", bookingRoutes);

export default app;
