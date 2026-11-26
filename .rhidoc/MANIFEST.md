# .rhidoc/ Manifest

Machine-readable index for AI navigation. Read this file first, then open only the docs relevant to your query.

**Retrieval strategy:** See doc00.00 (handbook index) for how to find and read docs efficiently.

## Column Definitions

- **Ref**: Cross-reference ID (`docXX.YY.ZZ`)
- **File**: Path relative to title directory
- **Summary**: One-line description for semantic matching
- **Tags**: Keywords for file-path→doc mapping
- **Deps**: Doc refs to check when this doc changes
- **Refs**: Reverse deps — docs that list this one in their Deps (computed automatically)
- **Attachments**: Non-md files sharing the doc's numeric prefix. Sidecar artifacts that travel with the doc during structural operations. Purely filesystem-derived; not a frontmatter field.

Orphaned attachments (non-md files with no corresponding root .md) are reported as warnings on stderr during regeneration and do not appear in this table.

## 00-handbook — Handbook

| Ref | File | Summary | Tags | Deps | Refs | Attachments |
|-----|------|---------|------|------|------|-------------|

| doc00.00 | `00-index.md` |  |  | — | — | — |
| doc00.01 | `01-about.md` | Why this workspace exists, how to read it, two-sources-of-truth theory | docs, meta, theory | — | — | — |
| doc00.02 | `02-maintenance.md` | Doc philosophy — docs convert volatile source signals into stable intent; declarative intent, prefer facts to prose, author freely then structure separately, docs grow by unfolding | docs, maintenance, philosophy | — | — | — |
| doc00.03 | `03-conventions.md` | Cross-reference syntax, frontmatter schema, file naming, writing style | docs, conventions | — | — | — |
| doc00.04 | `04-plain-language.md` | The plain-language standard for workspace prose — named standards, contrastive rules for jargon, word senses, parts of speech, prepositions, and sentence shape; normative register (invariant, principle, illustration); the glossary as controlled vocabulary | docs, plain-language, style, vocabulary, glossary | — | — | — |
| doc00.05 | `05-controlled-vocabulary.md` | The workspace glossary as a controlled vocabulary — which terms are admitted, entry kinds and sentence patterns from fact-based modeling (ORM), a worked example, and the naming rule | glossary, vocabulary, facts, subtypes, naming, docs | — | — | — |
| doc00.06 | `06-drift.md` | Why docs drift and the rules that prevent it — the two-copies condition, the reason-to-write test, the generate-or-type escape for shared facts, timeless writing, and the banned-pattern list | docs, drift, maintenance, style | — | — | — |

### User Handbook

| Ref | File | Summary | Tags | Deps | Refs | Attachments |
|-----|------|---------|------|------|------|-------------|

| doc00.07.00 | `07-user-handbook/00-index.md` |  |  | — | — | — |

## 01-product — Product

| Ref | File | Summary | Tags | Deps | Refs | Attachments |
|-----|------|---------|------|------|------|-------------|

| doc01.00 | `00-index.md` |  |  | — | — | — |
| doc01.01 | `01-research.md` | Use case, data sources, and static-computation approach for CitiBail (subway + Citi Bike bail-out routing) | research, data-sources, mta, citibike, gbfs | — | doc01.02 | — |
| doc01.02 | `02-implementation-plan.md` | Deliver the two train-selection paths, door-to-door comparison and web launch in independently testable slices. | planner, selection, routing, delivery | doc01.01, doc01.04 | doc01.03 | — |
| doc01.03 | `03-bus-handoff.md` | Independent nyc-subwhere work package for a scheduled bus network and optional live overlay serving both apps. | bus, gtfs, worker, handoff | doc01.02 | — | — |
| doc01.04 | `04-rider-features.md` | Nested rider features, requirements for review and shared journey vocabulary. | features, requirements, map, drawer | — | doc01.02 | — |

## Tag Index

Quick lookup for file-path→doc mapping:

| Tag | Relevant Docs |
|-----|---------------|
| `bus` | doc01.03 |
| `citibike` | doc01.01 |
| `conventions` | doc00.03 |
| `data-sources` | doc01.01 |
| `delivery` | doc01.02 |
| `docs` | doc00.01, doc00.02, doc00.03, doc00.04, doc00.05, doc00.06 |
| `drawer` | doc01.04 |
| `drift` | doc00.06 |
| `facts` | doc00.05 |
| `features` | doc01.04 |
| `gbfs` | doc01.01 |
| `glossary` | doc00.04, doc00.05 |
| `gtfs` | doc01.03 |
| `handoff` | doc01.03 |
| `maintenance` | doc00.02, doc00.06 |
| `map` | doc01.04 |
| `meta` | doc00.01 |
| `mta` | doc01.01 |
| `naming` | doc00.05 |
| `philosophy` | doc00.02 |
| `plain-language` | doc00.04 |
| `planner` | doc01.02 |
| `requirements` | doc01.04 |
| `research` | doc01.01 |
| `routing` | doc01.02 |
| `selection` | doc01.02 |
| `style` | doc00.04, doc00.06 |
| `subtypes` | doc00.05 |
| `theory` | doc00.01 |
| `vocabulary` | doc00.04, doc00.05 |
| `worker` | doc01.03 |
