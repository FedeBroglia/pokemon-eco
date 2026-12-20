"""Run from the repository root with python -m unittest discover -s tests."""
import sys
import unittest
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
from music_loops import splice


class LoopTests(unittest.TestCase):
    def test_intro_and_variable_fade(self):
        rate = 22050
        rng = np.random.default_rng(40)
        # Independent phrases with a non-frame-aligned period.
        def phrase(size):
            pitch = np.repeat(rng.uniform(100, 1900, size // 3000 + 1), 3000)[:size]
            return np.sin(np.cumsum(2 * np.pi * pitch / rate)).astype('f')

        intro = phrase(3 * rate)
        body = phrase(10 * rate + 73)
        for fade in [rate, 5 * rate]:
            audio = np.concatenate([intro, body, body])
            audio[-fade:] *= np.linspace(1, 0, fade)
            points, _ = splice(audio[:, None], rate)
            start = round(points['loopStart'] * rate)
            end = round(points['loopEnd'] * rate)
            self.assertGreaterEqual(start, len(intro))
            self.assertEqual(end - start, len(body))
            self.assertLess(end, len(audio) - fade)

    def test_no_loop_for_silence_or_one_shot(self):
        for audio in [np.zeros((220500, 1)), np.zeros((22050, 2))]:
            with self.assertRaises(ValueError):
                splice(audio, 22050)
