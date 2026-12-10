import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useParams } from "wouter";
import {
  ArrowLeft,
  ExternalLink,
  ImagePlus,
  X,
  Loader2,
  Check,
  Eye,
  ImageIcon,
  RefreshCw,
  Trash2,
  FileUp,
  FileText,
  Monitor,
  Tablet,
  Smartphone,
} from "lucide-react";
import AdminShell from "@/components/admin/AdminShell";
import RichTextEditor from "@/components/admin/RichTextEditor";
import { apiClient } from "@/lib/apiClient";
import { toSlug } from "@/lib/slug";
import { toPublicUrl, contentToHtml, readingMinutes } from "@/lib/blog";
import { cn } from "@/lib/utils";
import { importBlogFile, IMPORT_ACCEPT, isImportableFile, takePendingImport } from "@/lib/blogImport";
import { writePreviewDraft, PREVIEW_PATH } from "@/lib/blogPreview";

const PREVIEW_DEVICES = [
  { id: "desktop", label: "Desktop", icon: Monitor, width: "100%" },
  { id: "tablet", label: "Tablet", icon: Tablet, width: "820px" },
  { id: "mobile", label: "Mobile", icon: Smartphone, width: "390px" },
];

const MAX_IMAGES = 15;
const MAX_FILE_BYTES = 5 * 1024 * 1024;

function Card({ title, children, className }) {
  return (
    <section className={cn("rounded-2xl border border-border/60 bg-card p-5 shadow-sm shadow-black/5", className)}>
      {title ? <h2 className="mb-3 text-sm font-semibold text-foreground">{title}</h2> : null}
      {children}
    </section>
  );
}

const inputClass =
  "w-full rounded-xl border border-border/70 bg-background px-3 text-sm outline-none transition focus:border-primary/50 focus:ring-4 focus:ring-primary/10";

export default function AdminBlogEditor() {
  const params = useParams();
  const postId = params?.id || "";
  const isNew = !postId;
  const [, setLocation] = useLocation();

  const [loading, setLoading] = useState(!isNew);
  const [loadError, setLoadError] = useState("");

  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [excerpt, setExcerpt] = useState("");
  const [content, setContent] = useState("");
  const [published, setPublished] = useState(true);
  const [keptUrls, setKeptUrls] = useState([]);
  const [newFiles, setNewFiles] = useState([]);
  const [savedPost, setSavedPost] = useState(null);
  const [featuredUrl, setFeaturedUrl] = useState("");
  const [featuredFile, setFeaturedFile] = useState(null);
  const [featuredDrop, setFeaturedDrop] = useState(false);
  const featuredInputRef = useRef(null);

  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState({ type: "", message: "" });
  const [dropActive, setDropActive] = useState(false);
  const fileInputRef = useRef(null);
  const titleRef = useRef(null);

  const importInputRef = useRef(null);
  const [importing, setImporting] = useState(false);
  const [importDrop, setImportDrop] = useState(false);

  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewDevice, setPreviewDevice] = useState("desktop");
  const previewFrameRef = useRef(null);

  // Grow the title box to fit its text (also after a post loads).
  useEffect(() => {
    const el = titleRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [title, loading]);

  const markDirty = () => setDirty(true);

  // Load the post when editing.
  useEffect(() => {
    if (isNew) return;
    let cancelled = false;
    setLoading(true);
    apiClient
      .get(`/api/blog/${postId}`)
      .then((res) => {
        if (cancelled) return;
        const item = res?.data?.item;
        if (!item) throw new Error("Post not found.");
        setSavedPost(item);
        setTitle(item.title || "");
        setSlug(item.slug || "");
        setSlugTouched(true);
        setExcerpt(item.excerpt || "");
        setContent(contentToHtml(item.description || ""));
        setPublished(item.published !== false);
        setKeptUrls(Array.isArray(item.images) ? item.images.filter(Boolean) : []);
        setNewFiles([]);
        setFeaturedUrl(item.featuredImage || "");
        setFeaturedFile(null);
        setDirty(false);
      })
      .catch((err) => !cancelled && setLoadError(err?.message || "Failed to load post."))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [isNew, postId]);

  // Warn before closing the tab with unsaved work.
  useEffect(() => {
    if (!dirty) return undefined;
    const onBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  const featuredPreview = useMemo(() => (featuredFile ? URL.createObjectURL(featuredFile) : ""), [featuredFile]);
  useEffect(() => () => featuredPreview && URL.revokeObjectURL(featuredPreview), [featuredPreview]);
  const featuredSrc = featuredPreview || (featuredUrl ? toPublicUrl(featuredUrl) : "");

  const pickFeatured = (fileList) => {
    const file = Array.from(fileList || []).find((f) => /^image\/(jpeg|png)$/.test(f?.type || ""));
    if (!file) {
      setNotice({ type: "error", message: "Featured image must be a JPEG or PNG." });
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setNotice({ type: "error", message: "Featured image is larger than 5 MB." });
      return;
    }
    setFeaturedFile(file);
    markDirty();
  };

  const removeFeatured = () => {
    setFeaturedFile(null);
    setFeaturedUrl("");
    markDirty();
  };

  const newPreviews = useMemo(() => newFiles.map((f) => ({ file: f, url: URL.createObjectURL(f) })), [newFiles]);
  useEffect(() => () => newPreviews.forEach((p) => URL.revokeObjectURL(p.url)), [newPreviews]);

  // Keep the preview page's copy of the draft current (debounced) while the preview is open.
  const writePreview = useCallback(() => {
    writePreviewDraft({
      _id: savedPost?._id || "preview",
      slug: savedPost?.slug || toSlug(title) || "preview",
      title: title.trim() || "Untitled post",
      excerpt: excerpt.trim(),
      description: content,
      featuredImage: featuredPreview || featuredUrl || "",
      images: [...keptUrls, ...newPreviews.map((p) => p.url)],
      publishedAt: savedPost?.publishedAt || new Date().toISOString(),
      createdAt: savedPost?.createdAt || new Date().toISOString(),
    });
    previewFrameRef.current?.contentWindow?.postMessage({ type: "blog-preview-refresh" }, window.location.origin);
  }, [savedPost, title, excerpt, content, featuredPreview, featuredUrl, keptUrls, newPreviews]);

  useEffect(() => {
    if (!previewOpen) return undefined;
    const t = window.setTimeout(writePreview, 250);
    return () => window.clearTimeout(t);
  }, [previewOpen, writePreview]);

  useEffect(() => {
    if (!previewOpen) return undefined;
    const onKey = (e) => e.key === "Escape" && setPreviewOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [previewOpen]);

  const openPreview = () => {
    writePreview();
    setPreviewOpen(true);
  };

  const effectiveSlug = slugTouched ? toSlug(slug) : toSlug(title);
  const totalImages = keptUrls.length + newFiles.length;
  const canSave = title.trim().length > 0 && content.trim().length > 0 && !saving;

  // Fill the post from a Word / Markdown / text / HTML file.
  const applyImport = useCallback(
    async (file) => {
      if (!file) return;
      if (!isImportableFile(file)) {
        setNotice({ type: "error", message: "Unsupported file. Use a Word (.docx), Markdown (.md), text (.txt) or HTML file." });
        return;
      }
      const hasWork = title.trim() || content.trim();
      if (hasWork && !window.confirm(`Replace the current title and content with "${file.name}"?`)) return;
      setImporting(true);
      setNotice({ type: "", message: "" });
      try {
        const r = await importBlogFile(file);
        setTitle(r.title);
        setContent(r.contentHtml);
        if (!excerpt.trim() && r.excerpt) setExcerpt(r.excerpt);
        if (isNew) setSlugTouched(false);

        let featuredNote = "";
        const pics = [];
        if (r.featuredFile && !featuredFile && !featuredUrl) {
          setFeaturedFile(r.featuredFile);
          featuredNote = "the first picture is the featured image";
          pics.push(...r.galleryFiles);
        } else if (r.featuredFile) {
          pics.push(r.featuredFile, ...r.galleryFiles);
        }
        const room = Math.max(0, MAX_IMAGES - keptUrls.length - newFiles.length);
        if (pics.length) setNewFiles((prev) => [...prev, ...pics.slice(0, room)]);
        const galleryAdded = Math.min(pics.length, room);

        const parts = [`${r.stats.words.toLocaleString()} words`];
        if (featuredNote) parts.push(featuredNote);
        if (galleryAdded) parts.push(`${galleryAdded} picture${galleryAdded === 1 ? "" : "s"} added to the gallery`);
        if (r.stats.skippedImages) parts.push(`${r.stats.skippedImages} picture(s) could not be used`);
        setNotice({
          type: "success",
          message: `Imported "${r.stats.fileName}": ${parts.join(", ")}. Review it, then Preview and Publish.`,
        });
        setDirty(true);
      } catch (err) {
        setNotice({ type: "error", message: err?.message || "Could not read that file." });
      } finally {
        setImporting(false);
      }
    },
    [title, content, excerpt, isNew, featuredFile, featuredUrl, keptUrls.length, newFiles.length],
  );

  // A file picked on the Blogs list ("Import from file") arrives here.
  const pendingChecked = useRef(false);
  useEffect(() => {
    if (pendingChecked.current || !isNew) return;
    pendingChecked.current = true;
    const file = takePendingImport();
    if (file) applyImport(file);
  }, [isNew, applyImport]);

  const addFiles = (fileList) => {
    const incoming = Array.from(fileList || []).filter((f) => f?.type?.startsWith("image/"));
    const tooBig = incoming.filter((f) => f.size > MAX_FILE_BYTES);
    const ok = incoming.filter((f) => f.size <= MAX_FILE_BYTES);
    if (tooBig.length) setNotice({ type: "error", message: `${tooBig.length} image(s) skipped: larger than 5 MB.` });
    if (!ok.length) return;
    setNewFiles((prev) => [...prev, ...ok.slice(0, Math.max(0, MAX_IMAGES - keptUrls.length - prev.length))]);
    markDirty();
  };

  const save = useCallback(
    async (publishOverride) => {
      if (!title.trim() || !content.trim() || saving) return;
      const nextPublished = typeof publishOverride === "boolean" ? publishOverride : published;
      setSaving(true);
      setNotice({ type: "", message: "" });
      try {
        const fd = new FormData();
        fd.append("title", title.trim());
        fd.append("description", content);
        fd.append("excerpt", excerpt.trim());
        fd.append("published", String(nextPublished));
        if (effectiveSlug) fd.append("slug", effectiveSlug);
        if (!isNew) fd.append("existingImages", JSON.stringify(keptUrls));
        newFiles.forEach((f) => fd.append("images", f));
        if (featuredFile) fd.append("featuredImage", featuredFile);
        else if (!isNew && !featuredUrl && savedPost?.featuredImage) fd.append("removeFeaturedImage", "true");

        const res = isNew ? await apiClient.post("/api/blog", fd) : await apiClient.put(`/api/blog/${postId}`, fd);
        const item = res?.data?.item;
        setPublished(nextPublished);
        setSavedPost(item);
        setKeptUrls(Array.isArray(item?.images) ? item.images : []);
        setNewFiles([]);
        setFeaturedUrl(item?.featuredImage || "");
        setFeaturedFile(null);
        setSlug(item?.slug || effectiveSlug);
        setSlugTouched(true);
        setDirty(false);
        setNotice({ type: "success", message: nextPublished ? "Saved and published." : "Draft saved." });
        if (isNew && item?._id) setLocation(`/admin/blogs/${item._id}/edit`, { replace: true });
      } catch (err) {
        setNotice({ type: "error", message: err?.response?.data?.message || err?.message || "Failed to save post." });
      } finally {
        setSaving(false);
      }
    },
    [title, content, excerpt, published, effectiveSlug, isNew, keptUrls, newFiles, featuredFile, featuredUrl, savedPost, postId, saving, setLocation],
  );

  // Ctrl/Cmd + S saves.
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        save();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [save]);

  const leave = () => {
    if (dirty && !window.confirm("You have unsaved changes. Leave without saving?")) return;
    setLocation("/admin/blogs");
  };

  const livePath = savedPost?.slug ? `/blog/${savedPost.slug}` : "";
  const isLive = savedPost && savedPost.published !== false;

  if (loading || loadError) {
    return (
      <AdminShell testId="page-admin-blog-editor" title={isNew ? "New post" : "Edit post"}>
        {loadError ? (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {loadError}{" "}
            <Link href="/admin/blogs" className="font-medium underline">
              Back to posts
            </Link>
          </div>
        ) : (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading post…
          </div>
        )}
      </AdminShell>
    );
  }

  return (
    <AdminShell testId="page-admin-blog-editor" sectionBare>
      {/* Own scroll area (cancels the shell padding) so the top bar and editor toolbar stay pinned. */}
      <div className="relative -m-6 h-screen overflow-y-auto sm:-m-8" data-testid="blog-editor-scroll">
      {/* Top bar */}
      <div className="sticky top-0 z-30 flex min-h-[68px] flex-wrap items-center gap-3 border-b border-border/60 bg-background/95 px-6 py-3 shadow-[0_1px_8px_rgba(15,23,42,0.04)] backdrop-blur sm:px-8">
        <button
          type="button"
          onClick={leave}
          data-testid="button-blog-editor-back"
          className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> All posts
        </button>
        <span className="text-sm text-muted-foreground">/</span>
        <span className="text-sm font-semibold text-foreground">{isNew ? "New post" : "Edit post"}</span>
        <span
          className={cn(
            "rounded-md px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide",
            isNew ? "bg-slate-100 text-slate-600" : isLive ? "bg-green-100 text-green-800" : "bg-amber-100 text-amber-800",
          )}
        >
          {isNew ? "Unsaved" : isLive ? "Published" : "Draft"}
        </span>
        <span className="text-xs text-muted-foreground" data-testid="text-blog-editor-savestate">
          {saving ? "Saving…" : dirty ? "Unsaved changes" : savedPost ? "All changes saved" : ""}
        </span>

        <div className="ml-auto flex items-center gap-2">
          <input
            ref={importInputRef}
            type="file"
            accept={IMPORT_ACCEPT}
            className="sr-only"
            data-testid="input-blog-editor-import"
            onChange={(e) => {
              applyImport(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            data-testid="button-blog-editor-import"
            disabled={importing}
            onClick={() => importInputRef.current?.click()}
            title="Fill this post from a Word, Markdown, text or HTML file"
            className="inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
          >
            {importing ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileUp className="h-4 w-4" />} Import
          </button>
          <button
            type="button"
            data-testid="button-blog-editor-preview"
            onClick={openPreview}
            title="See the post as it will look on the website"
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border/70 bg-background px-3.5 text-sm font-medium text-foreground hover:bg-muted"
          >
            <Eye className="h-4 w-4" /> Preview
          </button>
          {isLive && livePath ? (
            <a
              href={livePath}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <ExternalLink className="h-4 w-4" /> Live
            </a>
          ) : null}
          <button
            type="button"
            data-testid="button-blog-editor-save-draft"
            disabled={!canSave}
            onClick={() => save(false)}
            className="inline-flex h-10 items-center rounded-xl border border-border/70 bg-secondary px-4 text-sm font-medium text-secondary-foreground hover:bg-secondary/80 disabled:opacity-50"
          >
            {isLive ? "Unpublish" : "Save draft"}
          </button>
          <button
            type="button"
            data-testid="button-blog-editor-publish"
            disabled={!canSave}
            onClick={() => save(true)}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-primary px-5 text-sm font-medium text-primary-foreground shadow-sm hover:bg-primary/90 disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
            {isLive ? "Update" : "Publish"}
          </button>
        </div>
      </div>

      {notice.message ? (
        <div
          role="status"
          className={cn(
            "mx-6 mt-6 rounded-xl border px-4 py-3 text-sm sm:mx-8",
            notice.type === "success" ? "border-green-200 bg-green-50 text-green-700" : "border-red-200 bg-red-50 text-red-700",
          )}
        >
          {notice.message}
        </div>
      ) : null}

      <div className="grid gap-8 px-6 pb-16 pt-8 sm:px-8 sm:pt-10 xl:grid-cols-[minmax(0,1fr)_340px] xl:items-start">
        {/* Writing area */}
        <div className="min-w-0 space-y-4">
          {isNew && !title.trim() && !content.trim() ? (
            <div
              role="button"
              tabIndex={0}
              data-testid="dropzone-blog-editor-import"
              onClick={() => importInputRef.current?.click()}
              onKeyDown={(e) => e.key === "Enter" && importInputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setImportDrop(true);
              }}
              onDragLeave={() => setImportDrop(false)}
              onDrop={(e) => {
                e.preventDefault();
                setImportDrop(false);
                applyImport(e.dataTransfer?.files?.[0]);
              }}
              className={cn(
                "flex cursor-pointer items-center gap-4 rounded-2xl border-2 border-dashed p-4 transition-colors",
                importDrop ? "border-primary bg-primary/5" : "border-border/70 bg-muted/20 hover:border-primary/40 hover:bg-muted/40",
              )}
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                {importing ? <Loader2 className="h-5 w-5 animate-spin" /> : <FileText className="h-5 w-5" />}
              </span>
              <span className="min-w-0 text-sm">
                <span className="block font-medium text-foreground">Already written it? Import a file</span>
                <span className="block text-muted-foreground">
                  Drop a Word (.docx), Markdown, text or HTML file. Title, headings, formatting and pictures are filled in for you.
                </span>
              </span>
            </div>
          ) : null}
          <textarea
            ref={titleRef}
            data-testid="input-blog-editor-title"
            value={title}
            rows={1}
            onChange={(e) => {
              setTitle(e.target.value.replace(/\n/g, " "));
              markDirty();
            }}
            placeholder="Post title"
            className="w-full resize-none overflow-hidden bg-transparent text-3xl font-semibold leading-tight tracking-tight text-foreground outline-none placeholder:text-muted-foreground/50 sm:text-4xl"
          />
          <RichTextEditor
            value={content}
            onChange={(html) => {
              setContent(html);
              markDirty();
            }}
          />
          <p className="text-xs text-muted-foreground">About {readingMinutes(content)} min read · Ctrl+S to save</p>
        </div>

        {/* Settings sidebar */}
        <aside className="space-y-5">
          <Card title="Visibility">
            <label className="flex cursor-pointer items-start gap-3">
              <span className="relative mt-0.5 inline-flex">
                <input
                  type="checkbox"
                  data-testid="input-blog-editor-published"
                  className="peer sr-only"
                  checked={published}
                  onChange={(e) => {
                    setPublished(e.target.checked);
                    markDirty();
                  }}
                />
                <span className="h-6 w-11 rounded-full bg-slate-300 transition-colors peer-checked:bg-primary peer-focus-visible:ring-4 peer-focus-visible:ring-primary/20" />
                <span className="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5" />
              </span>
              <span className="text-sm">
                <span className="font-medium text-foreground">{published ? "Public" : "Draft"}</span>
                <span className="block text-xs text-muted-foreground">
                  {published ? "Visible on the website at /blog." : "Hidden from the website until published."}
                </span>
              </span>
            </label>
          </Card>

          <Card title="URL">
            <div className="flex items-center rounded-xl border border-border/70 bg-background text-sm focus-within:border-primary/50 focus-within:ring-4 focus-within:ring-primary/10">
              <span className="pl-3 text-muted-foreground">/blog/</span>
              <input
                data-testid="input-blog-editor-slug"
                value={slugTouched ? slug : effectiveSlug}
                onChange={(e) => {
                  setSlug(e.target.value);
                  setSlugTouched(true);
                  markDirty();
                }}
                onBlur={() => setSlug((v) => toSlug(v))}
                placeholder="post-url"
                className="h-10 w-full min-w-0 bg-transparent pr-3 outline-none"
              />
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              {isNew ? "Filled in from the title. You can change it." : "Changing this breaks links that were already shared."}
            </p>
            {isLive && livePath ? (
              <a
                href={livePath}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                Open live post <ExternalLink className="h-3 w-3" />
              </a>
            ) : null}
          </Card>

          <Card title="Featured image">
            <input
              ref={featuredInputRef}
              type="file"
              accept="image/jpeg,image/png"
              className="sr-only"
              data-testid="input-blog-editor-featured"
              onChange={(e) => {
                pickFeatured(e.target.files);
                e.target.value = "";
              }}
            />
            {featuredSrc ? (
              <div className="group relative overflow-hidden rounded-xl border border-border/60 bg-muted">
                <img src={featuredSrc} alt="" className="aspect-[16/9] w-full object-cover" data-testid="img-blog-editor-featured" />
                {featuredFile ? (
                  <span className="absolute left-2 top-2 rounded bg-white/90 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-700">
                    New · uploads on save
                  </span>
                ) : null}
                <div className="absolute inset-x-0 bottom-0 flex justify-end gap-2 bg-gradient-to-t from-black/60 to-transparent p-2 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                  <button
                    type="button"
                    onClick={() => featuredInputRef.current?.click()}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white/95 px-2.5 text-xs font-medium text-slate-800 hover:bg-white"
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Replace
                  </button>
                  <button
                    type="button"
                    onClick={removeFeatured}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white/95 px-2.5 text-xs font-medium text-red-600 hover:bg-white"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Remove
                  </button>
                </div>
              </div>
            ) : (
              <div
                role="button"
                tabIndex={0}
                data-testid="dropzone-blog-editor-featured"
                onClick={() => featuredInputRef.current?.click()}
                onKeyDown={(e) => e.key === "Enter" && featuredInputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setFeaturedDrop(true);
                }}
                onDragLeave={() => setFeaturedDrop(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setFeaturedDrop(false);
                  pickFeatured(e.dataTransfer?.files);
                }}
                className={cn(
                  "flex aspect-[16/9] cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed text-center transition-colors",
                  featuredDrop ? "border-primary bg-primary/5" : "border-border/70 bg-muted/30 hover:border-primary/50 hover:bg-muted/50",
                )}
              >
                <ImageIcon className="mb-1.5 h-8 w-8 text-muted-foreground" aria-hidden />
                <span className="text-sm font-medium text-foreground">Set featured image</span>
                <span className="mt-0.5 text-[11px] text-muted-foreground">Drop or click · JPEG/PNG up to 5 MB</span>
              </div>
            )}
            <p className="mt-2 text-xs text-muted-foreground">
              Shown on the blog list, at the top of the post and when the link is shared. Wide images (16:9, at least
              1600px) look best.
              {!featuredSrc && keptUrls.length ? " Until you set one, the first gallery image is used." : ""}
            </p>
          </Card>

          <Card title="Summary">
            <textarea
              data-testid="input-blog-editor-excerpt"
              value={excerpt}
              maxLength={300}
              rows={4}
              onChange={(e) => {
                setExcerpt(e.target.value);
                markDirty();
              }}
              placeholder="One or two sentences shown on the blog list and in Google results."
              className={cn(inputClass, "py-2")}
            />
            <p className="mt-1 text-right text-xs text-muted-foreground">{excerpt.length}/300</p>
          </Card>

          <Card title={`Gallery (${totalImages}/${MAX_IMAGES})`}>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png"
              multiple
              className="sr-only"
              onChange={(e) => {
                addFiles(e.target.files);
                e.target.value = "";
              }}
            />
            <div
              role="button"
              tabIndex={0}
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(e) => e.key === "Enter" && fileInputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDropActive(true);
              }}
              onDragLeave={() => setDropActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDropActive(false);
                addFiles(e.dataTransfer?.files);
              }}
              className={cn(
                "flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-3 py-6 text-center transition-colors",
                dropActive ? "border-primary bg-primary/5" : "border-border/70 bg-muted/30 hover:border-primary/50 hover:bg-muted/50",
              )}
            >
              <ImagePlus className="mb-1 h-7 w-7 text-muted-foreground" aria-hidden />
              <span className="text-xs font-medium text-foreground">Drop images or click to browse</span>
              <span className="mt-0.5 text-[11px] text-muted-foreground">Shown below the post · JPEG/PNG up to 5 MB each</span>
            </div>

            {totalImages ? (
              <ul className="mt-3 grid grid-cols-3 gap-2">
                {keptUrls.map((url, i) => (
                  <li key={url} className="group relative aspect-square overflow-hidden rounded-lg border border-border/60 bg-muted/40">
                    <img src={toPublicUrl(url)} alt="" className="h-full w-full object-cover" />
                    <button
                      type="button"
                      onClick={() => {
                        setKeptUrls((prev) => prev.filter((_, j) => j !== i));
                        markDirty();
                      }}
                      aria-label="Remove image"
                      className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
                {newPreviews.map((p, i) => (
                  <li key={p.url} className="relative aspect-square overflow-hidden rounded-lg border border-dashed border-primary/50 bg-muted/40">
                    <img src={p.url} alt="" className="h-full w-full object-cover opacity-90" />
                    <span className="absolute left-1 top-1 rounded bg-white/90 px-1 text-[9px] font-semibold uppercase text-slate-700">
                      New
                    </span>
                    <button
                      type="button"
                      onClick={() => setNewFiles((prev) => prev.filter((_, j) => j !== i))}
                      aria-label="Remove new image"
                      className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            {newFiles.length ? (
              <p className="mt-2 text-[11px] text-muted-foreground">New images upload when you save.</p>
            ) : null}
          </Card>
        </aside>
      </div>
      </div>
      {previewOpen ? (
        <div className="fixed inset-0 z-[90] flex flex-col bg-slate-900/80 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Post preview">
          <div className="flex flex-wrap items-center gap-3 border-b border-white/10 bg-slate-900 px-4 py-2.5 text-white">
            <span className="inline-flex items-center gap-2 text-sm font-semibold">
              <Eye className="h-4 w-4" /> Preview
            </span>
            <span className="hidden text-xs text-white/60 sm:inline">Updates as you edit · not published</span>
            <div className="mx-auto inline-flex rounded-lg bg-white/10 p-0.5" role="tablist" aria-label="Device size">
              {PREVIEW_DEVICES.map((d) => {
                const Icon = d.icon;
                return (
                  <button
                    key={d.id}
                    type="button"
                    role="tab"
                    aria-selected={previewDevice === d.id}
                    data-testid={`button-preview-${d.id}`}
                    onClick={() => setPreviewDevice(d.id)}
                    className={cn(
                      "inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors",
                      previewDevice === d.id ? "bg-white text-slate-900" : "text-white/75 hover:text-white",
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" /> {d.label}
                  </button>
                );
              })}
            </div>
            <a
              href={PREVIEW_PATH}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-white/80 hover:bg-white/10 hover:text-white"
            >
              <ExternalLink className="h-3.5 w-3.5" /> New tab
            </a>
            <button
              type="button"
              data-testid="button-preview-close"
              onClick={() => setPreviewOpen(false)}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-white/10 px-3 text-xs font-medium hover:bg-white/20"
            >
              <X className="h-3.5 w-3.5" /> Close
            </button>
          </div>
          <div className="flex flex-1 justify-center overflow-hidden p-3 sm:p-5">
            <iframe
              ref={previewFrameRef}
              title="Post preview"
              src={PREVIEW_PATH}
              data-testid="frame-blog-preview"
              style={{ width: PREVIEW_DEVICES.find((d) => d.id === previewDevice)?.width }}
              className="h-full max-w-full rounded-xl border border-white/10 bg-white shadow-2xl transition-[width] duration-300"
            />
          </div>
        </div>
      ) : null}
    </AdminShell>
  );
}
