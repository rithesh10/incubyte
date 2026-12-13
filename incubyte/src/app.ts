import express from "express";
import cors from "cors";
import userRoutes from "./routes/user.routes.js";
import eventRoutes from "./routes/event.route.js";
import bookingRoutes from "./routes/booking.routes.js";

const app = express();

const allowedOrigins = (process.env.CORS_ORIGIN || "http://localhost:5173")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

app.use(cors({
    origin: (origin, callback) => {
        // Permit non-browser clients without an Origin header, and only allow
        // browser origins explicitly configured for this deployment.
        if (!origin || allowedOrigins.includes(origin)) {
            callback(null, true);
            return;
        }
        callback(null, false);
    }
}));
app.use(express.json());

// Keep /api/auth for the auth API while retaining the existing /api/users path.
app.use("/api/auth", userRoutes);
app.use("/api/users", userRoutes);
app.use("/api/events", eventRoutes);
app.use("/api/bookings", bookingRoutes);

export default app;
