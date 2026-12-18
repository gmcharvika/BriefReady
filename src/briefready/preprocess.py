"""Stage 2 reproducible preprocessing for the Promise+ dataset.

Reuses the verified Stage 1 strict ARFF parser without modifying
`data/raw/Promise+.arff`. Creates a separate processed CSV, an explicit audit
log of every excluded row, and a machine-readable preprocessing summary.
"""

from __future__ import annotations

from collections import Counter, defaultdict
import csv
import hashlib
import json
from pathlib import Path
import re

from .arff_parser import ARFFRecord, parse_arff_file

CLASS_LABELS: tuple[str, ...] = (
    "F",
    "A",
    "L",
    "LF",
    "MN",
    "O",
    "PE",
    "SC",
    "SE",
    "US",
    "FT",
    "PO",
)

CLASS_NAMES: dict[str, str] = {
    "F": "Functional",
    "A": "Availability",
    "L": "Legal",
    "LF": "Look and Feel",
    "MN": "Maintainability",
    "O": "Operational",
    "PE": "Performance",
    "SC": "Scalability",
    "SE": "Security",
    "US": "Usability",
    "FT": "Fault Tolerance",
    "PO": "Portability",
}

_WHITESPACE_RE = re.compile(r"\s+")

PROCESSED_FIELDNAMES: tuple[str, ...] = (
    "record_id",
    "line_number",
    "project_id",
    "source_group",
    "label",
    "label_name",
    "requirement_text",
    "normalized_text",
    "missing_label_separator",
)

EXCLUDED_FIELDNAMES: tuple[str, ...] = (
    "line_number",
    "project_id",
    "source_group",
    "label",
    "reason",
    "kept_line_number",
    "conflicting_labels",
    "cross_project_group",
    "requirement_text",
    "normalized_text",
)


def normalize_text(text: str) -> str:
    """Case-fold and collapse whitespace for deterministic duplicate detection."""
    return _WHITESPACE_RE.sub(" ", text).strip().casefold()


def _sha256_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def preprocess_promise_plus(
    input_path: Path = Path("data/raw/Promise+.arff"),
    output_dir: Path = Path("data/processed"),
) -> dict:
    """Build the clean processed dataset and document every exclusion."""
    doc = parse_arff_file(
        input_path,
        allow_missing_label_separator=True,
        strict=True,
    )
    if doc.file_metadata is None:
        raise RuntimeError("ARFF parser did not return file metadata.")

    declared_labels = doc.header.attributes[2].nominal_values
    if tuple(declared_labels) != CLASS_LABELS:
        raise ValueError(
            f"Unexpected class labels in ARFF header: {declared_labels!r} != {CLASS_LABELS!r}"
        )

    # Group strictly by case-folded, whitespace-collapsed text.
    groups: dict[str, list[ARFFRecord]] = defaultdict(list)
    for rec in doc.records:
        groups[normalize_text(rec.requirement_text)].append(rec)

    kept_records: list[ARFFRecord] = []
    excluded_rows: list[dict] = []

    conflict_group_count = 0
    conflict_row_count = 0
    conflict_details: list[dict] = []

    same_label_dup_group_count = 0
    same_label_dup_row_count = 0
    cross_project_dup_group_count = 0

    for norm_text, group in groups.items():
        # Deterministic ordering by raw file line number.
        ordered = sorted(group, key=lambda r: r.line_number)
        labels = sorted({r.label for r in ordered})
        distinct_projects = sorted(
            {r.project_id for r in ordered},
            key=lambda x: (0, int(x)) if x.isdigit() else (1, x),
        )
        cross_project = len(distinct_projects) > 1

        if len(labels) > 1:
            conflict_group_count += 1
            conflict_row_count += len(ordered)
            conflict_details.append(
                {
                    "normalized_text": norm_text,
                    "labels": labels,
                    "project_ids": distinct_projects,
                    "line_numbers": [r.line_number for r in ordered],
                    "row_count": len(ordered),
                }
            )
            for rec in ordered:
                excluded_rows.append(
                    {
                        "line_number": rec.line_number,
                        "project_id": rec.project_id,
                        "source_group": rec.source_group,
                        "label": rec.label,
                        "reason": "conflicting_labels",
                        "kept_line_number": "",
                        "conflicting_labels": "|".join(labels),
                        "cross_project_group": str(cross_project),
                        "requirement_text": rec.requirement_text,
                        "normalized_text": norm_text,
                    }
                )
            continue

        # Keep earliest occurrence deterministically; drop same-label duplicates.
        keeper = ordered[0]
        kept_records.append(keeper)
        if len(ordered) > 1:
            same_label_dup_group_count += 1
            same_label_dup_row_count += len(ordered) - 1
            if cross_project:
                cross_project_dup_group_count += 1
            for dup in ordered[1:]:
                excluded_rows.append(
                    {
                        "line_number": dup.line_number,
                        "project_id": dup.project_id,
                        "source_group": dup.source_group,
                        "label": dup.label,
                        "reason": "same_label_duplicate",
                        "kept_line_number": keeper.line_number,
                        "conflicting_labels": "",
                        "cross_project_group": str(cross_project),
                        "requirement_text": dup.requirement_text,
                        "normalized_text": norm_text,
                    }
                )

    kept_records.sort(key=lambda r: r.line_number)
    excluded_rows.sort(key=lambda row: int(row["line_number"]))
    conflict_details.sort(key=lambda item: item["line_numbers"][0])

    # Sanity assertions
    assert len(kept_records) + len(excluded_rows) == len(doc.records)
    assert len({normalize_text(r.requirement_text) for r in kept_records}) == len(kept_records)

    output_dir.mkdir(parents=True, exist_ok=True)
    clean_csv_path = output_dir / "promise_plus_clean.csv"
    excluded_csv_path = output_dir / "excluded_rows.csv"
    report_json_path = output_dir / "preprocessing_report.json"

    with clean_csv_path.open("w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=PROCESSED_FIELDNAMES)
        writer.writeheader()
        for idx, rec in enumerate(kept_records, start=1):
            writer.writerow(
                {
                    "record_id": idx,
                    "line_number": rec.line_number,
                    "project_id": rec.project_id,
                    "source_group": rec.source_group,
                    "label": rec.label,
                    "label_name": CLASS_NAMES[rec.label],
                    "requirement_text": rec.requirement_text,
                    "normalized_text": normalize_text(rec.requirement_text),
                    "missing_label_separator": str(rec.missing_label_separator),
                }
            )

    with excluded_csv_path.open("w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=EXCLUDED_FIELDNAMES)
        writer.writeheader()
        writer.writerows(excluded_rows)

    raw_class_counts = Counter(r.label for r in doc.records)
    clean_class_counts = Counter(r.label for r in kept_records)
    clean_class_projects: dict[str, set[str]] = defaultdict(set)
    for rec in kept_records:
        clean_class_projects[rec.label].add(rec.project_id)

    clean_source_counts = Counter(r.source_group for r in kept_records)
    clean_projects = sorted(
        {r.project_id for r in kept_records},
        key=lambda x: (0, int(x)) if x.isdigit() else (1, x),
    )

    report = {
        "raw_dataset": {
            "path": doc.file_metadata.path,
            "size_bytes": doc.file_metadata.size_bytes,
            "md5": doc.file_metadata.md5,
            "sha256": doc.file_metadata.sha256,
            "record_count": len(doc.records),
            "missing_label_separator_count": sum(
                1 for r in doc.records if r.missing_label_separator
            ),
            "class_counts": {lbl: raw_class_counts.get(lbl, 0) for lbl in CLASS_LABELS},
        },
        "normalization_rule": (
            "Case-folded and whitespace-collapsed text used strictly for duplicate/conflict "
            "detection; original verbatim RequirementText is preserved in the processed CSV."
        ),
        "deduplication_policy": {
            "same_label_duplicates": (
                "Keep earliest occurrence by raw file line number; remove subsequent identical "
                "normalized text rows with the same label (including cross-project duplicates)."
            ),
            "conflicting_labels": (
                "Exclude ALL rows belonging to any normalized text group assigned more than one "
                "distinct class label."
            ),
        },
        "exclusions": {
            "total_excluded_rows": len(excluded_rows),
            "conflicting_label_groups": conflict_group_count,
            "conflicting_label_rows_excluded": conflict_row_count,
            "same_label_duplicate_groups": same_label_dup_group_count,
            "same_label_duplicate_rows_removed": same_label_dup_row_count,
            "cross_project_same_label_duplicate_groups": cross_project_dup_group_count,
            "conflict_details": conflict_details,
        },
        "processed_dataset": {
            "path": clean_csv_path.as_posix(),
            "sha256": _sha256_file(clean_csv_path),
            "excluded_rows_path": excluded_csv_path.as_posix(),
            "record_count": len(kept_records),
            "unique_normalized_texts": len(kept_records),
            "distinct_projects": len(clean_projects),
            "source_group_counts": dict(sorted(clean_source_counts.items())),
            "class_counts": {lbl: clean_class_counts.get(lbl, 0) for lbl in CLASS_LABELS},
            "distinct_projects_per_class": {
                lbl: len(clean_class_projects[lbl]) for lbl in CLASS_LABELS
            },
        },
        "feature_policy": (
            "ProjectID and source_group are retained strictly for leakage-aware splitting and "
            "error analysis; they are NEVER used as predictive model features."
        ),
    }

    report_json_path.write_text(
        json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    return report


def load_processed_dataset(
    csv_path: Path = Path("data/processed/promise_plus_clean.csv"),
) -> list[dict[str, str]]:
    """Load the clean processed CSV rows as dictionaries."""
    with csv_path.open("r", encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))
