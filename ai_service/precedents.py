"""Hybrid Legal Search Engine combining BM25 lexical scoring, LSA dense vector similarity, and legal metadata filtering."""
from __future__ import annotations

import math
import re
from typing import Any
import numpy as np
from sklearn.decomposition import TruncatedSVD
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.preprocessing import normalize

STOPWORDS = {
    'a', 'an', 'the', 'is', 'are', 'was', 'were', 'in', 'on', 'at', 'of', 'for', 'to',
    'and', 'or', 'by', 'with', 'from', 'after', 'before', 'despite', 'under', 'into',
    'that', 'this', 'his', 'her', 'their', 'its', 'as', 'be', 'has', 'have', 'had',
}


def _tokenize(text: str) -> list[str]:
    tokens = re.findall(r'[a-z0-9]+', (text or '').lower())
    return [t for t in tokens if len(t) > 1 and t not in STOPWORDS]


def _bm25_scores(query_tokens: list[str], docs_tokens: list[list[str]], k1: float = 1.5, b: float = 0.75) -> list[float]:
    n_docs = len(docs_tokens)
    if n_docs == 0 or not query_tokens:
        return [0.0] * n_docs

    avg_dl = sum(len(d) for d in docs_tokens) / max(1, n_docs)
    df: dict[str, int] = {}
    for dt in docs_tokens:
        for tok in set(dt):
            df[tok] = df.get(tok, 0) + 1

    scores = []
    for dt in docs_tokens:
        dl = len(dt)
        tf: dict[str, int] = {}
        for tok in dt:
            tf[tok] = tf.get(tok, 0) + 1
        s = 0.0
        for qt in query_tokens:
            if qt not in tf:
                continue
            freq = tf[qt]
            n_q = df.get(qt, 0)
            idf = math.log(1.0 + (n_docs - n_q + 0.5) / (n_q + 0.5))
            denom = freq + k1 * (1.0 - b + b * (dl / max(1.0, avg_dl)))
            s += idf * ((freq * (k1 + 1.0)) / max(1e-9, denom))
        scores.append(s)
    return scores


def _semantic_scores(query: str, corpus_texts: list[str]) -> list[float]:
    if not corpus_texts or not query.strip():
        return [0.0] * len(corpus_texts)

    vec = TfidfVectorizer(stop_words='english', ngram_range=(1, 2), sublinear_tf=True)
    tfidf = vec.fit_transform(corpus_texts + [query])
    n_features = tfidf.shape[1]
    n_samples = tfidf.shape[0]
    n_comp = min(24, n_features - 1, n_samples - 1)

    if n_comp >= 2:
        svd = TruncatedSVD(n_components=n_comp, random_state=42)
        dense = svd.fit_transform(tfidf)
        dense = normalize(dense)
        q_vec = dense[-1]
        d_mat = dense[:-1]
        sims = d_mat @ q_vec
        return [max(0.0, float(x)) for x in sims]

    q_vec = tfidf[-1]
    d_mat = tfidf[:-1]
    sims = (d_mat @ q_vec.T).toarray().ravel()
    return [max(0.0, float(x)) for x in sims]


def hybrid_search(
    query: str,
    precedents: list[dict[str, Any]],
    filters: dict[str, Any] | None = None,
    top_k: int = 6,
) -> dict[str, Any]:
    """Filter precedents by legal metadata and rank with BM25 + dense semantic vectors."""
    q = (query or '').strip()
    if not q:
        raise ValueError('Current case description is required')

    f = filters or {}
    filtered = []
    for p in precedents:
        if f.get('case_category') and p.get('case_category') != f['case_category']:
            continue
        if f.get('court_location') and f['court_location'].lower() not in str(p.get('court_location', '')).lower():
            continue
        if f.get('legal_status') and p.get('legal_status') != f['legal_status']:
            continue
        if f.get('provision') and f['provision'].lower() not in str(p.get('legal_provisions', '')).lower():
            continue
        filtered.append(p)

    if not filtered:
        return {
            'engine': 'HYBRID_BM25_LSA',
            'total_searched': len(precedents),
            'matched_count': 0,
            'results': [],
            'summary': 'No precedents matched the specified legal metadata filters.',
        }

    corpus_texts = [
        ' '.join(
            str(x)
            for x in [
                p.get('case_title', ''),
                p.get('case_description', ''),
                p.get('legal_provisions', ''),
                p.get('judgment', ''),
                p.get('judicial_reasoning', ''),
                ' '.join(p.get('keywords') or []),
            ]
            if x
        )
        for p in filtered
    ]

    query_tokens = _tokenize(q)
    docs_tokens = [_tokenize(txt) for txt in corpus_texts]
    bm25_raw = _bm25_scores(query_tokens, docs_tokens)
    bm25_max = max(bm25_raw) if bm25_raw else 0.0
    bm25_norm = [(s / bm25_max) if bm25_max > 0 else 0.0 for s in bm25_raw]

    sem_raw = _semantic_scores(q, corpus_texts)
    sem_max = max(sem_raw) if sem_raw else 0.0
    sem_norm = [(s / sem_max) if sem_max > 0 else 0.0 for s in sem_raw]

    q_set = set(query_tokens)
    ranked = []
    for p, b_score, s_score, d_tokens in zip(filtered, bm25_norm, sem_norm, docs_tokens):
        overlap = sorted(q_set.intersection(d_tokens))
        prov_tokens = set(_tokenize(str(p.get('legal_provisions', ''))))
        prov_overlap = len(q_set.intersection(prov_tokens)) / max(1, len(q_set))

        hybrid = 0.50 * b_score + 0.40 * s_score + 0.10 * min(1.0, prov_overlap * 3.0)
        # Express similarity as bounded percentage [0, 98] when non-zero
        pct = int(round(min(98.0, max(0.0, hybrid * 96.0)))) if (b_score > 0 or s_score > 0.08) else 0
        if pct == 0:
            continue

        ranked.append({
            **p,
            'similarity_score': pct,
            'bm25_component': round(b_score, 4),
            'semantic_component': round(s_score, 4),
            'matched_terms': overlap[:8],
        })

    ranked.sort(key=lambda r: (-r['similarity_score'], str(r.get('judgment_date', ''))), reverse=False)
    # Primary sort: highest similarity_score first, then newest judgment_date
    ranked.sort(key=lambda r: -r['similarity_score'])
    top_results = ranked[:max(1, min(20, int(top_k)))]

    if top_results:
        top_refs = ', '.join(f"{r['case_number']} ({r['similarity_score']}%)" for r in top_results[:3])
        summary = (
            f"Retrieved {len(top_results)} relevant precedent(s) using hybrid lexical (BM25) and contextual vector similarity. "
            f"Top matches: {top_refs}. Review each precedent's legal provisions, facts, and judicial reasoning independently."
        )
    else:
        summary = 'No sufficiently similar previously decided cases were found for this description.'

    return {
        'engine': 'HYBRID_BM25_LSA',
        'total_searched': len(filtered),
        'matched_count': len(top_results),
        'results': top_results,
        'summary': summary,
    }
