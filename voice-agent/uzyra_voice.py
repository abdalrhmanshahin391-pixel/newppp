"""Uzyra's voice (Cartesia, sonic-3.6): one place for the whole worker.

Huda ("Approachable Speaker") since Dec 2026, chosen by the owner after Layan. The live call
(bot.py), the whiteboard narration and the study circle's recorded lines (uzyra_voice_lines.py)
and the worker's checks (modal_app.py) all read it from here, so they always sound the same.
Voice IDs are not credentials; the Cartesia API key stays in Modal's secret store.
"""

VOICE_NAME = "Huda"
VOICE_ID = "002622d8-19d0-4567-a16a-f99c7397c062"
