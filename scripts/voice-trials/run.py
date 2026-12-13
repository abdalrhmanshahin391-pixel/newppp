"""Records the same lesson words and sentences with free, local German voices and checks each clip.

Run by the "voice-trials" task of .github/workflows/rita-content-probe.yml, on GitHub's own runner
(CPU only, no paid service, no key). For each voice it writes an MP3 of every line at normal speed
and slowly, then a speech recognizer (faster-whisper, German) writes down what it hears, so a
mispronounced word shows up as a miss. The report lists, per voice, how many words were heard
right and how long a line takes to make. The clips are printed in the log (base64, between
markers) so they can be listened to without downloading the run's files.
"""

from __future__ import annotations

import base64
import json
import re
import subprocess
import sys
import time
import wave
from pathlib import Path

OUT = Path("voice-trials")
LINES = [
    "Guten Morgen",
    "Guten Morgen, Frau Weber!",
    "Tschüss",
    "Auf Wiedersehen",
    "Wie geht es Ihnen?",
    "Woher kommst du?",
    "Ich heiße Sara und ich komme aus Jordanien.",
    "Entschuldigung, wie heißen Sie?",
]


def mp3(wav: Path) -> Path:
    out = wav.with_suffix(".mp3")
    subprocess.run(
        ["ffmpeg", "-loglevel", "error", "-y", "-i", str(wav), "-ac", "1", "-b:a", "48k", str(out)],
        check=True,
    )
    return out


def piper_voices() -> list[tuple[str, callable]]:
    from piper import PiperVoice, SynthesisConfig

    made = []
    for name in ["de_DE-thorsten-high", "de_DE-kerstin-low", "de_DE-ramona-low", "de_DE-eva_k-x_low"]:
        path = Path("voices") / f"{name}.onnx"
        if not path.exists():
            continue
        voice = PiperVoice.load(str(path))

        def say(text: str, slow: bool, target: Path, voice=voice) -> None:
            config = SynthesisConfig(length_scale=1.45 if slow else 1.0)
            with wave.open(str(target), "wb") as out:
                voice.synthesize_wav(text, out, syn_config=config)

        made.append((f"piper {name}", say))
    return made


def chatterbox_voices() -> list[tuple[str, callable]]:
    try:
        import torchaudio
        from chatterbox.mtl_tts import ChatterboxMultilingualTTS
    except Exception as error:  # the install step may have failed
        print("chatterbox unavailable:", error)
        return []
    model = ChatterboxMultilingualTTS.from_pretrained(device="cpu")

    def make(cfg: float):
        def say(text: str, slow: bool, target: Path) -> None:
            wav = model.generate(text, language_id="de", cfg_weight=0.3 if slow else cfg, exaggeration=0.4)
            torchaudio.save(str(target), wav, model.sr)
            if slow:  # the model has no speed setting: stretch the clip without changing the pitch
                tmp = target.with_name(target.stem + "-x.wav")
                subprocess.run(
                    ["ffmpeg", "-loglevel", "error", "-y", "-i", str(target), "-filter:a", "atempo=0.75", str(tmp)],
                    check=True,
                )
                tmp.replace(target)

        return say

    return [("chatterbox multilingual (default voice)", make(0.5))]


def words(text: str) -> list[str]:
    return re.findall(r"[a-zäöüß]+", text.lower())


def main() -> None:
    OUT.mkdir(exist_ok=True)
    from faster_whisper import WhisperModel

    ear = WhisperModel("small", device="cpu", compute_type="int8")
    voices = piper_voices() + chatterbox_voices()
    results = []
    for label, say in voices:
        slug = re.sub(r"[^a-z0-9]+", "-", label.lower()).strip("-")
        for i, text in enumerate(LINES):
            for slow in (False, True):
                wav = OUT / f"{slug}-{i}{'-slow' if slow else ''}.wav"
                start = time.time()
                try:
                    say(text, slow, wav)
                except Exception as error:
                    print("failed", label, text, error)
                    continue
                made = time.time() - start
                clip = mp3(wav)
                segments, _ = ear.transcribe(str(wav), language="de", beam_size=5)
                heard = " ".join(s.text for s in segments).strip()
                want, got = words(text), words(heard)
                hit = sum(1 for w in want if w in got)
                results.append(
                    {
                        "voice": label,
                        "text": text,
                        "slow": slow,
                        "heard": heard,
                        "hit": hit,
                        "of": len(want),
                        "seconds": round(made, 2),
                        "file": clip.name,
                    }
                )
                print(json.dumps(results[-1], ensure_ascii=False), flush=True)
    lines = ["# Free German voices: the same lesson lines", ""]
    lines += ["| voice | words heard right | seconds per line |", "|---|---|---|"]
    for label in dict.fromkeys(r["voice"] for r in results):
        mine = [r for r in results if r["voice"] == label]
        hit = sum(r["hit"] for r in mine)
        of = sum(r["of"] for r in mine)
        sec = sum(r["seconds"] for r in mine) / len(mine)
        lines.append(f"| {label} | {hit}/{of} | {sec:.1f} |")
    lines += ["", "## Misheard lines", ""]
    for r in results:
        if r["hit"] < r["of"]:
            lines.append(f"- {r['voice']}{' (slow)' if r['slow'] else ''}: «{r['text']}» heard «{r['heard']}»")
    report = "\n".join(lines)
    (OUT / "report.md").write_text(report)
    print(report)
    for clip in sorted(OUT.glob("*.mp3")):
        print(f"=====B64 {clip.name}")
        print(base64.b64encode(clip.read_bytes()).decode())
        print("=====END")
    sys.exit(0)


if __name__ == "__main__":
    main()
