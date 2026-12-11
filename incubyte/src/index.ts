import "dotenv/config";
import connectDB from "./database/db.js";
import app from "./app.js";

const startServer = async (): Promise<void> => {
    try {
        await connectDB();

        const port = Number(process.env.PORT) || 4000;
        app.listen(port, () => {
            console.log(`Server started on port ${port}`);
        });
    } catch (error) {
        console.error("Failed to start server:", error);
        process.exitCode = 1;
    }
};

void startServer();
