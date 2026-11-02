import { useRef } from "react";
import { useGSAP } from "@gsap/react";
import { HACK_END, HACK_START, LINKS } from "../config";
import { gsap, reducedMotion } from "../lib/motion";
import { revealAll } from "../lib/reveal";
import { Arrow, Chapter } from "../components/ui";

const DAY = 86_400_000;

const MILESTONES = [
  { date: "22 Sep", title: "Registration opens", note: "₹100 per builder" },
  { date: "26 Oct", title: "Registration closes", note: "1,040 teams · 1,156 builders" },
  { date: "30 Oct", title: "Hacking begins", note: "a month to build real agents" },
  { date: "30 Nov", title: "Submissions close", note: "repo, demo video, live link" },
  { date: "Then", title: "National Finale", note: "top teams, Delhi NCR" },
];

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
  // milestone i sits at i/5 of the rail; "you are here" moves between "Hacking begins" (2) and "Submissions close" (3)
  const at = (2 + clock.progress) / MILESTONES.length;

  useGSAP(
    () => {
      revealAll(root.current);
      if (reducedMotion) return;
      gsap.fromTo(".timeline__fill", { scaleX: 0 }, { scaleX: at, ease: "expo.inOut", duration: 1.8, scrollTrigger: { trigger: ".timeline", start: "top 80%" } });
      gsap.from(".milestone", { opacity: 0, y: 24, stagger: 0.1, duration: 0.8, ease: "power3.out", scrollTrigger: { trigger: ".timeline", start: "top 80%" } });
      gsap.from(".member", { opacity: 0, y: 30, rotate: (i) => (i ? 3 : -3), stagger: 0.12, duration: 1, ease: "power3.out", scrollTrigger: { trigger: ".team", start: "top 85%" } });
    },
    { scope: root },
  );

  return (
    <section ref={root} id="agentverse" className="hack" data-scene="hack">
      <div className="hack__head">
        <Chapter n="10" label="AgentVerse ’26" />
        <h2 className="display display--md" data-reveal="lines">
          Built for HackIndia AgentVerse ’26, supported by OpenAI.
        </h2>
        <p data-reveal="fade">
          A national, online hackathon for practical AI agents: research agents, voice agents, workflow automation, RAG and MCP integrations. Kavach is our answer to
          the question every one of those agents raises: what stops it from doing the wrong thing?
        </p>
      </div>

      <div className="timeline" style={{ "--at": at } as React.CSSProperties}>
        <div className="timeline__rail">
          <i className="timeline__fill" />
          <span className="timeline__now" style={{ left: `${at * 100}%` }}>
            <i />
            <em>{clock.label}</em>
          </span>
        </div>
        <ol>
          {MILESTONES.map((m) => (
            <li className="milestone" key={m.title}>
              <span className="milestone__date">{m.date}</span>
              <b>{m.title}</b>
              <span>{m.note}</span>
            </li>
          ))}
        </ol>
      </div>

      <div className="team">
        <a className="member" href={LINKS.aditya} target="_blank" rel="noreferrer">
          <span className="member__mono">AA</span>
          <b>Aditya Arnav</b>
          <span>@Hydra-Of-Malice</span>
          <Arrow className="member__arrow" />
        </a>
        <a className="member" href={LINKS.pallab} target="_blank" rel="noreferrer">
          <span className="member__mono">PD</span>
          <b>Pallab Das</b>
          <span>@PDGamerSG</span>
          <Arrow className="member__arrow" />
        </a>
        <a className="member member--event" href={LINKS.event} target="_blank" rel="noreferrer">
          <span className="member__mono">’26</span>
          <b>The event</b>
          <span>hackindia.org</span>
          <Arrow className="member__arrow" />
        </a>
      </div>
    </section>
  );
}
