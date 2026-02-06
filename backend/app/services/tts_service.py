"""
Text-to-Speech service using Google Cloud TTS.

Generates Vietnamese audio from script text with configurable voice
and speed settings.  Gracefully falls back to a silent placeholder
file when Google Cloud credentials are not configured.
"""

import logging
import os
import struct
import time
import wave
from pathlib import Path
from typing import Dict, Optional

from app.config import settings

logger = logging.getLogger(__name__)

# Available Vietnamese voices on Google Cloud TTS
AVAILABLE_VOICES: Dict[str, Dict[str, str]] = {
    "vi-VN-Standard-A": {"gender": "female", "type": "Standard"},
    "vi-VN-Standard-B": {"gender": "male", "type": "Standard"},
    "vi-VN-Standard-C": {"gender": "female", "type": "Standard"},
    "vi-VN-Standard-D": {"gender": "male", "type": "Standard"},
    "vi-VN-Wavenet-A": {"gender": "female", "type": "WaveNet"},
    "vi-VN-Wavenet-B": {"gender": "male", "type": "WaveNet"},
    "vi-VN-Wavenet-C": {"gender": "female", "type": "WaveNet"},
    "vi-VN-Wavenet-D": {"gender": "male", "type": "WaveNet"},
}

_LANGUAGE_CODE = "vi-VN"

# Approximate Vietnamese speech rate: ~3.5 characters per second at 1.0x
_CHARS_PER_SECOND = 3.5


def _estimate_duration(text: str, speed_rate: float) -> float:
    """Estimate audio duration in seconds based on text length and speed."""
    char_count = len(text.strip())
    if char_count == 0:
        return 0.0
    base_duration = char_count / _CHARS_PER_SECOND
    return round(base_duration / max(speed_rate, 0.25), 2)


def _create_silent_wav(path: str, duration_sec: float) -> None:
    """Create a silent WAV file of the given duration as a placeholder."""
    sample_rate = 22050
    num_channels = 1
    sample_width = 2  # 16-bit
    num_frames = int(sample_rate * max(duration_sec, 0.5))

    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)

    with wave.open(path, "w") as wf:
        wf.setnchannels(num_channels)
        wf.setsampwidth(sample_width)
        wf.setframerate(sample_rate)
        # Write silent frames (all zeros)
        silent_data = struct.pack(f"<{num_frames}h", *([0] * num_frames))
        wf.writeframes(silent_data)


class TTSService:
    """Google Cloud Text-to-Speech wrapper for Vietnamese audio generation.

    Falls back to generating a silent placeholder WAV file when Google
    Cloud credentials are not available or the API call fails.
    """

    def __init__(self):
        self._client = None
        self._available = False
        self._init_attempted = False

    def _ensure_client(self):
        """Lazy-initialise the Google Cloud TTS client."""
        if self._init_attempted:
            return
        self._init_attempted = True

        # Check for credentials
        creds_path = settings.google_application_credentials
        if creds_path and os.path.isfile(creds_path):
            os.environ.setdefault("GOOGLE_APPLICATION_CREDENTIALS", creds_path)

        try:
            from google.cloud import texttospeech  # noqa: F811

            self._client = texttospeech.TextToSpeechClient()
            self._available = True
            logger.info("Google Cloud TTS client initialised successfully")
        except Exception as exc:
            logger.warning(
                "Google Cloud TTS not available (%s). "
                "Will generate silent placeholder audio files.",
                exc,
            )
            self._available = False

    def generate_audio(
        self,
        text: str,
        voice_name: str = "vi-VN-Standard-A",
        speed_rate: float = 1.0,
        output_path: str = "",
    ) -> Dict:
        """Generate a TTS audio file from Vietnamese text.

        Args:
            text: The Vietnamese text to synthesise.
            voice_name: One of the available vi-VN voices.
            speed_rate: Speaking rate multiplier (0.25 – 4.0).
            output_path: Filesystem path for the output audio file.
                         If empty, a default path under media_root is used.

        Returns:
            {
                "file_path": str,   # Absolute path to the generated file
                "duration_sec": float,
            }
        """
        self._ensure_client()

        # Validate voice name
        if voice_name not in AVAILABLE_VOICES:
            logger.warning(
                "Unknown voice '%s', falling back to vi-VN-Standard-A",
                voice_name,
            )
            voice_name = "vi-VN-Standard-A"

        # Clamp speed
        speed_rate = max(0.25, min(speed_rate, 4.0))

        # Determine output path
        if not output_path:
            media_root = settings.media_root
            tts_dir = os.path.join(media_root, "tts")
            os.makedirs(tts_dir, exist_ok=True)
            timestamp = int(time.time() * 1000)
            ext = "mp3" if self._available else "wav"
            output_path = os.path.join(tts_dir, f"tts_{timestamp}.{ext}")
        else:
            os.makedirs(os.path.dirname(output_path) or ".", exist_ok=True)

        # ---------------------------------------------------------------
        # Generate via Google Cloud TTS if available
        # ---------------------------------------------------------------
        if self._available:
            return self._generate_google(text, voice_name, speed_rate, output_path)

        # ---------------------------------------------------------------
        # Fallback: placeholder silent audio
        # ---------------------------------------------------------------
        return self._generate_placeholder(text, speed_rate, output_path)

    # ------------------------------------------------------------------
    # Google Cloud TTS generation
    # ------------------------------------------------------------------

    def _generate_google(
        self,
        text: str,
        voice_name: str,
        speed_rate: float,
        output_path: str,
    ) -> Dict:
        """Generate audio using Google Cloud Text-to-Speech API."""
        try:
            from google.cloud import texttospeech

            synthesis_input = texttospeech.SynthesisInput(text=text)

            voice_info = AVAILABLE_VOICES.get(voice_name, {})
            ssml_gender = (
                texttospeech.SsmlVoiceGender.FEMALE
                if voice_info.get("gender") == "female"
                else texttospeech.SsmlVoiceGender.MALE
            )

            voice = texttospeech.VoiceSelectionParams(
                language_code=_LANGUAGE_CODE,
                name=voice_name,
                ssml_gender=ssml_gender,
            )

            audio_config = texttospeech.AudioConfig(
                audio_encoding=texttospeech.AudioEncoding.MP3,
                speaking_rate=speed_rate,
                pitch=0.0,
            )

            response = self._client.synthesize_speech(
                input=synthesis_input,
                voice=voice,
                audio_config=audio_config,
            )

            # Ensure output has .mp3 extension
            if not output_path.endswith(".mp3"):
                output_path = output_path.rsplit(".", 1)[0] + ".mp3"

            with open(output_path, "wb") as f:
                f.write(response.audio_content)

            # Calculate actual duration from file size
            # MP3 at ~128kbps → ~16 KB/sec
            file_size = os.path.getsize(output_path)
            duration_sec = round(file_size / 16_000, 2)

            logger.info(
                "Generated TTS audio: %s (%.1fs, voice=%s, speed=%.1fx)",
                output_path,
                duration_sec,
                voice_name,
                speed_rate,
            )

            return {
                "file_path": os.path.abspath(output_path),
                "duration_sec": duration_sec,
            }

        except Exception as exc:
            logger.error("Google TTS failed: %s. Falling back to placeholder.", exc)
            return self._generate_placeholder(text, speed_rate, output_path)

    # ------------------------------------------------------------------
    # Placeholder / mock generation
    # ------------------------------------------------------------------

    def _generate_placeholder(
        self,
        text: str,
        speed_rate: float,
        output_path: str,
    ) -> Dict:
        """Generate a silent WAV placeholder when Google TTS is unavailable."""
        estimated_duration = _estimate_duration(text, speed_rate)

        # Ensure .wav extension for placeholder
        if not output_path.endswith(".wav"):
            output_path = output_path.rsplit(".", 1)[0] + ".wav"

        _create_silent_wav(output_path, estimated_duration)

        logger.info(
            "Generated placeholder TTS audio: %s (estimated %.1fs)",
            output_path,
            estimated_duration,
        )

        return {
            "file_path": os.path.abspath(output_path),
            "duration_sec": estimated_duration,
        }

    # ------------------------------------------------------------------
    # Utilities
    # ------------------------------------------------------------------

    @staticmethod
    def list_voices() -> Dict[str, Dict[str, str]]:
        """Return the dictionary of available Vietnamese voices."""
        return dict(AVAILABLE_VOICES)

    @staticmethod
    def get_voice_gender(voice_name: str) -> str:
        """Return 'female' or 'male' for a given voice name."""
        info = AVAILABLE_VOICES.get(voice_name, {})
        return info.get("gender", "female")
