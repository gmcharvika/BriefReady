"""BriefReady Stage 1: strict ARFF parsing and dataset auditing."""

from .arff_parser import (
    ARFFAttribute,
    ARFFDocument,
    ARFFHeader,
    ARFFParseError,
    ARFFRecord,
    FileMetadata,
    ParseIssue,
    parse_arff_file,
    parse_arff_text,
)

__all__ = [
    "ARFFAttribute",
    "ARFFDocument",
    "ARFFHeader",
    "ARFFParseError",
    "ARFFRecord",
    "FileMetadata",
    "ParseIssue",
    "parse_arff_file",
    "parse_arff_text",
]
