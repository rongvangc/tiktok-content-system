"""Alembic environment configuration.

This module is used by Alembic to run migrations against the database.
It imports all SQLAlchemy models so that Base.metadata contains every table,
allowing ``alembic revision --autogenerate`` to detect schema changes.
"""

from logging.config import fileConfig

from sqlalchemy import engine_from_config, pool

from alembic import context

# ---------------------------------------------------------------------------
# Import the declarative Base whose .metadata we track
# ---------------------------------------------------------------------------
from app.db.database import Base

# ---------------------------------------------------------------------------
# Import every model so the tables are registered on Base.metadata
# ---------------------------------------------------------------------------
from app.models.douyin_video import DouyinVideo  # noqa: F401
from app.models.idea import Idea  # noqa: F401
from app.models.script import Script  # noqa: F401
from app.models.tts_audio import TTSAudio  # noqa: F401
from app.models.video_project import VideoProject  # noqa: F401
from app.models.publish_record import PublishRecord  # noqa: F401
from app.models.posting_calendar import PostingCalendar  # noqa: F401
from app.models.audit_log import AuditLog  # noqa: F401

# ---------------------------------------------------------------------------
# Import application settings to obtain the real database URL at runtime
# ---------------------------------------------------------------------------
from app.config import settings

# ---------------------------------------------------------------------------
# Alembic Config object – provides access to values in alembic.ini
# ---------------------------------------------------------------------------
config = context.config

# Interpret the config file for Python logging if present
if config.config_file_name is not None:
    fileConfig(config.config_file_name)

# Override the sqlalchemy.url from alembic.ini with the application setting
# so the migration always targets the correct database.
config.set_main_option("sqlalchemy.url", settings.database_url)

# MetaData object for 'autogenerate' support
target_metadata = Base.metadata

# --------------------------------------------------------------------------
# Other values from the config, defined by the needs of env.py,
# can be acquired:
# my_important_option = config.get_main_option("my_important_option")
# --------------------------------------------------------------------------


def run_migrations_offline() -> None:
    """Run migrations in 'offline' mode.

    This configures the context with just a URL and not an Engine, though an
    Engine is acceptable here as well.  By skipping the Engine creation we
    don't even need a DBAPI to be available.

    Calls to context.execute() here emit the given string to the script output.
    """
    url = config.get_main_option("sqlalchemy.url")
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
    )

    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    """Run migrations in 'online' mode.

    In this scenario we need to create an Engine and associate a connection
    with the context.
    """
    connectable = engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )

    with connectable.connect() as connection:
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
        )

        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
