import { ArrowLeft, Eye, Loader2 } from "lucide-react";
import { useEffect } from "react";
import { Link, useLocation, useRoute } from "wouter";
import {
  getGetCmsPreviewQueryKey,
  useGetCmsPreview,
} from "@workspace/api-client-react";
import { CmsPreviewRenderer } from "@/components/cms/CmsRenderer";
import { useAuth } from "@/lib/auth";

function errorMessage(error: unknown) {
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error && "error" in error) return String(error.error);
  return "This preview could not be loaded.";
}

export default function DeveloperCMSPreview() {
  const { user, isLoading: authLoading } = useAuth();
  const [, setLocation] = useLocation();
  const [, params] = useRoute("/developer/cms/preview/:slug");
  const slug = params?.slug ?? "";
  const previewQuery = useGetCmsPreview(slug, {
    query: {
      queryKey: getGetCmsPreviewQueryKey(slug),
      enabled: !!slug && !!user && user.role === "developer",
      retry: false,
    },
  });

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setLocation("/login");
    } else if (user.role !== "developer") {
      setLocation("/dashboard");
    }
  }, [authLoading, setLocation, user]);

  if (authLoading || !user) {
    return <div className="flex min-h-[100dvh] items-center justify-center bg-[#f1efe9]"><Loader2 className="h-6 w-6 animate-spin text-[#5d5850]" /></div>;
  }
  if (user.role !== "developer") return null;
  if (previewQuery.isLoading) {
    return <div className="flex min-h-[100dvh] items-center justify-center bg-[#f1efe9]"><Loader2 className="h-6 w-6 animate-spin text-[#5d5850]" /></div>;
  }
  if (previewQuery.isError || !previewQuery.data) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#f1efe9] px-5">
        <div className="max-w-lg border border-[#d7b1a8] bg-[#f8e9e4] p-6 text-[#6e2c25]">
          <h1 className="font-bold">Could not load this draft preview</h1>
          <p className="mt-2 text-sm">{errorMessage(previewQuery.error)}</p>
          <Link href="/developer/cms" className="mt-5 inline-flex items-center gap-2 text-sm font-semibold underline"><ArrowLeft className="h-4 w-4" /> Back to CMS editor</Link>
        </div>
      </div>
    );
  }

  const page = previewQuery.data;
  return (
    <div className="min-h-[100dvh] bg-[#f1efe9]">
      <div className="sticky top-0 z-40 flex flex-wrap items-center justify-between gap-3 border-b border-[#d7d2c7] bg-[#1b1b1b] px-5 py-3 text-[#f8f7f2] md:px-8">
        <div className="flex items-center gap-3">
          <Eye className="h-4 w-4" />
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#c7c2b8]">Draft preview</p>
            <p className="text-sm font-semibold">{page.label} · not public</p>
          </div>
        </div>
        <Link href="/developer/cms" className="inline-flex items-center gap-2 border border-[#777168] px-3 py-2 text-xs font-semibold transition-colors hover:bg-[#33302c]" data-testid="link-back-to-cms-editor"><ArrowLeft className="h-3.5 w-3.5" /> Back to editor</Link>
      </div>
      <CmsPreviewRenderer slug={page.slug} label={page.label} document={page.draft} />
    </div>
  );
}