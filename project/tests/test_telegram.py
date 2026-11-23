"""Telegram approvals end to end against a fake Bot API: pairing, an approval on the phone, and strangers refused."""
import asyncio
import json
from contextlib import suppress

import httpx
import pytest

from kavach import Kavach
from kavach.integrations.telegram import TelegramApprover

from .conftest import POLICY

TASK = "Book the KSRTC Airavat sleeper YK-101 from Bengaluru to Goa on yatrakart.in and pay for it."


class FakeBotAPI:
    """Just enough of api.telegram.org: getMe, getUpdates (fed by the test), sendMessage, editMessageText, answers."""

    def __init__(self) -> None:
        self.updates: asyncio.Queue = asyncio.Queue()
        self.sent: list[dict] = []
        self.edited: list[dict] = []
        self.answers: list[str] = []
        self._update_id = 0

    def push(self, **update) -> None:
        self._update_id += 1
        self.updates.put_nowait({"update_id": self._update_id, **update})

    async def handle(self, request: httpx.Request) -> httpx.Response:
        method = request.url.path.rsplit("/", 1)[-1]
        body = json.loads(request.content or b"{}")
        result: object = True
        if method == "getMe":
            result = {"id": 1, "is_bot": True, "username": "kavach_test_bot"}
        elif method == "getUpdates":
            try:
                result = [await asyncio.wait_for(self.updates.get(), 0.2)]
            except asyncio.TimeoutError:
                result = []
        elif method == "sendMessage":
            self.sent.append(body)
            result = {"message_id": len(self.sent)}
        elif method == "editMessageText":
            self.edited.append(body)
        elif method == "answerCallbackQuery":
            self.answers.append(body["text"])
        return httpx.Response(200, json={"ok": True, "result": result})


async def until(cond, timeout: float = 5.0) -> None:
    loop = asyncio.get_running_loop()
    end = loop.time() + timeout
    while not cond():
        assert loop.time() < end, "timed out"
        await asyncio.sleep(0.02)


async def test_pair_then_approve_a_payment_from_the_phone(tmp_path):
    k = Kavach.from_file(POLICY, use_llm_judge=False)
    bot = FakeBotAPI()
    tg = TelegramApprover(k, "123456:TEST-TOKEN", state_path=tmp_path / "telegram.json",
                          transport=httpx.MockTransport(bot.handle))
    runner = asyncio.create_task(tg.run())
    try:
        await until(lambda: tg.running)
        assert tg.status()["bot"] == "kavach_test_bot" and tg.status()["pairing_code"] == tg.pairing_code

        # a wrong code pairs nobody; the right one pairs that chat, and the pairing is saved
        bot.push(message={"chat": {"id": 7}, "text": "/start 000000" if tg.pairing_code != "000000" else "/start 1"})
        await until(lambda: len(bot.sent) == 1)
        assert tg.chat_id is None
        bot.push(message={"chat": {"id": 42}, "text": f"/start {tg.pairing_code}"})
        await until(lambda: tg.chat_id == "42")
        assert json.loads((tmp_path / "telegram.json").read_text())["chat_id"] == "42"

        # a payment above the threshold waits for approval, which arrives on the phone with buttons
        paid = []
        s = k.start_run("run_tg", TASK)
        call = asyncio.create_task(s.call("pay", {"amount_inr": 2499, "upi_id": "yatrakart@hdfcbank"},
                                          lambda a: paid.append(a) or "paid"))
        await until(lambda: any("reply_markup" in m for m in bot.sent))
        card = next(m for m in bot.sent if "reply_markup" in m)
        assert card["chat_id"] == "42" and "₹2,499" in card["text"]
        approve = card["reply_markup"]["inline_keyboard"][0][0]["callback_data"]

        # a tap from another chat is refused; the paired chat's tap releases the payment
        bot.push(callback_query={"id": "cq1", "data": approve, "message": {"chat": {"id": 99}}})
        await until(lambda: len(bot.answers) == 1)
        assert bot.answers[0] == "Not allowed from this chat." and paid == []
        bot.push(callback_query={"id": "cq2", "data": approve, "message": {"chat": {"id": 42}}})
        out = await asyncio.wait_for(call, 5)
        assert out.executed and paid == [{"amount_inr": 2499, "upi_id": "yatrakart@hdfcbank"}]
        await until(lambda: bool(bot.edited))
        assert "Approved" in bot.edited[0]["text"] and "via telegram" in bot.edited[0]["text"]
    finally:
        runner.cancel()
        with suppress(asyncio.CancelledError):
            await runner

    # after a restart the saved pairing is used, with no code needed
    again = TelegramApprover(k, "123456:TEST-TOKEN", state_path=tmp_path / "telegram.json")
    assert again.chat_id == "42" and again.status()["pairing_code"] is None


def test_bad_token_is_reported_without_leaking_it():
    async def reject(request: httpx.Request) -> httpx.Response:
        return httpx.Response(401, json={"ok": False, "description": "Unauthorized"})

    async def go():
        k = Kavach.from_file(POLICY, use_llm_judge=False)
        tg = TelegramApprover(k, "999:SECRET-TOKEN", transport=httpx.MockTransport(reject))
        await asyncio.wait_for(tg.run(), 5)          # returns instead of polling forever
        return tg

    tg = asyncio.run(go())
    assert not tg.running and "Unauthorized" in tg.last_error and "SECRET-TOKEN" not in tg.last_error


async def test_rate_limit_or_outage_at_startup_is_retried_until_telegram_answers(monkeypatch):
    api = FakeBotAPI()
    failures = [httpx.Response(429, json={"ok": False, "error_code": 429, "description": "Too Many Requests: retry after 32",
                                          "parameters": {"retry_after": 32}}),
                httpx.Response(502, text="bad gateway")]
    waits = []

    async def flaky(request):
        if failures and request.url.path.endswith("/getMe"):
            return failures.pop(0)
        return await api.handle(request)

    k = Kavach.from_file(POLICY, use_llm_judge=False)
    tg = TelegramApprover(k, "test-token", transport=httpx.MockTransport(flaky))
    real_sleep = asyncio.sleep

    async def record(seconds):
        if seconds >= 1:
            waits.append(seconds)
        await real_sleep(min(seconds, 0.01))

    monkeypatch.setattr("kavach.integrations.telegram.asyncio.sleep", record)
    task = asyncio.create_task(tg.run())
    try:
        await until(lambda: tg.running)
        assert waits[:2] == [32.0, 2 * tg.RETRY_SECONDS]     # the wait Telegram asked for, then a growing delay
        assert tg.bot_username == "kavach_test_bot" and tg.last_error is None
    finally:
        task.cancel()
        with suppress(asyncio.CancelledError):
            await task


async def test_failed_start_releases_event_subscription():
    async def reject(request):
        return httpx.Response(401, json={"ok": False, "description": "Unauthorized"})

    k = Kavach.from_file(POLICY, use_llm_judge=False)
    tg = TelegramApprover(k, "test-token", transport=httpx.MockTransport(reject))

    await tg.run()

    assert not k.events._subscribers


async def test_cancelled_bot_releases_event_subscription():
    k = Kavach.from_file(POLICY, use_llm_judge=False)
    api = FakeBotAPI()
    tg = TelegramApprover(k, "test-token", chat_id="42", transport=httpx.MockTransport(api.handle))
    runner = asyncio.create_task(tg.run())
    try:
        await until(lambda: tg.running)
    finally:
        runner.cancel()
        with suppress(asyncio.CancelledError):
            await runner

    assert not tg.running
    assert not k.events._subscribers


async def test_worker_failure_stops_the_other_background_worker():
    started, stopped = asyncio.Event(), asyncio.Event()
    send_task = None

    class FailingPoll(TelegramApprover):
        async def _send_loop(self, client, queue):
            nonlocal send_task
            send_task = asyncio.current_task()
            started.set()
            try:
                await asyncio.Event().wait()
            finally:
                stopped.set()

        async def _poll_loop(self, client):
            await started.wait()
            raise RuntimeError("poll failed")

    k = Kavach.from_file(POLICY, use_llm_judge=False)
    api = FakeBotAPI()
    tg = FailingPoll(k, "test-token", transport=httpx.MockTransport(api.handle))
    try:
        with pytest.raises(RuntimeError, match="poll failed"):
            await tg.run()
        assert stopped.is_set()
    finally:
        if send_task:
            send_task.cancel()
            await asyncio.gather(send_task, return_exceptions=True)


@pytest.mark.parametrize("state", [[], 42, {"chat_id": None}, {"chat_id": []}, {"chat_id": ""}])
def test_invalid_pairing_state_does_not_crash_or_pair_a_bogus_chat(tmp_path, state):
    state_path = tmp_path / "telegram.json"
    state_path.write_text(json.dumps(state))
    k = Kavach.from_file(POLICY, use_llm_judge=False)

    tg = TelegramApprover(k, "test-token", state_path=state_path)

    assert tg.chat_id is None
    assert not tg.status()["paired"]


async def test_non_object_bot_api_response_is_reported_without_crashing():
    async def invalid(request):
        return httpx.Response(200, json=[])

    k = Kavach.from_file(POLICY, use_llm_judge=False)
    tg = TelegramApprover(k, "test-token", transport=httpx.MockTransport(invalid))

    await tg.run()

    assert not tg.running
    assert "response" in tg.last_error.lower()


@pytest.mark.parametrize("pair_after_request", [False, True])
async def test_pending_approval_is_delivered_when_bot_starts_or_phone_pairs(pair_after_request):
    k = Kavach.from_file(POLICY, use_llm_judge=False)
    api = FakeBotAPI()
    tg = TelegramApprover(k, "test-token", chat_id=None if pair_after_request else "42",
                          transport=httpx.MockTransport(api.handle))
    session = k.start_run("pending_before_bot", TASK)
    call = asyncio.create_task(session.call("pay", {"amount_inr": 2499, "upi_id": "yatrakart@hdfcbank"},
                                            lambda args: "paid"))
    runner = None
    try:
        await until(lambda: bool(k.approvals.list("pending")))
        runner = asyncio.create_task(tg.run())
        await until(lambda: tg.running)
        if pair_after_request:
            api.push(message={"chat": {"id": 42}, "text": f"/start {tg.pairing_code}"})
        await until(lambda: any("reply_markup" in msg for msg in api.sent))
        cards = [msg for msg in api.sent if "reply_markup" in msg]
        assert len(cards) == 1
        approval = k.approvals.list("pending")[0]
        k.approvals.resolve(approval["id"], False, via="web")
        assert not (await asyncio.wait_for(call, 2)).executed
        await until(lambda: bool(api.edited))
        assert "Denied" in api.edited[0]["text"]
        assert "via web" in api.edited[0]["text"]
    finally:
        call.cancel()
        if runner:
            runner.cancel()
        await asyncio.gather(call, *([runner] if runner else []), return_exceptions=True)


async def test_expired_callback_reports_expiry_instead_of_claiming_approval():
    k = Kavach.from_file(POLICY, use_llm_judge=False)
    session = k.start_run("expired_phone_callback", TASK)
    decision, _ = await session.check("pay", {"amount_inr": 2499, "upi_id": "yatrakart@hdfcbank"})
    approval = k.approvals.create(decision, ttl_seconds=-1)
    api = FakeBotAPI()
    tg = TelegramApprover(k, "test-token", chat_id="42")

    async with httpx.AsyncClient(transport=httpx.MockTransport(api.handle)) as client:
        await tg._on_callback(client, {"id": "expired-tap", "data": f"{approval['id']}:1",
                                       "message": {"chat": {"id": 42}}})

    assert approval["status"] == "expired"
    assert api.answers == ["Expired"]
