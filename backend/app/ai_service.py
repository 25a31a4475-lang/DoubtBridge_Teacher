import base64
import json
import logging
import math
import re
from collections import Counter
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import requests

from app.config import settings

logger = logging.getLogger(__name__)

STOP_WORDS = {
    "a", "an", "the", "is", "are", "was", "were", "be", "been", "being",
    "to", "of", "in", "on", "at", "for", "with", "by", "from", "as", "into",
    "and", "or", "but", "if", "then", "than", "that", "this", "these", "those",
    "what", "how", "why", "when", "where", "which", "who", "whom", "whose",
    "can", "could", "should", "would", "will", "shall", "may", "might", "do",
    "does", "did", "have", "has", "had", "please", "explain", "me", "my", "i",
    "solve", "find", "calculate", "define", "tell", "about", "question", "doubt",
    "help", "understand", "give", "show", "need", "want", "using", "between",
}

SUBJECT_KEYWORDS = {
    "Mathematics": [
        "derivative", "differentiation", "integral", "integration", "calculus", "matrix",
        "matrices", "determinant", "equation", "differential", "algebra", "quadratic",
        "polynomial", "trigonometry", "sin", "cos", "tan", "vector", "probability",
        "permutation", "combination", "logarithm", "limit", "continuity", "series",
        "sequence", "theorem", "geometry", "triangle", "circle", "eigenvalue", "complex",
        "dx", "dy", "laplace", "fourier", "bayes", "statistics", "variance",
    ],
    "Physics": [
        "velocity", "acceleration", "force", "newton", "momentum", "energy", "work",
        "power", "friction", "gravity", "gravitation", "thermodynamics", "entropy",
        "enthalpy", "voltage", "current", "resistance", "ohm", "kirchhoff", "capacitor",
        "inductor", "magnetic", "electric", "coulomb", "gauss", "optics", "lens", "mirror",
        "refraction", "reflection", "wave", "frequency", "wavelength", "photon", "quantum",
        "relativity", "torque", "angular", "pendulum", "projectile", "circuit", "tesla",
    ],
    "Chemistry": [
        "atom", "molecule", "mole", "molarity", "reaction", "oxidation", "reduction",
        "redox", "acid", "base", "ph", "buffer", "equilibrium", "enthalpy", "gibbs",
        "orbital", "hybridization", "ionic", "covalent", "bond", "alkane", "alkene",
        "alkyne", "benzene", "isomer", "polymer", "catalyst", "periodic", "electron",
        "proton", "neutron", "electrochemistry", "nernst", "faraday", "ligand", "sn1", "sn2",
        "markovnikov", "titration", "stoichiometry",
    ],
    "Biology": [
        "cell", "mitosis", "meiosis", "dna", "rna", "gene", "genetics", "chromosome",
        "protein", "enzyme", "transcription", "translation", "photosynthesis", "respiration",
        "atp", "mitochondria", "chloroplast", "ribosome", "mendel", "allele", "evolution",
        "ecosystem", "hormone", "neuron", "nephron", "heart", "blood", "digestive", "immunity",
        "antibody", "antigen", "bacteria", "virus", "pcr", "plasmid", "crispr", "xylem", "phloem",
        "transpiration", "biodiversity",
    ],
}


def tokenize(text: str) -> List[str]:
    if not text:
        return []
    tokens = re.findall(r"[a-zA-Z0-9\u0C00-\u0C7F]+", text.lower())
    return [t for t in tokens if len(t) > 1 and t not in STOP_WORDS]


def compute_similarity(text_a: str, text_b: str) -> float:
    """Cosine similarity over filtered word tokens (pure Python)."""
    toks_a = tokenize(text_a)
    toks_b = tokenize(text_b)
    if not toks_a or not toks_b:
        return 0.0
    ca = Counter(toks_a)
    cb = Counter(toks_b)
    common = set(ca.keys()) & set(cb.keys())
    if not common:
        return 0.0
    dot = sum(ca[t] * cb[t] for t in common)
    mag_a = math.sqrt(sum(v * v for v in ca.values()))
    mag_b = math.sqrt(sum(v * v for v in cb.values()))
    if mag_a == 0 or mag_b == 0:
        return 0.0
    return dot / (mag_a * mag_b)


def build_similarity_key(subject_name: Optional[str], topic: Optional[str], text: str) -> str:
    tokens = tokenize(text)
    freq = Counter(tokens)
    top_words = [w for w, _ in freq.most_common(3)]
    subj = re.sub(r"[^a-z0-9]+", "-", (subject_name or "general").lower()).strip("-")
    top = re.sub(r"[^a-z0-9]+", "-", (topic or "topic").lower()).strip("-")
    sig = "-".join(sorted(top_words)) if top_words else "misc"
    return f"{subj}:{top}:{sig}"[:120]


def heuristic_classify_subject(text: str) -> Tuple[Optional[str], float]:
    toks = tokenize(text)
    if not toks:
        return None, 0.0
    scores: Dict[str, int] = {}
    low = text.lower()
    for subject, keywords in SUBJECT_KEYWORDS.items():
        score = 0
        for kw in keywords:
            if " " in kw:
                if kw in low:
                    score += 2
            elif kw in toks:
                score += 2
            elif kw in low:
                score += 1
        scores[subject] = score
    best_subject, best_score = max(scores.items(), key=lambda x: x[1])
    if best_score == 0:
        return None, 0.0
    total = sum(scores.values()) or 1
    return best_subject, round(best_score / total, 2)


def is_gemini_configured() -> bool:
    key = (settings.gemini_api_key or "").strip()
    return bool(key) and not key.startswith("your-") and key != "CHANGE_ME"


def _extract_json_block(raw_text: str) -> Optional[Dict[str, Any]]:
    if not raw_text:
        return None
    raw_text = raw_text.strip()
    # Try direct parse
    try:
        parsed = json.loads(raw_text)
        if isinstance(parsed, dict):
            return parsed
    except Exception:
        pass
    # Strip markdown fences
    fence_match = re.search(r"```(?:json)?\s*(\{.*?\})\s*```", raw_text, re.DOTALL)
    if fence_match:
        try:
            parsed = json.loads(fence_match.group(1))
            if isinstance(parsed, dict):
                return parsed
        except Exception:
            pass
    # Fallback first { ... last }
    start = raw_text.find("{")
    end = raw_text.rfind("}")
    if start != -1 and end > start:
        try:
            parsed = json.loads(raw_text[start:end + 1])
            if isinstance(parsed, dict):
                return parsed
        except Exception:
            pass
    return None


def _call_gemini(
    parts: List[Dict[str, Any]],
    system_instruction: str,
    response_mime_json: bool = True,
    temperature: float = 0.25,
) -> Dict[str, Any]:
    if not is_gemini_configured():
        return {
            "ok": False,
            "error_code": "NOT_CONFIGURED",
            "error": (
                "Google Gemini API key is not configured. Set GEMINI_API_KEY in backend/.env "
                "to enable live AI answers and image OCR/vision. Your doubt has been saved so a teacher can answer it."
            ),
        }

    model = settings.gemini_model.strip() or "gemini-2.5-flash"
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
    headers = {
        "Content-Type": "application/json",
        "x-goog-api-key": settings.gemini_api_key.strip(),
    }
    gen_config: Dict[str, Any] = {
        "temperature": temperature,
        "maxOutputTokens": 4096,
    }
    if response_mime_json:
        gen_config["responseMimeType"] = "application/json"

    payload: Dict[str, Any] = {
        "system_instruction": {"parts": [{"text": system_instruction}]},
        "contents": [{"role": "user", "parts": parts}],
        "generationConfig": gen_config,
    }

    try:
        resp = requests.post(url, headers=headers, json=payload, timeout=45)
    except requests.Timeout:
        return {
            "ok": False,
            "error_code": "TIMEOUT",
            "error": "The AI service timed out while processing your question. Please try again or escalate to a teacher.",
        }
    except requests.RequestException as exc:
        logger.warning("Gemini network error: %s", exc)
        return {
            "ok": False,
            "error_code": "NETWORK_ERROR",
            "error": f"Could not reach the AI service ({type(exc).__name__}). Check your internet connection or ask a teacher.",
        }

    if resp.status_code != 200:
        detail = ""
        try:
            err_json = resp.json()
            detail = err_json.get("error", {}).get("message", "")
        except Exception:
            detail = resp.text[:300]
        logger.warning("Gemini API returned %s: %s", resp.status_code, detail)
        return {
            "ok": False,
            "error_code": f"HTTP_{resp.status_code}",
            "error": f"AI service error ({resp.status_code}): {detail or 'Request rejected by Gemini API.'}",
        }

    try:
        data = resp.json()
        candidates = data.get("candidates") or []
        if not candidates:
            return {
                "ok": False,
                "error_code": "EMPTY_RESPONSE",
                "error": "AI returned no answer candidates for this question. Please rephrase or ask a teacher.",
            }
        content_parts = candidates[0].get("content", {}).get("parts", [])
        text = "".join(p.get("text", "") for p in content_parts if "text" in p).strip()
        if not text:
            return {
                "ok": False,
                "error_code": "EMPTY_TEXT",
                "error": "AI returned an empty response. Please try again or ask a teacher.",
            }
        return {"ok": True, "text": text, "model": model}
    except Exception as exc:
        logger.exception("Failed parsing Gemini response")
        return {
            "ok": False,
            "error_code": "PARSE_ERROR",
            "error": f"Could not parse AI response: {exc}",
        }


def analyze_and_answer_doubt(
    question_text: str,
    subject_hint: Optional[str] = None,
    topic_hint: Optional[str] = None,
    image_path: Optional[Path] = None,
    image_mime: Optional[str] = None,
    preferred_language: str = "en",
) -> Dict[str, Any]:
    """Classify, OCR (if image provided), and answer a student doubt with confidence scoring."""
    system_prompt = (
        "You are Doubt Bridge AI, a warm, rigorous, patient academic tutor for school and college students. "
        "Your tagline is: 'No Doubt Is Too Small. No Question Is Too Silly.'\n"
        "You MUST respond strictly in valid JSON matching this schema:\n"
        "{\n"
        '  "subject": "Mathematics" | "Physics" | "Chemistry" | "Biology" | "Computer Science" | string,\n'
        '  "topic": "concise topic name",\n'
        '  "extracted_text": "exact OCR transcription of any uploaded image question, or empty string if no image",\n'
        '  "answer": "clear accurate final answer in simple English using LaTeX ($...$ inline, $$...$$ display) for math and fenced code blocks if programming helps",\n'
        '  "step_by_step": "numbered step-by-step explanation in simple English with LaTeX formulas",\n'
        '  "example": "a clear worked example or real-life analogy",\n'
        '  "telugu_explanation": "simple natural Telugu explanation ONLY if preferred_language is te, otherwise concise Telugu summary",\n'
        '  "confidence_level": "high" | "medium" | "low",\n'
        '  "confidence_score": 0.0 to 1.0,\n'
        '  "recommend_teacher": true | false,\n'
        '  "teacher_reason": "why a teacher is recommended if recommend_teacher is true, else empty string"\n'
        "}\n"
        "Honesty rule: If an image is unreadable, blurry, missing crucial data, or you are unsure of the correct academic answer, "
        'set confidence_level to "low", recommend_teacher to true, and clearly explain what is uncertain instead of fabricating an answer.'
    )

    prompt_text = (
        f"Student Question:\n{question_text.strip() or '(See uploaded image)'}\n\n"
        f"Subject Hint: {subject_hint or 'Auto-detect'}\n"
        f"Topic Hint: {topic_hint or 'Auto-detect'}\n"
        f"Preferred Language: {'Telugu (te)' if preferred_language == 'te' else 'English (en)'}\n"
        "Please analyze carefully, extract any text/equations if an image is attached, solve step-by-step, "
        "and return the required JSON object."
    )

    parts: List[Dict[str, Any]] = [{"text": prompt_text}]
    if image_path and image_path.exists():
        img_bytes = image_path.read_bytes()
        b64 = base64.b64encode(img_bytes).decode("ascii")
        parts.append({
            "inline_data": {
                "mime_type": image_mime or "image/png",
                "data": b64,
            }
        })

    result = _call_gemini(parts, system_prompt, response_mime_json=True, temperature=0.2)
    if not result["ok"]:
        return result

    parsed = _extract_json_block(result["text"])
    if not parsed:
        return {
            "ok": True,
            "model": result["model"],
            "subject": subject_hint or heuristic_classify_subject(question_text)[0],
            "topic": topic_hint or "General",
            "extracted_text": "",
            "answer": result["text"],
            "step_by_step": "",
            "example": "",
            "telugu_explanation": "",
            "confidence_level": "medium",
            "confidence_score": 0.70,
            "recommend_teacher": False,
            "teacher_reason": "",
        }

    conf_level = str(parsed.get("confidence_level", "medium")).lower()
    if conf_level not in {"high", "medium", "low"}:
        conf_level = "medium"
    try:
        conf_score = float(parsed.get("confidence_score", 0.75))
        conf_score = max(0.0, min(1.0, conf_score))
    except Exception:
        conf_score = 0.75

    recommend_teacher = bool(parsed.get("recommend_teacher", False)) or conf_level == "low" or conf_score < 0.55

    return {
        "ok": True,
        "model": result["model"],
        "subject": str(parsed.get("subject") or subject_hint or "").strip() or None,
        "topic": str(parsed.get("topic") or topic_hint or "").strip() or None,
        "extracted_text": str(parsed.get("extracted_text") or "").strip(),
        "answer": str(parsed.get("answer") or "").strip(),
        "step_by_step": str(parsed.get("step_by_step") or "").strip(),
        "example": str(parsed.get("example") or "").strip(),
        "telugu_explanation": str(parsed.get("telugu_explanation") or "").strip(),
        "confidence_level": conf_level,
        "confidence_score": round(conf_score, 2),
        "recommend_teacher": recommend_teacher,
        "teacher_reason": str(parsed.get("teacher_reason") or "").strip(),
    }


def generate_followup_or_action(
    doubt_question: str,
    subject_name: Optional[str],
    topic: Optional[str],
    ocr_text: Optional[str],
    history: List[Dict[str, str]],
    action_type: str,
    user_message: str = "",
    image_path: Optional[Path] = None,
    image_mime: Optional[str] = None,
) -> Dict[str, Any]:
    """Handle multi-turn follow-up questions and action buttons:
    explain_again, explain_telugu, give_example, step_by_step, practice_questions, followup
    """
    action_prompts = {
        "explain_again": (
            "Explain the solution again in even simpler, beginner-friendly English. "
            "Break down every assumption gently so any student can grasp it."
        ),
        "explain_telugu": (
            "Explain this concept and complete solution clearly in natural, easy-to-understand Telugu (తెలుగు script). "
            "Keep standard mathematical formulas in LaTeX ($...$ / $$...$$) and key scientific terms in brackets in English when helpful."
        ),
        "give_example": (
            "Provide 2 clear worked examples (one simple, one slightly harder) or a relatable real-life analogy "
            "that illustrates the exact concept from the doubt."
        ),
        "step_by_step": (
            "Present a rigorous, clearly numbered step-by-step solution showing every algebraic, physical, or logical transformation "
            "using LaTeX math formatting ($...$ and $$...$$)."
        ),
        "practice_questions": (
            "Generate 3–5 practice questions related to this exact doubt (progressing from Easy to Challenging). "
            "Include short hints and an answer key at the bottom so the student can self-check."
        ),
        "followup": f"Answer the student's follow-up question while maintaining full context: {user_message}",
    }

    instruction = action_prompts.get(action_type, action_prompts["followup"])
    system_prompt = (
        "You are Doubt Bridge AI, a supportive, accurate academic tutor. "
        "Format math using LaTeX ($...$ inline, $$...$$ block). Use clean Markdown headings, bullet points, and code blocks when useful. "
        "If you are uncertain about any part, honestly advise the student to click 'Ask Teacher'."
    )

    conv_lines = []
    for msg in history[-12:]:
        role = msg.get("role", "student").upper()
        conv_lines.append(f"{role}: {msg.get('content', '')[:1500]}")
    history_block = "\n\n".join(conv_lines)

    prompt = (
        f"Subject: {subject_name or 'General'}\n"
        f"Topic: {topic or 'General'}\n"
        f"Original Question: {doubt_question}\n"
        + (f"Extracted Image Text: {ocr_text}\n" if ocr_text else "")
        + (f"\nConversation History:\n{history_block}\n" if history_block else "")
        + f"\nTask:\n{instruction}"
    )

    parts: List[Dict[str, Any]] = [{"text": prompt}]
    if image_path and image_path.exists():
        img_bytes = image_path.read_bytes()
        parts.append({
            "inline_data": {
                "mime_type": image_mime or "image/png",
                "data": base64.b64encode(img_bytes).decode("ascii"),
            }
        })

    result = _call_gemini(parts, system_prompt, response_mime_json=False, temperature=0.35)
    if not result["ok"]:
        return result

    return {
        "ok": True,
        "model": result["model"],
        "content": result["text"],
        "language": "te" if action_type == "explain_telugu" else "en",
    }
