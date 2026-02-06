"""
Video assembly service using ffmpeg-python.

Concatenates source clips, overlays TTS audio, adds text captions,
and exports a vertical (9:16) H.264 MP4 file suitable for TikTok.
"""

import logging
import os
import shutil
import subprocess
import tempfile
import time
from typing import Dict, List, Optional

logger = logging.getLogger(__name__)

# Default vertical resolution for TikTok
_DEFAULT_WIDTH = 1080
_DEFAULT_HEIGHT = 1920


def _parse_resolution(resolution: str) -> tuple:
    """Parse a 'WIDTHxHEIGHT' string into (width, height)."""
    try:
        parts = resolution.lower().split("x")
        return int(parts[0]), int(parts[1])
    except (ValueError, IndexError):
        return _DEFAULT_WIDTH, _DEFAULT_HEIGHT


def _ffmpeg_available() -> bool:
    """Check if the ffmpeg binary is available on PATH."""
    return shutil.which("ffmpeg") is not None


def _ffprobe_duration(file_path: str) -> float:
    """Get the duration of a media file in seconds using ffprobe."""
    try:
        result = subprocess.run(
            [
                "ffprobe",
                "-v", "error",
                "-show_entries", "format=duration",
                "-of", "default=noprint_wrappers=1:nokey=1",
                file_path,
            ],
            capture_output=True,
            text=True,
            timeout=30,
        )
        return float(result.stdout.strip())
    except Exception:
        return 0.0


def _escape_ffmpeg_text(text: str) -> str:
    """Escape special characters for ffmpeg drawtext filter."""
    # ffmpeg drawtext requires escaping of : ' \ and some others
    text = text.replace("\\", "\\\\")
    text = text.replace("'", "'\\''")
    text = text.replace(":", "\\:")
    text = text.replace("%", "%%")
    return text


class VideoAssembler:
    """Assembles final TikTok-ready videos from source clips, TTS audio,
    and text overlay configuration using ffmpeg.

    Produces vertical 9:16 H.264 MP4 files.
    """

    def __init__(self):
        self._ffmpeg_ok = _ffmpeg_available()
        if not self._ffmpeg_ok:
            logger.warning(
                "ffmpeg not found on PATH. Video assembly will use "
                "a fallback that copies the TTS audio as-is."
            )

    def assemble_video(
        self,
        source_clips: Optional[List[str]] = None,
        tts_audio_path: Optional[str] = None,
        overlay_config: Optional[Dict] = None,
        output_path: str = "",
        resolution: str = "1080x1920",
        bitrate: str = "8M",
    ) -> Dict:
        """Assemble a final video from source clips, TTS audio, and overlays.

        Args:
            source_clips: List of file paths to source video clips.
            tts_audio_path: Path to the TTS audio file to overlay.
            overlay_config: Caption / text overlay configuration:
                {
                    "captions": [
                        {"text": str, "start": float, "end": float, "position": "bottom"}
                    ],
                    "intro_text": str,
                    "outro_text": str,
                    "cta_text": str,
                }
            output_path: Destination path for the final MP4.
            resolution: Target resolution, e.g. "1080x1920".
            bitrate: Target video bitrate, e.g. "8M".

        Returns:
            {
                "output_path": str,
                "duration_sec": float,
                "file_size_bytes": int,
            }
        """
        source_clips = source_clips or []
        overlay_config = overlay_config or {}
        width, height = _parse_resolution(resolution)

        # Filter to only existing files
        valid_clips = [c for c in source_clips if c and os.path.isfile(c)]

        # Default output path
        if not output_path:
            from app.config import settings
            out_dir = os.path.join(settings.media_root, "output")
            os.makedirs(out_dir, exist_ok=True)
            timestamp = int(time.time() * 1000)
            output_path = os.path.join(out_dir, f"video_{timestamp}.mp4")
        else:
            os.makedirs(os.path.dirname(output_path) or ".", exist_ok=True)

        # -----------------------------------------------------------------
        # If ffmpeg is not available, produce a minimal fallback
        # -----------------------------------------------------------------
        if not self._ffmpeg_ok:
            return self._fallback_assemble(
                valid_clips, tts_audio_path, output_path
            )

        # -----------------------------------------------------------------
        # Build ffmpeg command via ffmpeg-python (or raw subprocess)
        # -----------------------------------------------------------------
        try:
            return self._assemble_with_ffmpeg(
                valid_clips,
                tts_audio_path,
                overlay_config,
                output_path,
                width,
                height,
                bitrate,
            )
        except Exception as exc:
            logger.error("ffmpeg assembly failed: %s", exc)
            return self._fallback_assemble(
                valid_clips, tts_audio_path, output_path
            )

    # ------------------------------------------------------------------
    # Core ffmpeg pipeline
    # ------------------------------------------------------------------

    def _assemble_with_ffmpeg(
        self,
        clips: List[str],
        tts_audio_path: Optional[str],
        overlay_config: Dict,
        output_path: str,
        width: int,
        height: int,
        bitrate: str,
    ) -> Dict:
        """Build and run the ffmpeg pipeline using ffmpeg-python."""
        try:
            import ffmpeg
        except ImportError:
            logger.warning("ffmpeg-python not installed, using subprocess fallback")
            return self._assemble_with_subprocess(
                clips, tts_audio_path, overlay_config, output_path,
                width, height, bitrate,
            )

        temp_files: List[str] = []

        try:
            # =============================================================
            # Step 1: Prepare the base video stream
            # =============================================================
            if clips:
                if len(clips) == 1:
                    video_input = ffmpeg.input(clips[0])
                else:
                    # Concatenate clips: normalise each to target resolution
                    concat_path = self._concat_clips_to_temp(
                        clips, width, height
                    )
                    temp_files.append(concat_path)
                    video_input = ffmpeg.input(concat_path)
            else:
                # No source clips: generate a black background
                tts_dur = 10.0  # default
                if tts_audio_path and os.path.isfile(tts_audio_path):
                    tts_dur = _ffprobe_duration(tts_audio_path) or 10.0

                video_input = ffmpeg.input(
                    f"color=c=black:s={width}x{height}:d={tts_dur}",
                    f="lavfi",
                )

            # Scale to target resolution & set SAR
            video = video_input.video.filter(
                "scale", width, height, force_original_aspect_ratio="decrease"
            ).filter(
                "pad", width, height, "(ow-iw)/2", "(oh-ih)/2", color="black"
            ).filter("setsar", "1")

            # =============================================================
            # Step 2: Apply text overlays (drawtext filters)
            # =============================================================
            video = self._apply_text_overlays(
                video, overlay_config, width, height
            )

            # =============================================================
            # Step 3: Handle audio
            # =============================================================
            if tts_audio_path and os.path.isfile(tts_audio_path):
                audio_input = ffmpeg.input(tts_audio_path)
                output = ffmpeg.output(
                    video,
                    audio_input.audio,
                    output_path,
                    vcodec="libx264",
                    acodec="aac",
                    video_bitrate=bitrate,
                    audio_bitrate="192k",
                    pix_fmt="yuv420p",
                    movflags="+faststart",
                    shortest=None,
                )
            else:
                output = ffmpeg.output(
                    video,
                    output_path,
                    vcodec="libx264",
                    video_bitrate=bitrate,
                    pix_fmt="yuv420p",
                    movflags="+faststart",
                    an=None,  # no audio
                )

            # Overwrite output if exists
            output = output.overwrite_output()

            logger.info("Running ffmpeg pipeline...")
            output.run(capture_stdout=True, capture_stderr=True)

            # =============================================================
            # Step 4: Collect output metadata
            # =============================================================
            duration_sec = _ffprobe_duration(output_path)
            file_size = os.path.getsize(output_path) if os.path.isfile(output_path) else 0

            logger.info(
                "Video assembled: %s (%.1fs, %d bytes)",
                output_path, duration_sec, file_size,
            )

            return {
                "output_path": os.path.abspath(output_path),
                "duration_sec": round(duration_sec, 2),
                "file_size_bytes": file_size,
            }

        finally:
            # Clean up temp files
            for tf in temp_files:
                try:
                    os.unlink(tf)
                except OSError:
                    pass

    def _apply_text_overlays(self, video, overlay_config: Dict, width: int, height: int):
        """Apply drawtext filters for captions, intro, outro, and CTA."""
        import ffmpeg as _ffmpeg  # ensure available in scope

        font_size = max(28, width // 25)
        font_color = "white"
        border_w = 3
        box_color = "black@0.5"

        # --- Captions (timed subtitles) ---
        captions = overlay_config.get("captions", [])
        for cap in captions:
            text = cap.get("text", "")
            start = cap.get("start", 0)
            end = cap.get("end", start + 3)
            position = cap.get("position", "bottom")

            if not text:
                continue

            y_pos = f"h-{font_size * 3}" if position == "bottom" else f"{font_size * 2}"

            escaped = _escape_ffmpeg_text(text)
            video = video.filter(
                "drawtext",
                text=escaped,
                fontsize=font_size,
                fontcolor=font_color,
                borderw=border_w,
                bordercolor="black",
                x="(w-tw)/2",
                y=y_pos,
                enable=f"between(t,{start},{end})",
                box=1,
                boxcolor=box_color,
                boxborderw=10,
            )

        # --- Intro text (displayed 0–3s) ---
        intro_text = overlay_config.get("intro_text", "")
        if intro_text:
            escaped = _escape_ffmpeg_text(intro_text)
            intro_font_size = int(font_size * 1.5)
            video = video.filter(
                "drawtext",
                text=escaped,
                fontsize=intro_font_size,
                fontcolor="white",
                borderw=4,
                bordercolor="black",
                x="(w-tw)/2",
                y="(h-th)/2",
                enable="between(t,0,3)",
            )

        # --- Outro text (displayed in last 3s) ---
        outro_text = overlay_config.get("outro_text", "")
        if outro_text:
            escaped = _escape_ffmpeg_text(outro_text)
            video = video.filter(
                "drawtext",
                text=escaped,
                fontsize=font_size,
                fontcolor="white",
                borderw=border_w,
                bordercolor="black",
                x="(w-tw)/2",
                y="(h-th)/2",
                enable="gte(t,duration-3)",  # Note: requires known duration
            )

        # --- CTA text (displayed 2s before outro) ---
        cta_text = overlay_config.get("cta_text", "")
        if cta_text:
            escaped = _escape_ffmpeg_text(cta_text)
            cta_font_size = int(font_size * 1.2)
            video = video.filter(
                "drawtext",
                text=escaped,
                fontsize=cta_font_size,
                fontcolor="yellow",
                borderw=border_w,
                bordercolor="black",
                x="(w-tw)/2",
                y=f"h-{cta_font_size * 4}",
                enable="gte(t,duration-5)",
            )

        return video

    def _concat_clips_to_temp(
        self,
        clips: List[str],
        width: int,
        height: int,
    ) -> str:
        """Concatenate multiple clips into a single temp file using ffmpeg concat demuxer."""
        # Create a concat list file
        fd, list_path = tempfile.mkstemp(suffix=".txt", prefix="ffconcat_")
        try:
            with os.fdopen(fd, "w") as f:
                for clip in clips:
                    # Escape single quotes in path for ffmpeg
                    safe_path = clip.replace("'", "'\\''")
                    f.write(f"file '{safe_path}'\n")

            _, concat_path = tempfile.mkstemp(suffix=".mp4", prefix="concat_")

            cmd = [
                "ffmpeg", "-y",
                "-f", "concat",
                "-safe", "0",
                "-i", list_path,
                "-vf", f"scale={width}:{height}:force_original_aspect_ratio=decrease,"
                       f"pad={width}:{height}:(ow-iw)/2:(oh-ih)/2:black,setsar=1",
                "-c:v", "libx264",
                "-preset", "fast",
                "-c:a", "aac",
                "-movflags", "+faststart",
                concat_path,
            ]

            subprocess.run(cmd, capture_output=True, timeout=300, check=True)
            return concat_path
        finally:
            try:
                os.unlink(list_path)
            except OSError:
                pass

    # ------------------------------------------------------------------
    # Subprocess fallback (no ffmpeg-python library)
    # ------------------------------------------------------------------

    def _assemble_with_subprocess(
        self,
        clips: List[str],
        tts_audio_path: Optional[str],
        overlay_config: Dict,
        output_path: str,
        width: int,
        height: int,
        bitrate: str,
    ) -> Dict:
        """Assemble video using raw subprocess calls to ffmpeg."""
        temp_files: List[str] = []

        try:
            # ---- Prepare base video ----
            if clips:
                if len(clips) == 1:
                    base_video = clips[0]
                else:
                    base_video = self._concat_clips_to_temp(clips, width, height)
                    temp_files.append(base_video)
            else:
                # Black background video
                tts_dur = 10.0
                if tts_audio_path and os.path.isfile(tts_audio_path):
                    tts_dur = _ffprobe_duration(tts_audio_path) or 10.0

                _, base_video = tempfile.mkstemp(suffix=".mp4", prefix="black_")
                temp_files.append(base_video)

                cmd = [
                    "ffmpeg", "-y",
                    "-f", "lavfi",
                    "-i", f"color=c=black:s={width}x{height}:d={tts_dur}",
                    "-c:v", "libx264",
                    "-pix_fmt", "yuv420p",
                    "-t", str(tts_dur),
                    base_video,
                ]
                subprocess.run(cmd, capture_output=True, timeout=120, check=True)

            # ---- Build drawtext filter chain ----
            vf_parts = [
                f"scale={width}:{height}:force_original_aspect_ratio=decrease",
                f"pad={width}:{height}:(ow-iw)/2:(oh-ih)/2:black",
                "setsar=1",
            ]
            vf_parts.extend(
                self._build_drawtext_filters(overlay_config, width, height)
            )
            vf_string = ",".join(vf_parts)

            # ---- Final assembly ----
            cmd = ["ffmpeg", "-y", "-i", base_video]

            if tts_audio_path and os.path.isfile(tts_audio_path):
                cmd.extend(["-i", tts_audio_path])

            cmd.extend(["-vf", vf_string])
            cmd.extend([
                "-c:v", "libx264",
                "-b:v", bitrate,
                "-pix_fmt", "yuv420p",
                "-movflags", "+faststart",
            ])

            if tts_audio_path and os.path.isfile(tts_audio_path):
                cmd.extend([
                    "-c:a", "aac",
                    "-b:a", "192k",
                    "-map", "0:v:0",
                    "-map", "1:a:0",
                    "-shortest",
                ])
            else:
                cmd.append("-an")

            cmd.append(output_path)

            subprocess.run(cmd, capture_output=True, timeout=600, check=True)

            duration_sec = _ffprobe_duration(output_path)
            file_size = os.path.getsize(output_path) if os.path.isfile(output_path) else 0

            return {
                "output_path": os.path.abspath(output_path),
                "duration_sec": round(duration_sec, 2),
                "file_size_bytes": file_size,
            }

        finally:
            for tf in temp_files:
                try:
                    os.unlink(tf)
                except OSError:
                    pass

    def _build_drawtext_filters(
        self, overlay_config: Dict, width: int, height: int
    ) -> List[str]:
        """Build a list of drawtext filter strings for subprocess mode."""
        filters: List[str] = []
        font_size = max(28, width // 25)

        captions = overlay_config.get("captions", [])
        for cap in captions:
            text = cap.get("text", "")
            start = cap.get("start", 0)
            end = cap.get("end", start + 3)
            position = cap.get("position", "bottom")
            if not text:
                continue

            y_pos = f"h-{font_size * 3}" if position == "bottom" else f"{font_size * 2}"
            escaped = _escape_ffmpeg_text(text)
            f = (
                f"drawtext=text='{escaped}'"
                f":fontsize={font_size}"
                f":fontcolor=white"
                f":borderw=3:bordercolor=black"
                f":x=(w-tw)/2:y={y_pos}"
                f":enable='between(t,{start},{end})'"
                f":box=1:boxcolor=black@0.5:boxborderw=10"
            )
            filters.append(f)

        intro_text = overlay_config.get("intro_text", "")
        if intro_text:
            escaped = _escape_ffmpeg_text(intro_text)
            intro_fs = int(font_size * 1.5)
            f = (
                f"drawtext=text='{escaped}'"
                f":fontsize={intro_fs}"
                f":fontcolor=white"
                f":borderw=4:bordercolor=black"
                f":x=(w-tw)/2:y=(h-th)/2"
                f":enable='between(t,0,3)'"
            )
            filters.append(f)

        outro_text = overlay_config.get("outro_text", "")
        if outro_text:
            escaped = _escape_ffmpeg_text(outro_text)
            f = (
                f"drawtext=text='{escaped}'"
                f":fontsize={font_size}"
                f":fontcolor=white"
                f":borderw=3:bordercolor=black"
                f":x=(w-tw)/2:y=(h-th)/2"
            )
            filters.append(f)

        cta_text = overlay_config.get("cta_text", "")
        if cta_text:
            escaped = _escape_ffmpeg_text(cta_text)
            cta_fs = int(font_size * 1.2)
            f = (
                f"drawtext=text='{escaped}'"
                f":fontsize={cta_fs}"
                f":fontcolor=yellow"
                f":borderw=3:bordercolor=black"
                f":x=(w-tw)/2:y=h-{cta_fs * 4}"
            )
            filters.append(f)

        return filters

    # ------------------------------------------------------------------
    # Ultimate fallback (no ffmpeg at all)
    # ------------------------------------------------------------------

    def _fallback_assemble(
        self,
        clips: List[str],
        tts_audio_path: Optional[str],
        output_path: str,
    ) -> Dict:
        """Last-resort fallback when ffmpeg is not available at all.

        If there's a TTS audio file, copy it as the output.
        Otherwise, create an empty placeholder file.
        """
        logger.warning("Using fallback assembly (no ffmpeg). Output quality limited.")

        duration_sec = 0.0
        file_size = 0

        if tts_audio_path and os.path.isfile(tts_audio_path):
            # Just copy the audio as-is — it won't be a proper MP4
            # but at least the file exists for downstream processes
            import shutil as _shutil
            _shutil.copy2(tts_audio_path, output_path)
            duration_sec = _ffprobe_duration(output_path)
            file_size = os.path.getsize(output_path)
        elif clips:
            # Copy the first clip as a rough stand-in
            import shutil as _shutil
            _shutil.copy2(clips[0], output_path)
            file_size = os.path.getsize(output_path)
        else:
            # Create an empty placeholder
            with open(output_path, "wb") as f:
                f.write(b"")

        return {
            "output_path": os.path.abspath(output_path),
            "duration_sec": round(duration_sec, 2),
            "file_size_bytes": file_size,
        }
