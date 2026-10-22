"""stt_metrics.py 테스트 (모델·음성 없음).  .venv/Scripts/python -m unittest test_stt_metrics -v"""
import unittest

from stt_metrics import term_errors, translation_flag


class TermErrors(unittest.TestCase):
    def test_same_sentence_has_no_errors(self):
        t = term_errors("Two iced lattes and one muffin, no sugar.", "two iced lattes and one muffin no sugar")
        self.assertEqual(t["menu"], {"ref": 3, "missing": 0, "extra": 0})        # iced, latte, muffin
        self.assertEqual(t["quantity"], {"ref": 2, "missing": 0, "extra": 0})
        self.assertEqual(t["negation"], {"ref": 1, "missing": 0, "extra": 0})

    def test_number_word_equals_digit_and_plural_equals_singular(self):
        t = term_errors("One muffin and two bagels.", "1 muffin and 2 bagel")
        self.assertEqual((t["menu"]["missing"], t["quantity"]["missing"]), (0, 0))

    def test_longer_menu_name_wins(self):
        t = term_errors("Can I have a hot chocolate?", "can i have a hot coffee")
        self.assertEqual(t["menu"], {"ref": 1, "missing": 1, "extra": 2})       # hot chocolate 빠짐, hot·coffee 생김

    def test_dropped_and_added_negation(self):
        self.assertEqual(term_errors("I don't want ice.", "i want ice")["negation"], {"ref": 1, "missing": 1, "extra": 0})
        self.assertEqual(term_errors("I want ice.", "i don't want ice")["negation"], {"ref": 0, "missing": 0, "extra": 1})

    def test_wrong_quantity(self):
        self.assertEqual(term_errors("Three tacos, please.", "two tacos please")["quantity"], {"ref": 1, "missing": 1, "extra": 1})


class TranslationFlag(unittest.TestCase):
    def test_kept_hangul_is_not_flagged(self):
        self.assertIsNone(translation_flag("두통약 있어요? for headache", "두통약 있어요 for headache"))

    def test_english_reference_is_not_flagged(self):
        self.assertIsNone(translation_flag("Do you have something for a headache?", "do you have something for a headache"))

    def test_fluent_english_is_translation(self):
        self.assertEqual(translation_flag("두통약 있어요? for headache", "Do you have a headache?"), "번역")

    def test_romanized_korean(self):
        self.assertEqual(translation_flag("기침이 심해요", "gichimi shimhaeyo"), "로마자")


if __name__ == "__main__":
    unittest.main()
