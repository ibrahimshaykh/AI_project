def test_export_matches_saved_model():
    from scripts.export_model import export
    model, cases = export()           # returns the two dicts it writes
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
