import os
from typing import Dict, Any
from dotenv import load_dotenv
from prompts import (
    VLM_PROMPT, 
)

# Load environment variables
load_dotenv()

AI_CONFIG: Dict[str, Any] = {
    # Model Configuration (loaded from .env with fallbacks)
    "DEFAULT_MODEL": os.getenv("DEFAULT_MODEL", "openai/gpt-5-mini"),
    "ANALYSIS_MODEL": os.getenv("ANALYSIS_MODEL", "openai/gpt-5-mini"),
    "FORMATTER_MODEL": os.getenv("FORMATTER_MODEL", "openai/gpt-4.1-mini"),
    "LATEX_FORMATTER_MODEL": os.getenv("LATEX_FORMATTER_MODEL", "openai/gpt-4.1-mini"),
    "CREATOR_MODEL": os.getenv("CREATOR_MODEL", "deepseek/deepseek-r1-0528"),
    
    # Temperature settings
    "DEFAULT_TEMPERATURE": 0.2,
    "EXTRACTOR_TEMPERATURE": 0.2,
    "ANALYSIS_TEMPERATURE": 0,
    "FORMATTER_TEMPERATURE": 0.1,
    "CREATOR_TEMPERATURE": 0.2,
    "LATEX_FORMATTER_TEMPERATURE": 0.1,
    # Processing limits
    "MAX_ITERATIONS": 1,  # Maximum number of Question Creator -> Analysis cycles
    "PDF_CHUNK_SIZE": 4000,
    "PDF_CHUNK_OVERLAP": 200,
    
    # Agent-specific token limits
    "DEFAULT_MAX_TOKENS": 25000,
    "FORMATTER_MAX_TOKENS": 25000,
    "LATEX_FORMATTER_MAX_TOKENS": 25000,
    "QUESTION_CREATOR_MAX_TOKENS": 25000,
    "ANALYSIS_MAX_TOKENS": 35000,  # Increased for combined analysis+decision
    "EXTRACTOR_MAX_TOKENS": 10000,
    
    # Environment-based configuration
    "API_KEY": os.getenv("OPENROUTER_API_KEY"),
    "OPENAI_API_KEY": os.getenv("OPENAI_API_KEY"),
    "SITE_URL": os.getenv("NEXT_PUBLIC_OPENROUTER_SITE_URL", "http://localhost:3000"),
    "SITE_NAME": "QuestGen"
}

VLM_CONFIG: Dict[str, Any] = {
    # Core model settings - Optimized for GPT-4.1-mini
    "VLM_MODEL": os.getenv("VLM_MODEL", "gpt-4.1-mini"),
    "VLM_TEMPERATURE": 0,
    "VLM_MAX_TOKENS": 30000,        # Increased from 1200 to handle complex slides
    "VLM_PROMPT": VLM_PROMPT,  # Use optimized prompt from prompts.py
    "VLM_JSON_MODE": True,     # Enable JSON structured output

    # Multi-image tiling settings
    "MAX_IMAGES_PER_PAGE": 2,          # 1 full + top 1 crop
    "TILE_SIZE": (1280, 1280),
    "TILE_OVERLAP": 0.22,
    "PICK_TOP_TILES": 5,

    # Token optimization control - Disabled for math content preservation
    "DISABLE_TOKEN_OPT": True,         # Avoid excessive downscaling that blurs formulas
    
    # Render settings - Higher resolution for better text/formula readability
    "RENDER_LONG_EDGE": 1024,          # Increased from 768
    "HI_DETAIL_LONG_EDGE": 1280,       # Increased from 1024

    # Concurrency & rate limiting
    "MAX_CONCURRENCY": 6,
    "BATCH_SIZE": 30,
    "MAX_RETRIES": 6,
    "RETRY_DELAY_SECONDS": 3,
    "RATE_LIMIT_DELAY": 1.5,
    
    # Slide-level retry logic
    "MAX_SLIDE_RETRIES": 3,            # Retry failed slides up to 3 times
    "SLIDE_RETRY_DELAY": 2,            # Base delay between slide retries (multiplied by attempt number)

    # Image encoding
    "USE_WEBP": True,
    "WEBP_QUALITY": 88,
}

# Redis Configuration
REDIS_CONFIG: Dict[str, Any] = {
    "REDIS_HOST": os.getenv("REDIS_HOST", "localhost"),
    "REDIS_PORT": int(os.getenv("REDIS_PORT", "6379")),
    "REDIS_DB": int(os.getenv("REDIS_DB", "0")),
    "REDIS_PASSWORD": os.getenv("REDIS_PASSWORD", None),
    "REDIS_DECODE_RESPONSES": True,
    "REDIS_SOCKET_TIMEOUT": 30,
    "REDIS_SOCKET_CONNECT_TIMEOUT": 30,
    "VLM_CACHE_PREFIX": "vlm_cache:",
    "VLM_CACHE_TTL": int(os.getenv("VLM_CACHE_TTL", "86400")),  # 24 hours default
}