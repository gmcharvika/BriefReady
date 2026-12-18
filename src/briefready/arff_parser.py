"""Strict ARFF parser preserving original requirement text verbatim.

Designed specifically for auditing software requirements ARFF files such as
Promise+ (`data/raw/Promise+.arff`) without modifying, normalizing, stripping,
or silently repairing raw source data.
"""

from __future__ import annotations

from dataclasses import dataclass, field
import hashlib
from pathlib import Path
import re


class ARFFParseError(ValueError):
    """Raised when strict ARFF parsing encounters a syntax or schema error."""

    def __init__(
        self,
        message: str,
        *,
        code: str = "PARSE_ERROR",
        line_number: int | None = None,
        raw_line: str | None = None,
    ) -> None:
        self.code = code
        self.line_number = line_number
        self.raw_line = raw_line
        location = f"Line {line_number}: " if line_number is not None else ""
        super().__init__(f"{location}[{code}] {message}")


@dataclass(frozen=True)
class ParseIssue:
    """Structured diagnostic emitted for warnings or non-strict errors."""

    severity: str  # "warning" or "error"
    code: str
    message: str
    line_number: int
    raw_line: str


@dataclass(frozen=True)
class ARFFAttribute:
    """Parsed @ATTRIBUTE header declaration."""

    name: str
    raw_type: str
    kind: str  # "nominal", "string", "numeric", or "other"
    nominal_values: tuple[str, ...] = ()
    raw_line: str = ""
    line_number: int = 0


@dataclass(frozen=True)
class ARFFHeader:
    """Parsed ARFF header and preserved comment metadata."""

    relation: str
    attributes: tuple[ARFFAttribute, ...]
    comments: tuple[tuple[int, str], ...]
    source_groups: dict[str, tuple[str, ...]]
    data_line_number: int
    raw_header_lines: tuple[str, ...]

    def get_attribute(self, name: str) -> ARFFAttribute | None:
        for attr in self.attributes:
            if attr.name == name:
                return attr
        return None


@dataclass(frozen=True)
class FileMetadata:
    """Byte-level integrity and encoding metadata for the raw ARFF file."""

    path: str
    size_bytes: int
    sha256: str
    md5: str
    encoding: str
    has_utf8_bom: bool
    crlf_count: int
    lf_only_count: int
    cr_only_count: int
    total_lines: int


@dataclass(frozen=True)
class ARFFRecord:
    """Single parsed ARFF @DATA row preserving original text and provenance."""

    line_number: int
    raw_line: str
    project_id: str
    project_id_raw: str
    source_group: str
    requirement_text: str
    raw_text_field: str
    quote_char: str | None
    label: str
    label_raw: str
    missing_label_separator: bool
    is_missing_project_id: bool
    is_missing_text: bool
    is_missing_label: bool
    raw_escape_sequences: tuple[str, ...] = ()


@dataclass(frozen=True)
class ARFFDocument:
    """Complete parsed ARFF document including records, header, and diagnostics."""

    header: ARFFHeader
    records: tuple[ARFFRecord, ...]
    issues: tuple[ParseIssue, ...] = ()
    file_metadata: FileMetadata | None = None
    blank_lines_after_data: int = 0
    comment_lines_after_data: tuple[tuple[int, str], ...] = ()

    @property
    def warnings(self) -> tuple[ParseIssue, ...]:
        return tuple(issue for issue in self.issues if issue.severity == "warning")

    @property
    def errors(self) -> tuple[ParseIssue, ...]:
        return tuple(issue for issue in self.issues if issue.severity == "error")


_RELATION_RE = re.compile(r"^@RELATION\s+(.+?)\s*$", re.IGNORECASE)
_ATTRIBUTE_RE = re.compile(r"^@ATTRIBUTE\s+([^\s]+)\s+(.+?)\s*$", re.IGNORECASE)
_SOURCE_GROUP_RE = re.compile(r"^%\s*([A-Za-z][A-Za-z0-9_]*)\s*=\s*\{([^}]*)\}\s*$")
_NON_STANDARD_ESCAPE_RE = re.compile(r"\\(?![\\'\"])(?:\d{1,3}|.)")
_UNQUOTED_TOKEN_RE = re.compile(r"^[^,\s'\"]+$")


def _parse_nominal_values(raw_spec: str, line_number: int, raw_line: str) -> tuple[str, ...]:
    inner = raw_spec.strip()
    if not (inner.startswith("{") and inner.endswith("}")):
        raise ARFFParseError(
            f"Malformed nominal specification: {raw_spec!r}",
            code="MALFORMED_NOMINAL_SPEC",
            line_number=line_number,
            raw_line=raw_line,
        )
    content = inner[1:-1]
    if not content.strip():
        raise ARFFParseError(
            "Nominal attribute value list is empty.",
            code="EMPTY_NOMINAL_SPEC",
            line_number=line_number,
            raw_line=raw_line,
        )
    values = tuple(item.strip() for item in content.split(","))
    if any(not v for v in values):
        raise ARFFParseError(
            f"Empty item inside nominal specification: {raw_spec!r}",
            code="MALFORMED_NOMINAL_SPEC",
            line_number=line_number,
            raw_line=raw_line,
        )
    return values


def _parse_header(lines: list[str]) -> tuple[ARFFHeader, int]:
    relation: str | None = None
    attributes: list[ARFFAttribute] = []
    comments: list[tuple[int, str]] = []
    source_groups: dict[str, tuple[str, ...]] = {}
    raw_header_lines: list[str] = []

    for idx, line in enumerate(lines):
        line_number = idx + 1
        stripped = line.strip()

        if stripped.upper() == "@DATA":
            if relation is None:
                raise ARFFParseError(
                    "Missing @RELATION declaration before @DATA.",
                    code="MISSING_RELATION",
                    line_number=line_number,
                    raw_line=line,
                )
            if len(attributes) != 3:
                raise ARFFParseError(
                    f"Expected exactly 3 @ATTRIBUTE declarations, found {len(attributes)}.",
                    code="UNEXPECTED_ATTRIBUTE_COUNT",
                    line_number=line_number,
                    raw_line=line,
                )
            header = ARFFHeader(
                relation=relation,
                attributes=tuple(attributes),
                comments=tuple(comments),
                source_groups=source_groups,
                data_line_number=line_number,
                raw_header_lines=tuple(raw_header_lines),
            )
            return header, idx + 1

        raw_header_lines.append(line)

        if not stripped:
            continue

        if stripped.startswith("%"):
            comments.append((line_number, line))
            match = _SOURCE_GROUP_RE.match(stripped)
            if match:
                group_name = match.group(1)
                raw_ids = match.group(2)
                ids = tuple(item.strip() for item in raw_ids.split(",") if item.strip())
                if group_name in source_groups:
                    raise ARFFParseError(
                        f"Duplicate source group comment %{group_name}=...",
                        code="DUPLICATE_SOURCE_GROUP",
                        line_number=line_number,
                        raw_line=line,
                    )
                source_groups[group_name] = ids
            continue

        if stripped.upper().startswith("@RELATION"):
            if relation is not None:
                raise ARFFParseError(
                    "Duplicate @RELATION declaration.",
                    code="DUPLICATE_RELATION",
                    line_number=line_number,
                    raw_line=line,
                )
            match = _RELATION_RE.match(stripped)
            if not match:
                raise ARFFParseError(
                    f"Malformed @RELATION line: {line!r}",
                    code="MALFORMED_RELATION",
                    line_number=line_number,
                    raw_line=line,
                )
            relation = match.group(1).strip()
            continue

        if stripped.upper().startswith("@ATTRIBUTE"):
            match = _ATTRIBUTE_RE.match(stripped)
            if not match:
                raise ARFFParseError(
                    f"Malformed @ATTRIBUTE line: {line!r}",
                    code="MALFORMED_ATTRIBUTE",
                    line_number=line_number,
                    raw_line=line,
                )
            attr_name = match.group(1).strip()
            raw_type = match.group(2).strip()
            if raw_type.startswith("{"):
                nominal_values = _parse_nominal_values(raw_type, line_number, line)
                kind = "nominal"
            elif raw_type.lower() == "string":
                nominal_values = ()
                kind = "string"
            elif raw_type.lower() in {"numeric", "real", "integer"}:
                nominal_values = ()
                kind = "numeric"
            else:
                nominal_values = ()
                kind = "other"

            attributes.append(
                ARFFAttribute(
                    name=attr_name,
                    raw_type=raw_type,
                    kind=kind,
                    nominal_values=nominal_values,
                    raw_line=line,
                    line_number=line_number,
                )
            )
            continue

        raise ARFFParseError(
            f"Unexpected directive or text in ARFF header: {line!r}",
            code="UNEXPECTED_HEADER_LINE",
            line_number=line_number,
            raw_line=line,
        )

    raise ARFFParseError(
        "Missing @DATA section marker.",
        code="MISSING_DATA_SECTION",
        line_number=len(lines) if lines else None,
    )


def _resolve_source_group(project_id: str, source_groups: dict[str, tuple[str, ...]]) -> str:
    if project_id == "?" or not project_id:
        return "Unspecified"
    matches = [name for name, ids in source_groups.items() if project_id in ids]
    if not matches:
        return "Unspecified"
    if len(matches) == 1:
        return matches[0]
    return "+".join(sorted(matches))


def _scan_quoted_field(line: str, start: int, line_number: int) -> tuple[str, str, int, tuple[str, ...]]:
    """Scan a single- or double-quoted ARFF string field.

    Preserves all characters verbatim including whitespace, Unicode, commas,
    and non-standard backslash sequences (e.g. legacy `\\91`-`\\96` markers).
    Only escapes matching the active quote delimiter (`\\'` or `\\"`) and
    escaped backslashes (`\\\\`) are unescaped in the decoded value; the exact
    raw slice is always returned alongside it.
    """
    quote_char = line[start]
    i = start + 1
    out: list[str] = []
    non_standard_escapes: list[str] = []
    length = len(line)

    while i < length:
        ch = line[i]
        if ch == "\\":
            if i + 1 < length:
                nxt = line[i + 1]
                if nxt == quote_char or nxt == "\\":
                    out.append(nxt)
                    i += 2
                    continue
                # Preserve non-standard escape sequences (e.g. \92) verbatim.
                esc_match = _NON_STANDARD_ESCAPE_RE.match(line, i)
                seq = esc_match.group(0) if esc_match else f"\\{nxt}"
                non_standard_escapes.append(seq)
                out.append(seq)
                i += len(seq)
                continue
            out.append(ch)
            i += 1
            continue
        if ch == quote_char:
            raw_field = line[start : i + 1]
            return "".join(out), raw_field, i + 1, tuple(non_standard_escapes)
        out.append(ch)
        i += 1

    raise ARFFParseError(
        f"Unclosed {quote_char!r}-quoted string field.",
        code="UNCLOSED_QUOTE",
        line_number=line_number,
        raw_line=line,
    )


def _parse_data_row(
    line: str,
    line_number: int,
    header: ARFFHeader,
    *,
    allow_missing_label_separator: bool,
) -> tuple[ARFFRecord, list[ParseIssue]]:
    issues: list[ParseIssue] = []
    length = len(line)
    pos = 0

    while pos < length and line[pos] in " \t":
        pos += 1

    # 1. ProjectID field
    comma_idx = line.find(",", pos)
    if comma_idx == -1:
        raise ARFFParseError(
            "Missing comma separator after ProjectID field.",
            code="MISSING_PROJECT_SEPARATOR",
            line_number=line_number,
            raw_line=line,
        )

    project_id_raw = line[pos:comma_idx]
    if "'" in project_id_raw or '"' in project_id_raw:
        raise ARFFParseError(
            "Missing comma separator between ProjectID and quoted RequirementText.",
            code="MISSING_PROJECT_SEPARATOR",
            line_number=line_number,
            raw_line=line,
        )
    project_id = project_id_raw.strip()
    is_missing_project_id = project_id in {"?", ""}
    if not is_missing_project_id and not _UNQUOTED_TOKEN_RE.match(project_id):
        raise ARFFParseError(
            f"Malformed ProjectID token: {project_id_raw!r}",
            code="INVALID_PROJECT_ID",
            line_number=line_number,
            raw_line=line,
        )

    project_attr = header.attributes[0]
    if (
        not is_missing_project_id
        and project_attr.kind == "nominal"
        and project_id not in project_attr.nominal_values
    ):
        raise ARFFParseError(
            f"ProjectID {project_id!r} is not declared in @ATTRIBUTE {project_attr.name}.",
            code="UNDECLARED_PROJECT_ID",
            line_number=line_number,
            raw_line=line,
        )

    # 2. RequirementText field
    pos = comma_idx + 1
    while pos < length and line[pos] in " \t":
        pos += 1

    if pos >= length:
        raise ARFFParseError(
            "Missing RequirementText and class label fields.",
            code="MISSING_FIELDS",
            line_number=line_number,
            raw_line=line,
        )

    quote_char: str | None = None
    raw_escapes: tuple[str, ...] = ()

    if line[pos] in {"'", '"'}:
        quote_char = line[pos]
        requirement_text, raw_text_field, pos, raw_escapes = _scan_quoted_field(
            line, pos, line_number
        )
        is_missing_text = requirement_text == ""
    elif line[pos] == "?":
        requirement_text = "?"
        raw_text_field = "?"
        pos += 1
        is_missing_text = True
    elif line[pos] == ",":
        # Empty unquoted text field
        requirement_text = ""
        raw_text_field = ""
        is_missing_text = True
    else:
        raise ARFFParseError(
            "RequirementText field must be quoted or '?' missing marker.",
            code="UNQUOTED_TEXT",
            line_number=line_number,
            raw_line=line,
        )

    # 3. Separator between RequirementText and class label
    while pos < length and line[pos] in " \t":
        pos += 1

    if pos >= length:
        raise ARFFParseError(
            "Missing class label field.",
            code="MISSING_LABEL",
            line_number=line_number,
            raw_line=line,
        )

    missing_label_separator = False
    if line[pos] == ",":
        pos += 1
    elif quote_char is not None:
        if not allow_missing_label_separator:
            raise ARFFParseError(
                "Missing comma separator between quoted RequirementText and class label.",
                code="MISSING_LABEL_SEPARATOR",
                line_number=line_number,
                raw_line=line,
            )
        missing_label_separator = True
        issues.append(
            ParseIssue(
                severity="warning",
                code="MISSING_LABEL_SEPARATOR",
                message="Missing comma separator between quoted RequirementText and class label.",
                line_number=line_number,
                raw_line=line,
            )
        )
    else:
        raise ARFFParseError(
            f"Expected comma separator before class label, got {line[pos:]!r}",
            code="MISSING_LABEL_SEPARATOR",
            line_number=line_number,
            raw_line=line,
        )

    # 4. Class label field (and reject extra columns / trailing garbage)
    label_raw = line[pos:]
    if "," in label_raw:
        raise ARFFParseError(
            f"Extra field(s) after class label: {label_raw!r}",
            code="EXTRA_FIELDS",
            line_number=line_number,
            raw_line=line,
        )

    label = label_raw.strip()
    is_missing_label = label in {"?", ""}
    if not is_missing_label and not _UNQUOTED_TOKEN_RE.match(label):
        raise ARFFParseError(
            f"Malformed class label token: {label_raw!r}",
            code="INVALID_LABEL",
            line_number=line_number,
            raw_line=line,
        )

    label_attr = header.attributes[2]
    if (
        not is_missing_label
        and label_attr.kind == "nominal"
        and label not in label_attr.nominal_values
    ):
        raise ARFFParseError(
            f"Class label {label!r} is not declared in @ATTRIBUTE {label_attr.name} "
            f"({','.join(label_attr.nominal_values)}).",
            code="INVALID_LABEL",
            line_number=line_number,
            raw_line=line,
        )

    if is_missing_project_id:
        issues.append(
            ParseIssue(
                severity="warning",
                code="MISSING_PROJECT_ID",
                message="ProjectID is missing ('?' or empty).",
                line_number=line_number,
                raw_line=line,
            )
        )
    if is_missing_text:
        issues.append(
            ParseIssue(
                severity="warning",
                code="MISSING_TEXT",
                message="RequirementText is missing ('?' or empty).",
                line_number=line_number,
                raw_line=line,
            )
        )
    if is_missing_label:
        issues.append(
            ParseIssue(
                severity="warning",
                code="MISSING_LABEL",
                message="Class label is missing ('?' or empty).",
                line_number=line_number,
                raw_line=line,
            )
        )

    source_group = _resolve_source_group(project_id, header.source_groups)
    record = ARFFRecord(
        line_number=line_number,
        raw_line=line,
        project_id=project_id,
        project_id_raw=project_id_raw,
        source_group=source_group,
        requirement_text=requirement_text,
        raw_text_field=raw_text_field,
        quote_char=quote_char,
        label=label,
        label_raw=label_raw,
        missing_label_separator=missing_label_separator,
        is_missing_project_id=is_missing_project_id,
        is_missing_text=is_missing_text,
        is_missing_label=is_missing_label,
        raw_escape_sequences=raw_escapes,
    )
    return record, issues


def parse_arff_text(
    text: str,
    *,
    allow_missing_label_separator: bool = False,
    strict: bool = True,
    file_metadata: FileMetadata | None = None,
) -> ARFFDocument:
    """Parse ARFF text strictly while preserving original requirement strings.

    Args:
        text: Decoded UTF-8 ARFF file text.
        allow_missing_label_separator: When False (default), a missing comma
            between the closing quote of RequirementText and the class label is
            treated as a parse error. When True, such rows are parsed without
            mutating the raw line and flagged with a `MISSING_LABEL_SEPARATOR`
            warning and `record.missing_label_separator = True`.
        strict: When True (default), raise `ARFFParseError` on the first error.
            When False, collect all row-level errors into `document.issues`.
        file_metadata: Optional byte-level metadata attached to the document.
    """
    lines = text.splitlines()
    header, data_start_idx = _parse_header(lines)

    records: list[ARFFRecord] = []
    issues: list[ParseIssue] = []
    blank_lines_after_data = 0
    comment_lines_after_data: list[tuple[int, str]] = []

    for idx in range(data_start_idx, len(lines)):
        line_number = idx + 1
        line = lines[idx]
        if not line.strip():
            blank_lines_after_data += 1
            continue
        if line.lstrip().startswith("%"):
            comment_lines_after_data.append((line_number, line))
            continue
        try:
            record, row_issues = _parse_data_row(
                line,
                line_number,
                header,
                allow_missing_label_separator=allow_missing_label_separator,
            )
            records.append(record)
            issues.extend(row_issues)
        except ARFFParseError as exc:
            if strict:
                raise
            issues.append(
                ParseIssue(
                    severity="error",
                    code=exc.code,
                    message=str(exc),
                    line_number=line_number,
                    raw_line=line,
                )
            )

    return ARFFDocument(
        header=header,
        records=tuple(records),
        issues=tuple(issues),
        file_metadata=file_metadata,
        blank_lines_after_data=blank_lines_after_data,
        comment_lines_after_data=tuple(comment_lines_after_data),
    )


def parse_arff_file(
    path: str | Path,
    *,
    allow_missing_label_separator: bool = False,
    strict: bool = True,
    encoding: str = "utf-8",
) -> ARFFDocument:
    """Read an ARFF file from disk (read-only), verify encoding, and parse it."""
    file_path = Path(path)
    raw_bytes = file_path.read_bytes()
    has_bom = raw_bytes.startswith(b"\xef\xbb\xbf")
    crlf_count = raw_bytes.count(b"\r\n")
    lf_only_count = raw_bytes.count(b"\n") - crlf_count
    cr_only_count = raw_bytes.count(b"\r") - crlf_count

    try:
        decoded = raw_bytes.decode(encoding)
    except UnicodeDecodeError as exc:
        raise ARFFParseError(
            f"File is not valid {encoding}: {exc}",
            code="ENCODING_ERROR",
        ) from exc

    lines = decoded.splitlines()
    metadata = FileMetadata(
        path=file_path.as_posix(),
        size_bytes=len(raw_bytes),
        sha256=hashlib.sha256(raw_bytes).hexdigest(),
        md5=hashlib.md5(raw_bytes).hexdigest(),
        encoding=encoding,
        has_utf8_bom=has_bom,
        crlf_count=crlf_count,
        lf_only_count=lf_only_count,
        cr_only_count=cr_only_count,
        total_lines=len(lines),
    )

    return parse_arff_text(
        decoded,
        allow_missing_label_separator=allow_missing_label_separator,
        strict=strict,
        file_metadata=metadata,
    )
