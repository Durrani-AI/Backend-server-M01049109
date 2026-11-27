// Load environment variables from config.env for local development
require("dotenv").config({ path: "./config.env" });
const express = require("express");
const cors = require("cors");
const path = require("path");
const { MongoClient, ObjectId } = require("mongodb");

const app = express();
const PORT = process.env.PORT || 3000;

// Build the MongoDB Atlas connection string from environment variables
const uri = process.env.MONGODB_PREFIX + process.env.MONGODB_USERNAME + ":" + process.env.MONGODB_PASSWORD + process.env.MONGODB_URL;
const client = new MongoClient(uri);
const db = client.db("SchoolActivities");

// Enable CORS and JSON request body parsing
app.use(cors());
app.use(express.json());

// Logger middleware: outputs every incoming request method and URL to the server console
app.use(function(request, response, next) {
    console.log(request.method + " request to: " + request.url);
    next();
});

// Static file middleware: serves lesson images from /images, or returns 404 if the image does not exist
app.use("/images", express.static(path.join(__dirname, "images")));
app.use("/images", function(request, response) {
    response.status(404).send("Image not found");
});

// Root route to confirm the server is running
app.get("/", function(request, response) {
    response.send("Backend server is running. Try /lessons to see the lessons.");
});

// GET /lessons: returns all lessons from the lessons collection as JSON
app.get("/lessons", async function(request, response) {
    try {
        const collection = db.collection("lessons");
        const results = await collection.find({}).toArray();
        response.send(results);
    } catch (err) {
        console.error("Error getting lessons:", err);
        response.status(500).send({ error: "Could not get lessons" });
    }
});

// GET /search: searches lessons by subject, location, price, or availability (Challenge Task)
app.get("/search", async function(request, response) {
    const queryText = String(request.query.q || "").trim();
    try {
        const collection = db.collection("lessons");
        if (queryText === "") {
            const allLessons = await collection.find({}).toArray();
            return response.send(allLessons);
        }
        const safeText = queryText.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const regex = new RegExp(safeText, "i");
        const orConditions = [
            { subject: regex },
            { location: regex },
            { price: regex }
        ];
        if (!isNaN(Number(queryText))) {
            orConditions.push({ availability: Number(queryText) });
        }
        const results = await collection.find({ $or: orConditions }).toArray();
        response.send(results);
    } catch (err) {
        console.error("Error searching lessons:", err);
        response.status(500).send({ error: "Could not search lessons" });
    }
});

// POST /orders: saves a new order to the orders collection
app.post("/orders", async function(request, response) {
    const body = request.body;
    if (!body || Object.keys(body).length === 0) {
        return response.status(400).send({ error: "Order is empty" });
    }
    if (Array.isArray(body.lessonIDs) && body.spaces === undefined) {
        body.spaces = body.lessonIDs.length;
    }
    try {
        console.log("New order received:", body);
        const collection = db.collection("orders");
        const result = await collection.insertOne(body);
        response.send(result);
    } catch (err) {
        console.error("Error saving order:", err);
        response.status(500).send({ error: "Could not save order" });
    }
});

// PUT /lessons/:_id: updates any attribute(s) of a lesson in the lessons collection by its ObjectId
app.put("/lessons/:_id", async function(request, response) {
    const body = request.body;
    const tempid = request.params._id;

    if (!ObjectId.isValid(tempid)) {
        return response.status(400).send({ error: "Invalid lesson id" });
    }

    try {
        const collection = db.collection("lessons");
        const query = { _id: new ObjectId(tempid) };
        const updates = {
            $set: body
        };
        const result = await collection.updateOne(query, updates);
        response.send(result);
        console.log(result);
    } catch (err) {
        console.error("Error updating lesson:", err);
        response.status(500).send({ error: "Could not update lesson" });
    }
});

// GET /enrolment/:lessonid: returns the total number of slots purchased for a lesson (Challenge Task)
app.get("/enrolment/:lessonid", async function(request, response) {
    const lessonId = request.params.lessonid;
    try {
        const collection = db.collection("orders");
        const matchingOrders = await collection.find({ lessonIDs: lessonId }).toArray();
        let enrolmentCount = 0;
        for (const order of matchingOrders) {
            for (const id of order.lessonIDs) {
                if (id === lessonId) {
                    enrolmentCount = enrolmentCount + 1;
                }
            }
        }
        response.send({ lessonId: lessonId, enrolment: enrolmentCount });
    } catch (err) {
        console.error("Error getting enrolment:", err);
        response.status(500).send({ error: "Could not get enrolment" });
    }
});

// 404 handler for any unrecognised routes
app.use(function(request, response) {
    response.status(404).send("Resource not found");
});

// Connect to MongoDB Atlas and start the Express server
async function startServer() {
    try {
        await client.connect();
        console.log("Connected to MongoDB");
    } catch (err) {
        console.error("Could not connect to MongoDB:", err.message);
    }
    app.listen(PORT, function() {
        console.log("App started on port " + PORT);
    });
}

startServer();
