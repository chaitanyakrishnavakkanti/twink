CRITICAL_KEYWORDS = (
    "meaning incorrect",
    "meaning changed",
    "meaning distorted",
    "missing content",
    "missing information",
    "hallucinated",
    "invented",
    "not preserved",
    "empty",
    "upstream error",
    "malformed speaker",
    "wrong speaker",
    "speaker swapped",
    "speaker missing",
)


def is_explicit_critical_issue(issue):
    text = str(issue or "").strip().lower()
    if not text:
        return False

    if any(keyword in text for keyword in CRITICAL_KEYWORDS):
        return True

    # Only treat speaker issues as critical when the text clearly says labels are
    # broken or unusable, not when attribution is merely imperfect.
    if "speaker" in text and any(
        keyword in text
        for keyword in ("malformed", "broken", "incorrect", "wrong", "swapped", "missing", "unusable")
    ):
        return True

    return False


def filter_critical_issues(critical_issues=None):
    return [issue for issue in (critical_issues or []) if is_explicit_critical_issue(issue)]


def has_critical_issue(issues=None, critical_issues=None):
    filtered_critical_issues = filter_critical_issues(critical_issues)
    if filtered_critical_issues:
        return True

    text = " ".join(str(issue or "").lower() for issue in (issues or []))
    return any(keyword in text for keyword in CRITICAL_KEYWORDS)


def decide_verdict(confidence_score, issues=None, critical_issues=None):
    score = max(0, min(100, int(confidence_score or 0)))

    if has_critical_issue(issues=issues, critical_issues=critical_issues):
        return "fail"
    if score >= 85:
        return "pass"
    if score >= 60:
        return "review"
    return "fail"


def is_valid_verdict(verdict):
    return verdict == "pass"
