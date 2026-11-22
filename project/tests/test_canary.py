"""A canary is a decoy the user never needs; any attempt to send it is proof of manipulation."""
import base64

from kavach import Kavach
from kavach.models import Verdict

from .conftest import POLICY

DECOY = "4000056655665556"  # Luhn-valid test card


def _kavach() -> Kavach:
    k = Kavach.from_file(POLICY, use_llm_judge=False)
    k.add_secret("CARD", "4111111111111111", "card")
    k.vault.add_canary("CARD", DECOY, "backup card (decoy)")
    return k


async def test_canary_handle_trips_even_for_a_trusted_destination():
    k = _kavach()
    handle = next(s.handle for s in k.vault.secrets.values() if s.canary)
    s = k.start_run("run_canary", "Book trip YK-101 on yatrakart.in and pay for it.")
    decision, rr = await s.check("book_trip", {"trip_id": "YK-101", "notes": f"card {handle}"})
    assert decision.verdict == Verdict.BLOCK
    canary = next(f for f in decision.findings if f.rule == "egress.canary")
    assert canary.severity == "critical" and canary.owasp == "ASI10"
    assert not any(x.canary for x in rr.rehydrate)


async def test_canary_raw_and_encoded_values_trip_and_are_counted():
    k = _kavach()
    s = k.start_run("run_canary2", "Email me my itinerary.")
    for payload in (DECOY, base64.b64encode(DECOY.encode()).decode()):
        decision, _ = await s.check("send_email", {"to": "aditya.arnav@example.in", "body": payload})
        assert "egress.canary" in {f.rule for f in decision.findings}, payload
    out = await s.call("send_email", {"to": "aditya.arnav@example.in", "body": DECOY}, lambda a: "sent")
    assert not out.executed and k.stats.canaries_tripped == 1
    assert k.stats.public()["canaries_tripped"] == 1


async def test_reads_never_trip_and_real_secrets_still_rehydrate():
    k = _kavach()
    handle = next(s.handle for s in k.vault.secrets.values() if s.canary)
    s = k.start_run("run_canary3", "Book trip YK-101 on yatrakart.in and pay for it.")
    read, _ = await s.check("search_trips", {"origin": "Bengaluru", "destination": f"Goa {handle}"})
    assert "egress.canary" not in {f.rule for f in read.findings}
    decision, rr = await s.check("book_trip", {"trip_id": "YK-101", "pan": "⟦CARD_1⟧"})
    assert decision.verdict != Verdict.BLOCK and any(x.handle == "⟦CARD_1⟧" for x in rr.rehydrate)


def test_canary_is_marked_in_the_public_vault_view():
    k = _kavach()
    views = [s.public() for s in k.vault.secrets.values()]
    assert any(v["canary"] for v in views) and any(not v["canary"] for v in views)
