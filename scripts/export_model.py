"""Export the trained model and Python reference results for the JavaScript core.

Run from the project root: python -m scripts.export_model
"""
import json
import subprocess
from pathlib import Path

import numpy as np
from sklearn.feature_extraction.text import ENGLISH_STOP_WORDS

from src.data_processing import DATA_PATH, TEXT_COLUMNS, build_dataset, clean_text, load_raw
from src.predict import _load, predict
from tests.test_scamshield import SCAM

ROOT = Path(__file__).resolve().parent.parent
CORE_DIR = ROOT / "core"
LONG_TEXT = ((" ".join(SCAM.values()) + " ") * 200)[:25000]
EDGE_TEXTS = [
    "",
    "🙂🙂🙂",
    "Trabajo desde casa",
    "http://example.com",
    "AB",
    "Data Entry Clerk work from home earn money",
    "Senior Software Engineer Python SQL",
    LONG_TEXT,
    "Café naïve résumé",
    "Line1\nLine2\tTabbed  spaces",
]
# Uncleaned strings where JavaScript's defaults differ from Python's (whitespace, lower-casing).
MESSY_TEXTS = [
    "URGENT!!! Work From Home -- Earn $5,000/Week... NO Experience Needed?! Apply NOW.",
    "Apply at HTTP://Scam.example/apply?id=1&x=2 today, or see www.pay-fee.example/now. Easy money!",
    "Data Entry Clerk　work from home earn money daily",
    # whitespace to Python but not to JavaScript's \s: ends the URL
    "Apply http://x.example\x85earn money www.y.example\x1cwork from home\x1fno experience",
    # whitespace to JavaScript's \s but not to Python: stays part of the URL
    "Apply http://x.example﻿earn money www.y.example﻿work from home daily cash",
    "Software​Engineer᠎Python SQL http://a.example​team benefits",
    "İNCOME WorK from HOME ＡＢ STRAẞE ΟΔΟΣ CafÉ team’s “benefits” — apply",
]


def raw_texts(per_class=20):
    """Uncleaned postings: the text columns joined as build_dataset does, before clean_text."""
    df = load_raw()
    joined = df[TEXT_COLUMNS].fillna("").agg(" ".join, axis=1)
    return joined.loc[df.groupby("fraudulent").sample(per_class, random_state=1).index].tolist()


def rank_words(names, push, indices, top=6):
    """Like src.predict._explain, but equal pushes are ordered by vocabulary index ascending.

    predict() uses np.argsort, whose tie order is arbitrary and cannot be reproduced in JavaScript.
    """
    push, indices = np.asarray(push), np.asarray(indices)
    raised = [str(names[i]) for i in np.lexsort((indices, -push)) if push[i] > 0][:top]
    lowered = [str(names[i]) for i in np.lexsort((indices, push)) if push[i] < 0][:top]
    return raised, lowered


def export():
    """Returns (model, parity_cases); floats stay at full precision."""
    if not DATA_PATH.exists():
        raise FileNotFoundError(
            f"Dataset missing: put fake_job_postings.csv (EMSCAD) at {DATA_PATH}"
        )
    vectorizer, classifier = _load()
    version = subprocess.check_output(
        ["git", "rev-parse", "--short", "HEAD"], cwd=ROOT, text=True
    ).strip()
    model = {
        "version": version,
        "vocabulary": {term: int(i) for term, i in vectorizer.vocabulary_.items()},
        "idf": vectorizer.idf_.tolist(),
        "coef": classifier.coef_[0].tolist(),
        "intercept": float(classifier.intercept_[0]),
        "stop_words": sorted(ENGLISH_STOP_WORDS),
        "ngram_range": list(vectorizer.ngram_range),
        "threshold": 0.5,
    }

    sample = build_dataset().groupby("fraudulent").sample(250, random_state=0)
    names = vectorizer.get_feature_names_out()
    cases = []
    for text in sample["combined_text"].tolist() + EDGE_TEXTS + raw_texts() + MESSY_TEXTS:
        result = predict(description=text)
        row = vectorizer.transform([clean_text(text)]).tocsr()  # empty for "Unclear" texts
        push = row.data * classifier.coef_[0][row.indices]
        raised, lowered = rank_words(names[row.indices], push, row.indices)
        cases.append({
            "text": text,
            "fraud_probability": result["fraud_probability"],
            "label": result["label"],
            "raised": raised,
            "lowered": lowered,
        })
    return model, cases


def main():
    model, cases = export()
    CORE_DIR.mkdir(exist_ok=True)
    with open(CORE_DIR / "model.json", "w", encoding="utf-8") as f:
        json.dump(model, f, separators=(",", ":"))
    with open(CORE_DIR / "parity_cases.json", "w", encoding="utf-8") as f:
        json.dump(cases, f)
    print(f"Wrote {len(model['vocabulary'])} terms and {len(cases)} parity cases to {CORE_DIR}")


if __name__ == "__main__":
    main()
