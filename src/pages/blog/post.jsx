import { useEffect, useState } from "react";
import { Link, useParams } from "wouter";
import { Helmet } from "react-helmet-async";
import { ArrowLeft } from "lucide-react";
import BlogArticle from "@/components/blog/BlogArticle";
import PageLayout from "@/components/PageLayout";
import SeoHead from "@/components/SeoHead";
import { apiClient } from "@/lib/apiClient";
import { IMAGES } from "@/lib/images";
import {
  toPublicUrl,
  coverImage,
  galleryImages,
  blogDate,
  blogExcerpt,
} from "@/lib/blog";

export default function BlogPost() {
  const { slug } = useParams();
  const [post, setPost] = useState(null);
  const [related, setRelated] = useState([]);
  const [status, setStatus] = useState("loading"); // loading | ready | notfound | error

  useEffect(() => {
    let cancelled = false;
    setStatus("loading");
    apiClient
      .get(`/api/blog/slug/${encodeURIComponent(slug || "")}`)
      .then((res) => {
        if (cancelled) return;
        setPost(res?.data?.item ?? null);
        setRelated(res?.data?.related ?? []);
        setStatus(res?.data?.item ? "ready" : "notfound");
      })
      .catch((err) => {
        if (cancelled) return;
        setStatus(err?.response?.status === 404 ? "notfound" : "error");
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  if (status === "notfound" || status === "error") {
    return (
      <PageLayout testId="page-blog-post-missing">
        <SeoHead fallbackTitle="Article not found | Petrozen" />
        <Helmet>
          <meta name="robots" content="noindex" />
        </Helmet>
        <section className="py-20">
          <div className="container-pad max-w-3xl text-center">
            <h1 className="text-3xl font-semibold text-foreground">
              {status === "notfound" ? "Article not found" : "Couldn't load this article"}
            </h1>
            <p className="mt-3 text-muted-foreground">
              {status === "notfound"
                ? "It may have been moved or unpublished."
                : "Please check your connection and try again."}
            </p>
            <Link
              href="/blog"
              className="mt-8 inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            >
              <ArrowLeft className="h-4 w-4" /> Back to all articles
            </Link>
          </div>
        </section>
      </PageLayout>
    );
  }

  if (status === "loading" || !post) {
    return (
      <PageLayout testId="page-blog-post-loading">
        <div className="container-pad max-w-3xl space-y-4 py-16" aria-busy="true">
          <div className="h-4 w-32 animate-pulse rounded bg-muted" />
          <div className="h-10 w-4/5 animate-pulse rounded bg-muted" />
          <div className="aspect-[16/9] animate-pulse rounded-2xl bg-muted" />
          <div className="h-4 w-full animate-pulse rounded bg-muted" />
          <div className="h-4 w-11/12 animate-pulse rounded bg-muted" />
        </div>
      </PageLayout>
    );
  }

  const cover = coverImage(post);
  const gallery = galleryImages(post);
  const images = [cover, ...gallery].filter(Boolean);
  const description = blogExcerpt(post, 160);
  const coverUrl = cover ? toPublicUrl(cover) : "";
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    description,
    datePublished: post.publishedAt || post.createdAt,
    dateModified: post.updatedAt || post.publishedAt || post.createdAt,
    ...(coverUrl ? { image: images.map(toPublicUrl) } : {}),
    author: { "@type": "Organization", name: "Petrozen" },
    publisher: { "@type": "Organization", name: "Petrozen" },
  };

  return (
    <PageLayout testId="page-blog-post">
      <SeoHead
        fallbackTitle={`${post.title} | Petrozen`}
        fallbackDescription={description}
        canonicalUrl={`/blog/${post.slug}`}
        ogImage={coverUrl || undefined}
        preloadImage={coverUrl || undefined}
      />
      <Helmet>
        <script type="application/ld+json">{JSON.stringify(jsonLd)}</script>
      </Helmet>

      <BlogArticle post={post} />

      {related.length ? (
        <section className="border-t border-border/60 bg-muted/20 py-14">
          <div className="container-pad">
            <h2 className="text-2xl font-semibold tracking-tight text-foreground">More articles</h2>
            <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {related.map((r) => {
                const thumb = coverImage(r);
                return (
                  <Link
                    key={r._id}
                    href={`/blog/${r.slug}`}
                    className="group overflow-hidden rounded-2xl border border-border/60 bg-card shadow-sm transition-all hover:-translate-y-1 hover:shadow-lg"
                  >
                    <div className="aspect-[16/10] overflow-hidden bg-secondary">
                      {thumb ? (
                        <img
                          src={toPublicUrl(thumb)}
                          alt=""
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center">
                          <img src={IMAGES.LOGO} alt="" className="h-12 w-12 object-contain opacity-60" />
                        </div>
                      )}
                    </div>
                    <div className="p-5">
                      <p className="text-xs text-muted-foreground">{blogDate(r)}</p>
                      <h3 className="mt-2 line-clamp-2 font-semibold text-foreground group-hover:text-primary">
                        {r.title}
                      </h3>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>
      ) : null}

    </PageLayout>
  );
}
