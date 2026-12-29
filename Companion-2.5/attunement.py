"""Adapted from Hanamori companion-emergence, MIT. See NOTICE.md."""
import re, unicodedata
_WHITESPACE_RE = re.compile(r"\s+")


import hashlib
from dataclasses import dataclass, field

# All five categories shipped across alpha.1 → v0.0.28; the schema validates all of them now
# so future tasks don't have to expand the enum repeatedly. alpha.1 only emits tone + cadence.
_VALID_CATEGORIES = frozenset({
    "tone",
    "cadence",
    "topic_affinity",
    "response_shape",
    "relational",
})

_VALID_MATURITIES = frozenset({"immature", "forming", "known", "falsified"})


@dataclass(frozen=True)
class CurrentRead:
    ts: str
    source_turn_id: str
    tone_label: str
    tone_justification: str
    cadence_label: str
    cadence_justification: str
    mood_valence: float
    mood_intensity: float
    predicted_arc_shape: str
    schema_version: str


@dataclass(frozen=True)
class LearnedPattern:
    id: str
    category: str
    canonical_key: str
    description: str
    evidence_count: int
    maturity: str
    first_seen_at: str
    last_confirmed_at: str
    last_addressed_at: str | None
    crystallised_at: str | None
    falsified_at: str | None
    examples: list[str]
    schema_version: str

    def __post_init__(self) -> None:
        if self.category not in _VALID_CATEGORIES:
            raise ValueError(f"invalid category: {self.category}")
        if self.maturity not in _VALID_MATURITIES:
            raise ValueError(f"invalid maturity: {self.maturity}")


@dataclass(frozen=True)
class Evidence:
    quote: str        # VERBATIM substring of the named turn
    turn_id: str

    def __post_init__(self) -> None:
        if not self.quote:
            raise ValueError("evidence quote is required")
        if not self.turn_id:
            raise ValueError("evidence turn_id is required")


@dataclass(frozen=True)
class PatternCandidate:
    category: str
    canonical_key: str
    description: str
    evidence: list[Evidence]

    def __post_init__(self) -> None:
        if self.category not in _VALID_CATEGORIES:
            raise ValueError(f"invalid category: {self.category}")
        if not self.evidence:
            raise ValueError("at least one evidence entry is required")
        if self.category == "relational" and len(self.evidence) < 2:
            raise ValueError("relational patterns require >=2 evidence entries")


@dataclass(frozen=True)
class DetectorOutput:
    current_read: CurrentRead
    pattern_candidates: list[PatternCandidate]
    addressed_pattern_ids: list[str] = field(default_factory=list)
    rejection_notes: list[str] = field(default_factory=list)


@dataclass(frozen=True)
class BufferTurn:
    """Minimal buffer-turn view consumed by the grounding validator.

    Constructed from `active_conversations/*.jsonl` rows or buffer slices.
    """

    id: str
    content: str


def _normalise(text: str) -> str:
    """Normalise text for substring matching.

    Applies NFC (canonical composition) so precomposed and decomposed
    Unicode forms of the same string match. Uses casefold() rather than
    .lower() for correctness on a few edge cases (German ß).

    NFKD is intentionally NOT used — it folds compatibility forms
    (ligatures, superscripts, full-width digits) which would enable
    false-positive matches against text the user did not write. Dashes
    (-/–/—) and smart-quote variants are deliberately left distinct;
    folding them is out of scope for the spec's grounding gate.
    """
    return _WHITESPACE_RE.sub(" ", unicodedata.normalize("NFC", text)).strip().casefold()


def validate_grounded(
    candidate: PatternCandidate, buffer_slice: list[BufferTurn]
) -> bool:
    """Every Evidence quote must be a normalised-substring of its named turn.
    Relational additionally requires >=2 evidence entries. Load-bearing
    hallucination control; the strictest gate falls on the most inferential category.
    """
    if candidate.category == "relational" and len(candidate.evidence) < 2:
        return False
    if not candidate.evidence:
        return False
    by_id = {t.id: t for t in buffer_slice}
    for ev in candidate.evidence:
        turn = by_id.get(ev.turn_id)
        if turn is None or _normalise(ev.quote) not in _normalise(turn.content):
            return False
    return True

def _maturity_for_count(count: int) -> str:
    if count >= 10:
        return "known"
    if count >= 3:
        return "forming"
    return "immature"
