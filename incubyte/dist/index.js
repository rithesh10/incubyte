import express from 'express';
import dotenv from 'dotenv';
import cors from 'cors';
dotenv.config();
import connectDB from './database/db.js';
import userRoutes from './routes/user.routes.js';
import eventRoutes from './routes/event.route.js';
import bookingRoutes from './routes/booking.routes.js';
const app = express();
app.use(cors());
app.use(express.json());
app.use('/api/users', userRoutes);
app.use('/api/events', eventRoutes);
app.use('/api/bookings', bookingRoutes);
const startServer = async () => {
    try {
        await connectDB().then(() => console.log("mongodb connected successfully")).catch(() => { console.log("mongodb failed"); });
        app.listen(process.env.PORT || 4000, () => {
            console.log("server started at port", process.env.PORT || 4000);
        });
    }
    catch (e) {
        console.log(e);
    }
};
void startServer();
