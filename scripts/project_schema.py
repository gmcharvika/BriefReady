"""Generate the portable project format and browser types from the API models."""
import json
from pathlib import Path
import sys
from typing import Literal

from pydantic import BaseModel, Field

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))
from briefready.preprocess import CLASS_NAMES
from briefready.schemas import (
    BriefResponse, ClarificationQuestion, ConfirmedAnswer, GapIssue, ItemId, RequestMode,
    RequirementCategory, ResponseMode, VerifiedRequirement,
)


class DiscoveryAnswer(BaseModel):
    selected: list[str] = Field(max_length=6)
    custom: str = Field(max_length=600)


class DiscoveryAnswers(BaseModel):
    kind: DiscoveryAnswer
    purpose: DiscoveryAnswer
    users: DiscoveryAnswer
    features: DiscoveryAnswer
    platforms: DiscoveryAnswer
    design: DiscoveryAnswer
    performance: DiscoveryAnswer
    security: DiscoveryAnswer
    operations: DiscoveryAnswer
    constraints: DiscoveryAnswer
    additional: DiscoveryAnswer


class DiscoveryEdit(BaseModel):
    generated: str = Field(max_length=12000)
    text: str = Field(max_length=12000)


class Discovery(BaseModel):
    active: bool
    step: int
    answers: DiscoveryAnswers
    edit: DiscoveryEdit | None


class DocumentSource(BaseModel):
    filename: str = Field(min_length=1, max_length=200)
    format: Literal["pdf", "docx", "txt"]
    size: int
    pages: int | None
    blankPages: list[int] = Field(max_length=25)
    original: str = Field(min_length=1, max_length=20000)


class DocumentPreview(BaseModel):
    source: DocumentSource
    text: str = Field(max_length=20000)


class DocumentDraft(BaseModel):
    active: bool
    preview: DocumentPreview | None


class DocumentIntake(BaseModel):
    method: Literal["document"]
    description: str = Field(min_length=10, max_length=12000)
    source: DocumentSource


class Intake(BaseModel):
    method: Literal["direct", "guided"]
    description: str = Field(min_length=10, max_length=12000)
    answers: DiscoveryAnswers | None


class Draft(BaseModel):
    name: str = Field(max_length=100)
    text: str = Field(max_length=12000)
    mode: RequestMode


class PendingCorrection(BaseModel):
    code: RequirementCategory
    reason: str = Field(max_length=500)


class Identity(BaseModel):
    uuid: str
    apiId: ItemId
    displayId: str
    review: Literal["pending", "reviewed", "approved"]


class RequirementVersion(BaseModel):
    uuid: str
    displayId: str
    requirement: VerifiedRequirement
    questions: list[ClarificationQuestion]
    gapIds: list[ItemId]


class Decision(BaseModel):
    uuid: str
    versionId: str
    state: Literal["pending", "reviewed", "approved"]


class Pin(BaseModel):
    uuid: str
    versionId: str


class Criterion(BaseModel):
    kind: Literal["criterion"]
    answerIds: list[str] = Field(max_length=100)
    condition: str = Field(min_length=1, max_length=2000)
    expected: str = Field(min_length=1, max_length=2000)
    threshold: str | None = Field(max_length=100)
    units: str | None = Field(max_length=100)


class TestCase(BaseModel):
    kind: Literal["test"]
    given: str = Field(min_length=1, max_length=2000)
    when: str = Field(min_length=1, max_length=2000)
    then: str = Field(min_length=1, max_length=2000)
    criteria: list[Pin] = Field(min_length=1, max_length=100)


class Relationship(BaseModel):
    kind: Literal["relationship"]
    relation: Literal["depends-on", "refines", "conflicts-with"]
    rationale: str = Field(min_length=1, max_length=1000)


class Impact(BaseModel):
    kind: Literal["impact"]
    operation: Literal["wording", "deletion", "preview"]
    proposed: str = Field(min_length=1, max_length=2000)
    rationale: str = Field(min_length=1, max_length=1000)
    baseline: str


class EntityEdit(BaseModel):
    uuid: str
    previous: str | None
    origin: Literal["user", "suggestion", "import"]
    requirements: list[Pin] = Field(min_length=1, max_length=100)
    content: Criterion | TestCase | Relationship | Impact


class EntityReview(BaseModel):
    uuid: str
    versionId: str
    state: Literal["pending", "reviewed", "approved", "rejected"]


class TestResult(BaseModel):
    uuid: str
    versionId: str
    outcome: Literal["passed", "failed", "blocked"]
    evidence: str = Field(min_length=1, max_length=2000)


class AppliedProposal(Pin):
    action: Literal["apply"]


class ProjectEvent(BaseModel):
    intake: Intake | DocumentIntake | None
    change: EntityEdit | EntityReview | TestResult | AppliedProposal | None
    id: str
    parentId: str | None
    at: str | None
    source: Literal["import", "analysis", "clarification", "correction", "review", "restore", "trace", "application"]
    reason: str = Field(min_length=1, max_length=1000)
    briefId: str = Field(min_length=1, max_length=64)
    mode: ResponseMode
    restoredFrom: str | None
    restoredUuid: str | None
    versions: list[RequirementVersion]
    decisions: list[Decision]
    answers: list[ConfirmedAnswer]
    generalQuestions: list[ClarificationQuestion]


class QualityDismissal(BaseModel):
    rule: Literal["vague", "target", "compound", "actor", "action", "duplicate", "conflict", "source", "criteria"]
    subject: Pin
    peer: Pin | None


class ReportSettings(BaseModel):
    title: str = Field(max_length=180)
    author: str = Field(max_length=120)
    version: str = Field(max_length=40)
    approvedOnly: bool
    sections: list[Literal["context", "functional", "quality", "criteria", "tests", "matrix", "answers", "corrections", "questions", "gaps", "history"]] = Field(min_length=1, max_length=11)


class Project(BaseModel):
    format: Literal["BriefReady Project"]
    schemaVersion: Literal[9]
    report: ReportSettings | None
    dismissals: list[QualityDismissal] = Field(max_length=10000)
    document: DocumentDraft | None
    discovery: Discovery | None
    projectId: str
    createdAt: str
    updatedAt: str
    name: str = Field(max_length=100)
    draft: Draft
    brief: BriefResponse | None
    initial: BriefResponse | None
    addedOriginals: list[VerifiedRequirement] = Field(max_length=100)
    identities: list[Identity] = Field(max_length=100)
    nextNumber: int
    resolvedGaps: list[GapIssue] = Field(max_length=10000)
    notes: dict[str, str | None]
    corrections: dict[str, PendingCorrection]
    headRevisionId: str | None
    history: list[ProjectEvent] = Field(max_length=20000)


def normalize(node):
    """Closed objects and complete serialized responses, including defaulted keys."""
    node.pop("title", None)
    node.pop("description", None)
    node.pop("default", None)
    if "properties" in node:
        node["additionalProperties"] = False
        node["required"] = list(node["properties"])
        for child in node["properties"].values():
            normalize(child)
    if "items" in node:
        node.setdefault("maxItems", 100)
        normalize(node["items"])
    if node.get("type") == "string":
        node.setdefault("maxLength", 12000)
    for child in node.get("anyOf", []):
        normalize(child)
    if isinstance(node.get("additionalProperties"), dict):
        node["maxProperties"] = 100
        normalize(node["additionalProperties"])


def ts(node):
    if "$ref" in node:
        return node["$ref"].split("/")[-1]
    if "const" in node:
        return json.dumps(node["const"])
    if "enum" in node:
        return " | ".join(map(json.dumps, node["enum"]))
    if "anyOf" in node:
        return " | ".join(map(ts, node["anyOf"]))
    if "items" in node:
        return f'Array<{ts(node["items"])}>'
    if "properties" in node:
        return "{\n" + "".join(f"  {k}: {ts(v)};\n" for k, v in node["properties"].items()) + "}"
    if node["type"] == "object":
        return f'Record<string, {ts(node["additionalProperties"])}>'
    return {"integer": "number", "boolean": "boolean", "string": "string", "null": "null"}[node["type"]]


if __name__ == "__main__":
    schema = Project.model_json_schema()
    definitions = schema["$defs"]
    for obj in [schema, *definitions.values()]:
        normalize(obj)
    definitions["BriefResponse"]["properties"]["requirements"]["minItems"] = 1
    definitions["BriefResponse"]["properties"]["original_description"]["minLength"] = 10
    definitions["BriefResponse"]["properties"]["brief_id"].update(minLength=1, maxLength=64)
    schema["properties"]["notes"]["additionalProperties"]["anyOf"][0]["maxLength"] = 2000
    types = "// Generated by scripts/project_schema.py. Do not edit.\n"
    for key, obj in [*definitions.items(), ("Project", schema)]:
        types += f"export type {key} = {ts(obj)};\n"
    types += "export const names = " + json.dumps(CLASS_NAMES, indent=2) + " as const;\n"
    for filename, content in [("project.schema.json", json.dumps(schema, indent=2) + "\n"),
                              ("projectTypes.ts", types)]:
        path = ROOT / "frontend/src" / filename
        if "--check" in sys.argv:
            if path.read_text(encoding="utf8") != content:
                raise SystemExit(f"Regenerate {filename}")
        else:
            path.write_text(content, encoding="utf8", newline="\n")
