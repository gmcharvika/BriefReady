# Dataset Attribution — Promise+

This repository tracks the original, unmodified **Promise+** dataset file (`data/raw/Promise+.arff`) under the **Creative Commons Attribution 4.0 International (CC BY 4.0)** license.

## Source Dataset

- **Title:** *Promise+: A dataset of labeled software requirements*
- **Repository URL:** https://zenodo.org/records/12805484
- **DOI:** https://doi.org/10.5281/zenodo.12805484
- **Concept DOI:** https://doi.org/10.5281/zenodo.12805483
- **Publication Date:** 2024-07-24
- **License:** [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- **Tracked File:** `data/raw/Promise+.arff`
- **File Size:** 559,419 bytes (matches Zenodo)
- **MD5 Checksum:** `f9227908ff871ccf9a30f53aa61c921a` (matches Zenodo)
- **SHA-256 Checksum:** `9772c11732b93a3b03d96f07bfacaaa552992ea492cb020c98284c930dbf510a`

## Creators

1. **Bruno Carvalho da Silva** — Universidade Federal do Maranhão (ORCID: `0009-0008-6188-7537`)
2. **Rodrigo Nascimento** — Universidade Federal do Maranhão (ORCID: `0009-0007-5676-2396`)
3. **Geraldo Braz Junior** — Federal University of Maranhão (ORCID: `0000-0003-3731-6431`)
4. **Luis Rivero** — Universidade Federal do Maranhão (ORCID: `0000-0001-6008-6537`)
5. **Luiz Eduardo Galvão Martins** — Universidade Federal de São Paulo (ORCID: `0000-0002-7266-5840`)
6. **Rodrigo Pereira dos Santos** — Universidade Federal do Estado do Rio de Janeiro (ORCID: `0000-0003-4749-2551`)
7. **Davi Viana** — Universidade Federal do Maranhão (ORCID: `0000-0003-0470-549X`)

## Accompanying Research Paper

- **Title:** *Promise+: expandindo a base de dados de requisitos de software Promise_exp*
- **Venue:** Simpósio Brasileiro de Engenharia de Software (SBES 2024), pp. 291–301, SBC
- **Publication Date:** 2024-09-30
- **DOI:** `10.5753/sbes.2024.3427`
- **Article Page:** https://sol.sbc.org.br/index.php/sbes/article/view/30370
- **PDF Download URL:** https://sol.sbc.org.br/index.php/sbes/article/download/30370/30176/

## Modifications Statement

- **No modifications have been made** to `data/raw/Promise+.arff`.
- The file retains its original UTF-8 encoding, CRLF line endings, header comments (`%University={...}`, `%Industry={...}`), 969 rows missing the comma separator before the class label, 316 lines containing non-ASCII Unicode characters, and 37 rows containing legacy backslash sequences (`\91`–`\96`).
- See [`reports/dataset_audit.md`](../reports/dataset_audit.md) for the complete read-only integrity check and documented discrepancy against Table 2 of the SBES 2024 paper.

## BriefReady derivatives

BriefReady parsed 3,677 records from the cited release. The cleaned CSV preserves the original requirement text. Case folding and whitespace normalization were used only for comparisons. The earliest occurrence was kept for equal labels (109 repeated rows removed). All eight rows in four conflicting groups were excluded. The result contains 3,560 records across 88 projects. Exclusion logs, project assignments, predictions, figures and evaluations are BriefReady work based on that release. The authors of Promise+ have not endorsed these results.

Keep this credit, the source and license links and a description of changes with redistributed data or excerpts. The original and derived CSVs use explicit CRLF checkout rules for reproducible file checksums. Raw Git blobs may use LF. Use a Git checkout for byte comparisons.
