import { useGetPublicCmsPage, getGetPublicCmsPageQueryKey } from "@workspace/api-client-react";

export function usePublicCmsDocument(slug: string) {
  const result = useGetPublicCmsPage(slug, {
    query: {
      queryKey: getGetPublicCmsPageQueryKey(slug),
      retry: false,
      staleTime: 60_000,
    },
  });
  return { ...result, page: result.data ?? null, document: result.data?.published ?? null };
}