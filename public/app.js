const API = "/api";

// ============================================
// GLOBAL STATE
// ============================================
let currentUser = null;
let currentReportType = "lost";

// ============================================
// DOM HELPERS
// ============================================
const $ = (id) => document.getElementById(id);

function show(element) {
    if (!element) return;
    element.classList.remove("hidden");
}

function hide(element) {
    if (!element) return;
    element.classList.add("hidden");
}

function message(element, text, success = false) {
    if (!element) return;
    element.textContent = text;
    element.style.color = success ? "#53e6a5" : "#ff7185";
}

// Safe event listener wrapper
function on(id, event, handler) {
    const el = $(id);
    if (el) {
        el.addEventListener(event, handler);
    }
}

// ============================================
// DYNAMIC AUTH UI CONTROLLER (LOGIN / LOGOUT TOGGLE)
// ============================================
function updateAuthUI() {
    const authBtn = $("logoutButton") || $("authNavButton");
    if (authBtn) {
        show(authBtn);
        if (currentUser) {
            authBtn.textContent = "Logout";
        } else {
            authBtn.textContent = "Login";
        }
    }
}

// ============================================
// API HELPER
// ============================================
async function apiRequest(url, options = {}) {
    const response = await fetch(API + url, {
        credentials: "include",
        headers: {
            "Content-Type": "application/json",
            ...(options.headers || {})
        },
        ...options
    });

    let data = {};
    try {
        data = await response.json();
    } catch {
        data = {};
    }

    if (!response.ok) {
        throw new Error(data.message || "Something went wrong.");
    }

    return data;
}

// ============================================
// SPLASH SCREEN
// ============================================
window.addEventListener("load", () => {
    setTimeout(() => {
        const splash = $("splash");
        const app = $("app");

        if (splash) splash.classList.add("hide");
        if (app) app.classList.remove("hidden");

        checkSession();
    }, 2200);
});

// ============================================
// SESSION
// ============================================
async function checkSession() {
    try {
        const data = await apiRequest("/auth/me");

        if (data.success && data.user) {
            currentUser = data.user;
            updateAuthUI();
            showHome();
            loadItems();
            loadProfile();
        } else {
            currentUser = null;
            updateAuthUI();
            showLogin();
        }
    } catch {
        currentUser = null;
        updateAuthUI();
        showLogin();
    }
}

// ============================================
// LOGIN
// ============================================
on("loginForm", "submit", async (event) => {
    event.preventDefault();

    const email = $("loginEmail") ? $("loginEmail").value.trim() : "";
    const password = $("loginPassword") ? $("loginPassword").value : "";

    message($("loginMessage"), "Signing in...");

    try {
        const data = await apiRequest("/auth/login", {
            method: "POST",
            body: JSON.stringify({ email, password })
        });

        currentUser = data.user;
        updateAuthUI();

        message($("loginMessage"), "Login successful.", true);

        setTimeout(() => {
            showHome();
            loadItems();
            loadProfile();
        }, 400);

    } catch (error) {
        message($("loginMessage"), error.message);
    }
});

// ============================================
// REGISTER
// ============================================
on("registerForm", "submit", async (event) => {
    event.preventDefault();

    const name = $("registerName") ? $("registerName").value.trim() : "";
    const collegeId = $("registerCollegeId") ? $("registerCollegeId").value.trim() : "";
    const email = $("registerEmail") ? $("registerEmail").value.trim() : "";
    const department = $("registerDepartment") ? $("registerDepartment").value.trim() : "";
    const year = $("registerYear") ? $("registerYear").value : "";
    const phone = $("registerPhone") ? $("registerPhone").value.trim() : "";
    const password = $("registerPassword") ? $("registerPassword").value : "";

    message($("registerMessage"), "Creating account...");

    try {
        const data = await apiRequest("/auth/register", {
            method: "POST",
            body: JSON.stringify({
                name,
                collegeId,
                email,
                department,
                year,
                phone,
                password
            })
        });

        currentUser = data.user;
        updateAuthUI();

        message($("registerMessage"), "Account created successfully.", true);

        setTimeout(() => {
            showHome();
            loadItems();
            loadProfile();
        }, 500);

    } catch (error) {
        message($("registerMessage"), error.message);
    }
});

// ============================================
// LOGIN / REGISTER SWITCH
// ============================================
on("showRegister", "click", () => {
    hide($("loginPage"));
    show($("registerPage"));
});

on("showLogin", "click", () => {
    hide($("registerPage"));
    show($("loginPage"));
});

// ============================================
// PAGE NAVIGATION
// ============================================
function hideAllPages() {
    document.querySelectorAll(".page").forEach(page => page.classList.add("hidden"));
}

function showLogin() {
    hideAllPages();
    show($("loginPage"));
    updateAuthUI();
    document.querySelectorAll(".nav-item").forEach(item => item.classList.remove("active"));
}

function showHome() {
    hideAllPages();
    show($("homePage"));
    updateAuthUI();
    setActiveNav("homePage");
}

function showReport(type) {
    currentReportType = type;

    if ($("reportType")) $("reportType").value = type;
    if ($("reportTitle")) $("reportTitle").textContent = type === "lost" ? "Report a lost item" : "Report a found item";
    if ($("itemTitle")) $("itemTitle").value = "";
    if ($("itemDescription")) $("itemDescription").value = "";
    if ($("itemLocation")) $("itemLocation").value = "";
    if ($("itemColor")) $("itemColor").value = "";
    if ($("itemBrand")) $("itemBrand").value = "";
    if ($("itemCategory")) $("itemCategory").value = "";
    if ($("reportMessage")) $("reportMessage").textContent = "";

    hideAllPages();
    show($("reportPage"));
    updateAuthUI();
    setActiveNav("reportPage");
}

function showProfile() {
    hideAllPages();
    show($("profilePage"));
    updateAuthUI();
    loadProfile();
    setActiveNav("profilePage");
}

function setActiveNav(pageId) {
    document.querySelectorAll(".nav-item").forEach(item => {
        item.classList.toggle("active", item.dataset.page === pageId);
    });
}

// ============================================
// BOTTOM NAVIGATION
// ============================================
document.querySelectorAll(".nav-item").forEach(item => {
    item.addEventListener("click", () => {
        const page = item.dataset.page;
        if (page === "homePage") showHome();
        if (page === "reportPage") showReport("lost");
        if (page === "profilePage") showProfile();
    });
});

// ============================================
// REPORT BUTTONS
// ============================================
on("reportLostButton", "click", () => showReport("lost"));
on("reportFoundButton", "click", () => showReport("found"));
on("backHome", "click", () => showHome());

// ============================================
// CREATE REPORT
// ============================================
on("reportForm", "submit", async (event) => {
    event.preventDefault();

    const item = {
        type: currentReportType,
        title: $("itemTitle") ? $("itemTitle").value.trim() : "",
        category: $("itemCategory") ? $("itemCategory").value : "",
        description: $("itemDescription") ? $("itemDescription").value.trim() : "",
        location: $("itemLocation") ? $("itemLocation").value.trim() : "",
        date: $("itemDate") ? $("itemDate").value : "",
        color: $("itemColor") ? $("itemColor").value.trim() : "",
        brand: $("itemBrand") ? $("itemBrand").value.trim() : ""
    };

    message($("reportMessage"), "Submitting report...");

    try {
        await apiRequest("/items", {
            method: "POST",
            body: JSON.stringify(item)
        });

        message($("reportMessage"), "Report submitted successfully.", true);

        if ($("reportForm")) $("reportForm").reset();

        setTimeout(() => {
            showHome();
            loadItems();
        }, 700);

    } catch (error) {
        message($("reportMessage"), error.message);
    }
});

// ============================================
// LOAD ITEMS
// ============================================
async function loadItems(search = "") {
    const list = $("itemsList");
    if (!list) return;

    list.innerHTML = `
        <div class="empty-state">
            <div>⏳</div>
            <p>Loading campus reports...</p>
        </div>
    `;

    try {
        let url = "/items";
        if (search) {
            url += "?search=" + encodeURIComponent(search);
        }

        const data = await apiRequest(url);
        const items = data.items || data.data || [];
        renderItems(items);

    } catch (error) {
        list.innerHTML = `
            <div class="empty-state">
                <div>⚠️</div>
                <p>${escapeHtml(error.message)}</p>
            </div>
        `;
    }
}// ============================================
// RENDER ITEMS
// ============================================
function renderItems(items) {
    const list = $("itemsList");
    if (!list) return;

    if (!items.length) {
        list.innerHTML = `
            <div class="empty-state">
                <div>📦</div>
                <p>No campus reports found.</p>
            </div>
        `;
        return;
    }

    list.innerHTML = items
        .map(item => {
            const icon = item.type === "lost" ? "🔍" : "✨";
            const status = formatStatus(item.status);

            return `
                <article class="item-card">
                    <div class="item-icon">${icon}</div>
                    <div>
                        <h3>${escapeHtml(item.title || "Unnamed item")}</h3>
                        <p>${escapeHtml(item.location || "Campus")} • ${escapeHtml(item.category || "Other")}</p>
                    </div>
                    <span class="item-status">${status}</span>
                </article>
            `;
        })
        .join("");
}

// ============================================
// SEARCH
// ============================================
on("searchButton", "click", () => {
    const search = $("searchInput") ? $("searchInput").value.trim() : "";
    loadItems(search);
});

on("searchInput", "keydown", (event) => {
    if (event.key === "Enter") {
        event.preventDefault();
        const search = $("searchInput") ? $("searchInput").value.trim() : "";
        loadItems(search);
    }
});

on("refreshItems", "click", () => {
    if ($("searchInput")) $("searchInput").value = "";
    loadItems();
});

// ============================================
// PROFILE
// ============================================
async function loadProfile() {
    const card = $("profileCard");
    if (!card) return;

    if (!currentUser) {
        card.innerHTML = "<p>Please login to view profile.</p>";
        return;
    }

    card.innerHTML = `
        <div class="profile-row">
            <strong>Name</strong>
            <span>${escapeHtml(currentUser.name || "-")}</span>
        </div>
        <div class="profile-row">
            <strong>College ID</strong>
            <span>${escapeHtml(currentUser.collegeId || "-")}</span>
        </div>
        <div class="profile-row">
            <strong>Email</strong>
            <span>${escapeHtml(currentUser.email || "-")}</span>
        </div>
        <div class="profile-row">
            <strong>Department</strong>
            <span>${escapeHtml(currentUser.department || "-")}</span>
        </div>
        <div class="profile-row">
            <strong>Year</strong>
            <span>${escapeHtml(currentUser.year || "-")}</span>
        </div>
        <div class="profile-row">
            <strong>Phone</strong>
            <span>${escapeHtml(currentUser.phone || "-")}</span>
        </div>
    `;
}

// ============================================
// DYNAMIC AUTH BUTTON LISTENER (LOGIN / LOGOUT)
// ============================================
const handleAuthClick = async () => {
    if (currentUser) {
        // Handle Logout
        try {
            await apiRequest("/auth/logout", { method: "POST" });
        } catch {
            // Continue with local logout
        }

        currentUser = null;
        updateAuthUI();
        showLogin();

        if ($("loginForm")) $("loginForm").reset();
    } else {
        // Navigate back to Login Page
        showLogin();
    }
};

on("logoutButton", "click", handleAuthClick);
on("authNavButton", "click", handleAuthClick);

// ============================================
// NOTIFICATIONS
// ============================================
on("notificationButton", "click", async () => {
    try {
        const data = await apiRequest("/notifications");
        const notifications = data.notifications || [];

        if (!notifications.length) {
            alert("No new notifications.");
            return;
        }

        const unread = notifications.filter(notification => !notification.read);
        alert(unread.length + " unread notification(s).");

    } catch (error) {
        alert(error.message);
    }
});

// ============================================
// HELPERS
// ============================================
function formatStatus(status) {
    if (!status) return "Reported";

    return status
        .replaceAll("_", " ")
        .replace(/\b\w/g, letter => letter.toUpperCase());
}

function escapeHtml(value) {
    if (value === null || value === undefined) return "";

    return String(value)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}

// ============================================
// DATE DEFAULT
// ============================================
const dateInput = $("itemDate");
if (dateInput) {
    dateInput.value = new Date().toISOString().split("T")[0];
}