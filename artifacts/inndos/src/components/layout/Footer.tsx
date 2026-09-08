import { Link } from "wouter";
import { Instagram, Facebook, Linkedin } from "lucide-react";

// Custom icons for Tiktok and Threads since they aren't standard in all icon sets
const TikTokIcon = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9 12a4 4 0 1 0 4 4V4a5 5 0 0 0 5 5v3a3 3 0 0 1-3-3v11a4 4 0 0 1-8-4Z" />
  </svg>
);

const ThreadsIcon = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 22C17.5228 22 22 17.5228 22 12C22 6.47715 17.5228 2 12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22Z" />
    <path d="M15.5 12C15.5 13.933 13.933 15.5 12 15.5C10.067 15.5 8.5 13.933 8.5 12C8.5 10.067 10.067 8.5 12 8.5C13.933 8.5 15.5 10.067 15.5 12Z" />
    <path d="M15.5 12V10.5C15.5 8.567 13.933 7 12 7C10.067 7 8.5 8.567 8.5 10.5V12C8.5 13.933 10.067 15.5 12 15.5" />
  </svg>
);


import { useLanguage } from "@/lib/language";
import { BrandWordmark } from "./BrandWordmark";
import { usePublicCmsGlobal } from "@/lib/cms-global";

export function Footer() {
  const { t } = useLanguage();
  const { footer } = usePublicCmsGlobal();
  const visibleSocialLinks = footer.socialLinks.filter((link) => link.visible);
  const socialIcon = (id: string) => {
    if (id === "instagram") return <Instagram className="h-5 w-5" />;
    if (id === "facebook") return <Facebook className="h-5 w-5" />;
    if (id === "linkedin") return <Linkedin className="h-5 w-5" />;
    if (id === "tiktok") return <TikTokIcon className="h-5 w-5" />;
    return <ThreadsIcon className="h-5 w-5" />;
  };
  return (
    <footer className="border-t py-14" style={{ backgroundColor: footer.backgroundColor, borderColor: footer.mutedTextColor, color: footer.textColor }}>
      <div className="container mx-auto space-y-10 px-5 md:px-8">
        {footer.layoutSections.filter((section) => section.visible).map((section) => {
          if (section.type === "brand") {
            return <div key={section.id} data-testid={`footer-section-${section.id}`}><div className="mb-4"><BrandWordmark /></div><p className="max-w-2xl font-sans text-sm leading-6 whitespace-pre-line" style={{ color: footer.mutedTextColor }}>{footer.brandDescription}</p></div>;
          }
          if (section.type === "columns") {
            return <div key={section.id} data-testid={`footer-section-${section.id}`} className="grid grid-cols-1 gap-8 sm:grid-cols-2 md:grid-cols-3">{footer.columns.filter((column) => column.visible).map((column) => <div key={column.id}><h4 className="mb-4 font-sans text-[11px] font-semibold uppercase tracking-[0.14em]" style={{ color: footer.textColor }}>{column.title}</h4><ul className="space-y-2 font-sans text-sm">{column.links.filter((link) => link.visible).map((link) => <li key={link.id}><Link href={link.href} className="cursor-pointer transition-colors hover:opacity-70" style={{ color: footer.mutedTextColor }}>{link.label}</Link></li>)}</ul></div>)}</div>;
          }
          if (section.type === "contact") {
            return <div key={section.id} data-testid={`footer-section-${section.id}`}><h4 className="mb-4 font-sans text-[11px] font-semibold uppercase tracking-[0.14em]">{section.label || t("footer.follow")}</h4><p className="max-w-xl whitespace-pre-line font-sans text-sm leading-6" style={{ color: footer.mutedTextColor }}>{footer.contactText}</p></div>;
          }
          if (section.type === "social") {
            return <div key={section.id} data-testid={`footer-section-${section.id}`}><h4 className="mb-4 font-sans text-[11px] font-semibold uppercase tracking-[0.14em]">{section.label || t("footer.follow")}</h4><div className="flex items-center gap-3">{visibleSocialLinks.map((link) => <a key={link.id} href={link.href} target="_blank" rel="noopener noreferrer" aria-label={link.label} className="border p-2 transition-colors hover:opacity-70" style={{ color: footer.mutedTextColor, borderColor: `${footer.textColor}30`, backgroundColor: `${footer.textColor}08` }}>{socialIcon(link.id)}</a>)}</div></div>;
          }
          if (section.type === "copyright") {
            return <div key={section.id} data-testid={`footer-section-${section.id}`} className="border-t pt-8 text-center font-sans text-xs" style={{ borderColor: `${footer.textColor}1a`, color: footer.mutedTextColor }}>{footer.copyrightText}</div>;
          }
          return null;
        })}
      </div>
    </footer>
  );
}
