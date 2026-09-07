import { ArrowUpRight } from "lucide-react";
import { AlertCircle, CheckCircle, Loader2, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { CmsDocument, CmsPublicPage, CmsSection } from "@workspace/api-client-react";
import { Link } from "wouter";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { PropertyCard, type ApiProperty } from "@/components/property/PropertyCard";
import PropertyMap from "@/components/ui/PropertyMap";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  getListFeaturedPropertiesQueryKey,
  getListPropertiesQueryKey,
  useListFeaturedProperties,
  useListProperties,
} from "@workspace/api-client-react";

function ActionLink({ href, children, accent }: { href: string; children: string; accent: string }) {
  const className = "inline-flex items-center gap-2 border px-5 py-3 text-sm font-semibold transition-opacity hover:opacity-75";
  if (href.startsWith("/")) {
    return <Link href={href} className={className} style={{ borderColor: accent, backgroundColor: accent, color: "#f8f7f2" }} data-testid="link-cms-action">{children}<ArrowUpRight className="h-4 w-4" /></Link>;
  }
  return <a href={href} className={className} style={{ borderColor: accent, backgroundColor: accent, color: "#f8f7f2" }} data-testid="link-cms-action">{children}<ArrowUpRight className="h-4 w-4" /></a>;
}

function RuntimeSectionShell({ section, document, children }: { section: CmsSection; document: CmsDocument; children: React.ReactNode }) {
  if (!section.visible) return null;
  const background = section.backgroundColor || document.backgroundColor;
  const color = section.textColor || document.textColor;
  return <section className="border-b px-5 py-16 md:px-10 md:py-24" style={{ backgroundColor: background, color }} data-testid={`cms-section-${section.id}`}><div className="mx-auto max-w-6xl">{children}</div></section>;
}

function RuntimeHeading({ section, document }: { section: CmsSection; document: CmsDocument }) {
  const accent = section.accentColor || document.accentColor;
  return (
    <div className="mb-8 max-w-3xl">
      {section.eyebrow && <p className="mb-3 text-xs font-bold uppercase tracking-[0.24em]" style={{ color: accent }}>{section.eyebrow}</p>}
      <h2 className="text-3xl font-black tracking-[-0.03em] md:text-5xl" style={{ color: section.textColor || document.textColor }}>{section.title}</h2>
      {section.body && <p className="mt-4 whitespace-pre-line text-lg leading-8 opacity-75">{section.body}</p>}
    </div>
  );
}

function CmsHomeSearch({ section, document }: { section: CmsSection; document: CmsDocument }) {
  const [query, setQuery] = useState("");
  const { data } = useListProperties(undefined, { query: { queryKey: getListPropertiesQueryKey(), staleTime: 30_000 } });
  const properties = (data ?? []) as ApiProperty[];
  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return properties;
    return properties.filter((property) => [property.title, property.address, property.ownerName, property.ownerBusinessName].filter(Boolean).some((value) => String(value).toLowerCase().includes(normalized)));
  }, [properties, query]);
  const accent = section.accentColor || document.accentColor;
  return (
    <RuntimeSectionShell section={section} document={document}>
      <div className="grid gap-8 lg:grid-cols-[0.8fr_1.2fr] lg:items-stretch">
        <div className="flex flex-col justify-center">
          {section.eyebrow && <p className="mb-4 text-xs font-bold uppercase tracking-[0.24em]" style={{ color: accent }}>{section.eyebrow}</p>}
          <h1 className="text-5xl font-black tracking-[-0.05em] md:text-7xl">{section.title}</h1>
          <p className="mt-5 max-w-xl whitespace-pre-line text-lg leading-8 opacity-75">{section.body}</p>
          <div className="mt-7 flex gap-2">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 opacity-50" />
              <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search locations or listings" className="pl-9" />
            </div>
            <Link href={`/search${query.trim() ? `?query=${encodeURIComponent(query.trim())}` : ""}`}><Button style={{ backgroundColor: accent }}>Search</Button></Link>
          </div>
        </div>
        <div className="min-h-[320px] overflow-hidden border bg-gray-100 lg:min-h-[460px]">
          <PropertyMap properties={filtered} />
        </div>
      </div>
    </RuntimeSectionShell>
  );
}

function CmsPropertyCollection({ section, document }: { section: CmsSection; document: CmsDocument }) {
  const isFeatured = section.id === "home-featured";
  const { data: allData } = useListProperties(undefined, { query: { queryKey: getListPropertiesQueryKey(), staleTime: 30_000 } });
  const { data: featuredData } = useListFeaturedProperties({ query: { queryKey: getListFeaturedPropertiesQueryKey(), staleTime: 30_000 } });
  const properties = ((isFeatured ? featuredData : allData) ?? []) as ApiProperty[];
  const filtered = section.id === "home-rentals"
    ? properties.filter((property) => property.type === "rent")
    : section.id === "home-sale"
      ? properties.filter((property) => property.type === "sale")
      : section.id === "home-bnb-hotels"
        ? properties.filter((property) => property.type === "bnb" || property.type === "hotel")
        : properties;
  return (
    <RuntimeSectionShell section={section} document={document}>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <RuntimeHeading section={section} document={document} />
        {section.buttonText && section.buttonHref && <ActionLink href={section.buttonHref} accent={section.accentColor || document.accentColor}>{section.buttonText}</ActionLink>}
      </div>
      {filtered.length === 0 ? <p className="border border-dashed p-10 text-center text-sm opacity-60">No listings are available yet.</p> : <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">{filtered.slice(0, isFeatured ? 12 : 4).map((property) => <PropertyCard key={property.id} property={property} />)}</div>}
    </RuntimeSectionShell>
  );
}

const BNB_SUBTYPE_BY_LABEL: Record<string, string | null> = {
  All: null,
  "Serviced Apartments": "serviced-apartment",
  "Entire Place": "entire-place",
  "Private Room": "private-room",
  "Shared Room": "shared-room",
  "Unique Stays": "unique-stays",
  "Hotel & Boutique": "hotel-room",
  "Vacation Homes": "vacation-home",
  "Nature-Focused": "nature-stay",
  Others: "other",
};

function CmsBnbDirectory({ section, document }: { section: CmsSection; document: CmsDocument }) {
  const [properties, setProperties] = useState<ApiProperty[]>([]);
  const [category, setCategory] = useState("All");
  const [search, setSearch] = useState("");
  const [minPrice, setMinPrice] = useState("0");
  const [maxPrice, setMaxPrice] = useState("50000");
  useEffect(() => {
    fetch("/api/properties?type=bnb").then((response) => response.json()).then((value) => setProperties(Array.isArray(value) ? value : [])).catch(() => setProperties([]));
  }, []);
  const filtered = properties.filter((property) => {
    const subtype = BNB_SUBTYPE_BY_LABEL[category];
    const price = Number(property.price);
    const query = search.trim().toLowerCase();
    return price >= (Number(minPrice) || 0) && price <= (Number(maxPrice) || 0)
      && (subtype === null || property.subtype === subtype)
      && (!query || property.title.toLowerCase().includes(query) || property.address.toLowerCase().includes(query));
  });
  return (
    <RuntimeSectionShell section={section} document={document}>
      <RuntimeHeading section={section} document={document} />
      <div className="mb-8 flex flex-wrap gap-2">
        {section.items.map((item) => <button key={item.title} type="button" onClick={() => setCategory(item.title)} className={`rounded-full border px-3 py-1.5 text-sm ${category === item.title ? "bg-zinc-900 text-white" : "bg-white text-zinc-700"}`}>{item.title}</button>)}
      </div>
      <div className="mb-8 grid gap-3 border-y py-4 md:grid-cols-[1fr_140px_140px]">
        <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by name or location…" />
        <Input value={minPrice} onChange={(event) => setMinPrice(event.target.value.replace(/\D/g, ""))} inputMode="numeric" placeholder="Min KES" />
        <Input value={maxPrice} onChange={(event) => setMaxPrice(event.target.value.replace(/\D/g, ""))} inputMode="numeric" placeholder="Max KES" />
      </div>
      {filtered.length === 0 ? <p className="py-16 text-center text-sm opacity-60">No listings in this category yet.</p> : <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">{filtered.map((property) => <PropertyCard key={property.id} property={property} />)}</div>}
    </RuntimeSectionShell>
  );
}

function CmsContactForm({ section, document }: { section: CmsSection; document: CmsDocument }) {
  const [form, setForm] = useState({ firstName: "", lastName: "", email: "", subject: "General Inquiry", message: "" });
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [error, setError] = useState("");
  const update = (key: keyof typeof form, value: string) => setForm((current) => ({ ...current, [key]: value }));
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.firstName.trim() || !form.lastName.trim() || !form.email.trim() || !form.message.trim()) {
      setError("Please fill in all required fields.");
      setStatus("error");
      return;
    }
    setStatus("loading");
    try {
      const response = await fetch("/api/contact", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Something went wrong.");
      setStatus("success");
      setForm({ firstName: "", lastName: "", email: "", subject: "General Inquiry", message: "" });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Something went wrong. Please try again.");
      setStatus("error");
    }
  };
  return (
    <RuntimeSectionShell section={section} document={document}>
      <RuntimeHeading section={section} document={document} />
      {status === "success" ? <div className="flex items-center gap-3 border border-green-200 bg-green-50 p-5 text-green-800"><CheckCircle className="h-5 w-5" /> Message sent successfully. We'll get back to you within 24 hours.</div> : <form onSubmit={submit} className="grid max-w-3xl gap-4 md:grid-cols-2">
        <Input placeholder="John" value={form.firstName} onChange={(event) => update("firstName", event.target.value)} required aria-label="First Name" />
        <Input placeholder="Doe" value={form.lastName} onChange={(event) => update("lastName", event.target.value)} required aria-label="Last Name" />
        <Input className="md:col-span-2" type="email" placeholder="john@example.com" value={form.email} onChange={(event) => update("email", event.target.value)} required aria-label="Email Address" />
        <select className="h-10 rounded-md border bg-background px-3 text-sm md:col-span-2" value={form.subject} onChange={(event) => update("subject", event.target.value)} aria-label="Subject"><option>General Inquiry</option><option>Property Listing Support</option><option>Technical Issue</option><option>Partnership Opportunity</option></select>
        <Textarea className="min-h-36 md:col-span-2" placeholder="How can we help you?" value={form.message} onChange={(event) => update("message", event.target.value)} required aria-label="Message" />
        {status === "error" && <div className="flex items-center gap-2 text-sm text-red-700 md:col-span-2"><AlertCircle className="h-4 w-4" />{error}</div>}
        <Button type="submit" disabled={status === "loading"} style={{ backgroundColor: section.accentColor || document.accentColor }} className="w-fit">{status === "loading" ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Sending…</> : section.buttonText || "Send Message"}</Button>
      </form>}
    </RuntimeSectionShell>
  );
}

function CmsPricingPlans({ section, document }: { section: CmsSection; document: CmsDocument }) {
  const links: Record<string, string> = { Free: "/login?role=owner", Basic: "/dashboard?tab=subscription", Pro: "/dashboard?tab=subscription", Enterprise: "/dashboard?tab=subscription" };
  return (
    <RuntimeSectionShell section={section} document={document}>
      <RuntimeHeading section={section} document={document} />
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">{section.items.map((item) => {
        const plan = Object.keys(links).find((name) => item.title.startsWith(name)) ?? "Free";
        const lines = item.body.split("\n").filter((line) => line && !line.startsWith("CTA:"));
        return <article key={item.title} className="flex min-h-72 flex-col border bg-white p-6 shadow-sm"><h3 className="text-lg font-bold">{item.title}</h3><ul className="mt-5 flex-1 space-y-2 text-sm opacity-75">{lines.map((line) => <li key={line}>✓ {line}</li>)}</ul><Link href={links[plan]}><Button className="mt-5 w-full" variant={plan === "Pro" ? "default" : "outline"}>{item.body.match(/CTA: (.+)/)?.[1] ?? plan}</Button></Link></article>;
      })}</div>
    </RuntimeSectionShell>
  );
}

export type CmsSectionChange = "added" | "removed" | "changed" | "unchanged";

export function compareCmsDocuments(draft: CmsDocument, published: CmsDocument | null) {
  const draftStatuses: Record<string, CmsSectionChange> = {};
  const publishedStatuses: Record<string, CmsSectionChange> = {};
  if (!published) {
    draft.sections.forEach((section) => { draftStatuses[section.id] = "added"; });
    return {
      draftStatuses,
      publishedStatuses,
      added: draft.sections.length,
      removed: 0,
      changed: 0,
      settingsChanged: false,
    };
  }

  const publishedById = new Map(published.sections.map((section, index) => [section.id, { section, index }]));
  const draftById = new Map(draft.sections.map((section, index) => [section.id, { section, index }]));
  let added = 0;
  let removed = 0;
  let changed = 0;

  draft.sections.forEach((section, index) => {
    const live = publishedById.get(section.id);
    if (!live) {
      draftStatuses[section.id] = "added";
      added += 1;
    } else if (JSON.stringify(section) !== JSON.stringify(live.section) || index !== live.index) {
      draftStatuses[section.id] = "changed";
      publishedStatuses[section.id] = "changed";
      changed += 1;
    } else {
      draftStatuses[section.id] = "unchanged";
      publishedStatuses[section.id] = "unchanged";
    }
  });
  published.sections.forEach((section) => {
    if (!draftById.has(section.id)) {
      publishedStatuses[section.id] = "removed";
      removed += 1;
    }
  });

  return {
    draftStatuses,
    publishedStatuses,
    added,
    removed,
    changed,
    settingsChanged: JSON.stringify({
      pageTitle: draft.pageTitle,
      metaDescription: draft.metaDescription,
      backgroundColor: draft.backgroundColor,
      textColor: draft.textColor,
      accentColor: draft.accentColor,
    }) !== JSON.stringify({
      pageTitle: published.pageTitle,
      metaDescription: published.metaDescription,
      backgroundColor: published.backgroundColor,
      textColor: published.textColor,
      accentColor: published.accentColor,
    }),
  };
}

function ComparisonMarker({ status }: { status: CmsSectionChange }) {
  if (status === "unchanged") return null;
  const marker = {
    added: { label: "Added", className: "border-[#9bc5a8] bg-[#e8f3ea] text-[#315a3d]" },
    removed: { label: "Removed", className: "border-[#d7b1a8] bg-[#f8e9e4] text-[#6e2c25]" },
    changed: { label: "Changed", className: "border-[#d6bd75] bg-[#fff6d8] text-[#6a5214]" },
  }[status];
  return <span className={`absolute right-4 top-4 z-10 border px-2 py-1 font-mono text-[9px] font-bold uppercase tracking-[0.16em] shadow-sm ${marker.className}`} data-testid={`cms-change-marker-${status}`}>{marker.label}</span>;
}

function SectionBlockContent({ section, document }: { section: CmsSection; document: CmsDocument }) {
  if (!section.visible) return null;
  if (section.id === "home-map-search") return <CmsHomeSearch section={section} document={document} />;
  if (["home-featured", "home-bnb-hotels", "home-rentals", "home-sale"].includes(section.id)) return <CmsPropertyCollection section={section} document={document} />;
  if (section.id === "bnb-categories") return <CmsBnbDirectory section={section} document={document} />;
  if (section.id === "contact-form") return <CmsContactForm section={section} document={document} />;
  if (section.id === "pricing-plans") return <CmsPricingPlans section={section} document={document} />;
  const background = section.backgroundColor || document.backgroundColor;
  const color = section.textColor || document.textColor;
  const accent = section.accentColor || document.accentColor;
  const hasItems = section.items?.length > 0;

  if (section.type === "hero") {
    return (
      <section className="relative overflow-hidden border-b px-5 py-24 md:px-10 md:py-36" style={{ backgroundColor: background, color }} data-testid={`cms-section-${section.id}`}>
        <div className="mx-auto max-w-6xl">
          <div className="max-w-4xl">
            {section.eyebrow && <p className="mb-5 text-xs font-bold uppercase tracking-[0.28em]" style={{ color: accent }}>{section.eyebrow}</p>}
            <h1 className="max-w-4xl text-5xl font-black leading-[0.96] tracking-[-0.04em] md:text-8xl" style={{ color }}>{section.title}</h1>
            {section.body && <p className="mt-8 max-w-2xl whitespace-pre-line text-lg leading-8 opacity-75 md:text-xl">{section.body}</p>}
            {section.buttonText && section.buttonHref && <div className="mt-10"><ActionLink href={section.buttonHref} accent={accent}>{section.buttonText}</ActionLink></div>}
          </div>
        </div>
        <div className="pointer-events-none absolute -bottom-24 -right-16 h-72 w-72 rounded-full border-[36px] opacity-20" style={{ borderColor: accent }} />
      </section>
    );
  }

  if (section.type === "feature") {
    return (
      <section className="border-b px-5 py-20 md:px-10 md:py-28" style={{ backgroundColor: background, color }} data-testid={`cms-section-${section.id}`}>
        <div className="mx-auto max-w-6xl">
          <div className="mb-12 max-w-2xl">
            {section.eyebrow && <p className="mb-3 text-xs font-bold uppercase tracking-[0.24em]" style={{ color: accent }}>{section.eyebrow}</p>}
            <h2 className="text-4xl font-black tracking-[-0.03em] md:text-6xl" style={{ color }}>{section.title}</h2>
            {section.body && <p className="mt-5 text-lg leading-8 opacity-75">{section.body}</p>}
          </div>
          {hasItems && (
            <div className="grid gap-px border" style={{ borderColor: `${accent}55`, backgroundColor: `${accent}55` }}>
              {section.items.map((item, index) => (
                <article key={`${item.title}-${index}`} className="min-h-48 p-7 md:p-9" style={{ backgroundColor: background }}>
                  <p className="mb-8 font-mono text-xs font-bold" style={{ color: accent }}>{String(index + 1).padStart(2, "0")}</p>
                  <h3 className="text-xl font-bold" style={{ color }}>{item.title}</h3>
                  <p className="mt-3 leading-7 opacity-70">{item.body}</p>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>
    );
  }

  return (
    <section className="border-b px-5 py-20 md:px-10 md:py-28" style={{ backgroundColor: background, color }} data-testid={`cms-section-${section.id}`}>
      <div className="mx-auto max-w-6xl">
        {section.eyebrow && <p className="mb-3 text-xs font-bold uppercase tracking-[0.24em]" style={{ color: accent }}>{section.eyebrow}</p>}
        <div className="flex flex-col gap-8 md:flex-row md:items-end md:justify-between">
          <div className="max-w-3xl">
            <h2 className="text-4xl font-black tracking-[-0.03em] md:text-6xl" style={{ color }}>{section.title}</h2>
            {section.body && <p className="mt-5 max-w-2xl whitespace-pre-line text-lg leading-8 opacity-75">{section.body}</p>}
          </div>
          {section.buttonText && section.buttonHref && <ActionLink href={section.buttonHref} accent={accent}>{section.buttonText}</ActionLink>}
        </div>
        {hasItems && (
          <div className="mt-12 space-y-5">
            {section.items.map((item, index) => (
              <div key={`${item.title}-${index}`} className="grid gap-3 border-t pt-5 md:grid-cols-[220px_1fr]" style={{ borderColor: `${color}22` }}>
                <h3 className="font-bold" style={{ color }}>{item.title}</h3>
                <p className="leading-7 opacity-70">{item.body}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function SectionBlock({ section, document, sectionStatus }: { section: CmsSection; document: CmsDocument; sectionStatus?: CmsSectionChange }) {
  const content = <SectionBlockContent section={section} document={document} />;
  if (!sectionStatus || sectionStatus === "unchanged" || !content) return content;
  return <div className="relative" data-testid={`cms-comparison-section-${section.id}`}><ComparisonMarker status={sectionStatus} />{content}</div>;
}

const socialMetadata = [
  { selector: 'meta[name="description"]', attribute: "content" },
  { selector: 'meta[property="og:title"]', attribute: "content" },
  { selector: 'meta[property="og:description"]', attribute: "content" },
  { selector: 'meta[name="twitter:title"]', attribute: "content" },
  { selector: 'meta[name="twitter:description"]', attribute: "content" },
] as const;

export const LEGACY_PAGE_METADATA = {
  title: "inndos | Property Platform - B&B, Rent, Hostels, Hotels & Buy",
  description: "Kenya's #1 unified property marketplace. Find houses for sale in Nairobi, apartments for rent in Kenya, luxury & cheap hotels, B&B, hostels, land for sale and real estate listings across Nairobi, Mombasa, Kisumu & Nakuru.",
  ogTitle: "inndos | Buy, Rent & Book Property in Kenya – Nairobi, Mombasa, Kisumu",
  ogDescription: "Kenya's unified property marketplace. Buy houses, rent apartments, book hotels, B&B & hostels across Nairobi, Mombasa, Kisumu & Nakuru. Real estate listings for owners, agents, tenants & guests.",
  twitterTitle: "inndos | Kenya Property – Buy, Rent, Hotels & B&B",
  twitterDescription: "Find houses for sale, apartments for rent, hotels & B&B across Kenya. The smart property platform for Nairobi, Mombasa, Kisumu & beyond.",
} as const;

type PageMetadata = {
  title: string;
  description: string;
  ogTitle?: string;
  ogDescription?: string;
  twitterTitle?: string;
  twitterDescription?: string;
};

function usePageMetadata(metadata: PageMetadata, enabled = true) {
  useEffect(() => {
    if (!enabled) return;

    const previousTitle = window.document.title;
    const previousMetadata = socialMetadata.map(({ selector }) => {
      const element = window.document.querySelector<HTMLMetaElement>(selector);
      return {
        selector,
        element,
        content: element?.getAttribute("content"),
      };
    });

    window.document.title = metadata.title;
    const metadataValues: Record<(typeof socialMetadata)[number]["selector"], string> = {
      'meta[name="description"]': metadata.description,
      'meta[property="og:title"]': metadata.ogTitle ?? metadata.title,
      'meta[property="og:description"]': metadata.ogDescription ?? metadata.description,
      'meta[name="twitter:title"]': metadata.twitterTitle ?? metadata.title,
      'meta[name="twitter:description"]': metadata.twitterDescription ?? metadata.description,
    };
    socialMetadata.forEach(({ selector }) => {
      const element = window.document.querySelector<HTMLMetaElement>(selector);
      if (element) element.setAttribute("content", metadataValues[selector]);
    });

    return () => {
      window.document.title = previousTitle;
      previousMetadata.forEach(({ element, content }) => {
        if (!element) return;
        if (content === null || content === undefined) {
          element.removeAttribute("content");
        } else {
          element.setAttribute("content", content);
        }
      });
    };
  }, [
    enabled,
    metadata.description,
    metadata.ogDescription,
    metadata.ogTitle,
    metadata.title,
    metadata.twitterDescription,
    metadata.twitterTitle,
  ]);
}

export function useLegacyPageMetadata(enabled: boolean) {
  usePageMetadata(LEGACY_PAGE_METADATA, enabled);
}

function CmsDocumentRenderer({
  slug,
  label,
  document,
  sectionStatuses,
  includeChrome = true,
}: {
  slug: string;
  label: string;
  document: CmsDocument;
  sectionStatuses?: Record<string, CmsSectionChange>;
  includeChrome?: boolean;
}) {
  usePageMetadata({
    title: document.pageTitle || label,
    description: document.metaDescription || "",
  }, includeChrome);

  return (
    <div className="min-h-screen" style={{ backgroundColor: document.backgroundColor, color: document.textColor }} data-testid={`cms-public-page-${slug}`}>
      {includeChrome && <Navbar />}
      <main>
        {document.sections.filter((section) => section.visible).map((section) => (
          <SectionBlock key={section.id} section={section} document={document} sectionStatus={sectionStatuses?.[section.id]} />
        ))}
      </main>
      {includeChrome && <Footer />}
    </div>
  );
}

export function CmsPublicRenderer({ page }: { page: CmsPublicPage }) {
  if (!page.published) return null;
  return <CmsDocumentRenderer slug={page.slug} label={page.label} document={page.published} />;
}

export function CmsPreviewRenderer({
  slug,
  label,
  document,
  sectionStatuses,
  includeChrome = true,
}: {
  slug: string;
  label: string;
  document: CmsDocument;
  sectionStatuses?: Record<string, CmsSectionChange>;
  includeChrome?: boolean;
}) {
  return <CmsDocumentRenderer slug={slug} label={label} document={document} sectionStatuses={sectionStatuses} includeChrome={includeChrome} />;
}