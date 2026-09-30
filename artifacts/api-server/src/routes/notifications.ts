import { Router } from "express";
import { db, isMysql } from "@workspace/db";
import { notifications, bookings, properties, users } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { requireAuth } from "../lib/requireAuth";
import { rewritePreviewUrls } from "../lib/appUrl";
import { isLinkUpPlaceholderDateRange, stripLinkUpDates } from "../lib/linkupNotificationText";

const router = Router();

router.get("/", async (req, res) => {
  const userId = requireAuth(req, res);
  if (!userId) return;

  try {
    const rows = await db
      .select({
        id: notifications.id,
        type: notifications.type,
        message: notifications.message,
        bookingId: notifications.bookingId,
        isRead: notifications.isRead,
        createdAt: notifications.createdAt,
        bookingStartDate: bookings.startDate,
        bookingEndDate: bookings.endDate,
        bookingTotalPrice: bookings.totalPrice,
        propertyTitle: properties.title,
        guestName: users.name,
      })
      .from(notifications)
      .leftJoin(bookings, eq(notifications.bookingId, bookings.id))
      .leftJoin(properties, eq(bookings.propertyId, properties.id))
      .leftJoin(users, eq(bookings.userId, users.id))
      .where(eq(notifications.userId, userId))
      .orderBy(notifications.createdAt);

    res.json(rows.map((row) => {
      const hasPlaceholderDates = isLinkUpPlaceholderDateRange(row.bookingStartDate, row.bookingEndDate);
      const isLinkUpNotification = [
        "new_booking",
        "booking_confirmed",
        "booking_cancelled",
        "booking_cancelled_by_guest",
      ].includes(row.type);
      return {
        ...row,
        message: rewritePreviewUrls(isLinkUpNotification ? stripLinkUpDates(row.message) : row.message),
        bookingStartDate: hasPlaceholderDates ? null : row.bookingStartDate,
        bookingEndDate: hasPlaceholderDates ? null : row.bookingEndDate,
      };
    }));
  } catch {
    res.json([]);
  }
});

router.get("/unread-count", async (req, res) => {
  const userId = requireAuth(req, res);
  if (!userId) return;

  try {
    const rows = await db
      .select({ id: notifications.id })
      .from(notifications)
      .where(and(eq(notifications.userId, userId), eq(notifications.isRead, false)));

    res.json({ count: rows.length });
  } catch {
    res.json({ count: 0 });
  }
});

router.patch("/:id/read", async (req, res) => {
  const userId = requireAuth(req, res);
  if (!userId) return;

  try {
    const [existing] = await db
      .select()
      .from(notifications)
      .where(and(eq(notifications.id, req.params.id), eq(notifications.userId, userId)));

    if (!existing) {
      res.status(404).json({ error: "Notification not found" });
      return;
    }

    const [updated] = isMysql
      ? (await (async () => { await db.update(notifications).set({ isRead: true }).where(eq(notifications.id, req.params.id)); return db.select().from(notifications).where(eq(notifications.id, req.params.id)); })())
      : await db.update(notifications).set({ isRead: true }).where(eq(notifications.id, req.params.id)).returning();

    res.json(updated);
  } catch {
    res.status(500).json({ error: "Failed to mark notification as read" });
  }
});

router.post("/mark-all-read", async (req, res) => {
  const userId = requireAuth(req, res);
  if (!userId) return;

  try {
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(and(eq(notifications.userId, userId), eq(notifications.isRead, false)));

    res.json({ success: true });
  } catch {
    res.json({ success: true });
  }
});

export default router;
