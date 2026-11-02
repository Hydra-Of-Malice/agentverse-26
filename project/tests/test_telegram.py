"""Telegram approvals end to end against a fake Bot API: pairing, an approval on the phone, and strangers refused."""
import asyncio
import json

import httpx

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
