"""NLP + metadata document search using TF-IDF cosine similarity."""
from __future__ import annotations

from typing import Any
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity


def search_documents(query: str, documents: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Rank candidate criminal case documents against a natural-language query."""
    q = (query or '').strip()
    if not documents:
        return []
    if not q:
        return [{**d, 'relevance_score': None} for d in documents]

    corpus = [
        ' '.join(
            str(x)
            for x in [
                d.get('case_number', ''),
                d.get('case_title', ''),
                d.get('document_type', ''),
                d.get('legal_status', ''),
                d.get('issuing_authority', ''),
                d.get('summary', ''),
                ' '.join(d.get('keywords') or []),
                d.get('content_text', ''),
            ]
            if x
        )
        for d in documents
    ]

    vec = TfidfVectorizer(stop_words='english', ngram_range=(1, 2))
    matrix = vec.fit_transform(corpus + [q])
    sims = cosine_similarity(matrix[-1], matrix[:-1])[0]

    q_lower = q.lower()
    ranked = []
    for doc, sim in zip(documents, sims):
        text_blob = ' '.join(
            str(doc.get(k, '')) for k in ('case_number', 'document_type', 'summary', 'content_text', 'case_title')
        ).lower()
        lexical_bonus = 0.25 if q_lower in text_blob else 0.0
        score = round(float(sim) + lexical_bonus, 4)
        ranked.append({**doc, 'relevance_score': score})

    ranked.sort(key=lambda d: (-d['relevance_score'], str(d.get('document_date', ''))), reverse=False)
    # Sort primarily by descending relevance, then newest date
    ranked.sort(key=lambda d: d['relevance_score'], reverse=True)
    return ranked
