import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import { Pencil, Trash2, ExternalLink, Plus, Search, FileText, FileUp } from "lucide-react";
import AdminShell from "@/components/admin/AdminShell";
import { apiClient } from "@/lib/apiClient";
import { toPublicUrl, coverImage, blogDate, blogExcerpt } from "@/lib/blog";
import { cn } from "@/lib/utils";
import { IMPORT_ACCEPT, isImportableFile, setPendingImport } from "@/lib/blogImport";

const FILTERS = [
  { key: "all", label: "All" },
  { key: "published", label: "Published" },
  { key: "draft", label: "Drafts" },
];

export default function AdminBlogs() {
  const [items, setItems] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [status, setStatus] = useState({ type: "", message: "" });
  const [deletingId, setDeletingId] = useState("");
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [, setLocation] = useLocation();
  const importInputRef = useRef(null);

  // Open the editor with this file; the editor reads it and fills in the post.
  const startImport = (file) => {
    if (!file) return;
    if (!isImportableFile(file)) {
      setStatus({ type: "error", message: "Unsupported file. Use a Word (.docx), Markdown (.md), text (.txt) or HTML file." });
      return;
    }
    setPendingImport(file);
    setLocation("/admin/blogs/new");
  };

  const fetchBlogs = async () => {
    setLoadError("");
    setIsLoading(true);
    try {
      const res = await apiClient.get("/api/blog/admin/all");
      setItems(res?.data?.items ?? []);
    } catch (err) {
      setLoadError(err?.response?.data?.message || err?.message || "Failed to load blogs.");
      setItems([]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchBlogs();
  }, []);

  const counts = useMemo(() => {
    const draft = items.filter((i) => i.published === false).length;
    return { all: items.length, draft, published: items.length - draft };
  }, [items]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items
      .filter((i) => (filter === "all" ? true : filter === "draft" ? i.published === false : i.published !== false))
      .filter((i) => !q || i.title?.toLowerCase().includes(q) || i.slug?.includes(q))
      .sort((a, b) => new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0));
  }, [items, filter, query]);

  const onDelete = async (item) => {
    if (!window.confirm(`Delete "${item.title}"? This also removes its images and cannot be undone.`)) return;
    setDeletingId(item._id);
    setStatus({ type: "", message: "" });
    try {
      await apiClient.delete(`/api/blog/${item._id}`);
      setItems((prev) => prev.filter((i) => i._id !== item._id));
      setStatus({ type: "success", message: "Post deleted." });
    } catch (err) {
      setStatus({ type: "error", message: err?.response?.data?.message || err?.message || "Failed to delete blog." });
    } finally {
      setDeletingId("");
    }
  };

  return (
    <AdminShell
      testId="page-admin-blogs"
      title="Blogs"
      subtitle="Write and manage posts for the public /blog page."
      headerBare
      sectionBare
      actions={
        <div className="flex items-center gap-2">
          <input
            ref={importInputRef}
            type="file"
            accept={IMPORT_ACCEPT}
            className="sr-only"
            data-testid="input-admin-blog-import"
            onChange={(e) => {
              startImport(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            data-testid="button-admin-blog-import"
            onClick={() => importInputRef.current?.click()}
            title="Create a post from a Word, Markdown, text or HTML file"
            className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-border/70 bg-background px-4 text-sm font-medium text-foreground hover:bg-muted"
          >
            <FileUp className="h-4 w-4" /> Import from file
          </button>
          <Link
            href="/admin/blogs/new"
            data-testid="button-admin-blog-add"
            className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-primary px-5 text-sm font-medium text-primary-foreground shadow-sm hover:bg-primary/90"
          >
            <Plus className="h-4 w-4" /> New post
          </Link>
        </div>
      }
    >
      {status.message ? (
        <div
          className={cn(
            "rounded-xl border px-4 py-3 text-sm",
            status.type === "success" ? "border-green-200 bg-green-50 text-green-700" : "border-red-200 bg-red-50 text-red-700",
          )}
        >
          {status.message}
        </div>
      ) : null}

      <div className="flex flex-col gap-3 border-b border-border/60 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex rounded-xl bg-muted p-1" role="tablist">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              role="tab"
              aria-selected={filter === f.key}
              onClick={() => setFilter(f.key)}
              className={cn(
                "rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors",
                filter === f.key ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {f.label} <span className="ml-1 text-xs text-muted-foreground">{counts[f.key]}</span>
            </button>
          ))}
        </div>
        <label className="relative block sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search posts"
            className="h-10 w-full rounded-xl border border-border/70 bg-background pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-ring"
          />
        </label>
      </div>

      {loadError ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{loadError}</div>
      ) : null}

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 animate-pulse rounded-2xl bg-muted" />
          ))}
        </div>
      ) : null}

      {!isLoading && !loadError && items.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border/60 bg-muted/20 px-6 py-16 text-center">
          <FileText className="h-10 w-10 text-muted-foreground/50" />
          <p className="mt-3 text-sm font-medium text-foreground">No blog posts yet</p>
          <p className="mt-1 text-sm text-muted-foreground">Write your first post to start the blog.</p>
          <Link
            href="/admin/blogs/new"
            className="mt-5 inline-flex h-10 items-center gap-1.5 rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            <Plus className="h-4 w-4" /> New post
          </Link>
        </div>
      ) : null}

      {!isLoading && items.length > 0 && visible.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">No posts match.</p>
      ) : null}

      {!isLoading && visible.length > 0 ? (
        <ul className="space-y-3">
          {visible.map((item) => {
            const thumb = coverImage(item);
            const isDraft = item.published === false;
            return (
              <li
                key={item._id}
                data-testid={`card-admin-blog-${item._id}`}
                className="group flex items-center gap-4 rounded-2xl border border-border/60 bg-card p-3 pr-4 shadow-sm shadow-black/5 transition hover:border-primary/40 hover:shadow-md"
              >
                <Link href={`/admin/blogs/${item._id}/edit`} className="flex min-w-0 flex-1 items-center gap-4">
                  <div className="h-20 w-28 shrink-0 overflow-hidden rounded-xl bg-muted">
                    {thumb ? (
                      <img src={toPublicUrl(thumb)} alt="" loading="lazy" className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full items-center justify-center text-muted-foreground/50">
                        <FileText className="h-7 w-7" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={cn(
                          "rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide",
                          isDraft ? "bg-amber-100 text-amber-800" : "bg-green-100 text-green-800",
                        )}
                      >
                        {isDraft ? "Draft" : "Published"}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {isDraft ? `Edited ${blogDate({ createdAt: item.updatedAt || item.createdAt })}` : blogDate(item)}
                      </span>
                    </div>
                    <h3 className="mt-1 truncate font-semibold text-foreground group-hover:text-primary">{item.title}</h3>
                    <p className="mt-0.5 line-clamp-1 text-sm text-muted-foreground">{blogExcerpt(item, 140)}</p>
                  </div>
                </Link>
                <div className="flex shrink-0 items-center gap-1">
                  {!isDraft && item.slug ? (
                    <a
                      href={`/blog/${item.slug}`}
                      target="_blank"
                      rel="noreferrer"
                      title="View on website"
                      aria-label="View on website"
                      className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  ) : null}
                  <Link
                    href={`/admin/blogs/${item._id}/edit`}
                    title="Edit"
                    aria-label="Edit"
                    className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <Pencil className="h-4 w-4" />
                  </Link>
                  <button
                    type="button"
                    title="Delete"
                    aria-label="Delete"
                    disabled={deletingId === item._id}
                    onClick={() => onDelete(item)}
                    className="flex h-9 w-9 items-center justify-center rounded-full text-red-500 hover:bg-red-50 disabled:opacity-40"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
    </AdminShell>
  );
}
