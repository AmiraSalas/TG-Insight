// server/index.ts
import express2 from "express";
import session from "express-session";
import createMemoryStore from "memorystore";

// server/routes.ts
import { createServer } from "http";

// server/storage.ts
import { randomUUID } from "crypto";
var MemStorage = class {
  opportunities;
  visitorCount;
  constructor() {
    this.opportunities = /* @__PURE__ */ new Map();
    this.visitorCount = 0;
  }
  async getAllOpportunities() {
    return Array.from(this.opportunities.values());
  }
  async getOpportunityById(id) {
    return this.opportunities.get(id);
  }
  async createOpportunity(insertOpportunity) {
    const id = randomUUID();
    const opportunity = {
      ...insertOpportunity,
      id,
      reopenDate: insertOpportunity.reopenDate ?? null
    };
    this.opportunities.set(id, opportunity);
    return opportunity;
  }
  async updateOpportunity(id, updates) {
    const existing = this.opportunities.get(id);
    if (!existing) return void 0;
    const updated = { ...existing, ...updates };
    this.opportunities.set(id, updated);
    return updated;
  }
  async deleteOpportunity(id) {
    return this.opportunities.delete(id);
  }
  async getVisitorCount() {
    return this.visitorCount;
  }
  async incrementVisitorCount() {
    this.visitorCount++;
    return this.visitorCount;
  }
};
var storage = new MemStorage();

// shared/schema.ts
import { sql } from "drizzle-orm";
import { pgTable, text, varchar } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
var opportunities = pgTable("opportunities", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  title: text("title").notNull(),
  organization: text("organization").notNull(),
  description: text("description").notNull(),
  location: text("location").notNull(),
  country: text("country").notNull(),
  deadline: text("deadline").notNull(),
  reopenDate: text("reopen_date"),
  deadlineStatus: text("deadline_status").notNull(),
  competitiveness: text("competitiveness").notNull(),
  funding: text("funding").notNull(),
  language: text("language").array().notNull(),
  duration: text("duration").notNull(),
  ageRange: text("age_range").notNull(),
  careerArea: text("career_area").array().notNull(),
  url: text("url").notNull()
});
var insertOpportunitySchema = createInsertSchema(opportunities).omit({
  id: true
});

// server/routes.ts
function requireAdmin(req, res, next) {
  if (req.session?.isAdmin) {
    return next();
  }
  res.status(401).json({ error: "Unauthorized - Admin access required" });
}
async function registerRoutes(app2) {
  app2.post("/api/admin/login", (req, res) => {
    const { password } = req.body;
    const adminPassword = process.env.ADMIN_PASSWORD || "admin123";
    if (password === adminPassword) {
      req.session.isAdmin = true;
      res.json({ success: true });
    } else {
      res.status(401).json({ error: "Invalid password" });
    }
  });
  app2.post("/api/admin/logout", (req, res) => {
    req.session.destroy((err) => {
      if (err) {
        res.status(500).json({ error: "Failed to logout" });
      } else {
        res.json({ success: true });
      }
    });
  });
  app2.get("/api/admin/check", (req, res) => {
    res.json({ isAdmin: !!req.session?.isAdmin });
  });
  app2.post("/api/visitor/increment", async (req, res) => {
    try {
      const count = await storage.incrementVisitorCount();
      res.json({ count });
    } catch (error) {
      res.status(500).json({ error: "Failed to increment visitor count" });
    }
  });
  app2.get("/api/visitor/count", async (req, res) => {
    try {
      const count = await storage.getVisitorCount();
      res.json({ count });
    } catch (error) {
      res.status(500).json({ error: "Failed to get visitor count" });
    }
  });
  app2.get("/api/opportunities", async (req, res) => {
    try {
      let opportunities2 = await storage.getAllOpportunities();
      const { funding, competitiveness, language, country, careerArea } = req.query;
      if (funding) {
        const fundingFilters = Array.isArray(funding) ? funding : [funding];
        opportunities2 = opportunities2.filter(
          (opp) => fundingFilters.includes(opp.funding)
        );
      }
      if (competitiveness) {
        const compFilters = Array.isArray(competitiveness) ? competitiveness : [competitiveness];
        opportunities2 = opportunities2.filter(
          (opp) => compFilters.includes(opp.competitiveness)
        );
      }
      if (language) {
        const langFilters = Array.isArray(language) ? language : [language];
        opportunities2 = opportunities2.filter(
          (opp) => langFilters.some((lang) => opp.language.includes(lang))
        );
      }
      if (country) {
        const countryFilters = Array.isArray(country) ? country : [country];
        opportunities2 = opportunities2.filter(
          (opp) => countryFilters.includes(opp.country)
        );
      }
      if (careerArea) {
        const careerFilters = Array.isArray(careerArea) ? careerArea : [careerArea];
        opportunities2 = opportunities2.filter(
          (opp) => careerFilters.some((area) => opp.careerArea.includes(area))
        );
      }
      res.json(opportunities2);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch opportunities" });
    }
  });
  app2.get("/api/opportunities/:id", async (req, res) => {
    try {
      const opportunity = await storage.getOpportunityById(req.params.id);
      if (!opportunity) {
        return res.status(404).json({ error: "Opportunity not found" });
      }
      res.json(opportunity);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch opportunity" });
    }
  });
  app2.post("/api/opportunities", requireAdmin, async (req, res) => {
    try {
      const validatedData = insertOpportunitySchema.parse(req.body);
      const opportunity = await storage.createOpportunity(validatedData);
      res.status(201).json(opportunity);
    } catch (error) {
      res.status(400).json({ error: "Invalid opportunity data" });
    }
  });
  app2.patch("/api/opportunities/:id", requireAdmin, async (req, res) => {
    try {
      const validatedData = insertOpportunitySchema.partial().parse(req.body);
      const opportunity = await storage.updateOpportunity(req.params.id, validatedData);
      if (!opportunity) {
        return res.status(404).json({ error: "Opportunity not found" });
      }
      res.json(opportunity);
    } catch (error) {
      res.status(400).json({ error: "Failed to update opportunity" });
    }
  });
  app2.delete("/api/opportunities/:id", requireAdmin, async (req, res) => {
    try {
      const deleted = await storage.deleteOpportunity(req.params.id);
      if (!deleted) {
        return res.status(404).json({ error: "Opportunity not found" });
      }
      res.status(204).send();
    } catch (error) {
      res.status(500).json({ error: "Failed to delete opportunity" });
    }
  });
  const httpServer = createServer(app2);
  return httpServer;
}

// server/vite.ts
import express from "express";
import fs from "fs";
import path2 from "path";
import { createServer as createViteServer, createLogger } from "vite";

// vite.config.ts
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import runtimeErrorOverlay from "@replit/vite-plugin-runtime-error-modal";
var vite_config_default = defineConfig({
  plugins: [
    react(),
    runtimeErrorOverlay(),
    ...process.env.NODE_ENV !== "production" && process.env.REPL_ID !== void 0 ? [
      await import("@replit/vite-plugin-cartographer").then(
        (m) => m.cartographer()
      ),
      await import("@replit/vite-plugin-dev-banner").then(
        (m) => m.devBanner()
      )
    ] : []
  ],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "client", "src"),
      "@shared": path.resolve(import.meta.dirname, "shared"),
      "@assets": path.resolve(import.meta.dirname, "attached_assets")
    }
  },
  root: path.resolve(import.meta.dirname, "client"),
  build: {
    outDir: path.resolve(import.meta.dirname, "dist/public"),
    emptyOutDir: true
  },
  server: {
    fs: {
      strict: true,
      deny: ["**/.*"]
    }
  }
});

// server/vite.ts
import { nanoid } from "nanoid";
var viteLogger = createLogger();
function log(message, source = "express") {
  const formattedTime = (/* @__PURE__ */ new Date()).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true
  });
  console.log(`${formattedTime} [${source}] ${message}`);
}
async function setupVite(app2, server) {
  const serverOptions = {
    middlewareMode: true,
    hmr: { server },
    allowedHosts: true
  };
  const vite = await createViteServer({
    ...vite_config_default,
    configFile: false,
    customLogger: {
      ...viteLogger,
      error: (msg, options) => {
        viteLogger.error(msg, options);
        process.exit(1);
      }
    },
    server: serverOptions,
    appType: "custom"
  });
  app2.use(vite.middlewares);
  app2.use("*", async (req, res, next) => {
    const url = req.originalUrl;
    try {
      const clientTemplate = path2.resolve(
        import.meta.dirname,
        "..",
        "client",
        "index.html"
      );
      let template = await fs.promises.readFile(clientTemplate, "utf-8");
      template = template.replace(
        `src="/src/main.tsx"`,
        `src="/src/main.tsx?v=${nanoid()}"`
      );
      const page = await vite.transformIndexHtml(url, template);
      res.status(200).set({ "Content-Type": "text/html" }).end(page);
    } catch (e) {
      vite.ssrFixStacktrace(e);
      next(e);
    }
  });
}
function serveStatic(app2) {
  const distPath = path2.resolve(import.meta.dirname, "public");
  if (!fs.existsSync(distPath)) {
    throw new Error(
      `Could not find the build directory: ${distPath}, make sure to build the client first`
    );
  }
  app2.use(express.static(distPath));
  app2.use("*", (_req, res) => {
    res.sendFile(path2.resolve(distPath, "index.html"));
  });
}

// server/seed.ts
var seedOpportunities = [
  {
    title: "Global Youth Leadership Summit 2025",
    organization: "United Nations Foundation",
    description: "An intensive leadership program bringing together young changemakers from around the world to develop solutions for global challenges.",
    location: "New York, USA",
    country: "USA",
    deadline: "March 15, 2025",
    reopenDate: null,
    deadlineStatus: "open",
    competitiveness: "high",
    funding: "fully-funded",
    language: ["English"],
    duration: "2 weeks",
    ageRange: "16-24",
    careerArea: ["Leadership", "International Relations"],
    url: "https://example.com"
  },
  {
    title: "Women in STEM Summer Program",
    organization: "MIT TechWomen Initiative",
    description: "Hands-on coding and engineering workshops designed to empower young women pursuing STEM careers.",
    location: "Boston, USA",
    country: "USA",
    deadline: "April 1, 2025",
    reopenDate: null,
    deadlineStatus: "open",
    competitiveness: "medium",
    funding: "fully-funded",
    language: ["English"],
    duration: "6 weeks",
    ageRange: "15-18",
    careerArea: ["STEM", "Education"],
    url: "https://example.com"
  },
  {
    title: "Community Health Volunteer Program",
    organization: "Global Health Corps",
    description: "Work with local healthcare providers to improve community health outcomes in underserved areas.",
    location: "Various locations",
    country: "Multiple",
    deadline: "May 30, 2025",
    reopenDate: null,
    deadlineStatus: "open",
    competitiveness: "low",
    funding: "free",
    language: ["English", "Spanish"],
    duration: "3 months",
    ageRange: "18-25",
    careerArea: ["Healthcare", "Social Impact"],
    url: "https://example.com"
  },
  {
    title: "Creative Arts Intensive Workshop",
    organization: "International Arts Foundation",
    description: "Explore various artistic mediums under the guidance of renowned international artists.",
    location: "Barcelona, Spain",
    country: "Spain",
    deadline: "Closed",
    reopenDate: "June 1, 2025",
    deadlineStatus: "reopening",
    competitiveness: "medium",
    funding: "paid",
    language: ["English"],
    duration: "4 weeks",
    ageRange: "16-22",
    careerArea: ["Arts"],
    url: "https://example.com"
  },
  {
    title: "Tech for Good Hackathon",
    organization: "Code for All",
    description: "Build technology solutions for social good in an intense 48-hour collaborative hackathon.",
    location: "Virtual",
    country: "Global",
    deadline: "February 20, 2025",
    reopenDate: null,
    deadlineStatus: "open",
    competitiveness: "low",
    funding: "free",
    language: ["English"],
    duration: "2 days",
    ageRange: "14-30",
    careerArea: ["STEM", "Social Impact"],
    url: "https://example.com"
  },
  {
    title: "Business Leadership Academy",
    organization: "Future Entrepreneurs Network",
    description: "Learn entrepreneurship fundamentals and develop your own business plan with mentorship from industry leaders.",
    location: "London, UK",
    country: "UK",
    deadline: "March 30, 2025",
    reopenDate: null,
    deadlineStatus: "closed",
    competitiveness: "high",
    funding: "fully-funded",
    language: ["English"],
    duration: "5 weeks",
    ageRange: "17-23",
    careerArea: ["Business", "Leadership"],
    url: "https://example.com"
  },
  {
    title: "Amazon Conservation Volunteer Program",
    organization: "Ecuador Wildlife Foundation",
    description: "Help protect the Amazon rainforest and work with local communities on sustainable conservation efforts.",
    location: "Tena, Ecuador",
    country: "Ecuador",
    deadline: "April 15, 2025",
    reopenDate: null,
    deadlineStatus: "open",
    competitiveness: "low",
    funding: "free",
    language: ["Spanish", "English"],
    duration: "4 weeks",
    ageRange: "18-30",
    careerArea: ["Social Impact", "Education"],
    url: "https://example.com"
  },
  {
    title: "Gal\xE1pagos Marine Research Internship",
    organization: "Charles Darwin Foundation",
    description: "Conduct marine biology research in one of the world's most unique ecosystems.",
    location: "Gal\xE1pagos Islands, Ecuador",
    country: "Ecuador",
    deadline: "May 1, 2025",
    reopenDate: null,
    deadlineStatus: "open",
    competitiveness: "high",
    funding: "fully-funded",
    language: ["English"],
    duration: "8 weeks",
    ageRange: "18-25",
    careerArea: ["STEM", "Social Impact"],
    url: "https://example.com"
  }
];
async function seedDatabase() {
  const existingOpportunities = await storage.getAllOpportunities();
  if (existingOpportunities.length === 0) {
    console.log("Seeding database with initial opportunities...");
    for (const opportunity of seedOpportunities) {
      await storage.createOpportunity(opportunity);
    }
    console.log(`Seeded ${seedOpportunities.length} opportunities`);
  } else {
    console.log(`Database already contains ${existingOpportunities.length} opportunities, skipping seed`);
  }
}

// server/index.ts
var app = express2();
app.use(express2.json({
  verify: (req, _res, buf) => {
    req.rawBody = buf;
  }
}));
app.use(express2.urlencoded({ extended: false }));
var MemoryStore = createMemoryStore(session);
app.use(
  session({
    secret: process.env.SESSION_SECRET || "insight-dev-secret-change-in-production",
    resave: false,
    saveUninitialized: false,
    cookie: {
      secure: process.env.NODE_ENV === "production",
      httpOnly: true,
      maxAge: 7 * 24 * 60 * 60 * 1e3
      // 7 days
    },
    store: new MemoryStore({
      checkPeriod: 864e5
      // prune expired entries every 24h
    })
  })
);
app.use((req, res, next) => {
  const start = Date.now();
  const path3 = req.path;
  let capturedJsonResponse = void 0;
  const originalResJson = res.json;
  res.json = function(bodyJson, ...args) {
    capturedJsonResponse = bodyJson;
    return originalResJson.apply(res, [bodyJson, ...args]);
  };
  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path3.startsWith("/api")) {
      let logLine = `${req.method} ${path3} ${res.statusCode} in ${duration}ms`;
      if (capturedJsonResponse) {
        logLine += ` :: ${JSON.stringify(capturedJsonResponse)}`;
      }
      if (logLine.length > 80) {
        logLine = logLine.slice(0, 79) + "\u2026";
      }
      log(logLine);
    }
  });
  next();
});
(async () => {
  await seedDatabase();
  const server = await registerRoutes(app);
  app.use((err, _req, res, _next) => {
    const status = err.status || err.statusCode || 500;
    const message = err.message || "Internal Server Error";
    res.status(status).json({ message });
    throw err;
  });
  if (app.get("env") === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }
  const port = parseInt(process.env.PORT || "5000", 10);
  server.listen({
    port,
    host: "0.0.0.0",
    reusePort: true
  }, () => {
    log(`serving on port ${port}`);
  });
})();
