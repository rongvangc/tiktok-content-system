"""
Douyin (抖音) scraper service using Playwright headless browser.

Searches Douyin for videos matching keywords and extracts metadata
including engagement metrics, hashtags, and thumbnail URLs.
"""

import asyncio
import json
import logging
import random
import re
from typing import List, Optional
from urllib.parse import unquote

logger = logging.getLogger(__name__)

# User agents for rotation to avoid detection
_USER_AGENTS = [
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:121.0) Gecko/20100101 Firefox/121.0",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Safari/605.1.15",
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36 Edg/119.0.0.0",
]

# Douyin search URL template
_DOUYIN_SEARCH_URL = "https://www.douyin.com/search/{keyword}?type=video"


def _parse_count(text: str) -> int:
    """Parse a human-readable count string into an integer.

    Handles formats like:
        - "1.2w" or "1.2万" -> 12000
        - "3.5k" -> 3500
        - "520" -> 520
        - "1.1亿" -> 110000000
    """
    if not text:
        return 0

    text = text.strip().lower().replace(",", "").replace(" ", "")

    try:
        # Chinese "亿" (hundred million)
        if "亿" in text:
            return int(float(text.replace("亿", "")) * 100_000_000)
        # Chinese "万" or Latin "w" (ten thousand)
        if "万" in text or text.endswith("w"):
            cleaned = text.replace("万", "").replace("w", "")
            return int(float(cleaned) * 10_000)
        # Latin "k" (thousand)
        if text.endswith("k"):
            return int(float(text[:-1]) * 1_000)
        # Latin "m" (million)
        if text.endswith("m"):
            return int(float(text[:-1]) * 1_000_000)
        return int(float(text))
    except (ValueError, TypeError):
        return 0


def _parse_duration(text: str) -> int:
    """Parse a duration string like '01:23' or '1:05:30' into seconds."""
    if not text:
        return 0
    text = text.strip()
    parts = text.split(":")
    try:
        if len(parts) == 3:
            return int(parts[0]) * 3600 + int(parts[1]) * 60 + int(parts[2])
        if len(parts) == 2:
            return int(parts[0]) * 60 + int(parts[1])
        return int(parts[0])
    except (ValueError, TypeError):
        return 0


def _extract_hashtags(text: str) -> List[str]:
    """Extract hashtags from a string (both # and Chinese style)."""
    if not text:
        return []
    # Match #hashtag patterns (supports Chinese characters)
    return re.findall(r"#([\w\u4e00-\u9fff]+)", text)


class DouyinScraper:
    """Playwright-based scraper for Douyin video search results.

    Uses headless Chromium with anti-detection measures including
    user-agent rotation, random delays, and viewport randomisation.
    """

    def __init__(self):
        self._browser = None
        self._playwright = None

    async def _ensure_browser(self):
        """Lazy-initialise the Playwright browser instance."""
        if self._browser is not None:
            return

        try:
            from playwright.async_api import async_playwright
        except ImportError:
            raise RuntimeError(
                "playwright is not installed. "
                "Run: pip install playwright && python -m playwright install chromium"
            )

        self._playwright = await async_playwright().start()
        self._browser = await self._playwright.chromium.launch(
            headless=True,
            args=[
                "--disable-blink-features=AutomationControlled",
                "--no-sandbox",
                "--disable-setuid-sandbox",
                "--disable-dev-shm-usage",
            ],
        )

    async def close(self):
        """Shut down browser and Playwright."""
        if self._browser:
            await self._browser.close()
            self._browser = None
        if self._playwright:
            await self._playwright.stop()
            self._playwright = None

    # -----------------------------------------------------------------
    # Public API
    # -----------------------------------------------------------------

    async def search_videos(
        self,
        keyword: str,
        max_results: int = 20,
    ) -> List[dict]:
        """Search Douyin for videos matching *keyword*.

        Args:
            keyword: Search query (Chinese or English).
            max_results: Maximum number of results to return (capped at 50).

        Returns:
            A list of dicts, each containing scraped video metadata.
            On failure returns as many partial results as were collected.
        """
        max_results = min(max_results, 50)
        results: List[dict] = []

        try:
            try:
                from app.config import settings
            except Exception:
                settings = None
            if settings and not settings.douyin_scraper_enabled:
                logger.warning("Douyin scraping disabled by config. Returning empty results.")
                return []
            await self._ensure_browser()
        except RuntimeError as exc:
            logger.error("Browser init failed: %s", exc)
            return results

        user_agent = random.choice(_USER_AGENTS)
        viewport_width = random.randint(1280, 1920)
        viewport_height = random.randint(800, 1080)

        context = None
        page = None

        try:
            context = await self._browser.new_context(
                user_agent=user_agent,
                viewport={"width": viewport_width, "height": viewport_height},
                locale="zh-CN",
                timezone_id="Asia/Shanghai",
                java_script_enabled=True,
            )

            # Mask webdriver flag
            await context.add_init_script(
                """
                Object.defineProperty(navigator, 'webdriver', {get: () => undefined});
                Object.defineProperty(navigator, 'plugins', {get: () => [1,2,3,4,5]});
                window.chrome = {runtime: {}};
                """
            )

            page = await context.new_page()

            # Warm-up request to establish cookies
            await page.goto("https://www.douyin.com/", wait_until="domcontentloaded", timeout=30_000)
            await asyncio.sleep(random.uniform(1.0, 2.0))

            # Random delay before navigating
            await asyncio.sleep(random.uniform(1.0, 3.0))

            search_url = _DOUYIN_SEARCH_URL.format(keyword=keyword)
            logger.info("Navigating to %s", search_url)

            await page.goto(search_url, wait_until="domcontentloaded", timeout=30_000)
            await asyncio.sleep(random.uniform(2.0, 4.0))

            # Attempt API-based extraction first
            api_results = await self._fetch_api_results(context, keyword, max_results)
            if api_results:
                return api_results[:max_results]

            # Try extracting from RENDER_DATA / INIT data in HTML
            html = await page.content()
            render_results = self._extract_from_render_data(html, max_results)
            if render_results:
                return render_results[:max_results]

            # Scroll to load more results
            scroll_count = max(1, max_results // 5)
            for _ in range(scroll_count):
                await page.evaluate("window.scrollBy(0, window.innerHeight)")
                await asyncio.sleep(random.uniform(0.8, 2.0))

            # ---------------------------------------------------------
            # Extract video cards
            # ---------------------------------------------------------
            # Douyin's DOM changes frequently; we try multiple selectors.
            card_selectors = [
                '[class*="search-result-card"]',
                '[class*="video-card"]',
                'li[class*="result"]',
                'div[data-e2e="search-card-video"]',
                'div[class*="PlayerContainer"]',
            ]

            cards = []
            for sel in card_selectors:
                cards = await page.query_selector_all(sel)
                if cards:
                    logger.info("Found %d cards with selector '%s'", len(cards), sel)
                    break

            if not cards:
                # Fallback: try extracting from page content via JS
                logger.warning("No cards found via selectors; attempting JS extraction")
                results = await self._extract_via_js(page, max_results)
                return results[:max_results]

            for card in cards[:max_results]:
                try:
                    video_data = await self._parse_card(card, page)
                    if video_data and video_data.get("title"):
                        results.append(video_data)
                        # Polite random delay between card parses
                        await asyncio.sleep(random.uniform(0.1, 0.3))
                except Exception as card_err:
                    logger.debug("Failed to parse a card: %s", card_err)
                    continue

        except Exception as exc:
            logger.error("Scraping failed for keyword '%s': %s", keyword, exc)
        finally:
            if page:
                try:
                    await page.close()
                except Exception:
                    pass
            if context:
                try:
                    await context.close()
                except Exception:
                    pass

        logger.info(
            "Scraped %d videos for keyword '%s' (requested %d)",
            len(results),
            keyword,
            max_results,
        )
        return results

    # -----------------------------------------------------------------
    # Internal helpers
    # -----------------------------------------------------------------

    async def _parse_card(self, card, page) -> Optional[dict]:
        """Extract metadata from a single video card element."""
        title = ""
        description = ""
        hashtags: List[str] = []
        views = 0
        likes = 0
        comments = 0
        shares = 0
        duration = 0
        thumbnail_url = ""

        # Title
        title_el = await card.query_selector(
            '[class*="title"], a[title], h2, span[class*="desc"]'
        )
        if title_el:
            title = (await title_el.inner_text()).strip()

        # Description / subtitle
        desc_el = await card.query_selector(
            '[class*="desc"], [class*="caption"], p'
        )
        if desc_el:
            description = (await desc_el.inner_text()).strip()

        # Combine title + description for hashtag extraction
        combined_text = f"{title} {description}"
        hashtags = _extract_hashtags(combined_text)

        # Engagement metrics
        metric_selectors = {
            "views": ['[class*="play-count"]', '[class*="view"]', '[data-e2e="video-count"]'],
            "likes": ['[class*="like-count"]', '[class*="digg"]', '[data-e2e="digg-count"]'],
            "comments": ['[class*="comment-count"]', '[data-e2e="comment-count"]'],
            "shares": ['[class*="share-count"]', '[data-e2e="share-count"]'],
        }

        for metric, selectors in metric_selectors.items():
            for sel in selectors:
                el = await card.query_selector(sel)
                if el:
                    raw = (await el.inner_text()).strip()
                    value = _parse_count(raw)
                    if metric == "views":
                        views = value
                    elif metric == "likes":
                        likes = value
                    elif metric == "comments":
                        comments = value
                    elif metric == "shares":
                        shares = value
                    break

        # Duration
        dur_el = await card.query_selector(
            '[class*="duration"], [class*="time"], span[class*="videoDuration"]'
        )
        if dur_el:
            duration = _parse_duration((await dur_el.inner_text()).strip())

        # Thumbnail
        img_el = await card.query_selector("img")
        if img_el:
            thumbnail_url = (await img_el.get_attribute("src")) or ""

        return {
            "title": title,
            "description": description,
            "hashtags": hashtags,
            "views": views,
            "likes": likes,
            "comments": comments,
            "shares": shares,
            "duration_sec": duration,
            "thumbnail_url": thumbnail_url,
        }

    async def _extract_via_js(self, page, max_results: int) -> List[dict]:
        """Fallback: scrape what we can from the page via JavaScript evaluation."""
        try:
            raw = await page.evaluate(
                """
                () => {
                    const items = [];
                    // Try to find any anchor tags that look like video links
                    const links = document.querySelectorAll('a[href*="/video/"], a[href*="/note/"]');
                    for (const link of links) {
                        const title = link.getAttribute('title')
                                     || link.innerText
                                     || '';
                        const img = link.querySelector('img');
                        const thumb = img ? (img.src || img.getAttribute('data-src') || '') : '';
                        if (title.trim()) {
                            items.push({
                                title: title.trim().substring(0, 500),
                                thumbnail_url: thumb,
                            });
                        }
                    }
                    return items;
                }
                """
            )

            results = []
            for item in (raw or [])[:max_results]:
                combined = item.get("title", "")
                results.append(
                    {
                        "title": item.get("title", ""),
                        "description": "",
                        "hashtags": _extract_hashtags(combined),
                        "views": 0,
                        "likes": 0,
                        "comments": 0,
                        "shares": 0,
                        "duration_sec": 0,
                        "thumbnail_url": item.get("thumbnail_url", ""),
                    }
                )
            return results
        except Exception as exc:
            logger.error("JS extraction failed: %s", exc)
            return []

    async def _fetch_api_results(self, context, keyword: str, max_results: int) -> List[dict]:
        """Attempt to fetch search results via Douyin web API using browser context."""
        try:
            params = {
                "device_platform": "webapp",
                "aid": "6383",
                "channel": "channel_pc_web",
                "search_channel": "aweme_general",
                "search_source": "normal_search",
                "keyword": keyword,
                "count": str(min(max_results, 20)),
                "offset": "0",
            }
            api_url = "https://www.douyin.com/aweme/v1/web/general/search/single/"
            response = await context.request.get(api_url, params=params, timeout=30_000)
            if not response.ok:
                logger.warning("Douyin API request failed: status=%s", response.status)
                return []
            data = await response.json()
            items = data.get("data") or []
            results = []
            for entry in items:
                aweme = entry.get("aweme_info") or entry.get("aweme_info_list")
                if not aweme:
                    continue
                if isinstance(aweme, list):
                    for it in aweme:
                        normalized = self._normalize_aweme_item(it)
                        if normalized:
                            results.append(normalized)
                else:
                    normalized = self._normalize_aweme_item(aweme)
                    if normalized:
                        results.append(normalized)
            if results:
                logger.info("API extracted %d items", len(results))
            return results
        except Exception as exc:
            logger.warning("API extraction failed: %s", exc)
            return []

    def _extract_from_render_data(self, html: str, max_results: int) -> List[dict]:
        """Parse embedded render data from the HTML for search results."""
        if not html:
            return []

        # Try common data blobs: RENDER_DATA or INIT_PROPS
        patterns = [
            r'id="RENDER_DATA"[^>]*>(.*?)<',
            r'window.__INIT_PROPS__\s*=\s*({.*?});',
            r'window.__INITIAL_STATE__\s*=\s*({.*?});',
        ]

        for pattern in patterns:
            match = re.search(pattern, html, re.DOTALL)
            if not match:
                continue
            raw = match.group(1)
            try:
                if "RENDER_DATA" in pattern:
                    raw = unquote(raw)
                data = json.loads(raw)
            except Exception:
                continue

            aweme_items = self._find_aweme_items(data)
            if aweme_items:
                results = [self._normalize_aweme_item(item) for item in aweme_items]
                results = [r for r in results if r]
                return results[:max_results]

        return []

    def _find_aweme_items(self, data) -> List[dict]:
        """Traverse a nested structure to find aweme items."""
        found = []

        def walk(node):
            if isinstance(node, dict):
                if "aweme_info" in node and isinstance(node["aweme_info"], dict):
                    found.append(node["aweme_info"])
                if "aweme_list" in node and isinstance(node["aweme_list"], list):
                    found.extend(node["aweme_list"])
                for value in node.values():
                    walk(value)
            elif isinstance(node, list):
                for item in node:
                    walk(item)

        walk(data)
        return found

    def _normalize_aweme_item(self, item: dict) -> Optional[dict]:
        """Normalize a Douyin aweme item into the standard result shape."""
        if not isinstance(item, dict):
            return None

        title = item.get("desc") or item.get("title") or ""
        stats = item.get("statistics") or {}
        duration_ms = item.get("duration")
        duration_sec = int(duration_ms / 1000) if isinstance(duration_ms, (int, float)) else 0

        thumb = ""
        video_url = ""
        video = item.get("video") or {}
        cover = video.get("cover") or {}
        if isinstance(cover, dict):
            urls = cover.get("url_list") or []
            if urls:
                thumb = urls[0]

        # Extract actual video stream URL
        play_addr = video.get("play_addr") or {}
        if isinstance(play_addr, dict):
            play_urls = play_addr.get("url_list") or []
            if play_urls:
                video_url = play_urls[0]

        return {
            "title": title,
            "description": title,
            "hashtags": _extract_hashtags(title),
            "views": stats.get("play_count", 0) or 0,
            "likes": stats.get("digg_count", 0) or 0,
            "comments": stats.get("comment_count", 0) or 0,
            "shares": stats.get("share_count", 0) or 0,
            "duration_sec": duration_sec,
            "thumbnail_url": thumb,
            "video_url": video_url,
        }
