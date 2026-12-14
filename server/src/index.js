
import express from 'express';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { rateLimit } from 'express-rate-limit';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { validateWorld } from '../../shared/validation.js';
import { findPath } from '../../shared/navigation.js';

dotenv.config({
    path: fileURLToPath(new URL('../.env', import.meta.url))
});

const app = express();
const port = Number(process.env.PORT) || 5000;

app.disable('x-powered-by');

// Trust Render's reverse proxy when hosted on Render.
if (process.env.RENDER === 'true') {
    app.set('trust proxy', 1);
}

// Basic security headers.
app.use((req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('X-Frame-Options', 'DENY');
    res.set('Referrer-Policy', 'no-referrer');
    next();
});

// General API rate limit.
const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 200,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: req => req.path === '/health',
    message: {
        error: 'Too many requests. Please try again later.'
    }
});

// Limit expensive pathfinding requests.
const routeLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 30,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: {
        error: 'Too many route requests. Please try again shortly.'
    }
});

// Protect MongoDB against repeated submissions.
const saveLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: {
        error: 'Too many world saves. Please try again later.'
    }
});

// Shared safety limit for database writes.
const globalSaveLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 60,
    keyGenerator: () => 'global-world-saves',
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: {
        error: 'The public library has reached its hourly save limit.'
    }
});

app.use('/api', apiLimiter);
app.post('/api/route', routeLimiter);
app.post('/api/worlds', saveLimiter, globalSaveLimiter);

app.use(express.json({ limit: '600kb' }));

// MongoDB schemas.
const pointSchema = new mongoose.Schema({
    x: Number,
    y: Number
}, { _id: false });

const worldSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        maxlength: 80
    },
    width: Number,
    height: Number,
    map: [Number],
    start: pointSchema,
    goal: pointSchema,
    coins: [pointSchema]
}, {
    timestamps: true,
    versionKey: false
});

worldSchema.index({ updatedAt: -1 });

const World = mongoose.model('World', worldSchema);

const ready = () => mongoose.connection.readyState === 1;

const requireDb = (req, res, next) => {
    if (ready()) return next();

    return res.status(503).json({
        error: 'Database unavailable. You can still scan, play and export maps locally.'
    });
};

// Health check.
app.get('/api/health', (req, res) => {
    res.json({
        status: 'ok',
        database: ready() ? 'connected' : 'offline'
    });
});

// World validation.
function checked(body, res) {
    try {
        return validateWorld(body);
    } catch (e) {
        res.status(400).json({ error: e.message });
        return null;
    }
}

// A* pathfinding API.
app.post('/api/route', (req, res) => {
    const world = checked(req.body, res);
    if (!world) return;

    const result = findPath(world, world.start, world.goal);

    res.json({
        reachable: !!result.path.length,
        distance: result.distance,
        nodesExplored: result.visited.length,
        path: result.path
    });
});

// List saved worlds.
app.get('/api/worlds', requireDb, async (req, res) => {
    const worlds = await World.find()
        .select('name width height createdAt updatedAt')
        .sort({ updatedAt: -1 })
        .limit(50)
        .lean();

    res.json(worlds);
});

// Save a world.
app.post('/api/worlds', requireDb, async (req, res) => {
    const world = checked(req.body, res);

    if (world) {
        res.status(201).json(await World.create(world));
    }
});

// Retrieve a saved world.
app.get('/api/worlds/:id', requireDb, async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({
            error: 'Invalid world ID'
        });
    }

    const world = await World.findById(req.params.id).lean();

    if (!world) {
        return res.status(404).json({
            error: 'World not found'
        });
    }

    res.json(world);
});

// Unknown API endpoints.
app.use('/api', (req, res) => {
    res.status(404).json({
        error: 'Unknown API route'
    });
});

// Serve the production React application.
const dist = fileURLToPath(
    new URL('../../client/dist/', import.meta.url)
);

if (existsSync(dist)) {
    app.use(express.static(dist));

    app.get('/{*splat}', (req, res) => {
        res.sendFile(`${dist}index.html`);
    });
}

// Global error handling.
app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);

    if (err.type === 'entity.too.large') {
        return res.status(413).json({
            error: 'Request too large'
        });
    }

    if (err instanceof SyntaxError && err.status === 400) {
        return res.status(400).json({
            error: 'Invalid JSON'
        });
    }

    console.error(err.message);

    res.status(500).json({
        error: 'Unexpected server error'
    });
});

// Start the server.
app.listen(port, '0.0.0.0', () => {
    console.log(`INKVERSE API on port ${port}`);
});

// Connect to MongoDB.
if (process.env.MONGODB_URI) {
    mongoose.connect(process.env.MONGODB_URI, {
        serverSelectionTimeoutMS: 5000
    })
        .then(() => console.log('MongoDB connected'))
        .catch(() => console.warn(
            'MongoDB connection failed; restart after fixing configuration. Local play remains available.'
        ));
} else {
    console.log('No MongoDB URI configured; cloud library unavailable.');
}
