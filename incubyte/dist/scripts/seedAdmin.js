import "dotenv/config";
import bcrypt from "bcrypt";
import mongoose from "mongoose";
import connectDB from "../database/db.js";
import { User } from "../models/user.model.js";
const seedAdmin = async () => {
    const name = process.env.ADMIN_NAME?.trim();
    const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
    const password = process.env.ADMIN_PASSWORD;
    if (!name || !email || !password) {
        throw new Error("Set ADMIN_NAME, ADMIN_EMAIL, and ADMIN_PASSWORD in the backend .env file.");
    }
    if (password.length < 8) {
        throw new Error("ADMIN_PASSWORD must contain at least 8 characters.");
    }
    await connectDB();
    const existingUser = await User.findOne({ email });
    if (existingUser) {
        if (existingUser.role !== "admin") {
            throw new Error("That email already belongs to a non-admin user. Choose another ADMIN_EMAIL.");
        }
        console.log(`Admin account already exists for ${email}. No changes made.`);
        return;
    }
    const passwordHash = await bcrypt.hash(password, 12);
    await User.create({ name, email, passwordHash, role: "admin" });
    console.log(`Admin account created for ${email}.`);
};
try {
    await seedAdmin();
}
catch (error) {
    console.error("Admin seed failed:", error instanceof Error ? error.message : "Unknown error");
    process.exitCode = 1;
}
finally {
    await mongoose.disconnect();
}
