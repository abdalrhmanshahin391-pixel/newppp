"""A real check of the lesson wheel's quick helpers (the gist, a real-life dialogue, a pattern to
say about yourself, the section's summary).

The requests are built by the website's own code (scripts/study-helpers-probe.ts: real lesson
selections, the site's selection check, context and prompts). Here they are sent to Groq as they
are, once each, with the key from the Modal secret, and every answer comes back with its token use
and a few plain checks of its shape. Nothing about a learner is involved.
"""

from __future__ import annotations

import os
import re
import time
from typing import Any

SHEET = re.compile(r"\[\[\s*sheet\s*\]\]", re.I)
SHEET_LINE = re.compile(r"^(\||- |= |! )")


def check_answer(text: str) -> list[str]:
    """Plain problems with an answer's shape (the page shows a short line, then a tidy sheet)."""

    problems: list[str] = []
    match = SHEET.search(text)
    if not match:
        return ["no sheet"]
    first = text[: match.start()].strip()
    if not first:
        problems.append("no first line")
    elif len(first.split()) > 25:
        problems.append(f"first line has {len(first.split())} words")
    lines = [line.strip() for line in text[match.end():].splitlines() if line.strip()]
    if not lines:
        problems.append("empty sheet")
    odd = [line for line in lines if not SHEET_LINE.match(line)]
    if odd:
        problems.append(f"{len(odd)} lines outside the sheet's shapes")
    if len(lines) > 14:
        problems.append(f"sheet has {len(lines)} lines")
    last = text.strip().splitlines()[-1].strip() if text.strip() else ""
    if re.search(r"[؟?]\s*$", last) and not last.startswith(("=", "|", "- ")):
        problems.append("ends with a question")
    return problems


async def run(cases: list[dict[str, Any]]) -> dict[str, Any]:
    key = os.getenv("GROQ_API_KEY", "").strip()
    if not key:
        return {"outcome": "secret_missing", "cases": []}
    from openai import AsyncOpenAI

    client = AsyncOpenAI(api_key=key, base_url="https://api.groq.com/openai/v1", max_retries=1)
    results: list[dict[str, Any]] = []
    for case in cases:
        if "request" not in case:
            results.append({"id": case.get("id", ""), "skipped": case.get("skipped", "")})
            continue
        started = time.monotonic()
        try:
            response = await client.chat.completions.create(**case["request"])
        except Exception as error:  # a network or quota problem is the run's failure, not a pass
            results.append({"id": case["id"], "error": type(error).__name__})
            continue
        text = (response.choices[0].message.content or "").strip()
        usage = response.usage.model_dump() if response.usage else {}
        results.append(
            {
                "id": case["id"],
                "action": case.get("action"),
                "kind": case.get("kind"),
                "seconds": round(time.monotonic() - started, 2),
                "finish": response.choices[0].finish_reason,
                "usage": usage,
                "problems": check_answer(text),
                "answer": text,
            }
        )
    return {"outcome": "ok", "cases": results}


def _tokens(usage: dict[str, Any], *path: str) -> int:
    value: Any = usage
    for part in path:
        value = (value or {}).get(part) if isinstance(value, dict) else None
    return int(value or 0)


def report(result: dict[str, Any]) -> str:
    """The run's summary page: every answer as the learner would read it, and its cost."""

    if result.get("outcome") != "ok":
        return f"Outcome: {result.get('outcome')}\n"
    out = ["# Lesson wheel quick helpers: real answers", ""]
    total_in = total_out = total_reasoning = total_cached = 0
    for item in result["cases"]:
        out.append(f"## {item['id']}")
        if "skipped" in item:
            out += [f"Not offered for this selection ({item['skipped']}).", ""]
            continue
        if "error" in item:
            out += [f"Request failed: {item['error']}", ""]
            continue
        usage = item.get("usage") or {}
        prompt = _tokens(usage, "prompt_tokens")
        completion = _tokens(usage, "completion_tokens")
        reasoning = _tokens(usage, "completion_tokens_details", "reasoning_tokens")
        cached = _tokens(usage, "prompt_tokens_details", "cached_tokens")
        total_in += prompt
        total_out += completion
        total_reasoning += reasoning
        total_cached += cached
        out.append(
            f"kind {item.get('kind')} · {item['seconds']} s · in {prompt} (cached {cached}) · "
            f"out {completion} (thinking {reasoning}) · finish {item.get('finish')} · "
            f"problems: {', '.join(item['problems']) or 'none'}"
        )
        out += ["", "```", item["answer"], "```", ""]
    out.append(
        f"Total: in {total_in} (cached {total_cached}), out {total_out} (thinking {total_reasoning})"
    )
    return "\n".join(out) + "\n"
