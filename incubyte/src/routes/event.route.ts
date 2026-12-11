import express from 'express';
import {createEvent,
    getEvents,
    searchEvents,
    updateEvent,
    deleteEvent} from '../controllers/event.controller.js'
import { authenticate, requireAdmin } from '../middlewares/auth.middleware.js';

const router = express.Router();

router.post('/', authenticate, requireAdmin, createEvent);
router.get('/', getEvents);
router.get('/search', searchEvents);
router.put('/:id', authenticate, requireAdmin, updateEvent);
router.delete('/:id', authenticate, requireAdmin, deleteEvent);

export default router;
