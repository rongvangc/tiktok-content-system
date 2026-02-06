import axios from "axios";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

const api = axios.create({
  baseURL: `${API_URL}/api`,
  headers: {
    "Content-Type": "application/json",
  },
});

// Auth is disabled; no token handling required.

// ---- Research ----
export const researchApi = {
  scrape: (keyword: string, category?: string, maxResults?: number) =>
    api.post("/research/scrape", { keyword, category, max_results: maxResults || 20 }),
  scrapeCategory: (category: string, keywords?: string[], maxResultsPerKeyword?: number) =>
    api.post("/research/scrape/category", { 
      category, 
      keywords, 
      max_results_per_keyword: maxResultsPerKeyword || 20 
    }),
  scrapeStatus: (taskId: string) => api.get(`/research/scrape/status/${taskId}`),
  addManual: (data: any) => api.post("/research/videos/manual", data),
  listVideos: (params?: {
    category?: string;
    format_type?: string;
    sort_by?: string;
    order?: string;
    page?: number;
    page_size?: number;
  }) => api.get("/research/videos", { params }),
  getVideo: (id: number) => api.get(`/research/videos/${id}`),
  deleteVideo: (id: number) => api.delete(`/research/videos/${id}`),
};

// ---- Ideas ----
export const ideasApi = {
  getRecommended: (params?: { category?: string; limit?: number }) =>
    api.get("/ideas/recommended", { params }),
  list: (params?: { status?: string; page?: number; page_size?: number }) =>
    api.get("/ideas", { params }),
  get: (id: number) => api.get(`/ideas/${id}`),
  create: (data: any) => api.post("/ideas", data),
  update: (id: number, data: any) => api.patch(`/ideas/${id}`, data),
  delete: (id: number) => api.delete(`/ideas/${id}`),
};

// ---- Scripts ----
export const scriptsApi = {
  list: (params?: { idea_id?: number; status?: string; page?: number }) =>
    api.get("/scripts", { params }),
  get: (id: number) => api.get(`/scripts/${id}`),
  create: (data: { idea_id?: number; content_text: string }) =>
    api.post("/scripts", data),
  update: (id: number, data: any) => api.patch(`/scripts/${id}`, data),
  delete: (id: number) => api.delete(`/scripts/${id}`),
};

// ---- TTS ----
export const ttsApi = {
  generate: (data: {
    script_id: number;
    voice_name?: string;
    voice_gender?: string;
    speed_rate?: number;
  }) => api.post("/tts/generate", data),
  listAudio: (scriptId: number) =>
    api.get("/tts/audio", { params: { script_id: scriptId } }),
  getAudio: (id: number) => api.get(`/tts/audio/${id}`),
  downloadUrl: (id: number) => `${API_URL}/api/tts/audio/${id}/download`,
  selectAudio: (id: number) => api.patch(`/tts/audio/${id}/select`),
  deleteAudio: (id: number) => api.delete(`/tts/audio/${id}`),
};

// ---- Assembly ----
export const assemblyApi = {
  uploadClip: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return api.post("/assembly/upload-clip", form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  },
  render: (data: {
    idea_id?: number;
    script_id?: number;
    tts_audio_id?: number;
    source_clips?: string[];
    overlay_config?: any;
  }) => api.post("/assembly/render", data),
  getStatus: (projectId: number) => api.get(`/assembly/status/${projectId}`),
  downloadUrl: (projectId: number) =>
    `${API_URL}/api/assembly/download/${projectId}`,
  list: (params?: { status?: string }) => api.get("/assembly", { params }),
  delete: (projectId: number) => api.delete(`/assembly/${projectId}`),
};

// ---- Publishing ----
export const publishApi = {
  prepare: (videoProjectId: number) =>
    api.post("/publish/prepare", { video_project_id: videoProjectId }),
  listRecords: () => api.get("/publish/records"),
  updateStats: (recordId: number, data: any) =>
    api.patch(`/publish/records/${recordId}/stats`, data),
  createCalendarEntry: (data: any) => api.post("/publish/calendar", data),
  listCalendar: (params?: {
    start_date?: string;
    end_date?: string;
    status?: string;
  }) => api.get("/publish/calendar", { params }),
  updateCalendarEntry: (id: number, data: any) =>
    api.patch(`/publish/calendar/${id}`, data),
  deleteCalendarEntry: (id: number) => api.delete(`/publish/calendar/${id}`),
};

export default api;
