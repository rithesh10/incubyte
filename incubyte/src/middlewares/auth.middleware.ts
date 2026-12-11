import type { RequestHandler } from "express";
import jwt, { type JwtPayload } from "jsonwebtoken";
import { User } from "../models/user.model.js";

export type AuthenticatedUser = {
    _id: string;
    id: string;
    name: string;
    email: string;
    role: "user" | "admin";
};

declare global {
    namespace Express {
        interface Request {
            user?: AuthenticatedUser;
        }
    }
}

// Verify the bearer token, load its current account, and attach only safe fields.
export const authenticate: RequestHandler = async (req, res, next) => {
    const authorization = req.get("authorization");
    const match = authorization?.match(/^Bearer\s+(\S+)$/i);

    if (!match) {
        res.status(401).json({ message: "Authentication token is required" });
        return;
    }

    const secret = process.env.JWT_SECRET;
    if (!secret) {
        res.status(500).json({ message: "Authentication is not configured" });
        return;
    }

    let subject: string;
    try {
        const payload = jwt.verify(match[1], secret);
        if (typeof payload === "string" || typeof (payload as JwtPayload).sub !== "string") {
            res.status(401).json({ message: "Invalid authentication token" });
            return;
        }
        subject = (payload as JwtPayload).sub as string;
    } catch {
        res.status(401).json({ message: "Invalid or expired authentication token" });
        return;
    }

    try {
        // Exclude the hash in MongoDB and explicitly whitelist attached properties.
        const user = await User.findById(subject).select("-passwordHash");
        if (!user) {
            res.status(401).json({ message: "User account was not found" });
            return;
        }

        const id = String(user._id);
        req.user = {
            _id: id,
            id,
            name: user.name,
            email: user.email,
            role: user.role,
        };

        next();
    } catch (error) {
        console.error("Authentication lookup failed:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

// Restrict administrative routes after authenticate has attached the user.
export const requireAdmin: RequestHandler = (req, res, next) => {
    if (!req.user) {
        res.status(401).json({ message: "Authentication required" });
        return;
    }
    if (req.user.role !== "admin") {
        res.status(403).json({ message: "Admin access required" });
        return;
    }
    next();
};
