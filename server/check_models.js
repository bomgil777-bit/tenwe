require('dotenv').config();
const { GoogleGenerativeAI } = require("@google/generative-ai");

async function listModels() {
    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    try {
        // For some SDK versions, listing models might be different, 
        // but let's try the standard method or a direct fetch if SDK fails.

        // Attempt 1: Using SDK if available (some versions don't expose listModels cleanly on client)
        // Actually, standard SDK usage usually implies knowing the model.

        // Let's rely on a reliable model we know exists first: 'gemini-pro'
        // If that works, we know the key is good.

        console.log("Checking API Key validity with 'gemini-pro'...");
        const model = genAI.getGenerativeModel({ model: "gemini-pro" });
        const result = await model.generateContent("Hello");
        console.log("Success with gemini-pro? ", !!result);

        // Attempt to access 1.5 Flash again with specific error catching
        console.log("Checking 'gemini-1.5-flash'...");
        const flash = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });
        try {
            await flash.generateContent("Test");
            console.log("Success with gemini-1.5-flash");
        } catch (e) {
            console.log("Failed gemini-1.5-flash:", e.message);
        }

    } catch (error) {
        console.error("Error:", error.message);
    }
}

listModels();
