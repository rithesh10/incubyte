import mongoose from "mongoose";

const connectDB = async (): Promise<void> => {
    const databaseUrl = process.env.DATABASE_URL;

    // Ensure the database connection string is configured.
    if (!databaseUrl) {
        throw new Error("DATABASE_URL is not configured");
    }

    try {
        const connection = await mongoose.connect(databaseUrl);

        console.log(
            `MongoDB connected: ${connection.connection.host}`
        );

    } catch (error) {
        console.error("MongoDB connection failed:", error);
        throw error;
    }
};

export default connectDB;