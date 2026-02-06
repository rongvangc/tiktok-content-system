"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import {
  Plus,
  Save,
  CheckCircle,
  FileText,
  Search,
  Volume2,
  Play,
  Pause,
  Trash2,
  Loader2,
  AlertCircle,
  Clock,
  Hash,
  Type,
  Mic,
  ChevronDown,
} from "lucide-react";
import { scriptsApi, ideasApi, ttsApi } from "@/lib/api";
import { cn, formatDate } from "@/lib/utils";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
interface Idea {
  id: number;
  title: string;
  status: string;
}

interface Script {
  id: number;
  idea_id: number | null;
  content_text: string;
  word_count: number;
  estimated_duration: number;
  status: string;
  created_at: string;
  updated_at: string;
}

interface TTSAudio {
  id: number;
  script_id: number;
  voice_name: string;
  voice_gender: string;
  speed_rate: number;
  status: string;
  is_selected: boolean;
  created_at: string;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const VIETNAMESE_VOICES = [
  { name: "vi-VN-Standard-A", gender: "Female", type: "Standard" },
  { name: "vi-VN-Standard-B", gender: "Male", type: "Standard" },
  { name: "vi-VN-Standard-C", gender: "Female", type: "Standard" },
  { name: "vi-VN-Standard-D", gender: "Male", type: "Standard" },
  { name: "vi-VN-Wavenet-A", gender: "Female", type: "Wavenet" },
  { name: "vi-VN-Wavenet-B", gender: "Male", type: "Wavenet" },
  { name: "vi-VN-Wavenet-C", gender: "Female", type: "Wavenet" },
  { name: "vi-VN-Wavenet-D", gender: "Male", type: "Wavenet" },
] as const;

const STATUS_COLORS: Record<string, string> = {
  draft: "bg-yellow-500/20 text-yellow-400 border-yellow-500/30",
  approved: "bg-green-500/20 text-green-400 border-green-500/30",
};

const TTS_STATUS_COLORS: Record<string, string> = {
  pending: "bg-gray-500/20 text-gray-400",
  processing: "bg-blue-500/20 text-blue-400",
  completed: "bg-green-500/20 text-green-400",
  failed: "bg-red-500/20 text-red-400",
};

// ---------------------------------------------------------------------------
// Helper: count Vietnamese words
// ---------------------------------------------------------------------------
function countWords(text: string): number {
  return text
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0).length;
}

function countChars(text: string): number {
  return text.length;
}

function estimateDuration(wordCount: number): number {
  // Vietnamese ~2.5 words per second
  return wordCount / 2.5;
}

function formatSeconds(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

// ===========================================================================
// Component
// ===========================================================================
export default function ScriptsPage() {
  // ----- Data state -----
  const [scripts, setScripts] = useState<Script[]>([]);
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [ttsAudios, setTtsAudios] = useState<TTSAudio[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // ----- Selection / filter state -----
  const [selectedScriptId, setSelectedScriptId] = useState<number | null>(null);
  const [filterIdeaId, setFilterIdeaId] = useState<string>("");
  const [filterStatus, setFilterStatus] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState("");

  // ----- Editor state -----
  const [editorContent, setEditorContent] = useState("");
  const [editorIdeaId, setEditorIdeaId] = useState<string>("");
  const [editorStatus, setEditorStatus] = useState<string>("draft");
  const [isNewScript, setIsNewScript] = useState(false);

  // ----- TTS state -----
  const [selectedVoice, setSelectedVoice] = useState<string>(VIETNAMESE_VOICES[0].name);
  const [ttsSpeed, setTtsSpeed] = useState(1.0);
  const [generating, setGenerating] = useState(false);
  const [playingAudioId, setPlayingAudioId] = useState<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // ----- Derived -----
  const wordCount = useMemo(() => countWords(editorContent), [editorContent]);
  const charCount = useMemo(() => countChars(editorContent), [editorContent]);
  const duration = useMemo(() => estimateDuration(wordCount), [wordCount]);

  const selectedScript = scripts.find((s) => s.id === selectedScriptId) ?? null;

  // -----------------------------------------------------------------------
  // Data fetching
  // -----------------------------------------------------------------------
  const fetchScripts = useCallback(async () => {
    try {
      const params: Record<string, any> = {};
      if (filterIdeaId) params.idea_id = Number(filterIdeaId);
      if (filterStatus) params.status = filterStatus;
      const res = await scriptsApi.list(params);
      const data = Array.isArray(res.data) ? res.data : res.data.items ?? [];
      setScripts(data);
    } catch {
      /* swallow – list may be empty */
    }
  }, [filterIdeaId, filterStatus]);

  const fetchIdeas = useCallback(async () => {
    try {
      const res = await ideasApi.list({ page_size: 200 });
      const data = Array.isArray(res.data) ? res.data : res.data.items ?? [];
      setIdeas(data);
    } catch {
      /* ignore */
    }
  }, []);

  const fetchTTSAudios = useCallback(async (scriptId: number) => {
    try {
      const res = await ttsApi.listAudio(scriptId);
      const data = Array.isArray(res.data) ? res.data : res.data.items ?? [];
      setTtsAudios(data);
    } catch {
      setTtsAudios([]);
    }
  }, []);

  useEffect(() => {
    (async () => {
      setLoading(true);
      await Promise.all([fetchScripts(), fetchIdeas()]);
      setLoading(false);
    })();
  }, [fetchScripts, fetchIdeas]);

  // When selection changes, populate editor and fetch TTS audios
  useEffect(() => {
    if (selectedScript) {
      setEditorContent(selectedScript.content_text);
      setEditorIdeaId(selectedScript.idea_id?.toString() ?? "");
      setEditorStatus(selectedScript.status);
      setIsNewScript(false);
      fetchTTSAudios(selectedScript.id);
    }
  }, [selectedScriptId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Poll TTS audio statuses that are pending/processing
  useEffect(() => {
    const inProgress = ttsAudios.filter(
      (a) => a.status === "pending" || a.status === "processing"
    );
    if (inProgress.length === 0 || !selectedScriptId) return;

    const interval = setInterval(() => {
      fetchTTSAudios(selectedScriptId);
    }, 3000);

    return () => clearInterval(interval);
  }, [ttsAudios, selectedScriptId, fetchTTSAudios]);

  // -----------------------------------------------------------------------
  // Handlers
  // -----------------------------------------------------------------------
  const handleCreateNew = () => {
    setSelectedScriptId(null);
    setEditorContent("");
    setEditorIdeaId("");
    setEditorStatus("draft");
    setIsNewScript(true);
    setTtsAudios([]);
  };

  const handleSave = async () => {
    if (!editorContent.trim()) return;
    setSaving(true);
    try {
      const payload: { content_text: string; idea_id?: number } = {
        content_text: editorContent,
      };
      if (editorIdeaId) payload.idea_id = Number(editorIdeaId);

      if (isNewScript) {
        const res = await scriptsApi.create(payload);
        const created = res.data;
        setSelectedScriptId(created.id);
        setIsNewScript(false);
      } else if (selectedScriptId) {
        await scriptsApi.update(selectedScriptId, payload);
      }
      await fetchScripts();
    } catch (err) {
      console.error("Save error:", err);
    } finally {
      setSaving(false);
    }
  };

  const handleApprove = async () => {
    if (!selectedScriptId) return;
    setSaving(true);
    try {
      await scriptsApi.update(selectedScriptId, { status: "approved" });
      setEditorStatus("approved");
      await fetchScripts();
    } catch (err) {
      console.error("Approve error:", err);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await scriptsApi.delete(id);
      if (selectedScriptId === id) {
        setSelectedScriptId(null);
        setEditorContent("");
        setIsNewScript(false);
        setTtsAudios([]);
      }
      await fetchScripts();
    } catch (err) {
      console.error("Delete error:", err);
    }
  };

  // ----- TTS handlers -----
  const handleGenerateAudio = async () => {
    if (!selectedScriptId) return;
    const voice = VIETNAMESE_VOICES.find((v) => v.name === selectedVoice);
    if (!voice) return;

    setGenerating(true);
    try {
      await ttsApi.generate({
        script_id: selectedScriptId,
        voice_name: voice.name,
        voice_gender: voice.gender.toLowerCase(),
        speed_rate: ttsSpeed,
      });
      await fetchTTSAudios(selectedScriptId);
    } catch (err) {
      console.error("TTS generate error:", err);
    } finally {
      setGenerating(false);
    }
  };

  const handlePlayAudio = (audioId: number) => {
    if (playingAudioId === audioId) {
      audioRef.current?.pause();
      setPlayingAudioId(null);
      return;
    }

    if (audioRef.current) {
      audioRef.current.pause();
    }
    const audio = new Audio(ttsApi.downloadUrl(audioId));
    audio.onended = () => setPlayingAudioId(null);
    audio.onerror = () => setPlayingAudioId(null);
    audio.play();
    audioRef.current = audio;
    setPlayingAudioId(audioId);
  };

  const handleSelectAudio = async (audioId: number) => {
    try {
      await ttsApi.selectAudio(audioId);
      if (selectedScriptId) await fetchTTSAudios(selectedScriptId);
    } catch (err) {
      console.error("Select audio error:", err);
    }
  };

  const handleDeleteAudio = async (audioId: number) => {
    try {
      if (playingAudioId === audioId) {
        audioRef.current?.pause();
        setPlayingAudioId(null);
      }
      await ttsApi.deleteAudio(audioId);
      if (selectedScriptId) await fetchTTSAudios(selectedScriptId);
    } catch (err) {
      console.error("Delete audio error:", err);
    }
  };

  // -----------------------------------------------------------------------
  // Filtered scripts list
  // -----------------------------------------------------------------------
  const filteredScripts = scripts.filter((s) => {
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      if (!s.content_text.toLowerCase().includes(q)) return false;
    }
    return true;
  });

  const ideaLookup = useMemo(() => {
    const map: Record<number, Idea> = {};
    ideas.forEach((i) => (map[i.id] = i));
    return map;
  }, [ideas]);

  // -----------------------------------------------------------------------
  // Render
  // -----------------------------------------------------------------------
  if (loading) {
    return (
      <div className="flex h-full items-center justify-center bg-gray-900">
        <Loader2 className="h-8 w-8 animate-spin text-purple-400" />
      </div>
    );
  }

  return (
    <div className="flex h-full bg-gray-900 text-gray-100">
      {/* ================================================================= */}
      {/* LEFT PANEL – Script List                                          */}
      {/* ================================================================= */}
      <aside className="flex w-80 flex-shrink-0 flex-col border-r border-gray-700 bg-gray-800">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-gray-700 px-4 py-3">
          <h2 className="text-lg font-semibold">Scripts</h2>
          <button
            onClick={handleCreateNew}
            className="flex items-center gap-1.5 rounded-lg bg-purple-600 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-purple-500"
          >
            <Plus className="h-4 w-4" />
            Create Script
          </button>
        </div>

        {/* Search */}
        <div className="px-4 pt-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              placeholder="Search scripts..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-lg border border-gray-600 bg-gray-700 py-2 pl-9 pr-3 text-sm text-gray-200 placeholder-gray-400 focus:border-purple-500 focus:outline-none focus:ring-1 focus:ring-purple-500"
            />
          </div>
        </div>

        {/* Filters */}
        <div className="flex gap-2 px-4 py-3">
          <select
            value={filterIdeaId}
            onChange={(e) => setFilterIdeaId(e.target.value)}
            className="flex-1 rounded-lg border border-gray-600 bg-gray-700 px-2 py-1.5 text-xs text-gray-200 focus:border-purple-500 focus:outline-none"
          >
            <option value="">All Ideas</option>
            {ideas.map((idea) => (
              <option key={idea.id} value={idea.id}>
                {idea.title}
              </option>
            ))}
          </select>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="w-28 rounded-lg border border-gray-600 bg-gray-700 px-2 py-1.5 text-xs text-gray-200 focus:border-purple-500 focus:outline-none"
          >
            <option value="">All Status</option>
            <option value="draft">Draft</option>
            <option value="approved">Approved</option>
          </select>
        </div>

        {/* Script list */}
        <div className="flex-1 overflow-y-auto px-2 pb-2">
          {filteredScripts.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-gray-500">
              <FileText className="mb-2 h-8 w-8" />
              <p className="text-sm">No scripts found</p>
            </div>
          ) : (
            filteredScripts.map((script) => {
              const idea = script.idea_id ? ideaLookup[script.idea_id] : null;
              return (
                <button
                  key={script.id}
                  onClick={() => {
                    setIsNewScript(false);
                    setSelectedScriptId(script.id);
                  }}
                  className={cn(
                    "mb-1 w-full rounded-lg px-3 py-3 text-left transition",
                    selectedScriptId === script.id
                      ? "bg-purple-600/20 border border-purple-500/40"
                      : "hover:bg-gray-700/60 border border-transparent"
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="truncate text-sm font-medium text-gray-200">
                      Script #{script.id}
                    </span>
                    <span
                      className={cn(
                        "rounded-full border px-2 py-0.5 text-[10px] font-medium uppercase",
                        STATUS_COLORS[script.status] ?? STATUS_COLORS.draft
                      )}
                    >
                      {script.status}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs text-gray-400">
                    {script.content_text || "Empty script"}
                  </p>
                  <div className="mt-2 flex items-center gap-3 text-[11px] text-gray-500">
                    {idea && (
                      <span className="truncate max-w-[120px]">
                        {idea.title}
                      </span>
                    )}
                    <span>{script.word_count ?? 0} words</span>
                    <span>{formatDate(script.created_at)}</span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* ================================================================= */}
      {/* RIGHT PANEL – Editor + TTS                                        */}
      {/* ================================================================= */}
      <main className="flex flex-1 flex-col overflow-y-auto">
        {!selectedScriptId && !isNewScript ? (
          /* Empty state */
          <div className="flex flex-1 flex-col items-center justify-center text-gray-500">
            <FileText className="mb-3 h-12 w-12" />
            <p className="text-lg font-medium">Select or create a script</p>
            <p className="mt-1 text-sm">
              Choose a script from the list or create a new one to get started.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-6 p-6">
            {/* ----- Header row ----- */}
            <div className="flex items-center justify-between">
              <h1 className="text-xl font-bold">
                {isNewScript ? "New Script" : `Script #${selectedScriptId}`}
              </h1>
              <div className="flex items-center gap-3">
                {!isNewScript && (
                  <span
                    className={cn(
                      "rounded-full border px-3 py-1 text-xs font-semibold uppercase",
                      STATUS_COLORS[editorStatus] ?? STATUS_COLORS.draft
                    )}
                  >
                    {editorStatus}
                  </span>
                )}
                <button
                  onClick={handleSave}
                  disabled={saving || !editorContent.trim()}
                  className="flex items-center gap-1.5 rounded-lg bg-purple-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-purple-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {saving ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  Save
                </button>
                {!isNewScript && editorStatus !== "approved" && (
                  <button
                    onClick={handleApprove}
                    disabled={saving}
                    className="flex items-center gap-1.5 rounded-lg bg-green-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-green-500 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <CheckCircle className="h-4 w-4" />
                    Approve
                  </button>
                )}
              </div>
            </div>

            {/* ----- Linked idea selector ----- */}
            <div>
              <label className="mb-1.5 block text-sm font-medium text-gray-300">
                Linked Idea
              </label>
              <div className="relative">
                <select
                  value={editorIdeaId}
                  onChange={(e) => setEditorIdeaId(e.target.value)}
                  className="w-full appearance-none rounded-lg border border-gray-600 bg-gray-800 px-4 py-2.5 pr-10 text-sm text-gray-200 focus:border-purple-500 focus:outline-none focus:ring-1 focus:ring-purple-500"
                >
                  <option value="">No linked idea</option>
                  {ideas.map((idea) => (
                    <option key={idea.id} value={idea.id}>
                      {idea.title}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              </div>
            </div>

            {/* ----- Script Editor ----- */}
            <div>
              <label className="mb-1.5 block text-sm font-medium text-gray-300">
                Script Content (Vietnamese)
              </label>
              <textarea
                value={editorContent}
                onChange={(e) => setEditorContent(e.target.value)}
                rows={14}
                placeholder="Nhap noi dung kich ban tai day..."
                className="w-full resize-y rounded-lg border border-gray-600 bg-gray-800 p-4 text-sm leading-relaxed text-gray-200 placeholder-gray-500 focus:border-purple-500 focus:outline-none focus:ring-1 focus:ring-purple-500"
              />

              {/* Stats bar */}
              <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-gray-400">
                <div className="flex items-center gap-1.5">
                  <Type className="h-3.5 w-3.5" />
                  <span>
                    {charCount.toLocaleString()} character
                    {charCount !== 1 ? "s" : ""}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Hash className="h-3.5 w-3.5" />
                  <span>
                    {wordCount.toLocaleString()} word
                    {wordCount !== 1 ? "s" : ""}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5" />
                  <span>~{formatSeconds(duration)} estimated</span>
                </div>
              </div>
            </div>

            {/* ============================================================= */}
            {/* TTS Section                                                    */}
            {/* ============================================================= */}
            {!isNewScript && selectedScriptId && (
              <div className="rounded-xl border border-gray-700 bg-gray-800 p-5">
                <h2 className="mb-4 flex items-center gap-2 text-base font-semibold text-gray-100">
                  <Volume2 className="h-5 w-5 text-purple-400" />
                  Text-to-Speech
                </h2>

                {/* Controls */}
                <div className="grid gap-4 sm:grid-cols-3">
                  {/* Voice selector */}
                  <div>
                    <label className="mb-1 block text-xs font-medium text-gray-400">
                      Voice
                    </label>
                    <div className="relative">
                      <select
                        value={selectedVoice}
                        onChange={(e) => setSelectedVoice(e.target.value)}
                        className="w-full appearance-none rounded-lg border border-gray-600 bg-gray-700 px-3 py-2 pr-9 text-sm text-gray-200 focus:border-purple-500 focus:outline-none"
                      >
                        {VIETNAMESE_VOICES.map((v) => (
                          <option key={v.name} value={v.name}>
                            {v.name} ({v.gender})
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                    </div>
                  </div>

                  {/* Speed slider */}
                  <div>
                    <label className="mb-1 block text-xs font-medium text-gray-400">
                      Speed: {ttsSpeed.toFixed(1)}x
                    </label>
                    <input
                      type="range"
                      min={0.5}
                      max={2.0}
                      step={0.1}
                      value={ttsSpeed}
                      onChange={(e) => setTtsSpeed(parseFloat(e.target.value))}
                      className="mt-1 w-full accent-purple-500"
                    />
                    <div className="flex justify-between text-[10px] text-gray-500">
                      <span>0.5x</span>
                      <span>1.0x</span>
                      <span>2.0x</span>
                    </div>
                  </div>

                  {/* Generate button */}
                  <div className="flex items-end">
                    <button
                      onClick={handleGenerateAudio}
                      disabled={generating || !editorContent.trim()}
                      className="flex w-full items-center justify-center gap-2 rounded-lg bg-purple-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-purple-500 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {generating ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Mic className="h-4 w-4" />
                      )}
                      Generate Audio
                    </button>
                  </div>
                </div>

                {/* Audio variants list */}
                <div className="mt-5">
                  {ttsAudios.length === 0 ? (
                    <p className="py-6 text-center text-sm text-gray-500">
                      No audio generated yet. Choose a voice and click
                      &quot;Generate Audio&quot;.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      <h3 className="mb-2 text-xs font-medium uppercase tracking-wider text-gray-500">
                        Generated Variants ({ttsAudios.length})
                      </h3>
                      {ttsAudios.map((audio) => (
                        <div
                          key={audio.id}
                          className={cn(
                            "flex items-center gap-3 rounded-lg border px-4 py-3 transition",
                            audio.is_selected
                              ? "border-purple-500/50 bg-purple-500/10"
                              : "border-gray-600 bg-gray-700/50"
                          )}
                        >
                          {/* Play / pause */}
                          <button
                            onClick={() => handlePlayAudio(audio.id)}
                            disabled={audio.status !== "completed"}
                            className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-gray-600 text-white transition hover:bg-gray-500 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            {playingAudioId === audio.id ? (
                              <Pause className="h-4 w-4" />
                            ) : (
                              <Play className="ml-0.5 h-4 w-4" />
                            )}
                          </button>

                          {/* Info */}
                          <div className="flex-1 min-w-0">
                            <p className="truncate text-sm font-medium text-gray-200">
                              {audio.voice_name}
                            </p>
                            <p className="text-xs text-gray-400">
                              {audio.voice_gender} &middot; {audio.speed_rate}x
                            </p>
                          </div>

                          {/* Status badge */}
                          <span
                            className={cn(
                              "flex-shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-medium uppercase",
                              TTS_STATUS_COLORS[audio.status] ??
                                TTS_STATUS_COLORS.pending
                            )}
                          >
                            {audio.status === "processing" && (
                              <Loader2 className="mr-1 inline h-3 w-3 animate-spin" />
                            )}
                            {audio.status}
                          </span>

                          {/* Select radio */}
                          <button
                            onClick={() => handleSelectAudio(audio.id)}
                            disabled={audio.status !== "completed"}
                            title="Select as best variant"
                            className={cn(
                              "flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full border-2 transition",
                              audio.is_selected
                                ? "border-purple-500 bg-purple-500"
                                : "border-gray-500 hover:border-purple-400",
                              audio.status !== "completed" &&
                                "cursor-not-allowed opacity-40"
                            )}
                          >
                            {audio.is_selected && (
                              <div className="h-2 w-2 rounded-full bg-white" />
                            )}
                          </button>

                          {/* Delete */}
                          <button
                            onClick={() => handleDeleteAudio(audio.id)}
                            className="flex-shrink-0 rounded p-1 text-gray-400 transition hover:bg-red-500/20 hover:text-red-400"
                            title="Delete audio"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ----- Danger zone: delete script ----- */}
            {!isNewScript && selectedScriptId && (
              <div className="flex justify-end">
                <button
                  onClick={() => handleDelete(selectedScriptId)}
                  className="flex items-center gap-1.5 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2 text-sm font-medium text-red-400 transition hover:bg-red-500/20"
                >
                  <Trash2 className="h-4 w-4" />
                  Delete Script
                </button>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
