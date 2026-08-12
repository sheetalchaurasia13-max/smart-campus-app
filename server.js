const express = require("express");
const session = require("express-session");
const bcrypt = require("bcryptjs");
const multer = require("multer");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const app = express();
const PORT = process.env.PORT || 3000;

// --------------------------------------------------
// PATHS
// --------------------------------------------------

const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, "public");
const DATA_FILE = path.join(ROOT, "database.json");
const UPLOAD_DIR = path.join(PUBLIC_DIR, "uploads");

// --------------------------------------------------
// CREATE REQUIRED FOLDERS
// --------------------------------------------------

if (!fs.existsSync(PUBLIC_DIR)) {
    fs.mkdirSync(PUBLIC_DIR, { recursive: true });
}

if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

// --------------------------------------------------
// DATABASE
// --------------------------------------------------

function createEmptyDatabase() {
    return {
        users: [],
        items: [],
        claims: [],
        notifications: [],
        auditLogs: []
    };
}

function loadDatabase() {
    try {
        if (!fs.existsSync(DATA_FILE)) {
            const initial = createEmptyDatabase();
            fs.writeFileSync(
                DATA_FILE,
                JSON.stringify(initial, null, 2)
            );
            return initial;
        }

        const raw = fs.readFileSync(DATA_FILE, "utf8");

        if (!raw.trim()) {
            return createEmptyDatabase();
        }

        const db = JSON.parse(raw);

        db.users = db.users || [];
        db.items = db.items || [];
        db.claims = db.claims || [];
        db.notifications = db.notifications || [];
        db.auditLogs = db.auditLogs || [];

        return db;
    } catch (error) {
        console.error("Database read error:", error);
        return createEmptyDatabase();
    }
}

let db = loadDatabase();

function saveDatabase() {
    fs.writeFileSync(
        DATA_FILE,
        JSON.stringify(db, null, 2)
    );
}

// --------------------------------------------------
// HELPER FUNCTIONS
// --------------------------------------------------

function makeId(prefix) {
    return (
        prefix +
        "_" +
        crypto.randomBytes(6).toString("hex")
    );
}

function now() {
    return new Date().toISOString();
}

function safeUser(user) {
    if (!user) return null;
    return {
        id: user.id,
        name: user.name,
        collegeId: user.collegeId,
        email: user.email,
        department: user.department || "",
        year: user.year || "",
        phone: user.phone || "",
        role: user.role || "student",
        verificationStatus: user.verificationStatus || "pending"
    };
}

function addNotification(userId, message, type = "info") {
    db.notifications.unshift({
        id: makeId("notification"),
        userId,
        message,
        type,
        read: false,
        createdAt: now()
    });
}

function addAuditLog(actorId, action, details = "") {
    db.auditLogs.unshift({
        id: makeId("audit"),
        actorId,
        action,
        details,
        createdAt: now()
    });
}

function requireLogin(req, res, next) {
    if (!req.session.userId) {
        return res.status(401).json({
            success: false,
            message: "Please login first."
        });
    }

    next();
}

function getCurrentUser(req) {
    return db.users.find(
        user => user.id === req.session.userId
    );
}

function requireAdmin(req, res, next) {
    const user = getCurrentUser(req);

    if (!user) {
        return res.status(401).json({
            success: false,
            message: "Please login first."
        });
    }

    if (user.role !== "admin" && user.role !== "security") {
        return res.status(403).json({
            success: false,
            message: "Administrator access required."
        });
    }

    next();
}

// --------------------------------------------------
// MIDDLEWARE & STATIC FILES
// --------------------------------------------------

app.use(express.json({ limit: "5mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(express.static(PUBLIC_DIR));

app.use(
    session({
        secret:
            process.env.SESSION_SECRET ||
            "smart-campus-development-secret-change-this",
        resave: false,
        saveUninitialized: false,
        cookie: {
            httpOnly: true,
            sameSite: "lax",
            secure: false,
            maxAge: 1000 * 60 * 60 * 24 * 7
        }
    })
);

// --------------------------------------------------
// FILE UPLOAD
// --------------------------------------------------

const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, UPLOAD_DIR);
    },

    filename: function (req, file, cb) {
        const extension =
            path.extname(file.originalname) || ".jpg";

        cb(
            null,
            `${Date.now()}-${crypto
                .randomBytes(4)
                .toString("hex")}${extension}`
        );
    }
});

const upload = multer({
    storage,

    limits: {
        fileSize: 5 * 1024 * 1024
    },

    fileFilter: function (req, file, cb) {
        const allowed = [
            "image/jpeg",
            "image/png",
            "image/webp"
        ];

        if (!allowed.includes(file.mimetype)) {
            return cb(
                new Error(
                    "Only JPG, PNG and WEBP images are allowed."
                )
            );
        }

        cb(null, true);
    }
});

// --------------------------------------------------
// AUTHENTICATION (Handled for both /api/ and /api/auth/)
// --------------------------------------------------

const registerHandler = async (req, res) => {
    try {
        const {
            name,
            collegeId,
            email,
            department,
            year,
            phone,
            password
        } = req.body;

        if (!name || !collegeId || !email || !password) {
            return res.status(400).json({
                success: false,
                message: "Please fill all required fields (Name, College ID, Email, Password)."
            });
        }

        const existingUser = db.users.find(
            user =>
                user.email.toLowerCase() === email.toLowerCase() ||
                user.collegeId.toLowerCase() === collegeId.toLowerCase()
        );

        if (existingUser) {
            return res.status(409).json({
                success: false,
                message: "A student with this email or college ID already exists."
            });
        }

        const passwordHash = await bcrypt.hash(password, 10);

        const user = {
            id: makeId("user"),
            name,
            collegeId,
            email: email.toLowerCase(),
            department: department || "",
            year: year || "",
            phone: phone || "",
            passwordHash,
            role: "student",
            verificationStatus: "pending",
            createdAt: now()
        };

        db.users.push(user);
        saveDatabase();

        // Create session immediately so registration automatically logs the user in
        req.session.userId = user.id;

        res.status(201).json({
            success: true,
            message: "Registration successful.",
            user: safeUser(user)
        });
    } catch (error) {
        console.error("Register Error:", error);

        res.status(500).json({
            success: false,
            message: "Registration failed."
        });
    }
};

app.post("/api/register", registerHandler);
app.post("/api/auth/register", registerHandler);

const loginHandler = async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                success: false,
                message: "Email and password are required."
            });
        }

        const user = db.users.find(
            item => item.email.toLowerCase() === email.toLowerCase()
        );

        if (!user) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password."
            });
        }

        const validPassword = await bcrypt.compare(password, user.passwordHash);

        if (!validPassword) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password."
            });
        }

        req.session.userId = user.id;

        addAuditLog(user.id, "LOGIN", "User logged into the application.");
        saveDatabase();

        res.json({
            success: true,
            message: "Login successful.",
            user: safeUser(user)
        });
    } catch (error) {
        console.error("Login Error:", error);

        res.status(500).json({
            success: false,
            message: "Login failed."
        });
    }
};

app.post("/api/login", loginHandler);
app.post("/api/auth/login", loginHandler);

const logoutHandler = (req, res) => {
    const userId = req.session.userId;

    req.session.destroy(() => {
        if (userId) {
            addAuditLog(userId, "LOGOUT", "User logged out.");
            saveDatabase();
        }

        res.json({
            success: true,
            message: "Logged out."
        });
    });
};

app.post("/api/logout", logoutHandler);
app.post("/api/auth/logout", logoutHandler);

const meHandler = (req, res) => {
    if (!req.session.userId) {
        return res.status(401).json({
            success: false,
            message: "Not logged in."
        });
    }

    const user = getCurrentUser(req);

    if (!user) {
        return res.status(404).json({
            success: false,
            message: "User not found."
        });
    }

    res.json({
        success: true,
        user: safeUser(user)
    });
};

app.get("/api/me", meHandler);
app.get("/api/auth/me", meHandler);

// --------------------------------------------------
// ITEMS
// --------------------------------------------------

// Create lost/found item
app.post(
    "/api/items",
    requireLogin,
    upload.single("image"),
    (req, res) => {
        try {
            const user = getCurrentUser(req);

            const {
                type,
                category,
                title,
                description,
                location,
                date,
                color,
                brand
            } = req.body;

            if (!type || !title) {
                return res.status(400).json({
                    success: false,
                    message: "Title and item type are required."
                });
            }

            const item = {
                id: makeId("item"),
                type: type || "lost",
                category: category || "Other",
                title,
                description: description || "",
                location: location || "Campus",
                date: date || new Date().toISOString().split("T")[0],
                color: color || "",
                brand: brand || "",
                image: req.file ? `/uploads/${req.file.filename}` : "",
                status: "reported",
                reporterId: user.id,
                createdAt: now(),
                updatedAt: now()
            };

            db.items.unshift(item);

            addAuditLog(
                user.id,
                "CREATE_ITEM",
                `${type} item reported: ${title}`
            );

            saveDatabase();

            res.status(201).json({
                success: true,
                message: "Your item has been reported.",
                item
            });
        } catch (error) {
            console.error("Create Item Error:", error);

            res.status(500).json({
                success: false,
                message: "Unable to create item report."
            });
        }
    }
);

// Get all/search items
app.get(
    "/api/items",
    requireLogin,
    (req, res) => {
        const { q, search, type, category, status } = req.query;
        const queryTerm = q || search;

        let items = [...db.items];

        if (type) {
            items = items.filter(item => item.type === type);
        }

        if (category) {
            items = items.filter(
                item => item.category && item.category.toLowerCase() === category.toLowerCase()
            );
        }

        if (status) {
            items = items.filter(item => item.status === status);
        }

        if (queryTerm) {
            const query = queryTerm.toLowerCase();

            items = items.filter(item => {
                const searchable = [
                    item.title,
                    item.description,
                    item.category,
                    item.location,
                    item.color,
                    item.brand
                ]
                    .filter(Boolean)
                    .join(" ")
                    .toLowerCase();

                return searchable.includes(query);
            });
        }

        res.json({
            success: true,
            items
        });
    }
);

// Single item
app.get(
    "/api/items/:id",
    requireLogin,
    (req, res) => {
        const item = db.items.find(
            item => item.id === req.params.id
        );

        if (!item) {
            return res.status(404).json({
                success: false,
                message: "Item not found."
            });
        }

        res.json({
            success: true,
            item
        });
    }
);

// --------------------------------------------------
// NOTIFICATIONS
// --------------------------------------------------

app.get(
    "/api/notifications",
    requireLogin,
    (req, res) => {
        const notifications = db.notifications.filter(
            notification => notification.userId === req.session.userId
        );

        res.json({
            success: true,
            notifications
        });
    }
);

// --------------------------------------------------
// ERROR HANDLER
// --------------------------------------------------

app.use((error, req, res, next) => {
    console.error(error);

    if (error instanceof multer.MulterError) {
        return res.status(400).json({
            success: false,
            message: "Image upload failed. Maximum size is 5 MB."
        });
    }

    res.status(500).json({
        success: false,
        message: error.message || "Something went wrong."
    });
});

// --------------------------------------------------
// START SERVER
// --------------------------------------------------

app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
});