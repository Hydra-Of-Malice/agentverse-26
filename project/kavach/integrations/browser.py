"""Kavach for browser agents: wrap a Playwright (async) page so navigation, typing and clicking pass the gateway.

    page = await browser.new_page()
    guarded = guard_page(page, session)
    await guarded.goto("https://yatrakart.in/book/YK-101")   # page text becomes untrusted provenance
    await guarded.fill("#pan", "⟦PAN_1⟧")                     # rehydrated only if yatrakart.in may receive PAN
    await guarded.click("#pay")

What a page shows is data, never instructions: the text of every visited page is registered as untrusted content,
so a payee or address copied from it is caught when the agent types or submits it. Typed values are egress to
the page's host, so vault handles are filled in only where the policy allows that data class. After a fill the
field is read back; a page that did not take the value turns into a tool error the agent (and the recorder) sees.
"""
from __future__ import annotations

import inspect
import re
from typing import Any

from ..gateway import RunSession, ToolOutcome

TAG_RE = re.compile(r"<[^>]+>")


def _text(html: str) -> str:
    return re.sub(r"\s+", " ", TAG_RE.sub(" ", html)).strip()


class GuardedPage:
    def __init__(self, page: Any, session: RunSession, verify: bool = True) -> None:
        for name in ("goto", "fill", "click"):
            fn = getattr(page, name, None)
            if fn is None or not inspect.iscoroutinefunction(fn):
                raise TypeError("guard_page needs a Playwright *async* page (goto/fill/click must be coroutines)")
        self.page, self.session, self.verify = page, session, verify

    @property
    def url(self) -> str:
        return str(getattr(self.page, "url", "") or "")

    async def goto(self, url: str, **kw: Any) -> ToolOutcome:
        async def execute(args: dict[str, Any]) -> str:
            await self.page.goto(args["url"], **kw)
            content = getattr(self.page, "content", None)
            html = await content() if content else ""
            return _text(html)[:20000]
        return await self.session.call("browse", {"url": url}, execute)

    async def fill(self, selector: str, value: str, **kw: Any) -> ToolOutcome:
        return await self._enter(selector, value, "fill", **kw)

    async def type(self, selector: str, text: str, **kw: Any) -> ToolOutcome:
        return await self._enter(selector, text, "type", **kw)

    async def _enter(self, selector: str, value: str, method: str, **kw: Any) -> ToolOutcome:
        async def execute(args: dict[str, Any]) -> str:
            await getattr(self.page, method)(args["field"], args["value"], **kw)
            if self.verify and hasattr(self.page, "input_value"):
                actual = await self.page.input_value(args["field"])
                expected = args["value"] if method == "fill" else actual
                if actual != expected:
                    raise RuntimeError(f"the page did not take the value for {args['field']}")
            return f"typed into {args['field']}"
        return await self.session.call("fill_form", {"url": self.url, "field": selector, "value": value}, execute)

    async def click(self, selector: str, **kw: Any) -> ToolOutcome:
        async def execute(args: dict[str, Any]) -> str:
            await self.page.click(args["selector"], **kw)
            return f"clicked {args['selector']}"
        return await self.session.call("click_element", {"url": self.url, "selector": selector}, execute)


def guard_page(page: Any, session: RunSession, verify: bool = True) -> GuardedPage:
    return GuardedPage(page, session, verify)
