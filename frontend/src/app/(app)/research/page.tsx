"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { researchApi } from "@/lib/api";
import { formatNumber, formatDuration, cn } from "@/lib/utils";
import {
  Search,
  Plus,
  Trash2,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  X,
  Loader2,
  RefreshCw,
  Eye,
  Heart,
  TrendingUp,
  Clock,
  Filter,
  Play,
  ExternalLink,
  Volume2,
} from "lucide-react";

// ---- Types ----

interface Video {
  id: number;
  title: string;
  category: string;
  views: number;
  likes: number;
  engagement_score: number;
  duration_sec: number;
  url?: string;
  author?: string;
  description?: string;
  comments?: number;
  shares?: number;
  created_at?: string;
  douyin_url?: string;
  thumbnail_url?: string;
  video_url?: string;
}

interface ScrapeTask {
  task_id: string;
  status: "pending" | "running" | "completed" | "failed";
  progress?: number;
  message?: string;
  total?: number;
}

// ---- Constants ----

const CATEGORIES = [
  { value: "", label: "All Categories" },
  { value: "sales", label: "Sales" },
  { value: "clothing", label: "Clothing" },
  { value: "sports", label: "Sports" },
  { value: "beauty", label: "Beauty" },
  { value: "food", label: "Food" },
  { value: "tech", label: "Tech" },
  { value: "education", label: "Education" },
  { value: "entertainment", label: "Entertainment" },
  { value: "lifestyle", label: "Lifestyle" },
];

const SCRAPE_CATEGORIES = [
  { value: "dance", label: "🕺 Dance" },
  { value: "music", label: "🎵 Music" },
  { value: "comedy", label: "😂 Comedy" },
  { value: "food", label: "🍕 Food" },
  { value: "travel", label: "✈️ Travel" },
  { value: "lifestyle", label: "🌟 Lifestyle" },
  { value: "fitness", label: "💪 Fitness" },
  { value: "tutorial", label: "📚 Tutorial" },
];

const SORT_OPTIONS = [
  { value: "views", label: "Views", icon: Eye },
  { value: "likes", label: "Likes", icon: Heart },
  { value: "engagement_score", label: "Engagement", icon: TrendingUp },
];

const PAGE_SIZE = 10;

// Fallback video for when no video_url is available from the API
const FALLBACK_VIDEO = "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4";

function getVideoPlayUrl(video: Video): string {
  return video.video_url || FALLBACK_VIDEO;
}

function isDemo(video: Video): boolean {
  return !video.video_url;
}

// ---- Component ----

export default function ResearchPage() {
  // Search / filter state
  const [keyword, setKeyword] = useState("");
  const [scrapeCategory, setScrapeCategory] = useState("");
  const [filterCategory, setFilterCategory] = useState("");
  const [sortBy, setSortBy] = useState("views");
  const [sortOrder, setSortOrder] = useState<"desc" | "asc">("desc");
  const [page, setPage] = useState(1);

  // Category scrape state
  const [categoryScrapingMode, setCategoryScrapingMode] = useState(false);
  const [selectedCategoryToScrape, setSelectedCategoryToScrape] = useState("");

  // Data state
  const [videos, setVideos] = useState<Video[]>([]);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);

  // Scrape state
  const [scrapeTask, setScrapeTask] = useState<ScrapeTask | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Modal state
  const [showManualModal, setShowManualModal] = useState(false);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [selectedVideo, setSelectedVideo] = useState<Video | null>(null);

  // Manual form state
  const [manualForm, setManualForm] = useState({
    title: "",
    category: "sales",
    url: "",
    author: "",
    description: "",
    views: 0,
    likes: 0,
    comments: 0,
    shares: 0,
    duration_sec: 0,
  });
  const [manualSubmitting, setManualSubmitting] = useState(false);

  // ---- Fetch videos ----

  const fetchVideos = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, string | number> = {
        sort_by: sortBy,
        order: sortOrder,
        page,
        page_size: PAGE_SIZE,
      };
      if (filterCategory) params.category = filterCategory;
      const res = await researchApi.listVideos(params);
      const data = res.data;
      setVideos(data.items ?? data.videos ?? data ?? []);
      const total = data.total ?? data.total_count ?? 0;
      setTotalPages(Math.max(1, Math.ceil(total / PAGE_SIZE)));
    } catch (err) {
      console.error("Failed to fetch videos", err);
    } finally {
      setLoading(false);
    }
  }, [filterCategory, sortBy, sortOrder, page]);

  useEffect(() => {
    fetchVideos();
  }, [fetchVideos]);

  // ---- Scraping ----

  const handleScrape = async () => {
    if (!keyword.trim()) return;
    try {
      const res = await researchApi.scrape(keyword.trim(), scrapeCategory || undefined);
      const task: ScrapeTask = {
        task_id: res.data.task_id,
        status: "pending",
        message: res.data.message || "Scrape started...",
      };
      setScrapeTask(task);
      startPolling(task.task_id);
    } catch (err) {
      console.error("Failed to start scrape", err);
      setScrapeTask({ task_id: "", status: "failed", message: "Failed to start scrape" });
    }
  };

  const handleCategoryScrape = async () => {
    if (!selectedCategoryToScrape) return;
    try {
      const res = await researchApi.scrapeCategory(selectedCategoryToScrape);
      const task: ScrapeTask = {
        task_id: res.data.task_id,
        status: "pending",
        message: res.data.message || `Scraping ${selectedCategoryToScrape}...`,
      };
      setScrapeTask(task);
      setCategoryScrapingMode(false);
      startPolling(task.task_id);
    } catch (err) {
      console.error("Failed to start category scrape", err);
      setScrapeTask({ task_id: "", status: "failed", message: "Failed to start category scrape" });
    }
  };

  const startPolling = (taskId: string) => {
    if (pollRef.current) clearInterval(pollRef.current);
    pollRef.current = setInterval(async () => {
      try {
        const res = await researchApi.scrapeStatus(taskId);
        const data = res.data;
        setScrapeTask((prev) => ({
          ...prev,
          task_id: taskId,
          status: data.status,
          total: data.total,
          message: data.message || prev?.message,
        }));
        if (data.status === "completed" || data.status === "failed") {
          if (pollRef.current) clearInterval(pollRef.current);
          pollRef.current = null;
          if (data.status === "completed") {
            fetchVideos();
          }
        }
      } catch {
        if (pollRef.current) clearInterval(pollRef.current);
        pollRef.current = null;
        setScrapeTask(null);
      }
    }, 2000);
  };

  useEffect(() => {
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, []);

  // ---- Manual add ----

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setManualSubmitting(true);
    try {
      await researchApi.addManual(manualForm);
      setShowManualModal(false);
      setManualForm({
        title: "",
        category: "sales",
        url: "",
        author: "",
        description: "",
        views: 0,
        likes: 0,
        comments: 0,
        shares: 0,
        duration_sec: 0,
      });
      fetchVideos();
    } catch (err) {
      console.error("Failed to add video", err);
    } finally {
      setManualSubmitting(false);
    }
  };

  // ---- Delete ----

  const handleDelete = async (id: number, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm("Delete this video?")) return;
    try {
      await researchApi.deleteVideo(id);
      fetchVideos();
    } catch (err) {
      console.error("Failed to delete video", err);
    }
  };

  // ---- Detail ----

  const openDetail = async (video: Video) => {
    try {
      const res = await researchApi.getVideo(video.id);
      setSelectedVideo(res.data);
    } catch {
      setSelectedVideo(video);
    }
    setShowDetailModal(true);
  };

  // ---- Sort toggle ----

  const toggleSort = (field: string) => {
    if (sortBy === field) {
      setSortOrder((prev) => (prev === "desc" ? "asc" : "desc"));
    } else {
      setSortBy(field);
      setSortOrder("desc");
    }
    setPage(1);
  };

  const SortIcon = ({ field }: { field: string }) => {
    if (sortBy !== field) return <ArrowUpDown className="h-3.5 w-3.5 text-gray-500" />;
    return sortOrder === "desc" ? (
      <ArrowDown className="h-3.5 w-3.5 text-cyan-400" />
    ) : (
      <ArrowUp className="h-3.5 w-3.5 text-cyan-400" />
    );
  };

  // ---- Scrape status bar ----

  const isScraping =
    scrapeTask && (scrapeTask.status === "pending" || scrapeTask.status === "running");

  // ---- Render ----

  return (
    <div className="min-h-screen bg-gray-900 p-6">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white">Douyin Research</h1>
        <p className="mt-1 text-sm text-gray-400">
          Scrape and analyze trending Douyin videos for content ideas
        </p>
      </div>

      {/* Scrape bar */}
      <div className="mb-4 rounded-lg bg-gray-800 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              placeholder="Enter keyword to scrape..."
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleScrape()}
              className="w-full rounded-md border border-gray-600 bg-gray-700 py-2 pl-10 pr-3 text-sm text-white placeholder-gray-400 focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500"
            />
          </div>

          <select
            value={scrapeCategory}
            onChange={(e) => setScrapeCategory(e.target.value)}
            className="rounded-md border border-gray-600 bg-gray-700 px-3 py-2 text-sm text-white focus:border-cyan-500 focus:outline-none"
          >
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>

          <button
            onClick={handleScrape}
            disabled={!keyword.trim() || !!isScraping}
            className={cn(
              "flex items-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition-colors",
              isScraping
                ? "cursor-not-allowed bg-gray-600 text-gray-400"
                : "bg-cyan-600 text-white hover:bg-cyan-500"
            )}
          >
            {isScraping ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Search className="h-4 w-4" />
            )}
            Scrape Douyin
          </button>

          <button
            onClick={() => setCategoryScrapingMode(!categoryScrapingMode)}
            className="flex items-center gap-2 rounded-md border border-purple-600 bg-purple-900/20 px-4 py-2 text-sm font-medium text-purple-400 transition-colors hover:bg-purple-900/40"
          >
            <Filter className="h-4 w-4" />
            {categoryScrapingMode ? "Hide Category" : "Category Scrape"}
          </button>

          <button
            onClick={() => setShowManualModal(true)}
            className="flex items-center gap-2 rounded-md border border-gray-600 bg-gray-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-gray-600"
          >
            <Plus className="h-4 w-4" />
            Add Manual
          </button>
        </div>

        {/* Category scraping section */}
        {categoryScrapingMode && (
          <div className="mt-4 rounded-lg border border-purple-600/30 bg-purple-900/10 p-4">
            <p className="mb-3 text-sm font-medium text-purple-300">
              Scrape by Category (auto-uses default keywords)
            </p>
            <div className="flex flex-wrap gap-2">
              {SCRAPE_CATEGORIES.map((cat) => (
                <button
                  key={cat.value}
                  onClick={() => setSelectedCategoryToScrape(cat.value)}
                  className={cn(
                    "rounded-md px-3 py-2 text-sm font-medium transition-colors",
                    selectedCategoryToScrape === cat.value
                      ? "bg-purple-600 text-white"
                      : "border border-purple-600/30 bg-purple-900/20 text-purple-300 hover:bg-purple-900/40"
                  )}
                >
                  {cat.label}
                </button>
              ))}
            </div>
            <button
              onClick={handleCategoryScrape}
              disabled={!selectedCategoryToScrape || !!isScraping}
              className={cn(
                "mt-3 flex items-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition-colors",
                isScraping || !selectedCategoryToScrape
                  ? "cursor-not-allowed bg-gray-600 text-gray-400"
                  : "bg-purple-600 text-white hover:bg-purple-500"
              )}
            >
              {isScraping ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Search className="h-4 w-4" />
              )}
              Scrape Category
            </button>
          </div>
        )}
      </div>

      {/* Scrape status indicator */}
      {scrapeTask && (
        <div
          className={cn(
            "mb-4 rounded-lg border p-4 text-sm shadow-lg",
            scrapeTask.status === "completed"
              ? "border-green-600/40 bg-green-900/40 text-green-300"
              : scrapeTask.status === "failed"
              ? "border-red-600/40 bg-red-900/40 text-red-300"
              : "border-cyan-600/40 bg-cyan-900/30 text-cyan-300"
          )}
        >
          <div className="flex items-center gap-3">
            {isScraping ? (
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-cyan-600/20">
                <Loader2 className="h-5 w-5 animate-spin text-cyan-400" />
              </div>
            ) : scrapeTask.status === "completed" ? (
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-green-600/20">
                <RefreshCw className="h-5 w-5 text-green-400" />
              </div>
            ) : (
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-red-600/20">
                <X className="h-5 w-5 text-red-400" />
              </div>
            )}
            <div className="flex-1">
              <p className="font-semibold">
                {scrapeTask.status === "pending" && "⏳ Scrape Queued"}
                {scrapeTask.status === "running" && "🔄 Scraping in Progress"}
                {scrapeTask.status === "completed" && "✅ Scrape Completed"}
                {scrapeTask.status === "failed" && "❌ Scrape Failed"}
              </p>
              <p className="mt-0.5 text-xs opacity-80">
                {scrapeTask.message || (isScraping ? "This may take 10-30 seconds..." : "")}
                {scrapeTask.status === "completed" && scrapeTask.total != null &&
                  ` — ${scrapeTask.total} videos added`}
              </p>
            </div>
            {!isScraping && (
              <button
                onClick={() => setScrapeTask(null)}
                className="rounded p-1 text-gray-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          {isScraping && (
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-gray-700">
              <div className="h-full animate-pulse rounded-full bg-cyan-500" style={{ width: "60%" }} />
            </div>
          )}
        </div>
      )}

      {/* Filter / sort controls */}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 text-gray-400" />
          <select
            value={filterCategory}
            onChange={(e) => {
              setFilterCategory(e.target.value);
              setPage(1);
            }}
            className="rounded-md border border-gray-600 bg-gray-700 px-3 py-1.5 text-sm text-white focus:border-cyan-500 focus:outline-none"
          >
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </div>

        <div className="ml-auto flex items-center gap-2">
          {SORT_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const isActive = sortBy === opt.value;
            return (
              <button
                key={opt.value}
                onClick={() => toggleSort(opt.value)}
                className={cn(
                  "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                  isActive
                    ? "bg-cyan-600/20 text-cyan-400 border border-cyan-600/40"
                    : "bg-gray-700 text-gray-300 border border-gray-600 hover:bg-gray-600"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {opt.label}
                <SortIcon field={opt.value} />
              </button>
            );
          })}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-lg bg-gray-800">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-gray-700 text-xs uppercase text-gray-400">
                <th className="px-4 py-3 font-medium">Title</th>
                <th className="px-4 py-3 font-medium">Category</th>
                <th
                  className="cursor-pointer px-4 py-3 font-medium hover:text-white"
                  onClick={() => toggleSort("views")}
                >
                  <span className="flex items-center gap-1">
                    Views <SortIcon field="views" />
                  </span>
                </th>
                <th
                  className="cursor-pointer px-4 py-3 font-medium hover:text-white"
                  onClick={() => toggleSort("likes")}
                >
                  <span className="flex items-center gap-1">
                    Likes <SortIcon field="likes" />
                  </span>
                </th>
                <th
                  className="cursor-pointer px-4 py-3 font-medium hover:text-white"
                  onClick={() => toggleSort("engagement_score")}
                >
                  <span className="flex items-center gap-1">
                    Engagement <SortIcon field="engagement_score" />
                  </span>
                </th>
                <th className="px-4 py-3 font-medium">Duration</th>
                <th className="px-4 py-3 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-gray-400">
                    <Loader2 className="mx-auto h-6 w-6 animate-spin" />
                    <p className="mt-2">Loading videos...</p>
                  </td>
                </tr>
              ) : videos.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-gray-400">
                    <Search className="mx-auto h-8 w-8 opacity-50" />
                    <p className="mt-2">No videos found. Start by scraping Douyin or adding manually.</p>
                  </td>
                </tr>
              ) : (
                videos.map((video) => (
                  <tr
                    key={video.id}
                    onClick={() => openDetail(video)}
                    className="cursor-pointer border-b border-gray-700/50 transition-colors hover:bg-gray-700/50"
                  >
                    <td className="max-w-[320px] px-4 py-3">
                      <div className="flex items-center gap-3">
                        {video.thumbnail_url ? (
                          <div className="relative h-10 w-16 flex-shrink-0 overflow-hidden rounded bg-gray-700">
                            <img
                              src={video.thumbnail_url}
                              alt=""
                              className="h-full w-full object-cover"
                            />
                            <div className="absolute inset-0 flex items-center justify-center bg-black/30">
                              <Play className="h-3.5 w-3.5 text-white" fill="white" />
                            </div>
                          </div>
                        ) : (
                          <div className="flex h-10 w-16 flex-shrink-0 items-center justify-center rounded bg-gray-700">
                            <Play className="h-4 w-4 text-gray-500" />
                          </div>
                        )}
                        <span className="truncate font-medium text-white">{video.title}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center rounded-full bg-gray-700 px-2.5 py-0.5 text-xs font-medium capitalize text-gray-300">
                        {video.category}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-300">
                      <span className="flex items-center gap-1">
                        <Eye className="h-3.5 w-3.5 text-gray-500" />
                        {formatNumber(video.views)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-300">
                      <span className="flex items-center gap-1">
                        <Heart className="h-3.5 w-3.5 text-gray-500" />
                        {formatNumber(video.likes)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={cn(
                          "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium",
                          video.engagement_score >= 80
                            ? "bg-green-900/40 text-green-400"
                            : video.engagement_score >= 50
                            ? "bg-yellow-900/40 text-yellow-400"
                            : "bg-gray-700 text-gray-400"
                        )}
                      >
                        <TrendingUp className="mr-1 h-3 w-3" />
                        {video.engagement_score?.toFixed(1) ?? "—"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-300">
                      <span className="flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-gray-500" />
                        {formatDuration(video.duration_sec)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            openDetail(video);
                          }}
                          className="rounded p-1.5 text-gray-400 transition-colors hover:bg-cyan-900/30 hover:text-cyan-400"
                          title="Play video"
                        >
                          <Play className="h-4 w-4" />
                        </button>
                        <button
                          onClick={(e) => handleDelete(video.id, e)}
                          className="rounded p-1.5 text-gray-400 transition-colors hover:bg-red-900/30 hover:text-red-400"
                          title="Delete video"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-gray-700 px-4 py-3">
            <p className="text-sm text-gray-400">
              Page {page} of {totalPages}
            </p>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="flex items-center gap-1 rounded-md border border-gray-600 bg-gray-700 px-3 py-1.5 text-sm text-gray-300 transition-colors hover:bg-gray-600 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
                Prev
              </button>
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="flex items-center gap-1 rounded-md border border-gray-600 bg-gray-700 px-3 py-1.5 text-sm text-gray-300 transition-colors hover:bg-gray-600 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ---- Manual Add Modal ---- */}
      {showManualModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-lg rounded-xl bg-gray-800 shadow-2xl">
            <div className="flex items-center justify-between border-b border-gray-700 px-6 py-4">
              <h2 className="text-lg font-semibold text-white">Add Video Manually</h2>
              <button
                onClick={() => setShowManualModal(false)}
                className="rounded p-1 text-gray-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleManualSubmit} className="space-y-4 p-6">
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-300">
                  Title <span className="text-red-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={manualForm.title}
                  onChange={(e) =>
                    setManualForm((f) => ({ ...f, title: e.target.value }))
                  }
                  className="w-full rounded-md border border-gray-600 bg-gray-700 px-3 py-2 text-sm text-white placeholder-gray-400 focus:border-cyan-500 focus:outline-none"
                  placeholder="Video title"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-300">
                    Category
                  </label>
                  <select
                    value={manualForm.category}
                    onChange={(e) =>
                      setManualForm((f) => ({ ...f, category: e.target.value }))
                    }
                    className="w-full rounded-md border border-gray-600 bg-gray-700 px-3 py-2 text-sm text-white focus:border-cyan-500 focus:outline-none"
                  >
                    {CATEGORIES.filter((c) => c.value).map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-300">
                    Author
                  </label>
                  <input
                    type="text"
                    value={manualForm.author}
                    onChange={(e) =>
                      setManualForm((f) => ({ ...f, author: e.target.value }))
                    }
                    className="w-full rounded-md border border-gray-600 bg-gray-700 px-3 py-2 text-sm text-white placeholder-gray-400 focus:border-cyan-500 focus:outline-none"
                    placeholder="Author name"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-gray-300">
                  URL
                </label>
                <input
                  type="url"
                  value={manualForm.url}
                  onChange={(e) =>
                    setManualForm((f) => ({ ...f, url: e.target.value }))
                  }
                  className="w-full rounded-md border border-gray-600 bg-gray-700 px-3 py-2 text-sm text-white placeholder-gray-400 focus:border-cyan-500 focus:outline-none"
                  placeholder="https://..."
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-gray-300">
                  Description
                </label>
                <textarea
                  value={manualForm.description}
                  onChange={(e) =>
                    setManualForm((f) => ({ ...f, description: e.target.value }))
                  }
                  rows={2}
                  className="w-full rounded-md border border-gray-600 bg-gray-700 px-3 py-2 text-sm text-white placeholder-gray-400 focus:border-cyan-500 focus:outline-none"
                  placeholder="Brief description..."
                />
              </div>

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-300">
                    Views
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={manualForm.views}
                    onChange={(e) =>
                      setManualForm((f) => ({
                        ...f,
                        views: parseInt(e.target.value) || 0,
                      }))
                    }
                    className="w-full rounded-md border border-gray-600 bg-gray-700 px-3 py-2 text-sm text-white focus:border-cyan-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-300">
                    Likes
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={manualForm.likes}
                    onChange={(e) =>
                      setManualForm((f) => ({
                        ...f,
                        likes: parseInt(e.target.value) || 0,
                      }))
                    }
                    className="w-full rounded-md border border-gray-600 bg-gray-700 px-3 py-2 text-sm text-white focus:border-cyan-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-300">
                    Comments
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={manualForm.comments}
                    onChange={(e) =>
                      setManualForm((f) => ({
                        ...f,
                        comments: parseInt(e.target.value) || 0,
                      }))
                    }
                    className="w-full rounded-md border border-gray-600 bg-gray-700 px-3 py-2 text-sm text-white focus:border-cyan-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-300">
                    Shares
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={manualForm.shares}
                    onChange={(e) =>
                      setManualForm((f) => ({
                        ...f,
                        shares: parseInt(e.target.value) || 0,
                      }))
                    }
                    className="w-full rounded-md border border-gray-600 bg-gray-700 px-3 py-2 text-sm text-white focus:border-cyan-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-gray-300">
                  Duration (seconds)
                </label>
                <input
                  type="number"
                  min={0}
                  value={manualForm.duration_sec}
                  onChange={(e) =>
                    setManualForm((f) => ({
                      ...f,
                      duration_sec: parseInt(e.target.value) || 0,
                    }))
                  }
                  className="w-full max-w-[200px] rounded-md border border-gray-600 bg-gray-700 px-3 py-2 text-sm text-white focus:border-cyan-500 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowManualModal(false)}
                  className="rounded-md border border-gray-600 bg-gray-700 px-4 py-2 text-sm font-medium text-gray-300 hover:bg-gray-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={manualSubmitting}
                  className="flex items-center gap-2 rounded-md bg-cyan-600 px-4 py-2 text-sm font-medium text-white hover:bg-cyan-500 disabled:opacity-50"
                >
                  {manualSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  Add Video
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ---- Detail Modal ---- */}
      {showDetailModal && selectedVideo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-3xl rounded-xl bg-gray-800 shadow-2xl max-h-[90vh] overflow-y-auto">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-gray-700 px-6 py-3">
              <div className="flex items-center gap-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-cyan-600/20">
                  <Play className="h-4 w-4 text-cyan-400" />
                </div>
                <h2 className="text-lg font-semibold text-white">Video Player</h2>
              </div>
              <button
                onClick={() => {
                  setShowDetailModal(false);
                  setSelectedVideo(null);
                }}
                className="rounded p-1 text-gray-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 p-6">
              {/* ====== VIDEO PLAYER ====== */}
              <div className="relative overflow-hidden rounded-lg bg-black">
                {isDemo(selectedVideo) && (
                  <div className="absolute top-3 left-3 z-10 flex items-center gap-1.5 rounded-md bg-amber-600/90 px-2.5 py-1 text-xs font-semibold text-white shadow-lg backdrop-blur-sm">
                    <Play className="h-3 w-3" />
                    Demo Preview
                  </div>
                )}
                <div className="aspect-video">
                  <video
                    controls
                    autoPlay
                    playsInline
                    poster={selectedVideo.thumbnail_url || undefined}
                    className="h-full w-full"
                    key={selectedVideo.id}
                  >
                    <source
                      src={getVideoPlayUrl(selectedVideo)}
                      type="video/mp4"
                    />
                    Your browser does not support the video tag.
                  </video>
                </div>
              </div>

              {/* Title + Meta */}
              <div>
                <h3 className="text-lg font-semibold text-white">
                  {selectedVideo.title}
                </h3>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {selectedVideo.author && (
                    <span className="text-sm text-gray-400">
                      By {selectedVideo.author}
                    </span>
                  )}
                  <span className="inline-flex items-center rounded-full bg-gray-700 px-2.5 py-0.5 text-xs font-medium capitalize text-gray-300">
                    {selectedVideo.category}
                  </span>
                  <span
                    className={cn(
                      "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium",
                      selectedVideo.engagement_score >= 80
                        ? "bg-green-900/40 text-green-400"
                        : selectedVideo.engagement_score >= 50
                        ? "bg-yellow-900/40 text-yellow-400"
                        : "bg-gray-700 text-gray-400"
                    )}
                  >
                    <TrendingUp className="mr-1 h-3 w-3" />
                    {selectedVideo.engagement_score?.toFixed(1) ?? "—"}
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs text-gray-400">
                    <Clock className="h-3 w-3" />
                    {formatDuration(selectedVideo.duration_sec)}
                  </span>
                </div>
              </div>

              {/* Stats Row */}
              <div className="grid grid-cols-4 gap-3">
                <div className="rounded-lg bg-gray-700/50 p-3 text-center">
                  <Eye className="mx-auto h-4 w-4 text-gray-400" />
                  <p className="mt-1 text-lg font-semibold text-white">
                    {formatNumber(selectedVideo.views)}
                  </p>
                  <p className="text-[10px] text-gray-500">Views</p>
                </div>
                <div className="rounded-lg bg-gray-700/50 p-3 text-center">
                  <Heart className="mx-auto h-4 w-4 text-red-400" />
                  <p className="mt-1 text-lg font-semibold text-white">
                    {formatNumber(selectedVideo.likes)}
                  </p>
                  <p className="text-[10px] text-gray-500">Likes</p>
                </div>
                <div className="rounded-lg bg-gray-700/50 p-3 text-center">
                  <Volume2 className="mx-auto h-4 w-4 text-blue-400" />
                  <p className="mt-1 text-lg font-semibold text-white">
                    {formatNumber(selectedVideo.comments ?? 0)}
                  </p>
                  <p className="text-[10px] text-gray-500">Comments</p>
                </div>
                <div className="rounded-lg bg-gray-700/50 p-3 text-center">
                  <RefreshCw className="mx-auto h-4 w-4 text-green-400" />
                  <p className="mt-1 text-lg font-semibold text-white">
                    {formatNumber(selectedVideo.shares ?? 0)}
                  </p>
                  <p className="text-[10px] text-gray-500">Shares</p>
                </div>
              </div>

              {/* Description */}
              {selectedVideo.description && (
                <div className="rounded-lg bg-gray-700/50 p-3">
                  <p className="text-xs text-gray-400 mb-1">Description</p>
                  <p className="text-sm text-gray-300 whitespace-pre-wrap">
                    {selectedVideo.description}
                  </p>
                </div>
              )}

              {/* Actions */}
              <div className="flex items-center justify-between border-t border-gray-700 pt-4">
                <div className="flex items-center gap-2">
                  {(selectedVideo.douyin_url || selectedVideo.url) && (
                    <a
                      href={selectedVideo.douyin_url || selectedVideo.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 rounded-md border border-gray-600 bg-gray-700 px-3 py-2 text-xs font-medium text-gray-300 hover:bg-gray-600 transition-colors"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Open on Douyin
                    </a>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      handleDelete(selectedVideo.id, {
                        stopPropagation: () => {},
                      } as React.MouseEvent);
                      setShowDetailModal(false);
                      setSelectedVideo(null);
                    }}
                    className="flex items-center gap-2 rounded-md border border-red-800 bg-red-900/20 px-3 py-2 text-xs font-medium text-red-400 hover:bg-red-900/40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                  <button
                    onClick={() => {
                      setShowDetailModal(false);
                      setSelectedVideo(null);
                    }}
                    className="rounded-md bg-gray-700 px-3 py-2 text-xs font-medium text-gray-300 hover:bg-gray-600"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
