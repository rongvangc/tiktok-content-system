"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Send,
  Calendar,
  BarChart3,
  Sparkles,
  Download,
  CheckCircle2,
  Circle,
  Trash2,
  Pencil,
  Plus,
  X,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
  RefreshCw,
  Clock,
  Eye,
  Heart,
  MessageCircle,
  Share2,
  AlertTriangle,
  FileVideo,
  Hash,
  Save,
} from "lucide-react";
import { publishApi, assemblyApi } from "@/lib/api";
import { formatNumber, formatDate } from "@/lib/utils";

// ─── Types ───────────────────────────────────────────────────────────────────

interface VideoProject {
  id: number;
  title: string;
  status: string;
  output_path?: string;
  idea_id?: number;
}

interface PrepareResult {
  suggested_caption: string;
  suggested_hashtags: string[];
  video_path: string;
  project_id: number;
}

interface ChecklistItem {
  key: string;
  label: string;
  checked: boolean;
}

interface CalendarEntry {
  id: number;
  video_project_id: number;
  title: string;
  scheduled_date: string;
  scheduled_time: string;
  notes: string;
  status: "scheduled" | "published" | "skipped";
}

interface PublishRecord {
  id: number;
  video_project_id: number;
  title: string;
  published_at: string;
  views: number;
  likes: number;
  comments: number;
  shares: number;
  avg_watch_time: number;
  notes: string;
}

type SortField = "date" | "views";
type SortOrder = "asc" | "desc";

// ─── Tab Button ──────────────────────────────────────────────────────────────

function TabButton({
  active,
  onClick,
  icon: Icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ElementType;
  label: string;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-2 px-5 py-3 text-sm font-medium rounded-lg transition-all ${
        active
          ? "bg-purple-600 text-white shadow-lg shadow-purple-600/25"
          : "text-gray-400 hover:text-white hover:bg-gray-700/50"
      }`}
    >
      <Icon size={18} />
      {label}
    </button>
  );
}

// ─── Hashtag Chip ────────────────────────────────────────────────────────────

function HashtagChip({
  tag,
  onRemove,
}: {
  tag: string;
  onRemove: () => void;
}) {
  return (
    <span className="inline-flex items-center gap-1 px-3 py-1 bg-purple-600/20 text-purple-300 border border-purple-500/30 rounded-full text-sm">
      <Hash size={12} />
      {tag}
      <button
        onClick={onRemove}
        className="ml-1 hover:text-red-400 transition-colors"
      >
        <X size={12} />
      </button>
    </span>
  );
}

// ─── Checklist Item Component ────────────────────────────────────────────────

function ChecklistRow({
  item,
  onToggle,
}: {
  item: ChecklistItem;
  onToggle: () => void;
}) {
  return (
    <button
      onClick={onToggle}
      className="flex items-center gap-3 w-full text-left py-2 px-3 rounded-lg hover:bg-gray-700/50 transition-colors"
    >
      {item.checked ? (
        <CheckCircle2 size={20} className="text-green-400 flex-shrink-0" />
      ) : (
        <Circle size={20} className="text-gray-500 flex-shrink-0" />
      )}
      <span
        className={`text-sm ${
          item.checked ? "text-gray-300 line-through" : "text-gray-200"
        }`}
      >
        {item.label}
      </span>
    </button>
  );
}

// ─── Prepare & Export Tab ────────────────────────────────────────────────────

function PrepareExportTab() {
  const [projects, setProjects] = useState<VideoProject[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [prepareResult, setPrepareResult] = useState<PrepareResult | null>(null);
  const [caption, setCaption] = useState("");
  const [hashtags, setHashtags] = useState<string[]>([]);
  const [newHashtag, setNewHashtag] = useState("");
  const [checklist, setChecklist] = useState<ChecklistItem[]>([
    { key: "quality", label: "Video reviewed for quality", checked: false },
    { key: "caption", label: "Caption finalized", checked: false },
    { key: "hashtags", label: "Hashtags optimized", checked: false },
    {
      key: "transformative",
      label: "Content is transformative (not a reupload)",
      checked: false,
    },
    { key: "compliance", label: "Compliance check passed", checked: false },
  ]);
  const [published, setPublished] = useState(false);

  useEffect(() => {
    loadProjects();
  }, []);

  async function loadProjects() {
    setLoading(true);
    try {
      const res = await assemblyApi.list({ status: "completed" });
      setProjects(res.data?.projects || res.data || []);
    } catch (err) {
      console.error("Failed to load projects:", err);
    } finally {
      setLoading(false);
    }
  }

  async function handlePrepare() {
    if (!selectedProjectId) return;
    setPreparing(true);
    setPrepareResult(null);
    setPublished(false);
    setChecklist((prev) => prev.map((item) => ({ ...item, checked: false })));
    try {
      const res = await publishApi.prepare(selectedProjectId);
      const data = res.data;
      setPrepareResult(data);
      setCaption(data.suggested_caption || "");
      setHashtags(data.suggested_hashtags || []);
    } catch (err) {
      console.error("Failed to prepare:", err);
    } finally {
      setPreparing(false);
    }
  }

  function toggleChecklist(key: string) {
    setChecklist((prev) =>
      prev.map((item) =>
        item.key === key ? { ...item, checked: !item.checked } : item
      )
    );
  }

  function addHashtag() {
    const tag = newHashtag.trim().replace(/^#/, "");
    if (tag && !hashtags.includes(tag)) {
      setHashtags([...hashtags, tag]);
      setNewHashtag("");
    }
  }

  function removeHashtag(index: number) {
    setHashtags(hashtags.filter((_, i) => i !== index));
  }

  async function handleMarkPublished() {
    if (!prepareResult) return;
    setPublishing(true);
    try {
      await publishApi.updateStats(prepareResult.project_id, {
        published_at: new Date().toISOString(),
        caption,
        hashtags,
      });
      setPublished(true);
    } catch (err) {
      console.error("Failed to mark as published:", err);
    } finally {
      setPublishing(false);
    }
  }

  const allChecked = checklist.every((item) => item.checked);

  return (
    <div className="space-y-6">
      {/* Project Selection */}
      <div className="bg-gray-800 rounded-xl border border-gray-700 p-6">
        <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
          <FileVideo size={20} className="text-purple-400" />
          Select Video Project
        </h3>
        <div className="flex gap-4">
          <select
            value={selectedProjectId ?? ""}
            onChange={(e) =>
              setSelectedProjectId(e.target.value ? Number(e.target.value) : null)
            }
            className="flex-1 bg-gray-900 border border-gray-600 rounded-lg px-4 py-2.5 text-gray-200 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
          >
            <option value="">
              {loading ? "Loading projects..." : "Select a completed video project"}
            </option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title || `Project #${p.id}`} — {p.status}
              </option>
            ))}
          </select>
          <button
            onClick={handlePrepare}
            disabled={!selectedProjectId || preparing}
            className="flex items-center gap-2 px-5 py-2.5 bg-purple-600 hover:bg-purple-500 disabled:bg-gray-600 disabled:cursor-not-allowed text-white rounded-lg font-medium transition-colors"
          >
            {preparing ? (
              <RefreshCw size={16} className="animate-spin" />
            ) : (
              <Sparkles size={16} />
            )}
            {preparing ? "Generating..." : "Generate Suggestions"}
          </button>
        </div>
      </div>

      {/* Suggestions */}
      {prepareResult && (
        <>
          <div className="bg-gray-800 rounded-xl border border-gray-700 p-6 space-y-6">
            <h3 className="text-lg font-semibold text-white mb-2">
              Publishing Details
            </h3>

            {/* Caption */}
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">
                Suggested Caption
              </label>
              <textarea
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                rows={4}
                className="w-full bg-gray-900 border border-gray-600 rounded-lg px-4 py-3 text-gray-200 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent resize-none"
                placeholder="Enter video caption..."
              />
              <p className="text-xs text-gray-500 mt-1">
                {caption.length}/2200 characters
              </p>
            </div>

            {/* Hashtags */}
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">
                Suggested Hashtags
              </label>
              <div className="flex flex-wrap gap-2 mb-3">
                {hashtags.map((tag, idx) => (
                  <HashtagChip
                    key={`${tag}-${idx}`}
                    tag={tag}
                    onRemove={() => removeHashtag(idx)}
                  />
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newHashtag}
                  onChange={(e) => setNewHashtag(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addHashtag())}
                  placeholder="Add hashtag..."
                  className="flex-1 bg-gray-900 border border-gray-600 rounded-lg px-4 py-2 text-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                />
                <button
                  onClick={addHashtag}
                  className="px-4 py-2 bg-gray-700 hover:bg-gray-600 text-white rounded-lg text-sm transition-colors"
                >
                  <Plus size={16} />
                </button>
              </div>
            </div>

            {/* Video File */}
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">
                Video File
              </label>
              <div className="flex items-center gap-3 bg-gray-900 border border-gray-600 rounded-lg px-4 py-3">
                <FileVideo size={18} className="text-gray-400" />
                <span className="text-gray-300 text-sm flex-1 truncate">
                  {prepareResult.video_path}
                </span>
                <a
                  href={assemblyApi.downloadUrl(prepareResult.project_id)}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-sm font-medium transition-colors"
                  download
                >
                  <Download size={14} />
                  Download
                </a>
              </div>
            </div>
          </div>

          {/* Checklist */}
          <div className="bg-gray-800 rounded-xl border border-gray-700 p-6">
            <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
              <CheckCircle2 size={20} className="text-green-400" />
              Upload Checklist
            </h3>
            <div className="space-y-1">
              {checklist.map((item) => (
                <ChecklistRow
                  key={item.key}
                  item={item}
                  onToggle={() => toggleChecklist(item.key)}
                />
              ))}
            </div>

            <div className="mt-6 pt-4 border-t border-gray-700">
              {published ? (
                <div className="flex items-center gap-2 text-green-400 text-sm font-medium">
                  <CheckCircle2 size={18} />
                  Marked as published at {new Date().toLocaleString()}
                </div>
              ) : (
                <button
                  onClick={handleMarkPublished}
                  disabled={!allChecked || publishing}
                  className="flex items-center gap-2 px-5 py-2.5 bg-green-600 hover:bg-green-500 disabled:bg-gray-600 disabled:cursor-not-allowed text-white rounded-lg font-medium transition-colors"
                >
                  {publishing ? (
                    <RefreshCw size={16} className="animate-spin" />
                  ) : (
                    <Send size={16} />
                  )}
                  {publishing ? "Publishing..." : "Mark as Published"}
                </button>
              )}
            </div>
          </div>

          {/* Reminder */}
          <div className="bg-yellow-900/20 border border-yellow-600/30 rounded-xl p-4 flex items-start gap-3">
            <AlertTriangle
              size={20}
              className="text-yellow-400 flex-shrink-0 mt-0.5"
            />
            <p className="text-sm text-yellow-200/80">
              Upload manually to TikTok — automated posting is not supported to
              protect your account.
            </p>
          </div>
        </>
      )}
    </div>
  );
}

// ─── Posting Calendar Tab ────────────────────────────────────────────────────

function PostingCalendarTab() {
  const [entries, setEntries] = useState<CalendarEntry[]>([]);
  const [projects, setProjects] = useState<VideoProject[]>([]);
  const [loading, setLoading] = useState(false);
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [showForm, setShowForm] = useState(false);
  const [editingEntry, setEditingEntry] = useState<CalendarEntry | null>(null);

  // Form state
  const [formProjectId, setFormProjectId] = useState<number | null>(null);
  const [formDate, setFormDate] = useState("");
  const [formTime, setFormTime] = useState("12:00");
  const [formNotes, setFormNotes] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [entriesRes, projectsRes] = await Promise.all([
        publishApi.listCalendar(),
        assemblyApi.list({ status: "completed" }),
      ]);
      setEntries(entriesRes.data?.entries || entriesRes.data || []);
      setProjects(projectsRes.data?.projects || projectsRes.data || []);
    } catch (err) {
      console.error("Failed to load calendar data:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  function getDaysInMonth(date: Date): Date[] {
    const year = date.getFullYear();
    const month = date.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);

    const days: Date[] = [];

    // Pad start to get to Sunday
    const startPad = firstDay.getDay();
    for (let i = startPad - 1; i >= 0; i--) {
      const d = new Date(year, month, -i);
      days.push(d);
    }

    // Days of month
    for (let i = 1; i <= lastDay.getDate(); i++) {
      days.push(new Date(year, month, i));
    }

    // Pad end to complete the week
    const endPad = 6 - lastDay.getDay();
    for (let i = 1; i <= endPad; i++) {
      days.push(new Date(year, month + 1, i));
    }

    return days;
  }

  function getEntriesForDate(date: Date): CalendarEntry[] {
    const dateStr = date.toISOString().split("T")[0];
    return entries.filter((e) => e.scheduled_date === dateStr);
  }

  function statusColor(status: string) {
    switch (status) {
      case "published":
        return "bg-green-600/20 text-green-400 border-green-500/30";
      case "scheduled":
        return "bg-blue-600/20 text-blue-400 border-blue-500/30";
      case "skipped":
        return "bg-gray-600/20 text-gray-400 border-gray-500/30";
      default:
        return "bg-gray-600/20 text-gray-400 border-gray-500/30";
    }
  }

  function statusDot(status: string) {
    switch (status) {
      case "published":
        return "bg-green-400";
      case "scheduled":
        return "bg-blue-400";
      case "skipped":
        return "bg-gray-500";
      default:
        return "bg-gray-500";
    }
  }

  function openAddForm() {
    setEditingEntry(null);
    setFormProjectId(null);
    setFormDate("");
    setFormTime("12:00");
    setFormNotes("");
    setShowForm(true);
  }

  function openEditForm(entry: CalendarEntry) {
    setEditingEntry(entry);
    setFormProjectId(entry.video_project_id);
    setFormDate(entry.scheduled_date);
    setFormTime(entry.scheduled_time);
    setFormNotes(entry.notes || "");
    setShowForm(true);
  }

  async function handleSave() {
    if (!formProjectId || !formDate) return;
    setSaving(true);
    try {
      const payload = {
        video_project_id: formProjectId,
        scheduled_date: formDate,
        scheduled_time: formTime,
        notes: formNotes,
      };
      if (editingEntry) {
        await publishApi.updateCalendarEntry(editingEntry.id, payload);
      } else {
        await publishApi.createCalendarEntry(payload);
      }
      await loadData();
      setShowForm(false);
    } catch (err) {
      console.error("Failed to save calendar entry:", err);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: number) {
    if (!confirm("Delete this calendar entry?")) return;
    try {
      await publishApi.deleteCalendarEntry(id);
      setEntries((prev) => prev.filter((e) => e.id !== id));
    } catch (err) {
      console.error("Failed to delete entry:", err);
    }
  }

  async function handleStatusChange(entry: CalendarEntry, status: string) {
    try {
      await publishApi.updateCalendarEntry(entry.id, { status });
      setEntries((prev) =>
        prev.map((e) =>
          e.id === entry.id ? { ...e, status: status as CalendarEntry["status"] } : e
        )
      );
    } catch (err) {
      console.error("Failed to update status:", err);
    }
  }

  const monthDays = getDaysInMonth(currentMonth);
  const monthName = currentMonth.toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });

  return (
    <div className="space-y-6">
      {/* Calendar Header */}
      <div className="bg-gray-800 rounded-xl border border-gray-700 p-6">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-4">
            <button
              onClick={() =>
                setCurrentMonth(
                  new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1)
                )
              }
              className="p-2 hover:bg-gray-700 rounded-lg transition-colors text-gray-400 hover:text-white"
            >
              <ChevronLeft size={20} />
            </button>
            <h3 className="text-lg font-semibold text-white min-w-[200px] text-center">
              {monthName}
            </h3>
            <button
              onClick={() =>
                setCurrentMonth(
                  new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1)
                )
              }
              className="p-2 hover:bg-gray-700 rounded-lg transition-colors text-gray-400 hover:text-white"
            >
              <ChevronRight size={20} />
            </button>
          </div>
          <button
            onClick={openAddForm}
            className="flex items-center gap-2 px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white rounded-lg text-sm font-medium transition-colors"
          >
            <Plus size={16} />
            Add to Calendar
          </button>
        </div>

        {/* Legend */}
        <div className="flex items-center gap-6 mb-4">
          {[
            { status: "published", label: "Published", color: "bg-green-400" },
            { status: "scheduled", label: "Scheduled", color: "bg-blue-400" },
            { status: "skipped", label: "Skipped", color: "bg-gray-500" },
          ].map((item) => (
            <div key={item.status} className="flex items-center gap-2 text-sm text-gray-400">
              <div className={`w-2.5 h-2.5 rounded-full ${item.color}`} />
              {item.label}
            </div>
          ))}
        </div>

        {/* Day Headers */}
        <div className="grid grid-cols-7 gap-1 mb-1">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
            <div
              key={d}
              className="text-center text-xs font-medium text-gray-500 py-2"
            >
              {d}
            </div>
          ))}
        </div>

        {/* Calendar Grid */}
        {loading ? (
          <div className="flex items-center justify-center py-20 text-gray-400">
            <RefreshCw size={20} className="animate-spin mr-2" />
            Loading calendar...
          </div>
        ) : (
          <div className="grid grid-cols-7 gap-1">
            {monthDays.map((day, idx) => {
              const isCurrentMonth =
                day.getMonth() === currentMonth.getMonth();
              const isToday =
                day.toDateString() === new Date().toDateString();
              const dayEntries = getEntriesForDate(day);

              return (
                <div
                  key={idx}
                  className={`min-h-[100px] p-2 rounded-lg border transition-colors ${
                    isCurrentMonth
                      ? "bg-gray-900/50 border-gray-700/50"
                      : "bg-gray-900/20 border-transparent"
                  } ${isToday ? "ring-1 ring-purple-500/50" : ""}`}
                >
                  <div
                    className={`text-xs font-medium mb-1 ${
                      isToday
                        ? "text-purple-400"
                        : isCurrentMonth
                        ? "text-gray-300"
                        : "text-gray-600"
                    }`}
                  >
                    {day.getDate()}
                  </div>
                  <div className="space-y-1">
                    {dayEntries.map((entry) => (
                      <div
                        key={entry.id}
                        className={`group relative text-xs px-1.5 py-1 rounded border cursor-pointer ${statusColor(
                          entry.status
                        )}`}
                      >
                        <div className="flex items-center gap-1">
                          <div
                            className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${statusDot(
                              entry.status
                            )}`}
                          />
                          <span className="truncate">
                            {entry.title || `Project #${entry.video_project_id}`}
                          </span>
                        </div>
                        <div className="text-[10px] opacity-70">
                          {entry.scheduled_time}
                        </div>
                        {/* Hover actions */}
                        <div className="absolute -top-1 -right-1 hidden group-hover:flex gap-0.5">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditForm(entry);
                            }}
                            className="p-0.5 bg-gray-700 rounded text-gray-300 hover:text-white"
                          >
                            <Pencil size={10} />
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDelete(entry.id);
                            }}
                            className="p-0.5 bg-gray-700 rounded text-gray-300 hover:text-red-400"
                          >
                            <Trash2 size={10} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Entry List */}
      <div className="bg-gray-800 rounded-xl border border-gray-700 p-6">
        <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
          <Clock size={20} className="text-blue-400" />
          Upcoming &amp; Recent Entries
        </h3>
        {entries.length === 0 ? (
          <p className="text-gray-500 text-sm text-center py-8">
            No calendar entries yet. Add one above.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-700">
                  <th className="text-left text-gray-400 font-medium py-2 px-3">
                    Date
                  </th>
                  <th className="text-left text-gray-400 font-medium py-2 px-3">
                    Time
                  </th>
                  <th className="text-left text-gray-400 font-medium py-2 px-3">
                    Video Title
                  </th>
                  <th className="text-left text-gray-400 font-medium py-2 px-3">
                    Status
                  </th>
                  <th className="text-left text-gray-400 font-medium py-2 px-3">
                    Notes
                  </th>
                  <th className="text-right text-gray-400 font-medium py-2 px-3">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {entries
                  .sort(
                    (a, b) =>
                      new Date(a.scheduled_date).getTime() -
                      new Date(b.scheduled_date).getTime()
                  )
                  .map((entry) => (
                    <tr
                      key={entry.id}
                      className="border-b border-gray-700/50 hover:bg-gray-700/30 transition-colors"
                    >
                      <td className="py-3 px-3 text-gray-300">
                        {formatDate(entry.scheduled_date)}
                      </td>
                      <td className="py-3 px-3 text-gray-300">
                        {entry.scheduled_time}
                      </td>
                      <td className="py-3 px-3 text-white font-medium">
                        {entry.title || `Project #${entry.video_project_id}`}
                      </td>
                      <td className="py-3 px-3">
                        <select
                          value={entry.status}
                          onChange={(e) =>
                            handleStatusChange(entry, e.target.value)
                          }
                          className={`text-xs px-2 py-1 rounded-full border font-medium bg-transparent cursor-pointer focus:outline-none ${statusColor(
                            entry.status
                          )}`}
                        >
                          <option value="scheduled">Scheduled</option>
                          <option value="published">Published</option>
                          <option value="skipped">Skipped</option>
                        </select>
                      </td>
                      <td className="py-3 px-3 text-gray-400 max-w-[200px] truncate">
                        {entry.notes || "—"}
                      </td>
                      <td className="py-3 px-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => openEditForm(entry)}
                            className="p-1.5 hover:bg-gray-600 rounded-lg transition-colors text-gray-400 hover:text-white"
                          >
                            <Pencil size={14} />
                          </button>
                          <button
                            onClick={() => handleDelete(entry.id)}
                            className="p-1.5 hover:bg-gray-600 rounded-lg transition-colors text-gray-400 hover:text-red-400"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add/Edit Modal */}
      {showForm && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-gray-800 rounded-xl border border-gray-700 w-full max-w-lg shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-700">
              <h3 className="text-lg font-semibold text-white">
                {editingEntry ? "Edit Calendar Entry" : "Add to Calendar"}
              </h3>
              <button
                onClick={() => setShowForm(false)}
                className="p-1 hover:bg-gray-700 rounded-lg transition-colors text-gray-400 hover:text-white"
              >
                <X size={20} />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1.5">
                  Video Project
                </label>
                <select
                  value={formProjectId ?? ""}
                  onChange={(e) =>
                    setFormProjectId(
                      e.target.value ? Number(e.target.value) : null
                    )
                  }
                  className="w-full bg-gray-900 border border-gray-600 rounded-lg px-4 py-2.5 text-gray-200 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                >
                  <option value="">Select a project</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title || `Project #${p.id}`}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1.5">
                    Date
                  </label>
                  <input
                    type="date"
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    className="w-full bg-gray-900 border border-gray-600 rounded-lg px-4 py-2.5 text-gray-200 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1.5">
                    Time
                  </label>
                  <input
                    type="time"
                    value={formTime}
                    onChange={(e) => setFormTime(e.target.value)}
                    className="w-full bg-gray-900 border border-gray-600 rounded-lg px-4 py-2.5 text-gray-200 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1.5">
                  Notes
                </label>
                <textarea
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  rows={3}
                  placeholder="Optional notes..."
                  className="w-full bg-gray-900 border border-gray-600 rounded-lg px-4 py-3 text-gray-200 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent resize-none"
                />
              </div>
            </div>
            <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-gray-700">
              <button
                onClick={() => setShowForm(false)}
                className="px-4 py-2 text-gray-400 hover:text-white transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                disabled={!formProjectId || !formDate || saving}
                className="flex items-center gap-2 px-5 py-2 bg-purple-600 hover:bg-purple-500 disabled:bg-gray-600 disabled:cursor-not-allowed text-white rounded-lg font-medium transition-colors"
              >
                {saving ? (
                  <RefreshCw size={16} className="animate-spin" />
                ) : (
                  <Save size={16} />
                )}
                {saving ? "Saving..." : editingEntry ? "Update" : "Add Entry"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Performance Tracking Tab ────────────────────────────────────────────────

function PerformanceTrackingTab() {
  const [records, setRecords] = useState<PublishRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [sortField, setSortField] = useState<SortField>("date");
  const [sortOrder, setSortOrder] = useState<SortOrder>("desc");
  const [editingRecord, setEditingRecord] = useState<PublishRecord | null>(null);
  const [saving, setSaving] = useState(false);

  // Stats form
  const [statsViews, setStatsViews] = useState("");
  const [statsLikes, setStatsLikes] = useState("");
  const [statsComments, setStatsComments] = useState("");
  const [statsShares, setStatsShares] = useState("");
  const [statsAvgWatch, setStatsAvgWatch] = useState("");
  const [statsNotes, setStatsNotes] = useState("");

  useEffect(() => {
    loadRecords();
  }, []);

  async function loadRecords() {
    setLoading(true);
    try {
      const res = await publishApi.listRecords();
      setRecords(res.data?.records || res.data || []);
    } catch (err) {
      console.error("Failed to load records:", err);
    } finally {
      setLoading(false);
    }
  }

  function openStatsForm(record: PublishRecord) {
    setEditingRecord(record);
    setStatsViews(String(record.views || 0));
    setStatsLikes(String(record.likes || 0));
    setStatsComments(String(record.comments || 0));
    setStatsShares(String(record.shares || 0));
    setStatsAvgWatch(String(record.avg_watch_time || 0));
    setStatsNotes(record.notes || "");
  }

  async function handleUpdateStats() {
    if (!editingRecord) return;
    setSaving(true);
    try {
      await publishApi.updateStats(editingRecord.id, {
        views: Number(statsViews) || 0,
        likes: Number(statsLikes) || 0,
        comments: Number(statsComments) || 0,
        shares: Number(statsShares) || 0,
        avg_watch_time: Number(statsAvgWatch) || 0,
        notes: statsNotes,
      });
      setRecords((prev) =>
        prev.map((r) =>
          r.id === editingRecord.id
            ? {
                ...r,
                views: Number(statsViews) || 0,
                likes: Number(statsLikes) || 0,
                comments: Number(statsComments) || 0,
                shares: Number(statsShares) || 0,
                avg_watch_time: Number(statsAvgWatch) || 0,
                notes: statsNotes,
              }
            : r
        )
      );
      setEditingRecord(null);
    } catch (err) {
      console.error("Failed to update stats:", err);
    } finally {
      setSaving(false);
    }
  }

  function toggleSort(field: SortField) {
    if (sortField === field) {
      setSortOrder(sortOrder === "asc" ? "desc" : "asc");
    } else {
      setSortField(field);
      setSortOrder("desc");
    }
  }

  const sortedRecords = [...records].sort((a, b) => {
    let cmp = 0;
    if (sortField === "date") {
      cmp =
        new Date(a.published_at).getTime() - new Date(b.published_at).getTime();
    } else {
      cmp = (a.views || 0) - (b.views || 0);
    }
    return sortOrder === "asc" ? cmp : -cmp;
  });

  // Summary stats
  const totalViews = records.reduce((sum, r) => sum + (r.views || 0), 0);
  const totalLikes = records.reduce((sum, r) => sum + (r.likes || 0), 0);
  const totalComments = records.reduce(
    (sum, r) => sum + (r.comments || 0),
    0
  );
  const totalShares = records.reduce((sum, r) => sum + (r.shares || 0), 0);
  const avgEngagement =
    records.length > 0
      ? (
          ((totalLikes + totalComments + totalShares) /
            Math.max(totalViews, 1)) *
          100
        ).toFixed(2)
      : "0.00";

  return (
    <div className="space-y-6">
      {/* Summary Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          {
            label: "Total Views",
            value: formatNumber(totalViews),
            icon: Eye,
            color: "text-blue-400",
            bgColor: "bg-blue-500/10",
          },
          {
            label: "Total Likes",
            value: formatNumber(totalLikes),
            icon: Heart,
            color: "text-pink-400",
            bgColor: "bg-pink-500/10",
          },
          {
            label: "Total Comments",
            value: formatNumber(totalComments),
            icon: MessageCircle,
            color: "text-green-400",
            bgColor: "bg-green-500/10",
          },
          {
            label: "Avg Engagement",
            value: `${avgEngagement}%`,
            icon: BarChart3,
            color: "text-purple-400",
            bgColor: "bg-purple-500/10",
          },
        ].map((stat) => (
          <div
            key={stat.label}
            className="bg-gray-800 rounded-xl border border-gray-700 p-5"
          >
            <div className="flex items-center gap-3 mb-2">
              <div className={`p-2 rounded-lg ${stat.bgColor}`}>
                <stat.icon size={18} className={stat.color} />
              </div>
            </div>
            <p className="text-2xl font-bold text-white">{stat.value}</p>
            <p className="text-sm text-gray-400">{stat.label}</p>
          </div>
        ))}
      </div>

      {/* Records Table */}
      <div className="bg-gray-800 rounded-xl border border-gray-700 p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-white flex items-center gap-2">
            <BarChart3 size={20} className="text-purple-400" />
            Published Videos
          </h3>
          <button
            onClick={loadRecords}
            className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-gray-400 hover:text-white hover:bg-gray-700 rounded-lg transition-colors"
          >
            <RefreshCw size={14} />
            Refresh
          </button>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-16 text-gray-400">
            <RefreshCw size={20} className="animate-spin mr-2" />
            Loading records...
          </div>
        ) : records.length === 0 ? (
          <div className="text-center py-16">
            <BarChart3 size={40} className="mx-auto text-gray-600 mb-3" />
            <p className="text-gray-400 text-sm">
              No published videos yet. Mark a video as published in the
              &quot;Prepare &amp; Export&quot; tab.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-700">
                  <th className="text-left text-gray-400 font-medium py-3 px-3">
                    Video Title
                  </th>
                  <th
                    className="text-left text-gray-400 font-medium py-3 px-3 cursor-pointer hover:text-white transition-colors"
                    onClick={() => toggleSort("date")}
                  >
                    <span className="flex items-center gap-1">
                      Published
                      <ArrowUpDown
                        size={13}
                        className={
                          sortField === "date" ? "text-purple-400" : ""
                        }
                      />
                    </span>
                  </th>
                  <th
                    className="text-right text-gray-400 font-medium py-3 px-3 cursor-pointer hover:text-white transition-colors"
                    onClick={() => toggleSort("views")}
                  >
                    <span className="flex items-center justify-end gap-1">
                      Views
                      <ArrowUpDown
                        size={13}
                        className={
                          sortField === "views" ? "text-purple-400" : ""
                        }
                      />
                    </span>
                  </th>
                  <th className="text-right text-gray-400 font-medium py-3 px-3">
                    Likes
                  </th>
                  <th className="text-right text-gray-400 font-medium py-3 px-3">
                    Comments
                  </th>
                  <th className="text-right text-gray-400 font-medium py-3 px-3">
                    Shares
                  </th>
                  <th className="text-right text-gray-400 font-medium py-3 px-3">
                    Avg Watch
                  </th>
                  <th className="text-left text-gray-400 font-medium py-3 px-3">
                    Notes
                  </th>
                  <th className="text-right text-gray-400 font-medium py-3 px-3">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {sortedRecords.map((record) => (
                  <tr
                    key={record.id}
                    className="border-b border-gray-700/50 hover:bg-gray-700/30 transition-colors"
                  >
                    <td className="py-3 px-3 text-white font-medium max-w-[180px] truncate">
                      {record.title || `Video #${record.video_project_id}`}
                    </td>
                    <td className="py-3 px-3 text-gray-300">
                      {record.published_at
                        ? formatDate(record.published_at)
                        : "—"}
                    </td>
                    <td className="py-3 px-3 text-right text-gray-200">
                      {formatNumber(record.views || 0)}
                    </td>
                    <td className="py-3 px-3 text-right text-gray-200">
                      {formatNumber(record.likes || 0)}
                    </td>
                    <td className="py-3 px-3 text-right text-gray-200">
                      {formatNumber(record.comments || 0)}
                    </td>
                    <td className="py-3 px-3 text-right text-gray-200">
                      {formatNumber(record.shares || 0)}
                    </td>
                    <td className="py-3 px-3 text-right text-gray-200">
                      {record.avg_watch_time
                        ? `${record.avg_watch_time.toFixed(1)}s`
                        : "—"}
                    </td>
                    <td className="py-3 px-3 text-gray-400 max-w-[150px] truncate">
                      {record.notes || "—"}
                    </td>
                    <td className="py-3 px-3 text-right">
                      <button
                        onClick={() => openStatsForm(record)}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600/20 text-blue-400 hover:bg-blue-600/30 border border-blue-500/30 rounded-lg text-xs font-medium transition-colors ml-auto"
                      >
                        <RefreshCw size={12} />
                        Update Stats
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Update Stats Modal */}
      {editingRecord && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-gray-800 rounded-xl border border-gray-700 w-full max-w-lg shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-700">
              <h3 className="text-lg font-semibold text-white">
                Update Stats:{" "}
                <span className="text-purple-400">
                  {editingRecord.title ||
                    `Video #${editingRecord.video_project_id}`}
                </span>
              </h3>
              <button
                onClick={() => setEditingRecord(null)}
                className="p-1 hover:bg-gray-700 rounded-lg transition-colors text-gray-400 hover:text-white"
              >
                <X size={20} />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1.5">
                    <span className="flex items-center gap-1.5">
                      <Eye size={14} className="text-blue-400" />
                      Views
                    </span>
                  </label>
                  <input
                    type="number"
                    value={statsViews}
                    onChange={(e) => setStatsViews(e.target.value)}
                    className="w-full bg-gray-900 border border-gray-600 rounded-lg px-4 py-2.5 text-gray-200 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1.5">
                    <span className="flex items-center gap-1.5">
                      <Heart size={14} className="text-pink-400" />
                      Likes
                    </span>
                  </label>
                  <input
                    type="number"
                    value={statsLikes}
                    onChange={(e) => setStatsLikes(e.target.value)}
                    className="w-full bg-gray-900 border border-gray-600 rounded-lg px-4 py-2.5 text-gray-200 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1.5">
                    <span className="flex items-center gap-1.5">
                      <MessageCircle size={14} className="text-green-400" />
                      Comments
                    </span>
                  </label>
                  <input
                    type="number"
                    value={statsComments}
                    onChange={(e) => setStatsComments(e.target.value)}
                    className="w-full bg-gray-900 border border-gray-600 rounded-lg px-4 py-2.5 text-gray-200 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1.5">
                    <span className="flex items-center gap-1.5">
                      <Share2 size={14} className="text-orange-400" />
                      Shares
                    </span>
                  </label>
                  <input
                    type="number"
                    value={statsShares}
                    onChange={(e) => setStatsShares(e.target.value)}
                    className="w-full bg-gray-900 border border-gray-600 rounded-lg px-4 py-2.5 text-gray-200 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1.5">
                  <span className="flex items-center gap-1.5">
                    <Clock size={14} className="text-yellow-400" />
                    Avg Watch Time (seconds)
                  </span>
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={statsAvgWatch}
                  onChange={(e) => setStatsAvgWatch(e.target.value)}
                  className="w-full bg-gray-900 border border-gray-600 rounded-lg px-4 py-2.5 text-gray-200 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1.5">
                  Performance Notes
                </label>
                <textarea
                  value={statsNotes}
                  onChange={(e) => setStatsNotes(e.target.value)}
                  rows={3}
                  placeholder="Any observations about this video's performance..."
                  className="w-full bg-gray-900 border border-gray-600 rounded-lg px-4 py-3 text-gray-200 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent resize-none"
                />
              </div>
            </div>
            <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-gray-700">
              <button
                onClick={() => setEditingRecord(null)}
                className="px-4 py-2 text-gray-400 hover:text-white transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleUpdateStats}
                disabled={saving}
                className="flex items-center gap-2 px-5 py-2 bg-blue-600 hover:bg-blue-500 disabled:bg-gray-600 disabled:cursor-not-allowed text-white rounded-lg font-medium transition-colors"
              >
                {saving ? (
                  <RefreshCw size={16} className="animate-spin" />
                ) : (
                  <Save size={16} />
                )}
                {saving ? "Saving..." : "Save Stats"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Main Page ───────────────────────────────────────────────────────────────

type TabId = "prepare" | "calendar" | "performance";

export default function PublishPage() {
  const [activeTab, setActiveTab] = useState<TabId>("prepare");

  return (
    <div className="min-h-screen bg-gray-900">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Page Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-white mb-2">Publish</h1>
          <p className="text-gray-400">
            Prepare, schedule, and track your TikTok content.
          </p>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-2 mb-8 bg-gray-800/50 rounded-xl p-1.5 border border-gray-700/50 w-fit">
          <TabButton
            active={activeTab === "prepare"}
            onClick={() => setActiveTab("prepare")}
            icon={Send}
            label="Prepare & Export"
          />
          <TabButton
            active={activeTab === "calendar"}
            onClick={() => setActiveTab("calendar")}
            icon={Calendar}
            label="Posting Calendar"
          />
          <TabButton
            active={activeTab === "performance"}
            onClick={() => setActiveTab("performance")}
            icon={BarChart3}
            label="Performance Tracking"
          />
        </div>

        {/* Tab Content */}
        {activeTab === "prepare" && <PrepareExportTab />}
        {activeTab === "calendar" && <PostingCalendarTab />}
        {activeTab === "performance" && <PerformanceTrackingTab />}
      </div>
    </div>
  );
}
