import assert from "node:assert/strict";
import { test } from "node:test";
import { isLinkUpPlaceholderDateRange, stripLinkUpDates } from "./linkupNotificationText";

test("removes Link-Up date variables and their surrounding range from editable templates", () => {
  const template =
    '📋 inndos Admin: New link-up — {{guestName}} booked "{{propertyTitle}}" ({{startDate}} → {{endDate}}).';

  assert.equal(
    stripLinkUpDates(template),
    '📋 inndos Admin: New link-up — {{guestName}} booked "{{propertyTitle}}".',
  );
});

test("removes the legacy epoch date range if it was saved directly in a template", () => {
  assert.equal(
    stripLinkUpDates('New Link-Up (1970-01-01 → 1970-01-02).'),
    "New Link-Up.",
  );
});

test("recognizes placeholder Link-Up dates whether returned as strings or Date objects", () => {
  assert.equal(isLinkUpPlaceholderDateRange("1970-01-01", "1970-01-02"), true);
  assert.equal(
    isLinkUpPlaceholderDateRange(new Date("1970-01-01T00:00:00.000Z"), new Date("1970-01-02T00:00:00.000Z")),
    true,
  );
  assert.equal(isLinkUpPlaceholderDateRange("2026-09-30", "2026-10-01"), false);
});