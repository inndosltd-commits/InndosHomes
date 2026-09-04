import { ArrowUpRight } from "lucide-react";
import { useEffect } from "react";
import type { CmsDocument, CmsPublicPage, CmsSection } from "@workspace/api-client-react";
import { Link } from "wouter";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";

function ActionLink({ href, children, accent }: { href: string; children: string; accent: string }) {
  const className = "inline-flex items-center gap-2 border px-5 py-3 text-sm font-semibold transition-opacity hover:opacity-75";
  if (href.startsWith("/")) {
    return <Link href={href} className={className} style={{ borderColor: accent, backgroundColor: accent, color: "#f8f7f2" }} data-testid="link-cms-action">{children}<ArrowUpRight className="h-4 w-4" /></Link>;
  }
  return <a href={href} className={className} style={{ borderColor: accent, backgroundColor: accent, color: "#f8f7f2" }} data-testid="link-cms-action">{children}<ArrowUpRight className="h-4 w-4" /></a>;
}

function SectionBlock({ section, document }: { section: CmsSection; document: CmsDocument }) {
  if (!section.visible) return null;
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

export function CmsPublicRenderer({ page }: { page: CmsPublicPage }) {
  const document = page.published;
  useEffect(() => {
    if (!document) return;
    window.document.title = document.pageTitle || page.label;
    const description = window.document.querySelector('meta[name="description"]');
    if (description) description.setAttribute("content", document.metaDescription || "");
  }, [document, page.label]);
  if (!document) return null;
  return (
    <div className="min-h-screen" style={{ backgroundColor: document.backgroundColor, color: document.textColor }} data-testid={`cms-public-page-${page.slug}`}>
      <Navbar />
      <main>
        {document.sections.filter((section) => section.visible).map((section) => (
          <SectionBlock key={section.id} section={section} document={document} />
        ))}
      </main>
      <Footer />
    </div>
  );
}