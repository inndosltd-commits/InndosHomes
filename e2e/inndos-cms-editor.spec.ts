import { expect, test, type Page, type Route } from "@playwright/test";

type CmsSection = {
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
  items: Array<{ title: string; body: string }>;
  visible: boolean;
};

type CmsDocument = {
  pageTitle: string;
  metaDescription: string;
  backgroundColor: string;
  textColor: string;
  accentColor: string;
  sections: CmsSection[];
};

type CmsPage = {
  slug: string;
  label: string;
  draft: CmsDocument;
  published: CmsDocument | null;
  publishedAt: string | null;
};

const initialDraft: CmsDocument = {
  pageTitle: "Contact INNDOS",
  metaDescription: "Reach the INNDOS team.",
  backgroundColor: "#f8f7f2",
  textColor: "#1b1b1b",
  accentColor: "#1b1b1b",
  sections: [{
    id: "contact-hero",
    type: "hero",
    label: "Contact hero",
    eyebrow: "Get in touch",
    title: "We are here to help.",
    body: "Send us a message and we will get back to you.",
    buttonText: "",
    buttonHref: "",
    backgroundColor: "#f8f7f2",
    textColor: "#1b1b1b",
    accentColor: "#1b1b1b",
    items: [],
    visible: true,
  }],
};

const developer = {
  id: "cms-e2e-developer",
  name: "CMS E2E Developer",
  email: "cms-e2e@example.test",
  role: "developer",
  status: "active",
  joinDate: "2026-09-04T00:00:00.000Z",
};

function makePage(published: CmsDocument | null = null): CmsPage {
  return {
    slug: "/contact",
    label: "Contact",
    draft: structuredClone(initialDraft),
    published,
    publishedAt: published ? "2026-09-04T00:00:00.000Z" : null,
  };
}

async function respond(route: Route, body: unknown, status = 200) {
  await route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify(body),
  });
}

async function mockCmsApi(page: Page) {
  let cmsPage = makePage();
  let failNextSave = false;
  const saveRequests: CmsDocument[] = [];

  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const { pathname } = new URL(request.url());

    if (pathname === "/api/auth/me") {
      await respond(route, developer);
      return;
    }

    if (pathname === "/api/cms/pages" && request.method() === "GET") {
      await respond(route, [cmsPage]);
      return;
    }

    if (pathname === "/api/cms/pages/contact" && request.method() === "GET") {
      await respond(route, cmsPage);
      return;
    }

    if (pathname === "/api/cms/pages/contact" && request.method() === "PUT") {
      const body = request.postDataJSON() as { draft?: CmsDocument };
      if (failNextSave) {
        failNextSave = false;
        await respond(route, { error: "Draft could not be saved. Please retry." }, 503);
        return;
      }

      expect(body.draft).toBeTruthy();
      saveRequests.push(structuredClone(body.draft!));
      cmsPage = { ...cmsPage, draft: structuredClone(body.draft!) };
      await respond(route, cmsPage);
      return;
    }

    if (pathname === "/api/cms/pages/contact/publish" && request.method() === "POST") {
      cmsPage = {
        ...cmsPage,
        published: structuredClone(cmsPage.draft),
        publishedAt: "2026-09-04T00:00:00.000Z",
      };
      await respond(route, cmsPage);
      return;
    }

    if (pathname === "/api/cms/pages/contact/unpublish" && request.method() === "POST") {
      cmsPage = { ...cmsPage, published: null, publishedAt: null };
      await respond(route, cmsPage);
      return;
    }

    if (pathname === "/api/cms/public/contact") {
      if (!cmsPage.published) {
        await respond(route, { error: "No published CMS page" }, 404);
      } else {
        await respond(route, cmsPage);
      }
      return;
    }

    await route.continue();
  });

  return {
    failNextSave: () => { failNextSave = true; },
    saveRequests,
  };
}

function liveStatus(page: Page) {
  return page.locator("main").getByText(/^(Draft only|Published)$/).first();
}

test.describe("Developer CMS editor", () => {
  test("edits, saves, publishes, and unpublishes a page through the browser", async ({ page }) => {
    const api = await mockCmsApi(page);
    await page.addInitScript(() => localStorage.setItem("inndos_token", "cms-e2e-token"));
    await page.goto("/#/developer/cms");

    const title = page.getByTestId("input-cms-page-title");
    await expect(title).toHaveValue("Contact INNDOS");
    await expect(liveStatus(page)).toHaveText("Draft only");
    await expect(page.getByTestId("button-unpublish-cms-page")).toHaveCount(0);

    await title.fill("Contact the INNDOS team");
    await page.getByTestId("button-save-cms-draft").click();
    await expect(page.getByTestId("status-cms-feedback")).toHaveText("Draft saved. It is not public until you publish it.");
    await expect(liveStatus(page)).toHaveText("Draft only");
    expect(api.saveRequests).toHaveLength(1);
    expect(api.saveRequests[0].pageTitle).toBe("Contact the INNDOS team");

    await page.getByTestId("button-publish-cms-page").click();
    await expect(page.getByTestId("status-cms-feedback")).toHaveText("Published to the public website.");
    await expect(liveStatus(page)).toHaveText("Published");
    await expect(page.getByTestId("button-unpublish-cms-page")).toBeVisible();

    page.once("dialog", (dialog) => dialog.accept());
    await page.getByTestId("button-unpublish-cms-page").click();
    await expect(page.getByTestId("status-cms-feedback")).toHaveText("Unpublished. The legacy page is live again.");
    await expect(liveStatus(page)).toHaveText("Draft only");
    await expect(page.getByTestId("button-unpublish-cms-page")).toHaveCount(0);
  });

  test("keeps an edited draft and shows the server error when saving fails", async ({ page }) => {
    const api = await mockCmsApi(page);
    await page.addInitScript(() => localStorage.setItem("inndos_token", "cms-e2e-token"));
    await page.goto("/#/developer/cms");

    const title = page.getByTestId("input-cms-page-title");
    await title.fill("Keep this unsaved change");
    api.failNextSave();
    await page.getByTestId("button-save-cms-draft").click();

    await expect(page.getByTestId("status-cms-feedback")).toContainText("Draft could not be saved. Please retry.");
    await expect(title).toHaveValue("Keep this unsaved change");
    await expect(liveStatus(page)).toHaveText("Draft only");
  });
});