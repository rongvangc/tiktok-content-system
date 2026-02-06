"""
TikTok video scraper using yt-dlp.

Scrapes real TikTok (international) videos by keyword search.
Falls back to direct TikTok hashtag/trending URLs when search fails.

yt-dlp works with TikTok WITHOUT authentication or special cookies.
"""

import json
import logging
import os
import re
import subprocess
import tempfile
from typing import Any, Dict, List, Optional

logger = logging.getLogger(__name__)

# ── Category → search keywords mapping ──────────────────────────────
CATEGORY_KEYWORDS: Dict[str, List[str]] = {
    "dance": ["dance challenge tiktok", "dance trend", "dance tutorial tiktok"],
    "music": ["music cover tiktok", "singing tiktok", "original song tiktok"],
    "comedy": ["funny tiktok", "comedy skit tiktok", "funny moments tiktok"],
    "food": ["cooking tiktok", "food recipe tiktok", "street food tiktok"],
    "travel": ["travel vlog tiktok", "travel tips tiktok", "adventure tiktok"],
    "lifestyle": ["lifestyle vlog tiktok", "daily routine tiktok", "aesthetic tiktok"],
    "fitness": ["workout tiktok", "fitness motivation tiktok", "yoga tiktok"],
    "tutorial": ["life hack tiktok", "diy tutorial tiktok", "how to tiktok"],
}


class TikTokScraper:
    """Scrape TikTok videos using yt-dlp."""

    def __init__(self, download_dir: Optional[str] = None):
        self.download_dir = download_dir or os.path.join(
            os.path.dirname(os.path.dirname(os.path.dirname(__file__))),
            "media", "video",
        )
        os.makedirs(self.download_dir, exist_ok=True)

    # ── Core: extract info from a single TikTok URL ────────────────
    def get_video_info(self, url: str) -> Optional[Dict[str, Any]]:
        """Extract metadata + direct playback URL from a TikTok video URL."""
        try:
            result = subprocess.run(
                [
                    "yt-dlp",
                    "--dump-json",
                    "--no-download",
                    "--no-warnings",
                    "--no-check-certificates",
                    url,
                ],
                capture_output=True,
                text=True,
                timeout=30,
            )
            if result.returncode != 0:
                logger.warning("yt-dlp failed for %s: %s", url, result.stderr[:300])
                return None

            data = json.loads(result.stdout)
            return self._normalize(data)
        except subprocess.TimeoutExpired:
            logger.warning("yt-dlp timed out for %s", url)
            return None
        except Exception as exc:
            logger.error("get_video_info error for %s: %s", url, exc)
            return None

    # ── Search via yt-dlp ytsearch (YouTube→TikTok repost content) ─
    def search_videos(
        self,
        keyword: str,
        max_results: int = 10,
    ) -> List[Dict[str, Any]]:
        """Search for TikTok-related videos via yt-dlp ytsearch.

        yt-dlp's ``ytsearch`` extractor searches YouTube, so we append
        "tiktok" to the keyword to surface TikTok-style short-form content
        that has been reposted or compiled on YouTube.  Each result includes
        a direct video URL that can be played in-browser.
        """
        search_query = f"ytsearch{max_results}:{keyword}"
        logger.info("yt-dlp search: %s", search_query)

        try:
            result = subprocess.run(
                [
                    "yt-dlp",
                    "--dump-json",
                    "--no-download",
                    "--no-warnings",
                    "--no-check-certificates",
                    "--flat-playlist",
                    search_query,
                ],
                capture_output=True,
                text=True,
                timeout=60,
            )
            if result.returncode != 0:
                logger.warning("yt-dlp search failed: %s", result.stderr[:300])
                return []

            videos: List[Dict[str, Any]] = []
            for line in result.stdout.strip().split("\n"):
                if not line.strip():
                    continue
                try:
                    data = json.loads(line)
                    # We got flat playlist entries — need to extract full info
                    video_url = data.get("url") or data.get("webpage_url")
                    if video_url:
                        videos.append({
                            "title": data.get("title", "Untitled"),
                            "url": video_url,
                            "video_id": data.get("id", ""),
                        })
                except json.JSONDecodeError:
                    continue

            logger.info("yt-dlp search returned %d flat results for %r", len(videos), keyword)

            # Now get full info for each result (with direct stream URLs)
            full_results: List[Dict[str, Any]] = []
            for entry in videos[:max_results]:
                info = self._get_full_info(entry.get("url", ""))
                if info:
                    full_results.append(info)
                if len(full_results) >= max_results:
                    break

            return full_results

        except subprocess.TimeoutExpired:
            logger.warning("yt-dlp search timed out for %r", keyword)
            return []
        except Exception as exc:
            logger.error("search_videos error: %s", exc)
            return []

    # ── Search via direct TikTok keyword URL ────────────────────────
    def search_tiktok_directly(
        self,
        keyword: str,
        max_results: int = 10,
    ) -> List[Dict[str, Any]]:
        """Try to scrape TikTok directly using yt-dlp's TikTok extractor.

        Uses the TikTok tag/search URL format.  This may or may not work
        depending on yt-dlp version and TikTok's current anti-bot measures.
        """
        # Try hashtag page first (more reliable)
        tag = keyword.replace(" ", "").lower()
        tiktok_url = f"https://www.tiktok.com/tag/{tag}"
        logger.info("Trying direct TikTok tag URL: %s", tiktok_url)

        try:
            result = subprocess.run(
                [
                    "yt-dlp",
                    "--dump-json",
                    "--no-download",
                    "--no-warnings",
                    "--no-check-certificates",
                    "--playlist-items", f"1:{max_results}",
                    tiktok_url,
                ],
                capture_output=True,
                text=True,
                timeout=60,
            )
            if result.returncode != 0:
                logger.warning("Direct TikTok scrape failed: %s", result.stderr[:300])
                return []

            videos: List[Dict[str, Any]] = []
            for line in result.stdout.strip().split("\n"):
                if not line.strip():
                    continue
                try:
                    data = json.loads(line)
                    normalized = self._normalize(data)
                    if normalized:
                        videos.append(normalized)
                except json.JSONDecodeError:
                    continue

            logger.info("Direct TikTok scrape returned %d results", len(videos))
            return videos[:max_results]

        except subprocess.TimeoutExpired:
            logger.warning("Direct TikTok scrape timed out")
            return []
        except Exception as exc:
            logger.error("search_tiktok_directly error: %s", exc)
            return []

    # ── Category-based search ───────────────────────────────────────
    def get_category_videos(
        self,
        category: str,
        keywords: Optional[List[str]] = None,
        max_results: int = 10,
    ) -> List[Dict[str, Any]]:
        """Get videos for a category using multiple keywords.

        Strategy (cascading — stop as soon as we have results):
        1. Direct TikTok tag scrape (first keyword)
        2. yt-dlp ytsearch for each keyword
        """
        search_keywords = keywords or CATEGORY_KEYWORDS.get(
            category.lower(), [f"{category} tiktok"]
        )
        all_videos: List[Dict[str, Any]] = []
        seen_ids: set = set()

        for kw in search_keywords:
            if len(all_videos) >= max_results:
                break

            # Strategy 1: direct TikTok
            results = self.search_tiktok_directly(kw, max_results=max_results - len(all_videos))
            if not results:
                # Strategy 2: yt-dlp ytsearch
                results = self.search_videos(kw, max_results=max_results - len(all_videos))

            for v in results:
                vid = v.get("url", "")
                if vid and vid not in seen_ids:
                    seen_ids.add(vid)
                    v["category"] = category
                    all_videos.append(v)
                if len(all_videos) >= max_results:
                    break

        return all_videos

    # ── Download a video to local storage ───────────────────────────
    def download_video(self, url: str, filename: Optional[str] = None) -> Optional[str]:
        """Download a video and return the local file path."""
        if not filename:
            filename = f"tiktok_{hash(url) & 0xFFFFFFFF:08x}.mp4"
        output_path = os.path.join(self.download_dir, filename)

        try:
            result = subprocess.run(
                [
                    "yt-dlp",
                    "-f", "best[ext=mp4]/best",
                    "-o", output_path,
                    "--no-warnings",
                    "--no-check-certificates",
                    url,
                ],
                capture_output=True,
                text=True,
                timeout=120,
            )
            if result.returncode == 0 and os.path.exists(output_path):
                logger.info("Downloaded video to %s", output_path)
                return output_path
            logger.warning("Download failed for %s: %s", url, result.stderr[:300])
            return None
        except Exception as exc:
            logger.error("download_video error: %s", exc)
            return None

    # ── Private helpers ─────────────────────────────────────────────

    def _get_full_info(self, url: str) -> Optional[Dict[str, Any]]:
        """Get full metadata for a single video URL (with stream URL)."""
        try:
            result = subprocess.run(
                [
                    "yt-dlp",
                    "--dump-json",
                    "--no-download",
                    "--no-warnings",
                    "--no-check-certificates",
                    url,
                ],
                capture_output=True,
                text=True,
                timeout=30,
            )
            if result.returncode != 0:
                return None
            data = json.loads(result.stdout)
            return self._normalize(data)
        except Exception:
            return None

    def _normalize(self, data: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        """Normalize yt-dlp JSON output into our standard video dict."""
        if not data:
            return None

        # Extract the best direct video URL
        video_url = self._extract_video_url(data)

        title = data.get("title") or data.get("fulltitle") or "Untitled"
        description = data.get("description") or ""

        # Extract hashtags from description
        hashtags = re.findall(r"#(\w+)", description)

        # Duration
        duration = int(data.get("duration") or 0)

        # Stats
        views = int(data.get("view_count") or 0)
        likes = int(data.get("like_count") or 0)
        comments = int(data.get("comment_count") or 0)
        shares = int(data.get("repost_count") or 0)

        # Thumbnail
        thumbnail = (
            data.get("thumbnail")
            or (data.get("thumbnails", [{}])[-1].get("url") if data.get("thumbnails") else "")
            or ""
        )

        # Webpage URL (canonical link)
        webpage_url = data.get("webpage_url") or data.get("url") or ""

        return {
            "title": title,
            "description": description,
            "hashtags": hashtags[:10],  # cap at 10 tags
            "views": views,
            "likes": likes,
            "comments": comments,
            "shares": shares,
            "duration_sec": duration,
            "thumbnail_url": thumbnail,
            "url": webpage_url,
            "video_url": video_url,
        }

    def _extract_video_url(self, data: Dict[str, Any]) -> str:
        """Extract the best direct-play video URL from yt-dlp JSON.

        Prefers mp4 format, then any format with a direct URL.
        """
        # 1. Try the top-level 'url' field (usually the selected format)
        if data.get("url") and data.get("ext") in ("mp4", "webm"):
            return data["url"]

        # 2. Look through formats for the best mp4
        formats = data.get("formats") or []
        best_mp4 = None
        best_any = None

        for fmt in formats:
            url = fmt.get("url", "")
            if not url or url.startswith("mhtml"):
                continue
            ext = fmt.get("ext", "")
            height = fmt.get("height") or 0
            vcodec = fmt.get("vcodec") or "none"

            # Skip audio-only
            if vcodec == "none":
                continue

            if ext == "mp4":
                if not best_mp4 or height > (best_mp4.get("height") or 0):
                    best_mp4 = fmt
            elif not best_any or height > (best_any.get("height") or 0):
                best_any = fmt

        chosen = best_mp4 or best_any
        if chosen:
            return chosen.get("url", "")

        # 3. Fallback: the 'url' from top-level data regardless of ext
        return data.get("url", "")
