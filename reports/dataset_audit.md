# Promise+ Dataset Audit Report (Stage 1)

Generated read-only from `data/raw/Promise+.arff` without modifying raw source bytes or forcing counts to match published tables.

## 1. Source Integrity & Provenance

- **Dataset:** Promise+ (`@RELATION nfr`)
- **Source Repository:** [https://zenodo.org/records/12805484](https://zenodo.org/records/12805484) (DOI: `10.5281/zenodo.12805484`)
- **License:** CC BY 4.0 (see [`data/ATTRIBUTION.md`](../data/ATTRIBUTION.md))
- **File Path:** `data/raw/Promise+.arff`
- **File Size:** 559,419 bytes (matches Zenodo: `True`)
- **MD5:** `f9227908ff871ccf9a30f53aa61c921a` (matches Zenodo `f9227908ff871ccf9a30f53aa61c921a`: `True`)
- **SHA-256:** `9772c11732b93a3b03d96f07bfacaaa552992ea492cb020c98284c930dbf510a`
- **Encoding / Line Endings:** `utf-8`, BOM=`False`, CRLF=`3686`, LF-only=`0`, CR-only=`0`, total lines=`3,686`
- **Structure:** `@DATA` at line 9, 3,677 data rows, 0 blank lines after `@DATA`, 0 comment lines after `@DATA`

## 2. Strict ARFF Parser Verification

Two modes were executed against the unmodified raw file:

| Mode | Result | Details |
| --- | --- | --- |
| Strict (`allow_missing_label_separator=False`) | FAIL (expected on raw file) | First error on line 10 (`MISSING_LABEL_SEPARATOR`): Line 10: [MISSING_LABEL_SEPARATOR] Missing comma separator between quoted RequirementText and class label.. Collecting all errors: 2,708 valid rows, 969 error rows (`{'MISSING_LABEL_SEPARATOR': 969}`). |
| Flagged Audit (`allow_missing_label_separator=True`) | PARSED (with warnings) | 3,677 records parsed, 0 errors, 969 warnings (`{'MISSING_LABEL_SEPARATOR': 969}`). |

### Missing Label Separator Anomaly

- **Rows missing comma before class label:** **969** (26.35% of 3,677 records)
- **File line range(s):** 10-978
- **Affected projects:** 47 projects (`1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 42, 43, 45, 46, 47, 48, 49`)
- **By source group:** Unspecified=969
- Both prior claims (**3,677** total records and **969** rows missing the comma separator before the class label) are **independently verified** directly from the raw file bytes.

## 3. Actual Class Distribution vs. SBES 2024 Paper Table 2

Paper source URL: https://sol.sbc.org.br/index.php/sbes/article/download/30370/30176/  
Paper landing page: https://sol.sbc.org.br/index.php/sbes/article/view/30370 (DOI: `10.5753/sbes.2024.3427`)

> **Documented Discrepancies (No Raw Data Modified):**
> 1. **Internal paper discrepancy:** Table 2 publishes a total of **3,677**, but the 12 individual class counts reported in Table 2 sum to **3,702** (a difference of **+25**).
> 2. **Raw ARFF vs. Table 2 per-class counts:** The unmodified Zenodo ARFF contains **3,677** records (matching the published total of 3,677, delta `0`), which is **-25** relative to the arithmetic sum of Table 2 (3,702). Several individual classes differ between the Zenodo ARFF and Table 2 as shown below.

| Class | Actual ARFF | % of Actual | Paper Table 2 | Delta (Actual − Paper) |
| --- | ---: | ---: | ---: | ---: |
| `F` | 2,258 | 61.41% | 2,258 | 0 |
| `A` | 71 | 1.93% | 71 | 0 |
| `L` | 209 | 5.68% | 209 | 0 |
| `LF` | 89 | 2.42% | 102 | -13 |
| `MN` | 75 | 2.04% | 75 | 0 |
| `O` | 157 | 4.27% | 157 | 0 |
| `PE` | 163 | 4.43% | 163 | 0 |
| `SC` | 95 | 2.58% | 95 | 0 |
| `SE` | 237 | 6.45% | 237 | 0 |
| `US` | 212 | 5.77% | 224 | -12 |
| `FT` | 35 | 0.95% | 35 | 0 |
| `PO` | 76 | 2.07% | 76 | 0 |
| **Sum of 12 classes** | **3,677** | **100.00%** | **3,702** | **-25** |
| **Paper published total** | **3,677** | — | **3,677** | **0** |

### Binary Breakdown (Actual ARFF)

- **Functional (`F`):** 2,258 (61.41%)
- **Non-Functional (all other 11 labels):** 1,419 (38.59%)

## 4. ProjectID & Source Provenance Metadata

- **Declared nominal `ProjectID` values:** 90 (gaps in `1..91`: `44`)
- **Present `ProjectID` values in `@DATA`:** 88 (declared but absent: `41, 91`; `91` is also listed in `%Industry` header comment, so 23 of 24 Industry IDs appear in `@DATA`)
- **Header whitespace quirk:** `@ATTRIBUTE ProjectID` has spaces after commas starting at ID 51 (`True`); parser trims delimiter whitespace only.
- **Overlap between `%University` and `%Industry`:** `none`
- **Project size (records/project):** min=1, median=25.0, mean=41.78, max=243

| Source Group (from ARFF comments) | Projects | Records | % of Total | FR (`F`) | NFR (non-`F`) |
| --- | ---: | ---: | ---: | ---: | ---: |
| University | 18 | 1,321 | 35.93% | 923 | 398 |
| Industry | 23 | 1,273 | 34.62% | 829 | 444 |
| Unspecified | 47 | 1,083 | 29.45% | 506 | 577 |

## 5. Missing-Value Checks

- Missing `ProjectID` (`?` or empty): **0**
- Missing `RequirementText` (`?` or empty): **0**
- Whitespace-only `RequirementText`: **0**
- Missing class label (`?` or empty): **0**

## 6. Duplicate & Label-Conflict Checks

| Check | Unique Keys | Duplicate Groups | Extra (Redundant) Rows | Conflicting-Label Groups | Rows in Conflicts |
| --- | ---: | ---: | ---: | ---: | ---: |
| Exact `requirement_text` (verbatim) | 3,580 | 90 (same label) | 94 | 3 | 6 |
| Normalized (case-fold + collapsed whitespace, diagnostic only) | 3,564 | 105 (same label) | 109 | 4 | 8 |

- **Same-project exact `(ProjectID, text, label)` duplicate groups:** 17 (21 extra rows)
- **Additional conflicts found only after normalization:** 1

### Exact Text Label Conflicts

| Labels | Occurrences (Line / ProjectID / Source / Label) | Verbatim Text |
| --- | --- | --- |
| `LF, US` | L911/P46/Unspecified/LF, L2133/P67/Industry/US | The system shall provide a uniform look and feel between all the web pages. |
| `O, PE` | L914/P46/Unspecified/O, L2122/P67/Industry/PE | The product shall be based on web and has to be run from a web server. |
| `SE, US` | L922/P46/Unspecified/US, L2117/P67/Industry/SE | The system shall confirm all transactions with the customer’s web browser. |

### Additional Normalized-Only Conflicts (Case / Whitespace Differences)

| Labels | Occurrences (Line / ProjectID / Label) | Example Raw Text |
| --- | --- | --- |
| `MN, PO` | L1488/P58/MN, L1567/P59/PO | Software Accessibility – all systems and application source code shall be available to or on the systems that execute it.  |

## 7. Text Preservation & Encoding Observations

- **Quote style:** `{"'": 3677}`
- **Rows containing embedded commas:** 914
- **Rows containing embedded double quotes:** 11
- **Rows with preserved leading / trailing whitespace:** 11 leading, 1360 trailing
- **Rows containing non-ASCII Unicode:** 316 (13 unique code points)
- **Rows containing legacy non-standard backslash sequences:** 37 (`{'\\91': 3, '\\92': 39, '\\93': 3, '\\94': 3, '\\95': 1, '\\96': 1}`) — preserved verbatim without decoding/mutation.
- **Character length:** min=26, p5=52.0, median=113, mean=142.88, p95=341.0, max=1136
- **Word length (whitespace split):** min=3, p5=9.0, median=18, mean=22.69, p95=54.0, max=208

### Top Non-ASCII Unicode Characters

| Char | Code Point | Unicode Name | Count |
| --- | --- | --- | ---: |
| `–` | `U+2013` | EN DASH | 151 |
| `’` | `U+2019` | RIGHT SINGLE QUOTATION MARK | 140 |
| `”` | `U+201D` | RIGHT DOUBLE QUOTATION MARK | 51 |
| `“` | `U+201C` | LEFT DOUBLE QUOTATION MARK | 50 |
| `—` | `U+2014` | EM DASH | 13 |
| `‘` | `U+2018` | LEFT SINGLE QUOTATION MARK | 7 |
| `‟` | `U+201F` | DOUBLE HIGH-REVERSED-9 QUOTATION MARK | 3 |
| `•` | `U+2022` | BULLET | 3 |
| `…` | `U+2026` | HORIZONTAL ELLIPSIS | 3 |
| `§` | `U+00A7` | SECTION SIGN | 2 |
| `„` | `U+201E` | DOUBLE LOW-9 QUOTATION MARK | 2 |
| `©` | `U+00A9` | COPYRIGHT SIGN | 1 |
| `ï` | `U+00EF` | LATIN SMALL LETTER I WITH DIAERESIS | 1 |

## 8. Implications for Later Stages (Not Executed in Stage 1)

- **No data modification performed:** `data/raw/Promise+.arff` remains byte-identical to Zenodo record 12805484.
- **Parser strictness:** Downstream ingestion must explicitly opt into flagging/handling the 969 missing-separator rows instead of failing silently.
- **Project-grouped splits:** Because requirements belong to 88 active projects (90 declared) across legacy PROMISE/PROMISE_exp (`Unspecified`), `University`, and `Industry` groups, Stage 2 evaluation should use project-aware splitting to prevent leakage.
- **Duplicates & conflicts:** Exact and normalized duplicates/conflicts are documented above for explicit, reproducible policy decisions in Stage 2 (never silent deletion).
