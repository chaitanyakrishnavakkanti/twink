import time
from functools import lru_cache
from contextvars import ContextVar

from config import GEMINI_API_KEY, GEMINI_FALLBACK_MODEL, GEMINI_MODEL


_LAST_GEMINI_CALL = ContextVar(
    "last_gemini_call",
    default={
        "ok": False,
        "model": "",
        "fallbackUsed": False,
        "attempts": 0,
        "error": "",
    },
)


@lru_cache(maxsize=1)
def _get_client():
    if not GEMINI_API_KEY:
        raise RuntimeError(
            "Missing GEMINI_API_KEY. Set it in your environment before using Gemini features."
        )

    try:
        from google import genai
    except Exception as exc:
        raise RuntimeError(
            "Missing google-genai package. Install requirements before using Gemini features."
        ) from exc

    return genai.Client(api_key=GEMINI_API_KEY)


def generate_text(
    prompt,
    *,
    system_instruction=None,
    temperature=0.2,
    max_output_tokens=2048,
    model=GEMINI_MODEL,
):
    client = _get_client()

    try:
        from google.genai import types
    except Exception as exc:
        raise RuntimeError(
            "google-genai is installed incorrectly. Reinstall the dependency and try again."
        ) from exc

    config = types.GenerateContentConfig(
        system_instruction=system_instruction,
        temperature=temperature,
        max_output_tokens=max_output_tokens,
    )

    candidate_models = [model]
    fallback_model = str(GEMINI_FALLBACK_MODEL or "").strip()
    if fallback_model and fallback_model not in candidate_models:
        candidate_models.append(fallback_model)

    last_error = None
    for candidate_model in candidate_models:
        for attempt in range(3):
            try:
                response = client.models.generate_content(
                    model=candidate_model,
                    contents=prompt,
                    config=config,
                )
                text = getattr(response, "text", "") or ""
                _LAST_GEMINI_CALL.set(
                    {
                        "ok": True,
                        "model": candidate_model,
                        "fallbackUsed": candidate_model != model,
                        "attempts": attempt + 1,
                        "error": "",
                    }
                )
                return text.strip()
            except Exception as exc:
                last_error = exc
                message = str(exc)
                transient = any(token in message for token in ("503", "UNAVAILABLE", "RESOURCE_EXHAUSTED", "429"))
                if transient and attempt < 2:
                    time.sleep(1.5 * (attempt + 1))
                    continue
                break

    _LAST_GEMINI_CALL.set(
        {
            "ok": False,
            "model": "",
            "fallbackUsed": False,
            "attempts": 0,
            "error": str(last_error or "Gemini request failed."),
        }
    )
    raise last_error


def get_last_gemini_call_info():
    return dict(_LAST_GEMINI_CALL.get())
