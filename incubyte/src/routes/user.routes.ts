import express from 'express';
import {register, login, updateProfile, logout } from '../controllers/auth.controller.js';

const router = express.Router();

router.post('/register', register);
router.post('/login', login);
router.patch('/profile', updateProfile);
router.post('/logout', logout);

export default router;
