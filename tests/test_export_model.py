import json
from pathlib import Path

import pytest

from src.data_processing import clean_text

CORE_DIR = Path(__file__).resolve().parent.parent / "core"


@pytest.fixture(scope="module")
def exported():
    from scripts.export_model import export
    return export()                   # returns the two dicts it writes


def test_export_matches_saved_model(exported):
    model, cases = exported
    assert len(model["vocabulary"]) == len(model["idf"]) == len(model["coef"]) == 20000
    assert model["ngram_range"] == [1, 2] and model["threshold"] == 0.5
    assert len(model["stop_words"]) == 318
    assert len(cases) >= 500
    assert {c["label"] for c in cases} >= {"Fraudulent", "Real", "Unclear"}


def test_tied_words_are_ordered_by_vocabulary_index():
    from scripts.export_model import rank_words
    names = ["a", "b", "c", "d", "e"]
    push = [-1.0, 2.0, 2.0, -1.0, 0.0]
    indices = [4, 3, 1, 0, 2]         # vocabulary index of each entry, deliberately unsorted
    assert rank_words(names, push, indices) == (["c", "b"], ["d", "a"])


def test_cases_include_raw_uncleaned_text(exported):
    _, cases = exported
    raw = [c for c in cases if len(c["text"]) > 40 and clean_text(c["text"]) != c["text"]]
    assert len(raw) >= 30
    assert {c["label"] for c in raw} >= {"Fraudulent", "Real"}


def test_committed_files_are_up_to_date(exported):
    model, cases = exported
    saved_model = json.loads((CORE_DIR / "model.json").read_text(encoding="utf-8"))
    saved_cases = json.loads((CORE_DIR / "parity_cases.json").read_text(encoding="utf-8"))
    saved_model.pop("version")
    expected = {k: v for k, v in model.items() if k != "version"}
    assert saved_model == expected, "core/model.json is stale: run python -m scripts.export_model"
    assert saved_cases == cases, "core/parity_cases.json is stale: run python -m scripts.export_model"
