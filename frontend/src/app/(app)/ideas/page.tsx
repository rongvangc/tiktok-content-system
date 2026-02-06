"use client";

import { useState, useEffect, useCallback } from "react";
import { ideasApi, researchApi } from "@/lib/api";
import { cn, formatDate } from "@/lib/utils";
import {
  Plus,
  Trash2,
  X,
  Loader2,
  CheckCircle2,
  Circle,
  ChevronRight,
  Lightbulb,
  Sparkles,
  FileCheck,
  FileText,
  AlertCircle,
  Check,
  ArrowLeft,
} from "lucide-react";

// ---- Types ----

interface Idea {
  id: number;
  title: string;
  status: "draft" | "approved" | "produced";
  source_video_id?: number | null;
  source_video_title?: string;
  concept_brief?: string;
  hook_description?: string;
  structure_notes?: string;
  visual_style_notes?: string;
  engagement_score?: number;
  transformative_checklist?: TransformativeChecklist;
  created_at?: string;
  updated_at?: string;
}

interface TransformativeChecklist {
  changed_visuals: boolean;
  changed_examples: boolean;
  changed_structure: boolean;
  new_cta: boolean;
  added_original_footage: boolean;
  new_wording: boolean;
}

interface Video {
  id: number;
  title: string;
}

// ---- Constants ----

const TABS = [
  { key: "all", label: "All Ideas", icon: Lightbulb },
  { key: "recommended", label: "Recommended", icon: Sparkles },
  { key: "approved", label: "Approved", icon: FileCheck },
  { key: "draft", label: "Draft", icon: FileText },
] as const;

type TabKey = (typeof TABS)[number]["key"];

const CHECKLIST_ITEMS: { key: keyof TransformativeChecklist; label: string }[] = [
  { key: "changed_visuals", label: "Changed visuals" },
  { key: "changed_examples", label: "Changed examples" },
  { key: "changed_structure", label: "Changed structure" },
  { key: "new_cta", label: "New CTA" },
  { key: "added_original_footage", label: "Added original footage" },
  { key: "new_wording", label: "New wording" },
];

const DEFAULT_CHECKLIST: TransformativeChecklist = {
  changed_visuals: false,
  changed_examples: false,
  changed_structure: false,
  new_cta: false,
  added_original_footage: false,
  new_wording: false,
};

const STATUS_CONFIG = {
  draft: {
    label: "Draft",
    bg: "bg-gray-700",
    text: "text-gray-300",
  },
  approved: {
    label: "Approved",
    bg: "bg-green-900/40",
    text: "text-green-400",
  },
  produced: {
    label: "Produced",
    bg: "bg-cyan-900/40",
    text: "text-cyan-400",
  },
};

// ---- Component ----

export default function IdeasPage() {
  const [activeTab, setActiveTab] = useState<TabKey>("all");
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);

  // Create modal state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createForm, setCreateForm] = useState({
    title: "",
    source_video_id: null as number | null,
    concept_brief: "",
    hook_description: "",
    structure_notes: "",
    visual_style_notes: "",
  });
  const [createSubmitting, setCreateSubmitting] = useState(false);
  const [videos, setVideos] = useState<Video[]>([]);
  const [videosLoading, setVideosLoading] = useState(false);

  // Detail view state
  const [showDetail, setShowDetail] = useState(false);
  const [selectedIdea, setSelectedIdea] = useState<Idea | null>(null);
  const [detailForm, setDetailForm] = useState<{
    title: string;
    status: "draft" | "approved" | "produced";
    concept_brief: string;
    hook_description: string;
    structure_notes: string;
    visual_style_notes: string;
    transformative_checklist: TransformativeChecklist;
  }>({
    title: "",
    status: "draft",
    concept_brief: "",
    hook_description: "",
    structure_notes: "",
    visual_style_notes: "",
    transformative_checklist: { ...DEFAULT_CHECKLIST },
  });
  const [detailSaving, setDetailSaving] = useState(false);
  const [approveError, setApproveError] = useState("");

  const PAGE_SIZE = 12;

  // ---- Fetch ideas ----

  const fetchIdeas = useCallback(async () => {
    setLoading(true);
    try {
      let res;
      if (activeTab === "recommended") {
        res = await ideasApi.getRecommended({ limit: 50 });
        const data = res.data;
        setIdeas(Array.isArray(data) ? data : data.items ?? data.ideas ?? []);
        setHasMore(false);
      } else {
        const params: Record<string, string | number> = {
          page,
          page_size: PAGE_SIZE,
        };
        if (activeTab === "approved") params.status = "approved";
        if (activeTab === "draft") params.status = "draft";
        res = await ideasApi.list(params);
        const data = res.data;
        const items = data.items ?? data.ideas ?? data ?? [];
        setIdeas(items);
        const total = data.total ?? data.total_count ?? items.length;
        setHasMore(page * PAGE_SIZE < total);
      }
    } catch (err) {
      console.error("Failed to fetch ideas", err);
    } finally {
      setLoading(false);
    }
  }, [activeTab, page]);

  useEffect(() => {
    fetchIdeas();
  }, [fetchIdeas]);

  useEffect(() => {
    setPage(1);
  }, [activeTab]);

  // ---- Fetch videos for dropdown ----

  const loadVideos = async () => {
    if (videos.length > 0) return;
    setVideosLoading(true);
    try {
      const res = await researchApi.listVideos({ page_size: 100 });
      const data = res.data;
      const items = data.items ?? data.videos ?? data ?? [];
      setVideos(items.map((v: Video) => ({ id: v.id, title: v.title })));
    } catch {
      // Non-critical
    } finally {
      setVideosLoading(false);
    }
  };

  // ---- Create idea ----

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createForm.title.trim()) return;
    setCreateSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        title: createForm.title,
        concept_brief: createForm.concept_brief,
        hook_description: createForm.hook_description,
        structure_notes: createForm.structure_notes,
        visual_style_notes: createForm.visual_style_notes,
      };
      if (createForm.source_video_id) {
        payload.source_video_id = createForm.source_video_id;
      }
      await ideasApi.create(payload);
      setShowCreateModal(false);
      setCreateForm({
        title: "",
        source_video_id: null,
        concept_brief: "",
        hook_description: "",
        structure_notes: "",
        visual_style_notes: "",
      });
      fetchIdeas();
    } catch (err) {
      console.error("Failed to create idea", err);
    } finally {
      setCreateSubmitting(false);
    }
  };

  // ---- Open detail ----

  const openDetail = async (idea: Idea) => {
    try {
      const res = await ideasApi.get(idea.id);
      const full = res.data;
      setSelectedIdea(full);
      setDetailForm({
        title: full.title ?? "",
        status: full.status ?? "draft",
        concept_brief: full.concept_brief ?? "",
        hook_description: full.hook_description ?? "",
        structure_notes: full.structure_notes ?? "",
        visual_style_notes: full.visual_style_notes ?? "",
        transformative_checklist: full.transformative_checklist
          ? { ...DEFAULT_CHECKLIST, ...full.transformative_checklist }
          : { ...DEFAULT_CHECKLIST },
      });
    } catch {
      setSelectedIdea(idea);
      setDetailForm({
        title: idea.title ?? "",
        status: idea.status ?? "draft",
        concept_brief: idea.concept_brief ?? "",
        hook_description: idea.hook_description ?? "",
        structure_notes: idea.structure_notes ?? "",
        visual_style_notes: idea.visual_style_notes ?? "",
        transformative_checklist: idea.transformative_checklist
          ? { ...DEFAULT_CHECKLIST, ...idea.transformative_checklist }
          : { ...DEFAULT_CHECKLIST },
      });
    }
    setApproveError("");
    setShowDetail(true);
  };

  // ---- Save detail ----

  const handleDetailSave = async () => {
    if (!selectedIdea) return;
    setDetailSaving(true);
    try {
      await ideasApi.update(selectedIdea.id, {
        title: detailForm.title,
        status: detailForm.status,
        concept_brief: detailForm.concept_brief,
        hook_description: detailForm.hook_description,
        structure_notes: detailForm.structure_notes,
        visual_style_notes: detailForm.visual_style_notes,
        transformative_checklist: detailForm.transformative_checklist,
      });
      fetchIdeas();
      setShowDetail(false);
      setSelectedIdea(null);
    } catch (err) {
      console.error("Failed to update idea", err);
    } finally {
      setDetailSaving(false);
    }
  };

  // ---- Approve ----

  const checklistCount = Object.values(
    detailForm.transformative_checklist
  ).filter(Boolean).length;

  const handleApprove = async () => {
    if (checklistCount < 3) {
      setApproveError(
        `At least 3 transformative checklist items must be checked to approve (currently ${checklistCount}/6).`
      );
      return;
    }
    setApproveError("");
    setDetailForm((f) => ({ ...f, status: "approved" }));
    if (!selectedIdea) return;
    setDetailSaving(true);
    try {
      await ideasApi.update(selectedIdea.id, {
        title: detailForm.title,
        status: "approved",
        concept_brief: detailForm.concept_brief,
        hook_description: detailForm.hook_description,
        structure_notes: detailForm.structure_notes,
        visual_style_notes: detailForm.visual_style_notes,
        transformative_checklist: detailForm.transformative_checklist,
      });
      fetchIdeas();
      setShowDetail(false);
      setSelectedIdea(null);
    } catch (err) {
      console.error("Failed to approve idea", err);
    } finally {
      setDetailSaving(false);
    }
  };

  // ---- Delete ----

  const handleDelete = async (id: number, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm("Delete this idea?")) return;
    try {
      await ideasApi.delete(id);
      if (showDetail && selectedIdea?.id === id) {
        setShowDetail(false);
        setSelectedIdea(null);
      }
      fetchIdeas();
    } catch (err) {
      console.error("Failed to delete idea", err);
    }
  };

  // ---- Helpers ----

  const getChecklistCount = (idea: Idea): number => {
    if (!idea.transformative_checklist) return 0;
    return Object.values(idea.transformative_checklist).filter(Boolean).length;
  };

  // ---- Detail View ----

  if (showDetail && selectedIdea) {
    return (
      <div className="min-h-screen bg-gray-900 p-6">
        <button
          onClick={() => {
            setShowDetail(false);
            setSelectedIdea(null);
          }}
          className="mb-4 flex items-center gap-2 text-sm text-gray-400 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Ideas
        </button>

        <div className="mx-auto max-w-3xl space-y-6">
          {/* Title & Status */}
          <div className="rounded-xl bg-gray-800 p-6">
            <div className="mb-4 flex items-start justify-between gap-4">
              <div className="flex-1">
                <label className="mb-1 block text-xs font-medium uppercase text-gray-400">
                  Title
                </label>
                <input
                  type="text"
                  value={detailForm.title}
                  onChange={(e) =>
                    setDetailForm((f) => ({ ...f, title: e.target.value }))
                  }
                  className="w-full rounded-md border border-gray-600 bg-gray-700 px-3 py-2 text-lg font-semibold text-white focus:border-cyan-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium uppercase text-gray-400">
                  Status
                </label>
                <select
                  value={detailForm.status}
                  onChange={(e) =>
                    setDetailForm((f) => ({
                      ...f,
                      status: e.target.value as "draft" | "approved" | "produced",
                    }))
                  }
                  className="rounded-md border border-gray-600 bg-gray-700 px-3 py-2 text-sm text-white focus:border-cyan-500 focus:outline-none"
                >
                  <option value="draft">Draft</option>
                  <option value="approved">Approved</option>
                  <option value="produced">Produced</option>
                </select>
              </div>
            </div>

            {selectedIdea.source_video_title && (
              <p className="text-sm text-gray-400">
                Source: <span className="text-gray-300">{selectedIdea.source_video_title}</span>
              </p>
            )}

            {selectedIdea.engagement_score != null && (
              <p className="mt-1 text-sm text-gray-400">
                Engagement Score:{" "}
                <span
                  className={cn(
                    "font-medium",
                    selectedIdea.engagement_score >= 80
                      ? "text-green-400"
                      : selectedIdea.engagement_score >= 50
                      ? "text-yellow-400"
                      : "text-gray-300"
                  )}
                >
                  {selectedIdea.engagement_score.toFixed(1)}
                </span>
              </p>
            )}
          </div>

          {/* Editable fields */}
          <div className="rounded-xl bg-gray-800 p-6 space-y-4">
            <h3 className="text-sm font-semibold uppercase text-gray-400">
              Content Details
            </h3>

            <div>
              <label className="mb-1 block text-sm font-medium text-gray-300">
                Concept Brief
              </label>
              <textarea
                value={detailForm.concept_brief}
                onChange={(e) =>
                  setDetailForm((f) => ({ ...f, concept_brief: e.target.value }))
                }
                rows={3}
                className="w-full rounded-md border border-gray-600 bg-gray-700 px-3 py-2 text-sm text-white placeholder-gray-400 focus:border-cyan-500 focus:outline-none"
                placeholder="Describe the core concept..."
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-gray-300">
                Hook Description
              </label>
              <textarea
                value={detailForm.hook_description}
                onChange={(e) =>
                  setDetailForm((f) => ({
                    ...f,
                    hook_description: e.target.value,
                  }))
                }
                rows={2}
                className="w-full rounded-md border border-gray-600 bg-gray-700 px-3 py-2 text-sm text-white placeholder-gray-400 focus:border-cyan-500 focus:outline-none"
                placeholder="How does the video hook the viewer?"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-gray-300">
                Structure Notes
              </label>
              <textarea
                value={detailForm.structure_notes}
                onChange={(e) =>
                  setDetailForm((f) => ({
                    ...f,
                    structure_notes: e.target.value,
                  }))
                }
                rows={2}
                className="w-full rounded-md border border-gray-600 bg-gray-700 px-3 py-2 text-sm text-white placeholder-gray-400 focus:border-cyan-500 focus:outline-none"
                placeholder="Outline the video structure..."
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-gray-300">
                Visual Style Notes
              </label>
              <textarea
                value={detailForm.visual_style_notes}
                onChange={(e) =>
                  setDetailForm((f) => ({
                    ...f,
                    visual_style_notes: e.target.value,
                  }))
                }
                rows={2}
                className="w-full rounded-md border border-gray-600 bg-gray-700 px-3 py-2 text-sm text-white placeholder-gray-400 focus:border-cyan-500 focus:outline-none"
                placeholder="Describe the visual style..."
              />
            </div>
          </div>

          {/* Transformative Checklist */}
          <div className="rounded-xl bg-gray-800 p-6">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-sm font-semibold uppercase text-gray-400">
                Transformative Checklist
              </h3>
              <span
                className={cn(
                  "rounded-full px-2.5 py-0.5 text-xs font-medium",
                  checklistCount >= 3
                    ? "bg-green-900/40 text-green-400"
                    : "bg-yellow-900/40 text-yellow-400"
                )}
              >
                {checklistCount}/6
              </span>
            </div>
            <div className="space-y-3">
              {CHECKLIST_ITEMS.map((item) => {
                const checked =
                  detailForm.transformative_checklist[item.key];
                return (
                  <label
                    key={item.key}
                    className="flex cursor-pointer items-center gap-3 rounded-lg p-2 transition-colors hover:bg-gray-700/50"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setDetailForm((f) => ({
                          ...f,
                          transformative_checklist: {
                            ...f.transformative_checklist,
                            [item.key]:
                              !f.transformative_checklist[item.key],
                          },
                        }))
                      }
                      className="flex-shrink-0"
                    >
                      {checked ? (
                        <CheckCircle2 className="h-5 w-5 text-green-400" />
                      ) : (
                        <Circle className="h-5 w-5 text-gray-500" />
                      )}
                    </button>
                    <span
                      className={cn(
                        "text-sm",
                        checked ? "text-white" : "text-gray-400"
                      )}
                    >
                      {item.label}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Approve error */}
          {approveError && (
            <div className="flex items-center gap-2 rounded-lg bg-red-900/30 p-3 text-sm text-red-400">
              <AlertCircle className="h-4 w-4 flex-shrink-0" />
              {approveError}
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center gap-3">
            <button
              onClick={handleApprove}
              disabled={detailSaving}
              className="flex items-center gap-2 rounded-md bg-green-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-green-500 disabled:opacity-50"
            >
              <Check className="h-4 w-4" />
              Approve
            </button>
            <button
              onClick={handleDetailSave}
              disabled={detailSaving}
              className="flex items-center gap-2 rounded-md bg-cyan-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-cyan-500 disabled:opacity-50"
            >
              {detailSaving && <Loader2 className="h-4 w-4 animate-spin" />}
              Save Changes
            </button>
            <button
              onClick={(e) => handleDelete(selectedIdea.id, e)}
              className="flex items-center gap-2 rounded-md border border-red-800 bg-red-900/20 px-4 py-2.5 text-sm font-medium text-red-400 hover:bg-red-900/40"
            >
              <Trash2 className="h-4 w-4" />
              Delete
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ---- List View ----

  return (
    <div className="min-h-screen bg-gray-900 p-6">
      {/* Header */}
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Content Ideas</h1>
          <p className="mt-1 text-sm text-gray-400">
            Manage and transform Douyin content into original ideas
          </p>
        </div>
        <button
          onClick={() => {
            setShowCreateModal(true);
            loadVideos();
          }}
          className="flex items-center gap-2 rounded-md bg-cyan-600 px-4 py-2 text-sm font-medium text-white hover:bg-cyan-500"
        >
          <Plus className="h-4 w-4" />
          Create Idea
        </button>
      </div>

      {/* Tabs */}
      <div className="mb-6 flex gap-1 rounded-lg bg-gray-800 p-1">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={cn(
                "flex flex-1 items-center justify-center gap-2 rounded-md px-4 py-2.5 text-sm font-medium transition-colors",
                isActive
                  ? "bg-gray-700 text-white shadow"
                  : "text-gray-400 hover:text-gray-200"
              )}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Grid */}
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
        </div>
      ) : ideas.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-gray-400">
          <Lightbulb className="mb-3 h-12 w-12 opacity-40" />
          <p className="text-lg font-medium">No ideas yet</p>
          <p className="mt-1 text-sm">Create your first content idea to get started.</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {ideas.map((idea) => {
            const status = STATUS_CONFIG[idea.status] ?? STATUS_CONFIG.draft;
            const clCount = getChecklistCount(idea);
            return (
              <div
                key={idea.id}
                onClick={() => openDetail(idea)}
                className="group cursor-pointer rounded-xl border border-gray-700/50 bg-gray-800 p-5 transition-all hover:border-gray-600 hover:bg-gray-750 hover:shadow-lg"
              >
                <div className="mb-3 flex items-start justify-between gap-2">
                  <h3 className="line-clamp-2 flex-1 font-semibold text-white group-hover:text-cyan-400">
                    {idea.title}
                  </h3>
                  <button
                    onClick={(e) => handleDelete(idea.id, e)}
                    className="flex-shrink-0 rounded p-1 text-gray-500 opacity-0 transition-opacity hover:bg-red-900/30 hover:text-red-400 group-hover:opacity-100"
                    title="Delete idea"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                {idea.source_video_title && (
                  <p className="mb-2 truncate text-xs text-gray-400">
                    Source: {idea.source_video_title}
                  </p>
                )}

                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <span
                    className={cn(
                      "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium",
                      status.bg,
                      status.text
                    )}
                  >
                    {status.label}
                  </span>

                  {idea.engagement_score != null && (
                    <span
                      className={cn(
                        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium",
                        idea.engagement_score >= 80
                          ? "bg-green-900/40 text-green-400"
                          : idea.engagement_score >= 50
                          ? "bg-yellow-900/40 text-yellow-400"
                          : "bg-gray-700 text-gray-400"
                      )}
                    >
                      Score: {idea.engagement_score.toFixed(1)}
                    </span>
                  )}
                </div>

                {/* Checklist progress */}
                <div className="mb-2">
                  <div className="mb-1 flex items-center justify-between text-xs text-gray-400">
                    <span>Transformative checklist</span>
                    <span
                      className={cn(
                        "font-medium",
                        clCount >= 3 ? "text-green-400" : "text-gray-500"
                      )}
                    >
                      {clCount}/6
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-700">
                    <div
                      className={cn(
                        "h-full rounded-full transition-all",
                        clCount >= 3 ? "bg-green-500" : "bg-yellow-500"
                      )}
                      style={{ width: `${(clCount / 6) * 100}%` }}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs text-gray-500">
                  {idea.created_at && <span>{formatDate(idea.created_at)}</span>}
                  <ChevronRight className="h-4 w-4 text-gray-600 group-hover:text-gray-400" />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Load more */}
      {hasMore && !loading && (
        <div className="mt-6 flex justify-center">
          <button
            onClick={() => setPage((p) => p + 1)}
            className="rounded-md border border-gray-600 bg-gray-700 px-6 py-2 text-sm font-medium text-gray-300 hover:bg-gray-600"
          >
            Load more
          </button>
        </div>
      )}

      {/* ---- Create Modal ---- */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-lg rounded-xl bg-gray-800 shadow-2xl">
            <div className="flex items-center justify-between border-b border-gray-700 px-6 py-4">
              <h2 className="text-lg font-semibold text-white">Create New Idea</h2>
              <button
                onClick={() => setShowCreateModal(false)}
                className="rounded p-1 text-gray-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form
              onSubmit={handleCreate}
              className="max-h-[70vh] overflow-y-auto space-y-4 p-6"
            >
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-300">
                  Title <span className="text-red-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={createForm.title}
                  onChange={(e) =>
                    setCreateForm((f) => ({ ...f, title: e.target.value }))
                  }
                  className="w-full rounded-md border border-gray-600 bg-gray-700 px-3 py-2 text-sm text-white placeholder-gray-400 focus:border-cyan-500 focus:outline-none"
                  placeholder="Idea title"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-gray-300">
                  Linked Douyin Video
                </label>
                <select
                  value={createForm.source_video_id ?? ""}
                  onChange={(e) =>
                    setCreateForm((f) => ({
                      ...f,
                      source_video_id: e.target.value
                        ? parseInt(e.target.value)
                        : null,
                    }))
                  }
                  className="w-full rounded-md border border-gray-600 bg-gray-700 px-3 py-2 text-sm text-white focus:border-cyan-500 focus:outline-none"
                >
                  <option value="">None</option>
                  {videosLoading ? (
                    <option disabled>Loading videos...</option>
                  ) : (
                    videos.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.title}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-gray-300">
                  Concept Brief
                </label>
                <textarea
                  value={createForm.concept_brief}
                  onChange={(e) =>
                    setCreateForm((f) => ({
                      ...f,
                      concept_brief: e.target.value,
                    }))
                  }
                  rows={3}
                  className="w-full rounded-md border border-gray-600 bg-gray-700 px-3 py-2 text-sm text-white placeholder-gray-400 focus:border-cyan-500 focus:outline-none"
                  placeholder="Describe the core concept of this content..."
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-gray-300">
                  Hook Description
                </label>
                <textarea
                  value={createForm.hook_description}
                  onChange={(e) =>
                    setCreateForm((f) => ({
                      ...f,
                      hook_description: e.target.value,
                    }))
                  }
                  rows={2}
                  className="w-full rounded-md border border-gray-600 bg-gray-700 px-3 py-2 text-sm text-white placeholder-gray-400 focus:border-cyan-500 focus:outline-none"
                  placeholder="How will the video hook the viewer?"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-gray-300">
                  Structure Notes
                </label>
                <textarea
                  value={createForm.structure_notes}
                  onChange={(e) =>
                    setCreateForm((f) => ({
                      ...f,
                      structure_notes: e.target.value,
                    }))
                  }
                  rows={2}
                  className="w-full rounded-md border border-gray-600 bg-gray-700 px-3 py-2 text-sm text-white placeholder-gray-400 focus:border-cyan-500 focus:outline-none"
                  placeholder="Outline the video structure..."
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-gray-300">
                  Visual Style Notes
                </label>
                <textarea
                  value={createForm.visual_style_notes}
                  onChange={(e) =>
                    setCreateForm((f) => ({
                      ...f,
                      visual_style_notes: e.target.value,
                    }))
                  }
                  rows={2}
                  className="w-full rounded-md border border-gray-600 bg-gray-700 px-3 py-2 text-sm text-white placeholder-gray-400 focus:border-cyan-500 focus:outline-none"
                  placeholder="Describe the visual style..."
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="rounded-md border border-gray-600 bg-gray-700 px-4 py-2 text-sm font-medium text-gray-300 hover:bg-gray-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createSubmitting}
                  className="flex items-center gap-2 rounded-md bg-cyan-600 px-4 py-2 text-sm font-medium text-white hover:bg-cyan-500 disabled:opacity-50"
                >
                  {createSubmitting && (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  )}
                  Create Idea
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
