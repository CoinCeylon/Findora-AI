"""
Findora AI - Modular FastAPI Hybrid AI Microservice
Uses the current `google-genai` SDK with `gemini-2.5-flash` (primary) and
`gemini-2.5-pro` (fallback), reading `GEMINI_API_KEY` or `GOOGLE_API_KEY`.
"""

import os
import re
import json
import uuid
import time
from typing import Optional, Dict, Any, Tuple
from fastapi import FastAPI, UploadFile, File, Form, HTTPException, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

try:
    from google import genai
    from google.genai import types as genai_types
    GOOGLE_GENAI_AVAILABLE = True
except ImportError:
    genai = None  # type: ignore
    genai_types = None  # type: ignore
    GOOGLE_GENAI_AVAILABLE = False

DEPRECATED_LEGACY_MODELS = {
    "gemini-1.5-flash",
    "gemini-1.5-flash-latest",
    "gemini-1.5-pro",
    "gemini-1.5-pro-latest",
    "gemini-pro",
    "gemini-pro-vision",
    "gemini-2.0-flash",
    "gemini-2.0-flash-exp",
    "gemini-2.0-pro",
    "gemini-2.0-flash-thinking",
}


def resolve_gemini_api_key() -> str:
    for env_name in ("GEMINI_API_KEY", "GOOGLE_API_KEY", "VITE_GEMINI_API_KEY"):
        val = (os.getenv(env_name) or "").strip()
        if val:
            return val
    return ""


def sanitize_model_name(raw: Optional[str], default: str) -> str:
    cleaned = re.sub(r"^models/", "", (raw or "").strip(), flags=re.IGNORECASE)
    if not cleaned or cleaned.lower() in DEPRECATED_LEGACY_MODELS:
        return default
    return cleaned


PRIMARY_GEMINI_MODEL = sanitize_model_name(os.getenv("GEMINI_MODEL"), "gemini-2.5-flash")
FALLBACK_GEMINI_MODEL = sanitize_model_name(os.getenv("GEMINI_FALLBACK_MODEL"), "gemini-2.5-pro")


def get_genai_client():
    if not GOOGLE_GENAI_AVAILABLE or genai is None:
        return None
    api_key = resolve_gemini_api_key()
    if not api_key:
        return None
    return genai.Client(api_key=api_key)


def strip_json_fences(raw_text: str) -> str:
    cleaned = (raw_text or "").strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.IGNORECASE)
        cleaned = re.sub(r"\s*```$", "", cleaned).strip()
    return cleaned


def generate_with_fallback(contents: Any, response_mime_type: str = "application/json") -> Tuple[str, str]:
    client = get_genai_client()
    if client is None:
        raise HTTPException(
            status_code=503,
            detail="Gemini AI is not configured. Ensure `google-genai` is installed and GEMINI_API_KEY or GOOGLE_API_KEY is set.",
        )

    models = []
    for candidate in (PRIMARY_GEMINI_MODEL, FALLBACK_GEMINI_MODEL, "gemini-4-hydrogen", "gemini-3.1-flash-lite"):
        if candidate and candidate not in models:
            models.append(candidate)

    last_error: Optional[Exception] = None
    for idx, model_name in enumerate(models):
        try:
            config = (
                genai_types.GenerateContentConfig(response_mime_type=response_mime_type)
                if genai_types is not None and response_mime_type
                else None
            )
            response = client.models.generate_content(
                model=model_name,
                contents=contents,
                config=config,
            )
            text = (getattr(response, "text", None) or "").strip()
            if text:
                return text, model_name
        except Exception as exc:
            last_error = exc
            err_str = str(exc).lower()
            is_retryable = any(tok in err_str for tok in ("404", "not found", "no longer available", "429", "resource_exhausted", "503", "unavailable"))
            if idx < len(models) - 1 and is_retryable:
                continue
            break

    raise HTTPException(
        status_code=502,
        detail=f"Gemini inference failed across models ({', '.join(models)}): {str(last_error) if last_error else 'Unknown error'}",
    )


app = FastAPI(
    title="Findora AI Hybrid Processing Microservice",
    description="Modular Python backend powered by google-genai (Gemini 2.5 Flash / Pro) for multimodal OCR, audio transcription, and analysis",
    version="2.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

AI_JOBS_STORE: Dict[str, Dict[str, Any]] = {}


class JobStatusResponse(BaseModel):
    id: str
    status: str
    progress: int
    cost_tier: str
    result: Optional[Dict[str, Any]] = None
    error: Optional[str] = None


class TextAnalyzeRequest(BaseModel):
    prompt: str
    response_mime_type: Optional[str] = "application/json"


@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "service": "findora-hybrid-ai-fastapi",
        "sdk": "google-genai" if GOOGLE_GENAI_AVAILABLE else "missing",
        "primary_model": PRIMARY_GEMINI_MODEL,
        "fallback_model": FALLBACK_GEMINI_MODEL,
        "api_key_configured": bool(resolve_gemini_api_key()),
        "capabilities": [
            "gemini_2_5_vision_ocr",
            "gemini_2_5_multilingual_transcribe",
            "gemini_2_5_structured_json",
            "background_jobs",
        ],
        "timestamp": time.time(),
    }


@app.post("/api/ai/analyze")
async def analyze_text(payload: TextAnalyzeRequest):
    prompt = (payload.prompt or "").strip()
    if not prompt:
        raise HTTPException(status_code=400, detail="Prompt text is required.")

    raw_text, model_used = generate_with_fallback(
        contents=prompt,
        response_mime_type=payload.response_mime_type or "application/json",
    )
    if (payload.response_mime_type or "").lower() == "application/json":
        try:
            parsed = json.loads(strip_json_fences(raw_text))
            return {"success": True, "model": model_used, "data": parsed}
        except Exception:
            return {"success": True, "model": model_used, "text": raw_text}
    return {"success": True, "model": model_used, "text": raw_text}


@app.post("/api/ai/ocr")
async def extract_text_ocr(file: UploadFile = File(...)):
    """
    Multimodal OCR & visual label extraction powered by Gemini 2.5 Flash.
    """
    data = await file.read()
    if not data:
        raise HTTPException(status_code=400, detail="Uploaded image file is empty.")

    mime_type = file.content_type or "image/jpeg"
    part = genai_types.Part.from_bytes(data=data, mime_type=mime_type) if genai_types else None
    prompt = (
        "Extract all readable text, brand names, weights, prices, and labels from this image. "
        'Return strictly valid JSON: {"extracted_text": string, "brand": string|null, "keywords": string[]}.'
    )
    raw_text, model_used = generate_with_fallback([part, prompt] if part else prompt)
    try:
        parsed = json.loads(strip_json_fences(raw_text))
    except Exception:
        parsed = {"extracted_text": raw_text, "brand": None, "keywords": []}

    return {
        "success": True,
        "model": model_used,
        "result": parsed,
    }


@app.post("/api/ai/transcribe")
async def transcribe_speech(
    file: UploadFile = File(...),
    language: Optional[str] = Form("auto"),
):
    """
    Multilingual voice transcription supporting English, Sinhala, Tamil, Singlish, and Tanglish
    using Gemini 2.5 Flash.
    """
    data = await file.read()
    if not data:
        raise HTTPException(status_code=400, detail="Uploaded audio file is empty.")

    mime_type = (file.content_type or "audio/webm").split(";")[0].strip()
    part = genai_types.Part.from_bytes(data=data, mime_type=mime_type) if genai_types else None
    prompt = (
        f"Transcribe this audio accurately (language hint: {language or 'auto'}). "
        "Support English, Sinhala, Tamil, Singlish, and Tanglish. "
        'Return strictly valid JSON: {"transcript": string, "detected_language": string, "translated_english": string, "confidence": number}.'
    )
    raw_text, model_used = generate_with_fallback([part, prompt] if part else prompt)
    try:
        parsed = json.loads(strip_json_fences(raw_text))
    except Exception:
        parsed = {
            "transcript": raw_text,
            "detected_language": language or "en",
            "translated_english": raw_text,
            "confidence": 0.8,
        }

    return {
        "success": True,
        "model": model_used,
        **parsed,
    }


@app.post("/api/ai/jobs/create")
async def create_background_job(
    job_type: str = Form(...),
    meta: Optional[str] = Form("{}"),
    background_tasks: BackgroundTasks = None,
):
    job_id = f"job_{uuid.uuid4().hex[:12]}"
    parsed_meta: Dict[str, Any] = {}
    try:
        if meta:
            parsed_meta = json.loads(meta)
    except Exception:
        pass

    AI_JOBS_STORE[job_id] = {
        "id": job_id,
        "status": "queued",
        "progress": 0,
        "cost_tier": PRIMARY_GEMINI_MODEL,
        "input_meta": parsed_meta,
        "created_at": time.time(),
    }

    return {"job_id": job_id, "status": "queued", "model": PRIMARY_GEMINI_MODEL}


@app.get("/api/ai/jobs/{job_id}", response_model=JobStatusResponse)
def get_job_status(job_id: str):
    job = AI_JOBS_STORE.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="AI processing job not found")
    return JobStatusResponse(
        id=job["id"],
        status=job["status"],
        progress=job.get("progress", 0),
        cost_tier=job.get("cost_tier", PRIMARY_GEMINI_MODEL),
        result=job.get("result"),
        error=job.get("error"),
    )
