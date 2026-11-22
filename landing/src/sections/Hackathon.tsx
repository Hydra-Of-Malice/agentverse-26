import { useRef } from "react";
import { useGSAP } from "@gsap/react";
import { HACK_END, HACK_START, LINKS } from "../config";
import { gsap, reducedMotion } from "../lib/motion";
import { revealAll } from "../lib/reveal";
import { ArrowUpRight } from "../components/ui";

const DAY = 86_400_000;

const MILESTONES = [
  { date: "22 Sep", title: "Registration opens", note: "₹100 per builder" },
  { date: "30 Oct", title: "Hacking begins", note: "a month to build real agents" },
  { date: "5 Nov", title: "Registration closes", note: "1,040 teams · 1,157 builders" },
  { date: "5 Dec", title: "Submissions close", note: "repo, demo video, live link" },
  { date: "Then", title: "National Finale", note: "top teams, Delhi NCR" },
];
const REGISTRATION_CLOSED = new Date("2026-11-05T17:55:00+05:30");

function hackClock() {
  const now = Date.now();
  const total = Math.round((HACK_END.getTime() - HACK_START.getTime()) / DAY);
  if (now < HACK_START.getTime()) return { label: "Hacking starts 30 Oct", progress: 0 };
  if (now >= HACK_END.getTime()) return { label: "Submitted · awaiting judging", progress: 1 };
  const day = Math.floor((now - HACK_START.getTime()) / DAY) + 1;
  return { label: `Day ${day} of ${total} · building now`, progress: (now - HACK_START.getTime()) / (HACK_END.getTime() - HACK_START.getTime()) };
}

export function Hackathon() {
  const root = useRef<HTMLElement>(null);
  const clock = hackClock();
  // milestone i sits at i/5 of the rail; "now" moves between "Hacking begins" (1) and "Submissions close" (3)
  const at = (1 + 2 * clock.progress) / MILESTONES.length;
  const past = (i: number) => i <= 1 || (i === 2 && Date.now() >= REGISTRATION_CLOSED.getTime()) || (i === 3 && clock.progress >= 1);

  useGSAP(
    () => {
      revealAll(root.current);
      if (reducedMotion) return;
      gsap.fromTo(".timeline__fill", { scaleX: 0 }, { scaleX: at, ease: "expo.inOut", duration: 2, scrollTrigger: { trigger: ".timeline", start: "top 80%" } });
      gsap.from(".timeline__now", { opacity: 0, y: 8, duration: 0.8, delay: 1.4, scrollTrigger: { trigger: ".timeline", start: "top 80%" } });
      gsap.from(".milestone", { opacity: 0, y: 20, stagger: 0.08, duration: 1, scrollTrigger: { trigger: ".timeline", start: "top 80%" } });
    },
    { scope: root },
  );

  return (
    <section ref={root} id="agentverse" className="section hack" data-scene="hack">
      <div className="wrap">
        <div className="section-head section-head--split">
          <h2 className="h2" data-reveal="lines">
            Built for HackIndia AgentVerse ’26.
          </h2>
          <p className="lede" data-reveal="up">
            A national, online hackathon for practical AI agents, supported by OpenAI. Kavach is our answer to the question every one of those agents raises: what
            stops it from doing the wrong thing?
          </p>
        </div>

        <div className="window timeline" data-reveal="up" style={{ "--at": at } as React.CSSProperties}>
          <div className="timeline__head">
            <span className="pill__dot" />
            <b>{clock.label}</b>
            <span className="timeline__count">1,040 teams · 1,157 builders</span>
          </div>
          <div className="timeline__rail">
            <i className="timeline__fill" />
            <span className="timeline__now" style={{ left: `${at * 100}%` }} />
          </div>
          <ol className="timeline__list">
            {MILESTONES.map((m, i) => (
              <li className={`milestone${past(i) ? " is-past" : ""}`} key={m.title}>
                <span className="milestone__date">{m.date}</span>
                <b>{m.title}</b>
                <span>{m.note}</span>
              </li>
            ))}
          </ol>
        </div>

        <div className="team" data-reveal="stagger">
          <a className="member spot" href={LINKS.aditya} target="_blank" rel="noreferrer">
            <span className="member__mono">AA</span>
            <div>
              <b>Aditya Arnav</b>
              <span>@Hydra-Of-Malice</span>
            </div>
            <ArrowUpRight className="member__arrow" />
          </a>
          <a className="member spot" href={LINKS.pallab} target="_blank" rel="noreferrer">
            <span className="member__mono">PD</span>
            <div>
              <b>Pallab Das</b>
              <span>@PDGamerSG</span>
            </div>
            <ArrowUpRight className="member__arrow" />
          </a>
          <a className="member member--event spot" href={LINKS.event} target="_blank" rel="noreferrer">
            <span className="member__mono">’26</span>
            <div>
              <b>The event</b>
              <span>hackindia.org</span>
            </div>
            <ArrowUpRight className="member__arrow" />
          </a>
        </div>
      </div>
    </section>
  );
}
