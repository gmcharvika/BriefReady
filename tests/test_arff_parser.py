"""Unit and integration tests for the strict BriefReady ARFF parser."""

from __future__ import annotations

from pathlib import Path

import pytest

from briefready.arff_parser import (
    ARFFParseError,
    parse_arff_file,
    parse_arff_text,
)

HEADER = """\
@RELATION nfr
@ATTRIBUTE ProjectID {1,2,3, 50, 90}
@ATTRIBUTE RequirementText string
@ATTRIBUTE _class_ {F,A,L,LF,MN,O,PE,SC,SE,US,FT,PO}

%University={50,90}
%Industry={2,3}

@DATA
"""


def _make_arff(body: str) -> str:
    return HEADER + body + ("\n" if body and not body.endswith("\n") else "")


class TestHeaderAndMetadata:
    def test_preserves_header_attributes_and_source_comments(self) -> None:
        doc = parse_arff_text(_make_arff("50,'The system shall log events.',SE"))
        assert doc.header.relation == "nfr"
        assert [a.name for a in doc.header.attributes] == [
            "ProjectID",
            "RequirementText",
            "_class_",
        ]
        assert doc.header.source_groups == {
            "University": ("50", "90"),
            "Industry": ("2", "3"),
        }
        assert len(doc.header.comments) == 2
        rec = doc.records[0]
        assert rec.project_id == "50"
        assert rec.source_group == "University"
        assert rec.label == "SE"

    def test_unspecified_project_source_group(self) -> None:
        doc = parse_arff_text(_make_arff("1,'Legacy requirement.',F"))
        assert doc.records[0].source_group == "Unspecified"

    def test_missing_data_section_raises(self) -> None:
        with pytest.raises(ARFFParseError) as exc_info:
            parse_arff_text("@RELATION nfr\n@ATTRIBUTE ProjectID {1}\n")
        assert exc_info.value.code == "MISSING_DATA_SECTION"


class TestCommasQuotesAndWhitespace:
    def test_embedded_commas_inside_single_quotes(self) -> None:
        raw = "1,'If projected, the data must be readable, clear, and accurate.',US"
        doc = parse_arff_text(_make_arff(raw))
        assert len(doc.records) == 1
        rec = doc.records[0]
        assert rec.requirement_text == "If projected, the data must be readable, clear, and accurate."
        assert rec.raw_line == raw
        assert rec.label == "US"
        assert not rec.missing_label_separator

    def test_embedded_commas_and_apostrophes_inside_double_quotes(self) -> None:
        raw = '2,"The user\'s account, settings, and profile shall persist.",F'
        doc = parse_arff_text(_make_arff(raw))
        rec = doc.records[0]
        assert rec.quote_char == '"'
        assert rec.requirement_text == "The user's account, settings, and profile shall persist."
        assert rec.label == "F"
        assert rec.source_group == "Industry"

    def test_embedded_double_quotes_inside_single_quotes(self) -> None:
        raw = "1,'The button labeled \"Submit\" shall save the form.',F"
        doc = parse_arff_text(_make_arff(raw))
        assert doc.records[0].requirement_text == 'The button labeled "Submit" shall save the form.'

    def test_escaped_matching_quotes_and_backslash(self) -> None:
        raw = r"1,'It\'s saved under C:\\data\\export.',O"
        doc = parse_arff_text(_make_arff(raw))
        rec = doc.records[0]
        assert rec.requirement_text == r"It's saved under C:\data\export."
        assert rec.raw_text_field == r"'It\'s saved under C:\\data\\export.'"

    def test_escaped_double_quotes_inside_double_quotes(self) -> None:
        raw = r'2,"Show \"OK\", then close.",US'
        doc = parse_arff_text(_make_arff(raw))
        assert doc.records[0].requirement_text == 'Show "OK", then close.'

    def test_preserves_legacy_non_standard_backslash_sequences(self) -> None:
        raw = r"3,'Changing a student\92s status \96 Monday to Friday.',F"
        doc = parse_arff_text(_make_arff(raw))
        rec = doc.records[0]
        assert rec.requirement_text == r"Changing a student\92s status \96 Monday to Friday."
        assert rec.raw_escape_sequences == (r"\92", r"\96")

    def test_preserves_leading_and_trailing_whitespace_verbatim(self) -> None:
        raw = "90,'  Leading and trailing spaces.  ',F"
        doc = parse_arff_text(_make_arff(raw))
        assert doc.records[0].requirement_text == "  Leading and trailing spaces.  "


class TestUnicodePreservation:
    def test_preserves_curly_quotes_accents_dashes_and_cjk_verbatim(self) -> None:
        samples = [
            "1,'The system shall debit the user\u2019s \u201cprimary\u201d account \u2014 immediately.',F",
            "2,'Aplica\u00e7\u00e3o deve suportar portugu\u00eas e caf\u00e9 \u2615.',L",
            "50,'e\u0301 decomposed accent stays decomposed.',US",  # NFD preserved (no NFC)
            "90,'\u30b7\u30b9\u30c6\u30e0\u306f\u5b89\u5168\u3067\u3042\u308b\u3053\u3068\u3002',SE",
        ]
        doc = parse_arff_text(_make_arff("\n".join(samples)))
        assert len(doc.records) == 4
        assert "\u2019" in doc.records[0].requirement_text
        assert "\u201cprimary\u201d" in doc.records[0].requirement_text
        assert "\u2014" in doc.records[0].requirement_text
        assert doc.records[1].requirement_text == "Aplica\u00e7\u00e3o deve suportar portugu\u00eas e caf\u00e9 \u2615."
        # Verify NFD combining acute accent was NOT normalized to NFC.
        assert "e\u0301" in doc.records[2].requirement_text
        assert "\u00e9" not in doc.records[2].requirement_text
        assert doc.records[3].requirement_text == "\u30b7\u30b9\u30c6\u30e0\u306f\u5b89\u5168\u3067\u3042\u308b\u3053\u3068\u3002"


class TestMalformedRowsAndInvalidLabels:
    def test_missing_label_separator_rejected_in_strict_mode(self) -> None:
        raw = "1,'Refresh display every 60 seconds.'PE"
        with pytest.raises(ARFFParseError) as exc_info:
            parse_arff_text(_make_arff(raw), allow_missing_label_separator=False, strict=True)
        assert exc_info.value.code == "MISSING_LABEL_SEPARATOR"
        assert exc_info.value.line_number == 10

    def test_missing_label_separator_flagged_when_allowed(self) -> None:
        raw = "1,'Refresh display every 60 seconds.'PE"
        doc = parse_arff_text(_make_arff(raw), allow_missing_label_separator=True, strict=True)
        assert len(doc.records) == 1
        rec = doc.records[0]
        assert rec.missing_label_separator is True
        assert rec.requirement_text == "Refresh display every 60 seconds."
        assert rec.label == "PE"
        assert rec.raw_line == raw
        assert len(doc.warnings) == 1
        assert doc.warnings[0].code == "MISSING_LABEL_SEPARATOR"

    def test_unclosed_quote_raises(self) -> None:
        raw = "1,'This quote never closes.,F"
        with pytest.raises(ARFFParseError) as exc_info:
            parse_arff_text(_make_arff(raw))
        assert exc_info.value.code == "UNCLOSED_QUOTE"

    @pytest.mark.parametrize("bad_label", ["INVALID", "f", "FR", "NFR", "SE_extra"])
    def test_invalid_labels_rejected(self, bad_label: str) -> None:
        raw = f"1,'Valid requirement text.',{bad_label}"
        with pytest.raises(ARFFParseError) as exc_info:
            parse_arff_text(_make_arff(raw))
        assert exc_info.value.code == "INVALID_LABEL"

    def test_missing_label_token_after_quote_raises(self) -> None:
        with pytest.raises(ARFFParseError) as exc_info:
            parse_arff_text(_make_arff("1,'No label here.'"), allow_missing_label_separator=True)
        assert exc_info.value.code == "MISSING_LABEL"

    def test_extra_trailing_column_raises(self) -> None:
        with pytest.raises(ARFFParseError) as exc_info:
            parse_arff_text(_make_arff("1,'Valid text.',F,extra"))
        assert exc_info.value.code == "EXTRA_FIELDS"

    def test_undeclared_project_id_raises(self) -> None:
        with pytest.raises(ARFFParseError) as exc_info:
            parse_arff_text(_make_arff("999,'Unknown project.',F"))
        assert exc_info.value.code == "UNDECLARED_PROJECT_ID"

    def test_unquoted_requirement_text_raises(self) -> None:
        with pytest.raises(ARFFParseError) as exc_info:
            parse_arff_text(_make_arff("1,Unquoted requirement text,F"))
        assert exc_info.value.code == "UNQUOTED_TEXT"

    def test_missing_comma_after_project_id_raises(self) -> None:
        with pytest.raises(ARFFParseError) as exc_info:
            parse_arff_text(_make_arff("1 'Missing first comma.',F"))
        assert exc_info.value.code == "MISSING_PROJECT_SEPARATOR"

    def test_invalid_project_id_token_raises(self) -> None:
        with pytest.raises(ARFFParseError) as exc_info:
            parse_arff_text(_make_arff("1 2,'Two tokens.',F"))
        assert exc_info.value.code == "INVALID_PROJECT_ID"

    def test_missing_value_markers_emit_warnings(self) -> None:
        raw = "?,?,?"
        doc = parse_arff_text(_make_arff(raw))
        rec = doc.records[0]
        assert rec.is_missing_project_id is True
        assert rec.is_missing_text is True
        assert rec.is_missing_label is True
        assert {w.code for w in doc.warnings} == {
            "MISSING_PROJECT_ID",
            "MISSING_TEXT",
            "MISSING_LABEL",
        }

    def test_empty_quoted_text_flagged_as_missing(self) -> None:
        doc = parse_arff_text(_make_arff("1,'',F"))
        assert doc.records[0].is_missing_text is True
        assert any(w.code == "MISSING_TEXT" for w in doc.warnings)

    def test_non_strict_mode_collects_all_row_errors(self) -> None:
        body = "\n".join(
            [
                "1,'Valid row.',F",
                "1,'Missing sep.'PE",
                "2,'Bad label.',NOPE",
                "90,'Unclosed quote.,SE",
            ]
        )
        doc = parse_arff_text(_make_arff(body), allow_missing_label_separator=False, strict=False)
        assert len(doc.records) == 1
        assert [e.code for e in doc.errors] == [
            "MISSING_LABEL_SEPARATOR",
            "INVALID_LABEL",
            "UNCLOSED_QUOTE",
        ]


class TestRealPromisePlusDataset:
    DATASET_PATH = Path(__file__).resolve().parent.parent / "data" / "raw" / "Promise+.arff"

    @pytest.mark.skipif(not DATASET_PATH.exists(), reason="Raw Promise+.arff not present")
    def test_raw_file_strict_mode_fails_on_missing_separator(self) -> None:
        with pytest.raises(ARFFParseError) as exc_info:
            parse_arff_file(self.DATASET_PATH, allow_missing_label_separator=False, strict=True)
        assert exc_info.value.code == "MISSING_LABEL_SEPARATOR"
        assert exc_info.value.line_number == 10

    @pytest.mark.skipif(not DATASET_PATH.exists(), reason="Raw Promise+.arff not present")
    def test_raw_file_flagged_mode_matches_expected_counts(self) -> None:
        doc = parse_arff_file(self.DATASET_PATH, allow_missing_label_separator=True, strict=True)
        assert len(doc.records) == 3677
        assert len(doc.errors) == 0
        assert sum(1 for r in doc.records if r.missing_label_separator) == 969
        assert doc.file_metadata is not None
        assert doc.file_metadata.md5 == "f9227908ff871ccf9a30f53aa61c921a"
