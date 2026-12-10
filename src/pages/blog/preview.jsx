import { useEffect, useState } from "react";
import { Helmet } from "react-helmet-async";
import { Eye } from "lucide-react";
import PageLayout from "@/components/PageLayout";
import BlogArticle from "@/components/blog/BlogArticle";
import { PREVIEW_STORAGE_KEY, readPreviewDraft } from "@/lib/blogPreview";

/**
 * Renders the post being edited exactly like the public post page. The editor writes the
 * draft to localStorage; this page (usually inside the editor's preview frame) re-renders on change.
 */
export default function BlogPreview() {
  const [post, setPost] = useState(() => readPreviewDraft());

  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === PREVIEW_STORAGE_KEY) setPost(readPreviewDraft());
    };
    const onMessage = (e) => {
      if (e.origin === window.location.origin && e.data?.type === "blog-preview-refresh") setPost(readPreviewDraft());
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener("message", onMessage);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("message", onMessage);
    };
  }, []);

  return (
    <PageLayout testId="page-blog-preview">
      <Helmet>
        <title>{post?.title ? `Preview: ${post.title}` : "Post preview"} | Petrozen</title>
        <meta name="robots" content="noindex, nofollow" />
      </Helmet>
      <div className="border-b border-amber-200 bg-amber-50">
        <div className="container-pad flex items-center gap-2 py-2 text-xs font-medium text-amber-800">
          <Eye className="h-3.5 w-3.5" /> Preview. This post is not published yet; only you can see this.
        </div>
      </div>
      {post ? (
        <BlogArticle post={post} backHref="/blog" />
      ) : (
        <div className="container-pad max-w-3xl py-20 text-center text-muted-foreground">
          Nothing to preview yet. Open a post in the admin editor and click Preview.
        </div>
      )}
    </PageLayout>
  );
}
