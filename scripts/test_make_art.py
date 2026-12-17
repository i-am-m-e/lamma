from PIL import Image

from make_art import ART, Budget, fit, prompt_for


def test_fit_crops_to_the_shape_and_size_asked():
    square = fit(Image.new("RGB", (1024, 768), "white"), (384, 384))
    wide = fit(Image.new("RGB", (1024, 1024), "white"), (600, 400))
    assert square.size == (384, 384) and wide.size == (600, 400)


def test_the_budget_refuses_a_picture_that_would_pass_the_cap():
    b = Budget(cap=0.10, each=0.045)
    assert b.take() and b.take()
    assert not b.take()
    assert round(b.spent, 3) == 0.09 and b.made == 2


def test_every_picture_has_a_unique_id_and_asks_for_no_text():
    ids = [a.id for a in ART]
    assert len(ids) == len(set(ids)) == 27
    assert all("No text" in prompt_for(a) for a in ART)
