import { useMemo, useState, useEffect } from "react";
import { Link } from "wouter";
import { ArrowLeft, CalendarDays, Clock, ChevronLeft, ChevronRight, X } from "lucide-react";
import { toPublicUrl, coverImage, galleryImages, blogDate, readingMinutes, sanitizeBlogHtml, excerptRepeatsContent } from "@/lib/blog";

export function BlogContent({ text }) {
  const html = useMemo(() => sanitizeBlogHtml(text), [text]);
  return <div data-testid="text-blog-content" className="blog-content" dangerouslySetInnerHTML={{ __html: html }} />;
}

export function Lightbox({ images, index, onClose, onMove }) {
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") onMove(1);
      if (e.key === "ArrowLeft") onMove(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, onMove]);

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/90 p-4"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <button
        type="button"
        onClick={onClose}
        className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
        aria-label="Close"
      >
        <X className="h-5 w-5" />
      </button>
      {images.length > 1 ? (
        <>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onMove(-1);
            }}
            className="absolute left-3 flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
            aria-label="Previous image"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onMove(1);
            }}
            className="absolute right-3 flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
            aria-label="Next image"
          >
            <ChevronRight className="h-6 w-6" />
          </button>
        </>
      ) : null}
      <img
        src={toPublicUrl(images[index])}
        alt=""
        className="max-h-[85vh] max-w-full rounded-lg object-contain"
        onClick={(e) => e.stopPropagation()}
      />
      <span className="absolute bottom-4 text-sm text-white/70">
        {index + 1} / {images.length}
      </span>
    </div>
  );
}

/** The article body of a blog post. Used by the public post page and the admin preview. */
export default function BlogArticle({ post, backHref = "/blog" }) {
  const [lightboxIndex, setLightboxIndex] = useState(-1);
  const cover = coverImage(post);
  const gallery = galleryImages(post);
  const images = [cover, ...gallery].filter(Boolean);
  const coverUrl = cover ? toPublicUrl(cover) : "";

  return (
    <>
      <article className="py-10 sm:py-14">
        <div className="container-pad max-w-3xl">
          <Link
            href={backHref}
            data-testid="link-blog-back"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-primary"
          >
            <ArrowLeft className="h-4 w-4" /> All articles
          </Link>

          <h1
            data-testid="text-blog-title"
            className="mt-5 text-3xl font-semibold leading-tight tracking-tight text-foreground sm:text-4xl lg:text-[2.75rem]"
          >
            {post.title}
          </h1>
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="h-4 w-4" aria-hidden />
              {blogDate(post)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-4 w-4" aria-hidden />
              {readingMinutes(post.description)} min read
            </span>
          </div>
          {/* Skip the intro line when the post already opens with the same words. */}
          {post.excerpt && !excerptRepeatsContent(post) ? (
            <p className="mt-5 border-l-4 border-primary/70 pl-4 text-lg leading-relaxed text-muted-foreground">
              {post.excerpt}
            </p>
          ) : null}
        </div>

        {cover ? (
          <div className="container-pad mt-8 max-w-4xl">
            <button
              type="button"
              onClick={() => setLightboxIndex(0)}
              className="block w-full overflow-hidden rounded-2xl bg-muted"
              aria-label="Open image"
            >
              <img
                src={coverUrl}
                alt=""
                loading="eager"
                fetchPriority="high"
                decoding="async"
                className="aspect-[16/9] w-full object-cover"
              />
            </button>
          </div>
        ) : null}

        <div className="container-pad mt-10 max-w-3xl">
          <BlogContent text={post.description} />

          {gallery.length ? (
            <div className="mt-12">
              <h2 className="text-lg font-semibold text-foreground">Gallery</h2>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {gallery.map((url, i) => (
                  <button
                    key={url}
                    type="button"
                    onClick={() => setLightboxIndex(i + 1)}
                    className="overflow-hidden rounded-xl bg-muted"
                    aria-label={`Open image ${i + 2}`}
                  >
                    <img
                      src={toPublicUrl(url)}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className="aspect-square w-full object-cover transition-transform duration-300 hover:scale-105"
                    />
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <div className="mt-14 rounded-2xl border border-border/60 bg-secondary/60 p-6 sm:p-8">
            <p className="text-lg font-semibold text-foreground">Need equipment or service support?</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Talk to our team about products, spares and maintenance for your operations.
            </p>
            <Link
              href="/contact"
              className="mt-4 inline-flex h-11 items-center rounded-xl bg-primary px-5 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            >
              Contact us
            </Link>
          </div>
        </div>
      </article>
      {lightboxIndex >= 0 ? (
        <Lightbox
          images={images}
          index={lightboxIndex}
          onClose={() => setLightboxIndex(-1)}
          onMove={(d) => setLightboxIndex((i) => (i + d + images.length) % images.length)}
        />
      ) : null}
    </>
  );
}
