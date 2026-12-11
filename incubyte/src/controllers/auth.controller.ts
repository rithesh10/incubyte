import type { Request, Response } from "express";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { User } from "../models/user.model.js";

// Authentication middleware should attach this verified identity to the request.
type AuthenticatedRequest = Request & {
  user?: { id: string };
};

// Keep password hashes out of every user object returned by this controller.
function toSafeUser(user: { toObject: () => Record<string, unknown> }) {
  const { passwordHash: _passwordHash, ...safeUser } = user.toObject();
  return safeUser;
}

// Sign a short-lived access token using the authenticated user's id as subject.
function generateAccessToken(id: string): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error("JWT_SECRET is not configured");
  }

  return jwt.sign({ sub: id }, secret, { expiresIn: "30m" });
}

// Create a standard user account. Public registration must never grant admin role.
const register = async (req: Request, res: Response) => {
  try {
    const { email, name, password } = req.body;

    if (!email || !name || !password) {
      return res.status(400).json({ message: "Name, email, and password are required" });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.create({
      email,
      name,
      passwordHash,
      role: "user",
    });

    return res.status(201).json({
      message: "User created successfully",
      user: toSafeUser(user),
    });
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === 11000
    ) {
      return res.status(409).json({ message: "Email is already registered" });
    }
    console.error("User registration failed:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

// Verify credentials and return a sanitized user object plus an access token.
const login = async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: "Email and password are required" });
    }

    const user = await User.findOne({ email });
    // Use the same response for unknown emails and wrong passwords.
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    const accessToken = generateAccessToken(String(user._id));
    return res.status(200).json({
      message: "Successfully logged in",
      user: toSafeUser(user),
      accessToken,
    });
  } catch (error) {
    console.error("Login failed:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

// Update only editable profile fields for the identity supplied by auth middleware.
// Role and password changes require separate trusted flows.
const updateProfile = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ message: "Authentication required" });
    }

    const updates: { name?: string; email?: string } = {};
    if (typeof req.body.name === "string") updates.name = req.body.name.trim();
    if (typeof req.body.email === "string") updates.email = req.body.email.trim().toLowerCase();

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ message: "Provide a name or email to update" });
    }

    const user = await User.findByIdAndUpdate(userId, updates, {
      new: true,
      runValidators: true,
    });

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    return res.status(200).json({ message: "Profile updated successfully", user: toSafeUser(user) });
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === 11000
    ) {
      return res.status(409).json({ message: "Email is already registered" });
    }
    console.error("Profile update failed:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

// Access tokens are stateless: this endpoint confirms logout, and the client must
// discard its token. Immediate server-side revocation needs a token denylist/store.
const logout = async (_req: Request, res: Response) => {
  return res.status(200).json({
    message: "Logged out successfully. Discard the access token on the client.",
  });
};

export { register, login, updateProfile, logout };
