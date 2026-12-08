"""转写稿校对：项目、说话人、分段三张表"""
from alembic import op
import sqlalchemy as sa

revision = "0001_transcript_tables"
down_revision = None
branch_labels = None
depends_on = None


def _audit_columns() -> list[sa.Column]:
    return [
        sa.Column("org_id", sa.String(64), nullable=False),
        sa.Column("site_id", sa.String(64), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("created_by", sa.String(64), nullable=False, server_default="system"),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
    ]


def upgrade() -> None:
    op.create_table(
        "ip_project",
        sa.Column("id", sa.String(64), primary_key=True),
        *_audit_columns(),
        sa.Column("title", sa.String(200), nullable=False),
        sa.Column("recorded_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("duration_ms", sa.Integer(), nullable=False),
        sa.Column("transcript_version", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("audio_url", sa.String(500), nullable=False),
        sa.Column("audio_retention_expired", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("audio_deleted_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_ip_project_org_id", "ip_project", ["org_id"])
    op.create_index("ix_ip_project_site_id", "ip_project", ["site_id"])

    op.create_table(
        "ip_speaker",
        sa.Column("id", sa.String(64), primary_key=True),
        *_audit_columns(),
        sa.Column("project_id", sa.String(64), sa.ForeignKey("ip_project.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("label", sa.String(64), nullable=False),
        sa.Column("short", sa.String(8), nullable=False),
        sa.Column("color", sa.String(16), nullable=False),
    )
    op.create_index("ix_ip_speaker_project_id", "ip_speaker", ["project_id"])

    op.create_table(
        "ip_transcript_segment",
        sa.Column("id", sa.String(64), primary_key=True),
        *_audit_columns(),
        sa.Column("project_id", sa.String(64), sa.ForeignKey("ip_project.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("idx", sa.Integer(), nullable=False),
        sa.Column("start_ms", sa.Integer(), nullable=False),
        sa.Column("end_ms", sa.Integer(), nullable=False),
        sa.Column("speaker_id", sa.String(64), nullable=False),
        sa.Column("text", sa.Text(), nullable=False),
        sa.Column("confidence", sa.Numeric(4, 3), nullable=False),
        sa.Column("auto_modified", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("original_text", sa.Text(), nullable=True),
    )
    op.create_index("ix_ip_transcript_segment_project_id", "ip_transcript_segment", ["project_id"])
    op.create_index(
        "ux_ip_transcript_segment_project_idx",
        "ip_transcript_segment",
        ["project_id", "idx"],
        unique=True,
    )


def downgrade() -> None:
    op.drop_table("ip_transcript_segment")
    op.drop_table("ip_speaker")
    op.drop_table("ip_project")