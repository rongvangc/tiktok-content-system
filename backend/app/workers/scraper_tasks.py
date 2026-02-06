from __future__ import annotations

import logging
from typing import Any, Dict, List, Optional

from app.workers.celery_app import celery_app
from app.db.database import SessionLocal
from app.models.douyin_video import DouyinVideo

logger = logging.getLogger(__name__)


# Default keywords for categories if not provided
CATEGORY_KEYWORDS = {
    "dance": ["dance", "舞蹈", "跳舞", "dance challenge", "舞蹈教程"],
    "music": ["music", "音乐", "歌曲", "singing", "歌手"],
    "comedy": ["comedy", "funny", "搞笑", "爆笑", "幽默"],
    "food": ["food", "cooking", "美食", "烹饪", "食谱"],
    "travel": ["travel", "旅游", "旅行", "景点", "adventure"],
    "lifestyle": ["lifestyle", "生活", "日常", "分享", "vlog"],
    "fitness": ["fitness", "运动", "健身", "exercise", "瑜伽"],
    "tutorial": ["tutorial", "教程", "howto", "diy", "技巧"],
}

# Google sample video base URL
_GV = "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample"

# Mock video data for demo when scraping fails
MOCK_VIDEOS = {
    "dance": [
        {"title": "Amazing Dance Challenge 🕺", "description": "Latest dance trends compilation", "hashtags": ["dance", "challenge"], "views": 150000, "likes": 25000, "comments": 5000, "shares": 1200, "duration_sec": 45, "thumbnail_url": "https://images.unsplash.com/photo-1494225522237-47d39e5e63e2?w=400&h=225&fit=crop", "url": "https://www.douyin.com/video/7321940001234567890", "video_url": f"{_GV}/ForBiggerFun.mp4"},
        {"title": "街舞教学 - 基础动作", "description": "Learn street dance basics step by step", "hashtags": ["streetdance", "tutorial"], "views": 98000, "likes": 15000, "comments": 3200, "shares": 800, "duration_sec": 180, "thumbnail_url": "https://images.unsplash.com/photo-1506157786151-b8491531f063?w=400&h=225&fit=crop", "url": "https://www.douyin.com/video/7321940001234567891", "video_url": f"{_GV}/ForBiggerBlazes.mp4"},
        {"title": "翻跳 Taylor Swift MV", "description": "Beautiful dance cover of the latest hit", "hashtags": ["dance", "cover"], "views": 210000, "likes": 35000, "comments": 8000, "shares": 2500, "duration_sec": 240, "thumbnail_url": "https://images.unsplash.com/photo-1508700115892-e64db8cdf25f?w=400&h=225&fit=crop", "url": "https://www.douyin.com/video/7321940001234567892", "video_url": f"{_GV}/ForBiggerJoyrides.mp4"},
    ],
    "music": [
        {"title": "原创歌曲 - 青春梦想", "description": "Original music composition with piano", "hashtags": ["music", "original"], "views": 420000, "likes": 78000, "comments": 12000, "shares": 5000, "duration_sec": 210, "thumbnail_url": "https://images.unsplash.com/photo-1487180144351-b8472da7d491?w=400&h=225&fit=crop", "url": "https://www.douyin.com/video/7321940001234567893", "video_url": f"{_GV}/ForBiggerEscapes.mp4"},
        {"title": "Piano Cover - Imagine", "description": "John Lennon classic on grand piano", "hashtags": ["piano", "cover"], "views": 185000, "likes": 32000, "comments": 6500, "shares": 2000, "duration_sec": 240, "thumbnail_url": "https://images.unsplash.com/photo-1459749411175-04bf5292ceea?w=400&h=225&fit=crop", "url": "https://www.douyin.com/video/7321940001234567894", "video_url": f"{_GV}/ForBiggerMeltdowns.mp4"},
        {"title": "吉他弹唱 - 晴天", "description": "Guitar cover of Jay Chou's hit song", "hashtags": ["guitar", "jayzhou"], "views": 310000, "likes": 55000, "comments": 9000, "shares": 3200, "duration_sec": 195, "thumbnail_url": "https://images.unsplash.com/photo-1510915361894-db8b60106cb1?w=400&h=225&fit=crop", "url": "https://www.douyin.com/video/7321940001234567895", "video_url": f"{_GV}/Sintel.mp4"},
    ],
    "comedy": [
        {"title": "日常囧事合集 第5集", "description": "Funny everyday moments compilation", "hashtags": ["funny", "comedy"], "views": 560000, "likes": 125000, "comments": 25000, "shares": 8000, "duration_sec": 120, "thumbnail_url": "https://images.unsplash.com/photo-1492684223066-81342ee5ff30?w=400&h=225&fit=crop", "url": "https://www.douyin.com/video/7321940001234567896", "video_url": f"{_GV}/ForBiggerFun.mp4"},
        {"title": "模仿秀 - 各种角色", "description": "Hilarious celebrity impressions", "hashtags": ["comedy", "impression"], "views": 380000, "likes": 95000, "comments": 18000, "shares": 6000, "duration_sec": 150, "thumbnail_url": "https://images.unsplash.com/photo-1527224857830-43a7acc85260?w=400&h=225&fit=crop", "url": "https://www.douyin.com/video/7321940001234567897", "video_url": f"{_GV}/ForBiggerJoyrides.mp4"},
        {"title": "当代年轻人的日常", "description": "Modern youth comedy skit", "hashtags": ["skit", "comedy"], "views": 720000, "likes": 180000, "comments": 32000, "shares": 12000, "duration_sec": 90, "thumbnail_url": "https://images.unsplash.com/photo-1459749411175-04bf5292ceea?w=400&h=225&fit=crop", "url": "https://www.douyin.com/video/7321940001234567898", "video_url": f"{_GV}/ForBiggerBlazes.mp4"},
    ],
    "food": [
        {"title": "5分钟快手早餐", "description": "Quick and delicious breakfast recipe in 5 minutes", "hashtags": ["food", "recipe"], "views": 620000, "likes": 142000, "comments": 28000, "shares": 9000, "duration_sec": 300, "thumbnail_url": "https://images.unsplash.com/photo-1495521821757-a1efb6729352?w=400&h=225&fit=crop", "url": "https://www.douyin.com/video/7321940001234567899", "video_url": f"{_GV}/ForBiggerMeltdowns.mp4"},
        {"title": "街头美食探店", "description": "Street food review - hidden gems in the city", "hashtags": ["food", "foodie"], "views": 480000, "likes": 108000, "comments": 20000, "shares": 7000, "duration_sec": 180, "thumbnail_url": "https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=400&h=225&fit=crop", "url": "https://www.douyin.com/video/7321940001234567900", "video_url": f"{_GV}/ForBiggerEscapes.mp4"},
        {"title": "火锅底料自己做", "description": "Homemade hotpot base recipe from scratch", "hashtags": ["hotpot", "recipe"], "views": 350000, "likes": 82000, "comments": 15000, "shares": 5500, "duration_sec": 420, "thumbnail_url": "https://images.unsplash.com/photo-1555126634-323283e090fa?w=400&h=225&fit=crop", "url": "https://www.douyin.com/video/7321940001234567901", "video_url": f"{_GV}/BigBuckBunny.mp4"},
    ],
    "travel": [
        {"title": "云南旅行攻略 🏔️", "description": "Complete Yunnan travel guide with hidden spots", "hashtags": ["travel", "yunnan"], "views": 290000, "likes": 52000, "comments": 8000, "shares": 4500, "duration_sec": 360, "thumbnail_url": "https://images.unsplash.com/photo-1506905925346-21bda4d32df4?w=400&h=225&fit=crop", "url": "https://www.douyin.com/video/7321940001234567902", "video_url": f"{_GV}/SubaruOutbackOnStreetAndDirt.mp4"},
        {"title": "日本东京一日游", "description": "One perfect day exploring Tokyo", "hashtags": ["japan", "tokyo", "travel"], "views": 410000, "likes": 72000, "comments": 11000, "shares": 6200, "duration_sec": 480, "thumbnail_url": "https://images.unsplash.com/photo-1540959733332-eab4deabeeaf?w=400&h=225&fit=crop", "url": "https://www.douyin.com/video/7321940001234567903", "video_url": f"{_GV}/WeAreGoingOnBullrun.mp4"},
        {"title": "西藏自驾 - 天路之旅", "description": "Epic road trip to Tibet along the sky road", "hashtags": ["tibet", "roadtrip"], "views": 520000, "likes": 98000, "comments": 16000, "shares": 8800, "duration_sec": 540, "thumbnail_url": "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?w=400&h=225&fit=crop", "url": "https://www.douyin.com/video/7321940001234567904", "video_url": f"{_GV}/WhatCarCanYouGetForAGrand.mp4"},
    ],
    "lifestyle": [
        {"title": "极简生活 - 断舍离", "description": "Minimalist lifestyle tips and decluttering", "hashtags": ["minimalist", "lifestyle"], "views": 180000, "likes": 38000, "comments": 5500, "shares": 3200, "duration_sec": 240, "thumbnail_url": "https://images.unsplash.com/photo-1501183638710-841dd1904471?w=400&h=225&fit=crop", "url": "https://www.douyin.com/video/7321940001234567905", "video_url": f"{_GV}/ElephantsDream.mp4"},
        {"title": "一个人的周末 Vlog", "description": "Weekend vlog - cozy day living alone", "hashtags": ["vlog", "weekend"], "views": 265000, "likes": 45000, "comments": 7800, "shares": 2800, "duration_sec": 600, "thumbnail_url": "https://images.unsplash.com/photo-1489710437720-ebb67ec84dd2?w=400&h=225&fit=crop", "url": "https://www.douyin.com/video/7321940001234567906", "video_url": f"{_GV}/ForBiggerJoyrides.mp4"},
        {"title": "租房改造 - 小空间大变样", "description": "Small apartment makeover on a budget", "hashtags": ["homedecor", "makeover"], "views": 440000, "likes": 86000, "comments": 14000, "shares": 7500, "duration_sec": 300, "thumbnail_url": "https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?w=400&h=225&fit=crop", "url": "https://www.douyin.com/video/7321940001234567907", "video_url": f"{_GV}/VolkswagenGTIReview.mp4"},
    ],
    "fitness": [
        {"title": "15分钟全身燃脂 🔥", "description": "Full body HIIT workout - no equipment needed", "hashtags": ["fitness", "HIIT"], "views": 680000, "likes": 145000, "comments": 22000, "shares": 11000, "duration_sec": 900, "thumbnail_url": "https://images.unsplash.com/photo-1534438327276-14e5300c3a48?w=400&h=225&fit=crop", "url": "https://www.douyin.com/video/7321940001234567908", "video_url": f"{_GV}/ForBiggerBlazes.mp4"},
        {"title": "瑜伽入门 - 每日10分钟", "description": "Daily 10-minute beginner yoga routine", "hashtags": ["yoga", "fitness"], "views": 320000, "likes": 58000, "comments": 9500, "shares": 4800, "duration_sec": 600, "thumbnail_url": "https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?w=400&h=225&fit=crop", "url": "https://www.douyin.com/video/7321940001234567909", "video_url": f"{_GV}/ForBiggerEscapes.mp4"},
        {"title": "新手健身房指南", "description": "Complete gym guide for absolute beginners", "hashtags": ["gym", "beginner"], "views": 250000, "likes": 42000, "comments": 7200, "shares": 3500, "duration_sec": 480, "thumbnail_url": "https://images.unsplash.com/photo-1571019614242-c5c5dee9f50b?w=400&h=225&fit=crop", "url": "https://www.douyin.com/video/7321940001234567910", "video_url": f"{_GV}/TearsOfSteel.mp4"},
    ],
    "tutorial": [
        {"title": "Photoshop 基础教程", "description": "Learn Photoshop from scratch - complete guide", "hashtags": ["photoshop", "tutorial"], "views": 390000, "likes": 65000, "comments": 11000, "shares": 8500, "duration_sec": 720, "thumbnail_url": "https://images.unsplash.com/photo-1498050108023-c5249f4df085?w=400&h=225&fit=crop", "url": "https://www.douyin.com/video/7321940001234567911", "video_url": f"{_GV}/ElephantsDream.mp4"},
        {"title": "Python编程入门", "description": "Python programming for beginners - first steps", "hashtags": ["python", "coding"], "views": 510000, "likes": 92000, "comments": 15000, "shares": 9800, "duration_sec": 600, "thumbnail_url": "https://images.unsplash.com/photo-1461749280684-dccba630e2f6?w=400&h=225&fit=crop", "url": "https://www.douyin.com/video/7321940001234567912", "video_url": f"{_GV}/Sintel.mp4"},
        {"title": "手机摄影技巧 📱", "description": "Phone photography tips to level up your shots", "hashtags": ["photography", "tips"], "views": 430000, "likes": 78000, "comments": 12500, "shares": 7200, "duration_sec": 300, "thumbnail_url": "https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=400&h=225&fit=crop", "url": "https://www.douyin.com/video/7321940001234567913", "video_url": f"{_GV}/BigBuckBunny.mp4"},
    ],
}


def _get_mock_videos(category: str, max_count: int = 20) -> List[dict]:
    """Get mock video data for a category when scraping fails."""
    import random

    if category not in MOCK_VIDEOS:
        return []

    videos = MOCK_VIDEOS[category]
    result = []
    for video in videos:
        mock_video = video.copy()
        mock_video["views"] = int(mock_video["views"] * random.uniform(0.8, 1.2))
        mock_video["likes"] = int(mock_video["likes"] * random.uniform(0.8, 1.2))
        mock_video["comments"] = int(mock_video["comments"] * random.uniform(0.8, 1.2))
        mock_video["shares"] = int(mock_video["shares"] * random.uniform(0.8, 1.2))
        result.append(mock_video)

    return result[:max_count]


@celery_app.task(
    name="app.workers.scraper_tasks.scrape_douyin_task",
    bind=True,
    max_retries=3,
    default_retry_delay=30,
    acks_late=True,
    soft_time_limit=120,
    time_limit=150,
)
def scrape_douyin_task(
    self,
    keyword: str,
    category: Optional[str] = None,
    max_results: int = 20,
) -> Dict[str, Any]:
    """Scrape TikTok/YouTube videos for *keyword* using yt-dlp, score them,
    and persist to the DB.  Falls back to mock data when yt-dlp returns nothing.

    Parameters
    ----------
    keyword:
        Search term.
    category:
        Optional category label to assign to every scraped video.
    max_results:
        Maximum number of results to scrape (default 20).

    Returns
    -------
    dict  {"scraped_count": int, "keyword": str}
    """
    from app.services.tiktok_scraper import TikTokScraper
    from app.services.analytics import calculate_engagement_score, classify_video

    logger.info("Starting yt-dlp scrape for keyword=%r, max_results=%d", keyword, max_results)
    self.update_state(state="STARTED", meta={"stage": "scraping", "keyword": keyword})

    scraper = TikTokScraper()
    raw_results: List[Dict[str, Any]] = []

    # ------------------------------------------------------------------
    # 1. Try yt-dlp scraping (TikTok direct → ytsearch fallback)
    # ------------------------------------------------------------------
    try:
        # First try direct TikTok tag scrape
        raw_results = scraper.search_tiktok_directly(keyword, max_results=max_results)
    except Exception as exc:
        logger.warning("Direct TikTok scrape failed for keyword=%r: %s", keyword, exc)

    if not raw_results:
        try:
            # Fallback to yt-dlp ytsearch (searches YouTube for TikTok-style content)
            raw_results = scraper.search_videos(keyword, max_results=max_results)
        except Exception as exc:
            logger.warning("yt-dlp ytsearch failed for keyword=%r: %s", keyword, exc)

    # ------------------------------------------------------------------
    # 2. Fallback to mock data if yt-dlp returned nothing
    # ------------------------------------------------------------------
    if not raw_results:
        logger.warning("yt-dlp returned no results for keyword=%r, falling back to mock data", keyword)
        guessed_category = None
        keyword_lower = keyword.lower()
        for cat, keywords_list in CATEGORY_KEYWORDS.items():
            if keyword_lower in [k.lower() for k in keywords_list]:
                guessed_category = cat
                break

        if guessed_category:
            logger.info("Using mock data for guessed category=%r", guessed_category)
            raw_results = _get_mock_videos(guessed_category, max_results)

        if not raw_results:
            logger.warning("No mock data available for keyword=%r", keyword)
            return {"scraped_count": 0, "keyword": keyword}

    logger.info("Got %d results for keyword=%r", len(raw_results), keyword)
    self.update_state(state="STARTED", meta={"stage": "persisting", "count": len(raw_results)})

    # ------------------------------------------------------------------
    # 3. Process, score, classify, and persist each result
    # ------------------------------------------------------------------
    db = SessionLocal()
    scraped_count = 0

    try:
        for item in raw_results:
            try:
                # Skip duplicates by URL
                existing_url = item.get("url", "")
                if existing_url:
                    exists = db.query(DouyinVideo).filter(
                        DouyinVideo.douyin_url == existing_url
                    ).first()
                    if exists:
                        logger.debug("Skipping duplicate: %s", existing_url)
                        continue

                engagement_score = calculate_engagement_score(
                    item.get("views", 0),
                    item.get("likes", 0),
                    item.get("comments", 0),
                    item.get("shares", 0),
                )
                classification = classify_video(
                    item.get("title", ""),
                    item.get("description", ""),
                    item.get("hashtags", []),
                )

                video = DouyinVideo(
                    douyin_url=item.get("url", ""),
                    title=item.get("title", ""),
                    description=item.get("description", ""),
                    hashtags=item.get("hashtags", []),
                    views=item.get("views", 0),
                    likes=item.get("likes", 0),
                    comments=item.get("comments", 0),
                    shares=item.get("shares", 0),
                    duration_sec=item.get("duration_sec", 0),
                    category=category or classification.get("category"),
                    format_type=classification.get("format_type"),
                    hook_style=classification.get("hook_style"),
                    thumbnail_url=item.get("thumbnail_url", ""),
                    video_url=item.get("video_url", ""),
                    engagement_score=engagement_score,
                )
                db.add(video)
                scraped_count += 1
            except Exception:
                logger.exception("Failed to process scraped item: %s", item.get("url", "unknown"))
                continue

        db.commit()
        logger.info("Persisted %d videos for keyword=%r", scraped_count, keyword)
    except Exception as exc:
        db.rollback()
        logger.error("DB commit failed for keyword=%r: %s", keyword, exc, exc_info=True)
        raise self.retry(exc=exc)
    finally:
        db.close()

    return {"scraped_count": scraped_count, "keyword": keyword}


@celery_app.task(
    name="app.workers.scraper_tasks.scrape_category_task",
    bind=True,
    max_retries=2,
    default_retry_delay=30,
    acks_late=True,
    soft_time_limit=180,
    time_limit=210,
)
def scrape_category_task(
    self,
    category: str,
    keywords: Optional[List[str]] = None,
    max_results_per_keyword: int = 20,
) -> Dict[str, Any]:
    """Scrape TikTok/YouTube videos by category using yt-dlp.

    Falls back to mock data when yt-dlp returns nothing.

    Parameters
    ----------
    category:
        Category name (e.g., 'dance', 'music', 'food').
    keywords:
        List of keywords to scrape. If None, uses default keywords for category.
    max_results_per_keyword:
        Maximum number of results per keyword (default 20).

    Returns
    -------
    dict  {"scraped_count": int, "category": str, "keywords": List[str]}
    """
    from app.services.tiktok_scraper import TikTokScraper
    from app.services.analytics import calculate_engagement_score, classify_video

    # Use provided keywords or defaults for category
    if not keywords:
        keywords = CATEGORY_KEYWORDS.get(category.lower(), [category])

    logger.info("Starting category scrape for category=%r with keywords=%s", category, keywords)
    self.update_state(state="STARTED", meta={"stage": "scraping", "category": category})

    # ------------------------------------------------------------------
    # 1. Try yt-dlp scraping via TikTokScraper
    # ------------------------------------------------------------------
    scraper = TikTokScraper()
    all_items: List[Dict[str, Any]] = []

    try:
        all_items = scraper.get_category_videos(
            category=category,
            keywords=keywords,
            max_results=max_results_per_keyword,
        )
        logger.info("yt-dlp returned %d results for category=%r", len(all_items), category)
    except Exception as exc:
        logger.warning("yt-dlp category scrape failed for %r: %s", category, exc)

    # ------------------------------------------------------------------
    # 2. Fallback to mock data if yt-dlp returned nothing
    # ------------------------------------------------------------------
    if not all_items:
        logger.info("yt-dlp returned no results — falling back to mock data for category=%r", category)
        mock = _get_mock_videos(category, max_results_per_keyword)
        if mock:
            all_items.extend(mock)

    if not all_items:
        logger.warning("No data available for category=%r", category)
        return {"scraped_count": 0, "category": category, "keywords": keywords}

    self.update_state(state="STARTED", meta={"stage": "persisting", "count": len(all_items)})

    # ------------------------------------------------------------------
    # 3. Persist to database
    # ------------------------------------------------------------------
    db = SessionLocal()
    total_scraped = 0

    try:
        for item in all_items:
            try:
                # Skip duplicates by URL
                existing_url = item.get("url", "")
                if existing_url:
                    exists = db.query(DouyinVideo).filter(
                        DouyinVideo.douyin_url == existing_url
                    ).first()
                    if exists:
                        logger.debug("Skipping duplicate: %s", existing_url)
                        continue

                engagement_score = calculate_engagement_score(
                    item.get("views", 0),
                    item.get("likes", 0),
                    item.get("comments", 0),
                    item.get("shares", 0),
                )
                classification = classify_video(
                    item.get("title", ""),
                    item.get("description", ""),
                    item.get("hashtags", []),
                )

                video = DouyinVideo(
                    douyin_url=item.get("url", ""),
                    title=item.get("title", ""),
                    description=item.get("description", ""),
                    hashtags=item.get("hashtags", []),
                    views=item.get("views", 0),
                    likes=item.get("likes", 0),
                    comments=item.get("comments", 0),
                    shares=item.get("shares", 0),
                    duration_sec=item.get("duration_sec", 0),
                    category=category,
                    format_type=classification.get("format_type"),
                    hook_style=classification.get("hook_style"),
                    thumbnail_url=item.get("thumbnail_url", ""),
                    video_url=item.get("video_url", ""),
                    engagement_score=engagement_score,
                )
                db.add(video)
                total_scraped += 1
            except Exception:
                logger.exception("Failed to process scraped item: %s", item.get("url", "unknown"))
                continue

        db.commit()
        logger.info("Persisted %d videos for category=%r", total_scraped, category)
    except Exception as exc:
        db.rollback()
        logger.error("DB commit failed for category=%r: %s", category, exc, exc_info=True)
        raise self.retry(exc=exc)
    finally:
        db.close()

    logger.info("Category scrape complete: scraped_count=%d, category=%r", total_scraped, category)
    return {"scraped_count": total_scraped, "category": category, "keywords": keywords}
