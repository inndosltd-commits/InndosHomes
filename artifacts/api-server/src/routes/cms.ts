import { Router, type Request, type Response } from "express";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod/v4";
import { db, cmsPages, users } from "@workspace/db";
import { requireAuth } from "../lib/requireAuth";

type CmsItem = {
  title: string;
  body: string;
};

export type CmsSection = {
  id: string;
  type: "hero" | "content" | "feature" | "cta";
  label: string;
  eyebrow: string;
  title: string;
  body: string;
  buttonText: string;
  buttonHref: string;
  backgroundColor: string;
  textColor: string;
  accentColor: string;
  items: CmsItem[];
  visible: boolean;
};

export type CmsDocument = {
  pageTitle: string;
  metaDescription: string;
  backgroundColor: string;
  textColor: string;
  accentColor: string;
  sections: CmsSection[];
};

const cmsItemSchema = z.object({
  title: z.string(),
  body: z.string(),
}).strict();

const cmsSectionSchema = z.object({
  id: z.string(),
  type: z.enum(["hero", "content", "feature", "cta"]),
  label: z.string(),
  eyebrow: z.string(),
  title: z.string(),
  body: z.string(),
  buttonText: z.string(),
  buttonHref: z.string(),
  backgroundColor: z.string(),
  textColor: z.string(),
  accentColor: z.string(),
  items: z.array(cmsItemSchema),
  visible: z.boolean(),
}).strict();

const cmsDocumentSchema = z.object({
  pageTitle: z.string(),
  metaDescription: z.string(),
  backgroundColor: z.string(),
  textColor: z.string(),
  accentColor: z.string(),
  sections: z.array(cmsSectionSchema),
}).strict();

const FRONT_PAGES = [
  { slug: "/", label: "Home" },
  { slug: "/about", label: "About" },
  { slug: "/contact", label: "Contact" },
  { slug: "/pricing", label: "Pricing" },
  { slug: "/bnb", label: "B&B" },
  { slug: "/terms", label: "Terms" },
  { slug: "/privacy", label: "Privacy" },
] as const;

function makeSection(
  id: string,
  type: CmsSection["type"],
  label: string,
  title: string,
  body: string,
  extra: Partial<CmsSection> = {},
): CmsSection {
  return {
    id,
    type,
    label,
    eyebrow: "",
    title,
    body,
    buttonText: "",
    buttonHref: "",
    backgroundColor: "#ffffff",
    textColor: "#111111",
    accentColor: "#111111",
    items: [],
    visible: true,
    ...extra,
  };
}

const DEFAULT_DOCUMENTS: Record<string, CmsDocument> = {
  "/": {
    pageTitle: "Home",
    metaDescription: "Direct property discovery and stays across Kenya.",
    backgroundColor: "#ffffff",
    textColor: "#111111",
    accentColor: "#111111",
    sections: [
      makeSection("home-hero", "hero", "Hero", "Find your next place, direct from the people who know it best", "Discover verified homes, stays, land, and spaces without unnecessary middlemen.", {
        buttonText: "Explore properties",
        buttonHref: "/search",
        backgroundColor: "#111111",
        textColor: "#ffffff",
        accentColor: "#ffffff",
      }),
      makeSection("home-value", "feature", "Why inndos", "Property discovery that feels more direct", "Search, connect, and move forward with confidence.", {
        items: [
          { title: "Find with clarity", body: "Browse real listings with useful details and location context." },
          { title: "Connect directly", body: "Reach owners and property professionals without unnecessary friction." },
          { title: "Move with confidence", body: "Keep your search, booking, and next steps in one place." },
        ],
      }),
      makeSection("home-cta", "cta", "Get started", "Your next move starts here", "Explore what is available today or list a place for people who are looking.", {
        buttonText: "Get started",
        buttonHref: "/login",
        backgroundColor: "#f4f4f4",
      }),
    ],
  },
};

function defaultDocument(slug: string): CmsDocument {
  if (DEFAULT_DOCUMENTS[slug]) return DEFAULT_DOCUMENTS[slug]!;
  const page = FRONT_PAGES.find((item) => item.slug === slug);
  const label = page?.label ?? slug.replace("/", "").replace(/-/g, " ");
  return {
    pageTitle: label,
    metaDescription: `Learn more about ${label} on inndos.`,
    backgroundColor: "#ffffff",
    textColor: "#111111",
    accentColor: "#111111",
    sections: [
      makeSection(`${label.toLowerCase().replace(/\W+/g, "-")}-intro`, "content", "Introduction", label, "Edit this page content from the developer CMS."),
    ],
  };
}

function slugFromRequest(req: Request): string {
  const raw = Array.isArray(req.params.slug) ? req.params.slug[0] : req.params.slug;
  return raw === "home" ? "/" : `/${(raw ?? "").replace(/^\/+/, "")}`;
}

async function requireDeveloper(req: Request, res: Response): Promise<string | null> {
  const userId = requireAuth(req, res);
  if (!userId) return null;
  const [user] = await db.select({ role: users.role }).from(users).where(eq(users.id, userId));
  if (!user || user.role !== "developer") {
    res.status(403).json({ error: "Developer access required" });
    return null;
  }
  return userId;
}

async function ensurePage(slug: string, userId?: string) {
  const [existing] = await db.select().from(cmsPages).where(eq(cmsPages.slug, slug)).limit(1);
  if (existing) return existing;
  const page = FRONT_PAGES.find((item) => item.slug === slug);
  if (!page) return null;
  const [created] = await db.insert(cmsPages).values({
    slug,
    label: page.label,
    draft: defaultDocument(slug),
    updatedBy: userId,
  }).returning();
  return created;
}

function parseDocument(value: unknown) {
  return cmsDocumentSchema.safeParse(value);
}

const router = Router();

router.get("/cms/public/:slug", async (req, res): Promise<void> => {
  const slug = slugFromRequest(req);
  const [page] = await db.select({
    slug: cmsPages.slug,
    label: cmsPages.label,
    published: cmsPages.published,
    publishedAt: cmsPages.publishedAt,
  }).from(cmsPages).where(eq(cmsPages.slug, slug)).limit(1);
  if (!page?.published) {
    res.status(404).json({ error: "No published CMS page" });
    return;
  }
  res.json(page);
});

router.get("/cms/pages", async (req, res): Promise<void> => {
  const userId = await requireDeveloper(req, res);
  if (!userId) return;
  const pages = await Promise.all(FRONT_PAGES.map(async (page) => {
    const ensured = await ensurePage(page.slug, userId);
    return {
      slug: page.slug,
      label: page.label,
      draft: ensured?.draft ?? defaultDocument(page.slug),
      published: ensured?.published ?? null,
      publishedAt: ensured?.publishedAt ?? null,
      updatedAt: ensured?.updatedAt ?? null,
    };
  }));
  res.json(pages);
});

router.get("/cms/pages/:slug", async (req, res): Promise<void> => {
  const userId = await requireDeveloper(req, res);
  if (!userId) return;
  const slug = slugFromRequest(req);
  const page = await ensurePage(slug, userId);
  if (!page) {
    res.status(404).json({ error: "CMS page not found" });
    return;
  }
  res.json(page);
});

router.put("/cms/pages/:slug", async (req, res): Promise<void> => {
  const userId = await requireDeveloper(req, res);
  if (!userId) return;
  const slug = slugFromRequest(req);
  const parsedDocument = parseDocument(req.body?.draft);
  if (!parsedDocument.success) {
    res.status(400).json({
      error: "Invalid CMS draft document",
      details: parsedDocument.error.issues.map(({ code, message, path }) => ({ code, message, path })),
    });
    return;
  }
  const document = parsedDocument.data;
  const page = await ensurePage(slug, userId);
  if (!page) {
    res.status(404).json({ error: "CMS page not found" });
    return;
  }
  const [updated] = await db.update(cmsPages).set({
    draft: document,
    updatedBy: userId,
    updatedAt: new Date(),
  }).where(and(eq(cmsPages.id, page.id), eq(cmsPages.slug, slug))).returning();
  res.json(updated);
});

router.post("/cms/pages/:slug/publish", async (req, res): Promise<void> => {
  const userId = await requireDeveloper(req, res);
  if (!userId) return;
  const slug = slugFromRequest(req);
  const page = await ensurePage(slug, userId);
  if (!page) {
    res.status(404).json({ error: "CMS page not found" });
    return;
  }
  const [updated] = await db.update(cmsPages).set({
    published: page.draft,
    publishedAt: new Date(),
    updatedBy: userId,
    updatedAt: new Date(),
  }).where(eq(cmsPages.id, page.id)).returning();
  res.json(updated);
});

router.post("/cms/pages/:slug/unpublish", async (req, res): Promise<void> => {
  const userId = await requireDeveloper(req, res);
  if (!userId) return;
  const slug = slugFromRequest(req);
  const page = await ensurePage(slug, userId);
  if (!page) {
    res.status(404).json({ error: "CMS page not found" });
    return;
  }
  const [updated] = await db.update(cmsPages).set({
    published: null,
    publishedAt: null,
    updatedBy: userId,
    updatedAt: new Date(),
  }).where(eq(cmsPages.id, page.id)).returning();
  res.json(updated);
});

export default router;