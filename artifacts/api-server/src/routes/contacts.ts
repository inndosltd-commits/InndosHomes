import { Router } from "express";
import { db, isMysql } from "@workspace/db";
import { contactInquiries, insertContactInquirySchema } from "@workspace/db";
import { eq, desc } from "drizzle-orm";
import { logger } from "../lib/logger";

const router = Router();

router.post("/contact", async (req, res) => {
  const parsed = insertContactInquirySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid form data", details: parsed.error.flatten() });
    return;
  }

  let inquiry: Array<{ id?: string }>;
  if (isMysql) {
    await db.insert(contactInquiries).values(parsed.data);
    inquiry = await db.select({ id: contactInquiries.id }).from(contactInquiries)
      .where(eq(contactInquiries.email, parsed.data.email))
      .orderBy(desc(contactInquiries.createdAt)).limit(1);
  } else {
    inquiry = await db.insert(contactInquiries).values(parsed.data).returning();
  }
  logger.info({ id: inquiry[0]?.id, email: parsed.data.email }, "Contact inquiry received");

  res.json({ ok: true, message: "Message received. We'll get back to you within 24 hours." });
});

export default router;
