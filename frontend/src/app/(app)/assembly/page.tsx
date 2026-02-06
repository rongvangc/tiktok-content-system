"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import {
  Plus,
  Upload,
  Play,
  Download,
  Trash2,
  Loader2,
  Film,
  FileText,
  Search,
  X,
  ChevronDown,
  AlertCircle,
  CheckCircle2,
  Clock,
  Monitor,
  Settings,
  Type,
  Layers,
} from "lucide-react";
import { assemblyApi, scriptsApi, ttsApi, ideasApi } from "@/lib/api";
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
  status: string;
  created_at: string;
}

interface TTSAudio {
  id: number;
  script_id: number;
  voice_name: string;
  voice_gender: string;
  speed_rate: number;
  status: string;
  is_selected: boolean;
}

interface CaptionEntry {
  id: string;
  text: string;
  start_time: number;
  end_time: number;
  position: "top" | "center" | "bottom";
}

interface OverlayConfig {
  captions: CaptionEntry[];
  intro_text: string;
  outro_text: string;
  cta_text: string;
}

interface VideoProject {
  id: number;
  idea_id: number | null;
  script_id: number | null;
  tts_audio_id: number | null;
  source_clips: string[];
  overlay_config: OverlayConfig | null;
  status: string;
  output_url: string | null;
  created_at: string;
  updated_at: string;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const PROJECT_STATUS_COLORS: Record<string, string> = {
  draft: "bg-gray-500/20 text-gray-400 border-gray-500/30",
  rendering: "bg-blue-500/20 text-blue-400 border-blue-500/30",
  ready: "bg-green-500/20 text-green-400 border-green-500/30",
  failed: "bg-red-500/20 text-red-400 border-red-500/30",
};

const PROJECT_STATUS_ICONS: Record<string, React.ReactNode> = {
  draft: null,
  rendering: <Loader2 className="h-3 w-3 animate-spin" />,
  ready: <CheckCircle2 className="h-3 w-3" />,
  failed: <AlertCircle className="h-3 w-3" />,
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
let captionIdCounter = 0;
function newCaptionId(): string {
  captionIdCounter += 1;
  return `cap_${Date.now()}_${captionIdCounter}`;
}

function emptyCaption(): CaptionEntry {
  return {
    id: newCaptionId(),
    text: "",
    start_time: 0,
    end_time: 5,
    position: "bottom",
  };
}

function emptyOverlay(): OverlayConfig {
  return {
    captions: [],
    intro_text: "",
    outro_text: "",
    cta_text: "",
  };
}

// ===========================================================================
// Component
// ===========================================================================
export default function AssemblyPage() {
  // ----- Data state -----
  const [projects, setProjects] = useState<VideoProject[]>([]);
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [scripts, setScripts] = useState<Script[]>([]);
  const [ttsAudios, setTtsAudios] = useState<TTSAudio[]>([]);
  const [loading, setLoading] = useState(true);

  // ----- Selection -----
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(
    null
  );
  const [filterStatus, setFilterStatus] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  // ----- Builder state -----
  const [isNewProject, setIsNewProject] = useState(false);
  const [builderIdeaId, setBuilderIdeaId] = useState<string>("");
  const [builderScriptId, setBuilderScriptId] = useState<string>("");
  const [builderTtsId, setBuilderTtsId] = useState<string>("");
  const [uploadedClips, setUploadedClips] = useState<
    { filename: string; path: string }[]
  >([]);
  const [overlay, setOverlay] = useState<OverlayConfig>(emptyOverlay());
  const [rendering, setRendering] = useState(false);
  const [uploading, setUploading] = useState(false);

  // Drag state
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // ----- Derived -----
  const selectedProject =
    projects.find((p) => p.id === selectedProjectId) ?? null;

  const ideaLookup = useMemo(() => {
    const map: Record<number, Idea> = {};
    ideas.forEach((i) => (map[i.id] = i));
    return map;
  }, [ideas]);

  // -----------------------------------------------------------------------
  // Data fetching
  // -----------------------------------------------------------------------
  const fetchProjects = useCallback(async () => {
    try {
      const params: Record<string, string> = {};
      if (filterStatus) params.status = filterStatus;
      const res = await assemblyApi.list(params);
      const data = Array.isArray(res.data) ? res.data : res.data.items ?? [];
      setProjects(data);
    } catch {
      /* ignore */
    }
  }, [filterStatus]);

  const fetchIdeas = useCallback(async () => {
    try {
      const res = await ideasApi.list({ page_size: 200 });
      const data = Array.isArray(res.data) ? res.data : res.data.items ?? [];
      setIdeas(data);
    } catch {
      /* ignore */
    }
  }, []);

  const fetchScripts = useCallback(async () => {
    try {
      const res = await scriptsApi.list();
      const data = Array.isArray(res.data) ? res.data : res.data.items ?? [];
      setScripts(data);
    } catch {
      /* ignore */
    }
  }, []);

  const fetchTTSAudios = useCallback(async (scriptId: number) => {
    try {
      const res = await ttsApi.listAudio(scriptId);
      const data = Array.isArray(res.data) ? res.data : res.data.items ?? [];
      setTtsAudios(data.filter((a: TTSAudio) => a.status === "completed"));
    } catch {
      setTtsAudios([]);
    }
  }, []);

  useEffect(() => {
    (async () => {
      setLoading(true);
      await Promise.all([fetchProjects(), fetchIdeas(), fetchScripts()]);
      setLoading(false);
    })();
  }, [fetchProjects, fetchIdeas, fetchScripts]);

  // When script changes, load its TTS audios
  useEffect(() => {
    if (builderScriptId) {
      fetchTTSAudios(Number(builderScriptId));
    } else {
      setTtsAudios([]);
    }
  }, [builderScriptId, fetchTTSAudios]);

  // Populate builder when selecting a project
  useEffect(() => {
    if (selectedProject) {
      setBuilderIdeaId(selectedProject.idea_id?.toString() ?? "");
      setBuilderScriptId(selectedProject.script_id?.toString() ?? "");
      setBuilderTtsId(selectedProject.tts_audio_id?.toString() ?? "");
      setUploadedClips(
        (selectedProject.source_clips ?? []).map((path) => ({
          filename: path.split("/").pop() ?? path,
          path,
        }))
      );
      setOverlay(selectedProject.overlay_config ?? emptyOverlay());
      setIsNewProject(false);
    }
  }, [selectedProjectId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Poll rendering status
  useEffect(() => {
    if (!selectedProject || selectedProject.status !== "rendering") return;

    const interval = setInterval(async () => {
      try {
        const res = await assemblyApi.getStatus(selectedProject.id);
        const updated = res.data;
        setProjects((prev) =>
          prev.map((p) => (p.id === updated.id ? updated : p))
        );
        if (updated.status !== "rendering") {
          clearInterval(interval);
        }
      } catch {
        /* ignore */
      }
    }, 3000);

    return () => clearInterval(interval);
  }, [selectedProject?.id, selectedProject?.status]); // eslint-disable-line react-hooks/exhaustive-deps

  // -----------------------------------------------------------------------
  // Handlers
  // -----------------------------------------------------------------------
  const handleNewProject = () => {
    setSelectedProjectId(null);
    setBuilderIdeaId("");
    setBuilderScriptId("");
    setBuilderTtsId("");
    setUploadedClips([]);
    setOverlay(emptyOverlay());
    setIsNewProject(true);
  };

  const handleFileUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const res = await assemblyApi.uploadClip(file);
        const clipPath =
          res.data.path ?? res.data.filename ?? res.data.url ?? file.name;
        setUploadedClips((prev) => [
          ...prev,
          { filename: file.name, path: clipPath },
        ]);
      }
    } catch (err) {
      console.error("Upload error:", err);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    handleFileUpload(e.dataTransfer.files);
  };

  const handleRemoveClip = (index: number) => {
    setUploadedClips((prev) => prev.filter((_, i) => i !== index));
  };

  // ----- Caption handlers -----
  const addCaption = () => {
    setOverlay((prev) => ({
      ...prev,
      captions: [...prev.captions, emptyCaption()],
    }));
  };

  const removeCaption = (id: string) => {
    setOverlay((prev) => ({
      ...prev,
      captions: prev.captions.filter((c) => c.id !== id),
    }));
  };

  const updateCaption = (
    id: string,
    field: keyof CaptionEntry,
    value: string | number
  ) => {
    setOverlay((prev) => ({
      ...prev,
      captions: prev.captions.map((c) =>
        c.id === id ? { ...c, [field]: value } : c
      ),
    }));
  };

  // ----- Render -----
  const handleRender = async () => {
    setRendering(true);
    try {
      const payload: {
        idea_id?: number;
        script_id?: number;
        tts_audio_id?: number;
        source_clips?: string[];
        overlay_config?: OverlayConfig;
      } = {};
      if (builderIdeaId) payload.idea_id = Number(builderIdeaId);
      if (builderScriptId) payload.script_id = Number(builderScriptId);
      if (builderTtsId) payload.tts_audio_id = Number(builderTtsId);
      if (uploadedClips.length > 0)
        payload.source_clips = uploadedClips.map((c) => c.path);
      if (
        overlay.captions.length > 0 ||
        overlay.intro_text ||
        overlay.outro_text ||
        overlay.cta_text
      ) {
        payload.overlay_config = overlay;
      }

      const res = await assemblyApi.render(payload);
      const created = res.data;
      setSelectedProjectId(created.id);
      setIsNewProject(false);
      await fetchProjects();
    } catch (err) {
      console.error("Render error:", err);
    } finally {
      setRendering(false);
    }
  };

  const handleDeleteProject = async (id: number) => {
    try {
      await assemblyApi.delete(id);
      if (selectedProjectId === id) {
        setSelectedProjectId(null);
        setIsNewProject(false);
      }
      await fetchProjects();
    } catch (err) {
      console.error("Delete project error:", err);
    }
  };

  // -----------------------------------------------------------------------
  // Filtered list
  // -----------------------------------------------------------------------
  const filteredProjects = projects.filter((p) => {
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const idea = p.idea_id ? ideaLookup[p.idea_id] : null;
      const ideaTitle = idea?.title?.toLowerCase() ?? "";
      if (
        !ideaTitle.includes(q) &&
        !`project #${p.id}`.includes(q) &&
        !p.status.includes(q)
      )
        return false;
    }
    return true;
  });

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
      {/* LEFT PANEL – Project List                                         */}
      {/* ================================================================= */}
      <aside className="flex w-80 flex-shrink-0 flex-col border-r border-gray-700 bg-gray-800">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-gray-700 px-4 py-3">
          <h2 className="text-lg font-semibold">Assembly</h2>
          <button
            onClick={handleNewProject}
            className="flex items-center gap-1.5 rounded-lg bg-purple-600 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-purple-500"
          >
            <Plus className="h-4 w-4" />
            New Project
          </button>
        </div>

        {/* Search */}
        <div className="px-4 pt-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              placeholder="Search projects..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-lg border border-gray-600 bg-gray-700 py-2 pl-9 pr-3 text-sm text-gray-200 placeholder-gray-400 focus:border-purple-500 focus:outline-none focus:ring-1 focus:ring-purple-500"
            />
          </div>
        </div>

        {/* Filter */}
        <div className="px-4 py-3">
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="w-full rounded-lg border border-gray-600 bg-gray-700 px-2 py-1.5 text-xs text-gray-200 focus:border-purple-500 focus:outline-none"
          >
            <option value="">All Statuses</option>
            <option value="draft">Draft</option>
            <option value="rendering">Rendering</option>
            <option value="ready">Ready</option>
            <option value="failed">Failed</option>
          </select>
        </div>

        {/* Project list */}
        <div className="flex-1 overflow-y-auto px-2 pb-2">
          {filteredProjects.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-gray-500">
              <Film className="mb-2 h-8 w-8" />
              <p className="text-sm">No projects found</p>
            </div>
          ) : (
            filteredProjects.map((project) => {
              const idea = project.idea_id
                ? ideaLookup[project.idea_id]
                : null;
              return (
                <button
                  key={project.id}
                  onClick={() => {
                    setIsNewProject(false);
                    setSelectedProjectId(project.id);
                  }}
                  className={cn(
                    "mb-1 w-full rounded-lg px-3 py-3 text-left transition",
                    selectedProjectId === project.id
                      ? "bg-purple-600/20 border border-purple-500/40"
                      : "hover:bg-gray-700/60 border border-transparent"
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="truncate text-sm font-medium text-gray-200">
                      Project #{project.id}
                    </span>
                    <span
                      className={cn(
                        "flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium uppercase",
                        PROJECT_STATUS_COLORS[project.status] ??
                          PROJECT_STATUS_COLORS.draft
                      )}
                    >
                      {PROJECT_STATUS_ICONS[project.status]}
                      {project.status}
                    </span>
                  </div>
                  {idea && (
                    <p className="mt-1 truncate text-xs text-gray-400">
                      {idea.title}
                    </p>
                  )}
                  <div className="mt-2 flex items-center gap-3 text-[11px] text-gray-500">
                    <span>
                      {project.source_clips?.length ?? 0} clip
                      {(project.source_clips?.length ?? 0) !== 1 ? "s" : ""}
                    </span>
                    <span>{formatDate(project.created_at)}</span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* ================================================================= */}
      {/* RIGHT PANEL – Project Builder                                     */}
      {/* ================================================================= */}
      <main className="flex flex-1 flex-col overflow-y-auto">
        {!selectedProjectId && !isNewProject ? (
          <div className="flex flex-1 flex-col items-center justify-center text-gray-500">
            <Film className="mb-3 h-12 w-12" />
            <p className="text-lg font-medium">Select or create a project</p>
            <p className="mt-1 text-sm">
              Choose a project from the list or create a new one.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-6 p-6">
            {/* Header */}
            <div className="flex items-center justify-between">
              <h1 className="text-xl font-bold">
                {isNewProject
                  ? "New Project"
                  : `Project #${selectedProjectId}`}
              </h1>
              {selectedProject && (
                <span
                  className={cn(
                    "flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold uppercase",
                    PROJECT_STATUS_COLORS[selectedProject.status] ??
                      PROJECT_STATUS_COLORS.draft
                  )}
                >
                  {PROJECT_STATUS_ICONS[selectedProject.status]}
                  {selectedProject.status}
                </span>
              )}
            </div>

            {/* ----------------------------------------------------------- */}
            {/* Linked selectors                                             */}
            {/* ----------------------------------------------------------- */}
            <div className="grid gap-4 sm:grid-cols-3">
              {/* Idea */}
              <div>
                <label className="mb-1.5 block text-sm font-medium text-gray-300">
                  Linked Idea
                </label>
                <div className="relative">
                  <select
                    value={builderIdeaId}
                    onChange={(e) => setBuilderIdeaId(e.target.value)}
                    className="w-full appearance-none rounded-lg border border-gray-600 bg-gray-800 px-3 py-2.5 pr-9 text-sm text-gray-200 focus:border-purple-500 focus:outline-none focus:ring-1 focus:ring-purple-500"
                  >
                    <option value="">None</option>
                    {ideas.map((idea) => (
                      <option key={idea.id} value={idea.id}>
                        {idea.title}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                </div>
              </div>

              {/* Script */}
              <div>
                <label className="mb-1.5 block text-sm font-medium text-gray-300">
                  Linked Script
                </label>
                <div className="relative">
                  <select
                    value={builderScriptId}
                    onChange={(e) => {
                      setBuilderScriptId(e.target.value);
                      setBuilderTtsId("");
                    }}
                    className="w-full appearance-none rounded-lg border border-gray-600 bg-gray-800 px-3 py-2.5 pr-9 text-sm text-gray-200 focus:border-purple-500 focus:outline-none focus:ring-1 focus:ring-purple-500"
                  >
                    <option value="">None</option>
                    {scripts.map((s) => (
                      <option key={s.id} value={s.id}>
                        Script #{s.id}{" "}
                        {s.content_text
                          ? `- ${s.content_text.slice(0, 40)}...`
                          : ""}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                </div>
              </div>

              {/* TTS Audio */}
              <div>
                <label className="mb-1.5 block text-sm font-medium text-gray-300">
                  TTS Audio
                </label>
                <div className="relative">
                  <select
                    value={builderTtsId}
                    onChange={(e) => setBuilderTtsId(e.target.value)}
                    disabled={!builderScriptId}
                    className="w-full appearance-none rounded-lg border border-gray-600 bg-gray-800 px-3 py-2.5 pr-9 text-sm text-gray-200 focus:border-purple-500 focus:outline-none focus:ring-1 focus:ring-purple-500 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <option value="">None</option>
                    {ttsAudios.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.voice_name} ({a.voice_gender}) {a.speed_rate}x
                        {a.is_selected ? " [Selected]" : ""}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                </div>
              </div>
            </div>

            {/* ----------------------------------------------------------- */}
            {/* Clip Upload Area                                             */}
            {/* ----------------------------------------------------------- */}
            <div className="rounded-xl border border-gray-700 bg-gray-800 p-5">
              <h2 className="mb-3 flex items-center gap-2 text-base font-semibold text-gray-100">
                <Layers className="h-5 w-5 text-purple-400" />
                Source Clips
              </h2>

              {/* Drop zone */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={cn(
                  "flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-6 py-10 transition",
                  dragOver
                    ? "border-purple-500 bg-purple-500/10"
                    : "border-gray-600 hover:border-gray-500 hover:bg-gray-700/30"
                )}
              >
                {uploading ? (
                  <Loader2 className="mb-2 h-8 w-8 animate-spin text-purple-400" />
                ) : (
                  <Upload className="mb-2 h-8 w-8 text-gray-500" />
                )}
                <p className="text-sm text-gray-400">
                  {uploading
                    ? "Uploading..."
                    : "Drag & drop clips here, or click to browse"}
                </p>
                <p className="mt-1 text-xs text-gray-500">
                  MP4, MOV, AVI supported
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept="video/*"
                  className="hidden"
                  onChange={(e) => handleFileUpload(e.target.files)}
                />
              </div>

              {/* Uploaded clips list */}
              {uploadedClips.length > 0 && (
                <div className="mt-4 space-y-2">
                  {uploadedClips.map((clip, idx) => (
                    <div
                      key={`${clip.path}-${idx}`}
                      className="flex items-center gap-3 rounded-lg border border-gray-600 bg-gray-700/50 px-3 py-2"
                    >
                      <Film className="h-4 w-4 flex-shrink-0 text-gray-400" />
                      <span className="flex-1 truncate text-sm text-gray-300">
                        {clip.filename}
                      </span>
                      <button
                        onClick={() => handleRemoveClip(idx)}
                        className="flex-shrink-0 rounded p-1 text-gray-400 transition hover:bg-red-500/20 hover:text-red-400"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* ----------------------------------------------------------- */}
            {/* Overlay Configuration                                        */}
            {/* ----------------------------------------------------------- */}
            <div className="rounded-xl border border-gray-700 bg-gray-800 p-5">
              <h2 className="mb-4 flex items-center gap-2 text-base font-semibold text-gray-100">
                <Type className="h-5 w-5 text-purple-400" />
                Overlay Configuration
              </h2>

              {/* Captions */}
              <div className="mb-5">
                <div className="mb-2 flex items-center justify-between">
                  <label className="text-sm font-medium text-gray-300">
                    Captions
                  </label>
                  <button
                    onClick={addCaption}
                    className="flex items-center gap-1 rounded-md bg-gray-700 px-2.5 py-1 text-xs font-medium text-gray-300 transition hover:bg-gray-600"
                  >
                    <Plus className="h-3 w-3" />
                    Add Caption
                  </button>
                </div>

                {overlay.captions.length === 0 ? (
                  <p className="py-4 text-center text-xs text-gray-500">
                    No captions added. Click &quot;Add Caption&quot; to create
                    one.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {overlay.captions.map((cap) => (
                      <div
                        key={cap.id}
                        className="rounded-lg border border-gray-600 bg-gray-700/40 p-3"
                      >
                        <div className="mb-2 flex items-start gap-2">
                          <input
                            type="text"
                            placeholder="Caption text..."
                            value={cap.text}
                            onChange={(e) =>
                              updateCaption(cap.id, "text", e.target.value)
                            }
                            className="flex-1 rounded-md border border-gray-600 bg-gray-800 px-3 py-1.5 text-sm text-gray-200 placeholder-gray-500 focus:border-purple-500 focus:outline-none"
                          />
                          <button
                            onClick={() => removeCaption(cap.id)}
                            className="flex-shrink-0 rounded p-1 text-gray-400 transition hover:bg-red-500/20 hover:text-red-400"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          <div>
                            <label className="mb-0.5 block text-[10px] uppercase tracking-wider text-gray-500">
                              Start (s)
                            </label>
                            <input
                              type="number"
                              min={0}
                              step={0.1}
                              value={cap.start_time}
                              onChange={(e) =>
                                updateCaption(
                                  cap.id,
                                  "start_time",
                                  parseFloat(e.target.value) || 0
                                )
                              }
                              className="w-full rounded-md border border-gray-600 bg-gray-800 px-2 py-1 text-xs text-gray-200 focus:border-purple-500 focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="mb-0.5 block text-[10px] uppercase tracking-wider text-gray-500">
                              End (s)
                            </label>
                            <input
                              type="number"
                              min={0}
                              step={0.1}
                              value={cap.end_time}
                              onChange={(e) =>
                                updateCaption(
                                  cap.id,
                                  "end_time",
                                  parseFloat(e.target.value) || 0
                                )
                              }
                              className="w-full rounded-md border border-gray-600 bg-gray-800 px-2 py-1 text-xs text-gray-200 focus:border-purple-500 focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="mb-0.5 block text-[10px] uppercase tracking-wider text-gray-500">
                              Position
                            </label>
                            <select
                              value={cap.position}
                              onChange={(e) =>
                                updateCaption(
                                  cap.id,
                                  "position",
                                  e.target.value
                                )
                              }
                              className="w-full rounded-md border border-gray-600 bg-gray-800 px-2 py-1 text-xs text-gray-200 focus:border-purple-500 focus:outline-none"
                            >
                              <option value="top">Top</option>
                              <option value="center">Center</option>
                              <option value="bottom">Bottom</option>
                            </select>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Intro / Outro / CTA */}
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-400">
                    Intro Text
                  </label>
                  <input
                    type="text"
                    placeholder="Welcome text..."
                    value={overlay.intro_text}
                    onChange={(e) =>
                      setOverlay((prev) => ({
                        ...prev,
                        intro_text: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-gray-600 bg-gray-700 px-3 py-2 text-sm text-gray-200 placeholder-gray-500 focus:border-purple-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-400">
                    Outro Text
                  </label>
                  <input
                    type="text"
                    placeholder="Ending text..."
                    value={overlay.outro_text}
                    onChange={(e) =>
                      setOverlay((prev) => ({
                        ...prev,
                        outro_text: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-gray-600 bg-gray-700 px-3 py-2 text-sm text-gray-200 placeholder-gray-500 focus:border-purple-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-400">
                    CTA Text
                  </label>
                  <input
                    type="text"
                    placeholder="Follow for more..."
                    value={overlay.cta_text}
                    onChange={(e) =>
                      setOverlay((prev) => ({
                        ...prev,
                        cta_text: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-gray-600 bg-gray-700 px-3 py-2 text-sm text-gray-200 placeholder-gray-500 focus:border-purple-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* ----------------------------------------------------------- */}
            {/* Output Settings                                              */}
            {/* ----------------------------------------------------------- */}
            <div className="rounded-xl border border-gray-700 bg-gray-800 p-5">
              <h2 className="mb-3 flex items-center gap-2 text-base font-semibold text-gray-100">
                <Settings className="h-5 w-5 text-purple-400" />
                Output Settings
              </h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex items-center gap-3 rounded-lg border border-gray-600 bg-gray-700/50 px-4 py-3">
                  <Monitor className="h-5 w-5 text-gray-400" />
                  <div>
                    <p className="text-xs text-gray-500">Resolution</p>
                    <p className="text-sm font-medium text-gray-200">
                      1080 x 1920 (9:16)
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 rounded-lg border border-gray-600 bg-gray-700/50 px-4 py-3">
                  <Settings className="h-5 w-5 text-gray-400" />
                  <div>
                    <p className="text-xs text-gray-500">Bitrate</p>
                    <p className="text-sm font-medium text-gray-200">8M</p>
                  </div>
                </div>
              </div>
            </div>

            {/* ----------------------------------------------------------- */}
            {/* Render / Download                                            */}
            {/* ----------------------------------------------------------- */}
            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={handleRender}
                disabled={rendering || uploadedClips.length === 0}
                className="flex items-center gap-2 rounded-lg bg-purple-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-purple-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {rendering ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Play className="h-4 w-4" />
                )}
                Render Video
              </button>

              {/* Rendering status */}
              {selectedProject?.status === "rendering" && (
                <div className="flex items-center gap-2 text-sm text-blue-400">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Rendering in progress...</span>
                </div>
              )}

              {selectedProject?.status === "failed" && (
                <div className="flex items-center gap-2 text-sm text-red-400">
                  <AlertCircle className="h-4 w-4" />
                  <span>Render failed. Please try again.</span>
                </div>
              )}

              {selectedProject?.status === "ready" && (
                <a
                  href={assemblyApi.downloadUrl(selectedProject.id)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 rounded-lg bg-green-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-green-500"
                >
                  <Download className="h-4 w-4" />
                  Download
                </a>
              )}
            </div>

            {/* Video preview */}
            {selectedProject?.status === "ready" &&
              selectedProject.output_url && (
                <div className="rounded-xl border border-gray-700 bg-gray-800 p-4">
                  <h3 className="mb-3 text-sm font-medium text-gray-300">
                    Preview
                  </h3>
                  <div className="flex justify-center">
                    <video
                      src={selectedProject.output_url}
                      controls
                      className="max-h-[480px] rounded-lg"
                      style={{ aspectRatio: "9/16" }}
                    />
                  </div>
                </div>
              )}

            {/* Delete project */}
            {!isNewProject && selectedProjectId && (
              <div className="flex justify-end">
                <button
                  onClick={() => handleDeleteProject(selectedProjectId)}
                  className="flex items-center gap-1.5 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2 text-sm font-medium text-red-400 transition hover:bg-red-500/20"
                >
                  <Trash2 className="h-4 w-4" />
                  Delete Project
                </button>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
