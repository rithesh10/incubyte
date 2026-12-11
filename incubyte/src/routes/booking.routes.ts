import express from 'express';
import { bookTickets,
    addSeats,
    getMyBookings,
    cancelBooking} from '../controllers/booking.controller.js'
import { authenticate } from '../middlewares/auth.middleware.js';

const router = express.Router();

router.use(authenticate);

router.post('/events/:id/bookings', bookTickets);
router.post('/events/:id/seats', addSeats);
router.get('/my', getMyBookings);
router.patch('/:id/cancel', cancelBooking);

export default router;
