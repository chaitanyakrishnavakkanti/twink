import { useEffect, useMemo, useRef, useState } from "react";
import LiveMode from "./LiveMode";

const API_BASE = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");

const LANGUAGE_OPTIONS = [
  { code: "auto", label: "Auto Detect" },
  { code: "en", label: "English" },
  { code: "hi", label: "Hindi" },
  { code: "te", label: "Telugu" },
  { code: "ta", label: "Tamil" },
  { code: "kn", label: "Kannada" },
];

const TRANSLATION_OPTIONS = [
  { code: "hi", label: "Hindi" },
  { code: "en", label: "English" },
  { code: "ta", label: "Tamil" },
  { code: "te", label: "Telugu" },
];

const DOMAIN_OPTIONS = [
  { code: "meeting", label: "Meeting" },
  { code: "lecture", label: "Lecture" },
  { code: "interview", label: "Interview" },
  { code: "discussion", label: "Discussion" },
  { code: "other", label: "Other" },
];

const SUMMARY_STYLES = [
  { code: "concise", label: "Concise" },
  { code: "detailed", label: "Detailed" },
  { code: "actions_only", label: "Actions Only" },
  { code: "executive", label: "Executive" },
];

const NOTE_SCOPE_OPTIONS = [
  { code: "full", label: "Full Notes" },
  { code: "summary_only", label: "Summary Only" },
  { code: "decisions_only", label: "Decisions Only" },
  { code: "actions_only", label: "Actions Only" },
];

const NOTE_LANGUAGE_OPTIONS = [
  { code: "source", label: "Source Language" },
  { code: "en", label: "English" },
  { code: "hi", label: "Hindi" },
  { code: "ta", label: "Tamil" },
  { code: "te", label: "Telugu" },
];

const MOM_SECTION_OPTIONS = [
  { code: "meeting_context", label: "Date / Venue" },
  { code: "attendees", label: "Attendees" },
  { code: "agenda", label: "Agenda" },
  { code: "discussion_points", label: "Discussion Points" },
  { code: "key_discussion_topics", label: "Discussion Themes" },
  { code: "decisions_made", label: "Decisions Made" },
  { code: "action_items", label: "Action Items" },
  { code: "deadlines", label: "Deadlines" },
  { code: "assigned_responsibilities", label: "Assigned Responsibilities" },
  { code: "risks", label: "Risks" },
  { code: "critical_issues", label: "Critical Issues" },
  { code: "client_complaints", label: "Client Complaints" },
  { code: "technical_problems", label: "Technical Problems" },
  { code: "validation_issues", label: "Validation Issues" },
  { code: "delayed_tasks", label: "Delayed Tasks" },
  { code: "escalations", label: "Escalations" },
  { code: "team_coordination_problems", label: "Team Coordination Problems" },
  { code: "quality_concerns", label: "Quality Concerns" },
  { code: "performance_issues", label: "Performance Issues" },
  { code: "follow_up_tasks", label: "Follow-Up Tasks" },
  { code: "important_announcements", label: "Announcements" },
  { code: "recommendations", label: "Recommendations" },
  { code: "management_alerts", label: "Management Alerts" },
  { code: "next_steps", label: "Next Steps" },
  { code: "next_meeting_details", label: "Next Meeting" },
  { code: "meeting_closure", label: "Meeting Closure" },
];

const MOM_SECTION_LOOKUP = Object.fromEntries(MOM_SECTION_OPTIONS.map((option) => [option.code, option]));

const MOM_SECTION_GROUPS = [
  {
    id: "basics",
    title: "Meeting Basics",
    description: "Formal meeting details and context.",
    options: ["meeting_context", "attendees", "agenda", "next_meeting_details", "meeting_closure"],
  },
  {
    id: "core",
    title: "Core Notes",
    description: "The main sections most teams expect in a clean MoM.",
    options: [
      "discussion_points",
      "key_discussion_topics",
      "decisions_made",
      "action_items",
      "deadlines",
      "assigned_responsibilities",
    ],
  },
  {
    id: "risks",
    title: "Risks and Escalations",
    description: "Operational follow-up, blockers, and management attention items.",
    options: [
      "risks",
      "critical_issues",
      "technical_problems",
      "validation_issues",
      "delayed_tasks",
      "escalations",
      "management_alerts",
      "next_steps",
    ],
  },
];

const MOM_ADVANCED_OPTIONS = [
  "client_complaints",
  "team_coordination_problems",
  "quality_concerns",
  "performance_issues",
  "follow_up_tasks",
  "important_announcements",
  "recommendations",
];

const MOM_PRESETS = {
  recommended: ["discussion_points", "decisions_made", "action_items", "deadlines", "next_meeting_details"],
  core: ["discussion_points", "decisions_made", "action_items", "deadlines"],
  critical: ["action_items", "deadlines", "risks", "critical_issues", "management_alerts", "next_steps"],
  all: MOM_SECTION_OPTIONS.map((option) => option.code),
  clear: [],
};

const NORMALIZATION_OPTIONS = [
  { code: "hindi", label: "Hindi normalized" },
  { code: "english", label: "English normalized" },
  { code: "keep-mixed", label: "Keep mixed" },
];

const tabs = [
  { id: "transcript", label: "Transcript" },
  { id: "search", label: "Search" },
  { id: "validation", label: "Validation" },
  { id: "voice", label: "Voice + Translation" },
  { id: "notes", label: "Meeting Notes" },
  { id: "downloads", label: "Downloads" },
  { id: "live", label: "Live Mode" },
];

const initialResult = {
  rawTranscript: "",
  normalizedTranscript: "",
  speakerTranscript: "",
  correctedTranscript: "",
  detectedLanguage: "unknown",
  originalLanguage: "unknown",
  isMixed: false,
  normalizationMode: "hindi",
  transcripts: {
    hindi: "",
    english: "",
    tamil: "",
    telugu: "",
  },
  subtitles: {
    hi: "",
    en: "",
  },
  timestampedTranscript: "",
  segments: [],
  validation: {
    isValid: false,
    verdict: "unavailable",
    confidenceScore: 0,
    scores: {},
    total: 0,
    summary: "",
    issues: [],
    strengths: [],
    suggestedActions: [],
    validator: "openrouter",
    metricScores: {},
    criticalIssues: [],
  },
  audioQuality: { label: "unknown", score: 0, summary: "" },
  meta: {},
  errors: [],
};

function apiUrl(path) {
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_BASE}${path.startsWith("/") ? path : `/${path}`}`;
}

function toUserMessage(error, fallback) {
  if (error instanceof TypeError) {
    return "Unable to reach the backend. Make sure the frontend is running through Vite and the backend is available.";
  }
  return error?.message || fallback;
}

function formatGeminiStatus(geminiStatus) {
  if (!geminiStatus) return "";
  if (!geminiStatus.ok && geminiStatus.error) {
    return `Gemini issue: ${geminiStatus.error}`;
  }
  if (geminiStatus.fallbackUsed) {
    return `Gemini fallback used: ${geminiStatus.model} after retrying the primary model.`;
  }
  if (geminiStatus.ok && Number(geminiStatus.attempts || 0) > 1) {
    return `Gemini succeeded after ${geminiStatus.attempts} attempts using ${geminiStatus.model}.`;
  }
  if (geminiStatus.ok && geminiStatus.model) {
    return `Gemini used ${geminiStatus.model}.`;
  }
  return "";
}

export default function App() {
  const [geminiConfigured, setGeminiConfigured] = useState(false);
  const [openRouterConfigured, setOpenRouterConfigured] = useState(false);
  const [liveModeAvailable, setLiveModeAvailable] = useState(false);
  const [speakerCount, setSpeakerCount] = useState("2");
  const [selectedTab, setSelectedTab] = useState("transcript");
  const [videoFile, setVideoFile] = useState(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [status, setStatus] = useState("Upload a recording and run the pipeline.");
  const [selectedLanguage, setSelectedLanguage] = useState("en");
  const [transcriptionLanguage, setTranscriptionLanguage] = useState("auto");
  const [normalizationMode, setNormalizationMode] = useState("hindi");
  const [domainMode, setDomainMode] = useState("meeting");
  const [summaryStyle, setSummaryStyle] = useState("concise");
  const [noteScope, setNoteScope] = useState("full");
  const [noteLanguage, setNoteLanguage] = useState("source");
  const [noteLanguages, setNoteLanguages] = useState([]);
  const [selectedMomSections, setSelectedMomSections] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [speakerFilter, setSpeakerFilter] = useState("all");
  const [isProcessing, setIsProcessing] = useState(false);
  const [isGeneratingEnglish, setIsGeneratingEnglish] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);
  const [isGeneratingTargetVoice, setIsGeneratingTargetVoice] = useState(false);
  const [isValidatingFinal, setIsValidatingFinal] = useState(false);
  const [isRefiningWithFeedback, setIsRefiningWithFeedback] = useState(false);
  const [isGeneratingMinutes, setIsGeneratingMinutes] = useState(false);
  const [result, setResult] = useState(initialResult);
  const [speakerAliases, setSpeakerAliases] = useState({});
  const [lastRefineOutcome, setLastRefineOutcome] = useState("");
  const [minutes, setMinutes] = useState("");
  const [englishMinutes, setEnglishMinutes] = useState("");
  const [keyPoints, setKeyPoints] = useState("");
  const [decisions, setDecisions] = useState("");
  const [actionItems, setActionItems] = useState("");
  const [meetingSummary, setMeetingSummary] = useState("");
  const [keyDiscussions, setKeyDiscussions] = useState([]);
  const [deadlines, setDeadlines] = useState([]);
  const [importantHighlights, setImportantHighlights] = useState([]);
  const [parsedActionItems, setParsedActionItems] = useState([]);
  const [parsedDecisions, setParsedDecisions] = useState([]);
  const [minutesByLanguage, setMinutesByLanguage] = useState({});
  const [highlightCounts, setHighlightCounts] = useState({
    deadlines: 0,
    action_items: 0,
    critical_issues: 0,
    risks: 0,
    complaints: 0,
    escalations: 0,
  });
  const [meetingIntelligence, setMeetingIntelligence] = useState({
    highlights: [],
    meeting_information: {},
    key_discussion_topics: [],
    discussion_points: [],
    decisions_made: [],
    assigned_responsibilities: [],
    risks: [],
    client_complaints: [],
    critical_issues: [],
    validation_issues: [],
    technical_problems: [],
    delayed_tasks: [],
    follow_up_tasks: [],
    escalations: [],
    team_coordination_problems: [],
    quality_concerns: [],
    performance_issues: [],
    important_announcements: [],
    recommendations: [],
    management_alerts: [],
    next_steps: [],
    closing_summary: "",
  });
  const [insightSearchQuery, setInsightSearchQuery] = useState("");
  const [translationStatus, setTranslationStatus] = useState("Translation and voice outputs will appear here.");
  const [englishAudioUrl, setEnglishAudioUrl] = useState("");
  const [targetAudioUrl, setTargetAudioUrl] = useState("");
  const fileInputRef = useRef(null);

  const hasTranscript = useMemo(() => Boolean(result.correctedTranscript.trim()), [result.correctedTranscript]);
  const correctedHindiTranscript =
    result.transcripts?.hindi || (result.originalLanguage === "hi" ? result.correctedTranscript : "");
  const englishTranslation =
    result.transcripts?.english || (result.originalLanguage === "en" ? result.correctedTranscript : "");
  const uniqueSpeakers = useMemo(
    () => [...new Set((result.segments || []).map((segment) => Number(segment.speaker || 1)))].sort((a, b) => a - b),
    [result.segments]
  );
  const renamedSpeakerTranscript = useMemo(
    () => applySpeakerAliasesToText(result.speakerTranscript, speakerAliases),
    [result.speakerTranscript, speakerAliases]
  );
  const renamedTimestampedTranscript = useMemo(
    () => formatTimestampedSegments(result.segments, speakerAliases),
    [result.segments, speakerAliases]
  );
  const filteredSegments = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return (result.segments || []).filter((segment) => {
      const label = (speakerAliases[segment.speaker] || `Person ${segment.speaker}`).toLowerCase();
      const matchesSpeaker = speakerFilter === "all" || String(segment.speaker) === speakerFilter;
      const matchesQuery = !query || `${label} ${segment.text}`.toLowerCase().includes(query);
      return matchesSpeaker && matchesQuery;
    });
  }, [result.segments, searchQuery, speakerAliases, speakerFilter]);
  const speakerAwareEnglishTranslation = useMemo(
    () => buildSpeakerAwareTranscript(englishTranslation, result.segments, speakerAliases),
    [englishTranslation, result.segments, speakerAliases]
  );
  const selectedTranscriptValue =
    selectedLanguage === (result.originalLanguage || "en")
      ? result.correctedTranscript
      : getTranscriptByCode(result.transcripts, selectedLanguage);
  const speakerAwareSelectedTranscript = useMemo(
    () => buildSpeakerAwareTranscript(selectedTranscriptValue, result.segments, speakerAliases),
    [selectedTranscriptValue, result.segments, speakerAliases]
  );
  const comparisonStats = useMemo(
    () => [
      { label: "Raw Words", value: countWords(result.rawTranscript) },
      { label: "Speaker Lines", value: countWords(result.speakerTranscript) },
      { label: "Corrected Words", value: countWords(result.correctedTranscript) },
      { label: "Matches", value: filteredSegments.length },
    ],
    [result.rawTranscript, result.speakerTranscript, result.correctedTranscript, filteredSegments.length]
  );
  const validationIssues = result.validation?.issues || [];
  const validationCriticalIssues = result.validation?.criticalIssues || [];
  const validationStrengths = result.validation?.strengths || [];
  const suggestedActions = result.validation?.suggestedActions || [];
  const validationVerdict = result.validation?.verdict || "unavailable";
  const validationSummary = result.validation?.summary || "Validation has not run yet.";
  const validationConfidence = result.validation?.confidenceScore || 0;
  const validationMetricRows = [
    ["Grammar Correctness", "grammar_correctness"],
    ["Clarity & Readability", "clarity_readability"],
    ["Sentence Structure", "sentence_structure"],
    ["Completeness", "completeness"],
    ["Noise Reduction", "noise_reduction"],
    ["Code-Switch Consistency", "code_switch_consistency"],
  ].map(([label, key]) => ({
    label,
    value: Number(result.validation?.metricScores?.[key] || 0),
  }));
  const audioQualityLabel = result.audioQuality?.label || "unknown";
  const audioQualityScore = result.audioQuality?.score || 0;
  const qualityClass =
    validationVerdict === "pass" ? "quality-good" : validationVerdict === "review" ? "quality-medium" : "quality-poor";
  const notesHighlights = useMemo(() => {
    if (importantHighlights.length > 0) return importantHighlights.map((item) => `${String(item.type || "highlight").toUpperCase()}: ${item.text}`);
    return [keyPoints, decisions, actionItems]
      .join("\n")
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(0, 10);
  }, [importantHighlights, keyPoints, decisions, actionItems]);
  const filteredInsightHighlights = useMemo(() => {
    const query = insightSearchQuery.trim().toLowerCase();
    return (meetingIntelligence.highlights || []).filter((item) => {
      if (!query) return true;
      return `${item.title} ${item.description} ${item.category} ${item.speaker} ${item.timestamp}`.toLowerCase().includes(query);
    });
  }, [meetingIntelligence.highlights, insightSearchQuery]);
  const visibleMomSections = useMemo(
    () => MOM_SECTION_OPTIONS.filter((option) => selectedMomSections.includes(option.code)),
    [selectedMomSections]
  );
  const fullMomDocumentMarkdown = useMemo(
    () =>
      buildMomDocumentMarkdown({
        meetingInformation: meetingIntelligence.meeting_information,
        executiveSummary: meetingSummary,
        keyTopics: meetingIntelligence.key_discussion_topics,
        closingSummary: meetingIntelligence.closing_summary,
        sections: meetingIntelligence,
        selectedSections: visibleMomSections,
      }),
    [meetingIntelligence, meetingSummary, visibleMomSections]
  );
  const fullMomDocument = useMemo(
    () => buildMomDocumentPlain(fullMomDocumentMarkdown),
    [fullMomDocumentMarkdown]
  );
  const resolvedNoteLanguage = useMemo(
    () => resolveNoteLanguageCode(noteLanguage, result.originalLanguage || "en"),
    [noteLanguage, result.originalLanguage]
  );
  const availableNoteLanguages = useMemo(
    () => Object.keys(minutesByLanguage || {}),
    [minutesByLanguage]
  );
  const hasGeneratedMom = useMemo(
    () =>
      availableNoteLanguages.length > 0 ||
      Boolean((meetingSummary || "").trim()) ||
      Boolean((fullMomDocument || "").trim()),
    [availableNoteLanguages.length, meetingSummary, fullMomDocument]
  );

  useEffect(() => {
    fetch(apiUrl("/api/health"))
      .then((response) => response.json())
      .then((payload) => {
        setGeminiConfigured(Boolean(payload.geminiConfigured));
        setOpenRouterConfigured(Boolean(payload.openRouterConfigured));
        setLiveModeAvailable(Boolean(payload.liveModeAvailable));
        if (payload.defaultLanguage) setTranscriptionLanguage(payload.defaultLanguage);
        if (payload.defaultDomainMode) setDomainMode(payload.defaultDomainMode);
      })
      .catch(() => {
        setGeminiConfigured(false);
        setOpenRouterConfigured(false);
        setLiveModeAvailable(false);
      });
  }, []);

  useEffect(() => {
    if (!result.segments?.length) {
      setSpeakerAliases({});
      return;
    }
    setSpeakerAliases((current) => {
      const next = { ...current };
      uniqueSpeakers.forEach((id) => {
        if (!next[id]) next[id] = `Person ${id}`;
      });
      return next;
    });
  }, [result.segments, uniqueSpeakers]);

  useEffect(() => {
    const selectedNotes = minutesByLanguage?.[resolvedNoteLanguage];
    if (selectedNotes) {
      applyMinutesPayload(selectedNotes);
      setEnglishMinutes(
        minutesByLanguage?.en?.minutes || minutesByLanguage?.en?.meetingSummary || ""
      );
    }
  }, [minutesByLanguage, resolvedNoteLanguage]);

  function handlePickedFile(file) {
    setVideoFile(file || null);
    setIsDraggingFile(false);
  }

  function handleClearFile() {
    setVideoFile(null);
    setIsDraggingFile(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function checkResponse(response) {
    if (response.ok) return response.json();
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload.detail || "Request failed.");
  }

  async function handleProcessSubmit(event) {
    event.preventDefault();
    if (!videoFile) {
      setStatus("Choose a meeting audio or video file first.");
      return;
    }

    const formData = new FormData();
    formData.append("file", videoFile);
    formData.append("speaker_count", String(speakerCount));
    formData.append("transcription_language", transcriptionLanguage);
    formData.append("domain_mode", domainMode);
    formData.append("normalization_mode", normalizationMode);

    setIsProcessing(true);
    setStatus("Running full transcription pipeline...");
    resetFollowups();

    try {
      const response = await fetch(apiUrl("/api/process"), { method: "POST", body: formData });
      const payload = await checkResponse(response);
      setResult({
        rawTranscript: payload.rawTranscript || "",
        normalizedTranscript: payload.normalizedTranscript || "",
        speakerTranscript: payload.speakerTranscript || "",
        correctedTranscript: payload.correctedTranscript || "",
        detectedLanguage: payload.detectedLanguage || "unknown",
        originalLanguage: payload.originalLanguage || "unknown",
        isMixed: Boolean(payload.isMixed),
        normalizationMode: payload.meta?.normalizationMode || normalizationMode,
        transcripts: normalizeTranscripts(payload.transcripts, payload.correctedTranscript, payload.originalLanguage),
        subtitles: payload.subtitles || initialResult.subtitles,
        timestampedTranscript: payload.timestampedTranscript || "",
        segments: payload.segments || [],
        validation: normalizeValidation(payload.validation),
        audioQuality: payload.audioQuality || initialResult.audioQuality,
        meta: payload.meta || {},
        errors: payload.errors || [],
      });
      setSelectedLanguage("en");
      setSelectedTab("transcript");
      const geminiMessage = formatGeminiStatus(payload.geminiStatus);
      setStatus(
        payload.ok
          ? ["Transcript generated successfully.", geminiMessage].filter(Boolean).join(" ")
          : ["Pipeline finished with review items.", geminiMessage].filter(Boolean).join(" ")
      );
    } catch (error) {
      setResult(initialResult);
      setStatus(toUserMessage(error, "Pipeline request failed."));
    } finally {
      setIsProcessing(false);
    }
  }

  function resetFollowups() {
    setMinutes("");
    setEnglishMinutes("");
    setKeyPoints("");
    setDecisions("");
    setActionItems("");
    setMeetingSummary("");
    setKeyDiscussions([]);
    setDeadlines([]);
    setImportantHighlights([]);
    setParsedActionItems([]);
    setParsedDecisions([]);
    setMinutesByLanguage({});
    setSelectedMomSections([]);
    setHighlightCounts({
      deadlines: 0,
      action_items: 0,
      critical_issues: 0,
      risks: 0,
      complaints: 0,
      escalations: 0,
    });
    setMeetingIntelligence({
      highlights: [],
      meeting_information: {},
      key_discussion_topics: [],
      discussion_points: [],
      decisions_made: [],
      assigned_responsibilities: [],
      risks: [],
      client_complaints: [],
      critical_issues: [],
      validation_issues: [],
      technical_problems: [],
      delayed_tasks: [],
      follow_up_tasks: [],
      escalations: [],
      team_coordination_problems: [],
      quality_concerns: [],
      performance_issues: [],
      important_announcements: [],
      recommendations: [],
      management_alerts: [],
      next_steps: [],
      closing_summary: "",
    });
    setInsightSearchQuery("");
    setEnglishAudioUrl("");
    setTargetAudioUrl("");
    setTranslationStatus("Translation and voice outputs will appear here.");
    setLastRefineOutcome("");
  }

  async function handleValidateFinalTranscript() {
    if (!hasTranscript) return;
    setIsValidatingFinal(true);
    setStatus("Running validation...");
    try {
      const response = await fetch(apiUrl("/api/validate"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          corrected_transcript: result.correctedTranscript,
          raw_transcript: result.rawTranscript,
          domain_mode: domainMode,
          source_language: result.originalLanguage || "en",
          normalization_mode: result.normalizationMode || normalizationMode,
          is_mixed: result.isMixed,
        }),
      });
      const payload = await checkResponse(response);
      setResult((current) => ({ ...current, validation: normalizeValidation(payload.validation) }));
      setSelectedTab("validation");
      setStatus("Validation updated.");
    } catch (error) {
      setStatus(toUserMessage(error, "Validation failed."));
    } finally {
      setIsValidatingFinal(false);
    }
  }

  async function handleRefineWithFeedback() {
    if (!hasTranscript) return;
    const issues = [...validationIssues, ...validationCriticalIssues];
    if (!issues.length && !suggestedActions.length) {
      setStatus("No validation feedback is available for refinement.");
      return;
    }
    setIsRefiningWithFeedback(true);
    setStatus("Refining transcript with validation feedback...");
    try {
      const response = await fetch(apiUrl("/api/refine"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          corrected_transcript: result.correctedTranscript,
          raw_transcript: result.rawTranscript,
          speaker_transcript: result.speakerTranscript,
          domain_mode: domainMode,
          issues,
          suggestions: suggestedActions,
          source_language: result.originalLanguage || "en",
          normalization_mode: result.normalizationMode || normalizationMode,
          is_mixed: result.isMixed,
        }),
      });
      const payload = await checkResponse(response);
      setResult((current) => ({
        ...current,
        correctedTranscript: payload.correctedTranscript || current.correctedTranscript,
        normalizedTranscript: payload.normalizedTranscript || current.normalizedTranscript,
        transcripts: normalizeTranscripts(
          {
            ...current.transcripts,
            [toTranscriptKey(current.originalLanguage || "en")]: payload.correctedTranscript || current.correctedTranscript,
          },
          payload.correctedTranscript || current.correctedTranscript,
          current.originalLanguage || "en"
        ),
        validation: normalizeValidation(payload.validation),
      }));
      setLastRefineOutcome(payload.message || "Refinement complete.");
      setSelectedTab("validation");
      setStatus([payload.message || "Refinement complete.", formatGeminiStatus(payload.geminiStatus)].filter(Boolean).join(" "));
    } catch (error) {
      setLastRefineOutcome("");
      setStatus(toUserMessage(error, "Refinement failed."));
    } finally {
      setIsRefiningWithFeedback(false);
    }
  }

  async function handleTranslate() {
    if (!hasTranscript) return;
    setIsTranslating(true);
    setTranslationStatus(`Translating into ${getLanguageLabel(selectedLanguage, TRANSLATION_OPTIONS)}...`);
    try {
      const response = await fetch(apiUrl("/api/translate"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: correctedHindiTranscript || result.correctedTranscript,
          source_lang: result.originalLanguage || "en",
          target_lang: selectedLanguage,
        }),
      });
      const payload = await checkResponse(response);
      setResult((current) => ({
        ...current,
        transcripts: {
          ...current.transcripts,
          [toTranscriptKey(selectedLanguage)]: payload.translatedText || "",
        },
      }));
      setTranslationStatus([payload.message || "Translation ready.", formatGeminiStatus(payload.geminiStatus)].filter(Boolean).join(" "));
      setSelectedTab("voice");
    } catch (error) {
      setTranslationStatus(toUserMessage(error, "Translation failed."));
    } finally {
      setIsTranslating(false);
    }
  }

  async function handleGenerateEnglishVoice() {
    const englishText = getTranscriptByCode(result.transcripts, "en") || result.correctedTranscript;
    if (!englishText.trim()) return;
    setIsGeneratingEnglish(true);
    setTranslationStatus("Generating English voice...");
    try {
      const response = await fetch(apiUrl("/api/tts"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: englishText, lang: "en" }),
      });
      const payload = await checkResponse(response);
      setEnglishAudioUrl(apiUrl(payload.audioUrl));
      setTranslationStatus("English voice is ready.");
    } catch (error) {
      setTranslationStatus(toUserMessage(error, "English voice generation failed."));
    } finally {
      setIsGeneratingEnglish(false);
    }
  }

  async function handleGenerateTargetVoice() {
    const targetTranscript = getTranscriptByCode(result.transcripts, selectedLanguage);
    if (!targetTranscript.trim()) {
      setTranslationStatus("Generate or load the target transcript first.");
      return;
    }
    setIsGeneratingTargetVoice(true);
    setTranslationStatus(`Generating ${getLanguageLabel(selectedLanguage, TRANSLATION_OPTIONS)} voice...`);
    try {
      const response = await fetch(apiUrl("/api/tts"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: targetTranscript, lang: selectedLanguage }),
      });
      const payload = await checkResponse(response);
      setTargetAudioUrl(apiUrl(payload.audioUrl));
      setTranslationStatus("Target voice is ready.");
    } catch (error) {
      setTranslationStatus(toUserMessage(error, "Voice generation failed."));
    } finally {
      setIsGeneratingTargetVoice(false);
    }
  }

  async function handleGenerateMinutes() {
    if (!hasTranscript) return;
    setIsGeneratingMinutes(true);
    setStatus("Generating meeting notes...");
    try {
      const response = await fetch(apiUrl("/api/minutes"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          corrected_transcript: result.correctedTranscript,
          summary_style: summaryStyle,
          note_scope: "full",
          note_sections: selectedMomSections,
          domain_mode: domainMode,
          source_language: result.originalLanguage || "en",
          note_language: "source",
          note_languages: [],
        }),
      });
      const payload = await checkResponse(response);
      const notesMap = payload.minutesByLanguage || {};
      const selectedNotes =
        notesMap[resolveNoteLanguageCode(noteLanguage, result.originalLanguage || "en")] || payload;
      setMinutesByLanguage(notesMap);
      applyMinutesPayload(selectedNotes);
      setEnglishMinutes(
        notesMap.en?.minutes ||
          notesMap.en?.meetingSummary ||
          payload.englishMinutes?.minutes ||
          payload.englishMinutes?.meetingSummary ||
          ""
      );
      setSelectedTab("notes");
      setStatus([
        payload.errors?.length
          ? `Meeting notes are ready with ${payload.errors.length} warning(s).`
          : "Meeting notes are ready.",
        formatGeminiStatus(payload.geminiStatus),
      ].filter(Boolean).join(" "));
    } catch (error) {
      setStatus(toUserMessage(error, "Meeting note generation failed."));
    } finally {
      setIsGeneratingMinutes(false);
    }
  }

  function applyMinutesPayload(payload) {
    const derivedTopicTitles = (payload?.key_discussion_topics || [])
      .map((item) => item?.title || item?.short_summary || "")
      .filter(Boolean);
    const discussionTitles = payload?.keyDiscussions || (derivedTopicTitles.length ? derivedTopicTitles : payload?.key_topics || []);
    setMinutes(payload?.minutes || payload?.meetingSummary || "");
    setKeyPoints(payload?.keyPoints || "");
    setDecisions(payload?.decisionsText || "");
    setActionItems(payload?.actionItemsText || "");
    setMeetingSummary(payload?.meetingSummary || payload?.executive_summary?.overview || "");
    setKeyDiscussions(discussionTitles);
    setDeadlines((payload?.deadlines || []).map((item) => (typeof item === "string" ? item : item?.description || item?.title || "")).filter(Boolean));
    setImportantHighlights(payload?.importantHighlights || []);
    setParsedActionItems(payload?.parsedActionItems || []);
    setParsedDecisions(payload?.parsedDecisions || []);
    setHighlightCounts(payload?.highlight_counts || {
      deadlines: 0,
      action_items: 0,
      critical_issues: 0,
      risks: 0,
      complaints: 0,
      escalations: 0,
    });
    setMeetingIntelligence({
      highlights: payload?.highlight_items || payload?.highlights || [],
      meeting_information: payload?.meeting_information || {},
      key_discussion_topics: payload?.key_discussion_topics || [],
      discussion_points: payload?.key_discussion_topics || [],
      decisions_made: payload?.decisions_made || payload?.decisions || [],
      assigned_responsibilities: payload?.assigned_responsibilities || [],
      risks: payload?.risks || [],
      client_complaints: payload?.client_complaints || [],
      critical_issues: payload?.critical_issues || [],
      validation_issues: payload?.validation_issues || [],
      technical_problems: payload?.technical_problems || payload?.technical_blockers || [],
      delayed_tasks: payload?.delayed_tasks || [],
      follow_up_tasks: payload?.follow_up_tasks || payload?.follow_ups || [],
      escalations: payload?.escalations || [],
      team_coordination_problems: payload?.team_coordination_problems || [],
      quality_concerns: payload?.quality_concerns || [],
      performance_issues: payload?.performance_issues || [],
      important_announcements: payload?.important_announcements || payload?.announcements || [],
      recommendations: payload?.recommendations || [],
      management_alerts: payload?.management_alerts || [],
      next_steps: payload?.next_steps || [],
      closing_summary: payload?.closing_summary || "",
    });
  }

  function toggleNoteLanguage(targetCode) {
    setNoteLanguages((current) =>
      current.includes(targetCode)
        ? current.filter((code) => code !== targetCode)
        : [...current, targetCode]
    );
  }

  function toggleMomSection(sectionCode) {
    setSelectedMomSections((current) =>
      current.includes(sectionCode)
        ? current.filter((code) => code !== sectionCode)
        : [...current, sectionCode]
    );
  }

  function applyMomPreset(presetCode) {
    const next = MOM_PRESETS[presetCode] || [];
    setSelectedMomSections(next);
  }

  function updateSpeakerAlias(speakerId, value) {
    setSpeakerAliases((current) => ({
      ...current,
      [speakerId]: value || `Person ${speakerId}`,
    }));
  }

  function downloadTranscriptTxt() {
    const content = [
      "TaaS Transcript Export",
      "",
      `Detected Language: ${result.detectedLanguage || "unknown"}`,
      "",
      "Raw Transcript:",
      result.rawTranscript || "N/A",
      "",
      "Speaker Transcript:",
      renamedSpeakerTranscript || "N/A",
      "",
      "Corrected Transcript:",
      result.correctedTranscript || "N/A",
      "",
      "English Translation:",
      speakerAwareEnglishTranslation || "N/A",
      "",
      "Timestamped Transcript:",
      renamedTimestampedTranscript || "N/A",
    ].join("\n");
    downloadFile("taas-transcript.txt", content, "text/plain;charset=utf-8");
  }

  function downloadNotesMarkdown() {
    const content = fullMomDocumentMarkdown || "Meeting MoM not generated.";
    downloadFile("taas-meeting-notes.md", content, "text/markdown;charset=utf-8");
  }

  function downloadReportJson() {
    const payload = {
      transcript: {
        raw: result.rawTranscript,
        normalized: result.normalizedTranscript,
        speaker: renamedSpeakerTranscript,
        corrected: result.correctedTranscript,
        translated: result.transcripts,
        timestamped: renamedTimestampedTranscript,
      },
      validation: result.validation,
      audioQuality: result.audioQuality,
      notes: {
        minutes,
        englishMinutes,
        keyPoints,
        decisions,
        actionItems,
        meetingSummary,
        highlightCounts,
        meetingIntelligence,
        minutesByLanguage,
      },
      meta: { ...result.meta, speakerAliases, summaryStyle, domainMode, noteScope, noteLanguage, noteLanguages, selectedMomSections },
    };
    downloadFile("taas-report.json", JSON.stringify(payload, null, 2), "application/json;charset=utf-8");
  }

  function downloadEvaluationHtml() {
    const html = `
      <html>
        <head><meta charset="utf-8"><title>TaaS Report</title></head>
        <body style="font-family: Arial, sans-serif; padding: 24px;">
          <h1>TaaS Report</h1>
          <h2>Validation</h2>
          <p><strong>Verdict:</strong> ${escapeHtml(validationVerdict)}</p>
          <p><strong>Confidence:</strong> ${validationConfidence}/100</p>
          <p>${escapeHtml(validationSummary)}</p>
          <h2>Corrected Transcript</h2>
          <pre style="white-space: pre-wrap;">${escapeHtml(result.correctedTranscript)}</pre>
          <h2>Meeting Summary</h2>
          <pre style="white-space: pre-wrap;">${escapeHtml(meetingSummary || "Not generated")}</pre>
        </body>
      </html>
    `;
    downloadFile("taas-report.html", html, "text/html;charset=utf-8");
  }

  function renderTranscriptTab() {
    return (
      <div className="tab-panel">
        <div className="strip-grid strip-grid-three">
          <StatStrip label="Detected" value={getLanguageLabel(result.detectedLanguage, LANGUAGE_OPTIONS)} />
          <StatStrip label="Domain" value={getDomainLabel(domainMode)} />
          <StatStrip label="Audio Quality" value={`${audioQualityLabel} (${audioQualityScore}/100)`} />
        </div>
        <div className="transcript-grid transcript-grid-three">
          <TextPanel
            label={result.originalLanguage === "hi" ? "Raw Hindi Transcript" : "Raw Transcript"}
            value={result.rawTranscript}
            tall
          />
          <TextPanel label="Speaker-Labeled Transcript" value={renamedSpeakerTranscript} tall />
          <TextPanel
            label="Corrected Transcript"
            value={result.correctedTranscript}
            tall
            readOnly={false}
            onChange={(value) =>
              setResult((current) => ({
                ...current,
                correctedTranscript: value,
                transcripts: {
                  ...current.transcripts,
                  [toTranscriptKey(current.originalLanguage || "en")]: value,
                },
              }))
            }
          />
        </div>
        <div className="workspace-grid">
          <div className="panel-card">
            <div className="panel-title-row">
              <strong>Speaker Rename</strong>
              <span className="panel-meta">{uniqueSpeakers.length} detected</span>
            </div>
            {uniqueSpeakers.length > 0 ? (
              <div className="speaker-rename-list">
                {uniqueSpeakers.map((speakerId) => (
                  <label key={speakerId} className="speaker-rename-item">
                    <span>{`Person ${speakerId}`}</span>
                    <input
                      type="text"
                      value={speakerAliases[speakerId] || `Person ${speakerId}`}
                      onChange={(event) => updateSpeakerAlias(speakerId, event.target.value)}
                    />
                  </label>
                ))}
              </div>
            ) : (
              <p className="muted">Run transcription first to rename speakers.</p>
            )}
          </div>
          <div className="panel-card">
            <div className="panel-title-row">
              <strong>Timeline Preview</strong>
              <span className="panel-meta">{filteredSegments.length} segment(s)</span>
            </div>
            <SegmentTimeline segments={filteredSegments.slice(0, 8)} speakerAliases={speakerAliases} searchQuery={searchQuery} />
          </div>
        </div>
      </div>
    );
  }

  function renderSearchTab() {
    return (
      <div className="tab-panel">
        <div className="toolbar-card">
          <div className="toolbar-row">
            <label className="field grow">
              <span>Search transcript</span>
              <input
                className="search-input"
                type="text"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search speaker names, words, or phrases..."
              />
            </label>
            <label className="field compact-field">
              <span>Speaker</span>
              <select value={speakerFilter} onChange={(event) => setSpeakerFilter(event.target.value)}>
                <option value="all">All speakers</option>
                {uniqueSpeakers.map((speakerId) => (
                  <option key={speakerId} value={String(speakerId)}>
                    {speakerAliases[speakerId] || `Person ${speakerId}`}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="strip-grid strip-grid-four">
            {comparisonStats.map((metric) => (
              <StatStrip key={metric.label} label={metric.label} value={String(metric.value)} />
            ))}
          </div>
        </div>
        <div className="comparison-layout">
          <SegmentTimeline segments={filteredSegments} speakerAliases={speakerAliases} searchQuery={searchQuery} />
          <div className="comparison-stack">
            <TextPanel label="Raw Transcript" value={result.rawTranscript} tall />
            <TextPanel label="Normalized Transcript" value={result.normalizedTranscript} tall />
            <TextPanel label="Speaker Transcript" value={renamedSpeakerTranscript} tall />
            <TextPanel label="Corrected Transcript" value={result.correctedTranscript} tall />
            <TextPanel label="Timestamped Transcript" value={renamedTimestampedTranscript} tall />
          </div>
        </div>
      </div>
    );
  }

  function renderValidationTab() {
    return (
      <div className="tab-panel">
        <div className="validation-hero">
          <div>
            <span className={`quality-badge ${qualityClass}`}>{validationVerdict}</span>
            <h2>Validation Workspace</h2>
            <p>{validationSummary}</p>
          </div>
          <div className="inline-actions">
            <button
              className="secondary-button"
              disabled={!hasTranscript || isValidatingFinal || !openRouterConfigured}
              onClick={handleValidateFinalTranscript}
            >
              {isValidatingFinal ? "Validating..." : "Run Validation"}
            </button>
            <button
              className="secondary-button"
              disabled={
                !hasTranscript ||
                isRefiningWithFeedback ||
                !geminiConfigured ||
                !openRouterConfigured ||
                (validationIssues.length === 0 && validationCriticalIssues.length === 0 && suggestedActions.length === 0)
              }
              onClick={handleRefineWithFeedback}
            >
              {isRefiningWithFeedback ? "Refining..." : "Refine With Feedback"}
            </button>
          </div>
        </div>
        <div className="strip-grid strip-grid-three">
          <StatStrip label="Confidence" value={`${validationConfidence}/100`} />
          <StatStrip label="Validator" value={result.validation?.validator || "openrouter"} />
          <StatStrip label="Audio Quality" value={`${audioQualityLabel} (${audioQualityScore}/100)`} />
        </div>
        <div className="metrics-grid">
          {validationMetricRows.map((metric) => (
            <MetricPill key={metric.label} label={metric.label} value={`${metric.value}/100`} />
          ))}
        </div>
        <div className="toolbar-card">
          <div className="panel-label">Active Corrected Transcript</div>
          <p className="muted">
            This is the current transcript version being validated and used for downstream steps.
          </p>
          {lastRefineOutcome ? <p className="muted">{lastRefineOutcome}</p> : null}
          <div style={{ marginTop: 12 }}>
            <TextPanel label="Corrected Transcript" value={result.correctedTranscript} tall />
          </div>
        </div>
        <div className="review-grid review-grid-three">
          <InfoList title="Issues" items={[...validationCriticalIssues, ...validationIssues]} emptyText="No issues reported." />
          <InfoList title="Strengths" items={validationStrengths} emptyText="No strengths highlighted yet." />
          <InfoList title="Suggested Actions" items={suggestedActions.length ? suggestedActions : result.errors} emptyText="No follow-up actions suggested." />
        </div>
      </div>
    );
  }

  function renderVoiceTab() {
    return (
      <div className="tab-panel">
        <div className="toolbar-card">
          <div className="toolbar-row">
            <label className="field compact-field">
              <span>Target language</span>
              <select value={selectedLanguage} onChange={(event) => setSelectedLanguage(event.target.value)}>
                {TRANSLATION_OPTIONS.map((option) => (
                  <option key={option.code} value={option.code}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <div className="inline-actions">
              <button className="secondary-button" disabled={!hasTranscript || isTranslating || !geminiConfigured} onClick={handleTranslate}>
                {isTranslating ? "Translating..." : `Generate ${getLanguageLabel(selectedLanguage, TRANSLATION_OPTIONS)} Transcript`}
              </button>
              <button className="secondary-button" disabled={!hasTranscript || isGeneratingEnglish} onClick={handleGenerateEnglishVoice}>
                {isGeneratingEnglish ? "Generating..." : "Create English Voice"}
              </button>
              <button
                className="secondary-button"
                disabled={!getTranscriptByCode(result.transcripts, selectedLanguage).trim() || isGeneratingTargetVoice}
                onClick={handleGenerateTargetVoice}
              >
                {isGeneratingTargetVoice ? "Generating..." : `Create ${getLanguageLabel(selectedLanguage, TRANSLATION_OPTIONS)} Voice`}
              </button>
            </div>
          </div>
          <p className="muted">{translationStatus}</p>
        </div>
        <div className="audio-grid">
          <AudioCard label="English Audio" src={englishAudioUrl} />
          <AudioCard label={`${getLanguageLabel(selectedLanguage, TRANSLATION_OPTIONS)} Audio`} src={targetAudioUrl} />
        </div>
        <div className="transcript-grid">
          <TextPanel label="English Transcript" value={speakerAwareEnglishTranslation} tall />
          <TextPanel
            label={`${getLanguageLabel(selectedLanguage, TRANSLATION_OPTIONS)} Transcript`}
            value={speakerAwareSelectedTranscript}
            tall
          />
        </div>
      </div>
    );
  }

  function renderNotesTab() {
    return (
      <div className="tab-panel">
        <div className="notes-workspace">
          <div className="notes-config-column">
            <div className="toolbar-card">
              <div className="mom-toolbar mom-toolbar-compact">
                <label className="field compact-field">
                  <span>MoM style</span>
                  <select value={summaryStyle} onChange={(event) => setSummaryStyle(event.target.value)}>
                    {SUMMARY_STYLES.map((option) => (
                      <option key={option.code} value={option.code}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field compact-field">
                  <span>Language</span>
                  <select value={noteLanguage} onChange={(event) => setNoteLanguage(event.target.value)}>
                    {NOTE_LANGUAGE_OPTIONS.map((option) => (
                      <option key={option.code} value={option.code}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field compact-field">
                  <span>Note scope</span>
                  <select value={noteScope} onChange={(event) => setNoteScope(event.target.value)}>
                    {NOTE_SCOPE_OPTIONS.map((option) => (
                      <option key={option.code} value={option.code}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  className="primary-button"
                  disabled={!hasTranscript || !geminiConfigured || isGeneratingMinutes}
                  onClick={handleGenerateMinutes}
                >
                  {isGeneratingMinutes ? "Generating MoM..." : "Generate MoM"}
                </button>
              </div>
              <p className="muted">
                Pick only the sections you want in the final note. The preview appears after generation.
              </p>
            </div>

            <div className="toolbar-card">
              <div className="panel-title-row">
                <strong>Include Sections</strong>
                <span className="panel-meta">{selectedMomSections.length} selected</span>
              </div>
              <div className="mom-preset-row">
                <button type="button" className="secondary-button" onClick={() => applyMomPreset("recommended")}>
                  Select Recommended
                </button>
                <button type="button" className="secondary-button" onClick={() => applyMomPreset("core")}>
                  Core Only
                </button>
                <button type="button" className="secondary-button" onClick={() => applyMomPreset("all")}>
                  Select All
                </button>
                <button type="button" className="secondary-button" onClick={() => applyMomPreset("clear")}>
                  Clear All
                </button>
              </div>

              <div className="mom-section-groups">
                {MOM_SECTION_GROUPS.map((group) => (
                  <section key={group.id} className="mom-section-card">
                    <div className="mom-section-card-header">
                      <strong>{group.title}</strong>
                      <p>{group.description}</p>
                    </div>
                    <div className="mom-option-list">
                      {group.options.map((code) => {
                        const option = MOM_SECTION_LOOKUP[code];
                        if (!option) return null;
                        return (
                          <label key={code} className="mom-check-option">
                            <input
                              type="checkbox"
                              checked={selectedMomSections.includes(code)}
                              onChange={() => toggleMomSection(code)}
                            />
                            <span>{option.label}</span>
                          </label>
                        );
                      })}
                    </div>
                  </section>
                ))}
              </div>

              <details className="mom-advanced">
                <summary>Advanced Intelligence</summary>
                <div className="mom-option-list">
                  {MOM_ADVANCED_OPTIONS.map((code) => {
                    const option = MOM_SECTION_LOOKUP[code];
                    if (!option) return null;
                    return (
                      <label key={code} className="mom-check-option">
                        <input
                          type="checkbox"
                          checked={selectedMomSections.includes(code)}
                          onChange={() => toggleMomSection(code)}
                        />
                        <span>{option.label}</span>
                      </label>
                    );
                  })}
                </div>
              </details>
            </div>
          </div>

          <div className="notes-preview-column">
            {hasGeneratedMom ? (
              <RichTextPanel label="Final Minutes of Meeting" value={fullMomDocument} tall />
            ) : (
              <div className="toolbar-card notes-empty-state">
                <strong>MoM Preview</strong>
                <p>
                  Choose a clean section set on the left, then run MoM generation to preview the final meeting note here.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  function renderDownloadsTab() {
    return (
      <div className="tab-panel">
        <div className="strip-grid strip-grid-two">
          <StatStrip label="Transcript Ready" value={hasTranscript ? "Yes" : "No"} />
          <StatStrip label="Notes Ready" value={minutes || meetingSummary ? "Yes" : "No"} />
        </div>
        <div className="download-grid">
          <DownloadCard title="Transcript TXT" description="Raw, speaker-labeled, corrected, and timestamped transcript." onClick={downloadTranscriptTxt} disabled={!hasTranscript} />
          <DownloadCard title="Meeting Notes MD" description="Clean full-page MoM export with highlighted issues, risks, deadlines, and tasks." onClick={downloadNotesMarkdown} disabled={!fullMomDocument.trim()} />
          <DownloadCard title="Report JSON" description="Full machine-readable export." onClick={downloadReportJson} disabled={!hasTranscript} />
          <DownloadCard title="Report HTML" description="Shareable validation and notes report." onClick={downloadEvaluationHtml} disabled={!hasTranscript} />
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <div>
          <div className="brand">TaaS</div>
          <p className="brand-copy">
            Clean transcription workflow for speaker labeling, search, validation, translation, meeting notes, and downloads.
          </p>
        </div>
        <div className="header-status">
          <span className="status-pill">{geminiConfigured ? "Gemini Ready" : "Gemini Missing"}</span>
          <span className="status-pill">{openRouterConfigured ? "OpenRouter Ready" : "OpenRouter Missing"}</span>
        </div>
      </header>

      <section className="command-panel">
        <form onSubmit={handleProcessSubmit} className="command-form">
          <div
            className={`upload-box ${videoFile ? "has-file" : ""} ${isDraggingFile ? "is-dragging" : ""}`}
            onDragOver={(event) => {
              event.preventDefault();
              setIsDraggingFile(true);
            }}
            onDragLeave={(event) => {
              event.preventDefault();
              setIsDraggingFile(false);
            }}
            onDrop={(event) => {
              event.preventDefault();
              handlePickedFile(event.dataTransfer?.files?.[0] || null);
            }}
          >
            <input
              id="meeting-file-input"
              ref={fileInputRef}
              className="file-input"
              type="file"
              accept="video/*,audio/*"
              onChange={(event) => handlePickedFile(event.target.files?.[0] || null)}
            />
            <label htmlFor="meeting-file-input" className="upload-surface">
              <strong>{videoFile ? videoFile.name : "Choose meeting audio or video"}</strong>
              <p>
                {videoFile
                  ? `${(videoFile.size / (1024 * 1024)).toFixed(2)} MB ready for processing`
                  : "Drop a file here or browse from your machine. Clearer recordings improve diarization."}
              </p>
            </label>
            {videoFile ? (
              <button type="button" className="upload-clear" onClick={handleClearFile}>
                Remove
              </button>
            ) : null}
          </div>
          <div className="command-fields">
            <label className="field">
              <span>Speakers</span>
              <select value={speakerCount} onChange={(event) => setSpeakerCount(event.target.value)}>
                <option value="1">1</option>
                <option value="2">2</option>
                <option value="3">3</option>
                <option value="4">4</option>
                <option value="5">5</option>
                <option value="6">6</option>
              </select>
            </label>
            <label className="field">
              <span>Language</span>
              <select value={transcriptionLanguage} onChange={(event) => setTranscriptionLanguage(event.target.value)}>
                {LANGUAGE_OPTIONS.map((option) => (
                  <option key={option.code} value={option.code}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Domain</span>
              <select value={domainMode} onChange={(event) => setDomainMode(event.target.value)}>
                {DOMAIN_OPTIONS.map((option) => (
                  <option key={option.code} value={option.code}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Normalization</span>
              <select value={normalizationMode} onChange={(event) => setNormalizationMode(event.target.value)}>
                {NORMALIZATION_OPTIONS.map((option) => (
                  <option key={option.code} value={option.code}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Meeting note style</span>
              <select value={summaryStyle} onChange={(event) => setSummaryStyle(event.target.value)}>
                {SUMMARY_STYLES.map((option) => (
                  <option key={option.code} value={option.code}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="command-actions">
            <button className="primary-button" type="submit" disabled={isProcessing}>
              {isProcessing ? "Running Pipeline..." : "Run Full Pipeline"}
            </button>
            <div className="status-line">{status}</div>
          </div>
        </form>
      </section>

      <nav className="tab-nav">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            className={selectedTab === tab.id ? "tab active" : "tab"}
            onClick={() => setSelectedTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      <main className="content-panel">
        {selectedTab === "transcript" && renderTranscriptTab()}
        {selectedTab === "search" && renderSearchTab()}
        {selectedTab === "validation" && renderValidationTab()}
        {selectedTab === "voice" && renderVoiceTab()}
        {selectedTab === "notes" && renderNotesTab()}
        {selectedTab === "downloads" && renderDownloadsTab()}
        {selectedTab === "live" && <LiveMode apiBase={API_BASE} isAvailable={liveModeAvailable} />}
      </main>
    </div>
  );
}

function StatStrip({ label, value }) {
  return (
    <article className="stat-strip">
      <span>{label}</span>
      <strong>{value}</strong>
    </article>
  );
}

function MetricPill({ label, value }) {
  return (
    <article className="metric-pill">
      <span>{label}</span>
      <strong>{value}</strong>
    </article>
  );
}

function TextPanel({ label, value, tall = false, readOnly = true, onChange }) {
  return (
    <article className={tall ? "text-panel tall" : "text-panel"}>
      <div className="panel-label">{label}</div>
      <textarea
        readOnly={readOnly}
        value={value || ""}
        onChange={readOnly ? undefined : (event) => onChange?.(event.target.value)}
        placeholder={`${label} will appear here.`}
      />
    </article>
  );
}

function RichTextPanel({ label, value, tall = false }) {
  const lines = String(value || "").split("\n");
  return (
    <article className={tall ? "text-panel rich-text-panel tall" : "text-panel rich-text-panel"}>
      <div className="panel-label">{label}</div>
      <div className="rich-text-content">
        {lines.some((line) => line.trim()) ? lines.map((line, index) => <RichLine key={`${label}-${index}`} line={line} />) : <p className="muted">{label} will appear here.</p>}
      </div>
    </article>
  );
}

function RichLine({ line }) {
  const trimmed = line.trim();
  if (!trimmed) return <div className="rich-line spacer" />;
  const isBullet = trimmed.startsWith("- ");
  return (
    <p className={isBullet ? "rich-line bullet" : "rich-line"}>
      {isBullet ? <span className="bullet-mark">•</span> : null}
      <span>{isBullet ? trimmed.slice(2) : trimmed}</span>
    </p>
  );
}

function SegmentTimeline({ segments, speakerAliases, searchQuery }) {
  return (
    <article className="timeline-card">
      <div className="panel-label">Timestamped Timeline</div>
      {segments?.length ? (
        <div className="timeline-list">
          {segments.map((segment, index) => (
            <div className="timeline-item" key={`${segment.start}-${segment.end}-${index}`}>
              <div className="timeline-meta">
                <span className="timeline-time">
                  {formatClock(segment.start)} - {formatClock(segment.end)}
                </span>
                <span className="timeline-speaker">{speakerAliases[segment.speaker] || `Person ${segment.speaker}`}</span>
              </div>
              <p className="timeline-text">
                <HighlightText text={segment.text || ""} query={searchQuery} />
              </p>
            </div>
          ))}
        </div>
      ) : (
        <p className="muted">Timestamped transcript will appear here.</p>
      )}
    </article>
  );
}

function HighlightText({ text, query }) {
  const cleanQuery = (query || "").trim();
  if (!cleanQuery) return text;
  const pattern = new RegExp(`(${escapeRegExp(cleanQuery)})`, "ig");
  return String(text || "")
    .split(pattern)
    .map((part, index) =>
      part.toLowerCase() === cleanQuery.toLowerCase() ? <mark key={index}>{part}</mark> : <span key={index}>{part}</span>
    );
}

function AudioCard({ label, src }) {
  return (
    <article className="panel-card">
      <div className="panel-label">{label}</div>
      {src ? <audio controls src={src} /> : <p className="muted">Audio output will appear here.</p>}
    </article>
  );
}

function InfoList({ title, items, emptyText }) {
  const cleanItems = (items || []).filter(Boolean);
  return (
    <article className="panel-card">
      <div className="panel-label">{title}</div>
      {cleanItems.length ? (
        <ul className="info-list">
          {cleanItems.map((item, index) => (
            <li key={`${title}-${index}`}>{item}</li>
          ))}
        </ul>
      ) : (
        <p className="muted">{emptyText}</p>
      )}
    </article>
  );
}

function DecisionPanel({ decisions, fallback }) {
  return (
    <article className="panel-card">
      <div className="panel-label">Decisions</div>
      {decisions?.length ? (
        <div className="parsed-list">
          {decisions.map((item, index) => (
            <div key={`decision-${index}`} className={`parsed-item ${item.approved ? "approved" : ""}`}>
              <strong>{item.decision}</strong>
              {item.participants?.length ? <span>{item.participants.join(", ")}</span> : null}
            </div>
          ))}
        </div>
      ) : (
        <RichTextPanel label="" value={fallback} />
      )}
    </article>
  );
}

function ActionPanel({ items, fallback }) {
  return (
    <article className="panel-card">
      <div className="panel-label">Action Items</div>
      {items?.length ? (
        <div className="parsed-list">
          {items.map((item, index) => (
            <div key={`action-${index}`} className="parsed-item">
              <strong>{item.action}</strong>
              <span>{item.owner}</span>
              <span>Due: {item.due_date}</span>
            </div>
          ))}
        </div>
      ) : (
        <RichTextPanel label="" value={fallback} />
      )}
    </article>
  );
}

function HighlightBoard({ items }) {
  const cleanItems = items || [];
  return (
    <article className="panel-card">
      <div className="panel-label">Highlight Cards</div>
      {cleanItems.length ? (
        <div className="parsed-list">
          {cleanItems.map((item, index) => (
            <div key={`highlight-${index}`} className="parsed-item">
              <strong>{item.title}</strong>
              <span>{item.category}</span>
              <span>{item.speaker} {item.timestamp ? `| ${item.timestamp}` : ""}</span>
              <span>{item.importance} importance / {item.severity} severity</span>
              <span>{item.description}</span>
            </div>
          ))}
        </div>
      ) : (
        <p className="muted">No highlight cards available for this meeting.</p>
      )}
    </article>
  );
}

function InsightPanel({ title, items, query }) {
  const cleanQuery = (query || "").trim().toLowerCase();
  const normalizedItems = (items || []).map((item) => {
    if (typeof item === "string") {
      return {
        title: item,
        description: item,
        speaker: "",
        timestamp: "",
        importance: "",
        severity: "",
        recommended_action: "",
      };
    }
    return {
      title: item?.title || item?.owner || item?.responsibility || item?.meeting_title || item?.short_summary || "Untitled",
      description:
        item?.description ||
        item?.short_summary ||
        item?.responsibility ||
        item?.recommendation ||
        item?.meeting_objective ||
        item?.decision ||
        "",
      speaker: item?.speaker || (item?.speakers_involved || []).join(", "),
      timestamp: item?.timestamp || item?.deadline || "",
      importance: item?.importance || item?.importance_level || item?.priority || "",
      severity: item?.severity || item?.status || "",
      recommended_action: item?.recommended_action || "",
    };
  });
  const filteredItems = normalizedItems.filter((item) => {
    if (!cleanQuery) return true;
    return `${item.title} ${item.description} ${item.category} ${item.speaker} ${item.timestamp}`.toLowerCase().includes(cleanQuery);
  });

  return (
    <article className="panel-card">
      <div className="panel-label">{title}</div>
      {filteredItems.length ? (
        <div className="parsed-list">
          {filteredItems.map((item, index) => (
            <div key={`${title}-${index}`} className="parsed-item">
              <strong>{item.title}</strong>
              <span>{item.description}</span>
              <span>{item.speaker} {item.timestamp ? `| ${item.timestamp}` : ""}</span>
              <span>{item.importance} importance / {item.severity} severity</span>
              <span>Next action: {item.recommended_action}</span>
            </div>
          ))}
        </div>
      ) : (
        <p className="muted">No items detected.</p>
      )}
    </article>
  );
}

function DownloadCard({ title, description, onClick, disabled }) {
  return (
    <article className="panel-card download-card">
      <div className="panel-label">{title}</div>
      <p className="muted">{description}</p>
      <button className="secondary-button" disabled={disabled} onClick={onClick}>
        Download
      </button>
    </article>
  );
}

function normalizeMomItem(item) {
  if (typeof item === "string") {
    return {
      title: item,
      description: item,
      speaker: "",
      timestamp: "",
      importance: "",
      severity: "",
      recommended_action: "",
      owner: "",
      deadline: "",
      status: "",
    };
  }
  return {
    title: item?.title || item?.owner || item?.responsibility || item?.meeting_title || item?.short_summary || "Untitled",
    description:
      item?.description ||
      item?.short_summary ||
      item?.responsibility ||
      item?.recommendation ||
      item?.meeting_objective ||
      item?.decision ||
      "",
    speaker: item?.speaker || (item?.speakers_involved || []).join(", "),
    timestamp: item?.timestamp || "",
    importance: item?.importance || item?.importance_level || item?.priority || "",
    severity: item?.severity || "",
    recommended_action: item?.recommended_action || "",
    owner: item?.owner || "",
    deadline: item?.deadline || "",
    status: item?.status || "",
  };
}

function buildMomSection(title, items, options = {}) {
  const normalizedItems = (items || []).map(normalizeMomItem).filter((item) => item.title || item.description);
  if (!normalizedItems.length) return [];

  const lines = [`## ${title}`, ""];
  normalizedItems.forEach((item, index) => {
    const headline = [item.severity ? `[${item.severity}]` : "", item.importance ? `[${item.importance}]` : "", item.title]
      .filter(Boolean)
      .join(" ");
    lines.push(`${index + 1}. ${headline}`);
    if (item.description && item.description !== item.title) lines.push(`   Summary: ${item.description}`);
    if (item.owner) lines.push(`   Owner: ${item.owner}`);
    if (item.speaker) lines.push(`   Speaker: ${item.speaker}`);
    if (item.deadline) lines.push(`   Due: ${item.deadline}`);
    else if (item.timestamp) lines.push(`   Reference: ${item.timestamp}`);
    if (item.status) lines.push(`   Status: ${item.status}`);
    if (item.recommended_action) lines.push(`   Recommended action: ${item.recommended_action}`);
    lines.push("");
  });
  return lines;
}

function buildBulletSection(title, items) {
  const normalized = (items || []).map((item) => String(item || "").trim()).filter(Boolean);
  if (!normalized.length) return [];
  return [`## ${title}`, "", ...normalized.map((item) => `- ${item}`), ""];
}

function buildDiscussionPointsSection(title, items) {
  const normalizedItems = (items || []).map(normalizeMomItem).filter((item) => item.title || item.description);
  if (!normalizedItems.length) return [];

  const lines = [`## ${title}`, ""];
  normalizedItems.forEach((item, index) => {
    lines.push(`${index + 1}. ${item.title}`);
    if (item.description && item.description !== item.title) lines.push(`   Discussion: ${item.description}`);
    if (item.speaker) lines.push(`   Speakers: ${item.speaker}`);
    if (item.timestamp) lines.push(`   Reference: ${item.timestamp}`);
    lines.push("");
  });
  return lines;
}

function buildSpecialMomSection(section, sections, meetingInformation) {
  const info = meetingInformation || {};

  if (section.code === "meeting_context") {
    const rows = [];
    if (info.meeting_date_time) rows.push(`- Date and Time: ${info.meeting_date_time}`);
    if (info.venue_platform) rows.push(`- Venue / Platform: ${info.venue_platform}`);
    return rows.length ? ["## Date and Venue", "", ...rows, ""] : [];
  }

  if (section.code === "attendees") {
    return buildBulletSection("Participants / Attendees", info.participants || []);
  }

  if (section.code === "agenda") {
    return buildBulletSection("Agenda", info.agenda || []);
  }

  if (section.code === "discussion_points") {
    return buildDiscussionPointsSection("Discussion Points", sections?.key_discussion_topics || sections?.discussion_points || []);
  }

  if (section.code === "next_meeting_details") {
    return info.next_meeting_details ? ["## Next Meeting Details", "", info.next_meeting_details, ""] : [];
  }

  if (section.code === "meeting_closure") {
    return info.meeting_closure ? ["## Meeting Closure", "", info.meeting_closure, ""] : [];
  }

  return null;
}

function buildMomDocumentMarkdown({ meetingInformation, executiveSummary, keyTopics, closingSummary, sections, selectedSections }) {
  const info = meetingInformation || {};
  const topicTitles = (keyTopics || [])
    .map((item) => normalizeMomItem(item).title)
    .filter(Boolean)
    .slice(0, 4);
  const documentTitle = info.meeting_title || "Minutes of Meeting";
  const meetingType = info.meeting_type || "";
  const objective = info.meeting_objective || "Objective not captured";
  const priority = info.overall_priority_level || "Not generated";
  const riskLevel = info.overall_risk_level || "Not generated";
  const sentiment = info.overall_sentiment || "Not generated";
  const lines = [`# ${documentTitle}`, ""];

  if (meetingType) {
    lines.push(`*${meetingType}*`, "");
  }

  lines.push("## Executive Snapshot");
  lines.push(`- Objective: ${objective}`);
  lines.push(`- Priority: ${priority}`);
  lines.push(`- Risk Level: ${riskLevel}`);
  lines.push(`- Sentiment: ${sentiment}`);
  lines.push("");

  lines.push("## Executive Summary");
  lines.push(executiveSummary || "Not generated");
  lines.push("");

  if (topicTitles.length) {
    lines.push("## Discussion Themes");
    topicTitles.forEach((topic) => lines.push(`- ${topic}`));
    lines.push("");
  }

  if (!selectedSections.length) {
    lines.push("## Selected Intelligence Sections");
    lines.push("No detailed sections selected yet. Choose the chips above to include action items, risks, decisions, deadlines, and other operational sections.");
    lines.push("");
  }

  selectedSections.forEach((section) => {
    const specialSection = buildSpecialMomSection(section, sections, info);
    if (specialSection) {
      lines.push(...specialSection);
      return;
    }
    lines.push(...buildMomSection(section.label, sections?.[section.code] || []));
  });

  if (closingSummary) {
    lines.push("## Closing Summary");
    lines.push(closingSummary);
    lines.push("");
  }

  return lines.join("\n").trim();
}

function buildMomDocumentPlain(markdown) {
  const text = String(markdown || "").trim();
  if (!text) return "";

  // Keep the content but remove markdown-y heading prefixes and italic wrapper lines
  // so the UI preview reads like a clean internal document.
  const withoutHeadings = text
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^\*([^*]+)\*$/gm, "$1")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return withoutHeadings;
}

function normalizeValidation(validation) {
  return {
    ...initialResult.validation,
    ...(validation || {}),
    validator: "openrouter",
  };
}

function normalizeTranscripts(transcripts, correctedTranscript, originalLanguage) {
  const sourceCode = (originalLanguage || "en").toLowerCase();
  const sourceKey = toTranscriptKey(sourceCode);
  const normalized = {
    hindi: "",
    english: "",
    tamil: "",
    telugu: "",
    ...(transcripts || {}),
  };
  if (correctedTranscript && sourceKey in normalized && !normalized[sourceKey]) {
    normalized[sourceKey] = correctedTranscript;
  }
  return normalized;
}

function toTranscriptKey(code) {
  switch ((code || "").toLowerCase()) {
    case "hi":
      return "hindi";
    case "en":
      return "english";
    case "ta":
      return "tamil";
    case "te":
      return "telugu";
    default:
      return "english";
  }
}

function getTranscriptByCode(transcripts, code) {
  return String((transcripts || {})[toTranscriptKey(code)] || "");
}

function applySpeakerAliasesToText(text, aliases) {
  let output = String(text || "");
  Object.entries(aliases || {}).forEach(([speakerId, label]) => {
    output = output.replaceAll(`Person ${speakerId}:`, `${label}:`);
  });
  return output;
}

function formatTimestampedSegments(segments, aliases) {
  return (segments || [])
    .map((segment) => {
      const speaker = aliases[segment.speaker] || `Person ${segment.speaker}`;
      return `[${formatClock(segment.start)} - ${formatClock(segment.end)}] ${speaker}: ${segment.text || ""}`;
    })
    .join("\n");
}

function formatClock(value) {
  const total = Math.max(0, Math.round(Number(value || 0)));
  const minutes = String(Math.floor(total / 60)).padStart(2, "0");
  const seconds = String(total % 60).padStart(2, "0");
  return `${minutes}:${seconds}`;
}

function stripSpeakerLabel(line) {
  return String(line || "").replace(/^\s*Person\s+\d+\s*:\s*/i, "").trim();
}

function transcriptLines(text) {
  const rawLines = String(text || "")
    .split("\n")
    .map((line) => stripSpeakerLabel(line))
    .filter((line) => line.trim());
  if (rawLines.length > 0) return rawLines;
  return String(text || "")
    .split(/(?<=[.!?।])\s+/)
    .map((line) => stripSpeakerLabel(line))
    .filter((line) => line.trim());
}

function partitionTranscriptLines(lines, slotCount) {
  if (slotCount <= 0) return [];
  if (!lines.length) return Array.from({ length: slotCount }, () => "");
  if (lines.length >= slotCount) return lines.slice(0, slotCount);
  const remaining = [...lines];
  const output = [];
  for (let index = 0; index < slotCount; index += 1) {
    const remainingSlots = slotCount - index;
    const take = Math.max(1, Math.round(remaining.length / remainingSlots));
    output.push(remaining.splice(0, take).join(" ").trim());
  }
  return output;
}

function buildSpeakerAwareTranscript(transcript, segments, aliases) {
  const cleanSegments = (segments || []).filter((segment) => String(segment.text || "").trim());
  const text = String(transcript || "").trim();
  if (!text) return "";
  if (!cleanSegments.length) return text;
  const lines = partitionTranscriptLines(transcriptLines(text), cleanSegments.length);
  return cleanSegments
    .map((segment, index) => {
      const label = aliases?.[segment.speaker] || `Person ${segment.speaker}`;
      const content = String(lines[index] || "").trim() || String(segment.text || "").trim();
      return `${label}: ${content}`;
    })
    .join("\n");
}

function countWords(text) {
  return String(text || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

function downloadFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function getLanguageLabel(code, options) {
  return options.find((option) => option.code === code)?.label || code;
}

function getDomainLabel(code) {
  return DOMAIN_OPTIONS.find((option) => option.code === code)?.label || code;
}

function getSummaryStyleLabel(code) {
  return SUMMARY_STYLES.find((option) => option.code === code)?.label || code;
}

function getNoteScopeLabel(code) {
  return NOTE_SCOPE_OPTIONS.find((option) => option.code === code)?.label || code;
}

function resolveNoteLanguageCode(code, originalLanguage) {
  return (code || "").toLowerCase() === "source"
    ? String(originalLanguage || "en").toLowerCase()
    : String(code || "en").toLowerCase();
}

function getNoteLanguageLabel(code, originalLanguage) {
  if ((code || "").toLowerCase() === "source") {
    return `Source (${getLanguageLabel(originalLanguage || "en", LANGUAGE_OPTIONS)})`;
  }
  return getLanguageLabel(code, [...LANGUAGE_OPTIONS, ...NOTE_LANGUAGE_OPTIONS]);
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function escapeHtml(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
