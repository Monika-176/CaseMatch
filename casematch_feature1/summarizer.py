"""Document-grounded daily case summarization pipeline.

Extracts text from court documents (PDF via PyMuPDF, optional Tesseract OCR when
available on host, and plain text transcripts/notes), then generates structured
case summaries using OpenRouter LLM with strict grounding or deterministic
extractive fallback when offline/unconfigured.
"""
from __future__ import annotations

import base64
import json
import os
import re
import shutil
from typing import Any
import httpx


def extract_document_text(filename: str, mimetype: str, content_base64: str) -> dict[str, Any]:
    """Extract text from base64-encoded PDF or plain-text document."""
    raw = base64.b64decode(content_base64)
    lower = (filename or '').lower()
    if mimetype == 'text/plain' or lower.endswith('.txt'):
        text = raw.decode('utf-8', errors='replace').strip()
        return {'filename': filename, 'method': 'PLAIN_TEXT', 'text': text, 'pages': 1}

    if mimetype == 'application/pdf' or lower.endswith('.pdf'):
        import pymupdf

        doc = pymupdf.open(stream=raw, filetype='pdf')
        pages_text = []
        ocr_used = False
        tesseract_available = shutil.which('tesseract') is not None

        for page in doc:
            page_txt = (page.get_text('text') or '').strip()
            if not page_txt and tesseract_available:
                try:
                    import pytesseract
                    from PIL import Image
                    import io

                    pix = page.get_pixmap(dpi=200)
                    img = Image.open(io.BytesIO(pix.tobytes('png')))
                    page_txt = (pytesseract.image_to_string(img) or '').strip()
                    if page_txt:
                        ocr_used = True
                except Exception:
                    pass
            if page_txt:
                pages_text.append(page_txt)

        combined = '\n'.join(pages_text).strip()
        method = 'PYMUPDF_OCR' if ocr_used else 'PYMUPDF_TEXT'
        if not combined and not tesseract_available:
            method = 'PYMUPDF_NO_EMBEDDED_TEXT'
        return {
            'filename': filename,
            'method': method,
            'text': combined,
            'pages': len(doc),
        }

    raise ValueError('Only PDF (.pdf) and plain text (.txt) court documents are supported')


def _clean(val: Any) -> str:
    s = str(val or '').strip()
    return s if s else 'Unavailable'


def _extractive_summary(payload: dict[str, Any]) -> dict[str, Any]:
    """Deterministic document-grounded summary extracting facts strictly from supplied text."""
    sources = payload.get('sources') or []
    combined = '\n'.join(
        f"[{s.get('source_type', 'Record')}] {s.get('text', '')}"
        for s in sources
        if str(s.get('text') or '').strip()
    )
    sentences = [s.strip() for s in re.split(r'(?<=[.!?])\s+|\n+', combined) if s.strip()]

    def pick(keywords: tuple[str, ...]) -> str:
        hits = []
        for sent in sentences:
            low = sent.lower()
            if any(k in low for k in keywords):
                cleaned = re.sub(r'^\[[^\]]+\]\s*', '', sent).strip()
                if cleaned not in hits:
                    hits.append(cleaned)
            if len(hits) >= 2:
                break
        return ' '.join(hits) if hits else 'Unavailable'

    proceedings = pick(('appeared', 'heard', 'examined', 'witness', 'proceeding', 'marked', 'recorded', 'submitted', 'trial', 'cross'))
    if proceedings == 'Unavailable' and sentences:
        proceedings = re.sub(r'^\[[^\]]+\]\s*', '', sentences[0]).strip()

    arguments = pick(('counsel', 'argued', 'submitted', 'contention', 'submission', 'pleaded', 'objection', 'rebuttal'))
    directions = pick(('directed', 'ordered', 'requested', 'instructed', 'direction', 'adjourned', 'bail', 'notice', 'file'))

    # Extract explicit next hearing date if present in supplied metadata or text
    next_hearing = str(payload.get('next_hearing') or '').strip()
    if not next_hearing:
        m = re.search(r'(?:next\s+hearing|posted\s+to|adjourned\s+to)\s*[:\-]?\s*([0-9]{4}-[0-9]{2}-[0-9]{2}|[0-9]{1,2}\s+[A-Za-z]+\s+[0-9]{4})', combined, re.I)
        next_hearing = m.group(1) if m else 'Unavailable'

    return {
        'case_number': _clean(payload.get('case_number')),
        'hearing_date': _clean(payload.get('hearing_date')),
        'case_stage': _clean(payload.get('case_stage')),
        'proceedings': proceedings,
        'arguments': arguments,
        'court_directions': directions,
        'case_status': _clean(payload.get('case_status')),
        'next_hearing': _clean(next_hearing),
        'generation_method': 'EXTRACTIVE_GROUNDED',
    }


def _llm_grounded_summary(payload: dict[str, Any]) -> dict[str, Any] | None:
    api_key = os.environ.get('OPENROUTER_API_KEY', '').strip()
    if not api_key or payload.get('disable_llm'):
        return None

    model = os.environ.get('OPENROUTER_MODEL', 'openai/gpt-4o-mini')
    sources = payload.get('sources') or []
    context_blocks = [
        f"- Source ID: {s.get('source_id')} | Type: {s.get('source_type')} | Title: {s.get('title')}\n  Content: {s.get('text')}"
        for s in sources
        if str(s.get('text') or '').strip()
    ]
    if not context_blocks:
        return None

    system_prompt = (
        'You are a judicial proceeding summarizer. Generate a concise structured JSON summary strictly grounded ONLY in the supplied records. '
        'Do not invent, infer, or add external facts. If any information is absent from the supplied records, set that field to "Unavailable". '
        'Return valid JSON with exact keys: case_number, hearing_date, case_stage, proceedings, arguments, court_directions, case_status, next_hearing.'
    )
    user_prompt = (
        f"Metadata:\n"
        f"- Case Number: {payload.get('case_number') or 'Unavailable'}\n"
        f"- Hearing Date: {payload.get('hearing_date') or 'Unavailable'}\n"
        f"- Case Stage: {payload.get('case_stage') or 'Unavailable'}\n"
        f"- Case Status: {payload.get('case_status') or 'Unavailable'}\n"
        f"- Confirmed Next Hearing: {payload.get('next_hearing') or 'Unavailable'}\n\n"
        f"Supplied Source Documents & Notes:\n" + '\n'.join(context_blocks)
    )

    try:
        r = httpx.post(
            'https://openrouter.ai/api/v1/chat/completions',
            headers={
                'Content-Type': 'application/json',
                'Authorization': f'Bearer {api_key}',
                'X-Title': 'CaseMatch Daily Summarization',
            },
            json={
                'model': model,
                'temperature': 0.1,
                'max_tokens': 700,
                'messages': [
                    {'role': 'system', 'content': system_prompt},
                    {'role': 'user', 'content': user_prompt},
                ],
            },
            timeout=12.0,
        )
        if r.status_code != 200:
            return None
        content = r.json().get('choices', [{}])[0].get('message', {}).get('content', '')
        match = re.search(r'\{[\s\S]*\}', content)
        if not match:
            return None
        parsed = json.loads(match.group(0))
        return {
            'case_number': _clean(parsed.get('case_number') or payload.get('case_number')),
            'hearing_date': _clean(parsed.get('hearing_date') or payload.get('hearing_date')),
            'case_stage': _clean(parsed.get('case_stage') or payload.get('case_stage')),
            'proceedings': _clean(parsed.get('proceedings')),
            'arguments': _clean(parsed.get('arguments')),
            'court_directions': _clean(parsed.get('court_directions')),
            'case_status': _clean(parsed.get('case_status') or payload.get('case_status')),
            'next_hearing': _clean(parsed.get('next_hearing') or payload.get('next_hearing')),
            'generation_method': 'LLM_GROUNDED',
        }
    except Exception:
        return None


def summarize_case_proceeding(payload: dict[str, Any]) -> dict[str, Any]:
    """Generate a structured, document-grounded case proceeding summary."""
    sources = payload.get('sources') or []
    result = _llm_grounded_summary(payload) or _extractive_summary(payload)
    result['source_refs'] = [
        {
            'source_id': s.get('source_id', ''),
            'source_type': s.get('source_type', 'Record'),
            'title': s.get('title', ''),
        }
        for s in sources
    ]
    result['human_verification_required'] = True
    return result


def build_daily_report(report_date: str, court_name: str, summaries: list[dict[str, Any]]) -> dict[str, Any]:
    """Consolidate case-wise daily summaries into a daily court report."""
    verified = [s for s in summaries if s.get('status') == 'VERIFIED']
    drafts = [s for s in summaries if s.get('status') != 'VERIFIED']

    lines = [
        f'CONSOLIDATED DAILY COURT PROCEEDINGS REPORT — {report_date}',
        f'Court: {court_name or "Court"}',
        f'Total Cases Summarized: {len(summaries)} | Verified: {len(verified)} | Pending Verification: {len(drafts)}',
        '=' * 72,
    ]
    for idx, s in enumerate(summaries, start=1):
        lines.extend([
            f"{idx}. Case {s.get('case_number', 'Unavailable')} ({s.get('case_stage', 'Unavailable')}) — [{s.get('status', 'DRAFT')}]",
            f"   Hearing Date: {s.get('hearing_date', report_date)}",
            f"   Proceedings: {s.get('proceedings', 'Unavailable')}",
            f"   Arguments: {s.get('arguments', 'Unavailable')}",
            f"   Court Directions: {s.get('court_directions', 'Unavailable')}",
            f"   Case Status: {s.get('case_status', 'Unavailable')} | Next Hearing: {s.get('next_hearing', 'Unavailable')}",
            '-' * 72,
        ])

    return {
        'report_date': report_date,
        'court_name': court_name,
        'total_cases': len(summaries),
        'verified_count': len(verified),
        'draft_count': len(drafts),
        'report_text': '\n'.join(lines),
    }
