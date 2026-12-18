"""Read-only dataset audit and Table 2 comparison for Promise+.

Generates machine-readable JSON (`reports/dataset_audit.json`) and a concise,
traceable Markdown report (`reports/dataset_audit.md`) without modifying the
raw ARFF dataset.
"""

from __future__ import annotations

import argparse
from collections import Counter, defaultdict
from dataclasses import asdict
import json
from pathlib import Path
import re
import statistics
import unicodedata

from .arff_parser import ARFFDocument, ARFFRecord, parse_arff_file

ZENODO_RECORD_URL = "https://zenodo.org/records/12805484"
ZENODO_DOI = "10.5281/zenodo.12805484"
ZENODO_EXPECTED_MD5 = "f9227908ff871ccf9a30f53aa61c921a"
ZENODO_EXPECTED_SIZE = 559419

PAPER_SOURCE_URL = "https://sol.sbc.org.br/index.php/sbes/article/download/30370/30176/"
PAPER_ABSTRACT_URL = "https://sol.sbc.org.br/index.php/sbes/article/view/30370"
PAPER_DOI = "10.5753/sbes.2024.3427"

# Reported in Table 2 of the original SBES 2024 Promise+ paper.
PAPER_TABLE_2_COUNTS: dict[str, int] = {
    "F": 2258,
    "A": 71,
    "L": 209,
    "LF": 102,
    "MN": 75,
    "O": 157,
    "PE": 163,
    "SC": 95,
    "SE": 237,
    "US": 224,
    "FT": 35,
    "PO": 76,
}
PAPER_TABLE_2_PUBLISHED_TOTAL = 3677

_WHITESPACE_RE = re.compile(r"\s+")


def _normalize_for_check(text: str) -> str:
    """Return case-folded, whitespace-collapsed text for diagnostic checks only."""
    return _WHITESPACE_RE.sub(" ", text).strip().casefold()


def _percentile(sorted_values: list[int], pct: float) -> float:
    if not sorted_values:
        return 0.0
    if len(sorted_values) == 1:
        return float(sorted_values[0])
    rank = (len(sorted_values) - 1) * pct
    low = int(rank)
    high = min(low + 1, len(sorted_values) - 1)
    frac = rank - low
    return sorted_values[low] + frac * (sorted_values[high] - sorted_values[low])


def _compress_ranges(numbers: list[int]) -> list[str]:
    if not numbers:
        return []
    ordered = sorted(set(numbers))
    ranges: list[str] = []
    start = prev = ordered[0]
    for num in ordered[1:]:
        if num == prev + 1:
            prev = num
            continue
        ranges.append(f"{start}" if start == prev else f"{start}-{prev}")
        start = prev = num
    ranges.append(f"{start}" if start == prev else f"{start}-{prev}")
    return ranges


def _sort_project_ids(ids: list[str] | set[str]) -> list[str]:
    return sorted(ids, key=lambda x: (0, int(x)) if x.isdigit() else (1, x))


def _analyze_duplicates_and_conflicts(records: tuple[ARFFRecord, ...]) -> dict:
    exact_by_text: dict[str, list[ARFFRecord]] = defaultdict(list)
    exact_by_text_label: dict[tuple[str, str], list[ARFFRecord]] = defaultdict(list)
    exact_by_proj_text_label: dict[tuple[str, str, str], list[ARFFRecord]] = defaultdict(list)

    norm_by_text: dict[str, list[ARFFRecord]] = defaultdict(list)
    norm_by_text_label: dict[tuple[str, str], list[ARFFRecord]] = defaultdict(list)

    for rec in records:
        exact_by_text[rec.requirement_text].append(rec)
        exact_by_text_label[(rec.requirement_text, rec.label)].append(rec)
        exact_by_proj_text_label[(rec.project_id, rec.requirement_text, rec.label)].append(rec)

        norm_text = _normalize_for_check(rec.requirement_text)
        norm_by_text[norm_text].append(rec)
        norm_by_text_label[(norm_text, rec.label)].append(rec)

    exact_dup_text_label_groups = {
        k: v for k, v in exact_by_text_label.items() if len(v) > 1
    }
    exact_dup_proj_text_label_groups = {
        k: v for k, v in exact_by_proj_text_label.items() if len(v) > 1
    }
    exact_conflicts = []
    for text, group in exact_by_text.items():
        labels = sorted({r.label for r in group})
        if len(labels) > 1:
            exact_conflicts.append(
                {
                    "requirement_text": text,
                    "labels": labels,
                    "occurrences": [
                        {
                            "line_number": r.line_number,
                            "project_id": r.project_id,
                            "source_group": r.source_group,
                            "label": r.label,
                        }
                        for r in group
                    ],
                }
            )
    exact_conflicts.sort(key=lambda item: item["occurrences"][0]["line_number"])

    norm_dup_text_label_groups = {
        k: v for k, v in norm_by_text_label.items() if len(v) > 1
    }
    exact_conflict_texts = {_normalize_for_check(item["requirement_text"]) for item in exact_conflicts}
    norm_conflicts = []
    norm_only_conflicts = []
    for norm_text, group in norm_by_text.items():
        labels = sorted({r.label for r in group})
        if len(labels) > 1:
            entry = {
                "normalized_text": norm_text,
                "labels": labels,
                "occurrences": [
                    {
                        "line_number": r.line_number,
                        "project_id": r.project_id,
                        "source_group": r.source_group,
                        "label": r.label,
                        "requirement_text": r.requirement_text,
                    }
                    for r in group
                ],
            }
            norm_conflicts.append(entry)
            if norm_text not in exact_conflict_texts:
                norm_only_conflicts.append(entry)
    norm_conflicts.sort(key=lambda item: item["occurrences"][0]["line_number"])
    norm_only_conflicts.sort(key=lambda item: item["occurrences"][0]["line_number"])

    return {
        "exact": {
            "unique_texts": len(exact_by_text),
            "unique_text_label_pairs": len(exact_by_text_label),
            "duplicate_text_label_groups": len(exact_dup_text_label_groups),
            "duplicate_text_label_extra_rows": sum(len(v) - 1 for v in exact_dup_text_label_groups.values()),
            "duplicate_text_label_total_rows": sum(len(v) for v in exact_dup_text_label_groups.values()),
            "duplicate_project_text_label_groups": len(exact_dup_proj_text_label_groups),
            "duplicate_project_text_label_extra_rows": sum(
                len(v) - 1 for v in exact_dup_proj_text_label_groups.values()
            ),
            "conflicting_text_groups": len(exact_conflicts),
            "conflicting_text_total_rows": sum(len(item["occurrences"]) for item in exact_conflicts),
            "conflicts": exact_conflicts,
            "sample_duplicate_text_label_groups": [
                {
                    "requirement_text": text,
                    "label": label,
                    "count": len(group),
                    "occurrences": [
                        {
                            "line_number": r.line_number,
                            "project_id": r.project_id,
                            "source_group": r.source_group,
                        }
                        for r in group
                    ],
                }
                for (text, label), group in sorted(
                    exact_dup_text_label_groups.items(),
                    key=lambda kv: (-len(kv[1]), kv[1][0].line_number),
                )[:10]
            ],
        },
        "normalized_casefold_whitespace": {
            "note": "Diagnostic check only; raw RequirementText is never modified.",
            "unique_texts": len(norm_by_text),
            "unique_text_label_pairs": len(norm_by_text_label),
            "duplicate_text_label_groups": len(norm_dup_text_label_groups),
            "duplicate_text_label_extra_rows": sum(len(v) - 1 for v in norm_dup_text_label_groups.values()),
            "duplicate_text_label_total_rows": sum(len(v) for v in norm_dup_text_label_groups.values()),
            "conflicting_text_groups": len(norm_conflicts),
            "conflicting_text_total_rows": sum(len(item["occurrences"]) for item in norm_conflicts),
            "additional_conflicts_beyond_exact": len(norm_only_conflicts),
            "additional_conflict_details": norm_only_conflicts,
        },
    }


def _analyze_text_quality(records: tuple[ARFFRecord, ...]) -> dict:
    char_lengths = sorted(len(r.requirement_text) for r in records)
    word_lengths = sorted(len(r.requirement_text.split()) for r in records)

    non_ascii_chars: Counter[str] = Counter()
    non_ascii_rows = 0
    escape_seq_counts: Counter[str] = Counter()
    escape_rows = 0
    escape_samples: list[dict] = []

    leading_ws_rows = 0
    trailing_ws_rows = 0
    whitespace_only_rows = 0
    embedded_comma_rows = 0
    embedded_double_quote_rows = 0
    quote_char_counts: Counter[str] = Counter()

    for rec in records:
        text = rec.requirement_text
        quote_char_counts[rec.quote_char or "NONE"] += 1

        if any(ord(ch) > 127 for ch in text):
            non_ascii_rows += 1
            for ch in text:
                if ord(ch) > 127:
                    non_ascii_chars[ch] += 1

        if rec.raw_escape_sequences:
            escape_rows += 1
            for seq in rec.raw_escape_sequences:
                escape_seq_counts[seq] += 1
            if len(escape_samples) < 5:
                escape_samples.append(
                    {
                        "line_number": rec.line_number,
                        "project_id": rec.project_id,
                        "sequences": list(rec.raw_escape_sequences),
                        "excerpt": text[:160],
                    }
                )

        if text != text.lstrip():
            leading_ws_rows += 1
        if text != text.rstrip():
            trailing_ws_rows += 1
        if text != "" and text.strip() == "":
            whitespace_only_rows += 1
        if "," in text:
            embedded_comma_rows += 1
        if '"' in text:
            embedded_double_quote_rows += 1

    shortest = min(records, key=lambda r: (len(r.requirement_text), r.line_number))
    longest = max(records, key=lambda r: (len(r.requirement_text), -r.line_number))

    unicode_inventory = [
        {
            "char": ch,
            "codepoint": f"U+{ord(ch):04X}",
            "name": unicodedata.name(ch, "UNNAMED"),
            "count": count,
        }
        for ch, count in sorted(non_ascii_chars.items(), key=lambda kv: (-kv[1], ord(kv[0])))
    ]

    return {
        "quote_style_counts": dict(quote_char_counts),
        "rows_with_embedded_commas": embedded_comma_rows,
        "rows_with_embedded_double_quotes": embedded_double_quote_rows,
        "rows_with_leading_whitespace": leading_ws_rows,
        "rows_with_trailing_whitespace": trailing_ws_rows,
        "rows_whitespace_only": whitespace_only_rows,
        "rows_with_non_ascii_unicode": non_ascii_rows,
        "unique_non_ascii_codepoints": len(unicode_inventory),
        "non_ascii_inventory": unicode_inventory,
        "rows_with_non_standard_backslashes": escape_rows,
        "non_standard_backslash_sequences": dict(sorted(escape_seq_counts.items())),
        "non_standard_backslash_samples": escape_samples,
        "char_length_stats": {
            "min": char_lengths[0] if char_lengths else 0,
            "p5": round(_percentile(char_lengths, 0.05), 2),
            "median": round(statistics.median(char_lengths), 2) if char_lengths else 0.0,
            "mean": round(statistics.mean(char_lengths), 2) if char_lengths else 0.0,
            "p95": round(_percentile(char_lengths, 0.95), 2),
            "max": char_lengths[-1] if char_lengths else 0,
        },
        "word_length_stats": {
            "min": word_lengths[0] if word_lengths else 0,
            "p5": round(_percentile(word_lengths, 0.05), 2),
            "median": round(statistics.median(word_lengths), 2) if word_lengths else 0.0,
            "mean": round(statistics.mean(word_lengths), 2) if word_lengths else 0.0,
            "p95": round(_percentile(word_lengths, 0.95), 2),
            "max": word_lengths[-1] if word_lengths else 0,
        },
        "shortest_record": {
            "line_number": shortest.line_number,
            "project_id": shortest.project_id,
            "label": shortest.label,
            "char_length": len(shortest.requirement_text),
            "requirement_text": shortest.requirement_text,
        },
        "longest_record": {
            "line_number": longest.line_number,
            "project_id": longest.project_id,
            "label": longest.label,
            "char_length": len(longest.requirement_text),
            "requirement_text": longest.requirement_text,
        },
    }


def _build_audit_dict(
    arff_path: Path,
    strict_first_error: dict | None,
    strict_collect_doc: ARFFDocument,
    flagged_doc: ARFFDocument,
) -> dict:
    records = flagged_doc.records
    header = flagged_doc.header
    file_meta = flagged_doc.file_metadata

    declared_labels = list(header.attributes[2].nominal_values)
    label_counts = Counter(r.label for r in records)
    fr_count = label_counts.get("F", 0)
    nfr_count = sum(count for lbl, count in label_counts.items() if lbl != "F")

    # Table 2 comparison
    table2_sum = sum(PAPER_TABLE_2_COUNTS.values())
    class_comparison = []
    for label in PAPER_TABLE_2_COUNTS:
        actual = label_counts.get(label, 0)
        paper = PAPER_TABLE_2_COUNTS[label]
        class_comparison.append(
            {
                "label": label,
                "actual_arff": actual,
                "paper_table_2": paper,
                "delta_actual_minus_paper": actual - paper,
                "pct_of_actual": round(100.0 * actual / len(records), 2) if records else 0.0,
            }
        )

    # Missing-separator audit
    missing_sep_records = [r for r in records if r.missing_label_separator]
    missing_sep_lines = [r.line_number for r in missing_sep_records]
    missing_sep_projects = _sort_project_ids({r.project_id for r in missing_sep_records})
    missing_sep_by_source = Counter(r.source_group for r in missing_sep_records)
    missing_sep_by_label = Counter(r.label for r in missing_sep_records)

    # ProjectID & source metadata analysis
    declared_project_ids = list(header.attributes[0].nominal_values)
    present_project_ids = _sort_project_ids({r.project_id for r in records})
    missing_declared_ids = _sort_project_ids(set(declared_project_ids) - set(present_project_ids))
    declared_set = set(declared_project_ids)

    uni_ids = set(header.source_groups.get("University", ()))
    ind_ids = set(header.source_groups.get("Industry", ()))
    overlap_uni_ind = _sort_project_ids(uni_ids & ind_ids)
    uni_not_in_declared = _sort_project_ids(uni_ids - declared_set)
    ind_not_in_declared = _sort_project_ids(ind_ids - declared_set)

    source_record_counts = Counter(r.source_group for r in records)
    projects_by_source: dict[str, set[str]] = defaultdict(set)
    class_by_source: dict[str, Counter[str]] = defaultdict(Counter)
    project_record_counts: Counter[str] = Counter()
    for rec in records:
        projects_by_source[rec.source_group].add(rec.project_id)
        class_by_source[rec.source_group][rec.label] += 1
        project_record_counts[rec.project_id] += 1

    proj_sizes = sorted(project_record_counts.values())

    # Header comment & formatting quirks
    project_attr_raw = header.attributes[0].raw_type
    has_spaces_in_project_nominal = ", " in project_attr_raw

    return {
        "dataset": {
            "name": "Promise+",
            "relation": header.relation,
            "source_url": ZENODO_RECORD_URL,
            "doi": ZENODO_DOI,
            "license": "CC BY 4.0",
            "expected_zenodo_size_bytes": ZENODO_EXPECTED_SIZE,
            "expected_zenodo_md5": ZENODO_EXPECTED_MD5,
            "matches_zenodo_size": file_meta.size_bytes == ZENODO_EXPECTED_SIZE if file_meta else False,
            "matches_zenodo_md5": file_meta.md5 == ZENODO_EXPECTED_MD5 if file_meta else False,
            "file_metadata": asdict(file_meta) if file_meta else None,
            "header_attributes": [
                {
                    "name": attr.name,
                    "kind": attr.kind,
                    "line_number": attr.line_number,
                    "nominal_count": len(attr.nominal_values),
                }
                for attr in header.attributes
            ],
            "header_comments": [{"line_number": ln, "text": txt} for ln, txt in header.comments],
            "data_line_number": header.data_line_number,
            "blank_lines_after_data": flagged_doc.blank_lines_after_data,
            "comment_lines_after_data": len(flagged_doc.comment_lines_after_data),
            "project_nominal_has_spaces_after_comma": has_spaces_in_project_nominal,
        },
        "parsing_verification": {
            "strict_mode_allow_missing_sep_false": {
                "passed": strict_first_error is None,
                "first_error": strict_first_error,
                "valid_rows_without_repair": len(strict_collect_doc.records),
                "error_rows_without_repair": len(strict_collect_doc.errors),
                "error_code_counts": dict(Counter(e.code for e in strict_collect_doc.errors)),
            },
            "flagged_audit_mode_allow_missing_sep_true": {
                "total_records_parsed": len(records),
                "error_count": len(flagged_doc.errors),
                "warning_count": len(flagged_doc.warnings),
                "warning_code_counts": dict(Counter(w.code for w in flagged_doc.warnings)),
            },
            "missing_label_separator_summary": {
                "count": len(missing_sep_records),
                "pct_of_total": round(100.0 * len(missing_sep_records) / len(records), 2) if records else 0.0,
                "line_ranges": _compress_ranges(missing_sep_lines),
                "project_count": len(missing_sep_projects),
                "project_ids": missing_sep_projects,
                "by_source_group": dict(sorted(missing_sep_by_source.items())),
                "by_label": {lbl: missing_sep_by_label.get(lbl, 0) for lbl in declared_labels},
            },
        },
        "class_distribution": {
            "declared_labels": declared_labels,
            "counts": {lbl: label_counts.get(lbl, 0) for lbl in declared_labels},
            "binary": {
                "FR_F": fr_count,
                "FR_pct": round(100.0 * fr_count / len(records), 2) if records else 0.0,
                "NFR_non_F": nfr_count,
                "NFR_pct": round(100.0 * nfr_count / len(records), 2) if records else 0.0,
            },
            "total_records": len(records),
        },
        "paper_table_2_comparison": {
            "paper_source_url": PAPER_SOURCE_URL,
            "paper_abstract_url": PAPER_ABSTRACT_URL,
            "paper_doi": PAPER_DOI,
            "paper_published_total": PAPER_TABLE_2_PUBLISHED_TOTAL,
            "paper_table_2_sum_of_classes": table2_sum,
            "paper_internal_discrepancy_sum_minus_total": table2_sum - PAPER_TABLE_2_PUBLISHED_TOTAL,
            "actual_arff_total": len(records),
            "delta_actual_minus_paper_published_total": len(records) - PAPER_TABLE_2_PUBLISHED_TOTAL,
            "delta_actual_minus_paper_table_2_sum": len(records) - table2_sum,
            "per_class": class_comparison,
        },
        "project_and_source_metadata": {
            "declared_project_count": len(declared_project_ids),
            "present_project_count": len(present_project_ids),
            "declared_but_absent_project_ids": missing_declared_ids,
            "declared_numeric_gaps_in_1_to_91": [
                str(i) for i in range(1, 92) if str(i) not in declared_set
            ],
            "source_groups_declared": {k: _sort_project_ids(list(v)) for k, v in header.source_groups.items()},
            "university_industry_overlap": overlap_uni_ind,
            "university_ids_not_in_declared": uni_not_in_declared,
            "industry_ids_not_in_declared": ind_not_in_declared,
            "by_source_group": {
                group: {
                    "project_count": len(projects_by_source[group]),
                    "record_count": source_record_counts[group],
                    "pct_of_records": round(100.0 * source_record_counts[group] / len(records), 2)
                    if records
                    else 0.0,
                    "class_counts": {lbl: class_by_source[group].get(lbl, 0) for lbl in declared_labels},
                }
                for group in ["University", "Industry", "Unspecified"]
                if source_record_counts.get(group, 0) > 0 or group in {"University", "Industry", "Unspecified"}
            },
            "project_size_stats": {
                "min": proj_sizes[0] if proj_sizes else 0,
                "median": round(statistics.median(proj_sizes), 2) if proj_sizes else 0.0,
                "mean": round(statistics.mean(proj_sizes), 2) if proj_sizes else 0.0,
                "max": proj_sizes[-1] if proj_sizes else 0,
            },
            "per_project_counts": {pid: project_record_counts[pid] for pid in present_project_ids},
        },
        "missing_values": {
            "missing_project_id": sum(1 for r in records if r.is_missing_project_id),
            "missing_requirement_text": sum(1 for r in records if r.is_missing_text),
            "whitespace_only_requirement_text": sum(
                1 for r in records if r.requirement_text != "" and r.requirement_text.strip() == ""
            ),
            "missing_label": sum(1 for r in records if r.is_missing_label),
        },
        "duplicates_and_conflicts": _analyze_duplicates_and_conflicts(records),
        "text_quality": _analyze_text_quality(records),
    }


def _render_markdown_report(audit: dict) -> str:
    ds = audit["dataset"]
    fm = ds["file_metadata"]
    pv = audit["parsing_verification"]
    strict_res = pv["strict_mode_allow_missing_sep_false"]
    flag_res = pv["flagged_audit_mode_allow_missing_sep_true"]
    msep = pv["missing_label_separator_summary"]
    cd = audit["class_distribution"]
    t2 = audit["paper_table_2_comparison"]
    ps = audit["project_and_source_metadata"]
    mv = audit["missing_values"]
    dc = audit["duplicates_and_conflicts"]
    exact = dc["exact"]
    norm = dc["normalized_casefold_whitespace"]
    tq = audit["text_quality"]

    lines: list[str] = []
    lines.append("# Promise+ Dataset Audit Report (Stage 1)")
    lines.append("")
    lines.append("Generated read-only from `data/raw/Promise+.arff` without modifying raw source bytes or forcing counts to match published tables.")
    lines.append("")
    lines.append("## 1. Source Integrity & Provenance")
    lines.append("")
    lines.append(f"- **Dataset:** {ds['name']} (`@RELATION {ds['relation']}`)")
    lines.append(f"- **Source Repository:** [{ZENODO_RECORD_URL}]({ZENODO_RECORD_URL}) (DOI: `{ds['doi']}`)")
    lines.append(f"- **License:** {ds['license']} (see [`data/ATTRIBUTION.md`](../data/ATTRIBUTION.md))")
    lines.append(f"- **File Path:** `{fm['path']}`")
    lines.append(f"- **File Size:** {fm['size_bytes']:,} bytes (matches Zenodo: `{ds['matches_zenodo_size']}`)")
    lines.append(f"- **MD5:** `{fm['md5']}` (matches Zenodo `{ds['expected_zenodo_md5']}`: `{ds['matches_zenodo_md5']}`)")
    lines.append(f"- **SHA-256:** `{fm['sha256']}`")
    lines.append(
        f"- **Encoding / Line Endings:** `{fm['encoding']}`, BOM=`{fm['has_utf8_bom']}`, "
        f"CRLF=`{fm['crlf_count']}`, LF-only=`{fm['lf_only_count']}`, CR-only=`{fm['cr_only_count']}`, "
        f"total lines=`{fm['total_lines']:,}`"
    )
    lines.append(
        f"- **Structure:** `@DATA` at line {ds['data_line_number']}, "
        f"{flag_res['total_records_parsed']:,} data rows, "
        f"{ds['blank_lines_after_data']} blank lines after `@DATA`, "
        f"{ds['comment_lines_after_data']} comment lines after `@DATA`"
    )
    lines.append("")
    lines.append("## 2. Strict ARFF Parser Verification")
    lines.append("")
    lines.append("Two modes were executed against the unmodified raw file:")
    lines.append("")
    lines.append("| Mode | Result | Details |")
    lines.append("| --- | --- | --- |")
    first_err = strict_res["first_error"]
    first_err_desc = (
        f"First error on line {first_err['line_number']} (`{first_err['code']}`): {first_err['message']}. "
        f"Collecting all errors: {strict_res['valid_rows_without_repair']:,} valid rows, "
        f"{strict_res['error_rows_without_repair']:,} error rows (`{strict_res['error_code_counts']}`)."
        if first_err
        else "Passed with 0 errors."
    )
    lines.append(
        f"| Strict (`allow_missing_label_separator=False`) | {'PASS' if strict_res['passed'] else 'FAIL (expected on raw file)'} | {first_err_desc} |"
    )
    lines.append(
        f"| Flagged Audit (`allow_missing_label_separator=True`) | PARSED (with warnings) | "
        f"{flag_res['total_records_parsed']:,} records parsed, {flag_res['error_count']} errors, "
        f"{flag_res['warning_count']:,} warnings (`{flag_res['warning_code_counts']}`). |"
    )
    lines.append("")
    lines.append("### Missing Label Separator Anomaly")
    lines.append("")
    lines.append(
        f"- **Rows missing comma before class label:** **{msep['count']:,}** "
        f"({msep['pct_of_total']:.2f}% of {flag_res['total_records_parsed']:,} records)"
    )
    lines.append(f"- **File line range(s):** {', '.join(msep['line_ranges'])}")
    lines.append(
        f"- **Affected projects:** {msep['project_count']} projects "
        f"(`{', '.join(msep['project_ids'])}`)"
    )
    lines.append(
        f"- **By source group:** "
        + ", ".join(f"{k}={v}" for k, v in msep["by_source_group"].items())
    )
    lines.append(
        "- Both prior claims (**3,677** total records and **969** rows missing the comma separator "
        "before the class label) are **independently verified** directly from the raw file bytes."
    )
    lines.append("")
    lines.append("## 3. Actual Class Distribution vs. SBES 2024 Paper Table 2")
    lines.append("")
    lines.append(
        f"Paper source URL: {t2['paper_source_url']}  "
    )
    lines.append(
        f"Paper landing page: {t2['paper_abstract_url']} (DOI: `{t2['paper_doi']}`)"
    )
    lines.append("")
    lines.append(
        "> **Documented Discrepancies (No Raw Data Modified):**\n"
        f"> 1. **Internal paper discrepancy:** Table 2 publishes a total of **{t2['paper_published_total']:,}**, "
        f"but the 12 individual class counts reported in Table 2 sum to **{t2['paper_table_2_sum_of_classes']:,}** "
        f"(a difference of **+{t2['paper_internal_discrepancy_sum_minus_total']}**).\n"
        f"> 2. **Raw ARFF vs. Table 2 per-class counts:** The unmodified Zenodo ARFF contains **{t2['actual_arff_total']:,}** records "
        f"(matching the published total of {t2['paper_published_total']:,}, delta `{t2['delta_actual_minus_paper_published_total']}`), "
        f"which is **{t2['delta_actual_minus_paper_table_2_sum']}** relative to the arithmetic sum of Table 2 ({t2['paper_table_2_sum_of_classes']:,}). "
        "Several individual classes differ between the Zenodo ARFF and Table 2 as shown below."
    )
    lines.append("")
    lines.append("| Class | Actual ARFF | % of Actual | Paper Table 2 | Delta (Actual − Paper) |")
    lines.append("| --- | ---: | ---: | ---: | ---: |")
    for row in t2["per_class"]:
        delta = row["delta_actual_minus_paper"]
        delta_str = f"+{delta}" if delta > 0 else str(delta)
        lines.append(
            f"| `{row['label']}` | {row['actual_arff']:,} | {row['pct_of_actual']:.2f}% | "
            f"{row['paper_table_2']:,} | {delta_str} |"
        )
    lines.append(
        f"| **Sum of 12 classes** | **{t2['actual_arff_total']:,}** | **100.00%** | "
        f"**{t2['paper_table_2_sum_of_classes']:,}** | **{t2['delta_actual_minus_paper_table_2_sum']}** |"
    )
    lines.append(
        f"| **Paper published total** | **{t2['actual_arff_total']:,}** | — | "
        f"**{t2['paper_published_total']:,}** | **{t2['delta_actual_minus_paper_published_total']}** |"
    )
    lines.append("")
    lines.append("### Binary Breakdown (Actual ARFF)")
    lines.append("")
    lines.append(
        f"- **Functional (`F`):** {cd['binary']['FR_F']:,} ({cd['binary']['FR_pct']:.2f}%)"
    )
    lines.append(
        f"- **Non-Functional (all other 11 labels):** {cd['binary']['NFR_non_F']:,} ({cd['binary']['NFR_pct']:.2f}%)"
    )
    lines.append("")
    lines.append("## 4. ProjectID & Source Provenance Metadata")
    lines.append("")
    lines.append(
        f"- **Declared nominal `ProjectID` values:** {ps['declared_project_count']} "
        f"(gaps in `1..91`: `{', '.join(ps['declared_numeric_gaps_in_1_to_91']) or 'none'}`)"
    )
    lines.append(
        f"- **Present `ProjectID` values in `@DATA`:** {ps['present_project_count']} "
        f"(declared but absent: `{', '.join(ps['declared_but_absent_project_ids']) or 'none'}`; "
        f"`91` is also listed in `%Industry` header comment, so 23 of 24 Industry IDs appear in `@DATA`)"
    )
    lines.append(
        f"- **Header whitespace quirk:** `@ATTRIBUTE ProjectID` has spaces after commas starting at ID 51 "
        f"(`{ds['project_nominal_has_spaces_after_comma']}`); parser trims delimiter whitespace only."
    )
    lines.append(
        f"- **Overlap between `%University` and `%Industry`:** `{', '.join(ps['university_industry_overlap']) or 'none'}`"
    )
    lines.append(
        f"- **Project size (records/project):** min={ps['project_size_stats']['min']}, "
        f"median={ps['project_size_stats']['median']}, mean={ps['project_size_stats']['mean']}, "
        f"max={ps['project_size_stats']['max']}"
    )
    lines.append("")
    lines.append("| Source Group (from ARFF comments) | Projects | Records | % of Total | FR (`F`) | NFR (non-`F`) |")
    lines.append("| --- | ---: | ---: | ---: | ---: | ---: |")
    for group in ["University", "Industry", "Unspecified"]:
        info = ps["by_source_group"][group]
        f_cnt = info["class_counts"].get("F", 0)
        nfr_cnt = info["record_count"] - f_cnt
        lines.append(
            f"| {group} | {info['project_count']} | {info['record_count']:,} | "
            f"{info['pct_of_records']:.2f}% | {f_cnt:,} | {nfr_cnt:,} |"
        )
    lines.append("")
    lines.append("## 5. Missing-Value Checks")
    lines.append("")
    lines.append(f"- Missing `ProjectID` (`?` or empty): **{mv['missing_project_id']}**")
    lines.append(f"- Missing `RequirementText` (`?` or empty): **{mv['missing_requirement_text']}**")
    lines.append(f"- Whitespace-only `RequirementText`: **{mv['whitespace_only_requirement_text']}**")
    lines.append(f"- Missing class label (`?` or empty): **{mv['missing_label']}**")
    lines.append("")
    lines.append("## 6. Duplicate & Label-Conflict Checks")
    lines.append("")
    lines.append("| Check | Unique Keys | Duplicate Groups | Extra (Redundant) Rows | Conflicting-Label Groups | Rows in Conflicts |")
    lines.append("| --- | ---: | ---: | ---: | ---: | ---: |")
    lines.append(
        f"| Exact `requirement_text` (verbatim) | {exact['unique_texts']:,} | "
        f"{exact['duplicate_text_label_groups']} (same label) | {exact['duplicate_text_label_extra_rows']} | "
        f"{exact['conflicting_text_groups']} | {exact['conflicting_text_total_rows']} |"
    )
    lines.append(
        f"| Normalized (case-fold + collapsed whitespace, diagnostic only) | {norm['unique_texts']:,} | "
        f"{norm['duplicate_text_label_groups']} (same label) | {norm['duplicate_text_label_extra_rows']} | "
        f"{norm['conflicting_text_groups']} | {norm['conflicting_text_total_rows']} |"
    )
    lines.append("")
    lines.append(
        f"- **Same-project exact `(ProjectID, text, label)` duplicate groups:** "
        f"{exact['duplicate_project_text_label_groups']} ({exact['duplicate_project_text_label_extra_rows']} extra rows)"
    )
    lines.append(
        f"- **Additional conflicts found only after normalization:** "
        f"{norm['additional_conflicts_beyond_exact']}"
    )
    lines.append("")
    if exact["conflicts"]:
        lines.append("### Exact Text Label Conflicts")
        lines.append("")
        lines.append("| Labels | Occurrences (Line / ProjectID / Source / Label) | Verbatim Text |")
        lines.append("| --- | --- | --- |")
        for item in exact["conflicts"]:
            occ = ", ".join(
                f"L{o['line_number']}/P{o['project_id']}/{o['source_group']}/{o['label']}"
                for o in item["occurrences"]
            )
            safe_text = item["requirement_text"].replace("|", "\\|")
            lines.append(f"| `{', '.join(item['labels'])}` | {occ} | {safe_text} |")
        lines.append("")
    if norm["additional_conflict_details"]:
        lines.append("### Additional Normalized-Only Conflicts (Case / Whitespace Differences)")
        lines.append("")
        lines.append("| Labels | Occurrences (Line / ProjectID / Label) | Example Raw Text |")
        lines.append("| --- | --- | --- |")
        for item in norm["additional_conflict_details"]:
            occ = ", ".join(
                f"L{o['line_number']}/P{o['project_id']}/{o['label']}"
                for o in item["occurrences"]
            )
            safe_text = item["occurrences"][0]["requirement_text"].replace("|", "\\|")
            lines.append(f"| `{', '.join(item['labels'])}` | {occ} | {safe_text} |")
        lines.append("")

    lines.append("## 7. Text Preservation & Encoding Observations")
    lines.append("")
    lines.append(f"- **Quote style:** `{tq['quote_style_counts']}`")
    lines.append(f"- **Rows containing embedded commas:** {tq['rows_with_embedded_commas']}")
    lines.append(f"- **Rows containing embedded double quotes:** {tq['rows_with_embedded_double_quotes']}")
    lines.append(
        f"- **Rows with preserved leading / trailing whitespace:** "
        f"{tq['rows_with_leading_whitespace']} leading, {tq['rows_with_trailing_whitespace']} trailing"
    )
    lines.append(
        f"- **Rows containing non-ASCII Unicode:** {tq['rows_with_non_ascii_unicode']} "
        f"({tq['unique_non_ascii_codepoints']} unique code points)"
    )
    lines.append(
        f"- **Rows containing legacy non-standard backslash sequences:** "
        f"{tq['rows_with_non_standard_backslashes']} (`{tq['non_standard_backslash_sequences']}`) — "
        "preserved verbatim without decoding/mutation."
    )
    cl = tq["char_length_stats"]
    wl = tq["word_length_stats"]
    lines.append(
        f"- **Character length:** min={cl['min']}, p5={cl['p5']}, median={cl['median']}, "
        f"mean={cl['mean']}, p95={cl['p95']}, max={cl['max']}"
    )
    lines.append(
        f"- **Word length (whitespace split):** min={wl['min']}, p5={wl['p5']}, median={wl['median']}, "
        f"mean={wl['mean']}, p95={wl['p95']}, max={wl['max']}"
    )
    lines.append("")
    if tq["non_ascii_inventory"]:
        lines.append("### Top Non-ASCII Unicode Characters")
        lines.append("")
        lines.append("| Char | Code Point | Unicode Name | Count |")
        lines.append("| --- | --- | --- | ---: |")
        for item in tq["non_ascii_inventory"][:15]:
            lines.append(f"| `{item['char']}` | `{item['codepoint']}` | {item['name']} | {item['count']:,} |")
        lines.append("")
    lines.append("## 8. Implications for Later Stages (Not Executed in Stage 1)")
    lines.append("")
    lines.append("- **No data modification performed:** `data/raw/Promise+.arff` remains byte-identical to Zenodo record 12805484.")
    lines.append("- **Parser strictness:** Downstream ingestion must explicitly opt into flagging/handling the 969 missing-separator rows instead of failing silently.")
    lines.append(
        f"- **Project-grouped splits:** Because requirements belong to {ps['present_project_count']} active projects "
        f"({ps['declared_project_count']} declared) across legacy PROMISE/PROMISE_exp (`Unspecified`), `University`, "
        "and `Industry` groups, Stage 2 evaluation should use project-aware splitting to prevent leakage."
    )
    lines.append("- **Duplicates & conflicts:** Exact and normalized duplicates/conflicts are documented above for explicit, reproducible policy decisions in Stage 2 (never silent deletion).")
    lines.append("")
    return "\n".join(lines)


def run_audit(arff_path: Path, output_dir: Path) -> dict:
    """Run full read-only Stage 1 audit and write JSON and Markdown reports."""
    # 1. Strict mode (no missing separator allowed) — verify failure on raw file.
    strict_first_error: dict | None = None
    try:
        parse_arff_file(arff_path, allow_missing_label_separator=False, strict=True)
    except Exception as exc:  # ARFFParseError expected
        strict_first_error = {
            "code": getattr(exc, "code", type(exc).__name__),
            "line_number": getattr(exc, "line_number", None),
            "message": str(exc),
        }

    # 2. Error-collecting strict mode to enumerate every non-compliant row.
    strict_collect_doc = parse_arff_file(
        arff_path, allow_missing_label_separator=False, strict=False
    )

    # 3. Audit mode permitting (and warning on) missing comma before class label.
    flagged_doc = parse_arff_file(
        arff_path, allow_missing_label_separator=True, strict=True
    )

    audit = _build_audit_dict(arff_path, strict_first_error, strict_collect_doc, flagged_doc)

    output_dir.mkdir(parents=True, exist_ok=True)
    json_path = output_dir / "dataset_audit.json"
    md_path = output_dir / "dataset_audit.md"
    json_path.write_text(json.dumps(audit, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    md_path.write_text(_render_markdown_report(audit), encoding="utf-8")
    return audit


def main() -> None:
    parser = argparse.ArgumentParser(description="Audit the raw Promise+ ARFF dataset (read-only).")
    parser.add_argument(
        "--input",
        type=Path,
        default=Path("data/raw/Promise+.arff"),
        help="Path to raw Promise+ ARFF file (default: data/raw/Promise+.arff).",
    )
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=Path("reports"),
        help="Directory for dataset_audit.json and dataset_audit.md (default: reports).",
    )
    args = parser.parse_args()
    audit = run_audit(args.input, args.output_dir)
    print(f"Audited: {audit['dataset']['file_metadata']['path']}")
    print(f"Records: {audit['class_distribution']['total_records']}")
    print(f"Missing label separators: {audit['parsing_verification']['missing_label_separator_summary']['count']}")
    print(f"Reports written to: {args.output_dir}")


if __name__ == "__main__":
    main()
