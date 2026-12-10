import { useEffect, useState } from "react";
import { Link } from "wouter";
import { CalendarDays, Clock, ArrowRight, Newspaper } from "lucide-react";
import PageLayout from "@/components/PageLayout";
import SeoHead from "@/components/SeoHead";
import { useSeo } from "@/hooks/useSeo";
import { apiClient } from "@/lib/apiClient";
import { IMAGES } from "@/lib/images";
import { toPublicUrl, coverImage, blogDate, blogExcerpt, readingMinutes } from "@/lib/blog";

const PAGE_SIZE = 9;

function PostCard({ post, featured = false }) {
  const cover = coverImage(post);
  return (
    <Link
      href={`/blog/${post.slug}`}
      data-testid={`card-blog-${post.slug}`}
      className={`group flex h-full overflow-hidden rounded-2xl border border-border/60 bg-card shadow-sm shadow-black/5 transition-all duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-black/10 ${
        featured ? "flex-col lg:flex-row" : "flex-col"
      }`}
    >
      <div
        className={`relative overflow-hidden bg-muted ${
          featured ? "aspect-[16/10] lg:aspect-auto lg:w-3/5" : "aspect-[16/10]"
        }`}
      >
        {cover ? (
          <img
            src={toPublicUrl(cover)}
            alt=""
            loading={featured ? "eager" : "lazy"}
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full min-h-[200px] items-center justify-center bg-secondary">
            <img src={IMAGES.LOGO} alt="" className="h-14 w-14 object-contain opacity-60" />
          </div>
        )}
      </div>
      <div className={`flex flex-1 flex-col p-5 sm:p-6 ${featured ? "lg:justify-center lg:p-10" : ""}`}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <CalendarDays className="h-3.5 w-3.5" aria-hidden />
            {blogDate(post)}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5" aria-hidden />
            {readingMinutes(post.description)} min read
          </span>
        </div>
        <h2
          className={`mt-3 font-semibold leading-snug text-foreground group-hover:text-primary ${
            featured ? "text-2xl sm:text-3xl" : "text-lg line-clamp-2"
          }`}
        >
          {post.title}
        </h2>
        <p className={`mt-2 text-sm leading-relaxed text-muted-foreground ${featured ? "sm:text-base line-clamp-4" : "line-clamp-3"}`}>
          {blogExcerpt(post, featured ? 260 : 160)}
        </p>
        <span className="mt-auto inline-flex items-center gap-1.5 pt-4 text-sm font-medium text-primary">
          Read article
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden />
        </span>
      </div>
    </Link>
  );
}

export default function BlogIndex() {
  const { seo } = useSeo("static", "blog");
  const [posts, setPosts] = useState([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [error, setError] = useState("");

  const load = async (nextPage) => {
    const first = nextPage === 1;
    if (first) setIsLoading(true);
    else setIsLoadingMore(true);
    setError("");
    try {
      const res = await apiClient.get("/api/blog", { params: { page: nextPage, limit: PAGE_SIZE } });
      const items = res?.data?.items ?? [];
      setPosts((prev) => (first ? items : [...prev, ...items]));
      setPage(res?.data?.page ?? nextPage);
      setPages(res?.data?.pages ?? 1);
    } catch (err) {
      setError(err?.message || "Failed to load articles.");
    } finally {
      setIsLoading(false);
      setIsLoadingMore(false);
    }
  };

  useEffect(() => {
    load(1);
  }, []);

  const [featured, ...rest] = posts;

  return (
    <PageLayout
      testId="page-blog"
      title="Blog & Insights"
      subtitle="News, technical guides and industry updates from the Petrozen team."
      heroImage={IMAGES.INDUSTRY_REFINERY}
    >
      <SeoHead
        seo={seo}
        fallbackTitle="Blog & Insights | Petrozen"
        fallbackDescription="News, technical guides and industry updates on oil & gas equipment, compressors, pumps and services from Petrozen."
        canonicalUrl="/blog"
      />

      <section className="py-14 sm:py-20">
        <div className="container-pad">
          {isLoading ? (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="overflow-hidden rounded-2xl border border-border/60 bg-card">
                  <div className="aspect-[16/10] animate-pulse bg-muted" />
                  <div className="space-y-3 p-6">
                    <div className="h-3 w-1/3 animate-pulse rounded bg-muted" />
                    <div className="h-5 w-4/5 animate-pulse rounded bg-muted" />
                    <div className="h-3 w-full animate-pulse rounded bg-muted" />
                  </div>
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-700">
              {error}{" "}
              <button type="button" className="font-medium underline" onClick={() => load(1)}>
                Try again
              </button>
            </div>
          ) : posts.length === 0 ? (
            <div
              data-testid="text-blog-empty"
              className="flex flex-col items-center rounded-2xl border border-dashed border-border/70 bg-muted/20 px-6 py-16 text-center"
            >
              <Newspaper className="h-10 w-10 text-muted-foreground/60" aria-hidden />
              <p className="mt-4 text-lg font-semibold text-foreground">No articles yet</p>
              <p className="mt-1 max-w-md text-sm text-muted-foreground">
                We&apos;re preparing our first posts. Check back soon for news and technical insights.
              </p>
            </div>
          ) : (
            <>
              <PostCard post={featured} featured />
              {rest.length ? (
                <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                  {rest.map((post) => (
                    <PostCard key={post._id} post={post} />
                  ))}
                </div>
              ) : null}
              {page < pages ? (
                <div className="mt-10 flex justify-center">
                  <button
                    type="button"
                    data-testid="button-blog-load-more"
                    disabled={isLoadingMore}
                    onClick={() => load(page + 1)}
                    className="inline-flex h-11 items-center justify-center rounded-xl border border-border/70 bg-secondary px-6 text-sm font-medium text-secondary-foreground transition-colors hover:bg-secondary/80 disabled:opacity-50"
                  >
                    {isLoadingMore ? "Loading…" : "Load more articles"}
                  </button>
                </div>
              ) : null}
            </>
          )}
        </div>
      </section>
    </PageLayout>
  );
}
