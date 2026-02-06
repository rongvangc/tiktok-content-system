"""
Analytics service for the TikTok Content System.

Provides engagement scoring, video classification, caption/hashtag
suggestion, and ranking utilities.
"""

import logging
import re
from typing import Dict, List, Optional

from sqlalchemy.orm import Session

from app.models.douyin_video import DouyinVideo
from app.models.idea import Idea
from app.models.script import Script
from app.models.video_project import VideoProject

logger = logging.getLogger(__name__)

# =====================================================================
# Category keyword mappings
# =====================================================================

_CATEGORY_KEYWORDS: Dict[str, List[str]] = {
    "sales": [
        "bán", "sale", "giảm giá", "mua", "khuyến mãi", "deal", "flash sale",
        "order", "đặt hàng", "freeship", "ship", "giá rẻ", "giá tốt",
        "卖", "销售", "优惠", "打折", "促销", "秒杀",
    ],
    "clothing": [
        "thời trang", "áo", "quần", "váy", "outfit", "ootd", "fashion",
        "dress", "style", "mặc", "giày", "túi", "phụ kiện",
        "穿搭", "时尚", "衣服", "裙子", "鞋", "包",
    ],
    "sports": [
        "thể thao", "gym", "fitness", "workout", "tập", "chạy bộ",
        "bóng đá", "bóng rổ", "yoga", "exercise", "sport",
        "运动", "健身", "跑步", "足球", "篮球", "瑜伽",
    ],
    "beauty": [
        "makeup", "skincare", "trang điểm", "làm đẹp", "son", "kem",
        "serum", "beauty", "dưỡng da", "mỹ phẩm", "nail",
        "化妆", "护肤", "美妆", "口红", "面膜",
    ],
    "food": [
        "ăn", "nấu", "food", "cooking", "recipe", "đồ ăn", "món",
        "nhà hàng", "review đồ ăn", "ẩm thực", "bếp", "mukbang",
        "美食", "吃", "做饭", "菜谱", "餐厅", "小吃",
    ],
    "tech": [
        "tech", "công nghệ", "điện thoại", "laptop", "phone", "iphone",
        "samsung", "review", "unboxing", "gadget", "app",
        "科技", "手机", "电脑", "数码", "测评",
    ],
    "education": [
        "học", "learn", "kiến thức", "giáo dục", "mẹo", "tip",
        "hướng dẫn", "education", "study", "tutorial", "how to",
        "教育", "学习", "知识", "教程", "技巧",
    ],
    "entertainment": [
        "hài", "funny", "comedy", "vui", "cười", "giải trí",
        "entertainment", "meme", "prank", "dance", "nhảy",
        "搞笑", "娱乐", "段子", "舞蹈", "唱歌",
    ],
    "lifestyle": [
        "cuộc sống", "lifestyle", "daily", "vlog", "nhật ký",
        "routine", "decor", "nhà cửa", "travel", "du lịch",
        "生活", "日常", "旅行", "家居", "装修",
    ],
}

# =====================================================================
# Format type keyword mappings
# =====================================================================

_FORMAT_KEYWORDS: Dict[str, List[str]] = {
    "product_review": [
        "review", "đánh giá", "unboxing", "trên tay", "so sánh",
        "comparison", "测评", "开箱", "对比",
    ],
    "educational_tip": [
        "tip", "mẹo", "kiến thức", "bí quyết", "cách", "hướng dẫn",
        "how to", "did you know", "fact", "小技巧", "知识",
    ],
    "storytelling": [
        "story", "câu chuyện", "kể", "journey", "experience",
        "storytime", "故事", "经历", "分享",
    ],
    "challenge": [
        "challenge", "thử thách", "thử", "dare", "trend",
        "挑战", "趋势",
    ],
    "tutorial": [
        "tutorial", "hướng dẫn", "cách làm", "diy", "step by step",
        "bước", "教程", "DIY", "步骤",
    ],
    "vlog": [
        "vlog", "daily", "nhật ký", "a day", "routine",
        "日常", "Vlog", "记录",
    ],
}

# =====================================================================
# Hook style keyword mappings
# =====================================================================

_HOOK_KEYWORDS: Dict[str, List[str]] = {
    "question": [
        "?", "bạn có biết", "tại sao", "làm sao", "how", "why",
        "what", "bao giờ", "ai", "ở đâu", "你知道吗", "为什么", "怎么",
    ],
    "bold_statement": [
        "sự thật", "không thể tin", "tốt nhất", "worst", "best",
        "số 1", "top", "nhất", "最好", "第一", "绝对",
    ],
    "shocking_fact": [
        "sốc", "shock", "không ngờ", "bất ngờ", "shocking",
        "kinh ngạc", "unbelievable", "震惊", "想不到", "竟然",
    ],
    "before_after": [
        "before", "after", "trước", "sau", "transformation",
        "biến đổi", "变化", "之前", "之后", "改造",
    ],
    "countdown": [
        "top", "top 5", "top 10", "ranking", "xếp hạng",
        "danh sách", "list", "排名", "盘点",
    ],
}

# =====================================================================
# Vietnamese + trending hashtag pools for suggestion
# =====================================================================

_BASE_HASHTAGS_VI = [
    "#tiktokvietnam", "#fyp", "#foryou", "#xuhuong", "#viral",
    "#trending", "#tiktokvn", "#fypシ", "#xuhuongtiktok",
    "#videohot", "#viral2024",
]

_CATEGORY_HASHTAGS: Dict[str, List[str]] = {
    "sales": ["#muasam", "#giamgia", "#shopping", "#dealgia", "#khuyenmai"],
    "clothing": ["#thoitrang", "#ootd", "#fashion", "#outfit", "#styletiktok"],
    "sports": ["#thethao", "#gym", "#fitness", "#workout", "#healthy"],
    "beauty": ["#lamdep", "#makeup", "#skincare", "#beautytips", "#mypham"],
    "food": ["#amthuc", "#foodtiktok", "#cooking", "#monngon", "#review"],
    "tech": ["#congnghe", "#tech", "#reviewdientu", "#gadget", "#tinhte"],
    "education": ["#hocmoingoai", "#kienthuc", "#meohay", "#hoctap", "#tips"],
    "entertainment": ["#giaitri", "#haivl", "#funny", "#cuoi", "#nhac"],
    "lifestyle": ["#cuocsong", "#daily", "#vlog", "#dulich", "#routine"],
    "other": ["#tiktok", "#share", "#content", "#creative", "#video"],
}


# =====================================================================
# Public functions
# =====================================================================


def calculate_engagement_score(
    views: int,
    likes: int,
    comments: int,
    shares: int,
) -> float:
    """Calculate an engagement score as a percentage.

    Formula: ((likes + comments*2 + shares*3) / max(views, 1)) * 100

    A higher score indicates stronger audience engagement relative
    to the number of views.
    """
    denominator = max(views, 1)
    score = ((likes + comments * 2 + shares * 3) / denominator) * 100
    return round(score, 4)


def classify_video(
    title: str,
    description: str,
    hashtags: Optional[List[str]] = None,
) -> Dict[str, str]:
    """Classify a video by category, format type, and hook style.

    Uses keyword matching against the combined text of *title*,
    *description*, and *hashtags*.

    Returns:
        {
            "category": str,
            "format_type": str,
            "hook_style": str,
        }
    """
    hashtags = hashtags or []
    combined = (
        f"{title} {description} {' '.join(hashtags)}"
    ).lower()

    category = _match_best(_CATEGORY_KEYWORDS, combined, default="other")
    format_type = _match_best(_FORMAT_KEYWORDS, combined, default="other")
    hook_style = _match_best(_HOOK_KEYWORDS, combined, default="other")

    return {
        "category": category,
        "format_type": format_type,
        "hook_style": hook_style,
    }


def suggest_caption_and_hashtags(
    db: Session,
    video_project: VideoProject,
) -> Dict:
    """Generate a caption suggestion and hashtag list for a video project.

    Looks up the linked idea and its source Douyin video to build context,
    then generates a caption from the script content and suggests 10-15
    relevant TikTok hashtags (Vietnamese + trending).

    Returns:
        {"caption": str, "hashtags": list[str]}
    """
    caption_parts: List[str] = []
    category = "other"
    extra_tags: List[str] = []

    # --- Resolve the idea -----------------------------------------------
    idea: Optional[Idea] = None
    if video_project.idea_id:
        idea = db.query(Idea).filter(Idea.id == video_project.idea_id).first()

    # --- Resolve the source Douyin video --------------------------------
    douyin_video: Optional[DouyinVideo] = None
    if idea and idea.douyin_video_id:
        douyin_video = (
            db.query(DouyinVideo)
            .filter(DouyinVideo.id == idea.douyin_video_id)
            .first()
        )

    # --- Resolve the script ---------------------------------------------
    script: Optional[Script] = None
    if video_project.script_id:
        script = (
            db.query(Script).filter(Script.id == video_project.script_id).first()
        )

    # --- Build caption --------------------------------------------------
    if idea:
        if idea.hook_description:
            caption_parts.append(idea.hook_description.strip())
        elif idea.title:
            caption_parts.append(idea.title.strip())

    if script and script.content_text:
        # Use the first 200 characters of the script as a teaser
        teaser = script.content_text.strip()[:200]
        if teaser:
            # Trim to the last complete sentence if possible
            last_period = max(
                teaser.rfind("."), teaser.rfind("!"), teaser.rfind("?")
            )
            if last_period > 50:
                teaser = teaser[: last_period + 1]
            caption_parts.append(teaser)

    if not caption_parts:
        caption_parts.append("Check out this video!")

    caption = " ".join(caption_parts)

    # --- Determine category for hashtag pool ----------------------------
    if douyin_video and douyin_video.category:
        category = douyin_video.category
    elif idea:
        classification = classify_video(
            idea.title or "",
            idea.concept_brief or "",
            [],
        )
        category = classification["category"]

    # --- Collect hashtags from Douyin source -----------------------------
    if douyin_video and douyin_video.hashtags:
        for tag in douyin_video.hashtags[:5]:
            tag_str = str(tag).strip()
            if not tag_str.startswith("#"):
                tag_str = f"#{tag_str}"
            extra_tags.append(tag_str)

    # --- Build final hashtag list (10–15) --------------------------------
    pool = list(_BASE_HASHTAGS_VI)
    cat_tags = _CATEGORY_HASHTAGS.get(category, _CATEGORY_HASHTAGS["other"])
    pool.extend(cat_tags)
    pool.extend(extra_tags)

    # De-duplicate while preserving order
    seen: set = set()
    unique: List[str] = []
    for tag in pool:
        tag_lower = tag.lower()
        if tag_lower not in seen:
            seen.add(tag_lower)
            unique.append(tag)

    # Target 10–15 hashtags
    hashtags = unique[:15]
    if len(hashtags) < 10:
        # Pad with generic tags
        padding = [
            "#tiktok", "#content", "#creative", "#video", "#watch",
            "#share", "#like", "#follow", "#2024", "#hot",
        ]
        for p in padding:
            if p.lower() not in seen:
                hashtags.append(p)
                seen.add(p.lower())
            if len(hashtags) >= 12:
                break

    return {
        "caption": caption,
        "hashtags": hashtags,
    }


def rank_videos(videos: list) -> list:
    """Rank a list of video dicts or ORM objects by engagement score (desc).

    Each element must have an ``engagement_score`` attribute or key.
    """
    def _get_score(v):
        if isinstance(v, dict):
            return v.get("engagement_score", 0.0)
        return getattr(v, "engagement_score", 0.0)

    return sorted(videos, key=_get_score, reverse=True)


# =====================================================================
# Internal helpers
# =====================================================================


def _match_best(
    keyword_map: Dict[str, List[str]],
    text: str,
    default: str = "other",
) -> str:
    """Return the key from *keyword_map* whose keywords score highest
    against *text*.  Uses simple case-insensitive substring matching
    with a count-based scoring approach.
    """
    best_key = default
    best_score = 0

    for key, keywords in keyword_map.items():
        score = 0
        for kw in keywords:
            if kw.lower() in text:
                score += 1
        if score > best_score:
            best_score = score
            best_key = key

    return best_key
