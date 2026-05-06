import json
import re
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional

from gemini_service import generate_text


EXECUTIVE_SUMMARY_TEMPLATE = {
    "overview": "",
    "meeting_sentiment": "neutral",
    "priority_level": "MEDIUM",
    "overall_risk": "MODERATE",
}

HIGHLIGHT_COLOR_MAP = {
    "DEADLINE": "red",
    "ACTION_ITEM": "blue",
    "DECISION": "green",
    "RISK": "yellow",
    "CLIENT_COMPLAINT": "darkred",
    "CRITICAL_ISSUE": "orange",
    "ESCALATION": "purple",
    "VALIDATION_ISSUE": "pink",
    "TECHNICAL_BLOCKER": "amber",
    "QUALITY_CONCERN": "cyan",
}

HIGHLIGHT_ICON_MAP = {
    "DEADLINE": "calendar-clock",
    "ACTION_ITEM": "check-square",
    "DECISION": "badge-check",
    "RISK": "alert-triangle",
    "CLIENT_COMPLAINT": "message-warning",
    "CRITICAL_ISSUE": "siren",
    "ESCALATION": "arrow-up-circle",
    "VALIDATION_ISSUE": "clipboard-x",
    "TECHNICAL_BLOCKER": "wrench",
    "QUALITY_CONCERN": "shield-alert",
    "PERFORMANCE_ISSUE": "gauge-alert",
    "MANAGEMENT_ALERT": "bell-ring",
    "FOLLOW_UP": "arrow-right-circle",
    "DELAYED_TASK": "clock-alert",
    "ANNOUNCEMENT": "megaphone",
    "NEXT_STEP": "list-checks",
    "TEAM_COORDINATION_PROBLEM": "users-round",
}

SECTION_SPECS = [
    ("deadlines", "DEADLINE"),
    ("action_items", "ACTION_ITEM"),
    ("decisions", "DECISION"),
    ("risks", "RISK"),
    ("client_complaints", "CLIENT_COMPLAINT"),
    ("critical_issues", "CRITICAL_ISSUE"),
    ("validation_issues", "VALIDATION_ISSUE"),
    ("technical_blockers", "TECHNICAL_BLOCKER"),
    ("delayed_tasks", "DELAYED_TASK"),
    ("follow_ups", "FOLLOW_UP"),
    ("escalations", "ESCALATION"),
    ("team_coordination_problems", "TEAM_COORDINATION_PROBLEM"),
    ("quality_concerns", "QUALITY_CONCERN"),
    ("performance_issues", "PERFORMANCE_ISSUE"),
    ("announcements", "ANNOUNCEMENT"),
    ("management_alerts", "MANAGEMENT_ALERT"),
    ("next_steps", "NEXT_STEP"),
]

SECTION_LABELS = {
    "deadlines": "Deadlines",
    "action_items": "Action Items",
    "decisions": "Decisions",
    "risks": "Risks",
    "client_complaints": "Client Complaints",
    "critical_issues": "Critical Issues",
    "validation_issues": "Validation Problems",
    "technical_blockers": "Technical Blockers",
    "delayed_tasks": "Delayed Tasks",
    "follow_ups": "Follow-up Tasks",
    "escalations": "Escalations",
    "team_coordination_problems": "Team Coordination Problems",
    "quality_concerns": "Quality Concerns",
    "performance_issues": "Performance Issues",
    "announcements": "Important Announcements",
    "management_alerts": "Management Alerts",
    "next_steps": "Recommended Next Steps",
}

OUTPUT_SECTION_KEYS = {
    "meeting_information",
    "executive_summary",
    "key_discussion_topics",
    "decisions_made",
    "action_items",
    "deadlines",
    "assigned_responsibilities",
    "risks",
    "critical_issues",
    "client_complaints",
    "technical_problems",
    "validation_issues",
    "delayed_tasks",
    "escalations",
    "team_coordination_problems",
    "quality_concerns",
    "performance_issues",
    "follow_up_tasks",
    "important_announcements",
    "recommendations",
    "management_alerts",
    "next_steps",
    "closing_summary",
}

SECTION_ALIASES = {
    "decisions_made": "decisions",
    "technical_problems": "technical_blockers",
    "follow_up_tasks": "follow_ups",
    "important_announcements": "announcements",
}

EMPTY_SECTIONS = {
    "deadlines": [],
    "action_items": [],
    "decisions": [],
    "risks": [],
    "client_complaints": [],
    "critical_issues": [],
    "validation_issues": [],
    "technical_blockers": [],
    "delayed_tasks": [],
    "follow_ups": [],
    "escalations": [],
    "team_coordination_problems": [],
    "quality_concerns": [],
    "performance_issues": [],
    "announcements": [],
    "management_alerts": [],
    "next_steps": [],
}

DEFAULT_HIGHLIGHT_COUNTS = {
    "deadlines": 0,
    "action_items": 0,
    "critical_issues": 0,
    "risks": 0,
    "complaints": 0,
    "escalations": 0,
}

MEETING_INFORMATION_TEMPLATE = {
    "meeting_title": "",
    "meeting_type": "status review",
    "meeting_objective": "",
    "meeting_date_time": "",
    "venue_platform": "",
    "participants": [],
    "agenda": [],
    "next_meeting_details": "",
    "meeting_closure": "",
    "overall_sentiment": "neutral",
    "overall_priority_level": "MEDIUM",
    "overall_risk_level": "MODERATE",
}


def _strip_html(text):
    t = text or ""
    t = re.sub(r"</?p[^>]*>", "\n", t, flags=re.IGNORECASE)
    t = re.sub(r"<br\s*/?>", "\n", t, flags=re.IGNORECASE)
    t = re.sub(r"<[^>]+>", "", t)
    t = re.sub(r"\n{3,}", "\n\n", t)
    return t.strip()


def _strip_markdown(text):
    t = text or ""
    t = t.replace("**", "")
    t = t.replace("__", "")
    t = t.replace("`", "")
    t = re.sub(r"^\s*\*\s+", "- ", t, flags=re.MULTILINE)
    t = re.sub(r"\n{3,}", "\n\n", t)
    return t.strip()


def _normalize_notes_text(text):
    t = _strip_html((text or "").strip())
    t = t.replace("__", "**")
    t = t.replace("`", "")
    t = re.sub(r"^\s*\*\s+", "- ", t, flags=re.MULTILINE)
    t = re.sub(r"\n{3,}", "\n\n", t)
    return t.strip()


def _strip_speaker_prefixes(text):
    lines = []
    for ln in (text or "").splitlines():
        stripped = re.sub(
            r"^(?:\[[^\]]+\]\s*)?(Person\s*\d+\s*:\s*)",
            "",
            ln.strip(),
            flags=re.IGNORECASE,
        )
        if stripped:
            lines.append(stripped)
    return "\n".join(lines).strip()


def _extract_speakers(text):
    speaker_pattern = re.compile(
        r"^(?:\[[^\]]+\]\s*)?(Person\s*\d+)\s*:",
        re.IGNORECASE | re.MULTILINE,
    )
    speakers = set()
    for match in speaker_pattern.finditer(text or ""):
        speakers.add(match.group(1).strip())
    return sorted(list(speakers))


def _meaningful(text):
    t = _strip_markdown(_strip_html((text or "").strip()))
    t = t.replace("-", "").replace("*", "").strip()
    return len(t) >= 3


def _looks_like_greeting(text: str) -> bool:
    t = str(text or "").strip().lower()
    if not t:
        return True
    greeting_starts = (
        "hello",
        "hi ",
        "hey",
        "good morning",
        "good afternoon",
        "good evening",
        "morning",
        "afternoon",
        "evening",
        "greetings",
        "welcome",
        "thank you",
        "thanks",
        "ok ",
        "okay ",
        "so ",
        "sir",
        "ma'am",
        "mam",
    )
    return any(t.startswith(prefix) for prefix in greeting_starts) or len(t) < 18


def _looks_like_meta_instruction(text: str) -> bool:
    t = str(text or "").strip().lower()
    if not t:
        return False
    meta_markers = (
        "provide sections",
        "add sections",
        "include sections",
        "in the ui",
        "in ui",
        "dashboard",
        "frontend",
        "generate mom",
        "minutes of meeting",
        "mom",
        "output format",
        "json",
        "return json",
        "give me",
        "pls",
        "please",
    )
    return any(marker in t for marker in meta_markers)


def _is_good_topic_candidate(text: str) -> bool:
    t = str(text or "").strip()
    if not t:
        return False
    if _looks_like_greeting(t) or _looks_like_meta_instruction(t):
        return False
    # Avoid ultra-short fragments and trailing cutoffs
    if len(t) < 22:
        return False
    if t.endswith("...") or t.endswith("dead") or t.endswith("till now before the friday dead"):
        return False
    return True


def _fallback_summary(transcript):
    t = (transcript or "").strip()
    if not t:
        return ""
    one_line = " ".join([line.strip() for line in t.splitlines() if line.strip()])
    return one_line[:500]


def _extract_json_payload(text):
    raw = (text or "").strip()
    if not raw:
        return {}

    fenced = re.search(r"```(?:json)?\s*(\{.*\})\s*```", raw, flags=re.DOTALL | re.IGNORECASE)
    candidate = fenced.group(1).strip() if fenced else raw

    try:
        return json.loads(candidate)
    except Exception:
        pass

    start = raw.find("{")
    end = raw.rfind("}")
    if start != -1 and end != -1 and end > start:
        try:
            return json.loads(raw[start : end + 1])
        except Exception:
            return {}

    return {}


def _normalize_string_list(values):
    if not isinstance(values, list):
        return []
    output = []
    seen = set()
    for value in values:
        if isinstance(value, dict):
            item = str(value.get("title") or value.get("description") or "").strip()
        else:
            item = str(value or "").strip()
        if not item:
            continue
        key = item.lower()
        if key in seen:
            continue
        seen.add(key)
        output.append(item)
    return output


def _normalize_selected_sections(note_sections):
    selected = set()
    for item in note_sections or []:
        key = str(item or "").strip()
        if not key:
            continue
        normalized = SECTION_ALIASES.get(key, key)
        if normalized in EMPTY_SECTIONS:
            selected.add(normalized)
    return selected


def _normalize_string_value_list(values):
    if not isinstance(values, list):
        return []
    output = []
    seen = set()
    for value in values:
        text = str(value or "").strip()
        if not text:
            continue
        key = text.lower()
        if key in seen:
            continue
        seen.add(key)
        output.append(text)
    return output


def _extract_entries(transcript):
    entries = []
    current_speaker = "unknown"
    current_timestamp = "unknown"
    pattern = re.compile(
        r"^\s*(?:\[(?P<ts>[^\]]+)\]\s*)?(?P<speaker>Person\s*\d+)\s*:\s*(?P<text>.+?)\s*$",
        re.IGNORECASE,
    )
    for raw_line in (transcript or "").splitlines():
        line = raw_line.strip()
        if not line:
            continue
        match = pattern.match(line)
        if match:
            current_speaker = str(match.group("speaker") or "unknown").strip()
            current_timestamp = str(match.group("ts") or "unknown").strip()
            text = str(match.group("text") or "").strip()
        else:
            text = line
        if text:
            entries.append(
                {
                    "speaker": current_speaker,
                    "timestamp": current_timestamp,
                    "text": text,
                }
            )
    return entries


def _find_entry_context(transcript, needle):
    entries = _extract_entries(transcript)
    phrase = str(needle or "").strip().lower()
    if not phrase:
        return {"speaker": "unknown", "timestamp": "unknown"}
    for entry in entries:
        if phrase in entry["text"].lower():
            return {"speaker": entry["speaker"], "timestamp": entry["timestamp"]}
    return {"speaker": entries[0]["speaker"], "timestamp": entries[0]["timestamp"]} if entries else {"speaker": "unknown", "timestamp": "unknown"}


def _extract_dates_mentioned(text):
    dates = []
    date_patterns = [
        re.compile(r"\b(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})\b"),
        re.compile(r"\b((?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2}(?:st|nd|rd|th)?,?\s*\d{0,4})\b", re.IGNORECASE),
        re.compile(r"\b(next\s+(?:week|month|monday|tuesday|wednesday|thursday|friday|saturday|sunday))\b", re.IGNORECASE),
        re.compile(r"\b(tomorrow|today|end\s+of\s+(?:week|month|quarter|year))\b", re.IGNORECASE),
    ]
    for pattern in date_patterns:
        matches = pattern.findall(text or "")
        dates.extend(matches)
    return list(dict.fromkeys(item for item in dates if item))[:12]


def _analyze_sentiment(text):
    positive_words = [
        "great", "excellent", "good", "progress", "success", "approved", "positive",
        "thank", "thanks", "appreciate", "pleased", "confident",
    ]
    negative_words = [
        "problem", "issue", "concern", "delay", "failed", "failure", "risk",
        "challenge", "blocked", "worried", "disappointed", "frustrated", "complaint",
    ]
    text_lower = (text or "").lower()
    pos_count = sum(1 for word in positive_words if word in text_lower)
    neg_count = sum(1 for word in negative_words if word in text_lower)
    if pos_count > neg_count + 1:
        return "positive", 70
    if neg_count > pos_count + 1:
        return "negative", 35
    return "neutral", 50


def _safe_severity(value, fallback="medium"):
    normalized = str(value or "").strip().lower()
    mapping = {
        "critical": "CRITICAL",
        "high": "MAJOR",
        "major": "MAJOR",
        "medium": "MINOR",
        "minor": "MINOR",
        "low": "MINOR",
    }
    if normalized in mapping:
        return mapping[normalized]
    return fallback


def _safe_importance(value, fallback="medium"):
    normalized = str(value or "").strip().lower()
    mapping = {
        "critical": "HIGH",
        "high": "HIGH",
        "medium": "MEDIUM",
        "low": "LOW",
    }
    if normalized in mapping:
        return mapping[normalized]
    return fallback


def _default_color(category):
    return HIGHLIGHT_COLOR_MAP.get(category, "slate")


def _default_icon(category):
    return HIGHLIGHT_ICON_MAP.get(category, "info")


def _normalize_intelligence_item(item, category, transcript, fallback_title):
    if isinstance(item, str):
        item = {"description": item}
    if not isinstance(item, dict):
        item = {}

    description = str(item.get("description") or item.get("text") or item.get("decision") or item.get("task") or item.get("title") or "").strip()
    title = str(item.get("title") or description[:90]).strip() or fallback_title
    context = _find_entry_context(transcript, description or title)
    normalized = {
        "title": title,
        "category": str(item.get("category") or category).strip().upper(),
        "description": description,
        "speaker": str(item.get("speaker") or context["speaker"] or "unknown").strip() or "unknown",
        "timestamp": str(item.get("timestamp") or context["timestamp"] or "unknown").strip() or "unknown",
        "importance": _safe_importance(item.get("importance"), "HIGH" if category in {"CRITICAL_ISSUE", "ESCALATION"} else "MEDIUM"),
        "severity": _safe_severity(item.get("severity"), "CRITICAL" if category in {"CRITICAL_ISSUE", "ESCALATION"} else "MAJOR"),
        "recommended_action": str(item.get("recommended_action") or item.get("action") or "Review and assign an owner.").strip(),
        "frontend_color": str(item.get("frontend_color") or _default_color(category)).strip(),
        "frontend_icon": str(item.get("frontend_icon") or _default_icon(category)).strip(),
    }
    owner = str(item.get("owner") or "").strip()
    deadline = str(item.get("deadline") or item.get("due_date") or "").strip()
    if owner:
        normalized["owner"] = owner
    if deadline:
        normalized["deadline"] = deadline
    return normalized if normalized["description"] else None


def _normalize_section_items(payload, key, category, transcript):
    items = payload.get(key, [])
    if not isinstance(items, list):
        return []

    normalized = []
    seen = set()
    for item in items:
        record = _normalize_intelligence_item(item, category, transcript, SECTION_LABELS.get(key, category.title()))
        if not record:
            continue
        dedupe_key = (
            record["category"],
            record["title"].lower(),
            record["timestamp"].lower(),
            record["speaker"].lower(),
        )
        if dedupe_key in seen:
            continue
        seen.add(dedupe_key)
        normalized.append(record)
    return normalized


def _normalize_topic_items(values, transcript):
    if not isinstance(values, list):
        return []
    topics = []
    seen = set()
    for item in values:
        if isinstance(item, str):
            if not _is_good_topic_candidate(item):
                continue
            context = _find_entry_context(transcript, item)
            record = {
                "title": item[:90].strip(),
                "short_summary": item.strip(),
                "importance_level": "MEDIUM",
                "speakers_involved": [context["speaker"]] if context["speaker"] != "unknown" else [],
            }
        elif isinstance(item, dict):
            title = str(item.get("title") or item.get("topic") or item.get("short_summary") or item.get("summary") or "").strip()
            summary = str(item.get("short_summary") or item.get("summary") or item.get("description") or title).strip()
            if title and not _is_good_topic_candidate(title):
                continue
            if summary and not _is_good_topic_candidate(summary) and not title:
                continue
            speakers = item.get("speakers_involved") or item.get("speakers") or []
            if isinstance(speakers, str):
                speakers = [speakers]
            speakers = [str(s).strip() for s in speakers if str(s).strip()]
            if not speakers and summary:
                context = _find_entry_context(transcript, summary)
                if context["speaker"] != "unknown":
                    speakers = [context["speaker"]]
            record = {
                "title": title or summary[:90],
                "short_summary": summary,
                "importance_level": str(item.get("importance_level") or item.get("importance") or "MEDIUM").strip().upper(),
                "speakers_involved": speakers,
            }
        else:
            continue
        key = record["title"].lower()
        if not record["title"] or key in seen:
            continue
        seen.add(key)
        topics.append(record)
    return topics


def _normalize_highlights(items, transcript):
    if not isinstance(items, list):
        return []
    normalized = []
    seen = set()
    for item in items:
        if isinstance(item, dict) and "type" in item and "category" not in item:
            item = {
                "title": str(item.get("text") or "").strip(),
                "description": str(item.get("text") or "").strip(),
                "category": str(item.get("type") or "").strip().upper(),
            }
        category = str(item.get("category") or "ACTION_ITEM").upper() if isinstance(item, dict) else "ACTION_ITEM"
        record = _normalize_intelligence_item(item, category, transcript, "Highlight")
        if not record:
            continue
        key = (record["category"], record["title"].lower(), record["timestamp"].lower())
        if key in seen:
            continue
        seen.add(key)
        normalized.append(record)
    return normalized


def _build_highlight_counts(sections):
    return {
        "deadlines": len(sections.get("deadlines", [])),
        "action_items": len(sections.get("action_items", [])),
        "critical_issues": len(sections.get("critical_issues", [])),
        "risks": len(sections.get("risks", [])),
        "complaints": len(sections.get("client_complaints", [])),
        "escalations": len(sections.get("escalations", [])),
    }


def _build_fallback_topic_list(transcript, sections):
    topics = _normalize_string_list(sections.get("key_topics", []))
    if topics:
        return [t for t in topics if not _looks_like_greeting(t)][:8]
    entries = _extract_entries(transcript)
    candidates = []
    for entry in entries[:8]:
        text = entry["text"].strip()
        if _looks_like_greeting(text):
            continue
        candidates.append(text[:110].rstrip(".,:;"))
    return list(dict.fromkeys(candidates))[:8]


def _shorten(text: str, limit: int) -> str:
    t = " ".join(str(text or "").split())
    return t[:limit].rstrip(" ,.;:-")


def _build_contextual_overview(executive_summary, key_topics, sections):
    # Produce a concrete 2-4 sentence overview without generic filler.
    key_topics = [t for t in (key_topics or []) if _is_good_topic_candidate(t)]
    action_items = sections.get("action_items", []) if isinstance(sections, dict) else []
    deadlines = sections.get("deadlines", []) if isinstance(sections, dict) else []
    risks = sections.get("risks", []) if isinstance(sections, dict) else []
    critical_issues = sections.get("critical_issues", []) if isinstance(sections, dict) else []
    technical = sections.get("technical_blockers", []) if isinstance(sections, dict) else []

    topic_phrase = ""
    if key_topics:
        topic_phrase = f"Discussion covered {', '.join(_shorten(t, 60) for t in key_topics[:3])}."

    top_actions = []
    for item in action_items[:3]:
        title = str(item.get("title") or item.get("description") or "").strip()
        owner = str(item.get("owner") or "").strip()
        deadline = str(item.get("deadline") or "").strip()
        if not title:
            continue
        line = _shorten(title, 90)
        if owner:
            line = f"{line} (Owner: {owner})"
        if deadline:
            line = f"{line} (Due: {deadline})"
        top_actions.append(line)

    deadline_text = ""
    for item in deadlines[:2]:
        dt = str(item.get("deadline") or item.get("date") or item.get("timestamp") or "").strip()
        desc = str(item.get("title") or item.get("description") or "").strip()
        if dt or desc:
            deadline_text = f"A key timeline mentioned was {_shorten(desc or 'a deadline', 70)}{(' (' + dt + ')') if dt else ''}."
            break

    blockers = []
    for item in (critical_issues + technical + risks)[:3]:
        title = str(item.get("title") or item.get("description") or "").strip()
        if title:
            blockers.append(_shorten(title, 90))
    blocker_text = f"Open risks/blockers include: {', '.join(blockers[:3])}." if blockers else ""

    action_text = ""
    if action_items:
        action_text = f"{len(action_items)} action item(s) were identified; top follow-ups are listed in Action Items."

    parts = [p for p in (topic_phrase, deadline_text, blocker_text, action_text) if _meaningful(p)]
    if not parts:
        return str((executive_summary or {}).get("overview") or "").strip()
    return " ".join(parts[:4]).strip()


def _sanitize_overview_text(text: str, *, action_items_len: int = 0) -> str:
    t = " ".join(str(text or "").split()).strip()
    if not t:
        return ""

    # Remove common filler/openers that lead to transcript-echo summaries.
    lowered = t.lower()
    for bad_prefix in ("the meeting focused on ", "meeting focused on ", "the meeting covered ", "discussion centered on "):
        if lowered.startswith(bad_prefix):
            t = t[len(bad_prefix) :].strip()
            lowered = t.lower()

    # Strip embedded greeting/meta fragments.
    fragments = [frag.strip(" ,.;:-") for frag in t.split(",")]
    kept = []
    for frag in fragments:
        if not frag:
            continue
        if _looks_like_greeting(frag) or _looks_like_meta_instruction(frag):
            continue
        kept.append(frag)
    t = ", ".join(kept).strip() if kept else t

    # If the model mentions a count, ensure it matches or remove the count phrase.
    # We avoid regex import churn by using a conservative substring removal.
    if "action item" in lowered and any(ch.isdigit() for ch in lowered):
        if action_items_len > 0:
            if f"{action_items_len} action item" not in lowered and f"{action_items_len} action items" not in lowered:
                # Remove the entire "X action item(s) ..." sentence if present.
                sentences = [s.strip() for s in t.split(".") if s.strip()]
                sentences = [s for s in sentences if "action item" not in s.lower()]
                t = ". ".join(sentences).strip()
        else:
            sentences = [s.strip() for s in t.split(".") if s.strip()]
            sentences = [s for s in sentences if "action item" not in s.lower()]
            t = ". ".join(sentences).strip()

    return t.strip()


def _build_heuristic_sections(transcript):
    text = transcript or ""
    entries = _extract_entries(text)
    sections = {key: [] for key in EMPTY_SECTIONS}

    keyword_specs = [
        ("deadlines", ["deadline", "due", "by friday", "by monday", "tomorrow", "next week", "end of"]),
        ("action_items", ["will", "need to", "should", "follow up", "send", "share", "prepare", "complete"]),
        ("decisions", ["decided", "agreed", "approved", "confirmed", "finalized"]),
        ("risks", ["risk", "at risk", "concern", "dependency", "blocked", "issue"]),
        ("client_complaints", ["client complained", "customer complained", "frustrated", "unhappy", "escalated from client", "complaint"]),
        ("critical_issues", ["critical", "severe", "major issue", "production down", "outage"]),
        ("validation_issues", ["validation failed", "validation issue", "qa failed", "test failed", "rejected"]),
        ("technical_blockers", ["blocked", "blocker", "deployment issue", "bug", "error", "server issue", "integration issue"]),
        ("delayed_tasks", ["delayed", "pushed", "slipped", "not completed", "missed"]),
        ("follow_ups", ["follow up", "circle back", "check again", "reconnect"]),
        ("escalations", ["escalate", "escalation", "raise with management", "raise with leadership"]),
        ("team_coordination_problems", ["handoff", "miscommunication", "coordination", "dependency between teams"]),
        ("quality_concerns", ["quality", "defect", "buggy", "accuracy", "readability", "incorrect"]),
        ("performance_issues", ["slow", "latency", "performance", "timeout"]),
        ("announcements", ["announce", "announcement", "fyi", "for everyone"]),
        ("management_alerts", ["leadership", "management", "executive", "director", "vp"]),
        ("next_steps", ["next step", "going forward", "plan is", "we will next"]),
    ]

    for entry in entries:
        text_lower = entry["text"].lower()
        for key, keywords in keyword_specs:
            if any(keyword in text_lower for keyword in keywords):
                sections[key].append(
                    {
                        "title": entry["text"][:90].rstrip(".,:;"),
                        "description": entry["text"],
                        "speaker": entry["speaker"],
                        "timestamp": entry["timestamp"],
                        "recommended_action": "Review in the next planning cycle.",
                    }
                )

    if not sections["deadlines"]:
        for item in _extract_dates_mentioned(text):
            context = _find_entry_context(text, item)
            sections["deadlines"].append(
                {
                    "title": f"Deadline reference: {item}",
                    "description": f"Timeline mentioned in the meeting: {item}",
                    "speaker": context["speaker"],
                    "timestamp": context["timestamp"],
                    "recommended_action": "Confirm the owner and due date in the tracker.",
                    "severity": "MINOR",
                    "importance": "MEDIUM",
                }
            )
    return sections


def _merge_sections(primary, secondary, transcript):
    merged = {}
    for key, category in SECTION_SPECS:
        combined = []
        combined.extend(_normalize_section_items(primary, key, category, transcript))
        combined.extend(_normalize_section_items(secondary, key, category, transcript))
        deduped = []
        seen = set()
        for item in combined:
            item_key = (item["category"], item["title"].lower(), item["timestamp"].lower())
            if item_key in seen:
                continue
            seen.add(item_key)
            deduped.append(item)
        merged[key] = deduped
    return merged


def _derive_highlights_from_sections(sections):
    ordered_keys = [
        "critical_issues",
        "escalations",
        "client_complaints",
        "risks",
        "technical_blockers",
        "validation_issues",
        "quality_concerns",
        "deadlines",
        "action_items",
        "decisions",
    ]
    highlights = []
    seen = set()
    for key in ordered_keys:
        for item in sections.get(key, [])[:6]:
            dedupe_key = (item["category"], item["title"].lower(), item["timestamp"].lower())
            if dedupe_key in seen:
                continue
            seen.add(dedupe_key)
            highlights.append(item)
    return highlights[:24]


def _format_item_lines(items, prefix):
    lines = []
    for item in items:
        speaker = item.get("speaker", "unknown")
        timestamp = item.get("timestamp", "unknown")
        desc = item.get("description", "")
        lines.append(f"- {prefix}: {desc} [{speaker} | {timestamp}]")
    return lines


def _build_legacy_minutes(executive_summary, key_topics, sections):
    chunks = []
    overview = str((executive_summary or {}).get("overview") or "").strip()
    if overview:
        chunks.append("Executive Summary:")
        chunks.append(overview)
        chunks.append("")

    if key_topics:
        chunks.append("Key Discussion Topics:")
        chunks.extend(f"- {item}" for item in key_topics[:10])
        chunks.append("")

    for key in ["decisions", "action_items", "deadlines", "risks", "critical_issues", "escalations", "next_steps"]:
        items = sections.get(key, [])
        if not items:
            continue
        chunks.append(f"{SECTION_LABELS[key]}:")
        chunks.extend(_format_item_lines(items[:8], SECTION_LABELS[key][:-1] if SECTION_LABELS[key].endswith("s") else SECTION_LABELS[key]))
        chunks.append("")

    return "\n".join(line for line in chunks if line is not None).strip() or "Not generated"


def _build_legacy_key_points(key_topics, highlights):
    if key_topics:
        return "\n".join(f"- {item}" for item in key_topics[:10])
    if highlights:
        return "\n".join(f"- {item['title']}" for item in highlights[:10])
    return "- None"


def _build_legacy_action_items(items):
    if not items:
        return "- None", []
    parsed = []
    lines = []
    for item in items:
        owner = str(item.get("owner") or item.get("speaker") or "unknown").strip() or "unknown"
        due_date = str(item.get("deadline") or item.get("timestamp") or "none").strip() or "none"
        action = str(item.get("description") or item.get("title") or "").strip()
        parsed_item = {
            "task": action,
            "owner": owner,
            "deadline": due_date,
            "priority": str(item.get("importance") or "Medium").title(),
            "action": action,
            "due_date": due_date,
        }
        parsed.append(parsed_item)
        lines.append(f"- {owner}: {action} (Due: {due_date})")
    return "\n".join(lines), parsed


def _build_legacy_decisions(items):
    if not items:
        return "- None", []
    parsed = []
    lines = []
    for item in items:
        decision = str(item.get("description") or item.get("title") or "").strip()
        lines.append(f"- {decision}")
        parsed.append(
            {
                "decision": decision,
                "approved": True,
                "participants": [item["speaker"]] if item.get("speaker") and item.get("speaker") != "unknown" else [],
            }
        )
    return "\n".join(lines), parsed


def _build_important_highlights(highlights):
    simplified = []
    for item in highlights[:18]:
        category = str(item.get("category") or "").strip().lower()
        simplified.append(
            {
                "text": str(item.get("title") or item.get("description") or "").strip(),
                "type": category,
            }
        )
    return simplified


def _filter_selected_sections(sections, selected_sections):
    if not selected_sections:
        return sections
    return {
        key: (value if key in selected_sections else [])
        for key, value in sections.items()
    }


def _build_meeting_information(payload, executive_summary, key_topics, domain_mode):
    result = dict(MEETING_INFORMATION_TEMPLATE)
    transcript = str(payload.get("_transcript") or "").strip()
    if isinstance(payload.get("meeting_information"), dict):
        raw = payload.get("meeting_information") or {}
        result.update(
            {
                "meeting_title": str(raw.get("meeting_title") or raw.get("title") or "").strip(),
                "meeting_type": str(raw.get("meeting_type") or raw.get("type") or result["meeting_type"]).strip(),
                "meeting_objective": str(raw.get("meeting_objective") or raw.get("objective") or "").strip(),
                "meeting_date_time": str(raw.get("meeting_date_time") or raw.get("date_time") or raw.get("meeting_datetime") or "").strip(),
                "venue_platform": str(raw.get("venue_platform") or raw.get("venue") or raw.get("platform") or "").strip(),
                "next_meeting_details": str(raw.get("next_meeting_details") or raw.get("next_meeting") or "").strip(),
                "meeting_closure": str(raw.get("meeting_closure") or raw.get("closure") or "").strip(),
                "overall_sentiment": str(raw.get("overall_sentiment") or executive_summary.get("meeting_sentiment") or "neutral").strip(),
                "overall_priority_level": str(raw.get("overall_priority_level") or executive_summary.get("priority_level") or "MEDIUM").strip().upper(),
                "overall_risk_level": str(raw.get("overall_risk_level") or executive_summary.get("overall_risk") or "MODERATE").strip().upper(),
            }
        )
        result["participants"] = _normalize_string_value_list(raw.get("participants"))
        result["agenda"] = _normalize_string_value_list(raw.get("agenda"))

    cleaned_topics = [t for t in (key_topics or []) if _is_good_topic_candidate(t)]
    if not result["meeting_objective"]:
        if cleaned_topics:
            result["meeting_objective"] = f"Review and align on {', '.join(cleaned_topics[:3])}."
        else:
            result["meeting_objective"] = "Review current project status, issues, and required follow-up actions."
    if not result["meeting_type"]:
        result["meeting_type"] = str(domain_mode or "meeting").strip().replace("_", " ")
    if not result["participants"] and transcript:
        result["participants"] = _extract_speakers(transcript)
    if not result["agenda"]:
        result["agenda"] = cleaned_topics[:6]
    return result


def _build_assigned_responsibilities(action_items):
    responsibilities = []
    seen = set()
    for item in action_items:
        owner = str(item.get("owner") or item.get("speaker") or "unknown").strip() or "unknown"
        title = str(item.get("title") or item.get("description") or "").strip()
        if not title:
            continue
        key = (owner.lower(), title.lower())
        if key in seen:
            continue
        seen.add(key)
        responsibilities.append(
            {
                "owner": owner,
                "responsibility": title,
                "deadline": str(item.get("deadline") or item.get("timestamp") or "unknown").strip() or "unknown",
                "priority": str(item.get("importance") or "MEDIUM").strip().upper(),
                "status": str(item.get("status") or "OPEN").strip().upper(),
            }
        )
    return responsibilities


def _build_recommendations(sections):
    recommendations = []
    if sections.get("technical_blockers"):
        recommendations.append("Stabilize the blocked technical path first and assign a single owner for resolution.")
    if sections.get("validation_issues"):
        recommendations.append("Run a focused validation pass and verify transcript quality before downstream decisions rely on it.")
    if sections.get("team_coordination_problems"):
        recommendations.append("Introduce clearer cross-team ownership and a shorter follow-up cadence for handoffs.")
    if sections.get("client_complaints") or sections.get("escalations"):
        recommendations.append("Prepare a proactive client communication update with recovery dates and accountability owners.")
    if sections.get("delayed_tasks") or sections.get("deadlines"):
        recommendations.append("Rebaseline deadlines and mark at-risk deliverables with explicit mitigation steps.")
    return list(dict.fromkeys(recommendations))


def _build_closing_summary(executive_summary, sections):
    parts = [str(executive_summary.get("overview") or "").strip()]
    if sections.get("action_items"):
        parts.append(f"{len(sections['action_items'])} actionable follow-ups were identified.")
    if sections.get("critical_issues") or sections.get("risks"):
        parts.append("Open risks and blockers require active monitoring.")
    if sections.get("escalations") or sections.get("client_complaints"):
        parts.append("Stakeholder communication should remain a priority.")
    return " ".join(part for part in parts if part).strip()


def _normalize_scope_sections(sections, note_scope):
    scope = (note_scope or "full").strip().lower()
    if scope == "summary_only":
        return {key: [] for key in EMPTY_SECTIONS}
    if scope == "decisions_only":
        return {
            key: (value if key == "decisions" else [])
            for key, value in sections.items()
        }
    if scope == "actions_only":
        allowed = {"action_items", "deadlines", "follow_ups", "next_steps", "delayed_tasks"}
        return {
            key: (value if key in allowed else [])
            for key, value in sections.items()
        }
    return sections


def _normalize_priority_level(summary_style, sections):
    if sections.get("critical_issues") or sections.get("escalations"):
        return "HIGH"
    if sections.get("risks") or sections.get("technical_blockers"):
        return "HIGH"
    if str(summary_style or "").strip().lower() == "executive":
        return "HIGH"
    return "MEDIUM"


def _normalize_overall_risk(sections):
    if sections.get("critical_issues") or len(sections.get("risks", [])) >= 3:
        return "HIGH"
    if sections.get("risks") or sections.get("technical_blockers") or sections.get("validation_issues"):
        return "MODERATE"
    return "LOW"


@dataclass
class EnhancedMinutesResult:
    meeting_information: Dict[str, str] = field(default_factory=lambda: dict(MEETING_INFORMATION_TEMPLATE))
    executive_summary: Dict[str, str] = field(default_factory=lambda: dict(EXECUTIVE_SUMMARY_TEMPLATE))
    key_topics: List[str] = field(default_factory=list)
    key_discussion_topics: List[Dict[str, Any]] = field(default_factory=list)
    highlight_counts: Dict[str, int] = field(default_factory=lambda: dict(DEFAULT_HIGHLIGHT_COUNTS))
    highlights: List[Dict[str, Any]] = field(default_factory=list)
    sections: Dict[str, List[Dict[str, Any]]] = field(default_factory=lambda: {key: [] for key in EMPTY_SECTIONS})
    assigned_responsibilities: List[Dict[str, Any]] = field(default_factory=list)
    recommendations: List[str] = field(default_factory=list)
    closing_summary: str = ""
    language: str = "en"
    meeting_summary: str = ""
    key_discussions: List[str] = field(default_factory=list)
    decisions_text: str = "- None"
    action_items_text: str = "- None"
    parsed_action_items: List[Dict[str, str]] = field(default_factory=list)
    parsed_decisions: List[Dict[str, Any]] = field(default_factory=list)
    important_highlights: List[Dict[str, str]] = field(default_factory=list)
    minutes: str = "Not generated"
    key_points: str = "- None"

    def to_dict(self):
        payload = {
            "meeting_information": self.meeting_information,
            "executive_summary": self.executive_summary,
            "key_topics": self.key_topics,
            "key_discussion_topics": self.key_discussion_topics,
            "highlight_counts": self.highlight_counts,
            "highlights": self.highlights,
            "highlight_items": self.highlights,
            "decisions_made": self.sections.get("decisions", []),
            "assigned_responsibilities": self.assigned_responsibilities,
            "technical_problems": self.sections.get("technical_blockers", []),
            "follow_up_tasks": self.sections.get("follow_ups", []),
            "important_announcements": self.sections.get("announcements", []),
            "recommendations": self.recommendations,
            "closing_summary": self.closing_summary,
            **self.sections,
            "meetingSummary": self.meeting_summary,
            "keyDiscussions": self.key_discussions,
            "minutes": self.minutes,
            "keyPoints": self.key_points,
            "decisionsText": self.decisions_text,
            "actionItemsText": self.action_items_text,
            "parsedActionItems": self.parsed_action_items,
            "parsedDecisions": self.parsed_decisions,
            "importantHighlights": self.important_highlights,
            "deadlines": self.sections.get("deadlines", []),
            "actionItems": self.parsed_action_items,
            "decisions": self.parsed_decisions,
            "language": self.language,
        }
        return payload


class MinutesOfMeetingAgent:
    def generate_minutes(self, corrected_transcript, summary_style="concise", domain_mode="meeting", source_language="en", note_scope="full", note_sections=None):
        labeled_transcript = _strip_markdown(_strip_html((corrected_transcript or "").strip()))
        transcript = _strip_markdown(_strip_speaker_prefixes(_strip_html((corrected_transcript or "").strip())))
        if not labeled_transcript.strip():
            return EnhancedMinutesResult()

        style_guidance = {
            "concise": "Keep the executive summary compact, but still extract many structured insights.",
            "detailed": "Provide comprehensive extraction with fuller descriptions for each category.",
            "actions_only": "Prioritize operational follow-up details, deadlines, blockers, and ownership.",
            "executive": "Use crisp executive language while still extracting full structured intelligence.",
        }.get((summary_style or "concise").strip().lower(), "Produce clear enterprise-grade structured notes.")

        domain_guidance = {
            "meeting": "Treat the conversation as a professional meeting.",
            "lecture": "Treat the conversation as a structured presentation and capture commitments and questions.",
            "interview": "Treat the conversation as an interview and preserve important commitments, concerns, and decisions.",
            "discussion": "Treat the conversation as a collaborative working session.",
        }.get((domain_mode or "meeting").strip().lower(), "Treat the conversation as a spoken transcript.")

        language_guidance = (
            "The transcript is in Hindi and may include English code-mixing. Extract issues, decisions, complaints, and deadlines accurately in Hindi context."
            if (source_language or "en").strip().lower() == "hi"
            else f"The transcript is in {(source_language or 'its original language').strip()}."
        )
        scope_guidance = {
            "full": "Generate the full meeting-intelligence structure.",
            "summary_only": "Keep only executive summary and key topics. Leave all other arrays empty.",
            "decisions_only": "Focus on final decisions and keep other arrays empty unless required to explain them.",
            "actions_only": "Focus on action items, deadlines, delayed tasks, blockers, follow-ups, and next steps.",
        }.get((note_scope or "full").strip().lower(), "Generate the full meeting-intelligence structure.")
        selected_sections = _normalize_selected_sections(note_sections)
        section_guidance = (
            f"Generate these sections in the highest detail: {', '.join(sorted(selected_sections))}."
            if selected_sections
            else "Generate all meeting intelligence sections in detail."
        )

        prompt = f"""
You are an advanced AI-powered Enterprise Meeting Intelligence and Minutes of Meeting (MoM) Generation System.

Your task is to generate PROFESSIONAL, DETAILED, STRUCTURED, and DASHBOARD-READY Minutes of Meeting (MoM) data from the provided CORRECTED TRANSCRIPT.

IMPORTANT:
- The input transcript is already corrected/refined.
- NEVER use raw ASR transcript for MoM generation.
- Preserve speaker references and timestamps if available.
- The output will be rendered inside an interactive dashboard UI.
- DO NOT generate a short 2-3 line summary.
- DO NOT generate a plain paragraph document.
- Generate structured, categorized, frontend-ready meeting intelligence.

PRIMARY OBJECTIVE:
Analyze the corrected transcript deeply and extract important discussions, action items, deadlines, decisions, risks, complaints, technical blockers, validation issues, delayed tasks, escalations, follow-ups, management alerts, and accountability references.

INTELLIGENCE RULES:
- Return STRICT JSON only.
- Do not return markdown.
- Do not return explanations.
- Generate many categorized insights when the meeting supports them.
- Intelligently infer hidden operational insights such as delayed task, delivery risk, escalation risk, and project instability when the transcript implies them.
- If the transcript says a client is unhappy, infer complaint and escalation risk when supported by context.
- If a section has no evidence, return an empty array.
- Every extracted item must contain title, category, description, speaker, timestamp, importance, severity, recommended_action, frontend_color, frontend_icon.
- Use importance values HIGH, MEDIUM, LOW.
- Use severity values CRITICAL, MAJOR, MINOR.
- Infer meeting_title only when the transcript genuinely supports a clear meeting purpose. Do not invent a flashy title.
- Fill meeting_date_time, venue_platform, participants, agenda, next_meeting_details, and meeting_closure when the transcript supports them. Otherwise leave them empty.
- Your writing must be evidence-based and concrete:
  - Do NOT treat greetings or small talk (e.g. “Hello everyone…”) as discussion themes or meeting focus.
  - Do NOT copy transcript sentences into discussion themes. Themes must be short noun-phrases (5-10 words) like "Website UI alignment status" or "Friday delivery readiness".
  - Discussion points must be summarized. Do not output fragmented phrases (e.g. "works are still there") as standalone items.
  - Exclude meta-instructions like "and also provide sections" from all MoM content.
  - Executive summary overview must be 2-4 sentences, specific, and must mention actual topics, progress/state, and any stated deadlines/blockers when present.
  - Avoid vague filler like “X action items require follow-through” unless you also provide the actual action_items list (task + owner + deadline when present).
  - If you reference counts (e.g. number of action items), ensure it matches the actual array length you output.
- Work internally in TWO PASSES (do not output pass 1):
  - PASS 1 (internal): Extract a fact table: deliverables, statuses (done/in-progress/pending), blockers, deadlines/dates, owners/people, risks, and decisions. Discard greetings/small talk.
  - PASS 2 (output): Generate the JSON MoM ONLY from the extracted facts. Do not echo transcript sentences.
- Grounding requirements:
  - For every action item / decision / deadline / risk, include the best matching speaker and timestamp if present in the transcript; otherwise use "unknown"/"" (do not guess).
  - Do not invent names. Keep "Person N" labels if names are not present.
- Consistency requirements:
  - If you mention a count (e.g. "8 action items"), it MUST equal the length of the corresponding array in your JSON. If unsure, do not mention counts.
- {style_guidance}
- {domain_guidance}
- {language_guidance}
- {scope_guidance}
- {section_guidance}

MANDATORY MoM SECTIONS:
- meeting_information
- executive_summary
- key_discussion_topics
- decisions_made
- action_items
- deadlines
- assigned_responsibilities
- risks
- critical_issues
- client_complaints
- technical_problems
- validation_issues
- delayed_tasks
- escalations
- team_coordination_problems
- quality_concerns
- performance_issues
- follow_up_tasks
- important_announcements
- recommendations
- management_alerts
- next_steps
- closing_summary

STRICT OUTPUT FORMAT:
{{
  "meeting_information": {{
    "meeting_title": "string",
    "meeting_type": "string",
    "meeting_objective": "string",
    "meeting_date_time": "string",
    "venue_platform": "string",
    "participants": ["string"],
    "agenda": ["string"],
    "next_meeting_details": "string",
    "meeting_closure": "string",
    "overall_sentiment": "string",
    "overall_priority_level": "HIGH | MEDIUM | LOW",
    "overall_risk_level": "HIGH | MODERATE | LOW"
  }},
  "executive_summary": {{
    "overview": "string",
    "meeting_sentiment": "positive | neutral | negative | mixed",
    "priority_level": "HIGH | MEDIUM | LOW",
    "overall_risk": "HIGH | MODERATE | LOW"
  }},
  "key_discussion_topics": [
    {{
      "title": "string",
      "short_summary": "string",
      "importance_level": "HIGH | MEDIUM | LOW",
      "speakers_involved": ["string"]
    }}
  ],
  "decisions_made": [],
  "assigned_responsibilities": [],
  "technical_problems": [],
  "follow_up_tasks": [],
  "important_announcements": [],
  "recommendations": [],
  "management_alerts": [],
  "next_steps": [],
  "closing_summary": "string",
  "highlight_counts": {{
    "deadlines": 0,
    "action_items": 0,
    "critical_issues": 0,
    "risks": 0,
    "complaints": 0,
    "escalations": 0
  }},
  "highlight_items": [
    {{
      "title": "string",
      "category": "DEADLINE | ACTION_ITEM | DECISION | RISK | CLIENT_COMPLAINT | CRITICAL_ISSUE | ESCALATION | VALIDATION_ISSUE | TECHNICAL_BLOCKER | QUALITY_CONCERN | PERFORMANCE_ISSUE | MANAGEMENT_ALERT | FOLLOW_UP | DELAYED_TASK | ANNOUNCEMENT | NEXT_STEP | TEAM_COORDINATION_PROBLEM",
      "description": "string",
      "speaker": "string",
      "timestamp": "string",
      "importance": "HIGH | MEDIUM | LOW",
      "severity": "CRITICAL | MAJOR | MINOR",
      "recommended_action": "string",
      "frontend_color": "string",
      "frontend_icon": "string"
    }}
  ],
  "deadlines": [],
  "action_items": [],
  "decisions_made": [],
  "risks": [],
  "client_complaints": [],
  "critical_issues": [],
  "validation_issues": [],
  "technical_problems": [],
  "delayed_tasks": [],
  "follow_up_tasks": [],
  "escalations": [],
  "team_coordination_problems": [],
  "quality_concerns": [],
  "performance_issues": [],
  "important_announcements": []
}}

CORRECTED TRANSCRIPT:
{labeled_transcript}
""".strip()

        try:
            content = generate_text(
                prompt,
                system_instruction="You extract structured enterprise meeting intelligence and return valid JSON only.",
                temperature=0.1,
                max_output_tokens=8192,
            )
        except Exception as exc:
            print(f"Gemini minutes issue: {exc}")
            content = ""

        payload = _extract_json_payload(content)
        if payload and "highlight_items" in payload and "highlights" not in payload:
            payload["highlights"] = payload.get("highlight_items")
        if payload and "decisions_made" in payload and "decisions" not in payload:
            payload["decisions"] = payload.get("decisions_made")
        if payload and "technical_problems" in payload and "technical_blockers" not in payload:
            payload["technical_blockers"] = payload.get("technical_problems")
        if payload and "follow_up_tasks" in payload and "follow_ups" not in payload:
            payload["follow_ups"] = payload.get("follow_up_tasks")
        if payload and "important_announcements" in payload and "announcements" not in payload:
            payload["announcements"] = payload.get("important_announcements")
        heuristic_sections = _build_heuristic_sections(labeled_transcript)
        normalized_sections = _merge_sections(payload if payload else {}, heuristic_sections, labeled_transcript)
        normalized_sections = _normalize_scope_sections(normalized_sections, note_scope)
        normalized_sections = _filter_selected_sections(normalized_sections, selected_sections)

        raw_highlights = _normalize_highlights(payload.get("highlights"), labeled_transcript) if payload else []
        derived_highlights = _derive_highlights_from_sections(normalized_sections)
        highlights = raw_highlights or derived_highlights

        topic_payload = payload.get("key_discussion_topics") or payload.get("key_topics") if payload else []
        key_discussion_topics = _normalize_topic_items(topic_payload, labeled_transcript)
        key_topics = [item["title"] for item in key_discussion_topics] if key_discussion_topics else []
        if not key_topics:
            key_topics = _build_fallback_topic_list(labeled_transcript, {"key_topics": []})
            key_discussion_topics = _normalize_topic_items(key_topics, labeled_transcript)

        sentiment_label, _ = _analyze_sentiment(transcript)
        executive_summary = dict(EXECUTIVE_SUMMARY_TEMPLATE)
        if payload and isinstance(payload.get("executive_summary"), dict):
            executive_summary.update(
                {
                    "overview": str(payload["executive_summary"].get("overview") or "").strip(),
                    "meeting_sentiment": str(payload["executive_summary"].get("meeting_sentiment") or "").strip() or sentiment_label,
                    "priority_level": str(payload["executive_summary"].get("priority_level") or "").strip() or _normalize_priority_level(summary_style, normalized_sections),
                    "overall_risk": str(payload["executive_summary"].get("overall_risk") or "").strip() or _normalize_overall_risk(normalized_sections),
                }
            )
        if not _meaningful(executive_summary["overview"]):
            executive_summary["overview"] = (
                _build_contextual_overview(executive_summary, key_topics, normalized_sections)
                or _fallback_summary(transcript)
            )
        if not executive_summary["meeting_sentiment"]:
            executive_summary["meeting_sentiment"] = sentiment_label
        if not executive_summary["priority_level"]:
            executive_summary["priority_level"] = _normalize_priority_level(summary_style, normalized_sections)
        if not executive_summary["overall_risk"]:
            executive_summary["overall_risk"] = _normalize_overall_risk(normalized_sections)

        highlight_counts = _build_highlight_counts(normalized_sections)
        if payload and isinstance(payload.get("highlight_counts"), dict):
            incoming = payload.get("highlight_counts") or {}
            for key in DEFAULT_HIGHLIGHT_COUNTS:
                if key in incoming and isinstance(incoming[key], int):
                    highlight_counts[key] = incoming[key]

        result = EnhancedMinutesResult(language=(source_language or "en").strip().lower() or "en")
        meeting_payload = dict(payload or {})
        meeting_payload["_transcript"] = labeled_transcript
        result.meeting_information = _build_meeting_information(meeting_payload, executive_summary, key_topics, domain_mode)
        result.executive_summary = executive_summary
        result.key_topics = key_topics
        result.key_discussion_topics = key_discussion_topics
        result.highlight_counts = highlight_counts
        result.highlights = highlights
        result.sections = normalized_sections
        result.assigned_responsibilities = _build_assigned_responsibilities(normalized_sections.get("action_items", []))
        result.recommendations = _normalize_string_list((payload or {}).get("recommendations")) or _build_recommendations(normalized_sections)
        action_items_len = len(normalized_sections.get("action_items", []) or [])
        result.executive_summary["overview"] = _sanitize_overview_text(
            result.executive_summary.get("overview", ""),
            action_items_len=action_items_len,
        )
        if not _meaningful(result.executive_summary["overview"]):
            result.executive_summary["overview"] = _build_contextual_overview(
                result.executive_summary,
                key_topics,
                normalized_sections,
            ) or _fallback_summary(transcript)

        result.closing_summary = str((payload or {}).get("closing_summary") or "").strip() or _build_closing_summary(result.executive_summary, normalized_sections)
        result.meeting_summary = result.executive_summary.get("overview", "")
        result.key_discussions = key_topics
        result.minutes = _build_legacy_minutes(executive_summary, key_topics, normalized_sections)
        result.key_points = _build_legacy_key_points(key_topics, highlights)
        result.decisions_text, result.parsed_decisions = _build_legacy_decisions(normalized_sections.get("decisions", []))
        result.action_items_text, result.parsed_action_items = _build_legacy_action_items(normalized_sections.get("action_items", []))
        result.important_highlights = _build_important_highlights(highlights)
        return result

    def generate_minutes_legacy(self, corrected_transcript, summary_style="concise", domain_mode="meeting", source_language="en", note_scope="full", note_sections=None):
        result = self.generate_minutes(
            corrected_transcript,
            summary_style=summary_style,
            domain_mode=domain_mode,
            source_language=source_language,
            note_scope=note_scope,
            note_sections=note_sections,
        )
        return result.minutes, result.key_points, result.decisions_text, result.action_items_text


def generate_minutes_of_meeting(corrected_transcript, summary_style="concise", domain_mode="meeting", source_language="en", note_scope="full", note_sections=None):
    agent = MinutesOfMeetingAgent()
    return agent.generate_minutes(
        corrected_transcript,
        summary_style=summary_style,
        domain_mode=domain_mode,
        source_language=source_language,
        note_scope=note_scope,
        note_sections=note_sections,
    )


def generate_minutes_of_meeting_legacy(corrected_transcript, summary_style="concise", domain_mode="meeting", source_language="en", note_scope="full", note_sections=None):
    agent = MinutesOfMeetingAgent()
    return agent.generate_minutes_legacy(
        corrected_transcript,
        summary_style=summary_style,
        domain_mode=domain_mode,
        source_language=source_language,
        note_scope=note_scope,
        note_sections=note_sections,
    )


def _split_sections(text):
    t = _normalize_notes_text(text)
    heading_re = re.compile(
        r"^\s*(Minutes of Meeting|Key Points|Decisions|Action Items)\s*:?\s*$",
        flags=re.IGNORECASE | re.MULTILINE,
    )

    matches = list(heading_re.finditer(t))
    if not matches:
        return t, "", "", ""

    sections = {"minutes": "", "key_points": "", "decisions": "", "action_items": ""}
    key_map = {
        "minutes of meeting": "minutes",
        "key points": "key_points",
        "decisions": "decisions",
        "action items": "action_items",
    }

    for index, match in enumerate(matches):
        key = key_map.get((match.group(1) or "").strip().lower())
        if not key:
            continue
        start = match.end()
        end = matches[index + 1].start() if index + 1 < len(matches) else len(t)
        sections[key] = t[start:end].strip()

    minutes_text = "Minutes of Meeting:\n" + (sections["minutes"] or "").strip()
    return (
        _normalize_notes_text(minutes_text).strip(),
        _normalize_notes_text(sections["key_points"]).strip(),
        _normalize_notes_text(sections["decisions"]).strip(),
        _normalize_notes_text(sections["action_items"]).strip(),
    )
